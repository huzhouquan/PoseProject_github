# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

A personal stretching / rehab pose-tracking web demo. The browser runs MediaPipe Pose (loaded from CDN) to detect body landmarks in real time, scores the user against a configurable exercise library, and saves training sessions to a Node/Express backend that persists to JSON files. All vision processing is client-side — no image data is uploaded. The app assumes a working internet connection (MediaPipe ships from jsDelivr).

The root repository includes both components. Older local checkouts may also contain independent `.git` directories in each component:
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
- `src/api/` — HTTP layer: `poses.js` (`fetchPosesFromApi`, `DEFAULT_POSES` local fallback), `history.js` (`fetchHistoryRecords`, `createHistoryRecord`, `deleteHistoryRecord`, `batchDeleteHistoryRecords`, `clearHistoryByNickname`), and `request.js` (10-second request timeout and cancellation).
- `src/utils/` — pure functions: `math.js` (`calculateAngle`, `calculateAngle3D`, `evaluatePoseQuality`) and `time.js` (`formatTime`, `timeToSeconds`); `resources.js` loads the CDN globals with timeout/retry, and `drafts.js` persists pending reports in browser localStorage.
- `src/components/modals/` — overlay dialogs driven by `v-model:show`: DisclaimerModal, IntroModal, HistoryModal (owns checkbox selection internally), DashboardModal (owns the ECharts lifecycle), ReportModal.
- `src/components/sidebar/Sidebar.vue` — pure presentational control panel; receives state via props, notifies App via emits.
- `src/components/vision/CameraStage.vue` — hosts the `<video>`/`<canvas>` and exposes their refs to App via `defineExpose`. Also renders the DOM-compositing danmaku (Web Animations API) and the top HUD, driven by `danmaku`/`hud` props.
- `src/components/landing/VisionBoot.vue` — pure-visual landing layer (SVG skeleton animation). It never touches WebGL/MediaPipe init, which runs in parallel in `App.vue`'s `onMounted`.

Three layers that are easy to confuse (behavior unchanged by the refactor):

1. **MediaPipe setup.** After the app mounts, `src/utils/resources.js` asynchronously loads `@mediapipe/pose`, `camera_utils`, and `drawing_utils` from the jsDelivr CDN as globals (`window.Pose`, `window.Camera`, `window.drawConnectors`, `window.drawLandmarks`). The app shell renders independently; each script has a 20-second timeout and can be retried. `initializeVision` constructs one `Pose` engine and one `Camera` after the globals are ready, held in plain module-level variables; `Camera.onFrame` feeds each video frame into `poseEngine.send()`, whose `onResults` callback drives the per-frame work. CDN failure shows a friendly message while the pose library and history remain accessible. A background warmup (`warmUpPoseEngine`) pre-downloads the WASM/TFLite model. Device start, warmup, inference and initial frame readiness have 60-second recovery limits: release the camera and offer a page refresh for an irrecoverably pending task, rather than create concurrent replacement engines.

2. **Per-frame pose evaluation** (runs on every detected frame and must stay fast):
   - `calculateAngle(a, b, c)` / `calculateAngle3D(a, b, c)` — pure angle via atan2 / dot product, normalized to [0, 180], null on degenerate inputs.
   - `evaluatePoseQuality(landmarks, standard, use3d)` — weighted scoring per the active pose's `joints` config. Evaluates both the raw and the mirrored view and keeps the better score (unless `symmetric === false`, which locks the target side). Joints whose landmarks are missing, out-of-range, or below `visibility 0.2` are skipped and reported as blind spots (盲区), never scored 0. Score = weighted average of scored joints; returns `null` when effective weight is too low, so callers can treat the frame as degraded instead of throwing. Returns `{score, isStandard, details, advice}` with a single "worst joint" advice string.
   - Only low-frequency state goes into `ref`/`reactive`; per-frame counters and the timer are plain `let`. A `setInterval` ticks the session clock; every 30 valid seconds it triggers a cheer sound and a danmaku overlay (danmaku only in 训练模式).

3. **Session/history UI.** Sessions are saved and loaded via `/api/*`. Pose data resolves through tiers: backend `/api/poses` → `DEFAULT_POSES` in `src/api/poses.js` (must stay in sync with `rehab-backend/poses.json`). Pending reports are stored separately by record ID under `stretch:pending-report:v1:` in localStorage, restored for the current nickname, and removed only after successful saving. New records add `scoringVersion: 'pose-v1'`, ISO `startedAt`, and `poseId`; unversioned history retains its original score and is labelled as having an unknown rule version. Timing begins only after a real video frame renders, and pauses while the stream is stale or hidden.

Modes: `isTestMode === false` is 训练模式 (draws skeleton + score overlays); `true` is 考核模式/盲测 (no guidance, only a "recording" indicator). The final session score blends average angle (60%) and time ratio (40%). In `onResults`, the evaluation runs in both modes — 考核模式 only hides the visual feedback, never the scoring.

### Backend — `rehab-backend/server.js`

Express with CORS and 50 MB JSON body limits. Persistence is two JSON files read/written synchronously on each request:
- `rehab-backend/poses.json` — the exercise library: `{ <id>: { name, image, joints: [...] } }`. This is the master copy the server serves.
- `rehab-backend/history.json` — local training records excluded from the root repository. Preserve existing data, including records tracked by older local backend checkouts. A missing primary and backup returns `[]`.
- Base64 pose images are stripped of their `data:` header, decoded, and written to `Stretch_Github/public/images/<id>.jpg`; the JSON stores only the short relative path `images/<id>.jpg`. The backend writes directly into the frontend's `public/` folder, so the two components must stay side-by-side at the repo root.

API routes: `GET /api/history`, `POST /api/history` (validates fields and ranges; the same ID and content is idempotent, conflicting content returns 409), `DELETE /api/history/all` (clear by nickname; registered before the ID route), `DELETE /api/history/:id`, `POST /api/history/batch`, `GET /api/poses`, `POST /api/poses`, `DELETE /api/poses/:id`. Pose writes validate IDs, joints, image format/size and the final image directory, and preserve `symmetric`. Invalid JSON files fall back to a valid backup with a recovery header; without a valid backup, return a JSON error without resetting the data.

## Pose data schema

Each pose entry has a `joints` array; every joint is `{ id, name, p1, p2, p3, target, weight }`, where `p1/p2/p3` are MediaPipe landmark indices and `p2` is the angle vertex. Indices ≥ 11 are left/right pairs (odd = left, even = right) and mirror by `+1/-1`; indices < 11 are centerline and must never be mirrored. `target` is the desired angle in degrees; `weight` weights the joint in the score. Images live in `Stretch_Github/public/images/` (pose1.jpg…pose5.jpg); `public/audio/cheer.mp3` is the celebration sound.

## Project conventions

The non-obvious rules to respect:

- **Mirroring**: mirror only symmetric landmarks (index ≥ 11, odd↔even); never flip centerline points. When scoring the mirrored view, also swap 左/右 in joint display names. Validate every landmark index — out-of-range indices must degrade to blind spots, never throw.
- **Blind spots / degradation**: joints with missing or low-visibility landmarks are skipped and marked 盲区, never 0. Score = weighted average of the scored joints; return a recognizable empty/degraded result (`null`) instead of throwing when nothing can be scored. If both raw and mirrored views are computable, score both and keep the better.
- **Graceful offline fallback**: the UI must keep working when the backend is offline — a failed `/api/poses` falls back to local defaults; a failed `/api/history` must not block the main screen. Validate and clean inbound data before persisting; strip the base64 header before decoding. CDN failure must degrade to a friendly message, not crash `onMounted`.
- **ECharts** (DashboardModal): init only after `nextTick()` once the container is visible and non-zero-sized; reuse one instance and update via `setOption`; `dispose()` on close/unmount; resize on window resize and unbind the listener on unmount; show an empty-state message instead of rendering an empty chart.
- **Canvas/performance**: construct heavy objects once when their resources/containers are ready (`Pose` and `Camera` through `initializeVision`, `Audio` in `onMounted`, `Chart` when its modal is visible), and release everything in `onUnmounted` (stop all `MediaStreamTrack`s, clear `setInterval`/`setTimeout`, cancel rAF/animations, remove listeners). Keep start/stop idempotent. Do not push per-frame values into reactive state. The HUD and danmaku render as DOM-compositing layers (`transform`/`opacity` only), not canvas draws, to keep the MediaPipe loop fast.
- **Camera self-healing**: the lifecycle guards against overlapping start/stop (`isCameraStarting`, `stopRequested`, `frameBusy`) and auto-recovers from track-end, page-hide, and WebGL-context-lost events. Hidden pages also invalidate pending device starts and pause queued reconnects; late authorization releases its tracks, and foreground recovery waits for the native start task to finish. `sessionActive` is a low-frequency ref: a disconnected session keeps its settings locked and its stop/settlement action available, and manual recovery must not reset its results. A deliberate user stop must cancel any pending auto-reconnect.

## P2 状态与维护约定

识别显示统一由 `visionStatus` 派生，`visionPhase` 只在状态转移时更新。设备已连接不代表画面可用，计时与考核记录提示都必须等真实视频帧完成渲染。

| 状态 | 进入条件 | 计时及可执行操作 |
| --- | --- | --- |
| idle | 未启动或已结算 | 不计时，可选动作、模式并开始 |
| connecting | 原生启动或重连中 | 不累计，保留取消/结算动作 |
| preparing | 设备连接成功，仍等首帧 | 不累计，提示模型/画面准备；10 秒提示、60 秒恢复期限 |
| running | 本轮真实画面成功渲染 | 原有评分及逐秒计时；考核仅隐藏指导 |
| paused | 断流、画面过期、后台或推理短时无响应 | 冻结计时及达标状态，保留原会话设置锁与结算；恢复需本轮新帧 |
| failed | 无活动会话且连接失败 | 不计时，可重新连接 |
| reload | 无法取消的原生任务超过恢复期限 | 释放并结算后提示刷新；待保存报告必须先存入本机，存储失败则禁止刷新 |

不变量与定时器归属：

- `sessionActive` 表示未结算会话，`cameraRunning` 仅表示流状态；两者不可互相替代。断连恢复不重置会话累计，旧轮次结果由 `cameraGeneration` 和 `pendingCameraFrame` 丢弃。
- `clearFirstFrameTimers` 清理首帧的提示与恢复期限，`clearFrameWatchdog` 清理短时推理看门狗，`clearVisionRecoveryTimers` 清理引擎的恢复期限。释放流时不能取消仍未返回的推理恢复期限；只能在对应任务完成、要求刷新或卸载时清理。
- `scheduleReconnect` 先取消旧队列，队列触发时先清空引用；手动停止、隐藏页面、卸载均取消队列。前台恢复仍等待上一次原生启动完成，禁止并发创建替代引擎。
- 生命周期助手保留在 `App.vue` 内小步提取，不改变评分、镜像、盲区和训练/考核口径。重构前后沿用 `.ui-review` 的故障模拟与真实构建，不引入测试框架。
- 语音用户开关与实际监听状态分离：`onstart` 才进入 listening；starting 最长 20 秒。静默 `no-speech` 和已启动监听的正常结束不消耗故障预算，结束后间隔 1 秒继续监听。网络故障、未开始监听便结束或普通启动异常按 1/2/4 秒最多重试三次；权限/设备/服务拒绝直接停用。只有 `onend` 释放占用后才允许复用识别器；快速关闭/开启和 `InvalidStateError` 先取消旧监听并等待结束，20 秒仍未结束则要求刷新，禁止并发启动。正常结束、静默或收到有效识别结果恢复重试预算；仅处理新增最终结果，不记录语音原文。错误提示保留实际错误码，浏览器内置语音服务不可用时建议独立 Chrome / Edge；不接入收费服务。关闭取消重试并等待旧监听释放，卸载清理两个语音定时器并忽略迟到指令；语音服务失败不阻塞摄像头按钮。
- 中文离线语音兼容路径：具备 `getUserMedia`、AudioContext、WASM 且原生支持 `processLocally`（或没有原生 SpeechRecognition）时，使用 `src/utils/offlineSpeech.js` 的本机识别适配器。`public/voice/` 提供固定 `vosk-browser@0.0.8` 和约 32 MB 的中文模型；首次开启/准备时加载，模型在浏览器缓存，不新增 npm 依赖、API Key 或付费服务，不上传或记录音频/语音原文。模型、麦克风及静音收音链路准备后才进入 listening；首次启动最长 60 秒。处理最终指令，去除字间空格、标点并兼容繁体；只接受明确指令，否定句和未知词不触发操作。中文词表中的未知词为 `<UNK>`，不能改成不在词表的 `[unk]`，否则限制词汇可能把无关讲话强制识别成指令。关闭释放音轨、AudioContext、识别实例；准备中的取消不自动录音，权限请求未返回时等待旧请求并释放迟到音轨后才能重启。模型复用到卸载，再释放 Worker 和 WASM。缺少上述能力时保留原生语音回退；其语言包查询/安装、有限重试和不并发启动规则保持不变。下载/准备按钮不开启麦克风，失败可重新准备；摄像头按钮始终独立。
- DashboardModal 与 ECharts 仅在首次打开统计时动态加载；20 秒加载期限、失败重试及安全刷新入口保留。已失败的原生模块加载可能被浏览器缓存，刷新是最终恢复路径。可见且尺寸非零后才初始化，关闭/卸载 dispose；小屏标题在图表外，保留缩放与文字明细。
- MediaPipe 使用固定现有版本：pose `0.5.1675469404`、camera_utils `0.3.1675466862`、drawing_utils `0.3.1675466124`；`pose.js` 与 `locateFile` 必须来自同一 pose 版本。
- 历史仅在视图层排序/筛选：新记录按 `startedAt`，旧记录按可确认的时间戳 ID 保存日期；无日期记录留在全部结果。筛选变化清空选择，全选仅选可见结果，清空仍针对当前用户所有记录。统计有效占比按有效总秒数/实际总秒数计算，零实际时间显示「—」，不重算旧评分、不混合生成评分趋势。
- JSON 写入先在同目录以排他创建临时文件，写完 `fsync` 后 `rename` 替换；健康原文作为 `.bak`。读取损坏文件只回退有效备份，以 `X-Data-Recovery` 提示前端，不自动覆盖原文；后续写入前另存 `.corrupt-*` 原文。双损坏拒绝读写。姿态图片同步采用替换，配置写入失败尽力恢复旧图片。备份/临时/损坏副本不进入 Git；真实 JSON 与资源不删除。

## Misc

- All UI text and code comments are in Chinese — keep new strings and comments consistent with that style.
- `src/assets/base.css` + `main.css` are Vue scaffold leftovers, but **keep them**: `base.css`'s global `box-sizing: border-box` is a hidden layout dependency (e.g. full-width `.btn` with padding/border), and `main.js` imports `main.css`. App.vue's global styles deliberately override the scaffold's `body`/`#app` layout rules.
- The root repo tracks scaffold files that are already deleted on disk (`HelloWorld.vue`, `TheWelcome.vue`, `WelcomeItem.vue`, `icons/Icon*.vue`, `assets/logo.svg`, `config/poses.json`) — they show as deleted in `git status` and should be committed as deletions. `src/config/` and `src/components/icons/` are now empty directories.
- `~$README.docx` in the repo root is a Word temp/lock file (junk); don't treat it as project documentation.
- The root `CLAUDE.md`-adjacent docs: `README.docx` is the human-facing description; `Stretch_Github/README.md` is untouched Vue scaffold boilerplate.
