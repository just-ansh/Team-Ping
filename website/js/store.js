/* moments — website storage (localStorage-first, Firebase hook ready) */
(function () {
  'use strict';
  var G = (window.Moments = window.Moments || {});
  var KEY = 'moments.v1';
  var listeners = [];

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

  var Store = {
    list: function () { return Promise.resolve(read()); },

    add: function (m) {
      var list = read();
      list.push(m);
      return Promise.resolve(write(list)).then(function () { return m; });
    },

    remove: function (id) {
      return Promise.resolve(write(read().filter(function (m) { return m.id !== id; })));
    },

    replaceAll: function (list) {
      return Promise.resolve(write(list));
    },

    importJSON: function (text) {
      var incoming = G.parseMomentsJSON(text);
      var list = read();
      var seen = new Set(list.map(function (m) { return m.id; }));
      var added = 0;
      incoming.forEach(function (m) {
        if (!seen.has(m.id)) { list.push(m); seen.add(m.id); added += 1; }
      });
      write(list);
      return Promise.resolve({ total: list.length, added: added });
    },

    exportJSON: function () {
      return Promise.resolve(G.momentsToJSON(read()));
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
     local-only so the demo works with zero setup. */
  if (window.MOMENTS_FIREBASE_CONFIG) {
    console.info('[moments] Firebase config detected — live sync adapter not wired yet (local store active).');
  }
})();
