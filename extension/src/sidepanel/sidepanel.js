/* moments — side panel logic */
(function () {
  'use strict';
  var G = window.Moments;
  var store = G.Store;
  var state = { query: '', tag: '', moments: [], queueEnabled: false, chaptersEnabled: false, editingId: null };

  var listEl = document.getElementById('list');
  var countEl = document.getElementById('count');
  var qEl = document.getElementById('q');
  var toastEl = document.getElementById('toast');
  var qnextEl = document.getElementById('qnext');
  var qnextListEl = document.getElementById('qnext-list');
  var qnextAddBtn = document.getElementById('qnext-add');
  var qnextClearBtn = document.getElementById('qnext-clear');
  var chaptersToggleBtn = document.getElementById('chapters-toggle');
  var queueToggleBtn = document.getElementById('queue-toggle');

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastEl.__t);
    toastEl.__t = setTimeout(function () { toastEl.classList.remove('on'); }, 1800);
  }

  function saveSideEdit(id, note, tag) {
    if (!store.update) { toast('Couldn’t save — try again'); return; }
    state.editingId = null;
    store.update(id, { note: note, tag: tag }).then(function (updated) {
      if (!updated) { toast('Moment not found'); return; }
      toast('Moment updated ✨');
      refresh();
    }).catch(function () {
      toast('Couldn’t save — try again');
    });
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
        if (tag) dot.textContent = tag.emoji;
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
            videoId: m.videoId,
            videoUrl: m.videoUrl,
            timestamp: m.timestamp
          }, function (resp) {
            if (!resp || !resp.ok) toast('Couldn’t jump — try opening the video');
          });
        });
        l1.appendChild(jb);
        var ed = document.createElement('button');
        ed.className = 'jb';
        ed.type = 'button';
        ed.textContent = 'Edit';
        ed.title = 'Edit note and tag';
        ed.addEventListener('click', function () {
          state.editingId = m.id;
          render();
        });
        l1.appendChild(ed);
        var cb = document.createElement('button');
        cb.className = 'jb';
        cb.textContent = 'Copy link';
        cb.addEventListener('click', function () {
          if (!G.momentLink) { toast('Copy link unavailable'); return; }
          G.copyText(G.momentLink(m)).then(function () {
            toast('Link copied 🔗');
          }).catch(function () {
            toast('Copy failed');
          });
        });
        l1.appendChild(cb);
        var rm = document.createElement('button');
        rm.className = 'jb danger';
        rm.type = 'button';
        rm.textContent = 'Remove';
        rm.title = 'Delete this moment';
        rm.addEventListener('click', function () {
          store.remove(m.id).then(function () {
            toast('Moment removed 🗑️');
          }).catch(function () {
            toast('Couldn’t remove — try again');
          });
        });
        l1.appendChild(rm);
        row.appendChild(l1);
        if (state.editingId === m.id) {
          var edit = document.createElement('div');
          edit.className = 'pedit';
          var ta = document.createElement('textarea');
          ta.className = 'pedit-note';
          ta.placeholder = 'Write a note…';
          ta.value = m.note || '';
          edit.appendChild(ta);

          var draftTag = m.tag || null;
          var tagsEl = document.createElement('div');
          tagsEl.className = 'pedit-tags';
          var tagOpts = [{ id: null, text: 'none' }];
          if (G.TAGS && G.TAGS.length) {
            G.TAGS.forEach(function (tg) { tagOpts.push({ id: tg.id, text: tg.emoji + ' ' + tg.label }); });
          } else {
            tagOpts.push({ id: 'important', text: '🔥 important' }, { id: 'confusing', text: '❓ confusing' }, { id: 'clip', text: '📌 clip' });
          }
          var tbtns = [];
          tagOpts.forEach(function (o) {
            var b = document.createElement('button');
            b.className = 'pedit-tag';
            b.type = 'button';
            b.textContent = o.text;
            b.setAttribute('data-tag', o.id || '');
            b.addEventListener('click', function () {
              draftTag = o.id;
              tbtns.forEach(function (x) {
                x.setAttribute('data-on', (x.getAttribute('data-tag') || '') === (draftTag || '') ? '1' : '0');
              });
            });
            tbtns.push(b);
            tagsEl.appendChild(b);
          });
          tbtns.forEach(function (x) {
            x.setAttribute('data-on', (x.getAttribute('data-tag') || '') === (draftTag || '') ? '1' : '0');
          });
          edit.appendChild(tagsEl);

          var acts = document.createElement('div');
          acts.className = 'pedit-actions';
          var saveBtn = document.createElement('button');
          saveBtn.className = 'btn coral';
          saveBtn.type = 'button';
          saveBtn.textContent = 'Save';
          saveBtn.addEventListener('click', function () { saveSideEdit(m.id, ta.value, draftTag); });
          var cancelBtn = document.createElement('button');
          cancelBtn.className = 'btn ghost';
          cancelBtn.type = 'button';
          cancelBtn.textContent = 'Cancel';
          cancelBtn.addEventListener('click', function () { state.editingId = null; render(); });
          acts.appendChild(saveBtn);
          acts.appendChild(cancelBtn);
          edit.appendChild(acts);

          ta.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape') {
              ev.preventDefault();
              ev.stopPropagation();
              state.editingId = null;
              render();
              return;
            }
            if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
              ev.preventDefault();
              ev.stopPropagation();
              saveSideEdit(m.id, ta.value, draftTag);
              return;
            }
            ev.stopPropagation();
          });
          row.appendChild(edit);
          setTimeout(function () {
            if (state.editingId === m.id) { try { ta.focus(); } catch (e) {} }
          }, 0);
        } else {
          var txt = document.createElement('div');
          txt.className = 'ptxt' + (m.note ? '' : ' empty');
          txt.textContent = m.note || 'Quick mark — annotate later';
          txt.title = 'Click to edit';
          txt.addEventListener('click', function () {
            state.editingId = m.id;
            render();
          });
          row.appendChild(txt);
        }
        listEl.appendChild(row);
      });
    });
  }

  function renderQNext() {
    var enabled = !!state.queueEnabled;
    if (qnextEl) qnextEl.style.display = enabled ? '' : 'none';
    if (!enabled || !qnextListEl) return;
    store.queueList().then(function (list) {
      var items = Array.isArray(list) ? list : [];
      if (!items.length) {
        qnextListEl.innerHTML = '<div class="empty">No queued videos yet.</div>';
        return;
      }
      qnextListEl.innerHTML = '';
      items.forEach(function (it) {
        var row = document.createElement('div');
        row.className = 'qrow';
        var t = document.createElement('span');
        t.textContent = (it.videoTitle || it.videoId || '').slice(0, 42);
        row.appendChild(t);
        var play = document.createElement('button');
        play.className = 'jb';
        play.textContent = '▶';
        play.title = 'Play this video';
        play.addEventListener('click', function () {
          chrome.runtime.sendMessage({ type: 'jumpBack', videoUrl: it.videoUrl, timestamp: 0 }, function (resp) {
            if (!resp || !resp.ok) toast('Couldn’t jump — try opening the video');
          });
        });
        row.appendChild(play);
        var rm = document.createElement('button');
        rm.className = 'jb';
        rm.textContent = '✕';
        rm.title = 'Remove from queue';
        rm.addEventListener('click', function () {
          store.removeFromQueue(it.id).then(function () { renderQNext(); });
        });
        row.appendChild(rm);
        qnextListEl.appendChild(row);
      });
    });
  }

  function addCurrentFromSidePanel() {
    chrome.runtime.sendMessage({ type: 'addCurrentVideo' }, function (resp) {
      if (!resp || !resp.ok) { toast('Not on a video'); return; }
      store.addToQueue(resp.item).then(function () { renderQNext(); });
    });
  }

  function clearQueueSidePanel() {
    store.clearQueue().then(function () { renderQNext(); });
  }

  function refreshSettings() {
    return store.getSettings().then(function (s) {
      state.queueEnabled = !!(s && s.queue && s.queue.enabled);
      state.chaptersEnabled = !!(s && s.chapters && s.chapters.enabled);
      if (qnextEl) qnextEl.style.display = state.queueEnabled ? '' : 'none';
      if (chaptersToggleBtn) {
        chaptersToggleBtn.textContent = 'Chapters: ' + (state.chaptersEnabled ? 'on' : 'off');
      }
      if (queueToggleBtn) {
        queueToggleBtn.textContent = 'Queue: ' + (state.queueEnabled ? 'on' : 'off');
      }
      renderQNext();
    });
  }

  function toggleChapters() {
    store.setSettings({ chapters: { enabled: !state.chaptersEnabled } }).then(function (s) {
      state.chaptersEnabled = !!(s.chapters && s.chapters.enabled);
      if (chaptersToggleBtn) chaptersToggleBtn.textContent = 'Chapters: ' + (state.chaptersEnabled ? 'on' : 'off');
    });
  }

  function toggleQueue() {
    store.setSettings({ queue: { enabled: !state.queueEnabled } }).then(function (s) {
      state.queueEnabled = !!(s.queue && s.queue.enabled);
      if (queueToggleBtn) queueToggleBtn.textContent = 'Queue: ' + (state.queueEnabled ? 'on' : 'off');
      renderQNext();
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

  if (qnextAddBtn) qnextAddBtn.addEventListener('click', addCurrentFromSidePanel);
  if (qnextClearBtn) qnextClearBtn.addEventListener('click', clearQueueSidePanel);
  if (chaptersToggleBtn) chaptersToggleBtn.addEventListener('click', toggleChapters);
  if (queueToggleBtn) queueToggleBtn.addEventListener('click', toggleQueue);

  // react to settings changes (toggles) and queue changes from elsewhere
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes['settings.v1']) refreshSettings();
      if (changes['queue.v1']) renderQNext();
    });
  }
  store.onChange(function () { refresh(); });
  refresh();
  refreshSettings();
})();
