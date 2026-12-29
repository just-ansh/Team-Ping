/* moments — MV3 service worker (classic; importScripts shared libs) */
importScripts('./lib/model.js', './lib/exporters.js', './lib/store.js');

var DASHBOARD_FALLBACK = 'http://localhost:8080/gallery.html';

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

function notifyOffYouTube(tab) {
  var url = '';
  try { url = (tab && tab.url) || ''; } catch (e) { /* tabs permission */ }
  var onYoutube = /^https?:\/\/(www\.)?youtube\.com\//.test(url);
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('assets/icon128.png'),
    title: onYoutube ? 'moments — refresh this YouTube tab' : 'moments — open a YouTube video',
    message: onYoutube
      ? 'This tab was opened before moments was loaded. Refresh it (F5), then press Alt+Shift+M to capture a moment.'
      : 'Open a YouTube video, then press Alt+Shift+M to capture a moment. Your Notes Library still opens anywhere with Alt+Shift+L.'
  }).catch(function () { /* notifications unavailable */ });
}

/* ---------------- commands ---------------- */
chrome.commands.onCommand.addListener(async function (command, tab) {
  if (command === 'capture-moment') {
    var tabId = tab && tab.id != null ? tab.id : await lastYoutubeTab();
    if (tabId == null) return notifyOffYouTube();
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'openCapture' });
    } catch (e) {
      notifyOffYouTube(tab);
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
});

/* ---------------- message router ---------------- */
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  var tabId = sender.tab && sender.tab.id;

  if (msg.type === 'hello') {
    // remember the most recent YouTube tab so Jump Back / commands can find it
    if (tabId != null) {
      chrome.storage.session.set({ lastYoutubeTab: tabId });
    }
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

  if (msg.type === 'jumpBack') {
    (async function () {
      var tabId2 = await lastYoutubeTab();
      if (tabId2 != null) {
        try {
          await chrome.tabs.sendMessage(tabId2, { type: 'seek', timestamp: msg.timestamp });
          var t = await chrome.tabs.get(tabId2);
          await chrome.tabs.update(tabId2, { active: true });
          if (t.windowId != null) await chrome.windows.update(t.windowId, { focused: true });
          sendResponse({ ok: true, via: 'seek' });
          return;
        } catch (e) { /* fall through to open URL */ }
      }
      await chrome.tabs.create({ url: msg.videoUrl + '&t=' + Math.floor(msg.timestamp) + 's' });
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

  if (msg.type === 'exportMoments') {
    Moments.Store.exportJSON().then(function (json) {
      sendResponse({ ok: true, json: json });
    });
    return true;
  }

  return false;
});
