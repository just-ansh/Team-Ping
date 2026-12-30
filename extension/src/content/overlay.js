/* moments — in-player capture overlay (classic script; Shadow DOM isolated) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});

  var MASCOT = '<svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">' +
    '<path d="M32 9c13.5 0 22 9.5 22 23 0 14.5-8.5 25-22 25S10 46.5 10 32C10 18.5 18.5 9 32 9z" fill="#FF8A65"/>' +
    '<path d="M32 9c1-5 5-7 8-5-2 2-2.5 5-2.5 7" fill="#3F8668"/>' +
    '<ellipse cx="24" cy="31" rx="3.2" ry="4.4" fill="#2E2A27"/><ellipse cx="40" cy="31" rx="3.2" ry="4.4" fill="#2E2A27"/>' +
    '<circle cx="25.2" cy="29.4" r="1.1" fill="#fff"/><circle cx="41.2" cy="29.4" r="1.1" fill="#fff"/>' +
    '<path d="M26.5 40.5c3.2 3.4 8.2 3.4 11.4 0" stroke="#2E2A27" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
    '<circle cx="17.5" cy="38" r="3.6" fill="#E9633F" opacity=".5"/><circle cx="46.5" cy="38" r="3.6" fill="#E9633F" opacity=".5"/></svg>';

  var STYLES = [
    ':host{all:initial}',
    '*{box-sizing:border-box;margin:0;padding:0;font-family:"Segoe UI",system-ui,sans-serif}',
    '.wrap{position:absolute;inset:0;pointer-events:none;z-index:70}',
    '.card{position:absolute;right:2.5%;bottom:9%;width:440px;max-width:52%;background:#FFF6EC;color:#2E2A27;',
    'border-radius:20px;padding:16px 18px 15px;pointer-events:auto;',
    'box-shadow:0 30px 60px rgba(5,3,12,.55),inset 0 0 0 1px rgba(255,255,255,.65);',
    'opacity:0;transform:translateY(14px) scale(.98);transition:.22s cubic-bezier(.2,.9,.3,1.2);visibility:hidden}',
    '.card.open{opacity:1;transform:none;visibility:visible}',
    '.peek{position:absolute;right:14px;top:-24px;filter:drop-shadow(0 6px 8px rgba(30,15,5,.4))}',
    '.head{display:flex;align-items:center;gap:9px;margin-bottom:11px}',
    '.head .t{font-size:16.5px;font-weight:800;letter-spacing:-.3px;flex:1}',
    '.time{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 11px;border-radius:999px;',
    'background:#FFE5DA;color:#B8441F;font-size:13px;font-weight:800;font-variant-numeric:tabular-nums}',
    '.x{width:28px;height:28px;border-radius:50%;border:none;background:#F3E7DA;color:#6B6058;font-size:15px;font-weight:700;cursor:pointer}',
    '.x:hover{background:#EADBC9}',
    'textarea{width:100%;min-height:74px;resize:none;border:2px solid #FFC9B3;border-radius:14px;background:#fff;',
    'padding:11px 13px;font-size:15.5px;line-height:1.4;color:#2E2A27;outline:none;font-family:inherit}',
    'textarea:focus{border-color:#FF8A65;box-shadow:0 0 0 4px rgba(255,138,101,.22)}',
    'textarea::placeholder{color:#B5A99E}',
    '.meta{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:11.5px;color:#6B6058;font-weight:600}',
    '.meta .ok{color:#3F8668;font-weight:800}',
    '.meta .sp{flex:1}',
    '.kbd{display:inline-flex;align-items:center;font-size:10px;font-weight:700;color:#6B6058;background:#fff;',
    'border:1px solid #E6D5C1;border-bottom-width:2px;border-radius:5px;padding:1px 5px;line-height:1.4}',
    '.tags{display:flex;align-items:center;gap:7px;margin-top:11px}',
    '.tags .lab{font-size:10.5px;font-weight:800;letter-spacing:.8px;color:#9C9087}',
    '.tag{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 12px;border-radius:999px;',
    'border:1.5px solid #E6D5C1;background:#fff;font-size:12.5px;font-weight:700;color:#6B6058;cursor:pointer;font-family:inherit}',
    '.tag[data-on="1"][data-tag="important"]{background:#FFE5DA;border-color:#FFC9B3;color:#B8441F}',
    '.tag[data-on="1"][data-tag="confusing"]{background:#FFF2CE;border-color:#FFE08F;color:#A06F0A}',
    '.tag[data-on="1"][data-tag="clip"]{background:#DFF1E8;border-color:#BFE2D2;color:#3F8668}',
    '.foot{display:flex;align-items:center;gap:9px;margin-top:13px}',
    '.btn{height:40px;border-radius:999px;font-size:13.5px;font-weight:750;border:none;cursor:pointer;font-family:inherit;',
    'display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 16px}',
    '.btn.ghost{background:#fff;border:1.5px solid #E6D5C1;color:#2E2A27}',
    '.btn.ghost:hover{background:#FFFBF5}',
    '.btn.coral{flex:1;background:linear-gradient(180deg,#FF9E7E,#F5744C);color:#fff;',
    'box-shadow:0 8px 18px rgba(233,99,63,.34),inset 0 1px 0 rgba(255,255,255,.4)}',
    '.btn.coral:active{transform:translateY(1px)}',
    '.toast{position:absolute;left:50%;bottom:12%;transform:translate(-50%,10px);pointer-events:none;',
    'display:flex;align-items:center;gap:8px;background:#2E2A27;color:#FFF6EC;border-radius:999px;',
    'padding:9px 17px;font-size:13.5px;font-weight:750;box-shadow:0 16px 36px rgba(0,0,0,.4);',
    'opacity:0;transition:.25s;white-space:nowrap}',
    '.toast.on{opacity:1;transform:translate(-50%,0)}',
    '.toast .dot{width:20px;height:20px;border-radius:50%;background:#49C08A;display:grid;place-items:center;',
    'color:#fff;font-size:11px;font-weight:900}'
  ].join('');

  var state = {
    host: null, shadow: null, card: null, ta: null, timeEl: null,
    tagBtns: [], toastEl: null, toastTimer: null,
    open: false, ctx: null, tag: null, wasPlaying: false, store: null, onSaved: null
  };

  function build() {
    if (state.host && state.host.isConnected) return;
    var root = G.Youtube.playerRoot();
    if (!root) return;
    if (state.host) state.host.remove();
    var host = document.createElement('div');
    host.id = 'moments-capture-host';
    host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:70';
    var shadow = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = STYLES;
    shadow.appendChild(style);

    var wrap = document.createElement('div');
    wrap.className = 'wrap';

    var card = document.createElement('div');
    card.className = 'card';
    card.innerHTML =
      '<div class="peek">' + MASCOT + '</div>' +
      '<div class="head"><span class="t">Capture Moment</span><span class="time" id="m-time">⏱ 0:00</span>' +
      '<button class="x" id="m-close" title="Cancel (Esc)">✕</button></div>' +
      '<textarea id="m-note" placeholder="What’s worth remembering? e.g. gradient descent = walking downhill 🏔️"></textarea>' +
      '<div class="meta"><span class="ok" id="m-paused">⏸ video paused ✓</span><span class="sp"></span>' +
      '<span class="kbd">Esc</span> cancel &nbsp;·&nbsp; <span class="kbd">Ctrl</span><span class="kbd">↵</span> save</div>' +
      '<div class="tags"><span class="lab">TAG IT</span>' +
      '<button class="tag" data-tag="important" data-on="0">🔥 important</button>' +
      '<button class="tag" data-tag="confusing" data-on="0">❓ confusing</button>' +
      '<button class="tag" data-tag="clip" data-on="0">📌 clip</button></div>' +
      '<div class="foot"><button class="btn ghost" id="m-quick">⚡ Quick Mark <span style="opacity:.6;font-weight:600">(no note)</span></button>' +
      '<button class="btn coral" id="m-save">Save Moment ↵</button></div>';
    wrap.appendChild(card);

    var toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = '<span class="dot">✓</span><span id="m-toast-text">Moment saved ✨</span>';
    wrap.appendChild(toast);

    shadow.appendChild(wrap);
    root.appendChild(host);

    state.host = host;
    state.shadow = shadow;
    state.card = card;
    state.ta = shadow.getElementById('m-note');
    state.timeEl = shadow.getElementById('m-time');
    state.toastEl = toast;
    state.tagBtns = Array.prototype.slice.call(shadow.querySelectorAll('.tag'));

    shadow.getElementById('m-close').addEventListener('click', function () { Overlay.cancel(); });
    shadow.getElementById('m-save').addEventListener('click', function () { Overlay.save(); });
    shadow.getElementById('m-quick').addEventListener('click', function () { Overlay.quickMark(); });
    state.tagBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-tag');
        state.tag = state.tag === id ? null : id;
        state.tagBtns.forEach(function (x) {
          x.setAttribute('data-on', x.getAttribute('data-tag') === state.tag ? '1' : '0');
        });
      });
    });
    bindKeys();
  }

  var keysBound = false;

  /* While the capture card is open, the page must not see any keys.
     YouTube's player shortcuts (k / j / l / m / f / / / n / t ...) otherwise
     fire while the user types the note: they steal focus, toggle mute/theater
     and even navigate to the next video — which breaks typing and Ctrl+Enter. */
  function bindKeys() {
    if (keysBound) return;
    keysBound = true;

    document.addEventListener('keydown', function (ev) {
      if (!state.open || ev.isComposing) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        Overlay.cancel();
        return;
      }
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        ev.stopPropagation();
        Overlay.save();
        return;
      }
      // block YouTube / the page from seeing any other key...
      ev.stopPropagation();
      // ...and if focus escaped the card, pull it back into the note field
      var path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
      if (state.host && path.indexOf(state.host) === -1 && state.ta) {
        try { state.ta.focus(); } catch (e) {}
      }
    }, true);

    document.addEventListener('keyup', function (ev) {
      if (!state.open || ev.isComposing) return;
      ev.stopPropagation();
    }, true);
  }

  var Overlay = {
    init: function (opts) {
      state.store = opts.store;
      state.onSaved = opts.onSaved || null;
    },

    isOpen: function () { return state.open; },

    open: function () {
      if (!G.Youtube.isWatchPage()) return false;
      // Never capture an ad's clock (or a player that has not loaded yet):
      // that silently saved moments at 0:00 and pinned them at the far left.
      if (G.Youtube.isAd && G.Youtube.isAd()) {
        Overlay.toast('Ad is playing — capture once your video resumes');
        return false;
      }
      if (G.Youtube.isReady && !G.Youtube.isReady()) {
        Overlay.toast('Video still loading — try again in a moment');
        return false;
      }
      var ctx = G.Youtube.context();
      if (!ctx) return false;
      build();
      if (!state.card) return false;
      if (state.open) { state.ta.focus(); return true; }
      state.ctx = ctx;
      state.tag = null;
      state.tagBtns.forEach(function (x) { x.setAttribute('data-on', '0'); });
      state.timeEl.textContent = '⏱ ' + G.formatTime(ctx.timestamp);
      state.ta.value = '';
      state.wasPlaying = G.Youtube.pause();
      state.card.classList.add('open');
      state.open = true;
      setTimeout(function () { try { state.ta.focus(); } catch (e) {} }, 60);
      return true;
    },

    close: function (resume) {
      if (!state.open) return;
      state.card.classList.remove('open');
      state.open = false;
      if (resume && state.wasPlaying) G.Youtube.play();
      state.wasPlaying = false;
    },

    cancel: function () {
      if (!state.open) return;
      Overlay.close(true);
      Overlay.toast('Cancelled — resumed ▶');
    },

    save: function () {
      if (!state.open || !state.ctx) return;
      var note = state.ta.value.trim();
      Overlay.commit(note, state.tag);
    },

    quickMark: function () {
      if (!state.open || !state.ctx) return;
      Overlay.commit('', state.tag);
    },

    /* Save a no-note moment at the current timestamp without opening the card
       (used by the Alt+Shift+Q command). Same ad/readiness guards as open(). */
    quickMarkNow: function () {
      if (!G.Youtube.isWatchPage()) return { ok: false, reason: 'not-watch' };
      if (G.Youtube.isAd && G.Youtube.isAd()) {
        Overlay.toast('Ad is playing — capture once your video resumes');
        return { ok: false, reason: 'ad' };
      }
      if (G.Youtube.isReady && !G.Youtube.isReady()) {
        Overlay.toast('Video still loading — try again in a moment');
        return { ok: false, reason: 'not-ready' };
      }
      var ctx = G.Youtube.context();
      if (!ctx) return { ok: false, reason: 'no-context' };
      var moment;
      try {
        moment = G.createMoment({
          videoId: ctx.videoId,
          videoTitle: ctx.videoTitle,
          videoUrl: ctx.videoUrl,
          thumbnail: ctx.thumbnail,
          timestamp: ctx.timestamp,
          note: '',
          tag: null
        });
      } catch (e) {
        Overlay.toast('Couldn’t save — try again');
        return { ok: false, reason: 'create' };
      }
      state.store.add(moment).then(function () {
        Overlay.toast('Quick mark saved ⚡');
        if (state.onSaved) state.onSaved(moment);
      }).catch(function () {
        Overlay.toast('Storage error — try again');
      });
      return { ok: true, id: moment.id };
    },

    commit: function (note, tag) {
      var ctx = state.ctx;
      var moment;
      try {
        moment = G.createMoment({
          videoId: ctx.videoId,
          videoTitle: ctx.videoTitle,
          videoUrl: ctx.videoUrl,
          thumbnail: ctx.thumbnail,
          timestamp: ctx.timestamp,
          note: note,
          tag: tag
        });
      } catch (e) {
        Overlay.toast('Couldn’t save — try again');
        return;
      }
      state.store.add(moment).then(function () {
        Overlay.close(true);
        Overlay.toast(note ? 'Moment saved ✨' : 'Quick mark saved ⚡');
        if (state.onSaved) state.onSaved(moment);
      }).catch(function () {
        Overlay.toast('Storage error — try again');
      });
    },

    toast: function (text) {
      if (!state.host) build();
      if (!state.toastEl) return;
      state.shadow.getElementById('m-toast-text').textContent = text;
      state.toastEl.classList.add('on');
      clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(function () {
        state.toastEl.classList.remove('on');
      }, 1900);
    }
  };

  G.Overlay = Overlay;
})();
