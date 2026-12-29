/* moments — MAIN world: force video playbackRate (fast forward up to 5x; ad speed).
   Loaded via a second content_scripts entry with "world": "MAIN", run at document_start. */
(function () {
  'use strict';
  if (window.__momentsSpeedHookLoaded) return;
  window.__momentsSpeedHookLoaded = true;

  var proto = HTMLMediaElement.prototype;
  var desc = Object.getOwnPropertyDescriptor(proto, 'playbackRate');
  if (!desc || !desc.set) return;

  var cfg = { enabled: false, rate: 2, adEnabled: false, adRate: 5 };

  // Remember the natural playbackRate of each video the first time we
  // override it, so we can restore it when the feature is turned off.
  var naturalRates = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;

  function rememberNatural(video) {
    if (naturalRates && naturalRates.has(video)) return;
    var r = video.playbackRate;
    if (typeof r !== 'number' || !isFinite(r) || r <= 0) {
      r = (typeof video.defaultPlaybackRate === 'number' && video.defaultPlaybackRate > 0) ? video.defaultPlaybackRate : 1;
    }
    if (naturalRates) naturalRates.set(video, r);
  }

  function restoreNatural(video) {
    if (!naturalRates || !naturalRates.has(video)) return;
    var r = naturalRates.get(video);
    if (Math.abs((video.playbackRate || 1) - r) > 1e-6) {
      try { video.playbackRate = r; } catch (e) { /* ignore */ }
    }
  }

  function isAdVideo(video) {
    var el = video;
    while (el) {
      if (el.classList && el.classList.contains && el.classList.contains('ad-showing')) return true;
      if (el.querySelector && el.querySelector('.ytp-ad-player-overlay')) return true;
      el = el.parentElement;
    }
    return false;
  }

  function effectiveRate(video) {
    if (isAdVideo(video) && cfg.adEnabled) return cfg.adRate;
    if (cfg.enabled) return cfg.rate;
    return null;
  }

  function applyRate(video) {
    if (!video || !video.playbackRate) return;
    var eff = effectiveRate(video);
    if (eff == null) return;
    if (!naturalRates || !naturalRates.has(video)) rememberNatural(video);
    if (Math.abs((video.playbackRate || 1) - eff) > 1e-6) {
      try { video.playbackRate = eff; } catch (e) { /* ignore */ }
    }
  }

  // Override the setter so external writes are overridden when the feature is on.
  Object.defineProperty(proto, 'playbackRate', {
    get: desc.get,
    set: function (v) {
      if (cfg.enabled || (this && isAdVideo(this) && cfg.adEnabled)) {
        var eff = effectiveRate(this);
        if (eff != null) {
          if (!naturalRates || !naturalRates.has(this)) rememberNatural(this);
          v = eff;
        }
      }
      return desc.set.call(this, v);
    },
    configurable: true
  });

  // Config updates from the isolated-world pill (CustomEvent on document).
  document.addEventListener('moments:set-speed-config', function (ev) {
    var d = ev.detail || {};
    cfg.enabled = !!d.enabled;
    if (typeof d.rate === 'number' && d.rate > 0) cfg.rate = d.rate;
    cfg.adEnabled = !!d.adEnabled;
    if (typeof d.adRate === 'number' && d.adRate > 0) cfg.adRate = d.adRate;
    var vids = document.querySelectorAll('video');
    for (var i = 0; i < vids.length; i++) {
      var v = vids[i];
      var eff = effectiveRate(v);
      if (eff == null) restoreNatural(v);
      else applyRate(v);
    }
  });

  // Watchdog: reapply (or restore) the effective rate for all videos.
  setInterval(function () {
    var vids = document.querySelectorAll('video');
    for (var i = 0; i < vids.length; i++) {
      var v = vids[i];
      var eff = effectiveRate(v);
      if (eff == null) restoreNatural(v);
      else applyRate(v);
    }
  }, 300);
})();
