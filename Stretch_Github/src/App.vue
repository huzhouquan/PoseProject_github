<template>
  <div class="container-wrapper">

    <div v-if="showLanding" class="landing" :class="{ 'landing-leaving': landingLeaving }">
      <VisionBoot :leaving="landingLeaving" @enter="beginLandingExit" />
    </div>

    <DisclaimerModal v-model:show="showDisclaimer" @confirm="onDisclaimerConfirm" />
    <IntroModal v-model:show="showIntro" />
    <HistoryModal
      v-model:show="showHistory"
      :records="historyRecords"
      @delete-one="deleteRecord"
      @delete-selected="deleteSelected"
      @delete-all="deleteAll"
      @view-report="viewReport"
    />
    <DashboardModal v-model:show="showDashboard" :records="historyRecords" />
    <ReportModal v-model:show="showReportModal" :report="currentReportData" />

    <div class="app-wrapper">
      <Sidebar
        :is-test-mode="isTestMode"
        :camera-running="cameraRunning"
        :is-camera-loading="isCameraLoading"
        :camera-error-message="cameraErrorMessage"
        :is-voice-control-enabled="isVoiceControlEnabled"
        :pose-data="poseData"
        :active-pose-id="activePoseId"
        :current-image-path="currentImagePath"
        :show-poses="showPoses"
        :model-complexity="modelComplexity"
        @open-intro="showIntro = true"
        @open-disclaimer="showDisclaimer = true"
        @open-history="showHistory = true"
        @open-dashboard="openDashboard"
        @toggle-mode="toggleMode"
        @start-camera="startCamera"
        @stop-camera="stopCamera"
        @toggle-mic="toggleMic"
        @toggle-poses="showPoses = !showPoses"
        @select-pose="setStretchPose"
        @update-quality="updateModelComplexity"
      />

      <div class="main-screen">
        <CameraStage ref="cameraStageRef" :running="cameraRunning" :loading="isCameraLoading" :box-aspect="cameraAspect" :danmaku="danmaku" :hud="hud" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, unref } from 'vue';
import { evaluatePoseQuality } from './utils/math.js';
import { formatTime } from './utils/time.js';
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
import DashboardModal from './components/modals/DashboardModal.vue';
import ReportModal from './components/modals/ReportModal.vue';
import Sidebar from './components/sidebar/Sidebar.vue';
import CameraStage from './components/vision/CameraStage.vue';
import VisionBoot from './components/landing/VisionBoot.vue';

// ================= 🎭 身份系统 (已暂时屏蔽) =================
const currentNickname = ref('默认测试用户');

const currentSession = ref({
  startTime: null,
  bestAngle: 0,
  sumAngle: 0,       // 累计角度总和（用来算平均值）
  validFrameCount: 0 // 达标的有效帧数（用来算平均值）
});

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
  } catch (err) {
    console.error("未能加载到后端动作库：", err);
    poseData.value = DEFAULT_POSES;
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
const showDisclaimer = ref(true);
const showIntro = ref(false);
const showHistory = ref(false);
const showPoses = ref(false);
const showDashboard = ref(false);

const activePoseId = ref('pose1');
const currentImagePath = ref('images/pose1.jpg');

const cameraRunning = ref(false);         // 摄像头流是否运行中（启动成功后置 true）
const isCameraLoading = ref(false);       // 摄像头启动/重连中的加载状态
const cameraErrorMessage = ref('');       // 摄像头友好错误提示

const isVoiceControlEnabled = ref(false);
const isTestMode = ref(false);

// O5 摄像头画面宽高比（随实际视频自适应，默认 4:3）
const cameraAspect = ref('1.3333');

// O6 识别精度（modelComplexity）：0=流畅 1=均衡(默认) 2=精准；可运行中切换
const modelComplexity = ref(1);

const toggleMode = () => {
  if (actualSeconds.value > 0) {
    alert("请先关闭视觉系统，再切换模式！");
    return;
  }
  isTestMode.value = !isTestMode.value;
};

// ================= 历史记录系统 (连通云端版) =================
const historyRecords = ref([]); // 初始为空，由服务器下发
let currentSessionStartTime = "";
let sessionActive = false;   // 本次训练会话是否已开启（决定 stopCamera 是否结算保存）

// 生成「8月11日 15:02」格式的会话开始时间文本；结算兜底时会即时生成，确保 startTime 绝不为空
const setSessionStartTimeText = (date = new Date()) => {
  currentSessionStartTime = `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  return currentSessionStartTime;
};

// 🌟 从后端拉取数据的专属函数 (前端过滤版)
const fetchHistory = async () => {
  if (!currentNickname.value) return;
  try {
    const allData = await fetchHistoryRecords();
    historyRecords.value = allData.filter(record => record.nickname === currentNickname.value);
  } catch (error) {
    console.error("连接服务器失败！", error);
  }
};

const deleteRecord = (id) => {
  if (window.confirm("确定要删除这条训练记录吗？")) {
    historyRecords.value = historyRecords.value.filter(record => record.id !== id);
    deleteHistoryRecord(id).catch(err => console.error("后台删除失败", err));
  }
};

const deleteSelected = (idsToDelete) => {
  if (window.confirm(`确定要删除选中的 ${idsToDelete.length} 条记录吗？`)) {
    historyRecords.value = historyRecords.value.filter(record => !idsToDelete.includes(record.id));
    batchDeleteHistoryRecords(idsToDelete).catch(err => console.error("后台批量删除失败", err));
  }
};

const deleteAll = () => {
  if (window.confirm("🚨 警告：确定要清空所有训练记录吗？此操作不可恢复！")) {
    historyRecords.value = [];
    clearHistoryByNickname(currentNickname.value).catch(err => console.error("后台一键清空失败", err));
  }
};

// ================= 数据看板 (ECharts) 逻辑 =================
// 图表初始化/销毁已下沉到 DashboardModal 内部，这里只负责开弹窗
const openDashboard = () => {
  showDashboard.value = true;
};

// ================= 落地页退出过渡 =================
// 纯视觉层：骨架收缩淡出 + 背景光晕减弱（VisionBoot 内部处理），
// 本层整体在 ~620ms 内淡出，再移除落地层让主界面平滑显现。
// 幂等（防连点）；动画不触碰 / 不阻塞 WebGL 与 MediaPipe 初始化。
let landingExitTimer = null;
const beginLandingExit = () => {
  if (landingLeaving.value) return;
  landingLeaving.value = true;
  clearTimeout(landingExitTimer);
  landingExitTimer = setTimeout(() => {
    landingLeaving.value = false;
    showLanding.value = false;
  }, 620);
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
let reconnectTimer = null;        // 自动重连的延迟定时器
let reconnectAttempts = 0;        // 自动重连尝试次数（超限后提示手动重开）
let firstFrameTimer = null;       // 首帧超时保护：防止加载态卡死导致按钮全被禁用
let frameBusy = false;            // 帧处理互斥锁：上一帧 send 未返回时跳过本帧，防止积压互相干扰
let frameBusyWatchdog = null;     // 帧处理看门狗：send 异常挂起时超时释放互斥锁，防止帧循环永久卡死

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
let smoothedScore = null; // 当前会话平滑分（首帧直接取原始分）

// 弹幕触发状态：{ fire, text } —— 每满 30 秒递增 fire 触发一次 CameraStage 的 DOM 弹幕动画。
// 弹幕已从 onResults 画布绘制迁移到 DOM 合成层（transform + opacity），
// 不再在 MediaPipe 主循环里做 canvas 阴影等昂贵绘制。
const danmaku = ref({ fire: 0, text: '' });

// 顶部 HUD（DOM 合成层）展示数据：内容与更新逻辑和原画布 HUD 完全一致，
// 仅把展示迁移到 CameraStage 的 DOM 层，以获得 backdrop-filter 与 CSS 过渡效果。
// show 对应「人像在框内」：与原实现一致，人出框时 HUD 隐藏。
const hud = computed(() => ({
  status: lastStretchState.value,
  statusColor: lastStretchColor.value,
  actualTime: formatTime(actualSeconds.value),
  effectiveTime: formatTime(effectiveSeconds.value),
  isPoseStandard: isPoseStandard.value,
  isTestMode: isTestMode.value,
  show: isUserInFrame.value
}));
let cheerAudio = null;

let speechRecognition = null;

// ================= 逻辑函数 =================
const onDisclaimerConfirm = () => {
  showDisclaimer.value = false;
  if (showIntro.value === false && actualSeconds.value === 0 && !historyRecords.value.length) {
    showIntro.value = true;
  }
};

const setStretchPose = (poseId, imagePath) => {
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
  // 🛡️ 空值绝对防护（第一层）：渲染依赖或结果对象缺失时直接跳过本帧
  if (!canvasCtx || !canvasRef.value) return;
  if (!results || typeof results !== 'object') return;

  // 🛡️ 帧循环防爆（兜底）：onResults 是 MediaPipe send() 的同步回调，任何未捕获
  // 异常都可能沿调用链破坏底层 rAF 帧循环（表现为遮挡后画面永久卡死）。这里用
  // try/catch 兜住整个处理体，保证单帧异常绝不出界，只会跳过本帧、后续帧照常。
  try {
    // 首帧成功渲染即视为启动完成：清除加载状态、取消首帧超时、清掉友好提示
    if (isCameraLoading.value) {
      isCameraLoading.value = false;
      if (firstFrameTimer) { clearTimeout(firstFrameTimer); firstFrameTimer = null; }
      if (cameraErrorMessage.value) cameraErrorMessage.value = '';
    }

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

    // 🎞️ 视频帧预检：把当前帧绘制到画布；drawImage 对异常数据抛错时仅保留上一帧，不中断后续帧
    canvasCtx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height);
    if (results.image) {
      try {
        canvasCtx.drawImage(results.image, 0, 0, canvasRef.value.width, canvasRef.value.height);
      } catch (e) {
        // 忽略：仅清屏即可，后续帧照常处理
      }
    }

    // 静默/考核模式：隐藏全部实时辅助信息（骨架线/提示语/弹幕），但姿态识别、达标判断
    // 与有效时长统计必须照常执行。考核模式与常规模式的唯一区别是「是否显示实时反馈」，
    // 绝不能因隐藏提示而提前 return 跳过评估（否则 isPoseStandard 恒为 false，effectiveTime 恒为 0）。
    const isSilentMode = isTestMode.value;

    // 🛡️ 空值绝对防护（第二层）：近距离遮挡/盖住摄像头时 poseLandmarks 可能为空或
    // undefined，直接跳过本帧（画布已保留视频帧），避免 p[0] / drawConnectors 抛异常。
    const landmarks = results.poseLandmarks;
    if (!Array.isArray(landmarks) || landmarks.length === 0) {
      isPoseStandard.value = false;
      return;
    }

    // 骨架连线/关键点：仅常规训练模式绘制辅助线（考核模式隐藏），
    // 对异常数据抛错时跳过绘制，不中断后续帧
    if (!isSilentMode) {
      try {
        window.drawConnectors(canvasCtx, landmarks, window.POSE_CONNECTIONS, {color: '#00FF00', lineWidth: 4});
        window.drawLandmarks(canvasCtx, landmarks, {color: '#FF0000', lineWidth: 2});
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
          // 考核模式：隐藏「请调整位置」的实时引导，仅保留达标判定本身
          if (!isSilentMode) {
              canvasCtx.fillStyle = "rgba(0,0,0,0.7)";
              canvasCtx.fillRect(0, canvasRef.value.height/2 - 60, canvasRef.value.width, 100);
              canvasCtx.fillStyle = "#FFCC00";
              canvasCtx.font = "bold 45px -apple-system, sans-serif";
              canvasCtx.fillText("⚠️ 请调整位置，确保面部和双肩在画面内！", canvasRef.value.width/2 - 380, canvasRef.value.height/2 + 10);
          }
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
                      lastStretchState.value = `✅ 动作完美 (得分:${displayScore})`;
                  } else {
                      // 如果虽然及格了，但还有小瑕疵，依然温和地提醒他
                      lastStretchState.value = evaluation.advice ? `✅ 动作达标 (${evaluation.advice})` : `✅ 动作达标 (得分:${displayScore})`;
                  }
                  lastStretchColor.value = "#34C759";
              } else {
                  // 如果不及格，直接甩出最致命的那个动作纠正建议
                  lastStretchState.value = evaluation.advice ? evaluation.advice : `❌ 动作未达标 (得分:${displayScore})`;
                  lastStretchColor.value = "#FF3B30";
              }

              // 会话累计使用平滑分，统计更稳定
              if (smoothedScore > currentSession.value.bestAngle) {
                  currentSession.value.bestAngle = smoothedScore;
                  currentSession.value.bestDetails = evaluation.details;
              }

              currentSession.value.sumAngle += smoothedScore;
              currentSession.value.validFrameCount += 1;
          } else {
              // E3 盲区/无法评分帧（evaluation 为 null，如所有关节进入盲区或有效权重不足）：
              // 本帧视为未达标，避免 effectiveSeconds 在无法评估期间继续累计
              isPoseStandard.value = false;
          }

          // 顶部 HUD（动作评分/训练建议、实际/有效计时）已迁移到 CameraStage 的 DOM 合成层，
          // 使用 backdrop-filter 轻玻璃态与 CSS 过渡，不再在 onResults 画布上绘制实心标签，
          // 避免遮挡人体骨骼，同时减轻逐帧绘制开销；数据内容与更新逻辑保持不变。
      }

      // 弹幕庆祝已迁移到 CameraStage 的 DOM 合成层（transform + opacity），
      // 不再在 onResults 画布上逐帧绘制，避免 canvas 阴影等高开销操作拖慢姿态识别。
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
const releaseCameraStream = () => {
  cameraRunning.value = false;
  // O5 停止后恢复默认 4:3 盒子（空状态占位观感）
  cameraAspect.value = '1.3333';
  // 释放时一并取消首帧超时，避免残留定时器在停止后误弹提示
  if (firstFrameTimer) { clearTimeout(firstFrameTimer); firstFrameTimer = null; }
  // 释放帧处理互斥锁与看门狗，防止停止后残留的 send 挂死导致锁无法复位
  if (frameBusyWatchdog) { clearTimeout(frameBusyWatchdog); frameBusyWatchdog = null; }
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

// 给当前流的所有轨道挂上 onended 监听，用于合盖/系统断电时自动恢复
const attachTrackEndedListener = () => {
  if (videoRef.value && videoRef.value.srcObject) {
    videoRef.value.srcObject.getTracks().forEach(track => { track.onended = handleTrackEnded; });
  }
};

// 摄像头流被系统/OS 终止（如合盖断电）：页面可见则自动重连，隐藏则等开盖再重连
const handleTrackEnded = () => {
  if (!cameraRunning.value) return;
  cameraRunning.value = false;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (document.hidden) {
    pausedOnHidden = true;
  } else {
    cameraErrorMessage.value = "摄像头连接中断，正在自动重连…";
    reconnectTimer = setTimeout(reconnectCamera, 500);
  }
};

// 合盖/切走时释放摄像头；开盖/切回时自动重连（保留当前训练会话不中断）
const handleVisibilityChange = () => {
  if (document.hidden) {
    if (cameraRunning.value) {
      pausedOnHidden = true;
      releaseCameraStream();
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    }
  } else if (pausedOnHidden) {
    pausedOnHidden = false;
    cameraErrorMessage.value = '';
    reconnectCamera();
  }
};

// 页面卸载/切走时主动释放摄像头（避免摄像头指示灯常亮）
const handlePageHide = () => {
  if (cameraRunning.value) releaseCameraStream();
};

// WebGL 上下文丢失兜底：MediaPipe 的 WebGL 上下文在库内部，无法直接监听，
// 挂在输出画布上作尽力而为的恢复（主恢复路径是 track.onended / visibilitychange）。
const handleWebGLContextLost = (e) => {
  e.preventDefault(); // 允许浏览器尝试恢复上下文
  console.warn("检测到 WebGL 上下文丢失，尝试自动恢复…");
  if (cameraRunning.value) {
    cameraRunning.value = false;
    cameraErrorMessage.value = "检测到渲染引擎异常，正在自动恢复…";
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    reconnectTimer = setTimeout(reconnectCamera, 500);
  }
};

// 重连摄像头流：不清空当前会话、不重置计时，仅重新获取摄像头并恢复画面管线。
// 连续失败超过 reconnectAttempts 上限后给出友好提示，交由用户手动重开。
const reconnectCamera = async () => {
  if (cameraRunning.value || isCameraStarting) return;
  if (reconnectAttempts >= 3) {
    cameraErrorMessage.value = "摄像头自动恢复失败，请点击「启动视觉系统」重新开启。";
    isCameraLoading.value = false;
    reconnectAttempts = 0;
    return;
  }
  isCameraStarting = true;
  stopRequested = false; // 重置本轮的停止请求标记
  isCameraLoading.value = true;
  try {
    if (!cameraEngine) return;
    await cameraEngine.start();
    if (stopRequested) {
      stopRequested = false;
      releaseCameraStream();
      isCameraLoading.value = false;
      return;
    }
    cameraRunning.value = true;
    reconnectAttempts = 0;
    cameraErrorMessage.value = '';
    attachTrackEndedListener();
    console.log("摄像头已自动重连");

    // 与 startCamera 相同的首帧超时保护：防止重连后加载态卡死
    if (firstFrameTimer) clearTimeout(firstFrameTimer);
    firstFrameTimer = setTimeout(() => {
      firstFrameTimer = null;
      if (isCameraLoading.value) {
        isCameraLoading.value = false;
        cameraErrorMessage.value = "摄像头已重连，但画面尚未渲染（模型可能仍在下载）。请稍候或点击「关闭」后重试。";
      }
    }, 10000);
  } catch (err) {
    reconnectAttempts++;
    console.error("摄像头自动重连失败：", err);
    cameraErrorMessage.value = "摄像头连接中断，正在重连…";
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    reconnectTimer = setTimeout(reconnectCamera, 1500);
  } finally {
    isCameraStarting = false;
    // 成功时加载态由首帧 onResults 清除；失败/放弃时立即清除
    if (cameraErrorMessage.value) isCameraLoading.value = false;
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
    //    预热期间临时屏蔽结果回调，避免把预热帧画到主画布上。
    poseEngine.onResults(() => {});

    // 超时保护：即使预热 send 一直不返回，也强制恢复结果回调，防止加载态卡死
    const warmupTimer = setTimeout(() => {
      try { poseEngine.onResults(onResults); } catch (e) { /* 忽略 */ }
    }, 12000);

    const warmupCanvas = document.createElement('canvas');
    warmupCanvas.width = 640;
    warmupCanvas.height = 480;

    try {
      await poseEngine.send({ image: warmupCanvas });
    } finally {
      clearTimeout(warmupTimer);
    }

    console.log("✅ 姿态模型预热完成，启动可秒开");
  } catch (err) {
    // 预热失败不阻塞页面：模型会退化为点击启动时再懒加载
    console.warn("姿态模型预热失败（不影响摄像头启动）：", err);
  } finally {
    // 关键：无论成功失败，结果回调都必须恢复为真实处理函数，
    // 保证相机启动后 onResults 一定可用、画面一定渲染。
    if (poseEngine) {
      try { poseEngine.onResults(onResults); } catch (e) { /* 忽略 */ }
    }
  }
};

// ================= 摄像头与记录结算控制 =================
const startCamera = async () => {
  // 幂等：已在运行或正在启动/重连中则忽略本次点击
  if (cameraRunning.value || isCameraStarting) return;

  isCameraStarting = true;
  stopRequested = false; // 重置本轮的停止请求标记，避免上一次失败的残留误伤本次启动
  isCameraLoading.value = true;
  cameraErrorMessage.value = '';

  // 🕐 前置时间初始化：第一时间锁定会话开始时间，确保结算时 startTime 绝不为空
  setSessionStartTimeText();

  // 1. 数据重置，记录开始时间
  currentSession.value = {
    startTime: new Date().toISOString(), // 记录标准格式的时间戳
    bestAngle: 0,
    sumAngle: 0,
    validFrameCount: 0,
    bestDetails: null
  };

  if (!cameraEngine) {
    isCameraStarting = false;
    isCameraLoading.value = false;
    cameraErrorMessage.value = "视觉引擎未初始化，请刷新页面重试。";
    return;
  }

  // ✅ 会话开启标记 + 计时归零（前置）：只要点过启动，即使时长极短、
  // 或在加载/重连中被关闭，stopCamera 也会结算保存，防止训练记录丢失。
  sessionActive = true;
  actualSeconds.value = 0;
  effectiveSeconds.value = 0;
  isPoseStandard.value = false;
  smoothedScore = null; // O2 新会话重新开始平滑

  try {
    await cameraEngine.start();

    // 启动期间用户请求了停止：立即释放，避免摄像头被打开后又偷偷亮着
    if (stopRequested) {
      stopRequested = false;
      releaseCameraStream();
      isCameraLoading.value = false;
      return;
    }

    cameraRunning.value = true;
    attachTrackEndedListener();
    console.log("摄像头已开启");

    // 首帧超时保护：防止模型加载/推理异常导致加载态永久卡住、按钮全被禁用。
    // 一旦有首帧渲染（onResults）就会清除；超时则放行按钮并给出友好提示。
    if (firstFrameTimer) clearTimeout(firstFrameTimer);
    firstFrameTimer = setTimeout(() => {
      firstFrameTimer = null;
      if (isCameraLoading.value) {
        isCameraLoading.value = false;
        cameraErrorMessage.value = "摄像头已开启，但画面尚未渲染（模型可能仍在下载）。请稍候或点击「关闭」后重试。";
      }
    }, 10000);

    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        actualSeconds.value++;
        if (isPoseStandard.value) effectiveSeconds.value++;
        if (actualSeconds.value > 0 && actualSeconds.value % 30 === 0) {
            const msg = `🎉 太棒了！你已经坚持了 ${actualSeconds.value} 秒！继续保持！`;
            if(cheerAudio) { cheerAudio.currentTime = 0; cheerAudio.play().catch(() => {}); }
            // 弹幕仅常规训练模式触发（考核/静默模式隐藏实时反馈）；
            // 交给 CameraStage 的 DOM 弹幕层播放，与 MediaPipe onResults 完全解耦
            if (!isTestMode.value) {
                danmaku.value = { fire: danmaku.value.fire + 1, text: msg };
            }
        }
    }, 1000);
  } catch (err) {
    console.error("摄像头启动失败：", err);
    cameraErrorMessage.value = "摄像头启动失败，请检查摄像头权限与设备连接后重试。";
    releaseCameraStream(); // 清理可能残留的流与 rAF 循环
  } finally {
    isCameraStarting = false;
    // 启动失败时立刻清除加载态；成功时由 onResults 首帧回调清除
    if (cameraErrorMessage.value) isCameraLoading.value = false;
  }
};

const stopCamera = () => {
  // 用户主动停止：立即取消挂起的自动重连定时器，
  // 避免「停止后 500ms 摄像头又被自动重连打开」的意外
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }

  // 若仍在启动/重连中，先标记停止意图（等启动/重连完成后立即释放，不再亮灯）。
  // 关键：不要盲目拦截 —— 自动重连或启动加载期间会话可能仍在进行，
  // 只要开启过会话（sessionActive），即使时长极短也要结算保存，防止训练记录丢失。
  if (isCameraStarting) {
    stopRequested = true;
  }

  // 🛡️ 结算守卫：从未开启过训练会话才直接关闭清理；开启过则继续走保存逻辑
  if (!sessionActive) {
    releaseCameraStream();
    clearTimer();
    return;
  }

  let avgAngle = 0;
  if (currentSession.value.validFrameCount > 0) {
    avgAngle = (currentSession.value.sumAngle / currentSession.value.validFrameCount).toFixed(1);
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

    bestScore: Number.isFinite(currentSession.value.bestAngle) ? Math.round(currentSession.value.bestAngle) : 0,
    avgScore: Number.isFinite(Number(avgAngle)) ? Math.round(avgAngle) : 0,

    jointAnalysis: currentSession.value.bestDetails || { message: "未捕捉到有效动作，请确保全身入框" }
  };

  console.log("🏆 本次训练真实结算数据：", sessionRecord);

  // 发送给 Node.js 后端并刷新记录列表
  createHistoryRecord(sessionRecord)
    .then(() => fetchHistory())
    .catch(err => console.error("保存训练记录失败：", err));

  // ✅ 结算完成，防止重复保存
  sessionActive = false;

  //关闭摄像头、清除定时器、更新画面
  releaseCameraStream();
  clearTimer();
  isPoseStandard.value = false;

  actualSeconds.value = 0;
  effectiveSeconds.value = 0;

  if (canvasCtx && canvasRef.value) {
    // 仅清空画面：空状态（图标+标题+说明）由 CameraStage 的 DOM 空状态呈现，
    // 这里不再用 Canvas 绘制单调文字，也避免与 DOM 空状态叠加。
    canvasCtx.clearRect(0, 0, canvasRef.value.width, canvasRef.value.height);
  }
};

// ================= AI 语音引擎 =================
const initSpeechControl = () => {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
      speechRecognition = new SpeechRec();
      speechRecognition.lang = 'zh-CN';
      speechRecognition.continuous = true;

      speechRecognition.onresult = function(event) {
          let text = event.results[event.results.length - 1][0].transcript;
          console.log("🎤 听到指令: " + text);
          if (text.includes("打开") || text.includes("启动")) startCamera();
          else if (text.includes("关闭") || text.includes("停止")) stopCamera();
      };

      speechRecognition.onend = function() {
        if (isVoiceControlEnabled.value) speechRecognition.start();
      };
      speechRecognition.onerror = function(event) {
          if (event.error === 'not-allowed') {
              console.log("❌ 麦克风权限被拒");
              isVoiceControlEnabled.value = false;
          }
      };
  } else {
      console.log("❌ 浏览器不支持声控");
  }
};

const toggleMic = () => {
  if (!speechRecognition) { alert("你的浏览器不支持声控哦！建议使用 Edge 或 Chrome。"); return; }
  isVoiceControlEnabled.value = !isVoiceControlEnabled.value;
  if (isVoiceControlEnabled.value) {
    try { speechRecognition.start(); } catch(e) {}
  } else {
    speechRecognition.stop();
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

// ================= Vue 生命周期 =================
onMounted(async () => {
  // 🌟 网页刚打开时，立刻向服务器请求历史数据
  fetchHistory();
  fetchPoses();
  canvasCtx = canvasRef.value.getContext('2d');
  cheerAudio = new Audio('/audio/cheer.mp3');

  // CDN 加载失败（离线/被墙）时优雅降级：不创建引擎、给出友好提示，
  // 语音控制等与视觉无关的初始化照常进行；点击启动时由「视觉引擎未初始化」兜底提示
  if (typeof window.Pose !== 'function' || typeof window.Camera !== 'function') {
    console.warn("MediaPipe CDN 加载失败，视觉引擎不可用");
    cameraErrorMessage.value = "视觉引擎加载失败，请检查网络连接后刷新页面。";
    initSpeechControl();
    return;
  }

  poseEngine = new window.Pose({locateFile: (file) => `https://fastly.jsdelivr.net/npm/@mediapipe/pose/${file}`});
  poseEngine.setOptions({ modelComplexity: modelComplexity.value, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  poseEngine.onResults(onResults);

  cameraEngine = new window.Camera(videoRef.value, {
    // cameraRunning 守卫：停止后残留的 rAF 循环不再送帧，避免死帧 send 与积压；
    // try/catch 兜底：单帧 send 异常不能抛出去，否则 camera_utils 的 rAF 循环
    // （b.then(P) 无 reject 处理）会永久停死，表现为摄像头卡死。
    onFrame: async () => {
      if (!cameraRunning.value) return;
      // 🎞️ 视频帧预检：视频元素未就绪（尚未解码出帧）时跳过本帧
      const video = videoRef.value;
      if (!video || !video.videoWidth || !video.videoHeight) return;
      // 🛡️ 帧循环防爆：上一帧仍在推理中则跳过本帧，避免 send 积压互相干扰
      if (frameBusy) return;
      frameBusy = true;
      if (frameBusyWatchdog) clearTimeout(frameBusyWatchdog);
      // 看门狗：万一 send 异常挂起，超时后自动释放互斥锁，保证帧循环不会永久卡死
      frameBusyWatchdog = setTimeout(() => {
        frameBusy = false;
        frameBusyWatchdog = null;
      }, 5000);
      try {
        await poseEngine.send({ image: video });
      } catch (e) {
        // 单帧推理失败不阻断后续帧（引擎仍在初始化/临时异常时只跳过这一帧）
      } finally {
        frameBusy = false;
        if (frameBusyWatchdog) { clearTimeout(frameBusyWatchdog); frameBusyWatchdog = null; }
      }
    },
    width: 1280,
    height: 960
  });

  // 折叠/合盖自愈：监听页面可见性、轨道结束与 WebGL 上下文丢失
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);
  if (canvasRef.value) {
    canvasRef.value.addEventListener('webglcontextlost', handleWebGLContextLost);
  }

  initSpeechControl();

  // 🌟 模型预热（后台执行，不阻塞任何启动逻辑）：把 WASM/TFLite 的下载提前到页面打开时
  warmUpPoseEngine();
});

onUnmounted(() => {
  // 先移除事件监听，避免卸载后回调再触发
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('pagehide', handlePageHide);
  if (canvasRef.value) {
    canvasRef.value.removeEventListener('webglcontextlost', handleWebGLContextLost);
  }
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  if (firstFrameTimer) { clearTimeout(firstFrameTimer); firstFrameTimer = null; }
  if (frameBusyWatchdog) { clearTimeout(frameBusyWatchdog); frameBusyWatchdog = null; }
  if (landingExitTimer) { clearTimeout(landingExitTimer); landingExitTimer = null; }
  stopRequested = false;

  // 保留原有结算逻辑：若有进行中的训练，stopCamera 会保存记录并释放资源
  stopCamera();
  // 兜底清理：确保所有音视频流、定时器与循环全部释放
  releaseCameraStream();
  clearTimer();
  pausedOnHidden = false;

  if (speechRecognition && isVoiceControlEnabled.value) {
    speechRecognition.stop();
  }
});
</script>

<style scoped>
/* =================  1：全局锁定 ================= */
:global(body) {
  margin: 0;
  overflow: hidden;
}

.container-wrapper {
  font-family: var(--font);
  height: 100vh;
  width: 100vw;
  box-sizing: border-box;
  padding: 18px;
  display: flex;
  color: var(--text-1);
  /* 低饱和环境光：左上淡蓝 + 右下淡翠，接近白色但有层次 */
  background:
    radial-gradient(1100px 720px at 6% -8%, rgba(37, 99, 235, 0.055), transparent 60%),
    radial-gradient(1000px 680px at 106% 114%, rgba(16, 185, 129, 0.055), transparent 55%),
    var(--bg);
}

/* ================= 主体框架 (全屏弹性布局，消除左右空白) ================= */
.app-wrapper {
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 100%;
  gap: 22px;
}

/* 🟢 右侧主屏幕：自适应剩余空间，摄像头居中作为视觉焦点 */
.main-screen {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  background: transparent;
  padding: 0 16px;
  box-shadow: none;
  overflow: hidden;
}

/* ================= 🏠 视觉系统启动界面（落地层） ================= */
/* 纯视觉层：真实 WebGL / MediaPipe 初始化在 onMounted 并行进行，动画不阻塞、不延迟 */
.landing {
  position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
  background:
    radial-gradient(1000px 640px at 6% -10%, rgba(37, 99, 235, .07), transparent 60%),
    radial-gradient(900px 600px at 106% 112%, rgba(16, 185, 129, .07), transparent 55%),
    var(--bg);
  z-index: 999999;
  overflow-y: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font);
  transition: opacity .62s var(--ease);
}
/* 退出：整层淡出（骨架/光晕/文案由 VisionBoot 内部收缩淡出），让主界面平滑显现 */
.landing-leaving { opacity: 0; pointer-events: none; }

/* ================= 升级版：完美兼容手机端移动适配 ================= */
@media (max-width: 900px) {
  :global(body) {
    overflow-y: auto; /* 允许手机端上下滑动 */
    background-color: var(--bg);
  }

  .container-wrapper {
    height: auto;
    padding: 10px;
    display: block;
  }

  .app-wrapper {
    flex-direction: column; /* 把左右结构变成上下结构 */
    height: auto;
    gap: 15px;
  }

  /* 核心魔法 1：把画面调到最上面！ */
  .main-screen {
    order: -1; /* 强行排在最前面 */
    height: auto;
    padding: 0;
    justify-content: center;
  }

  .landing { align-items: flex-start; }
}
</style>

<style>
/* ================= 🎨 全局设计系统（Apple 极简浅色 · 深蓝 + 翠绿） ================= */
:root {
  --bg: #f8fafc;
  --surface: #ffffff;
  --surface-2: #f1f5f9;
  --surface-3: #e9eef6;
  --border: #e6eaf2;
  --border-strong: #d3dae6;
  --text-1: #0f172a;
  --text-2: #52617a;
  --text-3: #94a3b8;
  --primary: #2563eb;
  --primary-hover: #1e50d6;
  --primary-soft: #eaf1ff;
  --primary-ring: rgba(37, 99, 235, 0.22);
  --accent: #10b981;
  --accent-hover: #0b9a6a;
  --accent-soft: #e9f9f2;
  --warning: #f59e0b;
  --warning-soft: #fef7e6;
  --danger: #ef4444;
  --danger-soft: #fdeeee;
  --purple: #7c5cf0;
  --purple-soft: #f1edff;
  --radius-lg: 18px;
  --radius-md: 14px;
  --radius-sm: 10px;
  --radius-xs: 8px;
  --shadow-xs: 0 1px 2px rgba(15, 23, 42, 0.05);
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.04), 0 2px 8px rgba(15, 23, 42, 0.05);
  --shadow-md: 0 2px 6px rgba(15, 23, 42, 0.05), 0 12px 30px rgba(15, 23, 42, 0.09);
  --shadow-lg: 0 10px 24px rgba(15, 23, 42, 0.08), 0 28px 64px rgba(15, 23, 42, 0.14);
  --font: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
}

body {
  background: var(--bg);
  color: var(--text-1);
  font-family: var(--font);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  /* 覆盖脚手架 main.css 的 body 弹性居中，恢复全屏块级布局 */
  display: block;
}

/* 覆盖脚手架 #app 的 max-width / grid 约束：本应用为全屏 100vw 布局，
   若不重置，宽屏下整个界面会被挤进居中的 1280px 网格左半列，造成大面积空白与溢出 */
#app {
  max-width: none;
  margin: 0;
  padding: 0;
  display: block;
  min-height: 100vh;
}

/* 键盘可达性：清晰可见的统一焦点环 */
:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }

h2 { margin: 0 0 6px 0; font-size: 20px; color: var(--text-1); display: flex; align-items: center; gap: 8px; font-weight: 600; }

/* ---------- 基础按钮（统一全局规范） ---------- */
.btn {
  width: 100%;
  padding: 12px 16px;
  margin-bottom: 6px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background-color: var(--surface-3);
  color: var(--text-2);
  line-height: 1.35;
  text-align: left;
  transition: transform .18s var(--ease), box-shadow .18s var(--ease),
    background-color .18s var(--ease), border-color .18s var(--ease), color .18s var(--ease);
}
.btn:hover { background-color: #e6ebf3; color: var(--text-1); transform: translateY(-1px); box-shadow: var(--shadow-sm); }
.btn:active { transform: translateY(0) scale(.99); }
.btn.active-item { background-color: var(--primary); color: #fff; box-shadow: 0 6px 16px var(--primary-ring); }
.btn:disabled { opacity: .5; cursor: not-allowed; transform: none; box-shadow: none; }
.btn-start { background-color: var(--accent-soft); color: var(--accent-hover); text-align: left; }
.btn-start:hover:not(:disabled) { background-color: #d9f2e8; color: var(--accent-hover); }
.btn-stop { background-color: var(--danger-soft); color: var(--danger); text-align: left; }
.btn-stop:hover:not(:disabled) { background-color: #fbdcdc; color: var(--danger); }
.btn-info { background-color: var(--primary-soft); color: var(--primary-hover); text-align: center; }
.btn-info:hover:not(:disabled) { background-color: #dce8ff; color: var(--primary-hover); }

/* ---------- 弹窗基础（统一全局规范） ---------- */
.modal-overlay {
  position: fixed; inset: 0;
  background: rgba(15, 23, 42, 0.34);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  display: flex; justify-content: center; align-items: center;
  z-index: 9999;
}
.modal-content {
  background: var(--surface);
  border-radius: var(--radius-lg);
  width: 90%; max-width: 600px;
  padding: 30px;
  box-shadow: var(--shadow-lg);
  border: 1px solid rgba(255, 255, 255, 0.6);
}
.modal-title {
  margin: 0 0 18px;
  font-size: 20px;
  text-align: center;
  font-weight: 700;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
}
.modal-text {
  background: var(--surface-2);
  padding: 16px 20px;
  border-radius: var(--radius-md);
  color: var(--text-2);
  font-size: 15px; line-height: 1.65;
  max-height: 350px; overflow-y: auto;
  margin-bottom: 20px;
  border: 1px solid var(--border);
}
.modal-text p { margin-top: 0; margin-bottom: 10px; }
.modal-text ul { padding-left: 20px; margin-top: 5px; }

/* ---------- 侧边栏小件（统一全局规范） ---------- */
.section-title { font-size: 12px; color: var(--text-3); text-transform: uppercase; letter-spacing: .12em; margin-bottom: 6px; font-weight: 700; }
.reference-img { width: 100%; height: 300px; object-fit: contain; border-radius: var(--radius-md); background-color: var(--surface-2); border: 1.5px dashed var(--border-strong); margin-top: 12px; }

/* ---------- 弹窗过渡（淡入 + 缩放上浮） ---------- */
.modal-fade-enter-active, .modal-fade-leave-active { transition: opacity .26s var(--ease), transform .26s var(--ease); }
.modal-fade-enter-from, .modal-fade-leave-to { opacity: 0; transform: scale(.96) translateY(10px); }

/* 尊重「减弱动态」偏好 */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: .001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .001ms !important;
  }
}
</style>
