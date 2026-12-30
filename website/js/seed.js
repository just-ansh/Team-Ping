/* moments — demo seed data (matches the mockup gallery: 3 videos · 13 moments) */
(function () {
  'use strict';
  var G = (window.Moments = window.Moments || {});

  function m(id, videoId, videoTitle, channel, timestamp, tag, note, createdAt) {
    var moment = G.createMoment({
      id: id,
      videoId: videoId,
      videoTitle: videoTitle,
      videoUrl: 'https://www.youtube.com/watch?v=' + videoId,
      timestamp: timestamp,
      tag: tag,
      note: note,
      createdAt: createdAt
    });
    // demo ids have no real thumbnail — gallery renders an emoji tile instead
    moment.thumbnail = null;
    return moment;
  }

  G.seedMoments = function () {
    var day = 86400000;
    var now = Date.now();
    return [
      /* Gradient Descent (5) */
      m('demo-gd-1', 'gradient-descent', 'Gradient Descent, Visually Explained', 'ML Illustrated', 12 * 60 + 34, 'important',
        'gradient descent = walking downhill to the minimum', now - 2 * 3600000),
      m('demo-gd-2', 'gradient-descent', 'Gradient Descent, Visually Explained', 'ML Illustrated', 6 * 60 + 12, 'important',
        'loss surface intuition — it’s a bowl, not a straight line', now - 2.5 * 3600000),
      m('demo-gd-3', 'gradient-descent', 'Gradient Descent, Visually Explained', 'ML Illustrated', 18 * 60 + 2, 'confusing',
        'why does the learning rate matter?', now - 3 * 3600000),
      m('demo-gd-4', 'gradient-descent', 'Gradient Descent, Visually Explained', 'ML Illustrated', 24 * 60 + 15, 'clip',
        'recap clip · three knobs to tune', now - 3.5 * 3600000),
      m('demo-gd-5', 'gradient-descent', 'Gradient Descent, Visually Explained', 'ML Illustrated', 29 * 60 + 3, 'confusing',
        'when does momentum overshoot the minimum?', now - 4 * 3600000),

      /* CSS Grid (3) */
      m('demo-cg-1', 'css-grid-10', 'CSS Grid in 10 Minutes', 'Layout Club', 2 * 60 + 41, 'clip',
        'grid-template-columns in one line', now - day),
      m('demo-cg-2', 'css-grid-10', 'CSS Grid in 10 Minutes', 'Layout Club', 5 * 60 + 12, 'important',
        '1fr = share the leftovers 🍰', now - day - 3600000),
      m('demo-cg-3', 'css-grid-10', 'CSS Grid in 10 Minutes', 'Layout Club', 7 * 60 + 30, 'confusing',
        'auto-fit vs auto-fill — when to use which?', now - day - 7200000),

      /* Climate briefing (5) */
      m('demo-cb-1', 'climate-briefing', 'Climate Report Briefing — Evidence', 'Global Classroom', 4 * 60 + 8, 'clip',
        '“1.5°C threshold” — exact quote, chart 2', now - 2 * day),
      m('demo-cb-2', 'climate-briefing', 'Climate Report Briefing — Evidence', 'Global Classroom', 9 * 60 + 51, 'important',
        '2030 emissions gap: 23 gigatonnes', now - 2 * day - 3600000),
      m('demo-cb-3', 'climate-briefing', 'Climate Report Briefing — Evidence', 'Global Classroom', 14 * 60 + 22, 'clip',
        'sea-level figure — footnote 3 on slide 12', now - 2 * day - 7200000),
      m('demo-cb-4', 'climate-briefing', 'Climate Report Briefing — Evidence', 'Global Classroom', 19 * 60 + 40, 'important',
        'adaptation funding quote — speaker 2', now - 2 * day - 10800000),
      m('demo-cb-5', 'climate-briefing', 'Climate Report Briefing — Evidence', 'Global Classroom', 24 * 60 + 5, 'important',
        'methane slide — exact figure for the deck', now - 2 * day - 14400000)
    ];
  };

  G.demoMomentIds = function () {
    return ['demo-gd-1', 'demo-gd-2', 'demo-gd-3', 'demo-gd-4', 'demo-gd-5',
            'demo-cg-1', 'demo-cg-2', 'demo-cg-3',
            'demo-cb-1', 'demo-cb-2', 'demo-cb-3', 'demo-cb-4', 'demo-cb-5'];
  };

  G.loadSeed = function (store) {
    return store.list().then(function (existing) {
      if (existing.length) return { total: existing.length, added: 0, skipped: true };
      var seed = G.seedMoments();
      return store.replaceAll(seed).then(function () {
        return { total: seed.length, added: seed.length, skipped: false };
      });
    });
  };
})();
