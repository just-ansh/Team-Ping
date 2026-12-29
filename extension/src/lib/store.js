/* moments — extension storage adapter over chrome.storage.local (classic script) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});
  var KEY = 'moments.v1';
  var SETTINGS = 'settings.v1';

  var Store = {
    KEY: KEY,

    list: async function () {
      var data = await chrome.storage.local.get(KEY);
      var arr = data[KEY];
      return Array.isArray(arr) ? arr : [];
    },

    add: async function (moment) {
      var list = await Store.list();
      list.push(moment);
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      return moment;
    },

    remove: async function (id) {
      var list = await Store.list();
      list = list.filter(function (m) { return m.id !== id; });
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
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
      incoming.forEach(function (m) {
        if (!seen.has(m.id)) {
          list.push(m);
          seen.add(m.id);
          added += 1;
        }
      });
      await chrome.storage.local.set((function (o) { o[KEY] = list; return o; })({}));
      return { total: list.length, added: added };
    },

    exportJSON: async function () {
      return G.momentsToJSON(await Store.list());
    },

    getSettings: async function () {
      var data = await chrome.storage.local.get(SETTINGS);
      return data[SETTINGS] || {};
    },

    setSettings: async function (patch) {
      var cur = await Store.getSettings();
      var next = Object.assign({}, cur, patch);
      await chrome.storage.local.set((function (o) { o[SETTINGS] = next; return o; })({}));
      return next;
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
