/* moments — MV3 service worker (classic; importScripts shared libs) */
importScripts('./lib/model.js', './lib/store.js');

var DASHBOARD_FALLBACK = 'http://localhost:8080/gallery.html';
var BACKEND_URL = 'http://127.0.0.1:8000';
var PENDING_DELETES_KEY = 'pendingDeletes.v1';

/* ---------------- backend sync ----------------
   chrome.storage.local is the source of truth. Every sync upserts the full
   local moment list (idempotent) and replays pending deletes, so existing
   moments are backfilled after the backend comes online or the extension is
   reloaded. */
async function getPendingDeletes() {
  var data = await chrome.storage.local.get(PENDING_DELETES_KEY);
  var arr = data[PENDING_DELETES_KEY];
  return Array.isArray(arr) ? arr : [];
}

async function setPendingDeletes(list) {
  var o = {};
  o[PENDING_DELETES_KEY] = list;
  await chrome.storage.local.set(o);
}

async function addPendingDelete(id) {
  if (!id) return;
  var list = await getPendingDeletes();
  if (list.indexOf(id) === -1) {
    list.push(id);
    await setPendingDeletes(list);
  }
}

async function removePendingDelete(id) {
  var list = await getPendingDeletes();
  var next = list.filter(function (x) { return x !== id; });
  if (next.length !== list.length) await setPendingDeletes(next);
}

async function fetchWithTimeout(url, options, timeoutMs) {
  var opts = Object.assign({ cache: 'no-store' }, options || {});
  var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  var timer = null;
  if (ctrl) {
    opts.signal = ctrl.signal;
    timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 3000);
  }
  try {
    return await fetch(url, opts);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function doSyncAllToBackend() {
  try {
    var pending = await getPendingDeletes();
    for (var i = 0; i < pending.length; i++) {
      var id = pending[i];
      var delResp = await fetchWithTimeout(
        BACKEND_URL + '/api/moments/' + encodeURIComponent(id),
        { method: 'DELETE' },
        3000
      );
      if (!delResp.ok && delResp.status !== 404) {
        throw new Error('delete failed: HTTP ' + delResp.status);
      }
      await removePendingDelete(id);
    }

    var moments = await Moments.Store.list();
    if (moments.length) {
      var syncResp = await fetchWithTimeout(
        BACKEND_URL + '/api/moments/sync',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(moments)
        },
        5000
      );
      if (!syncResp.ok) throw new Error('sync failed: HTTP ' + syncResp.status);
    }
    return { ok: true, count: moments.length };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

var backendSyncRunning = null;
var backendSyncAgain = false;

function requestBackendSync() {
  backendSyncAgain = true;
  if (backendSyncRunning) return backendSyncRunning;
  backendSyncRunning = (async function () {
    var result = { ok: true };
    while (backendSyncAgain) {
      backendSyncAgain = false;
      result = await doSyncAllToBackend();
      if (!result.ok) break;
    }
    backendSyncRunning = null;
    return result;
  })();
  return backendSyncRunning;
}

function dashboardUrl() {
  return chrome.storage.local.get('settings.v1').then(function (data) {
    var s = data['settings.v1'] || {};
    return s.dashboardUrl || DASHBOARD_FALLBACK;
  });
}

function lastYoutubeTab() {
  return chrome.storage.session.get('lastYoutubeTab').then(function (d) {
    return typeof d.lastYoutubeTab === 'number' ? d.lastYoutubeTab : null;
  });
}

function isYoutubeUrl(url) {
  return /^https?:\/\/(www\.)?youtube\.com\//.test(url || '');
}

function notifyOffYouTube(tab, action) {
  var url = '';
  try { url = (tab && tab.url) || ''; } catch (e) { /* ignore */ }
  var onYoutube = isYoutubeUrl(url);
  var quick = action === 'quick';
  var key = quick ? 'Alt+Shift+Q' : 'Alt+Shift+M';
  var verb = quick ? 'quick mark the moment' : 'capture a moment';
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('assets/icon128.png'),
    title: onYoutube ? 'moments — refresh this YouTube tab' : 'moments — open a YouTube video',
    message: onYoutube
      ? 'This tab was opened before moments was loaded. Refresh it (F5), then press ' + key + ' to ' + verb + '.'
      : 'Open a YouTube video, then press ' + key + ' to ' + verb + '. Your Notes Library still opens anywhere with Alt+Shift+L.'
  }).catch(function () { /* notifications unavailable */ });
}

async function resolveCaptureTab(tab) {
  if (tab && tab.id != null) {
    try {
      var fresh = await chrome.tabs.get(tab.id);
      if (fresh) return fresh;
    } catch (e) { /* fall back to the passed tab */ }
    return tab;
  }
  try {
    var active = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (active && active[0] && active[0].id != null) return active[0];
  } catch (e) { /* ignore */ }
  var id = await lastYoutubeTab();
  if (id != null) {
    try { return await chrome.tabs.get(id); } catch (e) { /* ignore */ }
  }
  return null;
}

/* ---------------- commands ---------------- */
chrome.commands.onCommand.addListener(async function (command, tab) {
  if (command === 'capture-moment') {
    var target = await resolveCaptureTab(tab);
    var tabId = target && target.id != null ? target.id : null;
    if (tabId == null) return notifyOffYouTube(target);
    try {
      var resp = await chrome.tabs.sendMessage(tabId, { type: 'openCapture' });
      if (!resp || !resp.ok) notifyOffYouTube(target);
    } catch (e) {
      notifyOffYouTube(target);
    }
  } else if (command === 'quick-mark') {
    var quickTarget = await resolveCaptureTab(tab);
    var quickTabId = quickTarget && quickTarget.id != null ? quickTarget.id : null;
    if (quickTabId == null) return notifyOffYouTube(quickTarget, 'quick');
    try {
      var quickResp = await chrome.tabs.sendMessage(quickTabId, { type: 'quickMark' });
      // Missing/false boolean response means a stale tab without our handler;
      // ad/loading guards still respond with { ok: false, reason: '...' }.
      if (!quickResp || typeof quickResp.ok !== 'boolean') notifyOffYouTube(quickTarget, 'quick');
    } catch (e) {
      notifyOffYouTube(quickTarget, 'quick');
    }
  } else if (command === 'open-library') {
    try {
      if (tab && tab.id != null) {
        await chrome.sidePanel.open({ tabId: tab.id });
      } else {
        await chrome.sidePanel.setOptions({ enabled: true });
      }
    } catch (e) { /* panel not available in this context */ }
  }
});

/* ---------------- action click opens library for active tab ---------------- */
chrome.action.onClicked.addListener(async function (tab) {
  try {
    await chrome.sidePanel.open({ tabId: tab.id });
  } catch (e) { /* ignore */ }
});

chrome.runtime.onInstalled.addListener(function () {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(function () {});
  requestBackendSync();
});

chrome.runtime.onStartup.addListener(function () {
  requestBackendSync();
});

/* ---------------- message router ---------------- */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  var tabId = sender.tab && sender.tab.id;

  // addCurrentVideo can come from a content script (sender.tab set) or from
  // the side panel / player tools (resolve via lastYoutubeTab)
  if (msg.type === 'addCurrentVideo') {
    var forwardAdd = function (tid) {
      if (tid == null) { sendResponse({ ok: false, error: 'no video tab' }); return; }
      chrome.tabs.sendMessage(tid, { type: 'addCurrentVideo' }, function (resp) {
        if (chrome.runtime.lastError || !resp) {
          sendResponse({ ok: false, error: chrome.runtime.lastError ? chrome.runtime.lastError.message : 'no response' });
        } else {
          sendResponse(resp);
        }
      });
    };
    // only trust sender.tab when the message actually came from a YouTube
    // content script; extension pages (side panel in a tab) also get sender.tab
    var senderUrl = sender.url || (sender.tab && sender.tab.url) || '';
    var fromYoutubeTab = tabId != null && /^https?:\/\/(www\.)?youtube\.com\//.test(senderUrl);
    if (fromYoutubeTab) {
      forwardAdd(tabId);
    } else {
      lastYoutubeTab().then(forwardAdd).catch(function (e) { sendResponse({ ok: false, error: String(e) }); });
    }
    return true; // async response
  }

  if (msg.type === 'hello') {
    // remember the most recent YouTube tab so Jump Back / commands can find it
    if (tabId != null) {
      chrome.storage.session.set({ lastYoutubeTab: tabId });
    }
    // also retry any pending backend sync when a YouTube tab initialises
    requestBackendSync();
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'momentSaved') {
    if (tabId != null && typeof msg.count === 'number') {
      chrome.action.setBadgeText({ tabId: tabId, text: msg.count > 0 ? String(msg.count) : '' });
      chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: '#E9633F' });
    }
    sendResponse({ ok: true });
    return false;
  }

  // The current video just ended: drop queue entries for the current video
  // (if any), then open the next one in a new tab and remove it from the queue.
  if (msg.type === 'queueAdvance') {
    (async function () {
      var list = await Moments.Store.queueList();
      if (!list || !list.length) { sendResponse({ ok: true }); return; }
      // find the current tab's video id (prefer the one reported by the content script)
      var vid = msg.videoId || null;
      if (!vid && tabId != null) {
        try {
          var t = await chrome.tabs.get(tabId);
          if (t && t.url) {
            try { vid = new URL(t.url).searchParams.get('v'); } catch (e) { /* not a youtube url */ }
          }
        } catch (e) { /* ignore */ }
      }
      // drop any remaining queue entries for the video that just ended
      if (vid) {
        var rest = list.filter(function (x) { return x.videoId !== vid; });
        if (rest.length !== list.length) {
          await Moments.Store.setQueue(rest);
          list = rest;
        }
      }
      if (!list.length) { sendResponse({ ok: true }); return; }
      var head = list[0];
      await Moments.Store.removeFromQueue(head.id || head.videoId);
      await chrome.tabs.create({ url: head.videoUrl || ('https://www.youtube.com/watch?v=' + head.videoId) });
      sendResponse({ ok: true });
    })().catch(function (e) { sendResponse({ ok: false, error: String(e) }); });
    return true; // async
  }

  if (msg.type === 'jumpBack') {
    (async function () {
      var targetVideoId = msg.videoId || null;
      if (!targetVideoId && msg.videoUrl) {
        try { targetVideoId = new URL(msg.videoUrl).searchParams.get('v'); } catch (e) { /* ignore */ }
      }
      if (targetVideoId) {
        // Reuse the tab already showing this video (if any) instead of
        // opening a duplicate. Candidates: active first, then most recently used.
        var candidates = [];
        try {
          var allTabs = await chrome.tabs.query({
            url: ['*://www.youtube.com/watch*', '*://youtube.com/watch*']
          });
          candidates = (allTabs || []).filter(function (t) {
            try { return new URL(t.url).searchParams.get('v') === targetVideoId; }
            catch (e) { return false; }
          }).sort(function (a, b) {
            if (Boolean(a.active) !== Boolean(b.active)) return a.active ? -1 : 1;
            return (b.lastAccessed || 0) - (a.lastAccessed || 0);
          });
        } catch (e) { candidates = []; }
        for (var i = 0; i < candidates.length; i++) {
          var candId = candidates[i].id;
          if (candId == null) continue;
          try {
            // Confirm the player really is on the target video (SPA safety),
            // then seek in place. Tabs without our content script reject and
            // are skipped, falling through to open a new tab below.
            var state = await chrome.tabs.sendMessage(candId, { type: 'getState' });
            if (!state || !state.ok || state.videoId !== targetVideoId) continue;
            var seekResp = await chrome.tabs.sendMessage(candId, {
              type: 'seek', videoId: targetVideoId, timestamp: msg.timestamp
            });
            if (seekResp && seekResp.ok) {
              var t = await chrome.tabs.get(candId);
              await chrome.tabs.update(candId, { active: true });
              if (t.windowId != null) await chrome.windows.update(t.windowId, { focused: true });
              chrome.storage.session.set({ lastYoutubeTab: candId }).catch(function () {});
              sendResponse({ ok: true, via: 'seek-existing' });
              return;
            }
          } catch (e) { /* try next candidate / fall through to open URL */ }
        }
      }
      var sep = msg.videoUrl.indexOf('?') === -1 ? '?' : '&';
      await chrome.tabs.create({ url: msg.videoUrl + sep + 't=' + Math.floor(msg.timestamp) + 's' });
      sendResponse({ ok: true, via: 'open' });
    })().catch(function (e) {
      sendResponse({ ok: false, error: String(e) });
    });
    return true; // async
  }

  if (msg.type === 'openDashboard') {
    dashboardUrl().then(function (url) {
      chrome.tabs.create({ url: url });
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === 'syncToBackend') {
    (async function () {
      try {
        if (msg.action === 'delete' && msg.id) {
          await addPendingDelete(msg.id);
        }
        var result = await requestBackendSync();
        sendResponse({ ok: !!result.ok, result: result });
      } catch (e) {
        sendResponse({ ok: false, error: String(e) });
      }
    })();
    return true; // async
  }

  return false;
});

// Backfill existing chrome.storage.local moments whenever the worker boots.
requestBackendSync();
