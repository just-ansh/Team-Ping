# milestones — moments (YouTube Timestamped Notes)

Tracked against the agreed plan (`plan/youtube-timestamped-notes-plan.md` §11).
Tick boxes as each milestone lands; stop and report on a breakthrough.

- [x] **M0 — Repo skeleton + shared core**: `/extension`, `/website`, shared model/exporters/store, design tokens ported from `design/src/mock.css`, README.
- [x] **M1 — Capture engine (breakthrough #1)**: extension loads unpacked; `Alt+Shift+M` opens the in-page capture overlay on YouTube; video pauses; `Ctrl+Enter` saves a Moment (timestamp + note + tag) to `chrome.storage.local`; `Esc` cancels & resumes; Quick Mark works; off-YouTube notice via notification.
- [x] **M2 — Timeline markers**: saved Moments render as colored pins on the YouTube progress bar; hover previews the note/tag; click Jump Backs to the exact second; SPA-safe (yt-navigate-finish + href poll + storage listener).
- [x] **M3 — Notes Library side panel**: `Alt+Shift+L` opens the Chrome side panel; moments grouped by video; search + tag filter; Jump Back per row; Export JSON (clipboard).
- [x] **M4 — Website gallery (breakthrough #2 / hero loop end-to-end)**: landing page + dashboard gallery; localStorage store; search, tag filter, per-video **Copy study guide / evidence list**; JSON import/export + paste-sync + demo seed (3 videos · 13 moments).
- [x] **M5 — Sync story + submission polish**: JSON paste-sync path extension→website documented; Firebase config hook (`website/config.js` + store adapter) stubbed for live sync; README install steps; automated 6-step dry-run via CDP smoke tests.

## Breakthrough log
- **2026-12-29 — M1+M2 verified end-to-end in a real browser (headless Edge + CDP, 10/10 checks):** extension loads → service worker + shared libs alive → content script injects on a live youtube.com watch page → player detected → overlay opens on `Alt+Shift+M` → note+tag saved into `chrome.storage.local` (verified via SW) → overlay closes → markers layer injected → **pin rendered on the real progress bar**.
- **2026-12-29 — M3 verified (4/4 checks):** hover pin shows the saved note + Jump Back button; clicking the pin seeks `video.currentTime` to the moment; side panel lists the moment with correct video title/count; side panel **Jump Back** seeks the YouTube tab.
- **M4 verified by render + unit tests:** landing & gallery screenshotted headless (visual QA vs approved mockups); exporters unit-tested in node (sorted timestamps, markdown, JSON roundtrip). Extension→gallery data path = Export JSON → Paste/Import JSON in gallery.
- **Left for the team (non-blocking):** paste a Firebase config for live sync; run the manual 6-step script once on stage; record demo video / PPT.
