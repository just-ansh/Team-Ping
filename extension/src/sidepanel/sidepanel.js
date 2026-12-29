/* moments — side panel logic */
(function () {
  'use strict';
  var G = window.Moments;
  var store = G.Store;
  var state = { query: '', tag: '', moments: [] };

  var listEl = document.getElementById('list');
  var countEl = document.getElementById('count');
  var qEl = document.getElementById('q');
  var toastEl = document.getElementById('toast');

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastEl.__t);
    toastEl.__t = setTimeout(function () { toastEl.classList.remove('on'); }, 1800);
  }

  function render() {
    var filtered = G.filterMoments(state.moments, { query: state.query, tags: state.tag ? [state.tag] : [] });
    countEl.textContent = state.moments.length + ' moment' + (state.moments.length === 1 ? '' : 's');
    listEl.innerHTML = '';

    if (!state.moments.length) {
      listEl.innerHTML =
        '<div class="empty"><div class="big">🌵</div><h2>No moments yet</h2>' +
        '<p>Open a YouTube video and press <kbd>Alt</kbd><kbd>Shift</kbd><kbd>M</kbd> to capture your first moment. ' +
        'It’ll land here instantly — with the exact second and your note.</p></div>';
      return;
    }
    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty"><div class="big">🔍</div><h2>Nothing matches</h2>' +
        '<p>Try another word, or clear the tag filter.</p></div>';
      return;
    }

    G.groupByVideo(filtered).forEach(function (g) {
      var head = document.createElement('div');
      head.className = 'sechead';
      if (g.thumbnail) {
        var img = document.createElement('img');
        img.className = 'sthumb';
        img.src = g.thumbnail;
        img.alt = '';
        img.addEventListener('error', function () { img.remove(); });
        head.appendChild(img);
      } else {
        var tile = document.createElement('span');
        tile.className = 'sthumb';
        tile.style.cssText = 'display:grid;place-items:center;font-size:15px;background:linear-gradient(135deg,#4F4278,#FF8A65)';
        var vid = String(g.videoId || '').toLowerCase();
        tile.textContent = vid.indexOf('climate') !== -1 ? '🌍' : vid.indexOf('grid') !== -1 ? '🧱' : vid.indexOf('gradient') !== -1 ? '🏔️' : '▶️';
        head.appendChild(tile);
      }
      var title = document.createElement('span');
      title.className = 'stitle';
      title.textContent = g.videoTitle;
      title.title = g.videoTitle;
      var cnt = document.createElement('span');
      cnt.className = 'scount';
      cnt.textContent = g.moments.length;
      head.appendChild(title);
      head.appendChild(cnt);
      listEl.appendChild(head);

      g.moments.forEach(function (m) {
        var tag = m.tag && G.tagInfo ? G.tagInfo(m.tag) : null;
        var row = document.createElement('div');
        row.className = 'prow';
        var l1 = document.createElement('div');
        l1.className = 'pl1';
        var dot = document.createElement('span');
        dot.className = 'mdot ' + (m.tag || '');
        var ts = document.createElement('span');
        ts.className = 'ts';
        ts.textContent = '⏱ ' + G.formatTime(m.timestamp);
        l1.appendChild(dot);
        l1.appendChild(ts);
        if (tag) {
          var tc = document.createElement('span');
          tc.className = 'tagmini ' + tag.id;
          tc.textContent = tag.emoji + ' ' + tag.label;
          l1.appendChild(tc);
        }
        var jb = document.createElement('button');
        jb.className = 'jb';
        jb.textContent = 'Jump Back ↩';
        jb.addEventListener('click', function () {
          chrome.runtime.sendMessage({
            type: 'jumpBack',
            videoUrl: m.videoUrl,
            timestamp: m.timestamp
          }, function (resp) {
            if (!resp || !resp.ok) toast('Couldn’t jump — try opening the video');
          });
        });
        l1.appendChild(jb);
        row.appendChild(l1);
        var txt = document.createElement('div');
        txt.className = 'ptxt' + (m.note ? '' : ' empty');
        txt.textContent = m.note || 'Quick mark — annotate later';
        row.appendChild(txt);
        listEl.appendChild(row);
      });
    });
  }

  function refresh() {
    return store.list().then(function (list) {
      state.moments = G.sortMoments(list);
      render();
    });
  }

  qEl.addEventListener('input', function () {
    state.query = qEl.value;
    render();
  });

  document.getElementById('chips').addEventListener('click', function (ev) {
    var btn = ev.target.closest('.chip');
    if (!btn) return;
    state.tag = btn.getAttribute('data-tag') || '';
    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (c) {
      c.classList.toggle('dark', c === btn && !state.tag);
      c.classList.toggle('on', c === btn && Boolean(state.tag));
    });
    render();
  });

  document.getElementById('export').addEventListener('click', function () {
    G.copyText(G.momentsToJSON(state.moments)).then(function () {
      toast('Moments JSON copied — paste it in the website ✨');
    }).catch(function () {
      toast('Copy failed — check permissions');
    });
  });

  document.getElementById('dashboard').addEventListener('click', function () {
    chrome.runtime.sendMessage({ type: 'openDashboard' }, function (resp) {
      if (!resp || !resp.ok) toast('Couldn’t open dashboard');
    });
  });

  store.onChange(function () { refresh(); });
  refresh();
})();
