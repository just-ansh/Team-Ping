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
    if (G.PlayerTools) G.PlayerTools.init(store);
    syncBadge();
    // keep the toolbar badge in sync when moments are removed elsewhere (e.g. side panel)
    store.onChange(function () { syncBadge(); });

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

    // watch for video end; the background advances the Up Next queue
    setInterval(function () {
      var v = G.Youtube.video();
      if (!v || v.__momentsQueueWatched) return;
      v.__momentsQueueWatched = true;
      v.addEventListener('ended', function () {
        var vid = G.Youtube.videoId();
        if (!vid) return;
        store.getSettings().then(function (s) {
          if (!(s && s.queue && s.queue.enabled)) return;
          try {
            chrome.runtime.sendMessage({ type: 'queueAdvance', videoId: vid });
          } catch (e) { /* ignore */ }
        });
      });
    }, 500);

    // messages from background / side panel
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (msg.type === 'openCapture') {
        var opened = G.Overlay.open();
        sendResponse({ ok: true, opened: Boolean(opened) });
        return false;
      }
      if (msg.type === 'quickMark') {
        var qm = G.Overlay && G.Overlay.quickMarkNow ? G.Overlay.quickMarkNow() : null;
        sendResponse({ ok: !!(qm && qm.ok), reason: (qm && qm.reason) || null });
        return false;
      }
      if (msg.type === 'seek') {
        // Guard against an SPA navigation race between background check and seek
        if (msg.videoId && G.Youtube.videoId() !== msg.videoId) {
          sendResponse({ ok: false });
          return false;
        }
        var seeked = G.Youtube.seek(msg.timestamp);
        if (seeked) {
          G.Youtube.play();
          if (G.Overlay) G.Overlay.toast('⏪ ' + G.formatTime(msg.timestamp));
        }
        sendResponse({ ok: Boolean(seeked) });
        return false;
      }
      if (msg.type === 'getState') {
        sendResponse({ ok: true, videoId: G.Youtube.videoId(), title: G.Youtube.title() });
        return false;
      }
      if (msg.type === 'addCurrentVideo') {
        // build a queue item for the currently watched video (if any)
        var ctx = G.Youtube.context();
        if (!ctx || !ctx.videoId) {
          sendResponse({ ok: false, error: 'not on a video' });
          return false;
        }
        sendResponse({ ok: true, item: {
          id: ctx.videoId,
          videoId: ctx.videoId,
          videoUrl: ctx.videoUrl,
          videoTitle: ctx.videoTitle,
          thumbnail: ctx.thumbnail,
          addedAt: Date.now()
        } });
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
