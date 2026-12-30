/* moments — in-player speed pill (classic script; isolated world) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});
  var store = G.Store;

  var RATES = [1.5, 2, 3, 4, 5];

  var state = {
    host: null,
    root: null,
    cfg: { enabled: false, rate: 2, adEnabled: false, adRate: 5 },
    menuOpen: false
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function defaultCfg() {
    return { enabled: false, rate: 2, adEnabled: false, adRate: 5 };
  }

  function loadCfg() {
    if (!store || !store.getSettings) return Promise.resolve(defaultCfg());
    return store.getSettings().then(function (s) {
      var sp = (s && s.speed) || {};
      var cfg = defaultCfg();
      if (typeof sp.enabled === 'boolean') cfg.enabled = sp.enabled;
      if (typeof sp.rate === 'number' && sp.rate > 0) cfg.rate = sp.rate;
      if (typeof sp.adEnabled === 'boolean') cfg.adEnabled = sp.adEnabled;
      if (typeof sp.adRate === 'number' && sp.adRate > 0) cfg.adRate = sp.adRate;
      return cfg;
    });
  }

  function persist() {
    if (!store || !store.setSettings) return;
    return store.setSettings({ speed: state.cfg });
  }

  function pushConfig() {
    try {
      document.dispatchEvent(new CustomEvent('moments:set-speed-config', {
        detail: {
          enabled: state.cfg.enabled,
          rate: state.cfg.rate,
          adEnabled: state.cfg.adEnabled,
          adRate: state.cfg.adRate
        }
      }));
    } catch (e) { /* ignore */ }
  }

  function refreshLabel() {
    if (!state.host) return;
    var btn = state.host.querySelector('.moments-speed-toggle');
    if (btn) {
      btn.textContent = state.cfg.enabled ? 'Speed: ' + state.cfg.rate + '×' : 'Speed: off';
    }
  }

  function refreshMenu() {
    if (!state.host) return;
    var menu = state.host.querySelector('.moments-speed-menu');
    if (!menu) return;
    var rateBtns = menu.querySelectorAll('.moments-speed-opt[data-rate]');
    for (var i = 0; i < rateBtns.length; i++) {
      var r = parseFloat(rateBtns[i].getAttribute('data-rate'));
      rateBtns[i].setAttribute('data-on', (Math.abs(r - state.cfg.rate) < 1e-6) ? '1' : '0');
    }
    var adBtns = menu.querySelectorAll('.moments-speed-opt[data-ad]');
    for (var j = 0; j < adBtns.length; j++) {
      adBtns[j].setAttribute('data-on', (adBtns[j].getAttribute('data-ad') === 'on' && state.cfg.adEnabled) ? '1' : '0');
    }
    menu.style.display = state.menuOpen ? 'block' : 'none';
  }

  function setRate(v) {
    state.cfg.rate = v;
    persist();
    pushConfig();
    refreshLabel();
    refreshMenu();
  }

  function setAdEnabled(on) {
    state.cfg.adEnabled = on;
    persist();
    pushConfig();
    refreshMenu();
  }

  function toggleEnabled() {
    state.cfg.enabled = !state.cfg.enabled;
    persist();
    pushConfig();
    refreshLabel();
  }

  function build() {
    var root = G.Youtube.playerRoot();
    if (!root) return null;
    if (state.host && state.host.isConnected && state.host.__root === root) return state.host;
    if (state.host) { state.host.remove(); }
    var host = el('div', 'moments-speed-pill');
    host.id = 'moments-speed-pill';
    host.style.cssText = 'position:absolute;top:10px;right:12px;display:flex;align-items:center;gap:4px;z-index:65;';
    host.__root = root;

    var style = el('style');
    style.textContent = [
      '.moments-speed-pill{position:absolute;top:10px;right:12px;display:flex;align-items:center;gap:4px;z-index:65;}',
      '.moments-speed-toggle{border:none;cursor:pointer;font-family:inherit;font-size:12px;font-weight:750;',
      'background:rgba(46,42,39,.85);color:#FFF6EC;padding:6px 12px;border-radius:999px;',
      'box-shadow:0 2px 8px rgba(0,0,0,.25);}',
      '.moments-speed-toggle:hover{background:rgba(46,42,39,.95)}',
      '.moments-speed-gear{border:none;cursor:pointer;font-size:12px;font-weight:750;',
      'background:rgba(46,42,39,.85);color:#FFF6EC;width:24px;height:24px;border-radius:50%;',
      'box-shadow:0 2px 8px rgba(0,0,0,.25);}',
      '.moments-speed-gear:hover{background:rgba(46,42,39,.95)}',
      '.moments-speed-menu{position:absolute;top:calc(100% + 6px);right:0;background:#FFFBF5;color:#2E2A27;',
      'border-radius:14px;padding:10px 12px;box-shadow:0 18px 40px rgba(10,8,20,.5);',
      'display:none;min-width:170px;font-family:"Segoe UI",system-ui,sans-serif;}',
      '.moments-speed-menu.open{display:block;}',
      '.moments-speed-row{display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:12px;font-weight:600;}',
      '.moments-speed-row:last-child{margin-bottom:0;}',
      '.moments-speed-opt{border:1.5px solid #E6D5C1;background:#fff;color:#2E2A27;',
      'border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;cursor:pointer;}',
      '.moments-speed-opt[data-on="1"]{background:#FFE5DA;border-color:#FFC9B3;color:#B8441F;}'
    ].join('');
    host.appendChild(style);

    var btn = el('button', 'moments-speed-toggle');
    btn.type = 'button';
    btn.textContent = 'Speed: off';
    btn.addEventListener('click', function () { toggleEnabled(); });

    var gear = el('button', 'moments-speed-gear');
    gear.textContent = '▾';
    gear.title = 'Speed options';
    gear.addEventListener('click', function (ev) {
      ev.stopPropagation();
      state.menuOpen = !state.menuOpen;
      refreshMenu();
    });

    var menu = el('div', 'moments-speed-menu');

    var speedRow = el('div', 'moments-speed-row');
    speedRow.appendChild(el('span', null, 'Speed'));
    var rateGroup = el('div', null);
    RATES.forEach(function (r) {
      var b = el('button', 'moments-speed-opt');
      b.type = 'button';
      b.textContent = r + '×';
      b.setAttribute('data-rate', String(r));
      b.addEventListener('click', function () { setRate(r); });
      rateGroup.appendChild(b);
    });
    speedRow.appendChild(rateGroup);

    var adRow = el('div', 'moments-speed-row');
    adRow.appendChild(el('span', null, 'Ads'));
    var offBtn = el('button', 'moments-speed-opt');
    offBtn.type = 'button';
    offBtn.textContent = 'off';
    offBtn.setAttribute('data-ad', 'off');
    offBtn.addEventListener('click', function () { setAdEnabled(false); });
    var onBtn = el('button', 'moments-speed-opt');
    onBtn.type = 'button';
    onBtn.textContent = '5×';
    onBtn.setAttribute('data-ad', 'on');
    onBtn.addEventListener('click', function () { setAdEnabled(true); });
    adRow.appendChild(offBtn);
    adRow.appendChild(onBtn);

    menu.appendChild(speedRow);
    menu.appendChild(adRow);

    host.appendChild(btn);
    host.appendChild(gear);
    host.appendChild(menu);

    root.appendChild(host);
    state.host = host;
    state.root = root;
    refreshLabel();
    refreshMenu();
    return host;
  }

  function init(storeRef) {
    store = storeRef || store;
    loadCfg().then(function (cfg) {
      state.cfg = cfg;
      pushConfig();
      refreshLabel();
      if (!state.host) build();
      // react to settings changes from elsewhere
      if (chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area !== 'local' || !changes['settings.v1']) return;
          loadCfg().then(function (cfg2) {
            if (JSON.stringify(cfg2) !== JSON.stringify(state.cfg)) {
              state.cfg = cfg2;
              pushConfig();
              refreshLabel();
              refreshMenu();
            }
          });
        });
      }
      // keep the pill attached to the current player root (SPA)
      setInterval(function () {
        var root = G.Youtube.playerRoot();
        if (!root) {
          if (state.host && state.host.isConnected) { state.host.remove(); state.host = null; }
          return;
        }
        if (!state.host || state.host.parentNode !== root) {
          if (state.host) { state.host.remove(); }
          build();
        }
      }, 500);
    });
  }

  G.SpeedPill = { init: init };
})();
