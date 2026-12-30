/* moments — shared data model (classic script; attaches to globalThis.Moments) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});

  var TAGS = [
    { id: 'important', emoji: '🔥', label: 'important', cls: 'imp' },
    { id: 'confusing', emoji: '❓', label: 'confusing', cls: 'con' },
    { id: 'clip', emoji: '📌', label: 'clip', cls: 'clip' }
  ];
  var TAG_BY_ID = {};
  TAGS.forEach(function (t) { TAG_BY_ID[t.id] = t; });

  /* Derive a neutral emoji for a custom tag from its colour family. */
  function emojiForColor(color) {
    var c = String(color || '').toLowerCase();
    if (c.indexOf('#ff') === 0 || c.indexOf('ff8a') !== -1 || c.indexOf('#ff') === 0) return '🔥';
    if (c.indexOf('#ffd1') !== -1 || c.indexOf('ffd1') !== -1 || c.indexOf('yellow') !== -1 || c.indexOf('amber') !== -1) return '❓';
    if (c.indexOf('#7fb6') !== -1 || c.indexOf('sage') !== -1 || c.indexOf('green') !== -1) return '📌';
    if (c.indexOf('#b9a7') !== -1 || c.indexOf('purple') !== -1 || c.indexOf('lav') !== -1) return '✨';
    if (c.indexOf('#f4a7') !== -1 || c.indexOf('pink') !== -1) return '💗';
    if (c.indexOf('#9ec9') !== -1 || c.indexOf('blue') !== -1) return '🔵';
    return '🏷';
  }

  var seq = 0;
  function uid() {
    try {
      if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) { /* fall through */ }
    seq += 1;
    return 'm_' + Date.now().toString(36) + '_' + seq.toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function sanitizeTag(tag) {
    if (!tag) return null;
    return Object.prototype.hasOwnProperty.call(TAG_BY_ID, tag) ? tag : null;
  }

  /* Register (or update) a custom tag definition so it is accepted site-wide.
     Built-in tags cannot be overridden by id. */
  function registerTag(tagDef) {
    if (!tagDef || !tagDef.id || !tagDef.name) return null;
    var id = String(tagDef.id).trim();
    if (BUILT_IN_IDS.indexOf(id) !== -1) return TAG_BY_ID[id] || null;
    var def = Object.assign({}, tagDef);
    def.id = id;
    def.name = String(def.name).trim();
    def.color = def.color || '#7FB69E';
    if (!def.emoji) def.emoji = emojiForColor(def.color);
    def.cls = def.cls || 'tag-' + id;
    var existing = TAG_BY_ID[id];
    if (existing) {
      Object.assign(existing, def);
    } else {
      TAGS.push(def);
      TAG_BY_ID[id] = def;
    }
    return def;
  }

  var BUILT_IN_IDS = ['important', 'confusing', 'clip'];

  function createMoment(input) {
    input = input || {};
    var videoId = String(input.videoId || '').trim();
    var timestamp = Number(input.timestamp);
    if (!videoId) throw new Error('createMoment: videoId required');
    if (!isFinite(timestamp) || timestamp < 0) throw new Error('createMoment: timestamp required');
    return {
      id: input.id || uid(),
      videoId: videoId,
      videoTitle: String(input.videoTitle || '').trim() || 'Untitled video',
      videoUrl: String(input.videoUrl || '').trim() || ('https://www.youtube.com/watch?v=' + videoId),
      thumbnail: input.thumbnail || ('https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg'),
      timestamp: Math.round(timestamp * 100) / 100,
      note: String(input.note || '').trim(),
      tag: sanitizeTag(input.tag),
      createdAt: Number(input.createdAt) || Date.now()
    };
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    var mm = h > 0 ? String(m).padStart(2, '0') : String(m);
    var ss = String(s).padStart(2, '0');
    return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  /* Build a clean YouTube timestamp link: https://www.youtube.com/watch?v=<id>&t=<sec>s
     (strips any existing t / list / v params). Returns null if no videoId. */
  function momentLink(m) {
    var id = (m && m.videoId) ? String(m.videoId).trim() : '';
    if (!id) return null;
    return 'https://www.youtube.com/watch?v=' + id + '&t=' + Math.floor(Number(m.timestamp) || 0) + 's';
  }

  function tagInfo(tag) {
    return TAG_BY_ID[tag] || null;
  }

  function sortMoments(list) {
    return list.slice().sort(function (a, b) {
      if (a.videoId !== b.videoId) return a.videoTitle.localeCompare(b.videoTitle);
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      return a.createdAt - b.createdAt;
    });
  }

  function groupByVideo(list) {
    var order = [];
    var map = new Map();
    list.forEach(function (m) {
      if (!map.has(m.videoId)) {
        map.set(m.videoId, {
          videoId: m.videoId,
          videoTitle: m.videoTitle,
          videoUrl: m.videoUrl,
          thumbnail: m.thumbnail,
          moments: []
        });
        order.push(m.videoId);
      }
      map.get(m.videoId).moments.push(m);
    });
    order.sort(function (a, b) {
      var ga = map.get(a), gb = map.get(b);
      var la = Math.max.apply(null, ga.moments.map(function (m) { return m.createdAt; }));
      var lb = Math.max.apply(null, gb.moments.map(function (m) { return m.createdAt; }));
      return lb - la; // most recently touched video first
    });
    return order.map(function (id) {
      var g = map.get(id);
      g.moments.sort(function (a, b) { return a.timestamp - b.timestamp; });
      return g;
    });
  }

  function filterMoments(list, opts) {
    opts = opts || {};
    var query = String(opts.query || '').trim().toLowerCase();
    var tags = opts.tags || [];
    return list.filter(function (m) {
      if (tags.length && (!m.tag || tags.indexOf(m.tag) === -1)) return false;
      if (!query) return true;
      var hay = [m.note, m.videoTitle, m.videoId, formatTime(m.timestamp),
      m.tag ? (TAG_BY_ID[m.tag] ? TAG_BY_ID[m.tag].label : m.tag) : ''
      ].join(' ').toLowerCase();
      return hay.indexOf(query) !== -1;
    });
  }

  function validateMoment(m) {
    if (!m || typeof m !== 'object') return false;
    return Boolean(m.id && m.videoId && isFinite(Number(m.timestamp)));
  }

  G.TAGS = TAGS;
  G.TAG_BY_ID = TAG_BY_ID;
  G.uid = uid;
  G.createMoment = createMoment;
  G.formatTime = formatTime;
  G.momentLink = momentLink;
  G.tagInfo = tagInfo;
  G.sanitizeTag = sanitizeTag;
  G.registerTag = registerTag;
  G.sortMoments = sortMoments;
  G.groupByVideo = groupByVideo;
  G.filterMoments = filterMoments;
  G.validateMoment = validateMoment;
})();
