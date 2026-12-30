# moments — YouTube Timestamped Notes 🍊

**Don't bookmark the video — capture the moment.** A cozy website + Chrome extension combo: one shortcut saves the exact second + your note on YouTube, pins it on the video's progress bar, and turns your saved moments into a study guide or evidence list.

> Problem: people learning from (or collecting evidence from) YouTube hit moments worth keeping, but writing notes breaks flow and finding them later means painful scrubbing.
> Solution: flow-preserving in-player capture → markers on the real timeline → hover to peek, click to jump back → gallery + one-tap export.

## Repo layout

```
extension/          Chrome MV3 extension (load unpacked)
  manifest.json
  src/background.js       commands, side panel, jump-back/queue routing, badge
  src/content/            youtube.js · overlay.js · markers.js · chapters.js · player-tools.js · speed-pill.js · speed-hook.js · content.js
  src/sidepanel/          Notes Library side panel
  src/lib/                model / exporters / store (synced from shared/)
  assets/icon128.png
website/            static site: landing + gallery (no build step)
  index.html              landing / product page
  gallery.html            dashboard: search, tags, copy/export
  js/  css/               model & exporters synced from shared/; localStorage store
shared/             canonical data model + exporters (edit here, then run scripts/sync-shared.ps1)
design/             approved UI mockups (PNG) + HTML sources used to render them
scripts/            sync-shared.ps1 + start-dev.ps1 + CDP smoke tests (node 22+)
MILESTONES.md       build progress against the agreed plan
```

## Quickstart

### 1. Extension (Load unpacked)
1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. **Load unpacked** → select the `extension/` folder
4. Open any YouTube video → press **`Alt+Shift+M`**
5. After pulling updates, click **Reload** on the extension card and refresh open YouTube tabs

> Already had YouTube tabs open before loading/reloading the extension? Refresh that tab once (**F5**) so the content script is injected. If you press the shortcut on a stale tab, moments shows a notification prompting a refresh instead of capturing.
>
> Capture is intentionally blocked while an ad is playing or the player is still loading — a toast explains why — so moments never save the ad clock or a bogus `0:00` timestamp.

### 2. Website + backend
```powershell
.\scripts\start-dev.ps1
# or: powershell -ExecutionPolicy Bypass -File .\scripts\start-dev.ps1
```
The script creates `backend\.venv` if missing, installs `backend/requirements.txt` only when needed (hash marker), then starts:
- FastAPI backend on http://127.0.0.1:8000 (health at /api/health, docs at /docs)
- static website on http://localhost:8080
Open http://localhost:8080/gallery.html.

If old dev services are still listening on ports `8000`/`8080`, the script stops those dev processes automatically before starting fresh ones. If another (unrelated) process holds a port, it stops with a clear message; rerun with `-Force` to stop it too.

To start only the website: `cd website; python -m http.server 8080`.
To start only the backend: `cd backend; .venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000`.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+M` | Capture Moment (pauses video, prefilled timestamp, focused note) |
| `Alt+Shift+Q` | Quick Mark instantly (no note, no overlay — annotate later) |
| `Ctrl+Enter` | Save the open capture or inline edit |
| `Esc` | Cancel capture / inline edit & resume playback |
| `Alt+Shift+L` | Open the Notes Library side panel |
| `[` / `]` (on YouTube) | A–B loop: set loop start / loop end |
| `/` (on gallery) | Focus search |

- **Quick Mark** saves with no typing (annotate later): press `Alt+Shift+Q` on a YouTube video, or use the overlay’s Quick Mark button.
- Tags: 🔥 important · ❓ confusing · 📌 clip — tagged timeline pins show the tag’s actual emoji; untagged moments stay colored circles (chapter pins stay gray circles).
- Hover a pin → preview note/tag, **Jump Back**, **✏️ Edit** (note + tag), or **Remove**; click → Jump Back to the exact second. Side-panel rows can also be edited inline, and row actions wrap onto the next line when the panel is narrow.
- In-player tools (top-left of the player): **Loop** and **+Queue** chips.

## Data & sync (FastAPI backend, JSON storage, Firebase-ready)

- The FastAPI backend stores moments in `backend/data/moments.json`. The extension stores captures in `chrome.storage.local` and syncs them to the backend automatically; existing local moments are backfilled when the extension starts/reloads.
- The gallery reads from the backend and polls every few seconds, so new YouTube moments appear live without refreshing. The sidebar status shows online/offline state.
- Backend offline: extension keeps saving locally and retries on the next capture/start; gallery shows cached moments with an offline status.
- Open the gallery via `http://localhost:8080/gallery.html` (not `file://`) so the page can reach the backend on `127.0.0.1:8000`.
- **JSON backup/transfer:** side panel **Export JSON** → gallery **📋 Paste JSON** / **⬆ Import JSON** (file picker or drag/drop). Imports merge by id and sync to the backend.
- **Firebase hook:** paste a web config into `website/config.js` (`window.MOMENTS_FIREBASE_CONFIG`) to enable live sync later — the store adapter is the single swap point (same `Moments.Store` interface on both sides).
- **✨ Demo data** is only loaded when you explicitly click the sidebar button; it is no longer auto-seeded.

## Demo script (the 6-step hero loop)

1. On a YouTube video press `Alt+Shift+M` → video pauses, overlay appears with timestamp.
2. Type a note, pick a tag (or **Quick Mark**) → `Ctrl+Enter` → “Moment saved ✨”.
3. A colored pin appears on the progress bar at that second.
4. Hover the pin → note preview; click → jumps back to that exact time.
5. Open the gallery (`localhost:8080/gallery.html`) — the video card appears automatically from the backend (paste/import JSON or demo data are optional).
6. Click **Copy study guide** → Markdown with ordered timestamps + links.

Side panel (`Alt+Shift+L`) shows the same list anywhere, with Jump Back, Edit and Remove per row (wrapping onto a new line when narrow) — plus the Queue/Chapters toggles and Export/Import JSON in the footer.

## Testing

```bash
node scripts/ext-smoke.mjs        # phase 1: load extension, capture, save, marker rendered (10 checks)
node scripts/ext-smoke2.mjs       # phase 2: hover preview, click-jump, side panel list + jump (4 checks)
```
Requires headless Edge started with `--load-extension=… --remote-debugging-port=9334` (see script headers). Update `PORT` / `EXT_ID` if your unpacked id differs. Unit check for exporters: see `shared/exporters.js` (pure functions).

> The later workflow features (speed, loop, chapters, queue, remove, smart Jump Back, capture hardening, editable moments, Quick Mark shortcut, emoji pins, JSON import, wrapping side-panel actions) were validated with CDP scripts against a fresh Edge profile; the results and date-stamped notes are recorded in [MILESTONES.md](MILESTONES.md).

## Mockups

Approved 3200×1800 UI mockups live in `design/*.png` (sources in `design/src/`). The website and extension UIs were ported from them.

## Status

Tracked in [MILESTONES.md](MILESTONES.md) — capture engine, markers, side panel, and gallery are built and smoke-tested end-to-end in a real browser.

## Speed control (fast forward)

A speed pill (top-right of the player) toggles fast-forward. Off by default; click to enable, then choose a rate from 1.5x/2x/3x/4x/5x. Ad speedup is a separate option, also **off by default** (5x when enabled). Turning the pill off restores the natural playback rate (1x default). Settings persist in extension storage (`settings.v1` -> `speed`).

## Player workflow features

- **Moment links in exports** — study-guide and evidence-list exports include a clean, plain YouTube URL with a timestamp: `https://www.youtube.com/watch?v=<id>&t=<seconds>s` (`Moments.momentLink` in `shared/model.js`). The per-note **Copy link** buttons were removed as redundant.
- **Import JSON** — the side-panel footer **Import JSON** button toggles an import box accepting pasted JSON, a file picker, or a `.json` file dropped anywhere on the panel. Imports merge with existing moments, skip duplicate ids, and refresh pins, rows and badge via storage change.
- **Editable moments** — every pin's hover card and every side-panel row has **✏️ Edit**. Edit the note in a textarea and change or clear the tag with chips (`Ctrl+Enter` saves, `Esc` cancels); saving updates storage, pins, emoji shape, side panel, badge and exports. Quick marks become normal annotated moments this way. Virtual chapter pins remain non-editable.
- **Remove moments** — every pin's hover card and every side-panel row has **Remove**. Deletion updates storage immediately, removing the pin, panel row and toolbar badge count. Virtual chapter pins have no Remove (they are never stored).
- **Smart Jump Back** — if the moment's video is already open in a tab, Jump Back seeks that tab in place and focuses it instead of opening a duplicate; otherwise it opens the link at the right timestamp.
- **A–B loop** — click the **Loop** chip (top-left) to cycle: click 1 sets A, click 2 sets B, click 3 clears. Keyboard: `[` sets/re-sets A, `]` sets/updates B. When playback passes B it seeks back to A. Loop state is per video and resets on navigation; inert on Shorts and ads.
- **Description chapters as virtual pins** — when enabled, `m:ss` / `h:mm:ss` chapter timestamps found in the video description render as gray pins on the progress bar; clicking one seeks to that chapter. Chapters are **never stored** in your library — they are purely virtual pins re-parsed from the current video's description. Toggle with **Chapters** in the side-panel footer; **off by default** (`settings.v1` -> `chapters.enabled`).
- **Up Next queue (Option A)** — toggle **Queue** in the side-panel footer (off by default, `settings.v1` -> `queue.enabled`). When on, the **+Queue** chip (and **Add current** in the Up Next panel) adds the current video; the side panel's Up Next list shows queued videos with play/remove/clear controls. When a video ends, the next queued video opens in a new tab and is removed from the queue. Queue is stored under `queue.v1` (deduped by video ID, most recently added last).

## Roadmap

**Shipped**
- Speed control (up to 5x + optional ad speedup, default off)
- Moment links in study guide / evidence list exports (per-note Copy link removed)
- Import JSON (paste, file picker, drag & drop)
- Edit moments (note + tag, pin card + side panel)
- Quick Mark shortcut (`Alt+Shift+Q`)
- Tag-emoji timeline pins
- Remove moments (pin card + side panel)
- Smart Jump Back (reuses an open tab, else opens new)
- A–B loop
- Description chapters as virtual pins (toggle, default off)
- Up Next queue — Option A (current-video queue, toggle, default off)

**On hold**
- Up Next queue — Option B (thumbnail hover queue): deferred; Option A covers the demo flow without adding hover UI to every thumbnail.

**Future ideas**
- Resume / continue-watching markers per video
- One-tap frame screenshot attached to a moment
- Transcript-synced notes panel (searchable captions alongside moments)
- Optional live sync via the Firebase hook
