/* moments — website storage (backend-first with localStorage cache/fallback) */
(function () {
  'use strict';
  var G = (window.Moments = window.Moments || {});
  var KEY = 'moments.v1';
  var DEMO_IDS_KEY = 'moments.demo-ids.v1';
  var DEMO_STATE_KEY = 'moments.demo-state.v1';
  var listeners = [];
  var statusListeners = [];
  var BACKEND_URL = (window.MOMENTS_BACKEND_URL && window.MOMENTS_BACKEND_URL !== 'null')
    ? window.MOMENTS_BACKEND_URL
    : '';
  var backendStatus = BACKEND_URL ? 'connecting' : 'local';

  var LEGACY_DEMO_VIDEOS = {
    'gradient-descent': true,
    'css-grid-10': true,
    'climate-briefing': true
  };

  function read() {
    try {
      var arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function cacheWrite(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage full/blocked */ }
  }

  function readDemoIds() {
    try {
      var arr = JSON.parse(localStorage.getItem(DEMO_IDS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function writeDemoIds(ids) {
    try { localStorage.setItem(DEMO_IDS_KEY, JSON.stringify(ids)); } catch (e) { /* storage full/blocked */ }
  }

  function readDemoState() {
    try {
      var s = localStorage.getItem(DEMO_STATE_KEY);
      return s === 'on' || s === 'off' ? s : 'off';
    } catch (e) { return 'off'; }
  }

  function writeDemoState(state) {
    try { localStorage.setItem(DEMO_STATE_KEY, state); } catch (e) { /* storage full/blocked */ }
  }

  function write(list) {
    cacheWrite(list);
    listeners.forEach(function (cb) { cb(list); });
    return list;
  }

  function setStatus(next) {
    if (backendStatus === next) return;
    backendStatus = next;
    statusListeners.forEach(function (cb) {
      try { cb(next); } catch (e) { /* ignore listener errors */ }
    });
  }

  /* Older builds auto-seeded demo moments into localStorage only. Remove that
     stale cache once so it can't masquerade as real data while the backend is
     offline. Explicit demo loads are unaffected (they are saved via the API). */
  (function cleanupLegacyAutoSeed() {
    try {
      if (!localStorage.getItem('moments.seeded.v1')) return;
      localStorage.removeItem('moments.seeded.v1');
      var arr = read();
      var allDemo = arr.length > 0 && arr.every(function (m) {
        return m && LEGACY_DEMO_VIDEOS[m.videoId];
      });
      if (allDemo) localStorage.removeItem(KEY);
    } catch (e) { /* ignore */ }
  })();

  async function fetchBackend(path, options) {
    if (!BACKEND_URL) return { ok: false, skipped: true, status: 0, data: null };
    try {
      var opts = Object.assign({ cache: 'no-store' }, options || {});
      var resp = await fetch(BACKEND_URL + path, opts);
      var data = null;
      if (resp.status !== 204) {
        try { data = await resp.json(); } catch (e) { data = null; }
      }
      return { ok: resp.ok, status: resp.status, data: data };
    } catch (e) {
      return { ok: false, status: 0, data: null, error: String(e) };
    }
  }

  function backendError(res, fallback) {
    var detail = res && res.data && res.data.detail;
    if (detail && typeof detail !== 'string') detail = fallback;
    return new Error(detail || fallback || 'Backend unavailable');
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
      if (!BACKEND_URL) return read();
      var res = await fetchBackend('/api/moments', { method: 'GET' });
      if (res.ok && Array.isArray(res.data)) {
        cacheWrite(res.data);
        setStatus('online');
        return res.data;
      }
      setStatus('offline');
      return read();
    },

    add: async function (m) {
      if (!BACKEND_URL) {
        var local = read();
        local.push(m);
        return write(local);
      }
      var res = await fetchBackend('/api/moments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toPayload(m))
      });
      if (!res.ok) {
        setStatus('offline');
        throw backendError(res, 'Backend unavailable — moment not saved');
      }
      setStatus('online');
      var saved = res.data || m;
      var list = read().filter(function (x) { return x.id !== saved.id; });
      list.push(saved);
      return write(list);
    },

    remove: async function (id) {
      if (BACKEND_URL) {
        var res = await fetchBackend('/api/moments/' + encodeURIComponent(id), {
          method: 'DELETE'
        });
        if (!res.ok && res.status !== 404) {
          setStatus('offline');
          throw backendError(res, 'Backend unavailable — moment not deleted');
        }
        setStatus('online');
      }
      var list = read().filter(function (m) { return m.id !== id; });
      return write(list);
    },

    update: async function (id, patch) {
      if (BACKEND_URL) {
        var res = await fetchBackend('/api/moments/' + encodeURIComponent(id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch)
        });
        if (!res.ok) {
          setStatus('offline');
          throw backendError(res, 'Backend unavailable — moment not updated');
        }
        setStatus('online');
      }
      var list = read().map(function (m) {
        if (m.id === id) {
          return Object.assign({}, m, patch);
        }
        return m;
      });
      write(list);
      return list.find(function (m) { return m.id === id; });
    },

    replaceAll: async function (list) {
      list = Array.isArray(list) ? list : [];
      if (!BACKEND_URL) return write(list);
      var res = await fetchBackend('/api/moments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(list.map(toPayload))
      });
      if (!res.ok) {
        setStatus('offline');
        throw backendError(res, 'Backend unavailable — could not replace moments');
      }
      setStatus('online');
      var saved = (res.data && Array.isArray(res.data)) ? res.data : list;
      return write(saved);
    },

    /* ---------- Demo data toggle ---------- */

    getDemoState: function () {
      return readDemoState();
    },

    demoIds: function () {
      return readDemoIds();
    },

    seedDemo: async function () {
      var current = await Store.list();
      var demoVideos = { 'gradient-descent': true, 'css-grid-10': true, 'climate-briefing': true };
      function isLegacyDemo(m) {
        return m && demoVideos[m.videoId] && (m.thumbnail === null || m.thumbnail === undefined);
      }

      // Clean up any leftover legacy demo moments (random-uuid ids from old builds).
      var legacyIds = current.filter(isLegacyDemo).map(function (m) { return m.id; });
      if (BACKEND_URL && legacyIds.length) {
        for (var li = 0; li < legacyIds.length; li++) {
          await fetchBackend('/api/moments/' + encodeURIComponent(legacyIds[li]), { method: 'DELETE' });
        }
      }
      current = current.filter(function (m) { return !isLegacyDemo(m); });

      var currentIds = new Set(current.map(function (m) { return m.id; }));
      var seed = G.seedMoments();
      var newMoments = seed.filter(function (m) { return !currentIds.has(m.id); });

      if (newMoments.length) {
        if (BACKEND_URL) {
          var res = await fetchBackend('/api/moments/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newMoments.map(toPayload))
          });
          if (!res.ok) {
            setStatus('offline');
            throw backendError(res, 'Backend unavailable — demo data not loaded');
          }
          setStatus('online');
        }
      }

      var combined = current.concat(newMoments);
      write(combined);

      var ids = G.demoMomentIds ? G.demoMomentIds() : [];
      writeDemoIds(ids);
      writeDemoState('on');
      return { total: combined.length, added: newMoments.length };
    },

    clearDemo: async function () {
      var demoIds = readDemoIds();
      var current = await Store.list();
      var demoIdSet = new Set(demoIds);
      var demoVideos = { 'gradient-descent': true, 'css-grid-10': true, 'climate-briefing': true };
      function isLegacyDemo(m) {
        return m && demoVideos[m.videoId] && (m.thumbnail === null || m.thumbnail === undefined);
      }

      // Collect all demo moment ids (stable + legacy).
      var toRemove = [];
      current.forEach(function (m) {
        if (demoIdSet.has(m.id) || isLegacyDemo(m)) toRemove.push(m.id);
      });

      if (BACKEND_URL && toRemove.length) {
        for (var i = 0; i < toRemove.length; i++) {
          var delRes = await fetchBackend('/api/moments/' + encodeURIComponent(toRemove[i]), {
            method: 'DELETE'
          });
          if (!delRes.ok && delRes.status !== 404) {
            setStatus('offline');
            throw backendError(delRes, 'Backend unavailable — demo data not removed');
          }
        }
        setStatus('online');
      }

      // Remove demo moments from local cache. Never touches real user moments.
      var next = current.filter(function (m) {
        return !demoIdSet.has(m.id) && !isLegacyDemo(m);
      });
      write(next);

      writeDemoIds([]);
      writeDemoState('off');
      return { total: next.length, removed: current.length - next.length };
    },

    importJSON: async function (text) {
      var incoming = G.parseMomentsJSON(text);
      var current = await Store.list();
      var seen = new Set(current.map(function (m) { return m.id; }));
      var newMoments = [];
      incoming.forEach(function (m) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          newMoments.push(m);
        }
      });
      if (newMoments.length && BACKEND_URL) {
        var res = await fetchBackend('/api/moments/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newMoments.map(toPayload))
        });
        if (!res.ok) {
          setStatus('offline');
          throw backendError(res, 'Backend unavailable — import not saved');
        }
        setStatus('online');
        var result = res.data || {};
        await Store.list();
        return {
          total: result.total,
          added: result.added || 0,
          skipped: result.skipped || 0
        };
      }
      var incoming = G.parseMomentsJSON(parsed);
      var current = await Store.list();
      var seen = new Set(current.map(function (m) { return m.id; }));
      var added = 0;
      var skipped = 0;
      incoming.forEach(function (m) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          current.push(m);
          added += 1;
        } else {
          skipped += 1;
        }
      });
      write(current);
      return { total: current.length, added: added, skipped: skipped };
    },

    exportJSON: async function () {
      if (BACKEND_URL) {
        var res = await fetchBackend('/api/moments/export', { method: 'GET' });
        if (res.ok && res.data) {
          setStatus('online');
          return JSON.stringify(res.data, null, 2);
        }
        setStatus('offline');
      }
      return G.momentsToJSON(read());
    },

    clear: function () {
      return Store.replaceAll([]);
    },

    /* ---------- Tags (built-in + custom) ---------- */
    Tags: {
      list: async function () {
        if (!BACKEND_URL) {
          var local = [];
          try {
            local = JSON.parse(localStorage.getItem('tags.v1') || '[]');
          } catch (e) { local = []; }
          return Array.isArray(local) ? local : [];
        }
        var res = await fetchBackend('/api/tags', { method: 'GET' });
        if (res.ok && Array.isArray(res.data)) {
          res.data.forEach(function (t) {
            try { G.registerTag(t); } catch (e) { /* ignore */ }
          });
          setStatus('online');
          return res.data;
        }
        setStatus('offline');
        return [];
      },

      add: async function (tag) {
        if (!BACKEND_URL) {
          var local = [];
          try { local = JSON.parse(localStorage.getItem('tags.v1') || '[]'); } catch (e) { local = []; }
          var def = Object.assign({ id: G.uid(), moment_count: 0 }, tag);
          local.push(def);
          try { localStorage.setItem('tags.v1', JSON.stringify(local)); } catch (e) { /* storage full/blocked */ }
          try { G.registerTag(def); } catch (e) { /* ignore */ }
          return def;
        }
        var res = await fetchBackend('/api/tags', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(tag)
        });
        if (!res.ok) {
          setStatus('offline');
          throw backendError(res, 'Backend unavailable — tag not created');
        }
        setStatus('online');
        var saved = res.data || tag;
        try { G.registerTag(saved); } catch (e) { /* ignore */ }
        return saved;
      },

      update: async function (id, patch) {
        if (!BACKEND_URL) {
          var local = [];
          try { local = JSON.parse(localStorage.getItem('tags.v1') || '[]'); } catch (e) { local = []; }
          var idx = local.findIndex(function (t) { return t && t.id === id; });
          if (idx === -1) throw new Error('Tag not found');
          local[idx] = Object.assign({}, local[idx], patch);
          try { localStorage.setItem('tags.v1', JSON.stringify(local)); } catch (e) { /* ignore */ }
          try { G.registerTag(local[idx]); } catch (e) { /* ignore */ }
          return local[idx];
        }
        var res = await fetchBackend('/api/tags/' + encodeURIComponent(id), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch)
        });
        if (!res.ok) {
          setStatus('offline');
          throw backendError(res, 'Backend unavailable — tag not updated');
        }
        setStatus('online');
        var saved = res.data;
        try { G.registerTag(saved); } catch (e) { /* ignore */ }
        return saved;
      },

      remove: async function (id) {
        if (BACKEND_URL) {
          var res = await fetchBackend('/api/tags/' + encodeURIComponent(id), {
            method: 'DELETE'
          });
          if (!res.ok && res.status !== 404) {
            setStatus('offline');
            throw backendError(res, 'Backend unavailable — tag not deleted');
          }
          setStatus('online');
        }
        var local = [];
        try { local = JSON.parse(localStorage.getItem('tags.v1') || '[]'); } catch (e) { local = []; }
        local = local.filter(function (t) { return t && t.id !== id; });
        try { localStorage.setItem('tags.v1', JSON.stringify(local)); } catch (e) { /* ignore */ }
        // Unregister from the model so it is no longer accepted as a tag.
        if (G.TAG_BY_ID && G.TAG_BY_ID[id]) {
          delete G.TAG_BY_ID[id];
          G.TAGS = G.TAGS.filter(function (t) { return t && t.id !== id; });
        }
        return true;
      }
    },

    getStatus: function () {
      return backendStatus;
    },

    onStatus: function (cb) {
      statusListeners.push(cb);
    },

    onChange: function (cb) {
      listeners.push(cb);
      window.addEventListener('storage', function (e) {
        if (e.key === KEY) cb(read());
      });
    }
  };

  G.Store = Store;

  /* ---- optional Firebase sync (team can paste config in config.js) ---- */
  if (window.MOMENTS_FIREBASE_CONFIG) {
    console.info('[moments] Firebase config detected — live sync adapter not wired yet (local store active).');
  }
})();
