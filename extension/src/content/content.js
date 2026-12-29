/* moments — content script entry: wiring, SPA safety, messages, shortcuts */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});
  var store = G.Store;
  var navTimer = null;
  var lastHref = location.href;

  function currentVideoCount() {
    var vid = G.Youtube.videoId();
    if (!vid) return Promise.resolve(0);
    return store.list().then(function (list) {
      return list.filter(function (m) { return m.videoId === vid; }).length;
    });
  }

  function syncBadge() {
    currentVideoCount().then(function (count) {
      try {
        chrome.runtime.sendMessage({ type: 'momentSaved', count: count });
      } catch (e) { /* extension context invalidated */ }
    });
  }

  function hello() {
    try {
      chrome.runtime.sendMessage({ type: 'hello' });
    } catch (e) { /* ignore */ }
  }

  function onNavigate() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    if (G.Overlay) G.Overlay.close(false);
    hello();
    syncBadge();
    setTimeout(function () {
      if (G.Markers) G.Markers.refresh();
    }, 500);
  }

  function boot() {
    hello();
    G.Overlay.init({
      store: store,
      onSaved: function () { syncBadge(); if (G.Markers) G.Markers.refresh(); }
    });
    G.Markers.init(store);
    if (G.SpeedPill) G.SpeedPill.init(store);
    syncBadge();

    // SPA navigation (YouTube is a SPA; yt-navigate-finish + href poll as belt & braces)
    document.addEventListener('yt-navigate-finish', onNavigate);
    setInterval(function () {
      if (location.href !== lastHref) onNavigate();
    }, 700);

    // in-page shortcut fallback (commands are global, but keydown covers edge cases)
    document.addEventListener('keydown', function (ev) {
      if (ev.altKey && ev.shiftKey && (ev.key === 'M' || ev.key === 'm')) {
        ev.preventDefault();
        ev.stopPropagation();
        G.Overlay.open();
      }
    }, true);

    // messages from background / side panel
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (msg.type === 'openCapture') {
        G.Overlay.open();
        sendResponse({ ok: true });
        return false;
      }
      if (msg.type === 'seek') {
        G.Youtube.seek(msg.timestamp);
        G.Youtube.play();
        if (G.Overlay) G.Overlay.toast('⏪ ' + G.formatTime(msg.timestamp));
        sendResponse({ ok: true });
        return false;
      }
      if (msg.type === 'getState') {
        sendResponse({ ok: true, videoId: G.Youtube.videoId(), title: G.Youtube.title() });
        return false;
      }
      return false;
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
