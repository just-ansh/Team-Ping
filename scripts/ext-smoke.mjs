// CDP smoke test: load the moments extension in headless Edge, open YouTube,
// trigger the capture overlay, save a moment, verify chrome.storage.local.
const PORT = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function httpJson(path) {
  const res = await fetch(`http://127.0.0.1:${PORT}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

async function poll(fn, timeoutMs, everyMs = 400) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeoutMs) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) { lastErr = e; }
    await sleep(everyMs);
  }
  throw new Error('timeout' + (lastErr ? ' (last: ' + lastErr.message + ')' : ''));
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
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
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws connect failed')); });
    return new CDP(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error(method + ' timeout')); }
      }, 10000);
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
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

(async () => {
  // 1. devtools endpoint up?
  const version = await poll(() => httpJson('/json/version'), 20000, 500);
  console.log('browser:', version.Browser);

  // 2. extension service worker target (ours, not Edge built-ins)
  const sw = await poll(async () => {
    const list = await httpJson('/json/list');
    return list.find((t) => t.type === 'service_worker' && t.url.includes('/src/background.js'));
  }, 15000);
  check('service worker target exists', true, sw.url);

  const swCdp = await CDP.connect(sw.webSocketDebuggerUrl);
  await swCdp.send('Runtime.enable');
  const swInfo = await swCdp.eval('({ manifests: typeof Moments !== "undefined", ver: chrome.runtime.getManifest().version, name: chrome.runtime.getManifest().name })');
  check('SW alive + shared libs loaded', swInfo.manifests === true, `v${swInfo.ver} ${swInfo.name}`);

  // 3. open a YouTube watch page (reuse if the previous run left one)
  let page = (await httpJson('/json/list')).find(
    (t) => t.type === 'page' && t.url.includes('watch?v=dQw4w9WgXcQ') && t.webSocketDebuggerUrl
  );
  if (!page) {
    await swCdp.send('Target.createTarget', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    page = await poll(async () => {
      const list = await httpJson('/json/list');
      return list.find((t) => t.type === 'page' && t.url.includes('watch?v=dQw4w9WgXcQ') && t.webSocketDebuggerUrl);
    }, 25000, 600);
  }
  const pageCdp = await CDP.connect(page.webSocketDebuggerUrl);
  await pageCdp.send('Runtime.enable');
  check('youtube watch tab opened', true, page.url);

  // 4. content script registered (hello -> session storage)
  const tabId = await poll(async () => {
    const d = await swCdp.eval('chrome.storage.session.get("lastYoutubeTab").then(d => d.lastYoutubeTab ?? null)', true);
    return d != null ? d : null;
  }, 20000, 700);
  check('content script injected (hello received)', true, 'tabId=' + tabId);

  // 5. player mounted?
  await poll(() => pageCdp.eval('!!document.getElementById("movie_player")'), 30000, 800);
  check('youtube player mounted', true);

  // 6. trigger capture overlay via the shortcut path (synthetic keydown)
  await pageCdp.eval(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'M',code:'KeyM',altKey:true,shiftKey:true,bubbles:true,cancelable:true}))`);
  await sleep(700);
  const overlayOpen = await pageCdp.eval(`(() => {
    const h = document.getElementById('moments-capture-host');
    if (!h || !h.shadowRoot) return false;
    const card = h.shadowRoot.querySelector('.card');
    return !!(card && card.classList.contains('open'));
  })()`);
  check('capture overlay opens on Alt+Shift+M', overlayOpen);

  // 7. type a note and save
  await pageCdp.eval(`(() => {
    const h = document.getElementById('moments-capture-host');
    const ta = h.shadowRoot.querySelector('#m-note');
    ta.value = 'cdp smoke test — walking downhill 🏔️';
    const tagBtn = h.shadowRoot.querySelector('.tag[data-tag="important"]');
    tagBtn.click();
    h.shadowRoot.querySelector('#m-save').click();
    return true;
  })()`);
  await sleep(900);

  const stored = await swCdp.eval('chrome.storage.local.get("moments.v1").then(d => d["moments.v1"] || [])', true);
  const m = Array.isArray(stored) ? stored[0] : null;
  check('moment saved to chrome.storage.local',
    Boolean(m && m.note === 'cdp smoke test — walking downhill 🏔️' && m.tag === 'important' && m.videoId === 'dQw4w9WgXcQ'),
    m ? JSON.stringify({ note: m.note, tag: m.tag, ts: m.timestamp, videoId: m.videoId }) : 'empty storage');

  // 8. overlay closed after save + markers layer present
  const after = await pageCdp.eval(`(() => {
    const h = document.getElementById('moments-capture-host');
    const card = h && h.shadowRoot ? h.shadowRoot.querySelector('.card') : null;
    return { closed: !!(card && !card.classList.contains('open')), markers: !!document.getElementById('moments-markers-layer') };
  })()`);
  check('overlay closes after save', after.closed);
  check('markers layer injected on player', after.markers);

  // 9. markers rendered (needs video duration -> metadata loaded)
  const pinCount = await poll(async () => {
    const n = await pageCdp.eval('document.querySelectorAll("#moments-markers-layer .mk-pin").length');
    return n > 0 ? n : null;
  }, 25000, 900).catch(() => 0);
  check('marker pin rendered on progress bar', pinCount > 0, pinCount + ' pin(s)');

  const failed = results.filter((r) => !r.ok);
  console.log('\n' + (failed.length ? 'SMOKE TEST FAILED' : 'SMOKE TEST PASSED') + ` (${results.length - failed.length}/${results.length})`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('SMOKE TEST ERROR:', e.message);
  process.exit(2);
});
