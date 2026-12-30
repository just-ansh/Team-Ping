/* moments — all notes page logic */
(function () {
  'use strict';
  var G = window.Moments;
  var store = G.Store;
  var state = {
    moments: [],
    tags: [],
    query: '',
    tag: '',
    sort: 'newest', // 'newest' | 'oldest'
    status: store.getStatus()
  };

  var grid = document.getElementById('grid');
  var qEl = document.getElementById('q');
  var filtersEl = document.getElementById('filters');
  var sortEl = document.getElementById('sort-control');
  var subtitleEl = document.getElementById('subtitle');
  var toastEl = document.getElementById('toast');
  var statusEl = document.getElementById('status');
  var statusTextEl = document.getElementById('status-text');
  var tagListEl = document.getElementById('tag-list');

  var editingId = null;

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
      statusTextEl.textContent = 'Backend offline · showing cached notes';
    } else if (status === 'local') {
      statusTextEl.textContent = 'Local-only mode · saved in this browser';
    } else {
      statusTextEl.textContent = 'Connecting to backend…';
    }
  }

  function tagChip(tag) {
    var info = G.tagInfo ? G.tagInfo(tag) : null;
    var span = document.createElement('span');
    span.className = 'tagmini' + (info ? ' ' + info.id : '');
    span.textContent = info ? info.label : (tag || 'untagged');
    if (!info || !info.cls) {
      span.style.background = 'rgba(127, 182, 158, .16)';
      span.style.color = '#3F8668';
    }
    return span;
  }

  function updateChrome(list, tags) {
    document.getElementById('nav-videos').textContent = (new Set(list.map(function (m) { return m.videoId; }))).size;
    document.getElementById('nav-notes').textContent = list.length;
    document.getElementById('f-all').textContent = list.length;
    subtitleEl.innerHTML =
      '<b>' + list.length + ' note' + (list.length === 1 ? '' : 's') + '</b> across <b>' +
      (new Set(list.map(function (m) { return m.videoId; }))).size + '</b> video' +
      (new Set(list.map(function (m) { return m.videoId; })).size === 1 ? '' : 's') + ' · saved as you watch ✨';
    renderTags(tags);
    renderFilters(list);
  }

  function renderTags(tags) {
    tagListEl.innerHTML = '';
    (tags || []).forEach(function (t) {
      var el = document.createElement('div');
      el.className = 'ni';
      el.style.cursor = 'pointer';
      el.style.height = '34px';
      el.setAttribute('data-tag', t.id);
      var dot = document.createElement('span');
      dot.className = 'mdot';
      dot.style.width = '9px';
      dot.style.height = '9px';
      dot.style.borderRadius = '50%';
      dot.style.background = t.color || '#7FB69E';
      el.appendChild(dot);
      var label = document.createElement('span');
      label.textContent = t.name;
      el.appendChild(label);
      var count = document.createElement('span');
      count.className = 'n';
      count.textContent = t.moment_count || 0;
      el.appendChild(count);
      el.addEventListener('click', function () {
        state.tag = state.tag === t.id ? '' : t.id;
        render();
      });
      tagListEl.appendChild(el);
    });
  }

  function renderFilters(list) {
    var counts = {};
    list.forEach(function (m) {
      if (m.tag) counts[m.tag] = (counts[m.tag] || 0) + 1;
    });
    filtersEl.innerHTML = '';
    var allBtn = document.createElement('button');
    allBtn.className = 'chip' + (state.tag === '' ? ' dark' : '');
    allBtn.setAttribute('data-tag', '');
    allBtn.innerHTML = 'All <span id="f-all">' + list.length + '</span>';
    filtersEl.appendChild(allBtn);
    (state.tags || []).forEach(function (t) {
      var btn = document.createElement('button');
      btn.className = 'chip' + (state.tag === t.id ? ' on' : '');
      btn.setAttribute('data-tag', t.id);
      btn.innerHTML = t.name + ' <span id="f-' + t.id + '">' + (counts[t.id] || 0) + '</span>';
      if (t.color) btn.style.borderColor = t.color;
      filtersEl.appendChild(btn);
    });
    var sort = document.createElement('span');
    sort.className = 'sort';
    sort.id = 'sort-control';
    sort.textContent = 'Sort: ' + (state.sort === 'newest' ? 'newest first' : 'oldest first');
    sort.style.cursor = 'pointer';
    filtersEl.appendChild(sort);
    sort.addEventListener('click', function () {
      state.sort = state.sort === 'newest' ? 'oldest' : 'newest';
      sort.textContent = 'Sort: ' + (state.sort === 'newest' ? 'newest first' : 'oldest first');
      render();
    });
  }

  /* tag filter clicks (attached once; filtersEl is rebuilt but is the same element) */
  filtersEl.addEventListener('click', function (ev) {
    var btn = ev.target.closest('.chip');
    if (!btn) return;
    var t = btn.getAttribute('data-tag') || '';
    state.tag = state.tag === t ? '' : t;
    Array.prototype.forEach.call(filtersEl.querySelectorAll('.chip'), function (c) {
      c.classList.remove('dark', 'on');
      if (c.getAttribute('data-tag') === state.tag && state.tag) c.classList.add('on');
      if (c.getAttribute('data-tag') === '' && !state.tag) c.classList.add('dark');
    });
    render();
  });

  function momentCard(m) {
    var el = document.createElement('article');
    el.className = 'card';
    el.setAttribute('data-id', m.id);

    var thumb = document.createElement('div');
    thumb.className = 'thumb';
    if (m.thumbnail) {
      var img = document.createElement('img');
      img.src = m.thumbnail;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', function () { img.remove(); });
      thumb.appendChild(img);
    } else {
      var emo = document.createElement('span');
      emo.className = 'emo';
      emo.textContent = '▶️';
      thumb.appendChild(emo);
    }
    var dur = document.createElement('span');
    dur.className = 'dur';
    dur.textContent = G.formatTime(m.timestamp);
    thumb.appendChild(dur);
    el.appendChild(thumb);

    var title = document.createElement('div');
    title.className = 'ctitle';
    title.textContent = m.videoTitle || 'Untitled video';
    el.appendChild(title);

    var meta = document.createElement('div');
    meta.className = 'cmeta';
    var info = G.tagInfo ? G.tagInfo(m.tag) : null;
    meta.appendChild(document.createTextNode(G.formatTime(m.timestamp) + ' · '));
    meta.appendChild(tagChip(m.tag));
    meta.appendChild(document.createTextNode(' · ' + relative(m.createdAt)));
    el.appendChild(meta);

    var txtWrap = document.createElement('div');
    txtWrap.className = 'note-wrap';
    var txt = document.createElement('div');
    txt.className = 'txt' + (m.note ? '' : ' empty');
    txt.textContent = m.note || 'Quick mark — annotate later';
    txtWrap.appendChild(txt);
    el.appendChild(txtWrap);

    var foot = document.createElement('div');
    foot.className = 'cfoot';

    var jump = document.createElement('button');
    jump.className = 'btn ghost sm';
    jump.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>Jump';
    jump.title = 'Open on YouTube at ' + G.formatTime(m.timestamp);
    jump.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var link = G.momentLink ? G.momentLink(m) : (m.videoUrl + '&t=' + Math.floor(m.timestamp) + 's');
      if (link) window.open(link, '_blank', 'noopener');
    });
    foot.appendChild(jump);

    var copy = document.createElement('button');
    copy.className = 'btn ghost sm';
    copy.textContent = 'Copy link';
    copy.title = 'Copy the moment link';
    copy.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var link = G.momentLink ? G.momentLink(m) : (m.videoUrl + '&t=' + Math.floor(m.timestamp) + 's');
      if (!link) return;
      G.copyText(link).then(function () { toast('Moment link copied 🔗'); }).catch(function () { /* ignore */ });
    });
    foot.appendChild(copy);

    var edit = document.createElement('button');
    edit.className = 'btn ghost sm';
    edit.textContent = 'Edit';
    edit.addEventListener('click', function (ev) {
      ev.stopPropagation();
      startEdit(m, el, txtWrap, foot);
    });
    foot.appendChild(edit);

    var remove = document.createElement('button');
    remove.className = 'btn ghost sm';
    remove.textContent = 'Remove';
    remove.style.color = '#B8441F';
    remove.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!window.confirm('Remove this note? This cannot be undone.')) return;
      store.remove(m.id).then(function () {
        toast('Note removed ✨');
      }).catch(function (e) {
        toast('Remove failed: ' + (e.message || 'backend unavailable'));
      });
    });
    foot.appendChild(remove);

    el.appendChild(foot);
    return el;
  }

  function startEdit(m, container, txtWrap, foot) {
    if (editingId) return;
    editingId = m.id;
    container.classList.add('editing');

    var saveBtn = document.createElement('button');
    saveBtn.className = 'btn coral sm';
    saveBtn.textContent = 'Save';
    var cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn ghost sm';
    cancelBtn.textContent = 'Cancel';

    var noteArea = document.createElement('textarea');
    noteArea.className = 'edit-note';
    noteArea.value = m.note || '';
    noteArea.rows = 3;
    noteArea.style.width = '100%';
    noteArea.style.marginBottom = '8px';
    noteArea.style.padding = '8px';
    noteArea.style.border = '1.5px solid var(--line)';
    noteArea.style.borderRadius = '10px';
    noteArea.style.fontFamily = 'inherit';
    noteArea.style.fontSize = '13px';
    txtWrap.innerHTML = '';
    txtWrap.appendChild(noteArea);

    var tagWrap = document.createElement('div');
    tagWrap.className = 'edit-tags';
    tagWrap.style.marginBottom = '8px';
    tagWrap.appendChild(document.createTextNode('Tag '));
    (state.tags || []).forEach(function (t) {
      var btn = document.createElement('button');
      btn.className = 'chip' + (m.tag === t.id ? ' on' : '');
      btn.setAttribute('data-tag', t.id);
      btn.textContent = t.name;
      if (t.color) btn.style.background = t.color + '33';
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        Array.prototype.forEach.call(tagWrap.querySelectorAll('.chip'), function (c) { c.classList.remove('on'); });
        btn.classList.add('on');
        m.__editTag = t.id;
      });
      tagWrap.appendChild(btn);
    });
    var clearTag = document.createElement('button');
    clearTag.className = 'chip' + (!m.tag ? ' on' : '');
    clearTag.setAttribute('data-tag', '');
    clearTag.textContent = 'none';
    clearTag.addEventListener('click', function (ev) {
      ev.stopPropagation();
      Array.prototype.forEach.call(tagWrap.querySelectorAll('.chip'), function (c) { c.classList.remove('on'); });
      clearTag.classList.add('on');
      m.__editTag = null;
    });
    tagWrap.appendChild(clearTag);
    m.__editTag = m.tag || null;

    var actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    actions.style.marginTop = '6px';
    actions.appendChild(saveBtn);
    actions.appendChild(cancelBtn);
    txtWrap.appendChild(tagWrap);
    txtWrap.appendChild(actions);

    noteArea.focus();

    function finish() {
      container.classList.remove('editing');
      editingId = null;
      txtWrap.innerHTML = '';
      var txt = document.createElement('div');
      txt.className = 'txt' + (m.note ? '' : ' empty');
      txt.textContent = m.note || 'Quick mark — annotate later';
      txtWrap.appendChild(txt);
    }

    saveBtn.addEventListener('click', function () {
      var patch = { note: noteArea.value.trim() };
      var chosen = m.__editTag;
      if (chosen !== m.tag) patch.tag = chosen === '' ? null : chosen;
      store.update(m.id, patch).then(function () {
        toast('Note updated ✨');
        finish();
        refresh();
      }).catch(function (e) {
        toast('Update failed: ' + (e.message || 'backend unavailable'));
        finish();
      });
    });
    cancelBtn.addEventListener('click', function () {
      delete m.__editTag;
      finish();
    });
    noteArea.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); saveBtn.click(); }
      if (ev.key === 'Escape') { cancelBtn.click(); }
    });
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
    var list = state.moments;
    var filtered = G.filterMoments(list, {
      query: state.query,
      tags: state.tag ? [state.tag] : []
    });
    if (state.sort === 'newest') {
      filtered = filtered.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    } else {
      filtered = filtered.slice().sort(function (a, b) { return a.createdAt - b.createdAt; });
    }
    grid.innerHTML = '';

    if (!list.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      if (state.status === 'offline') {
        empty.innerHTML =
          '<div class="big">📡</div><h2>Backend offline</h2>' +
          '<p>Start the backend from the project root with <span class="kbd">.\\scripts\\start-dev.ps1</span> ' +
          '(or run uvicorn on <b>127.0.0.1:8000</b>), then keep this page at ' +
          '<b>http://localhost:8080/all-notes.html</b>.</p>';
        var retry = document.createElement('button');
        retry.className = 'btn ghost';
        retry.textContent = 'Retry connection';
        retry.addEventListener('click', function () { refresh(); });
        empty.appendChild(retry);
      } else {
        empty.innerHTML =
          '<div class="big">No notes yet</div><h2>No notes yet</h2>' +
          '<p>Load the Chrome extension, open a YouTube video, and press <span class="kbd">Alt</span> <span class="kbd">Shift</span> <span class="kbd">M</span>. ' +
          'Your moments will land here.</p>';
      }
      grid.appendChild(empty);
      updateChrome(list, state.tags);
      return;
    }
    if (!filtered.length) {
      var none = document.createElement('div');
      none.className = 'empty-state';
      none.innerHTML = '<div class="big">No results</div><h2>Nothing matches</h2><p>Try another word, or clear the tag filter.</p>';
      grid.appendChild(none);
      updateChrome(list, state.tags);
      return;
    }
    filtered.forEach(function (m) { grid.appendChild(momentCard(m)); });
    updateChrome(list, state.tags);
  }

  function refresh() {
    return Promise.all([store.list(), store.Tags.list()]).then(function (results) {
      var moments = results[0];
      var tags = results[1];
      state.moments = G.sortMoments(moments);
      state.tags = tags;
      var snapshot = JSON.stringify(state.moments) + '|' + JSON.stringify(tags);
      if (snapshot !== state.__snapshot) {
        state.__snapshot = snapshot;
        render();
      } else {
        updateChrome(state.moments, state.tags);
      }
    });
  }

  /* search */
  qEl.addEventListener('input', function () { state.query = qEl.value; render(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === '/' && document.activeElement !== qEl && !editingId) {
      ev.preventDefault();
      qEl.focus();
    }
  });

  /* data import/export (mirror gallery) */
  function exportAll() {
    G.downloadJSON(state.moments, 'all-notes-export.json');
    toast('Exported ' + state.moments.length + ' notes ⬇');
  }
  document.getElementById('btn-export').addEventListener('click', exportAll);
  document.getElementById('nav-export').addEventListener('click', exportAll);

  document.getElementById('btn-import').addEventListener('click', function () {
    document.getElementById('file-import').click();
  });
  document.getElementById('btn-paste').addEventListener('click', function () {
    var text = window.prompt('Paste moments JSON (e.g. copied from the extension’s Export JSON):');
    if (!text || !text.trim()) return;
    store.importJSON(text.trim()).then(function (res) {
      toast('Imported ' + res.added + ' new note' + (res.added === 1 ? '' : 's') + ' ✨');
      refresh();
    }).catch(function (e) { toast('Import failed: ' + e.message); });
  });
  document.getElementById('file-import').addEventListener('change', function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      store.importJSON(String(reader.result)).then(function (res) {
        toast('Imported ' + res.added + ' new note' + (res.added === 1 ? '' : 's') + ' ✨');
        refresh();
      }).catch(function (e) { toast('Import failed: ' + e.message); });
    };
    reader.readAsText(file);
    ev.target.value = '';
  });

  store.onStatus(function (status) {
    state.status = status;
    paintStatus(status);
    if (!state.moments.length) render();
  });
  paintStatus(state.status);

  store.onChange(function () { refresh(); });
  refresh();

  setInterval(function () {
    if (document.visibilityState === 'visible' && store.getStatus() !== 'local') refresh();
  }, 2500);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refresh();
  });
  window.addEventListener('focus', function () { refresh(); });
})();
