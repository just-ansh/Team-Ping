/* moments — tags page logic */
(function () {
  'use strict';
  var G = window.Moments;
  var store = G.Store;
  var state = {
    tags: [],
    moments: [],
    selectedTag: null,
    status: store.getStatus()
  };

  var tagGrid = document.getElementById('tag-grid');
  var tagListEl = document.getElementById('tag-list');
  var momentsSection = document.getElementById('moments-section');
  var momentsTitle = document.getElementById('moments-title');
  var momentsSubtitle = document.getElementById('moments-subtitle');
  var tagMomentsGrid = document.getElementById('tag-moments-grid');
  var subtitleEl = document.getElementById('subtitle');
  var toastEl = document.getElementById('toast');
  var statusEl = document.getElementById('status');
  var statusTextEl = document.getElementById('status-text');

  var renameId = null;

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
      statusTextEl.textContent = 'Backend offline · showing cached tags';
    } else if (status === 'local') {
      statusTextEl.textContent = 'Local-only mode · saved in this browser';
    } else {
      statusTextEl.textContent = 'Connecting to backend…';
    }
  }

  function isBuiltIn(id) {
    return ['important', 'confusing', 'clip'].indexOf(id) !== -1;
  }

  function BUILT_IN_DEFS() {
    return [
      { id: 'important', name: 'important', color: '#FF8A65', moment_count: 0 },
      { id: 'confusing', name: 'confusing', color: '#FFD166', moment_count: 0 },
      { id: 'clip', name: 'clip', color: '#7FB69E', moment_count: 0 }
    ];
  }

  function allTagsWithCounts(tags, moments) {
    var counts = {};
    moments.forEach(function (m) { if (m.tag) counts[m.tag] = (counts[m.tag] || 0) + 1; });
    var out = [];
    BUILT_IN_DEFS().forEach(function (t) { out.push({ id: t.id, name: t.name, color: t.color, moment_count: counts[t.id] || 0, builtIn: true }); });
    (tags || []).forEach(function (t) { out.push({ id: t.id, name: t.name, color: t.color, moment_count: counts[t.id] || 0, builtIn: false }); });
    return out;
  }

  function updateChrome(tags, moments) {
    document.getElementById('nav-videos').textContent = (new Set(moments.map(function (m) { return m.videoId; }))).size;
    document.getElementById('nav-notes').textContent = moments.length;
    subtitleEl.innerHTML =
      '<b>' + tags.length + ' tag' + (tags.length === 1 ? '' : 's') + '</b> · <b>' +
      moments.length + ' moment' + (moments.length === 1 ? '' : 's') + '</b> saved';
    renderSidebarTags(tags, moments);
  }

  function renderSidebarTags(tags, moments) {
    tagListEl.innerHTML = '';
    var all = allTagsWithCounts(tags, moments);
    all.forEach(function (t) {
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
        state.selectedTag = state.selectedTag === t.id ? null : t.id;
        render();
      });
      tagListEl.appendChild(el);
    });
  }

  function momentLink(m) {
    return G.momentLink ? G.momentLink(m) : (m.videoUrl + '&t=' + Math.floor(m.timestamp) + 's');
  }

  function momentItem(m, onJump, onCopy) {
    var el = document.createElement('article');
    el.className = 'card';
    el.style.padding = '12px';
    el.style.display = 'flex';
    el.style.alignItems = 'center';
    el.style.gap = '10px';

    var thumb = document.createElement('div');
    thumb.className = 'thumb';
    thumb.style.height = '76px';
    thumb.style.width = '76px';
    thumb.style.flex = 'none';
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

    var body = document.createElement('div');
    body.style.flex = '1';
    body.style.minWidth = '0';

    var title = document.createElement('div');
    title.className = 'ctitle';
    title.style.fontSize = '15px';
    title.style.margin = '0 0 2px 0';
    title.textContent = m.videoTitle || 'Untitled video';
    body.appendChild(title);

    var meta = document.createElement('div');
    meta.className = 'cmeta';
    meta.style.margin = '0';
    var info = G.tagInfo ? G.tagInfo(m.tag) : null;
    meta.textContent = G.formatTime(m.timestamp) + (info ? ' · ' + info.label : '');
    body.appendChild(meta);

    el.appendChild(body);

    var actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';

    var jump = document.createElement('button');
    jump.className = 'btn ghost sm';
    jump.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
    jump.title = 'Open on YouTube at ' + G.formatTime(m.timestamp);
    jump.addEventListener('click', function (ev) {
      ev.stopPropagation();
      onJump(m);
    });
    actions.appendChild(jump);

    var copy = document.createElement('button');
    copy.className = 'btn ghost sm';
    copy.textContent = 'Link';
    copy.addEventListener('click', function (ev) {
      ev.stopPropagation();
      onCopy(m);
    });
    actions.appendChild(copy);

    el.appendChild(actions);
    return el;
  }

  function renderTagCard(t, moments) {
    var el = document.createElement('article');
    el.className = 'card';
    el.style.display = 'flex';
    el.style.alignItems = 'center';
    el.style.gap = '12px';
    el.style.padding = '14px';

    var dot = document.createElement('div');
    dot.style.width = '10px';
    dot.style.height = '10px';
    dot.style.borderRadius = '50%';
    dot.style.background = t.color || '#7FB69E';
    dot.style.flex = 'none';
    el.appendChild(dot);

    var body = document.createElement('div');
    body.style.flex = '1';
    body.style.minWidth = '0';

    var nameRow = document.createElement('div');
    nameRow.style.display = 'flex';
    nameRow.style.alignItems = 'center';
    nameRow.style.gap = '8px';
    nameRow.style.marginBottom = '2px';

    var name = document.createElement('span');
    name.style.fontWeight = '750';
    name.textContent = t.name;
    nameRow.appendChild(name);

    var built = document.createElement('span');
    built.style.fontSize = '10px';
    built.style.background = '#F5ECE2';
    built.style.color = varInk2();
    built.style.borderRadius = '999px';
    built.style.padding = '1px 6px';
    built.textContent = t.builtIn ? 'built-in' : 'custom';
    nameRow.appendChild(built);

    var count = document.createElement('span');
    count.style.marginLeft = 'auto';
    count.style.fontSize = '11px';
    count.style.fontWeight = '800';
    count.style.color = varInk2();
    count.textContent = (t.moment_count || 0) + ' moment' + ((t.moment_count || 0) === 1 ? '' : 's');
    nameRow.appendChild(count);
    body.appendChild(nameRow);

    var meta = document.createElement('div');
    meta.style.fontSize = '12px';
    meta.style.color = varInk3();
    meta.textContent = 'id: ' + t.id;
    body.appendChild(meta);
    el.appendChild(body);

    var actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';

    var view = document.createElement('button');
    view.className = 'btn ghost sm';
    view.textContent = 'View';
    view.addEventListener('click', function (ev) {
      ev.stopPropagation();
      state.selectedTag = state.selectedTag === t.id ? null : t.id;
      render();
    });
    if (state.selectedTag === t.id) view.classList.add('on');
    actions.appendChild(view);

    if (!t.builtIn) {
      var rename = document.createElement('button');
      rename.className = 'btn ghost sm';
      rename.textContent = 'Rename';
      rename.addEventListener('click', function (ev) {
        ev.stopPropagation();
        startRename(t, el, nameRow, name);
      });
      actions.appendChild(rename);

      var del = document.createElement('button');
      del.className = 'btn ghost sm';
      del.textContent = 'Delete';
      del.style.color = '#B8441F';
      del.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (t.moment_count > 0) {
          if (!window.confirm('This tag is used by ' + t.moment_count + ' moment' + (t.moment_count === 1 ? '' : 's') + '. Deleting will unassign it from those moments. Continue?')) return;
        } else if (!window.confirm('Delete tag "' + t.name + '"?')) return;
        store.Tags.remove(t.id).then(function () {
          toast('Tag deleted ✨');
          render();
        }).catch(function (e) {
          toast('Delete failed: ' + (e.message || 'backend unavailable'));
        });
      });
      actions.appendChild(del);
    }

    el.appendChild(actions);
    return el;
  }

  function varInk2() { return '#6B5F56'; }
  function varInk3() { return '#9C8F84'; }

  function startRename(t, container, nameRow, nameEl) {
    if (renameId) return;
    renameId = t.id;
    var input = document.createElement('input');
    input.type = 'text';
    input.value = t.name;
    input.style.width = '140px';
    input.style.padding = '4px 8px';
    input.style.border = '1.5px solid var(--line)';
    input.style.borderRadius = '8px';
    input.style.font = 'inherit';
    input.style.fontSize = '13px';
    var save = document.createElement('button');
    save.className = 'btn coral sm';
    save.textContent = 'Save';
    var cancel = document.createElement('button');
    cancel.className = 'btn ghost sm';
    cancel.textContent = 'Cancel';
    var row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '6px';
    row.style.marginTop = '6px';
    row.appendChild(input);
    row.appendChild(save);
    row.appendChild(cancel);
    nameRow.appendChild(row);
    input.focus();

    function finish() {
      renameId = null;
      if (row.parentNode === nameRow) nameRow.removeChild(row);
    }

    save.addEventListener('click', function () {
      var newName = input.value.trim();
      if (!newName) { toast('Enter a name'); return; }
      store.Tags.update(t.id, { name: newName }).then(function () {
        toast('Tag renamed ✨');
        finish();
        render();
      }).catch(function (e) {
        toast('Rename failed: ' + (e.message || 'backend unavailable'));
        finish();
      });
    });
    cancel.addEventListener('click', function () {
      finish();
    });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { save.click(); }
      if (ev.key === 'Escape') { cancel.click(); }
    });
  }

  function render() {
    var tags = state.tags;
    var moments = state.moments;
    var all = allTagsWithCounts(tags, moments);
    if (state.selectedTag && !all.some(function (t) { return t.id === state.selectedTag; })) state.selectedTag = null;

    tagGrid.innerHTML = '';
    if (!all.length) {
      tagGrid.appendChild(document.createTextNode('No tags yet.'));
    } else {
      all.forEach(function (t) { tagGrid.appendChild(renderTagCard(t, moments)); });
    }

    if (state.selectedTag) {
      var sel = all.find(function (t) { return t.id === state.selectedTag; }) || {};
      var tagMoments = moments.filter(function (m) { return m.tag === state.selectedTag; });
      momentsSection.style.display = 'block';
      momentsTitle.textContent = sel.name ? ('" ' + sel.name + ' "') : 'Moments';
      momentsSubtitle.textContent = tagMoments.length + ' moment' + (tagMoments.length === 1 ? '' : 's') + ' · click Link to copy, View to open';
      tagMomentsGrid.innerHTML = '';
      if (!tagMoments.length) {
        tagMomentsGrid.appendChild(document.createTextNode('No moments with this tag yet.'));
      } else {
        tagMoments.forEach(function (m) {
          tagMomentsGrid.appendChild(momentItem(m,
            function (mm) { var l = momentLink(mm); if (l) window.open(l, '_blank', 'noopener'); },
            function (mm) { var l = momentLink(mm); G.copyText(l).then(function () { toast('Link copied 🔗'); }); }));
        });
      }
    } else {
      momentsSection.style.display = 'none';
    }

    updateChrome(tags, moments);
  }

  function refresh() {
    return Promise.all([store.Tags.list(), store.list()]).then(function (results) {
      state.tags = results[0];
      state.moments = G.sortMoments(results[1]);
      render();
    });
  }

  /* create custom tag */
  var nameEl = document.getElementById('tag-name');
  var colorEl = document.getElementById('tag-color');
  var errEl = document.getElementById('create-err');
  var addBtn = document.getElementById('btn-add-tag');

  function slugify(name) {
    return String(name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'tag';
  }

  addBtn.addEventListener('click', function () {
    var name = nameEl.value.trim();
    if (!name) { errEl.textContent = 'Enter a tag name'; return; }
    var id = slugify(name);
    var existingIds = (state.tags || []).map(function (t) { return t.id; }).concat(BUILT_IN_DEFS().map(function (t) { return t.id; }));
    if (existingIds.indexOf(id) !== -1) { errEl.textContent = 'A tag with that name already exists'; return; }
    store.Tags.add({ id: id, name: name, color: colorEl.value }).then(function () {
      toast('Tag created ✨');
      nameEl.value = '';
      errEl.textContent = '';
      refresh();
    }).catch(function (e) {
      errEl.textContent = e.message || 'Backend unavailable — tag not created';
    });
  });
  nameEl.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') { addBtn.click(); }
  });

  /* import/export mirror gallery */
  document.getElementById('btn-export').addEventListener('click', function () {
    G.downloadJSON(state.moments, 'tags-export.json');
    toast('Exported ' + state.moments.length + ' moments ⬇');
  });
  document.getElementById('nav-export').addEventListener('click', function () {
    G.downloadJSON(state.moments, 'tags-export.json');
    toast('Exported ' + state.moments.length + ' moments ⬇');
  });
  document.getElementById('btn-import').addEventListener('click', function () {
    document.getElementById('file-import').click();
  });
  document.getElementById('btn-paste').addEventListener('click', function () {
    var text = window.prompt('Paste moments JSON (e.g. copied from the extension’s Export JSON):');
    if (!text || !text.trim()) return;
    store.importJSON(text.trim()).then(function (res) {
      toast('Imported ' + res.added + ' new moment' + (res.added === 1 ? '' : 's') + ' ✨');
      refresh();
    }).catch(function (e) { toast('Import failed: ' + e.message); });
  });
  document.getElementById('file-import').addEventListener('change', function (ev) {
    var file = ev.target.files && ev.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      store.importJSON(String(reader.result)).then(function (res) {
        toast('Imported ' + res.added + ' new moment' + (res.added === 1 ? '' : 's') + ' ✨');
        refresh();
      }).catch(function (e) { toast('Import failed: ' + e.message); });
    };
    reader.readAsText(file);
    ev.target.value = '';
  });

  store.onStatus(function (status) {
    state.status = status;
    paintStatus(status);
  });
  paintStatus(state.status);

  store.onChange(function () { refresh(); });
  refresh();
})();
