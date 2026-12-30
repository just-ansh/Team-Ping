/* moments — website storage (localStorage-first, Firebase hook ready) */
(function () {
  'use strict';
  var G = (window.Moments = window.Moments || {});
  var KEY = 'moments.v1';
  var listeners = [];
  var BACKEND_URL = (window.MOMENTS_BACKEND_URL && window.MOMENTS_BACKEND_URL !== 'null')
    ? window.MOMENTS_BACKEND_URL
    : '';

  function read() {
    try {
      var arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function write(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
    listeners.forEach(function (cb) { cb(list); });
    return list;
  }

  async function fetchBackend(path, options) {
    if (!BACKEND_URL) return null;
    try {
      var resp = await fetch(BACKEND_URL + path, options);
      if (!resp.ok) return null;
      if (resp.status === 204) return { ok: true };
      return await resp.json();
    } catch (e) {
      return null;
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
    list: async function () {
      var backendData = await fetchBackend('/api/moments', { method: 'GET' });
      if (backendData && Array.isArray(backendData)) {
        return backendData;
      }
      return read();
    },

    add: async function (m) {
      await fetchBackend('/api/moments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toPayload(m))
      });
      var list = read();
      list.push(m);
      write(list);
      return m;
    },

    remove: async function (id) {
      await fetchBackend('/api/moments/' + encodeURIComponent(id), {
        method: 'DELETE'
      });
      var list = read().filter(function (m) { return m.id !== id; });
      return write(list);
    },

    update: async function (id, patch) {
      await fetchBackend('/api/moments/' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      var list = read().map(function (m) {
        if (m.id === id) {
          return Object.assign({}, m, patch);
        }
        return m;
      });
      write(list);
      return list.find(function (m) { return m.id === id; });
    },

    replaceAll: function (list) {
      return Promise.resolve(write(list));
    },

    importJSON: async function (text) {
      var incoming = G.parseMomentsJSON(text);
      var list = read();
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
      write(list);
      newMoments.forEach(function (m) {
        fetchBackend('/api/moments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(toPayload(m))
        });
      });
      return Promise.resolve({ total: list.length, added: added });
    },

    exportJSON: async function () {
      var backendData = await fetchBackend('/api/moments', { method: 'GET' });
      var source = (backendData && Array.isArray(backendData))
        ? backendData
        : read();
      return Promise.resolve(G.momentsToJSON(source));
    },

    clear: function () {
      return Promise.resolve(write([]));
    },

    onChange: function (cb) {
      listeners.push(cb);
      window.addEventListener('storage', function (e) {
        if (e.key === KEY) cb(read());
      });
    }
  };

  G.Store = Store;

  /* ---- optional Firebase sync (team can paste config in config.js) ----
     When window.MOMENTS_FIREBASE_CONFIG exists, moments sync live between
     the extension (once its adapter is wired) and this website. Default is
     local-only storage, zero setup, demo-ready. */
  if (window.MOMENTS_FIREBASE_CONFIG) {
    console.info('[moments] Firebase config detected — live sync adapter not wired yet (local store active).');
  }
})();
