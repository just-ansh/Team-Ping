# moments — YouTube Timestamped Notes 🍊

**Don't bookmark the video — capture the moment.** A cozy website + Chrome extension combo: one shortcut saves the exact second + your note on YouTube, pins it on the video's progress bar, and turns your saved moments into a study guide or evidence list.

> Problem: people learning from (or collecting evidence from) YouTube hit moments worth keeping, but writing notes breaks flow and finding them later means painful scrubbing.
> Solution: flow-preserving in-player capture → markers on the real timeline → hover to peek, click to jump back → gallery + one-tap export.

## Repo layout

```
extension/          Chrome MV3 extension (load unpacked)
  manifest.json
  src/background.js       commands, side panel, jump-back routing, badge
  src/content/            youtube.js · overlay.js · markers.js · content.js
  src/sidepanel/          Notes Library side panel
  src/lib/                model / exporters / store (synced from shared/)
  assets/icon128.png
website/            static site: landing + gallery (no build step)
  index.html              landing / product page
  gallery.html            dashboard: search, tags, copy/export
  js/  css/               model & exporters synced from shared/; localStorage store
shared/             canonical data model + exporters (edit here, then run scripts/sync-shared.ps1)
design/             approved UI mockups (PNG) + HTML sources used to render them
scripts/            sync-shared.ps1 + CDP smoke tests (node 22+)
MILESTONES.md       build progress against the agreed plan
```

## Quickstart

### 1. Extension (Load unpacked)
1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. **Load unpacked** → select the `extension/` folder
4. Open any YouTube video → press **`Alt+Shift+M`**

### 2. Website
```bash
cd website
python -m http.server 8080     # or any static server
# open http://localhost:8080/gallery.html
```
(Opening `index.html` / `gallery.html` directly as files also works.)

## Shortcuts

| Shortcut | Action |
|---|---|
| `Alt+Shift+M` | Capture Moment (pauses video, prefilled timestamp, focused note) |
| `Ctrl+Enter` | Save the open capture |
| `Esc` | Cancel capture & resume playback |
| `Alt+Shift+L` | Open the Notes Library side panel |
| `/` (on gallery) | Focus search |

- **Quick Mark** saves with no typing (annotate later).
- Tags: 🔥 important · ❓ confusing · 📌 clip — pins on the timeline are colored by tag.
- Hover a pin → preview note/tag; click → Jump Back to the exact second.

## Data & sync (local-first, Firebase-ready)

- Extension stores moments in `chrome.storage.local`; website in `localStorage`. Zero setup, private, demo-safe.
- **Sync path for the demo:** side panel **Export JSON** (copies to clipboard) → gallery **📋 Paste JSON** (or **⬆ Import JSON** file).
- **Firebase hook:** paste a web config into `website/config.js` (`window.MOMENTS_FIREBASE_CONFIG`) to enable live sync later — the store adapter is the single swap point (same `Moments.Store` interface on both sides).
- **✨ Demo data** button in the gallery sidebar loads 3 videos · 13 moments so the gallery is never empty on stage.

## Demo script (the 6-step hero loop)

1. On a YouTube video press `Alt+Shift+M` → video pauses, overlay appears with timestamp.
2. Type a note, pick a tag (or **Quick Mark**) → `Ctrl+Enter` → “Moment saved ✨”.
3. A colored pin appears on the progress bar at that second.
4. Hover the pin → note preview; click → jumps back to that exact time.
5. Open the gallery (`localhost:8080/gallery.html`) — paste the extension JSON (or use demo data) → the video card lists the moments.
6. Click **Copy study guide** → Markdown with ordered timestamps + links.

Side panel (`Alt+Shift+L`) shows the same list anywhere, with Jump Back per row.

## Testing

```bash
node scripts/ext-smoke.mjs        # phase 1: load extension, capture, save, marker rendered (10 checks)
node scripts/ext-smoke2.mjs       # phase 2: hover preview, click-jump, side panel list + jump (4 checks)
```
Requires headless Edge started with `--load-extension=… --remote-debugging-port=9334` (see script headers). Update `PORT` / `EXT_ID` if your unpacked id differs. Unit check for exporters: see `shared/exporters.js` (pure functions).

## Mockups

Approved 3200×1800 UI mockups live in `design/*.png` (sources in `design/src/`). The website and extension UIs were ported from them.

## Status

Tracked in [MILESTONES.md](MILESTONES.md) — capture engine, markers, side panel, and gallery are built and smoke-tested end-to-end in a real browser.

## Speed control (fast forward)

A speed pill (top-right of the player) toggles fast-forward. Off by default; click to enable, then choose a rate from 1.5x/2x/3x/4x/5x. Ads have a separate speed (default 5x, toggleable). Turning the pill off restores the natural playback rate (1x default). Settings persist in extension storage (`settings.v1` -> `speed`).
