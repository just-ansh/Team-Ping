/* moments — progress-bar markers: hover preview + click Jump Back (classic script) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});

  var TAG_COLOR = { important: '#FF8A65', confusing: '#FFD166', clip: '#7FB69E' };

  var state = {
    layer: null,
    card: null,
    cardFor: null,
    moments: [],
    timer: null,
    initialized: false,
    store: null,
    chSig: ''
  };

  function chapterSignature() {
    if (!(G.Chapters && typeof G.Chapters.isEnabled === 'function' && G.Chapters.isEnabled())) return 'off';
    var chs = (typeof G.Chapters.list === 'function') ? G.Chapters.list() : [];
    return JSON.stringify(chs || []);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function ensureLayer() {
    var root = G.Youtube.playerRoot();
    if (!root) return null;
    if (state.layer && state.layer.isConnected && state.layer.__root === root) return state.layer;
    if (state.layer) state.layer.remove();
    var layer = document.createElement('div');
    layer.id = 'moments-markers-layer';
    layer.__root = root;
    layer.style.cssText = 'position:absolute;pointer-events:none;z-index:60;overflow:visible;';
    var style = document.createElement('style');
    style.textContent = [
      '.mk-pin{position:absolute;top:50%;width:12px;height:12px;border-radius:50%;transform:translate(-50%,-50%);',
      'border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5);pointer-events:auto;cursor:pointer;padding:0;}',
      '.mk-pin.chapter{background:#9C9087 !important;border-color:#fff;}',
      '.mk-pin:hover,.mk-pin:focus-visible{width:16px;height:16px;box-shadow:0 0 0 5px rgba(255,138,101,.35),0 3px 8px rgba(0,0,0,.5);outline:none;}',
      '.mk-card{position:absolute;bottom:calc(100% + 10px);width:280px;background:#FFFBF5;color:#2E2A27;border-radius:16px;',
      'padding:11px 13px 10px;box-shadow:0 18px 40px rgba(10,8,20,.5),inset 0 0 0 1px rgba(255,255,255,.6);',
      'pointer-events:auto;font-family:"Segoe UI",system-ui,sans-serif;text-align:left;z-index:5;}',
      '.mk-card .row{display:flex;align-items:center;gap:7px;margin-bottom:5px;}',
      '.mk-card .time{font-weight:800;font-size:13.5px;font-variant-numeric:tabular-nums;}',
      '.mk-card .tag{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;font-size:11px;font-weight:750;}',
      '.mk-card .note{font-size:14.5px;font-weight:600;line-height:1.35;letter-spacing:-.1px;',
      'display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;}',
      '.mk-card .note.empty{color:#9C9087;font-style:italic;font-weight:550;}',
      '.mk-card .foot{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px;padding-top:7px;border-top:1.5px dashed #E6D5C1;}',
      '.mk-card .hint{font-size:10.5px;color:#9C9087;font-weight:600;}',
      '.mk-card .jb{display:inline-flex;align-items:center;gap:4px;height:27px;padding:0 10px;border-radius:999px;',
      'background:linear-gradient(180deg,#FF9E7E,#F5744C);color:#fff;font-size:11.5px;font-weight:750;border:none;cursor:pointer;',
      'box-shadow:0 5px 12px rgba(233,99,63,.35),inset 0 1px 0 rgba(255,255,255,.4);font-family:inherit;}',
      '.mk-card .jb:active{transform:translateY(1px);}',
      '.mk-card .rm{display:inline-flex;align-items:center;gap:4px;height:27px;padding:0 10px;border-radius:999px;',
      'background:#fff;color:#B8441F;font-size:11.5px;font-weight:750;border:1.5px solid #FFC9B3;cursor:pointer;font-family:inherit;}',
      '.mk-card .rm:hover{background:#B8441F;border-color:#B8441F;color:#fff;}',
      '.mk-arrow{position:absolute;bottom:-5px;width:12px;height:12px;background:#FFFBF5;transform:rotate(45deg);border-radius:2px;}'
    ].join('');
    layer.appendChild(style);
    root.appendChild(layer);
    state.layer = layer;
    return layer;
  }

  /* Is the progress bar actually visible right now? YouTube autohides it via
     visibility/opacity/transform, not always width — so check the whole
     ancestor chain up to the player and the bar's position inside it. */
  function barVisible(bar, root) {
    var r = bar.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    var pr = root.getBoundingClientRect();
    if (r.bottom <= pr.top || r.top >= pr.bottom) return false;
    var el = bar;
    while (el) {
      var cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      if (el === root) break;
      el = el.parentElement;
    }
    return true;
  }

  function positionLayer() {
    var layer = ensureLayer();
    var root = G.Youtube.playerRoot();
    var bar = G.Youtube.progressBar();
    if (!layer) return false;
    // follow the progress bar: when it hides, the pins hide with it
    if (!root || !bar || !barVisible(bar, root)) {
      layer.style.display = 'none';
      hideCard();
      return false;
    }
    var pr = root.getBoundingClientRect();
    var br = bar.getBoundingClientRect();
    layer.style.display = '';
    layer.style.left = (br.left - pr.left) + 'px';
    layer.style.top = (br.top - pr.top) + 'px';
    layer.style.width = br.width + 'px';
    layer.style.height = Math.max(br.height, 12) + 'px';
    return true;
  }

  function hideCard() {
    if (state.card) { state.card.remove(); state.card = null; state.cardFor = null; }
  }

  function showCard(pin, m, pct) {
    if (state.cardFor === m.id && state.card) return;
    hideCard();
    var tag = m.tag && G.tagInfo ? G.tagInfo(m.tag) : null;
    var card = document.createElement('div');
    card.className = 'mk-card';
    var row = document.createElement('div');
    row.className = 'row';
    var time = document.createElement('span');
    time.className = 'time';
    time.textContent = '⏱ ' + G.formatTime(m.timestamp);
    row.appendChild(time);
    if (tag) {
      var t = document.createElement('span');
      t.className = 'tag';
      t.textContent = tag.emoji + ' ' + tag.label;
      t.style.background = tag.cls === 'imp' ? '#FFE5DA' : tag.cls === 'con' ? '#FFF2CE' : '#DFF1E8';
      t.style.color = tag.cls === 'imp' ? '#B8441F' : tag.cls === 'con' ? '#A06F0A' : '#3F8668';
      row.appendChild(t);
    }
    card.appendChild(row);
    var note = document.createElement('div');
    note.className = 'note' + (m.note ? '' : ' empty');
    note.textContent = m.note || 'Quick mark — no note yet';
    card.appendChild(note);
    var foot = document.createElement('div');
    foot.className = 'foot';
    var jb = document.createElement('button');
    jb.className = 'jb';
    jb.type = 'button';
    jb.textContent = 'Jump Back →';
    jb.addEventListener('click', function (ev) {
      ev.stopPropagation();
      jumpTo(m);
    });
    foot.appendChild(jb);
    var copyBtn = document.createElement('button');
    copyBtn.className = 'jb';
    copyBtn.type = 'button';
    copyBtn.textContent = 'Copy link';
    copyBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      copyMomentLink(m);
    });
    foot.appendChild(copyBtn);
    var removeBtn = document.createElement('button');
    removeBtn.className = 'rm';
    removeBtn.type = 'button';
    removeBtn.textContent = 'Remove';
    removeBtn.title = 'Delete this moment';
    removeBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      removeMoment(m);
    });
    foot.appendChild(removeBtn);
    card.appendChild(foot);
    var arrow = document.createElement('div');
    arrow.className = 'mk-arrow';
    card.appendChild(arrow);

    state.layer.appendChild(card);
    // center the card above its pin, clamped so it never leaves the bar
    var layerW = state.layer.offsetWidth || 1;
    var cardW = card.offsetWidth || 280;
    var half = cardW / 2;
    var pinX = (pct / 100) * layerW;
    var center = Math.min(Math.max(pinX, half), Math.max(half, layerW - half));
    card.style.left = center + 'px';
    card.style.transform = 'translateX(-50%)';
    arrow.style.left = (pinX - center + half) + 'px';
    arrow.style.transform = 'translateX(-50%) rotate(45deg)';

    state.card = card;
    state.cardFor = m.id;
  }

  function copyMomentLink(m) {
    if (!G.copyText || !G.momentLink) return;
    var url = G.momentLink(m);
    if (!url) return;
    G.copyText(url).then(function () {
      if (G.Overlay && G.Overlay.toast) G.Overlay.toast('Link copied 🔗');
    }).catch(function () {});
  }

  function jumpTo(m) {
    G.Youtube.seek(m.timestamp);
    G.Youtube.play();
    hideCard();
    if (G.Overlay && G.Overlay.toast) G.Overlay.toast('Jumped back to ' + G.formatTime(m.timestamp) + ' ⏪');
  }

  function removeMoment(m) {
    hideCard();
    if (!state.store || !state.store.remove) return;
    state.store.remove(m.id).then(function () {
      if (G.Overlay && G.Overlay.toast) G.Overlay.toast('Moment removed 🗑️');
    }).catch(function () {
      if (G.Overlay && G.Overlay.toast) G.Overlay.toast('Couldn’t remove — try again');
    });
  }

  function render() {
    var layer = ensureLayer();
    if (!layer) return;
    // clear pins (keep style node)
    Array.prototype.slice.call(layer.querySelectorAll('.mk-pin')).forEach(function (n) { n.remove(); });
    hideCard();
    var dur = G.Youtube.duration();
    var vid = G.Youtube.videoId();
    if (!vid || !dur) return;
    state.moments.forEach(function (m) {
      if (m.videoId !== vid) return;
      var pct = (m.timestamp / dur) * 100;
      if (pct < 0 || pct > 100) return;
      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'mk-pin';
      pin.style.left = pct + '%';
      pin.style.background = TAG_COLOR[m.tag] || '#FF8A65';
      pin.setAttribute('aria-label', 'Moment at ' + G.formatTime(m.timestamp));
      pin.title = G.formatTime(m.timestamp) + (m.note ? ' — ' + m.note : '');
      pin.addEventListener('mouseenter', function () { showCard(pin, m, pct); });
      pin.addEventListener('focus', function () { showCard(pin, m, pct); });
      pin.addEventListener('mouseleave', function () {
        // keep card if pointer moved into it
        setTimeout(function () {
          if (state.card && !state.card.matches(':hover')) hideCard();
        }, 120);
      });
      pin.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        jumpTo(m);
      });
      layer.appendChild(pin);
    });

    // virtual chapter pins (description timestamps), when chapters are enabled
    if (G.Chapters && typeof G.Chapters.isEnabled === 'function' && G.Chapters.isEnabled()) {
      var chs = (typeof G.Chapters.list === 'function') ? G.Chapters.list() : [];
      chs.forEach(function (c) {
        if (!c || !isFinite(c.timestamp) || c.timestamp < 0 || c.timestamp > dur) return;
        var pct = (c.timestamp / dur) * 100;
        if (pct < 0 || pct > 100) return;
        var pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'mk-pin chapter';
        pin.style.left = pct + '%';
        pin.title = (c.title ? c.title + ' — ' : '') + G.formatTime(c.timestamp);
        pin.setAttribute('aria-label', 'Chapter at ' + G.formatTime(c.timestamp));
        pin.addEventListener('click', function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          G.Youtube.seek(c.timestamp);
          G.Youtube.play();
          hideCard();
        });
        layer.appendChild(pin);
      });
    }
  }

  var Markers = {
    init: function (store) {
      if (state.initialized) return;
      state.initialized = true;
      state.store = store;
      store.list().then(function (list) { state.moments = list; render(); positionLayer(); });
      store.onChange(function (list) { state.moments = list; render(); positionLayer(); });
      // SPA / layout resilience
      window.addEventListener('resize', function () { positionLayer(); });
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () { positionLayer(); });
        var root = G.Youtube.playerRoot();
        if (root) ro.observe(root);
      }
      state.timer = setInterval(function () {
        var chSig = chapterSignature();
        if (chSig !== state.chSig) {
          state.chSig = chSig;
          render();
        }
        if (!positionLayer()) return;
        // duration can appear late (metadata load); re-render when it becomes available
        var dur = G.Youtube.duration();
        if (dur && state.layer.__dur !== dur) {
          state.layer.__dur = dur;
          render();
        }
      }, 300);
      document.addEventListener('yt-navigate-finish', function () {
        setTimeout(function () { state.layer && (state.layer.__dur = null); positionLayer(); render(); }, 400);
      });
    },

    refresh: function () {
      // re-read storage so a fresh save renders its pin immediately,
      // without waiting for the async storage.onChanged round-trip
      if (state.store && state.store.list) {
        state.store.list().then(function (list) {
          state.moments = list;
          render();
          positionLayer();
        }).catch(function () {});
        return;
      }
      render();
      positionLayer();
    },

    setMoments: function (list) {
      state.moments = list;
      render();
    }
  };

  G.Markers = Markers;
})();
