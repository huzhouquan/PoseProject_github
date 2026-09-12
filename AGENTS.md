# AGENTS.md

Personal stretching/rehab pose-tracking demo. The browser runs MediaPipe Pose (CDN-loaded) to score the user against a pose library and saves sessions to an Express + JSON-file backend. All vision processing is client-side.

**Full authoritative spec: read `CLAUDE.md` at the repo root** (architecture, lifecycles, conventions). This file is the condensed operational version.

## Repo layout — nested git repos

The root repo tracks two sibling subprojects, but `Stretch_Github/` and `rehab-backend/` each have their own `.git` (NOT submodules). Commit/push per-subproject as needed.

- `Stretch_Github/` — Vue 3 + Vite SPA
- `rehab-backend/` — Express 5 API on port 3000, JSON-file persistence

## Commands

Frontend (`cd Stretch_Github`):
- `npm install`
- `npm run dev` — Vite dev server
- `npm run build` — outputs to `dist/` (git-ignored)
- Requires Node `^20.19.0 || >=22.12.0`. **No tests and no linter are configured.**

Backend (`cd rehab-backend`):
- `npm install`
- `node server.js` — NOT `npm start`; `package.json` declares `index.js` as main but the real entrypoint is `server.js`
- `PORT=xxxx node server.js` to override port 3000
- `npm test` is a placeholder that exits 1

Order matters: start the backend first, then `npm run dev`. Vite proxies `/api/*` → `http://localhost:3000` (see `vite.config.js`).

## Architecture facts an agent would otherwise get wrong

- `src/App.vue` (~1200 lines) is the state hub: owns the MediaPipe pose engine + camera lifecycle (start/stop/reconnect/self-healing), the per-second session timer, and settlement; wires all child components via `v-model` and props/emits. Sidebar/visions/modals are presentational.
- MediaPipe (`window.Pose`, `window.Camera`, `window.drawConnectors`, `window.drawLandmarks`) comes from `<script>` tags in `index.html` (jsDelivr CDN) — NOT npm packages. The globals don't exist until the CDN loads; graceful degradation is required if it fails.
- Per-frame scoring is pure code in `src/utils/math.js`: `calculateAngle`, `calculateAngle3D`, `evaluatePoseQuality`. `src/utils/time.js` has `formatTime`/`timeToSeconds`.
- Backend sync-reads/writes two JSON files per request: `history.json` (created at runtime) and `poses.json` (the pose library, read by both components). `POST /api/poses` strips the `data:` header, decodes base64, and writes the image into `Stretch_Github/public/images/<id>.jpg` — **the two components must stay side-by-side** at the repo root or image writes break.
- Pose data resolution tier: backend `/api/poses` → local fallback `DEFAULT_POSES` in `src/api/poses.js` (must stay in sync with `rehab-backend/poses.json`).
- Modes: `isTestMode === false` is 训练模式 (skeleton + score overlays); `true` is 考核模式/盲测 (no guidance, only a recording indicator). Scoring runs in both — 考核模式 hides feedback, never scoring.

## Conventions that differ from defaults

- All UI text and code comments are in Chinese — keep new strings/comments consistent with that style.
- **Mirroring**: mirror only symmetric landmarks (index ≥ 11, odd↔even, mirrored via `+1`/`-1`); never mirror centerline points (< 11). When scoring the mirrored view, also swap 左/右 in joint display names.
- **Blind spots / degradation**: joints with missing, out-of-range, or low-visibility (< 0.2) landmarks are skipped and reported as 盲区 — never scored 0. `evaluatePoseQuality` returns the weighted average of scored joints, `null` when effective weight is too low (treat as degraded, don't throw).
- **Offline resilience**: failed `/api/poses` falls back to local defaults; failed `/api/history` must not block the main screen; CDN failure degrades to a friendly message.
- Heavy objects (`Pose`, `Camera`, `Audio`, ECharts `Chart`) are constructed once in `onMounted` and released in `onUnmounted` (stop tracks, clear timers, unbind listeners). Per-frame counters must NOT go into reactive state. Keep start/stop idempotent.
- ECharts (DashboardModal): init only after `nextTick()` with a visible, non-zero-sized container; reuse via `setOption`; `dispose()` and unbind resize listener on close/unmount.
- Keep `src/assets/base.css` even though it's scaffold leftover: its global `box-sizing: border-box` is a hidden layout dependency.

## Gotchas

- `~$README.docx` at the repo root is a junk Word lock file, not documentation.
- `history.json` holds real dev data (git-ignored? no — it's tracked inside `rehab-backend`); don't wipe it casually.
- Root repo has staged deletions of Vue-scaffold files no longer on disk (`HelloWorld.vue`, icons, `assets/logo.svg`, etc.); `src/config/` and `src/components/icons/` are intentionally empty.
- `Stretch_Github/README.md` is untouched Vue scaffold boilerplate; `README.docx` is the real human-facing description.