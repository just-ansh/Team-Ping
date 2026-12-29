// Phase 2: marker hover preview + Jump Back + side panel library (runs against live instance on :9334)
const PORT = 9334;
const EXT_ID = 'aeoknoiclkobnkpgnbjdblgggobklmjb';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function httpJson(path) {
  const res = await fetch(`http://127.0.0.1:${PORT}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
async function poll(fn, timeoutMs, everyMs = 400) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeoutMs) {
    try { const v = await fn(); if (v) return v; } catch (e) { lastErr = e; }
    await sleep(everyMs);
  }
  throw new Error('timeout' + (lastErr ? ' (last: ' + lastErr.message + ')' : ''));
}
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      }
    };
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws failed')); });
    return new CDP(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error(method + ' timeout')); } }, 10000);
    });
  }
  async eval(expression, awaitPromise = false) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error('page error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

(async () => {
  const version = await httpJson('/json/version');
  const browser = await CDP.connect(version.webSocketDebuggerUrl);

  // open the side panel page first (also wakes the extension service worker)
  await browser.send('Target.createTarget', { url: `chrome-extension://${EXT_ID}/src/sidepanel/sidepanel.html` });
  const panelT = await poll(async () => {
    const l = await httpJson('/json/list');
    return l.find((t) => t.type === 'page' && t.url.includes('sidepanel.html') && t.webSocketDebuggerUrl);
  }, 10000);
  const panel = await CDP.connect(panelT.webSocketDebuggerUrl);
  await panel.send('Runtime.enable');
  // wake the extension service worker by pinging it from the panel page
  await panel.eval(`chrome.runtime.sendMessage({ type: 'ping' }).catch(() => null)`, true).catch(() => null);

  const swT = await poll(async () => {
    const l = await httpJson('/json/list');
    return l.find((t) => t.type === 'service_worker' && t.url.includes('/src/background.js'));
  }, 20000, 600);
  const sw = await CDP.connect(swT.webSocketDebuggerUrl);
  await sw.send('Runtime.enable');

  const pageT = await poll(async () => {
    const l = await httpJson('/json/list');
    return l.find((t) => t.type === 'page' && t.url.includes('watch?v=dQw4w9WgXcQ') && t.webSocketDebuggerUrl);
  }, 10000);
  const page = await CDP.connect(pageT.webSocketDebuggerUrl);
  await page.send('Runtime.enable');

  // 1. hover a marker pin -> preview card with the saved note
  await page.eval(`(() => {
    const pin = document.querySelector('#moments-markers-layer .mk-pin');
    pin.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    return true;
  })()`);
  await sleep(400);
  const hover = await page.eval(`(() => {
    const card = document.querySelector('#moments-markers-layer .mk-card');
    if (!card) return null;
    return { note: card.querySelector('.note')?.textContent || '', hasJump: !!card.querySelector('.jb') };
  })()`);
  check('hover preview card shows saved note',
    Boolean(hover && hover.note.includes('walking downhill') && hover.hasJump),
    hover ? JSON.stringify(hover) : 'no card');

  // 2. click pin -> Jump Back (seek to the moment's timestamp)
  await page.eval(`(() => { const v = document.querySelector('#movie_player video'); if (v) v.currentTime = 40; return true; })()`);
  await sleep(300);
  await page.eval(`(() => { document.querySelector('#moments-markers-layer .mk-pin').click(); return true; })()`);
  await sleep(500);
  const ct = await page.eval(`document.querySelector('#movie_player video').currentTime`);
  check('click pin jumps back to moment time', Math.abs(ct - 1.07) < 1.5, 'currentTime=' + ct);

  // 3. side panel loads and lists the moment
  const panelInfo = await poll(async () => {
    return await panel.eval(`(() => ({
      rows: document.querySelectorAll('.prow').length,
      count: document.getElementById('count')?.textContent || '',
      title: document.querySelector('.stitle')?.textContent || ''
    }))()`);
  }, 8000, 500);
  check('side panel lists captured moment',
    panelInfo.rows >= 1 && panelInfo.count.includes('moment') && panelInfo.title.includes('Never Gonna'),
    JSON.stringify(panelInfo));

  // 4. Jump Back from the side panel seeks the YouTube tab
  await page.eval(`(() => { const v = document.querySelector('#movie_player video'); if (v) v.currentTime = 60; return true; })()`);
  await sleep(300);
  await panel.eval(`document.querySelector('.jb').click()`);
  await sleep(900);
  const ct2 = await page.eval(`document.querySelector('#movie_player video').currentTime`);
  check('side panel Jump Back seeks the video', Math.abs(ct2 - 1.07) < 2, 'currentTime=' + ct2);

  const failed = results.filter((r) => !r.ok);
  console.log('\n' + (failed.length ? 'PHASE2 FAILED' : 'PHASE2 PASSED') + ` (${results.length - failed.length}/${results.length})`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('PHASE2 ERROR:', e.message); process.exit(2); });
