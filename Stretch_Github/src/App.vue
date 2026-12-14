<template>
  <div class="container-wrapper" :class="{ 'training-active': cameraRunning || isCameraLoading }">
    <div v-if="showLanding" class="landing" :class="{ 'landing-leaving': landingLeaving }">
      <VisionBoot :leaving="landingLeaving" @enter="beginLandingExit"/>
    </div>
    <DisclaimerModal v-model:show="showDisclaimer" @confirm="onDisclaimerConfirm"/>
    <IntroModal v-model:show="showIntro"/>
    <HistoryModal v-model:show="showHistory" :records="historyRecords" :loading="historyLoading" :error-message="historyError" :deleting="historyMutationLoading" :operation-error="historyMutationError" @retry="fetchHistory" @delete-one="deleteRecord" @delete-selected="deleteSelected" @delete-all="deleteAll" @view-report="viewReport"/>
    <component :is="dashboardComponent" v-if="dashboardComponent" v-model:show="showDashboard" :records="historyRecords" :loading="historyLoading" :error-message="historyError" @retry="fetchHistory"/>
    <ModalFrame v-else :show="showDashboard" title="训练统计" :width="920" @update:show="showDashboard = $event">
      <p v-if="dashboardLoading" class="dialog-lead" role="status">正在加载训练统计…</p>
      <div v-else-if="dashboardError" class="notice-box" role="alert">{{ dashboardError }}<button class="text-button" @click="loadDashboard">重试加载</button><button class="text-button" :disabled="sessionActive" @click="reloadApplication">重新加载页面</button><p v-if="sessionActive">请先结束本次训练，再重新加载页面。</p></div>
      <template #footer><button class="btn btn-secondary" @click="showDashboard = false">返回训练工作台</button></template>
    </ModalFrame>
    <ReportModal v-model:show="showReportModal" :report="currentReportData" :save-error="pendingRecord?.id === currentReportData?.id ? saveError : ''" :saving="savingRecord && pendingRecord?.id === currentReportData?.id" @retry-save="retrySave"/>
    <div :inert="showLanding || modalOpen" :aria-hidden="showLanding || modalOpen ? 'true' : undefined">
      <header class="topbar">
        <div class="brand"><span class="brand-mark"><AppIcon name="pose"/></span><strong>舒展<span>姿态训练工作台</span></strong></div>
        <nav class="top-nav" aria-label="主导航">
          <a class="nav-button current" href="#training" aria-current="page" aria-label="训练工作台"><AppIcon name="pose"/><span class="nav-label-full">训练工作台</span><span class="nav-label-short">工作台</span></a>
          <button class="nav-button" aria-label="训练记录" @click="showHistory = true"><AppIcon name="history"/><span class="nav-label-full">训练记录</span><span class="nav-label-short">记录</span></button>
          <button class="nav-button" aria-label="训练统计" @click="openDashboard"><AppIcon name="chart"/><span class="nav-label-full">训练统计</span><span class="nav-label-short">统计</span></button>
          <button class="nav-button" aria-label="使用说明" @click="showIntro = true"><AppIcon name="help"/><span class="nav-label-full">使用说明</span><span class="nav-label-short">说明</span></button>
        </nav>
      </header>
      <main id="training" class="workspace">
        <div class="workspace-title"><div><p class="eyebrow">每一次舒展，都有迹可循</p><h1>今天，从一个动作开始。</h1><p>按自己的节奏训练，让姿态与时间一起成为反馈。</p></div>
          <div class="workflow-line" aria-label="训练流程"><span class="active"><b>01</b>动作与模式</span><i></i><span :class="{ active: cameraRunning }"><b>02</b>开始训练</span><i></i><span><b>03</b>查看结果</span></div>
        </div>
        <div v-if="saveError || uiNotice" class="notification" role="status"><AppIcon name="alert"/><span>{{ saveError || uiNotice }}</span><button v-if="saveError && pendingRecord" class="text-button" @click="viewReport(pendingRecord)">查看报告</button><button v-if="saveError && pendingRecord" class="text-button" @click="retrySave">重新保存</button><button v-if="!saveError" class="text-button" @click="uiNotice = ''">知道了</button></div>
        <div class="app-wrapper">
          <Sidebar :is-test-mode="isTestMode" :session-active="sessionActive" :camera-running="cameraRunning" :is-camera-loading="isCameraLoading" :camera-needs-reload="cameraNeedsReload" :camera-error-message="cameraErrorMessage" :vision-status="visionStatus" :is-voice-control-enabled="isVoiceControlEnabled" :speech-state="speechState" :speech-message="speechMessage" :speech-local-state="speechLocalState" :pose-data="poseData" :active-pose-id="activePoseId" :current-image-path="currentImagePath" :show-poses="showPoses" :model-complexity="modelComplexity" :poses-offline="posesOffline"
            :speech-compatibility="speechCompatibility" :is-danmaku-enabled="isDanmakuEnabled" @update-danmaku="updateDanmakuEnabled" @reference-open-change="showReferenceModal = $event" @open-disclaimer="showDisclaimer = true" @toggle-mode="toggleMode" @start-camera="startCamera" @stop-camera="stopCamera" @toggle-mic="toggleMic" @install-local-speech="installLocalSpeech" @toggle-poses="showPoses = !showPoses" @select-pose="setStretchPose" @update-quality="updateModelComplexity"/>
          <div class="main-screen">
            <div class="stage-heading"><h2>{{ poseData[activePoseId]?.name || '正在加载动作' }}</h2><span class="mode-tag" :class="{ exam: isTestMode }"><AppIcon :name="isTestMode ? 'shield' : 'pose'"/>{{ isTestMode ? '考核模式 · 隐藏指导' : '训练模式 · 实时指导' }}</span><a class="mobile-settings" href="#training-settings">调整设置</a></div>
            <CameraStage ref="cameraStageRef" :running="cameraRunning" :loading="isCameraLoading" :vision-status="visionStatus" :box-aspect="cameraAspect" :danmaku="danmaku" :danmaku-enabled="isDanmakuEnabled" :hud="hud" :error-message="cameraErrorMessage"/>
            <div v-if="!(isTestMode && cameraRunning)" class="stage-bottom"><div><h3><AppIcon name="camera"/>让身体完整入镜</h3><p>保持空间明亮，调整设备位置，避免关节被衣物或家具遮挡。</p></div><div><h3><AppIcon name="clock"/>有效时间如何记录</h3><p>动作达标时累计有效时间。结束训练后，可查看本次评分与关节分析。</p></div></div>
          </div>
        </div>
        <footer class="workspace-foot"><span>视频仅在本地处理 · 训练结果保存至本地服务</span><span>个人技术演示，不提供医疗诊断。</span></footer>
      </main>
    </div>
  </div>
</template>
<script setup>
import { ref, shallowRef, computed, onMounted, onUnmounted, unref, watch, nextTick } from 'vue';
import { evaluatePoseQuality } from './utils/math.js';
import { formatTime } from './utils/time.js';
import { loadVisionResources, poseAssetUrl } from './utils/resources.js';
import { OfflineSpeechRecognition } from './utils/offlineSpeech.js';
import { wasStorageRecovered } from './api/request.js';
import { storeDraft, removeDraft, readDrafts } from './utils/drafts.js';
import { fetchPosesFromApi, DEFAULT_POSES } from './api/poses.js';
import {
  fetchHistoryRecords,
  createHistoryRecord,
  deleteHistoryRecord,
  batchDeleteHistoryRecords,
  clearHistoryByNickname
} from './api/history.js';
import DisclaimerModal from './components/modals/DisclaimerModal.vue';
import IntroModal from './components/modals/IntroModal.vue';
import HistoryModal from './components/modals/HistoryModal.vue';
import ModalFrame from './components/ui/ModalFrame.vue';
import ReportModal from './components/modals/ReportModal.vue';
import Sidebar from './components/sidebar/Sidebar.vue';
import CameraStage from './components/vision/CameraStage.vue';
import VisionBoot from './components/landing/VisionBoot.vue';
import AppIcon from './components/ui/AppIcon.vue';

// ================= 🎭 身份系统 (已暂时屏蔽) =================
const currentNickname = ref('默认测试用户');

let currentSession = {
  startTime: null,
  bestAngle: 0,
  sumAngle: 0,       // 累计角度总和（用来算平均值）
  validFrameCount: 0 // 达标的有效帧数（用来算平均值）
};

// ================= 体检报告弹窗状态 =================
const showReportModal = ref(false); // 控制报告弹窗显示/隐藏
const currentReportData = ref(null); // 存放当前点击的那条记录的数据

// 点击查看详情的函数
const viewReport = (record) => {
  currentReportData.value = record;
  showReportModal.value = true;
};

// ================= UI 状态与响应式数据 =================
const poseData = ref({}); // 动作库数据（后端优先，失败回退本地默认）

// 异步从后端加载动作库
const fetchPoses = async () => {
  try {
    const fetchedPoses = await fetchPosesFromApi();
    const hasValidPoses = fetchedPoses && typeof fetchedPoses === 'object' && Object.keys(fetchedPoses).length > 0;
    poseData.value = hasValidPoses ? fetchedPoses : DEFAULT_POSES;
    posesOffline.value = !hasValidPoses;
    if (wasStorageRecovered(fetchedPoses)) uiNotice.value = '动作库已从上一次有效备份读取。原文件已保留，请检查本地服务。';
  } catch (err) {
    console.error("未能加载到后端动作库：", err);
    poseData.value = DEFAULT_POSES;
    posesOffline.value = true;
  }

  // 无论后端还是兜底来源，都选中第一个有效动作（原 try/catch 两分支的重复逻辑合并到这里）
  const firstValidKey = Object.keys(poseData.value).find(key => poseData.value[key] && poseData.value[key].name);
  if (firstValidKey) {
    activePoseId.value = firstValidKey;
    currentImagePath.value = poseData.value[firstValidKey].image;
  }
};

const showLanding = ref(true);
const landingLeaving = ref(false);   // 落地页退出过渡进行中（骨架收缩淡出 → 主界面淡入）
const showDisclaimer = ref(false);
const showIntro = ref(false);
const showHistory = ref(false);
const showPoses = ref(false);
const showDashboard = ref(false);
const showReferenceModal = ref(false);
const dashboardComponent = shallowRef(null);
const dashboardLoading = ref(false);
const dashboardError = ref('');
let dashboardTask = null;
let dashboardLoadTimer = null;
let dashboardOpener = null;
const posesOffline = ref(false);
const historyLoading = ref(true);
const historyError = ref('');
const historyMutationLoading = ref(false);
const historyMutationError = ref('');
const uiNotice = ref('');
const saveError = ref('');
const pendingRecord = ref(null);
let draftStored = false;
const savedDraftIds = new Set();
const persistPendingRecord = () => {
  if (!pendingRecord.value) return true;
  try { storeDraft(pendingRecord.value); draftStored = true; return true; }
  catch {
    draftStored = false;
    saveError.value = '浏览器无法保留待保存报告。请保持页面打开并重新保存，刷新可能丢失报告。';
    return false;
  }
};
const restorePendingRecord = () => {
  if (pendingRecord.value) return;
  try {
    const record = readDrafts(currentNickname.value).find(item => !savedDraftIds.has(item.id));
    if (record) {
      pendingRecord.value = record;
      draftStored = true;
      saveError.value = '已恢复本机待保存报告，请重新保存。';
    }
  } catch { uiNotice.value = '浏览器暂时无法读取本机待保存报告，请检查存储权限。'; }
};
const modalOpen = computed(() => showDisclaimer.value || showIntro.value || showHistory.value || showDashboard.value || showReportModal.value || showReferenceModal.value);
const previousBodyOverflow = document.body.style.overflow;
watch(() => showLanding.value || modalOpen.value, locked => {
  document.body.style.overflow = locked ? 'hidden' : previousBodyOverflow;
}, { immediate: true });


const activePoseId = ref('pose1');
const currentImagePath = ref('images/pose1.jpg');

const cameraRunning = ref(false);         // 摄像头流是否运行中（启动成功后置 true）
const isCameraLoading = ref(false);       // 摄像头启动/重连中的加载状态
const cameraErrorMessage = ref('');       // 摄像头友好错误提示
const cameraNeedsReload = ref(false);    // 底层任务无法取消时，以页面刷新隔离旧实例
const visionPhase = ref('idle');        // 仅状态转移时更新，不保存逐帧数据

const isVoiceControlEnabled = ref(false);
const speechState = ref('off');
const speechMessage = ref('语音控制未开启。');
const speechLocalState = ref('unavailable');
const speechCompatibility = ref(false);
const isTestMode = ref(false);
const DANMAKU_SETTING_KEY = 'stretch:danmaku-enabled:v1';
// 默认保留原有播报；本机存储不可用时，仍可在本页自由开关。
const isDanmakuEnabled = ref((() => {
  try { return localStorage.getItem(DANMAKU_SETTING_KEY) !== 'false'; }
  catch { return true; }
})());

// O5 摄像头画面宽高比（随实际视频自适应，默认 4:3）
const cameraAspect = ref('1.3333');

// O6 识别精度（modelComplexity）：0=流畅 1=均衡(默认) 2=精准；可运行中切换
const modelComplexity = ref(1);

const toggleMode = () => {
  if (sessionActive.value || cameraRunning.value || isCameraLoading.value) {
    uiNotice.value = '结束本次训练后可切换模式。';
    return;
  }
  isTestMode.value = !isTestMode.value;
};

// ================= 历史记录系统 (连通云端版) =================
const historyRecords = ref([]); // 初始为空，由服务器下发
let currentSessionStartTime = "";
const sessionActive = ref(false); // 会话状态低频更新；断流重连期间仍锁定设置并保留结束入口

// 生成「8月11日 15:02」格式的会话开始时间文本；结算兜底时会即时生成，确保 startTime 绝不为空
const setSessionStartTimeText = (date = new Date()) => {
  currentSessionStartTime = `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  return currentSessionStartTime;
};

// 🌟 从后端拉取数据的专属函数 (前端过滤版)
let historyRequest = 0;
const fetchHistory = async () => {
  if (!currentNickname.value) return;
  const request = ++historyRequest;
  historyLoading.value = true;
  historyError.value = '';
  try {
    const allData = await fetchHistoryRecords();
    if (request !== historyRequest) return;
    historyRecords.value = allData.filter(record => record.nickname === currentNickname.value);
    if (wasStorageRecovered(allData)) uiNotice.value = '训练记录已从上一次有效备份读取。原文件已保留，请检查本地服务。';
  } catch (error) {
    if (request !== historyRequest) return;
    console.error("连接服务器失败！", error);
    historyError.value = '训练记录暂时无法加载，请检查本地服务后重试。';
  } finally {
    if (request === historyRequest) historyLoading.value = false;
  }
};

const runDelete = async (request, remaining) => {
  if (historyMutationLoading.value) return;
  historyMutationLoading.value = true;
  historyMutationError.value = '';
  const expected = remaining();
  const deletedIds = historyRecords.value.filter(record => !expected.some(item => item.id === record.id)).map(record => record.id);
  ++historyRequest;
  historyLoading.value = false;
  let completed = false;
  try {
    await request();
    completed = true;
    const fetched = await fetchHistoryRecords();
    if (wasStorageRecovered(fetched)) throw new Error('正在读取备份，删除结果需要重新确认');
    const records = fetched.filter(record => record.nickname === currentNickname.value);
    if (records.some(record => deletedIds.includes(record.id))) throw new Error('记录尚未删除');
    ++historyRequest;
    historyLoading.value = false;
    historyError.value = '';
    historyRecords.value = records;
  }
  catch (error) {
    historyMutationError.value = completed ? '删除结果暂时无法确认，请重新加载训练记录。' : '删除失败，记录仍保留。请检查本地服务后重试。';
    if (completed) historyError.value = historyMutationError.value;
    uiNotice.value = historyMutationError.value;
  } finally { historyMutationLoading.value = false; }
};
const deleteRecord = id => {
  if (window.confirm('确定删除这条训练记录？删除后无法恢复。')) runDelete(() => deleteHistoryRecord(id), () => historyRecords.value.filter(record => record.id !== id));
};
const deleteSelected = ids => {
  if (ids.length && window.confirm('确定删除选中的 ' + ids.length + ' 条记录？删除后无法恢复。')) runDelete(() => batchDeleteHistoryRecords(ids), () => historyRecords.value.filter(record => !ids.includes(record.id)));
};
const deleteAll = () => {
  if (window.confirm('确定清空当前用户的全部记录？删除后无法恢复。')) runDelete(() => clearHistoryByNickname(currentNickname.value), () => []);
};

// ================= 数据看板 (ECharts) 逻辑 =================
// 图表初始化/销毁已下沉到 DashboardModal 内部，这里只负责开弹窗
const loadDashboard = () => {
  if (dashboardTask || dashboardComponent.value) return dashboardTask;
  dashboardLoading.value = true;
  dashboardError.value = '';
  const deadline = new Promise((_, reject) => { dashboardLoadTimer = setTimeout(() => reject(new Error('统计加载超时')), 20000); });
  dashboardTask = Promise.race([import('./components/modals/DashboardModal.vue'), deadline]).then(module => {
    if (!disposed) dashboardComponent.value = module.default;
  }).catch(() => {
    if (!disposed) dashboardError.value = '训练统计暂时无法加载，请检查网络后重试。若仍失败，可重新加载页面；待保存报告会保留在本机。';
  }).finally(() => { clearTimeout(dashboardLoadTimer); dashboardLoadTimer = null; dashboardLoading.value = false; dashboardTask = null; });
  return dashboardTask;
};
const openDashboard = () => {
  dashboardOpener = document.activeElement;
  showDashboard.value = true;
  loadDashboard();
};
watch(showDashboard, async show => { if (!show) { await nextTick(); if (dashboardOpener?.isConnected) dashboardOpener.focus(); } });
const reloadApplication = () => {
  if (sessionActive.value || (pendingRecord.value && !persistPendingRecord())) return;
  window.location.reload();
};

// ================= 落地页退出过渡 =================
// 幂等（防连点）；动画不触碰 / 不阻塞 WebGL 与 MediaPipe 初始化。
let landingExitTimer = null;
const beginLandingExit = () => {
  if (landingLeaving.value) return;
  landingLeaving.value = true;
  clearTimeout(landingExitTimer);
  landingExitTimer = setTimeout(() => {
    landingLeaving.value = false;
    showLanding.value = false;
    showDisclaimer.value = true;
  }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250);
};

// ================= 业务与 AI 状态变量 =================
const cameraStageRef = ref(null);
// 视觉画面 DOM 由 CameraStage 承载并暴露，这里通过 computed 提供给引擎使用
const videoRef = computed(() => unref(cameraStageRef.value?.videoEl) || null);
const canvasRef = computed(() => unref(cameraStageRef.value?.canvasEl) || null);

let canvasCtx = null;
let poseEngine = null;
let cameraEngine = null;

let isCameraStarting = false;     // 启动/重连过程中的互斥锁，防止重复点击
let stopRequested = false;        // 启动未完成时收到停止请求的标记
let pausedOnHidden = false;       // 是否因页面隐藏而暂停（开盖后自动重连）
let pageHidden = false;           // pagehide 可能先于 visibilitychange，等 pageshow 后才恢复
const isPageHidden = () => document.hidden || pageHidden;
let reconnectTimer = null;        // 自动重连的延迟定时器
let reconnectAttempts = 0;        // 自动重连尝试次数（超限后提示手动重开）
let firstFrameTimer = null;       // 首帧超时保护：防止加载态卡死导致按钮全被禁用
let frameBusy = false;            // 帧处理互斥锁：上一帧 send 未返回时跳过本帧，防止积压互相干扰
let frameBusyWatchdog = null;     // 帧处理看门狗：推理超时后暂停累计，等待迟到帧恢复
let cameraGeneration = 0;         // 每次启动/释放递增，隔离上一轮摄像头的迟到结果
let pendingCameraFrame = null;    // 未完成的推理保留所属轮次，避免停止重开后串帧
let poseWarmupTask = null;        // 预热与实时送帧串行，预热结果不能启动会话
let cameraFrameReady = false;     // 当前轮次是否已成功渲染真实视频帧
let lastRenderedAt = 0;           // 普通变量：不把逐帧时间戳放入响应式状态
const FRAME_TIMEOUT_MS = 5000;
const RECOVERY_TIMEOUT_MS = 60000;
let firstFrameRecoveryTimer = null;
let inferenceRecoveryTimer = null;
let warmupRecoveryTimer = null;
let cameraStartTask = null;
let cancelCameraStart = null;
let visionInitTask = null;
let disposed = false;
const resourceController = new AbortController();

// 顶部 HUD 展示状态（已迁移到 DOM 合成层，需响应式驱动）。Vue ref 在值未变化时
// 不触发重渲染，因此 onResults 中逐帧写入相同值不会产生额外开销。
const lastStretchState = ref("等待检测...");
const lastStretchColor = ref("#888");
const actualSeconds = ref(0);
const effectiveSeconds = ref(0);
const isPoseStandard = ref(false);
const isUserInFrame = ref(false);
let timerInterval = null;

// O2 逐帧评分平滑（EMA）与达标迟滞：分数做指数移动平均抑制单帧抖动；
// 进入「达标」需平滑分 ≥ HIGH，离开需 < LOW，避免临界分数来回横跳导致有效时长闪变。
const SCORE_SMOOTH_ALPHA = 0.6;
const SCORE_HYSTERESIS_HIGH = 55;
const SCORE_HYSTERESIS_LOW = 45;
const displayScoreValue = ref(null);
let hasScorablePose = false;
let smoothedScore = null; // 当前会话平滑分（首帧直接取原始分）

// 弹幕触发状态：{ fire, text } —— 每满 30 秒递增 fire 触发一次 CameraStage 的 DOM 弹幕动画。
// 弹幕已从 onResults 画布绘制迁移到 DOM 合成层（transform + opacity），
// 不再在 MediaPipe 主循环里做 canvas 阴影等昂贵绘制。
const danmaku = ref({ fire: 0, text: '' });

// 顶部 HUD（DOM 合成层）展示数据。
const hud = computed(() => ({
  status: lastStretchState.value,
  statusColor: lastStretchColor.value,
  actualTime: formatTime(actualSeconds.value),
  effectiveTime: formatTime(effectiveSeconds.value),
  isPoseStandard: isPoseStandard.value,
  isTestMode: isTestMode.value,
  show: isUserInFrame.value,
  score: displayScoreValue.value
}));
// 展示状态由真实画面、会话及错误共同决定；考核只隐藏动作反馈。
const visionStatus = computed(() => {
  const phase = cameraNeedsReload.value ? 'reload' : cameraErrorMessage.value && !sessionActive.value ? 'failed' : visionPhase.value;
  const definitions = {
    idle: ['摄像头未开启', '选择动作和模式，然后开始训练。'],
    connecting: ['设备连接中', '正在连接摄像头，请留意浏览器的权限提示。'],
    preparing: ['等待识别画面', '摄像头已连接，正在准备画面；首次使用可能需要下载模型。'],
    running: [isTestMode.value ? '考核记录中' : '识别运行中', '摄像头已连接，本次训练正在进行。'],
    paused: ['识别已暂停', '正在等待连接或画面恢复，也可以结束本次训练查看报告。'],
    failed: ['连接暂不可用', '请查看错误说明后重新连接摄像头。'],
    reload: ['需要恢复识别', '请点击“刷新识别资源”后重试。']
  };
  const [label, description] = definitions[phase];
  const timeNote = phase === 'running' ? '计时进行中' : sessionActive.value ? (actualSeconds.value ? '计时已暂停' : '计时尚未开始') : ['failed', 'reload'].includes(phase) ? '计时已停止' : '计时未开始';
  return { phase, label, description, timeNote };
});
let cheerAudio = null;
const updateDanmakuEnabled = enabled => {
  isDanmakuEnabled.value = enabled;
  try { localStorage.setItem(DANMAKU_SETTING_KEY, String(enabled)); } catch { /* 设置仍在本页生效。 */ }
  if (!enabled && cheerAudio) { cheerAudio.pause(); cheerAudio.currentTime = 0; }
};

let speechRecognition = null;

// ================= 逻辑函数 =================
const onDisclaimerConfirm = () => {
  showDisclaimer.value = false;
  if (pendingRecord.value) { viewReport(pendingRecord.value); return; }
  if (showIntro.value === false && actualSeconds.value === 0 && !historyRecords.value.length) {
    showIntro.value = true;
  }
};

const setStretchPose = (poseId, imagePath) => {
  if (sessionActive.value || cameraRunning.value || isCameraLoading.value) return;
  activePoseId.value = poseId;
  currentImagePath.value = imagePath;

  lastStretchState.value = "等待检测...";
  lastStretchColor.value = "#888";
  actualSeconds.value = 0;
  effectiveSeconds.value = 0;
  smoothedScore = null; // O2 切换动作后重新开始平滑
};

// ================= AI 视觉处理核心 =================
const onResults = (results) => {
  // 仅处理当前会话送出的摄像头帧；预热、已停止和旧轮次的结果全部忽略。
  if (disposed || cameraNeedsReload.value || !sessionActive.value || !cameraRunning.value || stopRequested || isPageHidden()) return;
  if (!pendingCameraFrame || pendingCameraFrame.generation !== cameraGeneration) return;
  // 🛡️ 空值绝对防护（第一层）：渲染依赖或结果对象缺失时直接跳过本帧
  if (!canvasCtx || !canvasRef.value) return;
  if (!results || typeof results !== 'object') return;

  // 🛡️ 帧循环防爆（兜底）：onResults 是 MediaPipe send() 的同步回调，任何未捕获
  // 异常都可能沿调用链破坏底层 rAF 帧循环（表现为遮挡后画面永久卡死）。这里用
  // try/catch 兜住整个处理体，保证单帧异常绝不出界，只会跳过本帧、后续帧照常。
  try {
    // O5 画布随实际视频尺寸自适应：摄像头可能返回 16:9 而非 4:3，固定 1280×960
    // 会把画面纵向拉伸失真；这里把画布内部尺寸与容器宽高比对齐到真实帧。
    const o5Video = videoRef.value;
    if (o5Video && o5Video.videoWidth > 0 && o5Video.videoHeight > 0) {
      if (canvasRef.value.width !== o5Video.videoWidth || canvasRef.value.height !== o5Video.videoHeight) {
        canvasRef.value.width = o5Video.videoWidth;
        canvasRef.value.height = o5Video.videoHeight;
      }
      const ar = (o5Video.videoWidth / o5Video.videoHeight).toFixed(4);
      if (cameraAspect.value !== ar) cameraAspect.value = ar;
    }

    // 🎞️ 视频帧预检：有效图像才进入渲染和计时，异常结果不阻断后续帧。
    if (!results.image) return;
    try {
      canvasCtx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height);
      canvasCtx.drawImage(results.image, 0, 0, canvasRef.value.width, canvasRef.value.height);
    } catch (e) {
      // 图像无法渲染时不激活计时，下一帧仍可自动恢复。
      if (cameraFrameReady) {
        suspendSessionClock();
        cameraErrorMessage.value = '识别画面暂时中断，请稍候或结束后重试。';
      }
      return;
    }

    // 超时会提前结束加载态，因此恢复不能依赖 isCameraLoading 仍为 true。
    lastRenderedAt = performance.now();
    cameraFrameReady = true;
    visionPhase.value = 'running';
    isCameraLoading.value = false;
    cameraErrorMessage.value = '';
    clearFirstFrameTimers();
    startSessionClock();

    // 静默/考核模式：隐藏全部实时辅助信息（骨架线/提示语/弹幕），但姿态识别、达标判断
    // 与有效时长统计必须照常执行。考核模式与常规模式的唯一区别是「是否显示实时反馈」，
    // 绝不能因隐藏提示而提前 return 跳过评估（否则 isPoseStandard 恒为 false，effectiveTime 恒为 0）。
    const isSilentMode = isTestMode.value;

    // 🛡️ 空值绝对防护（第二层）：近距离遮挡/盖住摄像头时 poseLandmarks 可能为空或
    // undefined，直接跳过本帧（画布已保留视频帧），避免 p[0] / drawConnectors 抛异常。
    const landmarks = results.poseLandmarks;
    if (!Array.isArray(landmarks) || landmarks.length === 0) {
      isPoseStandard.value = false;
      isUserInFrame.value = false;
      hasScorablePose = false;
      lastStretchState.value = '尚未识别到姿态，请保持身体入镜。';
      return;
    }

    // 骨架连线/关键点：仅常规训练模式绘制辅助线（考核模式隐藏），
    // 对异常数据抛错时跳过绘制，不中断后续帧
    if (!isSilentMode) {
      try {
        window.drawConnectors(canvasCtx, landmarks, window.POSE_CONNECTIONS, {color: '#81c9b5', lineWidth: 3});
        window.drawLandmarks(canvasCtx, landmarks, {color: '#e9f7f0', lineWidth: 1, radius: 3});
      } catch (e) {
        // 忽略：跳过本次骨架绘制
      }
    }

    let nose = landmarks[0];         // 抓取鼻子
    let lShoulder = landmarks[11];   // 抓取左肩
    let rShoulder = landmarks[12];   // 抓取右肩

    // 🛡️ 帧循环防爆：save/restore 用 try/finally 保证成对出现，
    // 任何意外异常都不会导致 canvas 状态栈无限增长而卡死。
    try {
      canvasCtx.save();
      canvasCtx.scale(-1, 1);
      canvasCtx.translate(-canvasRef.value.width, 0);

      // E8 入框门控：除鼻子外，双肩也须有足够可见度（与 O4 盲区阈值 0.2 一致），
      // 避免人只露半身/侧身时仍强行评分
      isUserInFrame.value = Boolean(nose && lShoulder && rShoulder
          && (nose.visibility ?? 0) > 0.4
          && (lShoulder.visibility ?? 0) > 0.2
          && (rShoulder.visibility ?? 0) > 0.2);

      if (!isUserInFrame.value) {
          isPoseStandard.value = false;
          // 引导在画面外展示，避免遮挡身体；考核仅隐藏展示，继续评分。
          hasScorablePose = false;
          lastStretchState.value = '请让面部与双肩完整入镜。';
      } else {
          // O1：优先用 3D world 坐标算角度（视角不变，消除 2D 投影的深度歧义/距离/侧身误差）。
          // 可见度/存在度仍取 2D landmarks（更可靠），供 O4 置信度连续加权使用。
          const world3d = results.poseWorldLandmarks;
          const use3d = Array.isArray(world3d) && world3d.length > 0 && Array.isArray(landmarks) && landmarks.length > 0;
          const evalLandmarks = use3d
            ? landmarks.map((lm, i) => {
                const w = world3d[i];
                return (w && lm) ? { x: w.x, y: w.y, z: w.z, visibility: lm.visibility, presence: lm.presence } : lm;
              })
            : landmarks;
          const evaluation = evaluatePoseQuality(evalLandmarks, poseData.value[activePoseId.value], use3d);

          hasScorablePose = Boolean(evaluation);
          if (evaluation) {
              // O2 分数 EMA 平滑：抑制单帧评分抖动，反馈与累计都基于平滑分
              smoothedScore = smoothedScore === null
                  ? evaluation.score
                  : smoothedScore * SCORE_SMOOTH_ALPHA + evaluation.score * (1 - SCORE_SMOOTH_ALPHA);
              const displayScore = Math.round(smoothedScore);

              // O2 达标迟滞：进入需 ≥ HIGH，离开需 < LOW，避免临界分数来回横跳
              if (isPoseStandard.value) {
                  if (smoothedScore < SCORE_HYSTERESIS_LOW) isPoseStandard.value = false;
              } else if (smoothedScore >= SCORE_HYSTERESIS_HIGH) {
                  isPoseStandard.value = true;
              }

              // 🎯 精准反馈渲染逻辑（基于平滑分，避免文字频繁跳变）
              if (isPoseStandard.value) {
                  if (displayScore >= 85) {
                      lastStretchState.value = `动作匹配良好 (得分:${displayScore})`;
                  } else {
                      // 如果虽然及格了，但还有小瑕疵，依然温和地提醒他
                      lastStretchState.value = evaluation.advice ? `✅ 动作达标 (${evaluation.advice})` : `✅ 动作达标 (得分:${displayScore})`;
                  }
                  lastStretchColor.value = "#81c9b5";
              } else {
                  // 如果不及格，直接甩出最致命的那个动作纠正建议
                  lastStretchState.value = evaluation.advice ? evaluation.advice : `❌ 动作未达标 (得分:${displayScore})`;
                  lastStretchColor.value = "#e1ba86";
              }

              // 会话累计使用平滑分，统计更稳定
              if (smoothedScore > currentSession.bestAngle) {
                  currentSession.bestAngle = smoothedScore;
                  currentSession.bestDetails = evaluation.details;
              }

              currentSession.sumAngle += smoothedScore;
              currentSession.validFrameCount += 1;
          } else {
              // E3 盲区/无法评分帧（evaluation 为 null，如所有关节进入盲区或有效权重不足）：
              // 本帧视为未达标，避免 effectiveSeconds 在无法评估期间继续累计
              isPoseStandard.value = false;
              lastStretchState.value = '识别盲区：可见关节不足，暂不评分。';
          }

      }
    } finally {
      try { canvasCtx.restore(); } catch (e) { /* 忽略：状态栈异常时避免二次抛错 */ }
    }
  } catch (e) {
    // 兜底：任何未预料的异常都只记日志，绝不抛给 send() 破坏帧循环
    console.warn("onResults 单帧处理异常（已隔离，不影响帧循环）：", e);
  }
};

// ================= 摄像头流管理与自愈机制 =================

// 释放摄像头流：显式调用 cameraEngine.stop()（停止轨道并清空其内部引用），
// 再兜底停止 video.srcObject 上的所有轨道并置空，最后置 cameraRunning = false。
// 注意：必须先把 cameraRunning 置 false，避免轨道 stop 触发的 onended 回调误触发重连。
const clearFirstFrameTimers = () => {
  clearTimeout(firstFrameTimer); firstFrameTimer = null;
  clearTimeout(firstFrameRecoveryTimer); firstFrameRecoveryTimer = null;
};
const clearFrameWatchdog = () => { clearTimeout(frameBusyWatchdog); frameBusyWatchdog = null; };
const clearVisionRecoveryTimers = () => {
  clearTimeout(warmupRecoveryTimer); warmupRecoveryTimer = null;
  clearTimeout(inferenceRecoveryTimer); inferenceRecoveryTimer = null;
};
const cancelReconnect = () => { clearTimeout(reconnectTimer); reconnectTimer = null; };
const scheduleReconnect = delay => {
  cancelReconnect();
  reconnectTimer = setTimeout(() => { reconnectTimer = null; reconnectCamera(); }, delay);
};
const releaseCameraStream = () => {
  cameraGeneration++;
  cameraRunning.value = false;
  suspendSessionClock();
  // O5 停止后恢复默认 4:3 盒子（空状态占位观感）
  cameraAspect.value = '1.3333';
  // 释放时一并取消首帧超时，避免残留定时器在停止后误弹提示
  clearFirstFrameTimers();
  // 取消本轮看门狗；未返回的推理仍保留所属轮次，直到 send 完成后丢弃。
  clearFrameWatchdog();
  frameBusy = false;
  try {
    if (cameraEngine && typeof cameraEngine.stop === 'function') {
      cameraEngine.stop();
    }
  } catch (e) {
    console.warn("cameraEngine.stop 异常：", e);
  }
  if (videoRef.value && videoRef.value.srcObject) {
    videoRef.value.srcObject.getTracks().forEach(track => track.stop());
    videoRef.value.srcObject = null;
  }
};

const clearTimer = () => {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
};

// 底层 Promise 无法强制取消；不复用已挂起实例，通过刷新隔离旧任务。
const requireVisionReload = message => {
  if (disposed || cameraNeedsReload.value) return;
  cameraNeedsReload.value = true;
  if (sessionActive.value) stopCamera(); else releaseCameraStream();
  cancelCameraStart?.();
  isCameraStarting = false;
  isCameraLoading.value = false;
  clearVisionRecoveryTimers();
  cameraErrorMessage.value = `${message}摄像头和计时已停止，请点击「刷新识别资源」后重试。`;
};

const awaitCameraStart = async generation => {
  const engine = cameraEngine;
  let timer, cancel;
  const task = Promise.resolve().then(() => engine.start()).then(() => {
    // 取消或卸载后的迟到授权必须释放，不能偷偷打开摄像头。
    if (disposed || isPageHidden() || stopRequested || !sessionActive.value || generation !== cameraGeneration) releaseCameraStream();
  }).finally(() => { if (cameraStartTask === task) cameraStartTask = null; });
  cameraStartTask = task;
  try {
    await Promise.race([task, new Promise((_, reject) => {
      cancel = () => reject(new DOMException('设备连接已取消', 'AbortError'));
      cancelCameraStart = cancel;
      timer = setTimeout(() => {
        const error = new Error('设备连接超时'); error.name = 'TimeoutError'; reject(error);
      }, RECOVERY_TIMEOUT_MS);
    })]);
  } finally {
    clearTimeout(timer);
    if (cancelCameraStart === cancel) cancelCameraStart = null;
  }
};

// 等待、断流与页面隐藏期间暂停累计，恢复时不能沿用中断前的达标状态。
const suspendSessionClock = () => {
  clearTimer();
  visionPhase.value = sessionActive.value ? 'paused' : 'idle';
  cameraFrameReady = false;
  lastRenderedAt = 0;
  isPoseStandard.value = false;
  isUserInFrame.value = false;
  hasScorablePose = false;
  displayScoreValue.value = null;
  cheerAudio?.pause();
};

const startSessionClock = () => {
  if (timerInterval || !cameraFrameReady || !sessionActive.value || !cameraRunning.value) return;
  timerInterval = setInterval(() => {
    if (!sessionActive.value || !cameraRunning.value || !cameraFrameReady || stopRequested || isPageHidden()) return;
    if (performance.now() - lastRenderedAt >= FRAME_TIMEOUT_MS) {
      suspendSessionClock();
      cameraErrorMessage.value = '识别画面暂时中断，请稍候或结束后重试。';
      return;
    }
    actualSeconds.value++;
    displayScoreValue.value = hasScorablePose && smoothedScore !== null ? Math.round(smoothedScore) : null;
    if (isPoseStandard.value) effectiveSeconds.value++;
    if (isDanmakuEnabled.value && actualSeconds.value % 30 === 0) {
      const msg = `🎉 太棒了！你已经坚持了 ${actualSeconds.value} 秒！继续保持！`;
      if (cheerAudio) { cheerAudio.currentTime = 0; cheerAudio.play().catch(() => {}); }
      if (!isTestMode.value) danmaku.value = { fire: danmaku.value.fire + 1, text: msg };
    }
  }, 1000);
};

const armFirstFrameTimeout = (generation, message) => {
  if (firstFrameTimer) clearTimeout(firstFrameTimer);
  firstFrameTimer = setTimeout(() => {
    firstFrameTimer = null;
    if (generation !== cameraGeneration || !sessionActive.value || cameraFrameReady) return;
    suspendSessionClock();
    visionPhase.value = 'preparing';
    isCameraLoading.value = false;
    cameraErrorMessage.value = message;
  }, 10000);
  if (firstFrameRecoveryTimer) clearTimeout(firstFrameRecoveryTimer);
  firstFrameRecoveryTimer = setTimeout(() => {
    firstFrameRecoveryTimer = null;
    if (generation === cameraGeneration && sessionActive.value && !cameraFrameReady) requireVisionReload('识别画面长时间未就绪。');
  }, RECOVERY_TIMEOUT_MS);
};

// 给当前流的所有轨道挂上 onended 监听，用于合盖/系统断电时自动恢复
const attachTrackEndedListener = () => {
  if (videoRef.value && videoRef.value.srcObject) {
    videoRef.value.srcObject.getTracks().forEach(track => { track.onended = handleTrackEnded; });
  }
};

// 摄像头流被系统/OS 终止（如合盖断电）：页面可见则自动重连，隐藏则等开盖再重连
const handleTrackEnded = () => {
  if (!cameraRunning.value) return;
  releaseCameraStream();
  cancelReconnect();
  if (isPageHidden()) {
    pausedOnHidden = true;
  } else {
    cameraErrorMessage.value = "摄像头连接中断，正在自动重连…";
    scheduleReconnect(500);
  }
};

// 合盖/切走时释放摄像头；开盖/切回时自动重连（保留当前训练会话不中断）
const pauseCameraOnHidden = () => {
  if (cameraRunning.value || isCameraStarting || (sessionActive.value && reconnectTimer)) {
    pausedOnHidden = sessionActive.value;
    releaseCameraStream();
    cancelReconnect();
  }
};
const handleVisibilityChange = () => {
  if (isPageHidden()) pauseCameraOnHidden();
  else if (pausedOnHidden && !isCameraStarting && !cameraStartTask) {
    pausedOnHidden = false;
    cameraErrorMessage.value = '';
    reconnectCamera();
  }
};

// 页面卸载/切走时主动释放摄像头（避免摄像头指示灯常亮）
const handlePageHide = () => { pageHidden = true; pauseCameraOnHidden(); };
const handlePageShow = () => { pageHidden = false; handleVisibilityChange(); };

// WebGL 上下文丢失兜底：MediaPipe 的 WebGL 上下文在库内部，无法直接监听，
// 挂在输出画布上作尽力而为的恢复（主恢复路径是 track.onended / visibilitychange）。
const handleWebGLContextLost = (e) => {
  e.preventDefault(); // 允许浏览器尝试恢复上下文
  console.warn("检测到 WebGL 上下文丢失，尝试自动恢复…");
  if (cameraRunning.value) {
    releaseCameraStream();
    cameraErrorMessage.value = "检测到渲染引擎异常，正在自动恢复…";
    scheduleReconnect(500);
  }
};

// 重连摄像头流：不清空当前会话、不重置计时，仅重新获取摄像头并恢复画面管线。
// 连续失败超过 reconnectAttempts 上限后给出友好提示，交由用户手动重开。
const reconnectCamera = async () => {
  if (disposed || isPageHidden() || cameraNeedsReload.value || !sessionActive.value || stopRequested || cameraRunning.value || isCameraStarting) return;
  if (reconnectAttempts >= 3) {
    cameraErrorMessage.value = '摄像头自动恢复失败，请结束本次训练后重新连接。';
    isCameraLoading.value = false;
    reconnectAttempts = 0;
    return;
  }
  isCameraStarting = true;
  const generation = ++cameraGeneration;
  suspendSessionClock();
  visionPhase.value = 'connecting';
  isCameraLoading.value = true;
  try {
    if (!cameraEngine) return;
    await awaitCameraStart(generation);
    if (stopRequested || !sessionActive.value || generation !== cameraGeneration) {
      releaseCameraStream();
      isCameraLoading.value = false;
      return;
    }
    cameraRunning.value = true;
    visionPhase.value = 'preparing';
    reconnectAttempts = 0;
    cameraErrorMessage.value = '';
    attachTrackEndedListener();
    console.log("摄像头已自动重连");

    armFirstFrameTimeout(generation, '摄像头已重连，但画面尚未渲染（模型可能仍在下载）。计时已暂停，请稍候或结束本次训练。');
  } catch (err) {
    // 后台暂停会改变轮次，但不能因此吞掉仍挂起的原生连接期限。
    if (err.name === 'TimeoutError' && cameraStartTask) { requireVisionReload('设备重连长时间未完成。'); return; }
    if (stopRequested || !sessionActive.value || generation !== cameraGeneration) return;
    if (err.name === 'TimeoutError') { requireVisionReload('设备重连长时间未完成。'); return; }
    reconnectAttempts++;
    console.error("摄像头自动重连失败：", err);
    cameraErrorMessage.value = "摄像头连接中断，正在重连…";
    visionPhase.value = 'paused';
    scheduleReconnect(1500);
  } finally {
    isCameraStarting = false;
    // 成功时加载态由首帧 onResults 清除；失败/放弃时立即清除
    if (cameraErrorMessage.value) isCameraLoading.value = false;
    if (pausedOnHidden && !isPageHidden() && sessionActive.value && !stopRequested) handleVisibilityChange();
  }
};

// ================= 模型预热（加速启动，尽力而为） =================
// 把 WASM / TFLite 模型的下载从「点击启动时」提前到「页面打开时」。
// 预热必须绝对安全：任何异常都只是记日志，绝不能影响摄像头启动与识别主流程。
const warmUpPoseEngine = async () => {
  // 摄像头已运行时不再预热，避免与实时识别管线抢资源
  if (!poseEngine || cameraRunning.value) return;
  try {
    // 1. 初始化引擎：提前下载并编译 WASM 与图配置
    if (typeof poseEngine.initialize === 'function') {
      await poseEngine.initialize();
    }

    // 2. 用正常尺寸的空白画布预先跑一次 send，把 TFLite 模型提前拉取到位。
    //    不用 1x1：个别版本对极小输入会报错并破坏引擎；640x480 等价于
    //    「无人入框」的普通摄像头帧，图完全可以处理。
    //    预热没有 pendingCameraFrame，统一回调会自动忽略，避免抢占实时回调。
    if (disposed || cameraNeedsReload.value || !poseEngine || cameraRunning.value || isCameraStarting) return;

    const warmupCanvas = document.createElement('canvas');
    warmupCanvas.width = 640;
    warmupCanvas.height = 480;

    await poseEngine.send({ image: warmupCanvas });

    console.log("✅ 姿态模型预热完成，启动可秒开");
  } catch (err) {
    // 预热失败不阻塞页面：模型会退化为点击启动时再懒加载
    console.warn("姿态模型预热失败（不影响摄像头启动）：", err);
  }
};

// ================= 摄像头与记录结算控制 =================
const startCamera = async () => {
  if (disposed || isPageHidden()) return;
  if (cameraNeedsReload.value) {
    reloadApplication();
    return;
  }
  // 幂等：已在运行或正在启动/重连中则忽略本次点击
  if (cameraRunning.value || isCameraStarting) return;
  if (pendingRecord.value) {
    uiNotice.value = '请先保存上一份训练报告，再开始新训练。';
    return;
  }
  if (cameraStartTask) { requireVisionReload('上一次设备连接尚未结束。'); return; }
  // 尚未结算的断流会话只能恢复，不能被新启动重置或覆盖。
  if (sessionActive.value) {
    cancelReconnect();
    reconnectCamera();
    return;
  }

  isCameraStarting = true;
  stopRequested = false; // 重置本轮的停止请求标记，避免上一次失败的残留误伤本次启动
  const generation = ++cameraGeneration;
  suspendSessionClock();
  visionPhase.value = 'connecting';
  isCameraLoading.value = true;
  cameraErrorMessage.value = '';

  // 🕐 前置时间初始化：第一时间锁定会话开始时间，确保结算时 startTime 绝不为空
  setSessionStartTimeText();

  // 1. 数据重置，记录开始时间
  currentSession = {
    startTime: new Date().toISOString(), // 记录标准格式的时间戳
    bestAngle: 0,
    sumAngle: 0,
    validFrameCount: 0,
    bestDetails: null
  };

  if (!cameraEngine) {
    await initializeVision();
    if (disposed || stopRequested || generation !== cameraGeneration || !cameraEngine || cameraNeedsReload.value) {
      isCameraStarting = false;
      isCameraLoading.value = false;
      return;
    }
  }

  // ✅ 会话开启标记 + 计时归零（前置）：只要点过启动，即使时长极短、
  // 或在加载/重连中被关闭，stopCamera 也会结算保存，防止训练记录丢失。
  sessionActive.value = true;
  actualSeconds.value = 0;
  effectiveSeconds.value = 0;
  isPoseStandard.value = false;
  smoothedScore = null;
  displayScoreValue.value = null;
  hasScorablePose = false; // O2 新会话重新开始平滑

  try {
    await awaitCameraStart(generation);

    // 启动期间用户请求了停止：立即释放，避免摄像头被打开后又偷偷亮着
    if (stopRequested || !sessionActive.value || generation !== cameraGeneration) {
      releaseCameraStream();
      isCameraLoading.value = false;
      return;
    }

    cameraRunning.value = true;
    visionPhase.value = 'preparing';
    attachTrackEndedListener();
    console.log("摄像头已开启");

    // 首帧超时保护：防止模型加载/推理异常导致加载态永久卡住、按钮全被禁用。
    // 一旦有首帧渲染（onResults）就会清除；超时则放行按钮并给出友好提示。
    armFirstFrameTimeout(generation, '摄像头已开启，但画面尚未渲染（模型可能仍在下载）。计时尚未开始，请稍候或结束本次训练。');
  } catch (err) {
    if (err.name === 'TimeoutError' && cameraStartTask) { requireVisionReload('设备连接长时间未完成。'); return; }
    if (stopRequested || !sessionActive.value || generation !== cameraGeneration) return;
    if (err.name === 'TimeoutError') { requireVisionReload('设备连接长时间未完成。'); return; }
    console.error("摄像头启动失败：", err);
    cameraErrorMessage.value = err.name === 'NotAllowedError'
      ? '摄像头权限被拒绝。请在地址栏的网站权限中允许摄像头，然后重新连接。'
      : err.name === 'NotFoundError'
      ? '未找到摄像头。请连接设备，然后重新连接。'
      : '摄像头连接失败。请检查设备是否被其他应用占用，然后重试。';
    sessionActive.value = false;
    releaseCameraStream(); // 清理可能残留的流与 rAF 循环
  } finally {
    isCameraStarting = false;
    // 启动失败时立刻清除加载态；成功时由 onResults 首帧回调清除
    if (cameraErrorMessage.value) isCameraLoading.value = false;
    if (pausedOnHidden && !isPageHidden() && sessionActive.value && !stopRequested) handleVisibilityChange();
  }
};

const stopCamera = () => {
  pausedOnHidden = false;
  isCameraLoading.value = false;
  cameraErrorMessage.value = '';
  // 用户主动停止：立即取消挂起的自动重连定时器，
  // 避免「停止后 500ms 摄像头又被自动重连打开」的意外
  cancelReconnect();

  // 若仍在启动/重连中，先标记停止意图（等启动/重连完成后立即释放，不再亮灯）。
  // 关键：不要盲目拦截 —— 自动重连或启动加载期间会话可能仍在进行，
  // 只要开启过会话（sessionActive），即使时长极短也要结算保存，防止训练记录丢失。
  if (isCameraStarting) {
    stopRequested = true;
    cancelCameraStart?.();
  }

  // 🛡️ 结算守卫：从未开启过训练会话才直接关闭清理；开启过则继续走保存逻辑
  if (!sessionActive.value) {
    releaseCameraStream();
    clearTimer();
    return;
  }

  let avgAngle = 0;
  if (currentSession.validFrameCount > 0) {
    avgAngle = (currentSession.sumAngle / currentSession.validFrameCount).toFixed(1);
  }

  // E1 量纲修正：avgAngle 是「逐帧评分的加权平均」（0–100 分）。原实现误将其当作
  // 0–180 的角度除以 180，导致满分会话 finalScore 上限约 73。现按「分数量纲」修正，
  // 与 bestScore/avgScore（0–100）量纲一致，满分可达 100。
  let angleScore = Number(avgAngle);
  let timeScore = actualSeconds.value > 0 ? (effectiveSeconds.value / actualSeconds.value) * 100 : 0;
  let finalScore = Math.round((angleScore * 0.6) + (timeScore * 0.4));
  if (!Number.isFinite(finalScore) || finalScore < 0) finalScore = 0;
  if (finalScore > 100) finalScore = 100;

  // 🛡️ 兜底字段补全：确保所有字段符合 server.js 校验
  // （id/nickname/mode/startTime/poseName/actualTime/effectiveTime 非空、score 为数字），避免 HTTP 400。
  const sessionRecord = {
    id: Date.now(),
    nickname: currentNickname.value || '默认测试用户',
    mode: isTestMode.value ? '考核模式' : '训练模式',
    startTime: currentSessionStartTime || setSessionStartTimeText(), // 绝不为空
    // 🌟 防止动作被删除或尚未加载时找不到名字
    poseName: (poseData.value[activePoseId.value] && poseData.value[activePoseId.value].name) || '未知动作',
    actualTime: formatTime(actualSeconds.value),
    effectiveTime: formatTime(effectiveSeconds.value),
    score: finalScore,
    scoringVersion: 'pose-v1',
    startedAt: currentSession.startTime,
    poseId: activePoseId.value,

    bestScore: Number.isFinite(currentSession.bestAngle) ? Math.round(currentSession.bestAngle) : 0,
    avgScore: Number.isFinite(Number(avgAngle)) ? Math.round(avgAngle) : 0,

    jointAnalysis: currentSession.bestDetails || { message: "未捕捉到有效动作，请确保全身入框" }
  };

  console.log("🏆 本次训练真实结算数据：", sessionRecord);

  // 报告立即可见，保存失败时仍保留本次结果与重试入口。
  viewReport(sessionRecord);
  pendingRecord.value = sessionRecord;
  draftStored = false;
  persistPendingRecord();
  retrySave();

  // ✅ 结算完成，防止重复保存
  sessionActive.value = false;

  //关闭摄像头、清除定时器、更新画面
  releaseCameraStream();
  clearTimer();
  isPoseStandard.value = false;

  actualSeconds.value = 0;
  effectiveSeconds.value = 0;
  displayScoreValue.value = null;
  hasScorablePose = false;

  if (canvasCtx && canvasRef.value) {
    // 仅清空画面：空状态（图标+标题+说明）由 CameraStage 的 DOM 空状态呈现，
    // 这里不再用 Canvas 绘制单调文字，也避免与 DOM 空状态叠加。
    canvasCtx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height);
  }
};

const savingRecord = ref(false);
const retrySave = async () => {
  if (!pendingRecord.value || savingRecord.value) return;
  savingRecord.value = true;
  const record = pendingRecord.value;
  saveError.value = '';
  try {
    // 幂等由服务端保证，响应丢失后同一报告可以直接安全重试。
    await createHistoryRecord(record);
    savedDraftIds.add(record.id);
    try { removeDraft(record.id); } catch { uiNotice.value = '报告已保存，本机草稿暂未清理；重新加载后可再次确认保存。'; }
    if (pendingRecord.value?.id === record.id) { pendingRecord.value = null; draftStored = false; }
    restorePendingRecord();
    await fetchHistory();
  } catch (error) {
    saveError.value = error.status === 409 ? '记录 ID 与已有报告冲突，原记录未修改。本次报告已保留，请检查本地服务。'
      : draftStored ? '本次报告已生成，但记录尚未保存。已保留本机草稿，请恢复本地服务后重新保存。'
      : '本次报告已生成，但记录尚未保存。浏览器无法保留草稿，请保持页面打开并重新保存。';
  } finally { savingRecord.value = false; }
};

// ================= 语音控制：实际监听状态与用户开关分开，失败时有限重试 =================
let speechRetryTimer = null;
let speechStartTimer = null;
let speechRetryAttempts = 0;
let speechStartedAt = 0;
let speechBusy = false;
let speechStopping = false;
let speechWaitingForEnd = false;
let speechNeedsReload = false;
let speechCycleError = '';
let speechLocalTimer = null;
let speechInstallTask = null;
const clearSpeechLocalTimer = () => { clearTimeout(speechLocalTimer); speechLocalTimer = null; };
const cancelSpeechRetry = () => { if (speechRetryTimer) clearTimeout(speechRetryTimer); speechRetryTimer = null; };
const clearSpeechStartTimer = () => { clearTimeout(speechStartTimer); speechStartTimer = null; };
const speechErrorMessage = error => error === 'network'
  ? speechRecognition?.processLocally
    ? '中文离线语音未能启动（network），请检查浏览器语言包或重启浏览器。'
    : speechLocalState.value === 'downloadable'
      ? '无法连接浏览器内置语音服务（network）。可点击下方「下载中文离线语音」改用本机识别。'
      : '无法连接浏览器内置语音服务（network）。请检查网络，或在独立 Chrome / Edge 中打开本页后重试。'
  : error === 'start-busy' ? '上一轮语音监听尚未结束。'
  : error === 'start-failed' ? '语音服务暂未就绪。'
  : error ? `语音服务中断（${error}），请重新开启语音控制。` : '语音服务尚未开始监听便结束了连接。';
const waitForSpeechEnd = () => {
  if (speechWaitingForEnd || speechNeedsReload || !speechBusy) return;
  speechWaitingForEnd = true;
  clearSpeechStartTimer();
  speechStartTimer = setTimeout(() => {
    speechNeedsReload = true;
    failSpeech('上一轮语音监听长时间未结束。请刷新页面后重新开启语音控制，摄像头按钮仍可使用。');
  }, 20000);
};
const stopSpeechListening = () => {
  if (!speechRecognition || !speechBusy || speechStopping) return;
  speechStopping = true;
  waitForSpeechEnd();
  try {
    // 取消剩余识别结果；必须等 onend 后才能复用同一个识别器。
    if (typeof speechRecognition.abort === 'function') speechRecognition.abort();
    else speechRecognition.stop();
  } catch { /* 停止未返回时保留占用状态，由结束超时提示刷新。 */ }
};
const failSpeech = message => {
  cancelSpeechRetry();
  clearSpeechStartTimer();
  isVoiceControlEnabled.value = false;
  speechState.value = 'failed';
  speechMessage.value = message;
  stopSpeechListening();
};
const scheduleSpeechRetry = (error = '') => {
  if (disposed || !isVoiceControlEnabled.value || speechRetryTimer || speechBusy) return;
  clearSpeechStartTimer();
  if (error && ++speechRetryAttempts > 3) {
    failSpeech(`${speechErrorMessage(error)} 已停止自动重试，摄像头按钮仍可使用。`);
    return;
  }
  // 静默和正常结束不消耗故障预算，留出间隔避免快速空转。
  const delay = error ? 1000 * 2 ** (speechRetryAttempts - 1) : 1000;
  speechState.value = 'retrying';
  speechMessage.value = error ? `${speechErrorMessage(error)} ${delay / 1000} 秒后重试（${speechRetryAttempts}/3）。` : '语音监听已结束，正在继续监听…';
  speechRetryTimer = setTimeout(() => { speechRetryTimer = null; startSpeechListening(); }, delay);
};
const startSpeechListening = () => {
  if (disposed || !isVoiceControlEnabled.value || !speechRecognition) return;
  if (speechNeedsReload) { failSpeech('语音监听尚未释放，请刷新页面后重新开启，摄像头按钮仍可使用。'); return; }
  if (speechBusy) {
    speechState.value = 'starting';
    speechMessage.value = '正在等待上一轮语音监听结束…';
    stopSpeechListening();
    return;
  }
  speechBusy = true;
  speechStopping = false;
  speechWaitingForEnd = false;
  speechCycleError = '';
  speechStartedAt = 0;
  speechState.value = 'starting';
  speechMessage.value = speechCompatibility.value ? '正在准备本机中文离线识别；首次加载约 32 MB 模型，请稍候。准备期间摄像头按钮仍可使用。' : '正在连接语音服务，请允许麦克风权限…';
  clearSpeechStartTimer();
  speechStartTimer = setTimeout(() => failSpeech('语音服务长时间未连接，已停止等待。请检查权限或网络后重新开启，摄像头按钮仍可使用。'), speechCompatibility.value ? 60000 : 20000);
  try {
    // 已安装的中文语言包优先在本机识别；不自动下载，也不新增云服务。
    if (!speechCompatibility.value && 'processLocally' in speechRecognition) speechRecognition.processLocally = speechLocalState.value === 'available';
    speechRecognition.start();
  }
  catch (error) {
    console.warn('[语音控制] 启动失败：', error.name || 'unknown');
    if (error.name === 'InvalidStateError') {
      speechCycleError = 'start-busy';
      speechState.value = 'retrying';
      speechMessage.value = '上一轮语音监听尚未结束，正在等待释放…';
      stopSpeechListening();
    } else {
      speechBusy = false;
      clearSpeechStartTimer();
      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') failSpeech('麦克风权限被拒绝，请在地址栏开启权限后重新开启语音控制。');
      else scheduleSpeechRetry('start-failed');
    }
  }
};
const checkLocalSpeech = SpeechRec => {
  if (!('processLocally' in speechRecognition) || typeof SpeechRec.available !== 'function' || typeof SpeechRec.install !== 'function') return;
  let timedOut = false;
  speechLocalTimer = setTimeout(() => { timedOut = true; speechLocalTimer = null; }, 10000);
  Promise.resolve().then(() => SpeechRec.available({ langs: ['zh-CN'], processLocally: true })).then(status => {
    if (disposed || timedOut) return;
    clearSpeechLocalTimer();
    // 浏览器已有下载时，用户点击安装入口即可等待该下载，避免页面永久停在禁用按钮。
    speechLocalState.value = status === 'downloading' ? 'downloadable' : ['available', 'downloadable'].includes(status) ? status : 'unavailable';
  }).catch(() => { if (!disposed && !timedOut) clearSpeechLocalTimer(); });
};
const installLocalSpeech = () => {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (disposed || speechInstallTask || (!speechCompatibility.value && !SpeechRec?.install) || !['downloadable', 'downloading'].includes(speechLocalState.value)) return;
  isVoiceControlEnabled.value = false;
  cancelSpeechRetry();
  stopSpeechListening();
  speechLocalState.value = 'downloading';
  speechState.value = 'installing';
  speechMessage.value = speechCompatibility.value ? '正在准备免费中文离线模型（约 32 MB），完成后请重新开启语音控制。摄像头按钮仍可使用。' : '正在下载浏览器中文离线语音包（免费），完成后请重新开启语音控制。摄像头按钮仍可使用。';
  clearSpeechLocalTimer();
  speechLocalTimer = setTimeout(() => {
    speechLocalTimer = null;
    if (!disposed) speechMessage.value = '中文语音包仍在浏览器后台下载，完成后会更新提示。可先使用摄像头按钮，无需重复下载。';
  }, 60000);
  // 在按钮操作中调用安装，以满足浏览器的用户激活要求；下载不开启麦克风。
  try { speechInstallTask = speechCompatibility.value ? speechRecognition.prepare().then(() => true) : Promise.resolve(SpeechRec.install({ langs: ['zh-CN'], processLocally: true })); }
  catch { speechInstallTask = Promise.resolve(false); }
  speechInstallTask.then(installed => {
    if (disposed) return;
    speechLocalState.value = installed ? 'available' : 'downloadable';
    if (speechNeedsReload) return;
    speechState.value = installed ? 'off' : 'failed';
    speechMessage.value = installed ? '中文离线语音已就绪，请点击「开启语音控制」。识别在本机完成，无需连接在线语音服务。' : '中文离线语音包下载失败，请检查网络后重新下载，摄像头按钮仍可使用。';
  }).catch(() => {
    if (disposed) return;
    speechLocalState.value = 'downloadable';
    if (!speechNeedsReload) { speechState.value = 'failed'; speechMessage.value = '中文离线语音包下载失败，请检查网络后重新下载，摄像头按钮仍可使用。'; }
  }).finally(() => { speechInstallTask = null; clearSpeechLocalTimer(); });
};
const initSpeechControl = () => {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supportsOffline = !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext) && window.WebAssembly);
  // 原生离线 API 的 available/onstart 不保证有识别结果；用本站中文模型完成实际识别。
  speechCompatibility.value = supportsOffline && (!SpeechRec || 'processLocally' in SpeechRec.prototype);
  if (!SpeechRec && !speechCompatibility.value) { speechState.value = 'unsupported'; speechMessage.value = '当前浏览器不支持语音控制，请使用摄像头按钮操作。'; return; }
  try {
      speechRecognition = speechCompatibility.value ? new OfflineSpeechRecognition() : new SpeechRec();
      speechRecognition.lang = 'zh-CN';
      speechRecognition.continuous = true;
      speechRecognition.interimResults = false;
      if (speechCompatibility.value) {
        speechLocalState.value = 'downloadable';
        speechRecognition.onready = () => { if (!disposed) speechLocalState.value = 'available'; };
      } else checkLocalSpeech(SpeechRec);

      speechRecognition.onstart = () => {
        if (disposed || !isVoiceControlEnabled.value || !speechBusy || speechStopping || speechNeedsReload || speechCycleError) { stopSpeechListening(); return; }
        clearSpeechStartTimer();
        speechStartedAt = Date.now();
        speechState.value = 'listening';
        speechMessage.value = speechRecognition.processLocally
          ? '正在本机监听（中文离线）：说「打开 / 关闭」或「启动 / 停止」控制摄像头。'
          : '正在监听：说「打开 / 关闭」或「启动 / 停止」控制摄像头。';
      };
      speechRecognition.onresult = function(event) {
          if (disposed || !isVoiceControlEnabled.value || !speechBusy || speechStopping || speechCycleError) return;
          // 只处理本次新增的最终结果，不重放连续识别列表中的旧指令。
          const results = event.results || [];
          for (let index = event.resultIndex ?? Math.max(0, results.length - 1); index < results.length; index++) {
            if (results[index]?.isFinal === false) continue;
            // 中文模型可能返回词间空格或繁体字；不保存、输出语音原文。
            const text = (results[index]?.[0]?.transcript || '').replace(/[\s\u200B-\u200D\uFEFF，。！？,.!?]/g, '').replace(/[開關啟動攝頭]/g, character => ({ 開: '开', 關: '关', 啟: '启', 動: '动', 攝: '摄', 頭: '头' })[character]);
            if (!text) continue;
            speechRetryAttempts = 0;
            const command = text.match(/^(?:请你|请|你|帮我)?(打开|启动|关闭|停止)(?:摄像头|相机)?(?:一下|吧)?$/)?.[1];
            if (command === '打开' || command === '启动') { speechMessage.value = '已识别「打开」，正在执行摄像头开启操作。'; startCamera(); }
            else if (command === '关闭' || command === '停止') { speechMessage.value = '已识别「关闭」，正在执行摄像头关闭操作。'; stopCamera(); }
            else speechMessage.value = '已收到声音，但未匹配到控制指令。请说「打开摄像头」或「停止摄像头」。';
          }
      };

      speechRecognition.onend = function() {
        const error = speechCycleError;
        const started = speechStartedAt !== 0;
        speechBusy = false;
        speechStopping = false;
        speechWaitingForEnd = false;
        speechCycleError = '';
        speechStartedAt = 0;
        clearSpeechStartTimer();
        if (disposed || !isVoiceControlEnabled.value || speechRetryTimer) return;
        if (error === 'no-speech' || (!error && started)) {
          speechRetryAttempts = 0;
          scheduleSpeechRetry();
        } else scheduleSpeechRetry(error || 'unexpected-end');
      };
      speechRecognition.onerror = function(event) {
          if (disposed || !isVoiceControlEnabled.value || !speechBusy || speechStopping) return;
          speechCycleError = event.error || 'unknown';
          const fatal = { 'not-allowed': '麦克风权限被拒绝，请在地址栏开启权限后重新开启语音控制。', 'service-not-allowed': '浏览器不允许使用语音服务，请使用摄像头按钮操作。', 'audio-capture': '未找到可用麦克风，请检查设备后重新开启语音控制。', 'language-not-supported': '语音服务不支持当前语言，请使用摄像头按钮操作。', 'model-load': '本机中文模型未能加载。请重新开启语音控制，或检查本站离线语音资源是否完整。摄像头按钮仍可使用。' };
          if (fatal[event.error]) failSpeech(fatal[event.error]);
          else {
            if (event.error !== 'no-speech') console.warn('[语音控制] 识别服务错误：', speechCycleError);
            speechState.value = 'retrying';
            speechMessage.value = event.error === 'no-speech' ? '暂未听到指令，正在继续监听…' : `${speechErrorMessage(speechCycleError)} 正在等待本轮监听结束…`;
            waitForSpeechEnd();
          }
      };
  } catch { speechRecognition = null; failSpeech('语音服务初始化失败，请使用摄像头按钮操作。'); }
};

const toggleMic = () => {
  if (speechInstallTask) return;
  if (!speechRecognition) { uiNotice.value = speechMessage.value; return; }
  isVoiceControlEnabled.value = !isVoiceControlEnabled.value;
  if (isVoiceControlEnabled.value) {
    cancelSpeechRetry();
    speechRetryAttempts = 0;
    startSpeechListening();
  } else {
    cancelSpeechRetry();
    speechState.value = 'off';
    speechMessage.value = '语音控制未开启。';
    stopSpeechListening();
  }
};

// O6 切换识别精度（modelComplexity）：运行中可生效，下次 send 生效。
// 传完整 options，兼容 setOptions 的合并/替换两种语义，避免丢失 smoothLandmarks 等配置。
const updateModelComplexity = (val) => {
  modelComplexity.value = val;
  if (poseEngine && typeof poseEngine.setOptions === 'function') {
    try {
      poseEngine.setOptions({ modelComplexity: val, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    } catch (e) {
      console.warn('切换识别精度失败：', e);
    }
  }
};

// 初始化只执行一次；资源失败可重试，成功后继续复用同一组引擎。
const initializeVision = () => {
  if (disposed || cameraNeedsReload.value || cameraEngine) return Promise.resolve();
  if (visionInitTask) return visionInitTask;
  visionInitTask = (async () => {
    await loadVisionResources(resourceController.signal);
    if (disposed) return;

  poseEngine = new window.Pose({locateFile: poseAssetUrl});
  poseEngine.setOptions({ modelComplexity: modelComplexity.value, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  poseEngine.onResults(onResults);

  cameraEngine = new window.Camera(videoRef.value, {
    // cameraRunning 守卫：停止后残留的 rAF 循环不再送帧，避免死帧 send 与积压；
    // try/catch 兜底：单帧 send 异常不能抛出去，否则 camera_utils 的 rAF 循环
    // （b.then(P) 无 reject 处理）会永久停死，表现为摄像头卡死。
    onFrame: async () => {
      if (!cameraRunning.value || stopRequested || !sessionActive.value || isPageHidden()) return;
      // 🎞️ 视频帧预检：视频元素未就绪（尚未解码出帧）时跳过本帧
      const video = videoRef.value;
      if (!video || !video.videoWidth || !video.videoHeight) return;
      // 🛡️ 帧循环防爆：上一帧仍在推理中则跳过本帧，避免 send 积压互相干扰
      if (frameBusy || pendingCameraFrame || poseWarmupTask) return;
      frameBusy = true;
      const frame = { generation: cameraGeneration };
      pendingCameraFrame = frame;
      if (frameBusyWatchdog) clearTimeout(frameBusyWatchdog);
      // 超时暂停会话，但保留推理归属；不能把迟到结果误认作下一轮的新帧。
      frameBusyWatchdog = setTimeout(() => {
        frameBusy = false;
        frameBusyWatchdog = null;
        if (frame.generation === cameraGeneration && cameraFrameReady) {
          suspendSessionClock();
          cameraErrorMessage.value = '识别画面暂时中断，请稍候或结束后重试。';
        }
      }, FRAME_TIMEOUT_MS);
      inferenceRecoveryTimer = setTimeout(() => {
        if (pendingCameraFrame === frame) requireVisionReload('姿态推理长时间未返回。');
      }, RECOVERY_TIMEOUT_MS);
      try {
        await poseEngine.send({ image: video });
      } catch (e) {
        // 单帧推理失败不阻断后续帧（引擎仍在初始化/临时异常时只跳过这一帧）
      } finally {
        if (pendingCameraFrame === frame) {
          if (inferenceRecoveryTimer) { clearTimeout(inferenceRecoveryTimer); inferenceRecoveryTimer = null; }
          pendingCameraFrame = null;
          frameBusy = false;
          clearFrameWatchdog();
        }
      }
    },
    width: 1280,
    height: 960
  });

  // 🌟 模型预热（后台执行，不阻塞任何启动逻辑）：把 WASM/TFLite 的下载提前到页面打开时
  cameraErrorMessage.value = '';
  warmupRecoveryTimer = setTimeout(() => {
    if (poseWarmupTask) requireVisionReload('姿态模型准备长时间未完成。');
  }, RECOVERY_TIMEOUT_MS);
  poseWarmupTask = warmUpPoseEngine();
  poseWarmupTask.finally(() => {
    if (warmupRecoveryTimer) { clearTimeout(warmupRecoveryTimer); warmupRecoveryTimer = null; }
    poseWarmupTask = null;
  });
  })().catch(error => {
    if (disposed) return;
    if (poseEngine || cameraEngine) requireVisionReload('识别引擎初始化失败。');
    else cameraErrorMessage.value = '姿态识别资源尚未就绪。请检查网络后点击「重新连接摄像头」重试；动作库与训练记录仍可查看。';
    console.warn('识别资源准备失败：', error);
  }).finally(() => { visionInitTask = null; });
  return visionInitTask;
};

// ================= Vue 生命周期 =================
onMounted(() => {
  restorePendingRecord();
  fetchHistory();
  fetchPoses();
  canvasCtx = canvasRef.value.getContext('2d');
  cheerAudio = new Audio('/audio/cheer.mp3');
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('pageshow', handlePageShow);
  canvasRef.value?.addEventListener('webglcontextlost', handleWebGLContextLost);
  initSpeechControl();
  initializeVision();
});

onUnmounted(() => {
  clearTimeout(dashboardLoadTimer);
  disposed = true;
  resourceController.abort();
  document.body.style.overflow = previousBodyOverflow;
  // 先移除事件监听，避免卸载后回调再触发
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('pagehide', handlePageHide);
  window.removeEventListener('pageshow', handlePageShow);
  if (canvasRef.value) {
    canvasRef.value.removeEventListener('webglcontextlost', handleWebGLContextLost);
  }
  cancelReconnect();
  clearFirstFrameTimers();
  clearFrameWatchdog();
  clearVisionRecoveryTimers();
  if (landingExitTimer) { clearTimeout(landingExitTimer); landingExitTimer = null; }
  stopRequested = false;

  // 保留原有结算逻辑：若有进行中的训练，stopCamera 会保存记录并释放资源
  stopCamera();
  // 兜底清理：确保所有音视频流、定时器与循环全部释放
  releaseCameraStream();
  clearTimer();
  pausedOnHidden = false;
  try { Promise.resolve(poseEngine?.close?.()).catch(() => {}); } catch { /* 卸载时尽力释放异常引擎 */ }
  poseEngine = null;
  cheerAudio?.pause();
  if (cheerAudio) cheerAudio.src = '';

  clearSpeechLocalTimer();
  if (speechRecognition) {
    cancelSpeechRetry();
    clearSpeechStartTimer();
    isVoiceControlEnabled.value = false;
    speechRecognition.onstart = null;
    speechRecognition.onend = null;
    speechRecognition.onresult = null;
    speechRecognition.onerror = null;
    speechRecognition.onready = null;
    try {
      if (typeof speechRecognition.abort === 'function') speechRecognition.abort();
      else speechRecognition.stop();
    } catch { /* 卸载时不再重启。 */ }
    speechRecognition.dispose?.();
    speechRecognition = null;
  }
});
</script>
