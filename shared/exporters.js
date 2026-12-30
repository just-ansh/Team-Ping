/* moments — export helpers: study guide / evidence list / JSON (classic script) */
(function () {
  'use strict';
  var G = (globalThis.Moments = globalThis.Moments || {});

  function mdEscape(text) {
    return String(text || '').replace(/([\\`*_\[\]])/g, '\\$1');
  }

  function momentLine(m) {
    var tag = m.tag && G.tagInfo ? G.tagInfo(m.tag) : null;
    var tagBit = tag ? ' `' + tag.emoji + ' ' + tag.label + '`' : '';
    var note = m.note ? mdEscape(m.note) : '_(no note — quick mark)_';
    var link = (G.momentLink && G.momentLink(m)) || m.videoUrl;
    return '- **' + G.formatTime(m.timestamp) + '**' + tagBit + ' — ' + note +
      '\n  <' + link + '>';
  }

  function studyGuideMarkdown(group, moments) {
    moments = (moments || group.moments || []).slice().sort(function (a, b) { return a.timestamp - b.timestamp; });
    var lines = [];
    lines.push('# Study guide — ' + mdEscape(group.videoTitle));
    lines.push('');
    lines.push('> ' + moments.length + ' moment' + (moments.length === 1 ? '' : 's') + ' captured with **moments**');
    lines.push('> ' + group.videoUrl);
    lines.push('');
    moments.forEach(function (m) { lines.push(momentLine(m)); });
    lines.push('');
    lines.push('_Captured with moments — hover a pin, jump back, keep learning._');
    return lines.join('\n');
  }

  function evidenceListMarkdown(group, moments) {
    moments = (moments || group.moments || []).slice().sort(function (a, b) { return a.timestamp - b.timestamp; });
    var lines = [];
    lines.push('# Evidence list — ' + mdEscape(group.videoTitle));
    lines.push('');
    lines.push('| # | Timestamp | Tag | Note | Link |');
    lines.push('|---|-----------|-----|------|------|');
    moments.forEach(function (m, i) {
      var tag = m.tag && G.tagInfo ? G.tagInfo(m.tag) : null;
      var note = m.note ? mdEscape(m.note).replace(/\|/g, '\\|') : '—';
      lines.push('| ' + (i + 1) + ' | ' + G.formatTime(m.timestamp) + ' | ' +
        (tag ? tag.emoji + ' ' + tag.label : '—') + ' | ' + note +
        ' | [jump](' + ((G.momentLink && G.momentLink(m)) || m.videoUrl) + ') |');
    });
    lines.push('');
    lines.push('_Source video: ' + group.videoUrl + '_');
    return lines.join('\n');
  }

  function momentsToJSON(moments) {
    return JSON.stringify({ app: 'moments', version: 1, exportedAt: new Date().toISOString(), moments: moments }, null, 2);
  }

  function parseMomentsJSON(text) {
    var data = typeof text === 'string' ? JSON.parse(text) : text;
    var list = Array.isArray(data) ? data : (data && Array.isArray(data.moments) ? data.moments : null);
    if (!list) throw new Error('No moments found in JSON');
    var out = [];
    list.forEach(function (raw) {
      try {
        out.push(G.createMoment({
          id: raw.id,
          videoId: raw.videoId,
          videoTitle: raw.videoTitle,
          videoUrl: raw.videoUrl,
          thumbnail: raw.thumbnail,
          timestamp: raw.timestamp,
          note: raw.note,
          tag: raw.tag,
          createdAt: raw.createdAt
        }));
      } catch (e) { /* skip invalid */ }
    });
    if (!out.length) throw new Error('No valid moments in JSON');
    return out;
  }

  function downloadJSON(moments, filename) {
    var blob = new Blob([momentsToJSON(moments)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'moments-export.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    // fallback for non-secure contexts
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }

  G.studyGuideMarkdown = studyGuideMarkdown;
  G.evidenceListMarkdown = evidenceListMarkdown;
  G.momentsToJSON = momentsToJSON;
  G.parseMomentsJSON = parseMomentsJSON;
  G.downloadJSON = downloadJSON;
  G.copyText = copyText;
})();
