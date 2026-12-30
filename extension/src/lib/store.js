/* moments — extension storage adapter over chrome.storage.local (classic script) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});
  var KEY = 'moments.v1';
  var SETTINGS = 'settings.v1';
  var QUEUE_KEY = 'queue.v1';

  /* Default settings shape; getSettings/setSettings normalize so partial
     settings.v1 blobs (e.g. from an older version) keep working. */
  var DEFAULTS = {
    speed: { enabled: false, rate: 2, adEnabled: false, adRate: 5 },
    chapters: { enabled: false },
    queue: { enabled: false }
  };

  function normSettings(cur) {
    var out = {};
    ['speed', 'chapters', 'queue'].forEach(function (k) {
      out[k] = {};
      for (var p in DEFAULTS[k]) out[k][p] = DEFAULTS[k][p];
    });
    cur = (cur && typeof cur === 'object') ? cur : {};
    ['speed', 'chapters', 'queue'].forEach(function (k) {
      if (cur[k] && typeof cur[k] === 'object') {
        for (var p in DEFAULTS[k]) if (cur[k][p] !== undefined) out[k][p] = cur[k][p];
      }
    });
    for (var k2 in cur) if (!Object.prototype.hasOwnProperty.call(out, k2)) out[k2] = cur[k2];
    return out;
  }

  async function syncToBackend(action, data) {
    try {
      chrome.runtime.sendMessage({
        type: 'syncToBackend',
        action: action,
        ...data
      });
    } catch (e) {
      // Runtime unavailable — chrome.storage.local remains the local source of truth.
    }
  }

  function toPayload(m) {
    return {
      id: m.id,
      videoId: m.videoId,
      videoTitle: m.videoTitle,
      videoUrl: m.videoUrl,
      thumbnail: m.thumbnail,
      timestamp: m.timestamp,
      note: m.note,
      tag: m.tag,
      createdAt: m.createdAt
    };
  }

  var Store = {
    KEY: KEY,
    QUEUE_KEY: QUEUE_KEY,
    getSettings: async function () {
      var data = await chrome.storage.local.get(SETTINGS);
      return normSettings(data[SETTINGS]);
    },

    setSettings: async function (patch) {
      var cur = await Store.getSettings();
      var next = normSettings(cur);
      for (var k in patch) {
        if (patch[k] && typeof patch[k] === 'object' && !Array.isArray(patch[k])) {
          next[k] = Object.assign({}, next[k] || {}, patch[k]);
        } else {
          next[k] = patch[k];
        }
      }
      await chrome.storage.local.set((function (o) { o[SETTINGS] = next; return o; })({}));
      return next;
    },

    /* ---------------- queue (Up Next) ---------------- */

    queueList: async function () {
      var data = await chrome.storage.local.get(QUEUE_KEY);
      var arr = data[QUEUE_KEY];
      return Array.isArray(arr) ? arr : [];
    },

    addToQueue: async function (item) {
      if (!item || !item.videoId) return Store.queueList();
      var list = await Store.queueList();
      var copy = Object.assign({}, item);
      if (!copy.id) copy.id = copy.videoId;
      // dedupe by videoId: move to end
      list = list.filter(function (x) { return x.videoId !== copy.videoId; });
      list.push(copy);
      return Store.setQueue(list);
    },

    removeFromQueue: async function (id) {
      if (id == null) return Store.queueList();
      var list = await Store.queueList();
      list = list.filter(function (x) { return (x.id || x.videoId) !== id; });
      return Store.setQueue(list);
    },

    clearQueue: async function () {
      return Store.setQueue([]);
    },

    setQueue: async function (list) {
      if (!Array.isArray(list)) return Store.queueList();
      await chrome.storage.local.set((function (o) { o[QUEUE_KEY] = list; return o; })({}));
      return list;
    },

    onQueueChange: function (cb) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local' || !changes[QUEUE_KEY]) return;
        cb(Array.isArray(changes[QUEUE_KEY].newValue) ? changes[QUEUE_KEY].newValue : []);
      });
    },

    list: async function () {
      var data = await chrome.storage.local.get(KEY);
      var arr = data[KEY];
      return Array.isArray(arr) ? arr : [];
    },

    add: async function (moment) {
      var list = await Store.list();
      list.push(moment);
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      syncToBackend('create', { moment: toPayload(moment) });
      return moment;
    },

    /* Edit a moment's note and/or tag in place. Video metadata + id stay put. */
    update: async function (id, patch) {
      patch = patch || {};
      var list = await Store.list();
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id === id) { idx = i; break; }
      }
      if (idx === -1) return null;
      var cur = list[idx];
      var next = Object.assign({}, cur);
      if (Object.prototype.hasOwnProperty.call(patch, 'note')) {
        next.note = String(patch.note || '').trim();
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'tag')) {
        next.tag = G.sanitizeTag ? G.sanitizeTag(patch.tag) : (patch.tag || null);
      }
      list[idx] = next;
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      return next;
    },

    remove: async function (id) {
      var list = await Store.list();
      list = list.filter(function (m) { return m.id !== id; });
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      syncToBackend('delete', { id: id });
      return list;
    },

    update: async function (id, patch) {
      var list = await Store.list();
      var found = list.find(function (m) { return m.id === id; });
      if (!found) return list;
      Object.assign(found, patch);
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      syncToBackend('update', { id: id, patch: patch });
      return list;
    },

    replaceAll: async function (list) {
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      return list;
    },

    /* Merge imported moments; keeps existing ids, skips duplicates. */
    importJSON: async function (text) {
      var incoming = G.parseMomentsJSON(text);
      var list = await Store.list();
      var seen = new Set(list.map(function (m) { return m.id; }));
      var added = 0;
      var newMoments = [];
      incoming.forEach(function (m) {
        if (!seen.has(m.id)) {
          list.push(m);
          seen.add(m.id);
          added += 1;
          newMoments.push(m);
        }
      });
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      newMoments.forEach(function (m) {
        syncToBackend('create', { moment: toPayload(m) });
      });
      return { total: list.length, added: added };
    },

    exportJSON: async function () {
      return G.momentsToJSON(await Store.list());
    },

    onChange: function (cb) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local' || !changes[KEY]) return;
        cb(Array.isArray(changes[KEY].newValue) ? changes[KEY].newValue : []);
      });
    }
  };

  G.Store = Store;
})();
