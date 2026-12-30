/* moments — gallery dashboard logic */
(function () {
  'use strict';
  var G = window.Moments;
  var store = G.Store;
  var state = { moments: [], query: '', tag: '', status: store.getStatus() };
  var lastSnapshot = '';

  var grid = document.getElementById('grid');
  var qEl = document.getElementById('q');
  var toastEl = document.getElementById('toast');
  var statusEl = document.getElementById('status');
  var statusTextEl = document.getElementById('status-text');
  var demoBtn = document.getElementById('btn-seed');

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastEl.__t);
    toastEl.__t = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
  }

  function paintStatus(status) {
    if (!statusEl || !statusTextEl) return;
    statusEl.classList.remove('online', 'offline', 'connecting', 'local');
    statusEl.classList.add(status || 'connecting');
    if (status === 'online') {
      statusTextEl.textContent = 'Synced with backend · live';
    } else if (status === 'offline') {
      statusTextEl.textContent = 'Backend offline · showing cached moments';
    } else if (status === 'local') {
      statusTextEl.textContent = 'Local-only mode · saved in this browser';
    } else {
      statusTextEl.textContent = 'Connecting to backend…';
    }
  }

  function refreshDemoBtn() {
    if (!demoBtn) return;
    var on = store.getDemoState() === 'on';
    demoBtn.setAttribute('data-demo', on ? 'on' : 'off');
    demoBtn.textContent = on ? 'Demo data · ON' : 'Demo data · OFF';
    demoBtn.classList.toggle('solid', on);
  }

  function counts(list) {
    var c = { all: list.length, important: 0, confusing: 0, clip: 0, videos: new Set() };
    list.forEach(function (m) {
      if (m.tag && c[m.tag] != null) c[m.tag] += 1;
      c.videos.add(m.videoId);
    });
    return c;
  }

  function updateChrome(list) {
    var c = counts(list);
    document.getElementById('subtitle').innerHTML =
      '<b>' + c.videos.size + ' video' + (c.videos.size === 1 ? '' : 's') + '</b> · <b>' +
      c.all + ' moment' + (c.all === 1 ? '' : 's') + '</b> captured · saved as you watch ✨';
    document.getElementById('nav-videos').textContent = c.videos.size;
    document.getElementById('nav-notes').textContent = c.all;
    ['important', 'confusing', 'clip'].forEach(function (t) {
      document.getElementById('cnt-' + t).textContent = c[t];
      document.getElementById('f-' + t).textContent = c[t];
    });
    document.getElementById('f-all').textContent = c.all;
  }

  function card(group) {
    var el = document.createElement('article');
    el.className = 'card';

    var thumb = document.createElement('div');
    thumb.className = 'thumb';
    if (group.thumbnail) {
      var img = document.createElement('img');
      img.src = group.thumbnail;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', function () { img.remove(); });
      thumb.appendChild(img);
    } else {
      var emo = document.createElement('span');
      emo.className = 'emo';
      emo.textContent = emojiFor(group.videoId);
      thumb.appendChild(emo);
    }
    var count = document.createElement('span');
    count.className = 'count';
    count.innerHTML = '<i></i>' + group.moments.length + ' moment' + (group.moments.length === 1 ? '' : 's');
    thumb.appendChild(count);
    el.appendChild(thumb);

    var title = document.createElement('div');
    title.className = 'ctitle';
    title.textContent = group.videoTitle;
    el.appendChild(title);

    var meta = document.createElement('div');
    meta.className = 'cmeta';
    var first = group.moments[0];
    meta.textContent = 'saved moments · last one ' + relative(first.createdAt);
    el.appendChild(meta);

    group.moments.forEach(function (m) {
      var row = document.createElement('div');
      row.className = 'mrow';
      var l1 = document.createElement('div');
      l1.className = 'l1';
      var dot = document.createElement('span');
      dot.className = 'mdot ' + (m.tag || '');
      if (m.tag && G.tagInfo && G.tagInfo(m.tag)) dot.textContent = G.tagInfo(m.tag).emoji;
      var ts = document.createElement('span');
      ts.className = 'ts';
      ts.textContent = G.formatTime(m.timestamp);
      l1.appendChild(dot);
      l1.appendChild(ts);
      if (m.tag && G.tagInfo(m.tag)) {
        var info = G.tagInfo(m.tag);
        var tag = document.createElement('span');
        tag.className = 'tagmini ' + info.id;
        tag.textContent = info.label;
        l1.appendChild(tag);
      }
      var jump = document.createElement('button');
      jump.className = 'jump';
      jump.textContent = 'Jump ↗';
      jump.title = 'Open on YouTube at ' + G.formatTime(m.timestamp);
      jump.addEventListener('click', function () {
        window.open(m.videoUrl + '&t=' + Math.floor(m.timestamp) + 's', '_blank', 'noopener');
      });
      l1.appendChild(jump);
      row.appendChild(l1);
      var txt = document.createElement('div');
      txt.className = 'txt' + (m.note ? '' : ' empty');
      txt.textContent = m.note || 'Quick mark — annotate later';
      row.appendChild(txt);
      el.appendChild(row);
    });

    var foot = document.createElement('div');
    foot.className = 'cfoot';
    var copyBtn = document.createElement('button');
    copyBtn.className = 'btn coral';
    copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.6"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>Copy study guide';
    copyBtn.addEventListener('click', function () {
      var md = G.studyGuideMarkdown(group);
      G.copyText(md).then(function () { toast('Study guide copied 📋 — paste into your notes'); });
    });
    var evidBtn = document.createElement('button');
    evidBtn.className = 'btn ghost';
    evidBtn.textContent = 'Evidence list';
    evidBtn.addEventListener('click', function () {
      var md = G.evidenceListMarkdown(group);
      G.copyText(md).then(function () { toast('Evidence list copied 🧾'); });
    });
    var openBtn = document.createElement('a');
    openBtn.className = 'btn ghost';
    openBtn.href = group.videoUrl;
    openBtn.target = '_blank';
    openBtn.rel = 'noopener';
    openBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>YouTube';
    foot.appendChild(copyBtn);
    foot.appendChild(evidBtn);
    foot.appendChild(openBtn);
    el.appendChild(foot);
    return el;
  }

  function emojiFor(videoId) {
    var id = String(videoId || '').toLowerCase();
    if (id.indexOf('climate') !== -1) return '🌍';
    if (id.indexOf('grid') !== -1) return '🧱';
    if (id.indexOf('gradient') !== -1 || id.indexOf('descent') !== -1) return '🏔️';
    return '▶️';
  }

  function relative(ts) {
    var diff = Date.now() - ts;
    var min = Math.floor(diff / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return min + 'm ago';
    var hr = Math.floor(min / 60);
    if (hr < 24) return hr + 'h ago';
    var day = Math.floor(hr / 24);
    return day + 'd ago';
  }

  function render() {
    updateChrome(state.moments);
    var filtered = G.filterMoments(state.moments, {
      query: state.query,
      tags: state.tag ? [state.tag] : []
    });
    grid.innerHTML = '';

    if (!state.moments.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      if (state.status === 'offline') {
        empty.innerHTML =
          '<div class="big">📡</div><h2>Backend offline</h2>' +
          '<p>Start the backend from the project root with <span class="kbd">.\\scripts\\start-dev.ps1</span> ' +
          '(or run uvicorn on <b>127.0.0.1:8000</b>), then keep this gallery at ' +
          '<b>http://localhost:8080/gallery.html</b>. Moments captured on YouTube will appear here automatically.</p>';
        var retry = document.createElement('button');
        retry.className = 'btn ghost';
        retry.textContent = 'Retry connection';
        retry.addEventListener('click', function () { refresh(); });
        empty.appendChild(retry);
      } else {
        empty.innerHTML =
          '<div class="big">No moments yet</div><h2>No moments yet</h2>' +
          '<p>Load the Chrome extension, open a YouTube video, and press <span class="kbd">Alt</span> <span class="kbd">Shift</span> <span class="kbd">M</span>. ' +
          'Your moments will land here — or start with demo data to explore the gallery.</p>';
        var btn = document.createElement('button');
        btn.className = 'btn coral';
        btn.textContent = '✨ Load demo data';
        btn.addEventListener('click', function () {
          store.seedDemo().then(function (res) {
            toast('Loaded ' + res.added + ' demo moments ✨');
            refreshDemoBtn();
            return refresh();
          }).catch(function (e) {
            toast('Demo data not loaded: ' + (e.message || 'backend unavailable'));
          });
        });
        empty.appendChild(btn);
      }
      grid.appendChild(empty);
      return;
    }
    if (!filtered.length) {
      var none = document.createElement('div');
      none.className = 'empty-state';
      none.innerHTML = '<div class="big">No results</div><h2>Nothing matches</h2><p>Try another word, or clear the tag filter.</p>';
      grid.appendChild(none);
      return;
    }
    G.groupByVideo(filtered).forEach(function (g) { grid.appendChild(card(g)); });
  }

  function refresh() {
    return store.list().then(function (list) {
      state.moments = G.sortMoments(list);
      var snapshot = JSON.stringify(state.moments);
      if (snapshot !== lastSnapshot) {
        lastSnapshot = snapshot;
        render();
      } else {
        updateChrome(state.moments);
      }
    });
  }

  function toggleDemo() {
    var on = store.getDemoState() === 'on';
    var promise = on ? store.clearDemo() : store.seedDemo();
    promise.then(function (res) {
      if (on) toast('Removed ' + res.removed + ' demo moments');
      else toast('Loaded ' + res.added + ' demo moments ✨');
      refreshDemoBtn();
      return refresh();
    }).catch(function (e) {
      toast('Demo data: ' + (e.message || 'backend unavailable'));
    });
  }

  /* search */
  qEl.addEventListener('input', function () { state.query = qEl.value; render(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === '/' && document.activeElement !== qEl) {
      ev.preventDefault();
      qEl.focus();
    }
  });

  /* tag filters */
  document.getElementById('filters').addEventListener('click', function (ev) {
    var btn = ev.target.closest('.chip');
    if (!btn) return;
    state.tag = btn.getAttribute('data-tag') || '';
    Array.prototype.forEach.call(document.querySelectorAll('#filters .chip'), function (c) {
      c.classList.toggle('dark', c === btn && !state.tag);
      c.classList.toggle('on', c === btn && Boolean(state.tag));
    });
    render();
  });
  ['important', 'confusing', 'clip'].forEach(function (t) {
    document.getElementById('tag-' + t).addEventListener('click', function () {
      state.tag = state.tag === t ? '' : t;
      Array.prototype.forEach.call(document.querySelectorAll('#filters .chip'), function (c) {
        var on = (c.getAttribute('data-tag') || '') === state.tag;
        c.classList.toggle('dark', on && !state.tag);
        c.classList.toggle('on', on && Boolean(state.tag));
      });
      render();
    });
  });

  /* data import/export (backed by /api/moments/export and /api/moments/import) */
  function downloadText(text, filename) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'moments-export.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function exportAll() {
    return store.exportJSON().then(function (json) {
      downloadText(json, 'moments-export.json');
      toast('Exported ' + state.moments.length + ' moments ⬇');
    }).catch(function (e) {
      toast('Export failed: ' + (e.message || 'backend unavailable'));
    });
  }
  document.getElementById('btn-export').addEventListener('click', exportAll);
  document.getElementById('nav-export').addEventListener('click', exportAll);

  function importSummary(res) {
    var added = (res && res.added) || 0;
    var skipped = (res && res.skipped) || 0;
    var msg = added > 0
      ? 'Imported ' + added + ' new moment' + (added === 1 ? '' : 's') + ' ✨'
      : 'No new moments — already in your library';
    if (skipped > 0) msg += ' · ' + skipped + ' skipped';
    return msg;
  }

  function importText(text) {
    return store.importJSON(text).then(function (res) {
      toast(importSummary(res));
      return refresh();
    }).catch(function (e) { toast('Import failed: ' + e.message); });
  }

  document.getElementById('btn-import').addEventListener('click', function () {
    document.getElementById('file-import').click();
  });
  document.getElementById('btn-paste').addEventListener('click', function () {
    var text = window.prompt('Paste moments JSON to import:');
    if (!text || !text.trim()) return;
    importText(text.trim());
  });
  document.getElementById('file-import').addEventListener('change', function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      importText(String(reader.result));
    };
    reader.readAsText(file);
    ev.target.value = '';
  });
  document.getElementById('btn-seed').addEventListener('click', toggleDemo);

  store.onStatus(function (status) {
    state.status = status;
    paintStatus(status);
    if (!state.moments.length) render();
  });
  paintStatus(state.status);

  store.onChange(function () { refresh(); });
  refresh().then(function () {
    // Validate persisted demo state against actual data.
    var on = store.getDemoState() === 'on';
    if (on) {
      var ids = store.demoIds();
      var present = new Set(state.moments.map(function (m) { return m.id; }));
      if (!ids.some(function (id) { return present.has(id); })) {
        store.clearDemo().then(function () { refreshDemoBtn(); }).catch(function () { /* ignore */ });
        on = false;
      }
    }
    refreshDemoBtn();
  });

  // Keep the gallery in sync with moments captured in the extension: the
  // backend is polled while the tab is visible and refreshed on focus.
  setInterval(function () {
    if (document.visibilityState === 'visible' && store.getStatus() !== 'local') refresh();
  }, 2500);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refresh();
  });
  window.addEventListener('focus', function () { refresh(); });
})();
