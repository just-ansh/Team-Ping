/* moments — in-player tools chip: A–B loop, queue add (classic script; isolated world) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});
  var store = G.Store;

  var state = {
    host: null,
    root: null,
    cfg: { queueEnabled: false },
    loopA: null,
    loopB: null,
    keyBound: false,
    lastHref: location.href
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function defaultCfg() {
    return { queueEnabled: false };
  }

  function loadCfg() {
    if (!store || !store.getSettings) return Promise.resolve(defaultCfg());
    return store.getSettings().then(function (s) {
      return { queueEnabled: !!(s && s.queue && s.queue.enabled) };
    });
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var m = Math.floor(sec / 60);
    var ss = sec % 60;
    return m + ':' + (ss < 10 ? '0' + ss : ss);
  }

  function loopLabel() {
    if (state.loopA == null && state.loopB == null) return 'Loop: none';
    if (state.loopA == null || state.loopB == null) return 'Loop: set end';
    return 'Loop ' + fmtTime(state.loopA) + '–' + fmtTime(state.loopB) + ' 🔁';
  }

  function loopEnabled() {
    return state.loopA != null && state.loopB != null && state.loopB > state.loopA;
  }

  function onWatchPage() {
    return !!(G.Youtube && G.Youtube.videoId && G.Youtube.videoId());
  }

  function inAd() {
    var root = G.Youtube && G.Youtube.playerRoot ? G.Youtube.playerRoot() : null;
    return !!(root && root.classList && root.classList.contains('ad-showing'));
  }

  function video() {
    if (!onWatchPage()) return null;
    if (G.Youtube && G.Youtube.video) return G.Youtube.video();
    return null;
  }

  function currentTime() {
    var v = video();
    if (v && isFinite(v.currentTime)) return v.currentTime;
    return null;
  }

  function setLoop(a, b) {
    state.loopA = (a == null) ? null : Math.max(0, Number(a) || 0);
    state.loopB = (b == null) ? null : Math.max(0, Number(b) || 0);
    if (state.loopA != null && state.loopB != null && state.loopB <= state.loopA) {
      state.loopB = null;
    }
  }

  function clickChip() {
    var t = currentTime();
    if (t == null) return;
    if (state.loopA == null) {
      setLoop(t, null);
    } else if (state.loopB == null) {
      if (t > state.loopA + 0.2) setLoop(state.loopA, t);
      else setLoop(t, null); // clicked earlier than A: restart at this point
    } else {
      setLoop(null, null); // third click clears
    }
  }

  function ignoreKey(e) {
    if (G.Overlay && G.Overlay.isOpen && G.Overlay.isOpen()) return true;
    var t = e.target;
    if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return true;
    if (e.ctrlKey || e.altKey || e.metaKey) return true;
    return false;
  }

  function keyHandler(ev) {
    if (ignoreKey(ev)) return;
    if (ev.isComposing) return;
    if (!onWatchPage()) return;
    var t = currentTime();
    if (t == null) return;
    if (ev.code === 'BracketLeft') {
      setLoop(t, null); // [ (re)sets the loop start
      refreshLoopBtn();
    } else if (ev.code === 'BracketRight') {
      if (state.loopA == null) return;
      if (t > state.loopA + 0.2) {
        setLoop(state.loopA, t); // ] sets/updates the loop end
        refreshLoopBtn();
      }
    }
  }

  function refreshLoopBtn() {
    if (!state.host) return;
    var btn = state.host.querySelector('.moments-pt-btn[data-pt="loop"]');
    if (btn) btn.textContent = loopLabel();
  }

  function refreshQueueBtn() {
    if (!state.host) return;
    var btn = state.host.querySelector('.moments-pt-btn[data-pt="queue"]');
    if (btn) btn.style.display = state.cfg.queueEnabled ? '' : 'none';
  }

  function resetForNavigation() {
    setLoop(null, null);
    refreshLoopBtn();
  }

  function addCurrent() {
    try {
      chrome.runtime.sendMessage({ type: 'addCurrentVideo' }, function (resp) {
        if (!resp || !resp.ok) {
          if (G.Overlay && G.Overlay.toast) G.Overlay.toast('Open a YouTube video to queue it');
          return;
        }
        if (store && store.addToQueue) {
          store.addToQueue(resp.item).then(function () {
            if (G.Overlay && G.Overlay.toast) G.Overlay.toast('Added to Up Next 🎬');
          });
        }
      });
    } catch (e) { /* extension context invalidated */ }
  }

  function build() {
    var root = G.Youtube.playerRoot();
    if (!root) return null;
    if (state.host && state.host.isConnected && state.host.__root === root) return state.host;
    if (state.host) { state.host.remove(); }
    var host = el('div', 'moments-player-tools');
    host.id = 'moments-player-tools';
    host.style.cssText = 'position:absolute;top:10px;left:12px;display:flex;align-items:center;gap:4px;z-index:65;';
    host.__root = root;

    var style = el('style');
    style.textContent = [
      '.moments-player-tools{position:absolute;top:10px;left:12px;display:flex;align-items:center;gap:4px;z-index:65;}',
      '.moments-pt-btn{border:none;cursor:pointer;font-family:inherit;font-size:12px;font-weight:750;',
      'background:rgba(46,42,39,.85);color:#FFF6EC;padding:6px 10px;border-radius:999px;',
      'box-shadow:0 2px 8px rgba(0,0,0,.25);}',
      '.moments-pt-btn:hover{background:rgba(46,42,39,.95)}'
    ].join('');
    host.appendChild(style);

    var loopBtn = el('button', 'moments-pt-btn');
    loopBtn.type = 'button';
    loopBtn.setAttribute('data-pt', 'loop');
    loopBtn.textContent = loopLabel();
    loopBtn.title = 'A–B loop: [ sets start, ] sets end, click cycles';
    loopBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      clickChip();
      refreshLoopBtn();
    });

    var queueBtn = el('button', 'moments-pt-btn');
    queueBtn.type = 'button';
    queueBtn.setAttribute('data-pt', 'queue');
    queueBtn.textContent = '+Queue';
    queueBtn.title = 'Add current video to Up Next queue';
    queueBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      addCurrent();
    });

    host.appendChild(loopBtn);
    host.appendChild(queueBtn);
    root.appendChild(host);
    state.host = host;
    state.root = root;
    refreshLoopBtn();
    refreshQueueBtn();
    if (!onWatchPage()) host.style.display = 'none';
    return host;
  }

  function enforceLoop() {
    if (!loopEnabled() || !onWatchPage() || inAd()) return;
    var v = video();
    if (!v || !isFinite(v.currentTime)) return;
    if (v.currentTime >= state.loopB - 0.05) {
      try { v.currentTime = state.loopA; } catch (e) { /* ignore */ }
    }
  }

  function init(storeRef) {
    store = storeRef || store;

    if (!state.keyBound) {
      state.keyBound = true;
      document.addEventListener('keydown', keyHandler, true);
      document.addEventListener('yt-navigate-finish', function () {
        resetForNavigation();
      });
    }

    if (store && store.getSettings) loadCfg().then(function (cfg) {
      state.cfg = cfg || defaultCfg();
      refreshQueueBtn();
      if (!state.host) build();
    });

    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local' || !changes['settings.v1']) return;
        var s = changes['settings.v1'].newValue;
        state.cfg = { queueEnabled: !!(s && s.queue && s.queue.enabled) };
        refreshQueueBtn();
      });
    }

    // keep host attached to the current player root (SPA), hide on non-watch pages,
    // and enforce the A–B loop on the current video
    setInterval(function () {
      if (location.href !== state.lastHref) {
        state.lastHref = location.href;
        resetForNavigation();
      }
      enforceLoop();
      var root = G.Youtube.playerRoot();
      if (!root) {
        if (state.host && state.host.isConnected) { state.host.remove(); state.host = null; }
        return;
      }
      if (!state.host || state.host.parentNode !== root || state.host.__root !== root) {
        if (state.host) { state.host.remove(); state.host = null; }
        build();
      }
      if (state.host) {
        var want = onWatchPage();
        var cur = state.host.style.display;
        if (want && cur === 'none') state.host.style.display = 'flex';
        else if (!want && cur !== 'none') state.host.style.display = 'none';
      }
    }, 250);
  }

  G.PlayerTools = { init: init };
})();
