/* moments — description chapter pins (virtual; toggle via settings.v1.chapters.enabled) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});
  var store = G.Store;

  var state = {
    enabled: false,
    entries: []
  };

  function defaultCfg() {
    return { enabled: false };
  }

  function loadCfg() {
    if (!store || !store.getSettings) return Promise.resolve(defaultCfg());
    return store.getSettings().then(function (s) {
      return { enabled: !!(s && s.chapters && s.chapters.enabled) };
    });
  }

  function parseTime(str) {
    var m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(String(str || '').trim());
    if (!m) return null;
    if (m[3] != null) {
      // h:mm:ss
      return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    }
    // m:ss
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function parseChapters(text) {
    var out = [];
    if (!text) return out;
    var re = /^\s*(\d+):(\d{2})(?::(\d{2}))?\s+(.+)$/gm;
    var m;
    while ((m = re.exec(text)) !== null) {
      var t = parseTime(m[1] + ':' + m[2] + (m[3] != null ? ':' + m[3] : ''));
      if (t == null) continue;
      var title = (m[4] || '').trim();
      if (!title) continue;
      out.push({ timestamp: t, title: title });
    }
    // sort + dedupe by timestamp (keep first)
    out.sort(function (a, b) { return a.timestamp - b.timestamp; });
    var seen = {};
    return out.filter(function (c) {
      if (seen[c.timestamp]) return false;
      seen[c.timestamp] = true;
      return true;
    });
  }

  function descriptionText() {
    try {
      var el = document.querySelector('#description-inner');
      if (el && el.textContent) return el.textContent;
    } catch (e) { /* ignore */ }
    return null;
  }

  var lastSig = '';

  function refresh() {
    var vid = G.Youtube && G.Youtube.videoId ? G.Youtube.videoId() : null;
    var next = [];
    if (vid) next = parseChapters(descriptionText());
    var sig = vid + '|' + JSON.stringify(next);
    if (sig === lastSig) return;
    lastSig = sig;
    state.entries = next;
    if (state.enabled && G.Markers && G.Markers.refresh) G.Markers.refresh();
  }

  function isEnabled() {
    return state.enabled;
  }

  function list() {
    if (!state.enabled) return [];
    return state.entries || [];
  }

  function init(storeRef) {
    store = storeRef || store;
    loadCfg().then(function (cfg) {
      state.enabled = !!cfg.enabled;
      if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area !== 'local' || !changes['settings.v1']) return;
          var s = changes['settings.v1'] && changes['settings.v1'].newValue;
          if (s && s.chapters && typeof s.chapters.enabled === 'boolean') {
            state.enabled = s.chapters.enabled;
          }
          if (G.Markers && G.Markers.refresh) G.Markers.refresh();
        });
      }
    });
    // refresh periodically (description loads late on SPA navigation)
    setInterval(refresh, 2000);
    document.addEventListener('yt-navigate-finish', function () {
      setTimeout(refresh, 500);
    });
    refresh();
  }

  G.Chapters = { init: init, isEnabled: isEnabled, list: list };
})();
