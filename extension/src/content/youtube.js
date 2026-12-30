/* moments — YouTube player helpers (classic script; shares globalThis.Moments) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});

  var Y = {
    playerRoot: function () {
      return document.getElementById('movie_player') || document.querySelector('.html5-video-player');
    },

    video: function () {
      var root = Y.playerRoot();
      if (!root) return null;
      var videos = root.querySelectorAll('video');
      if (!videos.length) return null;
      // During ads / transitions YouTube can keep more than one video element
      // in the player (some hidden and parked at 0:00). Prefer a visible main
      // content video instead of blindly taking the first match.
      function visible(v) {
        if (!v || !v.isConnected) return false;
        var r = v.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }
      var visibleMain = null, visibleAny = null, mainAny = null, firstAny = null;
      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        var isMain = v.classList && v.classList.contains('html5-main-video');
        if (!firstAny) firstAny = v;
        if (isMain && !mainAny) mainAny = v;
        if (visible(v)) {
          if (!visibleAny) visibleAny = v;
          if (isMain && !visibleMain) visibleMain = v;
        }
      }
      return visibleMain || visibleAny || mainAny || firstAny;
    },

    isAd: function () {
      var root = Y.playerRoot();
      if (root && root.classList && root.classList.contains('ad-showing')) return true;
      return Boolean(document.querySelector('.html5-video-player.ad-showing'));
    },

    isReady: function () {
      var v = Y.video();
      if (!v) return false;
      if (typeof v.readyState === 'number' && v.readyState < 1) return false;
      return isFinite(v.currentTime);
    },

    isWatchPage: function () {
      return Boolean(Y.videoId());
    },

    videoId: function () {
      try {
        return new URL(location.href).searchParams.get('v');
      } catch (e) {
        return null;
      }
    },

    videoUrl: function () {
      var id = Y.videoId();
      return id ? 'https://www.youtube.com/watch?v=' + id : location.href;
    },

    title: function () {
      var h = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, h1.ytd-watch-metadata');
      if (h && h.textContent.trim()) return h.textContent.trim();
      var v = Y.video();
      if (v && v.title && v.title.trim()) return v.title.trim();
      return document.title.replace(/\s*-\s*YouTube$/, '').trim() || 'Untitled video';
    },

    thumbnail: function () {
      var id = Y.videoId();
      return id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : null;
    },

    time: function () {
      var v = Y.video();
      return v && isFinite(v.currentTime) ? v.currentTime : 0;
    },

    duration: function () {
      var v = Y.video();
      if (!v || !isFinite(v.duration) || v.duration <= 0) return null;
      return v.duration;
    },

    seek: function (t) {
      var v = Y.video();
      if (!v) return false;
      v.currentTime = Math.max(0, Number(t) || 0);
      return true;
    },

    pause: function () {
      var v = Y.video();
      if (v && !v.paused) { v.pause(); return true; }
      return false;
    },

    play: function () {
      var v = Y.video();
      if (v && v.paused) { v.play().catch(function () {}); }
    },

    progressBar: function () {
      var root = Y.playerRoot();
      if (!root) return null;
      return root.querySelector('.ytp-progress-bar-container') || root.querySelector('.ytp-progress-bar');
    },

    /* current snapshot for the capture overlay */
    context: function () {
      var id = Y.videoId();
      if (!id) return null;
      return {
        videoId: id,
        videoTitle: Y.title(),
        videoUrl: Y.videoUrl(),
        thumbnail: Y.thumbnail(),
        timestamp: Y.time()
      };
    }
  };

  G.Youtube = Y;
})();
