# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

A personal stretching / rehab pose-tracking web demo. The browser runs MediaPipe Pose (loaded from CDN) to detect body landmarks in real time, scores the user against a configurable exercise library, and saves training sessions to a Node/Express backend that persists to JSON files. All vision processing is client-side — no image data is uploaded. The app assumes a working internet connection (MediaPipe ships from jsDelivr).

Two components, each containing its own `.git` directory:
- `Stretch_Github/` — Vue 3 + Vite SPA, componentized. `src/App.vue` is the state hub: it owns the MediaPipe/vision engine, camera lifecycle with self-healing, the per-second session timer, and session settlement, and assembles the child components. Pure functions live in `src/utils/`, API calls in `src/api/`, dialogs in `src/components/modals/`, the control panel in `src/components/sidebar/Sidebar.vue`, the camera stage (video+canvas) in `src/components/vision/CameraStage.vue`, and the landing screen in `src/components/landing/VisionBoot.vue`. `src/main.js` mounts only `App.vue` and imports `assets/main.css`.
- `rehab-backend/` — Express 5 server on port 3000 with JSON-file persistence.

## Commands

Frontend (`cd Stretch_Github`):
- `npm install`
- `npm run dev` — Vite dev server
- `npm run build` — production build (outputs to `dist/`, which is git-ignored)
- `npm run preview`
- Requires Node `^20.19.0 || >=22.12.0`. No tests or linter are configured.

Backend (`cd rehab-backend`):
- `npm install`
- `node server.js` — starts the server on port 3000 (override with `PORT`, e.g. `PORT=3999 node server.js`)
- `npm test` is a placeholder (`index.js` is declared as main in package.json, but the real entry point is `server.js`).

Development workflow: start the backend first, then `npm run dev` in the frontend. Vite's dev proxy (`vite.config.js`) forwards any `/api` request to `http://localhost:3000`.

## Architecture

### Frontend — `Stretch_Github/src/`

- `src/App.vue` — state hub. Owns the shared reactive state (mode, pose selection, camera status, history), the MediaPipe engine and camera lifecycle, and session settlement (`startCamera`/`stopCamera`/`onResults`/`reconnectCamera`/`warmUpPoseEngine`). Binds child components via `v-model` and props/emits.
- `src/api/` — HTTP layer: `poses.js` (`fetchPosesFromApi`, `DEFAULT_POSES` local fallback) and `history.js` (`fetchHistoryRecords`, `createHistoryRecord`, `deleteHistoryRecord`, `batchDeleteHistoryRecords`, `clearHistoryByNickname`).
- `src/utils/` — pure functions: `math.js` (`calculateAngle`, `calculateAngle3D`, `evaluatePoseQuality`) and `time.js` (`formatTime`, `timeToSeconds`).
- `src/components/modals/` — overlay dialogs driven by `v-model:show`: DisclaimerModal, IntroModal, HistoryModal (owns checkbox selection internally), DashboardModal (owns the ECharts lifecycle), ReportModal.
- `src/components/sidebar/Sidebar.vue` — pure presentational control panel; receives state via props, notifies App via emits.
- `src/components/vision/CameraStage.vue` — hosts the `<video>`/`<canvas>` and exposes their refs to App via `defineExpose`. Also renders the DOM-compositing danmaku (Web Animations API) and the top HUD, driven by `danmaku`/`hud` props.
- `src/components/landing/VisionBoot.vue` — pure-visual landing layer (SVG skeleton animation). It never touches WebGL/MediaPipe init, which runs in parallel in `App.vue`'s `onMounted`.

Three layers that are easy to confuse (behavior unchanged by the refactor):

1. **MediaPipe setup.** `index.html` loads `@mediapipe/pose`, `camera_utils`, and `drawing_utils` from the jsDelivr CDN as globals (`window.Pose`, `window.Camera`, `window.drawConnectors`, `window.drawLandmarks`). `onMounted` constructs one `Pose` engine and one `Camera`, held in plain module-level variables; `Camera.onFrame` feeds each video frame into `poseEngine.send()`, whose `onResults` callback drives the per-frame work. These globals do not exist until the CDN loads; if CDN fails, `onMounted` degrades gracefully (friendly message, no engine). A background warmup (`warmUpPoseEngine`) pre-downloads the WASM/TFLite model on page load so camera start is instant.

2. **Per-frame pose evaluation** (runs on every detected frame and must stay fast):
   - `calculateAngle(a, b, c)` / `calculateAngle3D(a, b, c)` — pure angle via atan2 / dot product, normalized to [0, 180], null on degenerate inputs.
   - `evaluatePoseQuality(landmarks, standard, use3d)` — weighted scoring per the active pose's `joints` config. Evaluates both the raw and the mirrored view and keeps the better score (unless `symmetric === false`, which locks the target side). Joints whose landmarks are missing, out-of-range, or below `visibility 0.2` are skipped and reported as blind spots (盲区), never scored 0. Score = weighted average of scored joints; returns `null` when effective weight is too low, so callers can treat the frame as degraded instead of throwing. Returns `{score, isStandard, details, advice}` with a single "worst joint" advice string.
   - Only low-frequency state goes into `ref`/`reactive`; per-frame counters and the timer are plain `let`. A `setInterval` ticks the session clock; every 30 valid seconds it triggers a cheer sound and a danmaku overlay (danmaku only in 训练模式).

3. **Session/history UI.** Sessions are saved and loaded via `/api/*`. Pose data resolves through tiers: backend `/api/poses` → `DEFAULT_POSES` in `src/api/poses.js` (must stay in sync with `rehab-backend/poses.json`).

Modes: `isTestMode === false` is 训练模式 (draws skeleton + score overlays); `true` is 考核模式/盲测 (no guidance, only a "recording" indicator). The final session score blends average angle (60%) and time ratio (40%). In `onResults`, the evaluation runs in both modes — 考核模式 only hides the visual feedback, never the scoring.

### Backend — `rehab-backend/server.js`

Express with CORS and 50 MB JSON body limits. Persistence is two JSON files read/written synchronously on each request:
- `rehab-backend/poses.json` — the exercise library: `{ <id>: { name, image, joints: [...] } }`. This is the master copy the server serves.
- `rehab-backend/history.json` — training records; does not exist until runtime (the reader returns `[]` when the file is absent).
- Base64 pose images are stripped of their `data:` header, decoded, and written to `Stretch_Github/public/images/<id>.jpg`; the JSON stores only the short relative path `images/<id>.jpg`. The backend writes directly into the frontend's `public/` folder, so the two components must stay side-by-side at the repo root.

API routes: `GET /api/history`, `POST /api/history` (validates required fields), `DELETE /api/history/:id`, `POST /api/history/batch`, `DELETE /api/history/all` (clear by nickname), `GET /api/poses`, `POST /api/poses`, `DELETE /api/poses/:id`.

## Pose data schema

Each pose entry has a `joints` array; every joint is `{ id, name, p1, p2, p3, target, weight }`, where `p1/p2/p3` are MediaPipe landmark indices and `p2` is the angle vertex. Indices ≥ 11 are left/right pairs (odd = left, even = right) and mirror by `+1/-1`; indices < 11 are centerline and must never be mirrored. `target` is the desired angle in degrees; `weight` weights the joint in the score. Images live in `Stretch_Github/public/images/` (pose1.jpg…pose5.jpg); `public/audio/cheer.mp3` is the celebration sound.

## Project conventions

The non-obvious rules to respect:

- **Mirroring**: mirror only symmetric landmarks (index ≥ 11, odd↔even); never flip centerline points. When scoring the mirrored view, also swap 左/右 in joint display names. Validate every landmark index — out-of-range indices must degrade to blind spots, never throw.
- **Blind spots / degradation**: joints with missing or low-visibility landmarks are skipped and marked 盲区, never 0. Score = weighted average of the scored joints; return a recognizable empty/degraded result (`null`) instead of throwing when nothing can be scored. If both raw and mirrored views are computable, score both and keep the better.
- **Graceful offline fallback**: the UI must keep working when the backend is offline — a failed `/api/poses` falls back to local defaults; a failed `/api/history` must not block the main screen. Validate and clean inbound data before persisting; strip the base64 header before decoding. CDN failure must degrade to a friendly message, not crash `onMounted`.
- **ECharts** (DashboardModal): init only after `nextTick()` once the container is visible and non-zero-sized; reuse one instance and update via `setOption`; `dispose()` on close/unmount; resize on window resize and unbind the listener on unmount; show an empty-state message instead of rendering an empty chart.
- **Canvas/performance**: construct heavy objects (`Pose`, `Camera`, `Audio`, `Chart`) once in `onMounted` and release everything in `onUnmounted` (stop all `MediaStreamTrack`s, clear `setInterval`/`setTimeout`, cancel rAF/animations, remove listeners). Keep start/stop idempotent. Do not push per-frame values into reactive state. The HUD and danmaku render as DOM-compositing layers (`transform`/`opacity` only), not canvas draws, to keep the MediaPipe loop fast.
- **Camera self-healing**: the lifecycle guards against overlapping start/stop (`isCameraStarting`, `stopRequested`, `frameBusy`) and auto-recovers from track-end, page-hide, and WebGL-context-lost events. A deliberate user stop must cancel any pending auto-reconnect.

## Misc

- All UI text and code comments are in Chinese — keep new strings and comments consistent with that style.
- `src/assets/base.css` + `main.css` are Vue scaffold leftovers, but **keep them**: `base.css`'s global `box-sizing: border-box` is a hidden layout dependency (e.g. full-width `.btn` with padding/border), and `main.js` imports `main.css`. App.vue's global styles deliberately override the scaffold's `body`/`#app` layout rules.
- The root repo tracks scaffold files that are already deleted on disk (`HelloWorld.vue`, `TheWelcome.vue`, `WelcomeItem.vue`, `icons/Icon*.vue`, `assets/logo.svg`, `config/poses.json`) — they show as deleted in `git status` and should be committed as deletions. `src/config/` and `src/components/icons/` are now empty directories.
- `~$README.docx` in the repo root is a Word temp/lock file (junk); don't treat it as project documentation.
- The root `CLAUDE.md`-adjacent docs: `README.docx` is the human-facing description; `Stretch_Github/README.md` is untouched Vue scaffold boilerplate.
