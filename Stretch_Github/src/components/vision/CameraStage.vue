<template>
  <div ref="containerEl" class="camera-container" :class="{ 'is-running': running, 'is-loading': loading }" :style="boxAspect ? { aspectRatio: boxAspect } : null">
    <video ref="videoEl" class="input_video" width="1280" height="960" autoplay muted playsinline webkit-playsinline></video>
    <canvas ref="canvasEl" class="output_canvas" width="1280" height="960"></canvas>

    <!-- 弹幕庆祝（DOM 合成层）：用 transform + opacity 驱动，走合成器线程，
         完全独立于 MediaPipe onResults 画布绘制，避免 canvas 阴影等高开销操作
         拖慢实时姿态识别。由父级在每满 30 秒且处于训练模式时更新 danmaku 触发。 -->
    <div ref="danmakuEl" class="danmaku" aria-hidden="true"></div>

    <!-- 顶部 HUD（DOM 合成层）：左上动作评分/训练建议 + 右上实际/有效计时。
         轻玻璃态 backdrop-filter + 柔和过渡；数据内容与更新逻辑由父级 hud prop 提供，保持不变。 -->
    <template v-if="running && hud">
      <!-- 左上：动作评分 / 实时训练建议（考核模式仅显示盲测状态） -->
      <div class="hud hud-status" :class="{ 'hud-hidden': !hud.show }">
        <span class="hud-dot" :style="{ background: hud.isTestMode ? '#FF3B30' : hud.statusColor }"></span>
        <!-- 仅在「状态类别」变化时重放淡入（绿/红/盲测），分数跳动不触发，避免闪烁 -->
        <span :key="hud.isTestMode ? 'test' : hud.statusColor" class="hud-status-text">
          {{ hud.isTestMode ? '🔴 盲测考核中...' : hud.status }}
        </span>
      </div>

      <!-- 右上：实际 / 有效计时（考核模式仅显示盲测计时，保持中性色） -->
      <div class="hud hud-timer" :class="{ 'hud-hidden': !hud.show }">
        <template v-if="hud.isTestMode">
          <span class="hud-timer-label">盲测计时</span>
          <span :key="hud.actualTime" class="hud-timer-value">{{ hud.actualTime }}</span>
        </template>
        <template v-else>
          <span class="hud-timer-item">
            <span class="hud-timer-label">实际</span>
            <span :key="hud.actualTime" class="hud-timer-value">{{ hud.actualTime }}</span>
          </span>
          <span class="hud-timer-sep" aria-hidden="true"></span>
          <span class="hud-timer-item">
            <span class="hud-timer-label">有效</span>
            <span :key="hud.effectiveTime" class="hud-timer-value" :class="{ 'is-ok': hud.isPoseStandard }">{{ hud.effectiveTime }}</span>
          </span>
        </template>
      </div>
    </template>

    <!-- 空状态：摄像头未启动（图标 + 标题 + 说明，与「启动视觉系统」按钮形成层级） -->
    <div v-if="!running && !loading" class="cam-empty">
      <div class="cam-empty-ic">📷</div>
      <div class="cam-empty-title">摄像头已关闭</div>
      <div class="cam-empty-desc">点击「启动视觉系统」，开始你的拉伸追踪</div>
    </div>

    <!-- 系统状态徽标（右下角，不遮挡左上训练建议 / 右上计时） -->
    <div v-if="loading" class="cam-chip chip-loading">
      <span class="cam-dot"></span><span>正在连接…</span>
    </div>
    <div v-else-if="running" class="cam-chip chip-live">
      <span class="cam-dot"></span><span>实时追踪中</span>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onUnmounted } from 'vue';

// 视觉引擎（MediaPipe 实时绘制/识别）仍由父级 App.vue 统一编排，
// 本组件仅承载画面 DOM 并把元素 ref 暴露给父级使用；running/loading 仅用于外观状态指示。
const props = defineProps({
  running: Boolean,
  loading: Boolean,
  // O5 摄像头画面宽高比（父级随实际视频自适应传入，默认 4:3 与 CSS 兜底一致）
  boxAspect: { type: String, default: '1.3333' },
  // 弹幕触发：{ fire, text } —— fire 每次递增表示触发一次，text 为弹幕文案
  danmaku: { type: Object, default: null },
  // 顶部 HUD：{ status, statusColor, actualTime, effectiveTime, isPoseStandard, isTestMode, show }
  hud: { type: Object, default: null }
});

const videoEl = ref(null);
const canvasEl = ref(null);
const containerEl = ref(null);
const danmakuEl = ref(null);

defineExpose({ videoEl, canvasEl });

// ================= 弹幕动画（DOM 合成层，与 MediaPipe 主循环解耦） =================
// 用 Web Animations API 只做 transform + opacity 的合成器动画：不触发 layout/reflow、
// 不占用 onResults 主线程，因此不会影响 MediaPipe 实时姿态识别与摄像头帧率。
// 每次 30 秒触发只驱动这一个元素一次，动画 4 秒后自终止，无元素/定时器累积。
let danmakuAnimation = null;

const cancelDanmaku = () => {
  if (danmakuAnimation) {
    danmakuAnimation.cancel();
    danmakuAnimation = null;
  }
};

const showDanmaku = (text) => {
  const el = danmakuEl.value;
  const box = containerEl.value;
  if (!el || !box) return;
  cancelDanmaku();
  el.textContent = text;
  // 动画期间提示浏览器为该元素建合成层；结束后清除，避免常驻额外图层
  el.style.willChange = 'transform, opacity';
  // 一次性测量（仅触发瞬间，非逐帧）：容器宽度 + 文案宽度 + 两侧留白 = 完整横穿距离
  const travel = Math.max(box.clientWidth, 1) + el.offsetWidth + 60;
  danmakuAnimation = el.animate(
    [
      { transform: 'translateX(0)', opacity: 0, offset: 0 },
      { transform: 'translateX(0)', opacity: 1, offset: 0.02 },
      { transform: `translateX(${-travel}px)`, opacity: 1, offset: 0.98 },
      { transform: `translateX(${-travel}px)`, opacity: 0, offset: 1 }
    ],
    { duration: 4000, easing: 'linear' }
  );
  danmakuAnimation.onfinish = danmakuAnimation.oncancel = () => {
    el.style.willChange = '';
    danmakuAnimation = null;
  };
};

// 每次 fire 递增（每满 30 秒一次）触发弹幕；初始值 0 不触发
watch(() => props.danmaku?.fire, (fire, oldFire) => {
  if (fire == null || oldFire == null || fire === oldFire) return;
  if (!props.danmaku?.text) return;
  showDanmaku(props.danmaku.text);
});

// 摄像头停止或组件卸载时立刻终止动画，避免残留图层与后续开销
watch(() => props.running, (running) => { if (!running) cancelDanmaku(); });
onUnmounted(cancelDanmaku);
</script>

<style scoped>
/* ================= 智能缩放的视频框 (视觉焦点) ================= */
.camera-container {
  position: relative;
  height: 85%;
  max-width: 100%;
  max-height: 100%;
  aspect-ratio: 4 / 3;
  background-color: #0b1220;
  border-radius: var(--radius-lg);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: var(--shadow-lg);
  margin: 0;
  transition: box-shadow .35s var(--ease), border-color .35s var(--ease);
}
.camera-container.is-running {
  border-color: rgba(16, 185, 129, .34);
  box-shadow: 0 10px 24px rgba(15, 23, 42, .16), 0 0 0 1px rgba(16, 185, 129, .26), 0 0 46px rgba(16, 185, 129, .10);
}
.camera-container.is-loading {
  border-color: rgba(37, 99, 235, .30);
  box-shadow: 0 10px 24px rgba(15, 23, 42, .16), 0 0 0 1px rgba(37, 99, 235, .24), 0 0 40px rgba(37, 99, 235, .10);
}

.input_video {
  /* 隐形占位视频：必须保持渲染（不能 display:none），否则浏览器会暂停解码管线，
     合盖恢复后画面将无法继续刷新。 */
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  pointer-events: none;
}

.output_canvas {
  width: 100% !important;
  height: 100% !important;
  position: absolute;
  left: 0;
  top: 0;
  transform: scaleX(-1);
  object-fit: cover;
}

/* ---------- 弹幕庆祝（DOM 合成层） ---------- */
.danmaku {
  position: absolute;
  left: 100%;   /* 起始位：容器右缘外（文案完全位于画面右侧之外） */
  top: 15%;
  z-index: 5;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 45px;
  font-weight: 700;
  color: #FFCC00;
  white-space: nowrap;
  letter-spacing: 0.01em;
  /* 静态 text-shadow 只在图层创建时计算一次，替代原 canvas shadowBlur 的逐帧模糊开销 */
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.85);
  opacity: 0;   /* 未动画时不可见（动画期间由 WAAPI 驱动 opacity） */
  pointer-events: none;
  user-select: none;
}

/* ---------- 顶部 HUD（DOM 合成层，Apple 轻玻璃态） ----------
   半透明 + 轻 blur + 细边框/柔和阴影，避免实心标签感；
   全部用 opacity / transform / color 过渡，不触发 layout/reflow。 */
.hud {
  position: absolute;
  top: 12px;
  z-index: 7;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 12px;
  background: rgba(13, 20, 33, 0.36);
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.09);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
  color: rgba(241, 245, 249, 0.92);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  line-height: 1;
  pointer-events: none;
  user-select: none;
  transition: opacity .28s ease, transform .28s ease;
}

/* 人像出框时 HUD 淡出上移（与原画布「出框即隐藏」行为一致，但过渡更柔和） */
.hud-hidden {
  opacity: 0;
  transform: translateY(-4px);
}

/* ---- 左上：动作评分 / 实时训练建议 ---- */
.hud-status {
  left: 12px;
  max-width: 66%;
}
.hud-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
  background: #888;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.05);
  transition: background-color .25s ease;
}
.hud-status-text {
  font-size: 17px;
  font-weight: 500;
  letter-spacing: 0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  animation: hud-status-in .22s ease-out both;
}
@keyframes hud-status-in {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ---- 右上：实际 / 有效计时 ---- */
.hud-timer {
  right: 12px;
  justify-content: flex-end;
}
.hud-timer-item {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
}
.hud-timer-label {
  font-size: 13px;
  font-weight: 500;
  color: rgba(148, 163, 184, 0.9);
  letter-spacing: 0.03em;
}
.hud-timer-value {
  font-size: 19px;
  font-weight: 600;
  font-variant-numeric: tabular-nums; /* 等宽数字：每秒跳动不产生横向抖动 */
  letter-spacing: 0.02em;
  color: rgba(248, 250, 252, 0.95);
  transition: color .25s ease;
  animation: hud-timer-tick .14s ease-out both; /* 每秒轻微淡入，数字变化更自然 */
}
.hud-timer-value.is-ok { color: #34C759; }
.hud-timer-sep {
  width: 1px;
  height: 14px;
  background: rgba(255, 255, 255, 0.12);
  margin: 0 2px;
}
@keyframes hud-timer-tick {
  from { opacity: .5; }
  to { opacity: 1; }
}

/* ---------- 空状态（摄像头未启动） ---------- */
.cam-empty {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
  padding: 20px;
  pointer-events: none;
  background:
    radial-gradient(560px 400px at 50% 42%, rgba(37, 99, 235, 0.10), transparent 62%),
    linear-gradient(180deg, rgba(11, 18, 32, 0) 0%, rgba(11, 18, 32, 0) 60%, rgba(11, 18, 32, .5) 100%);
  animation: cam-empty-in .5s var(--ease) both;
}
.cam-empty-ic { font-size: 46px; line-height: 1; opacity: .95; filter: drop-shadow(0 6px 14px rgba(0, 0, 0, .35)); }
.cam-empty-title { font-size: 19px; font-weight: 700; color: #f8fafc; letter-spacing: .01em; }
.cam-empty-desc { font-size: 13.5px; color: #94a3b8; max-width: 320px; line-height: 1.55; }

@keyframes cam-empty-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ---------- 系统状态徽标（右下角，视觉优先级低于训练建议） ---------- */
.cam-chip {
  position: absolute;
  bottom: 16px;
  right: 16px;
  z-index: 6;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  background: rgba(15, 23, 42, .55);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, .14);
  pointer-events: none;
}
.cam-dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.chip-live { color: #d1fae5; }
.chip-live .cam-dot {
  background: var(--accent);
  animation: cam-breathe 2.4s var(--ease) infinite;
}
.chip-loading { color: #dbeafe; }
.chip-loading .cam-dot {
  border: 2px solid rgba(37, 99, 235, .28);
  border-top-color: var(--primary);
  background: transparent;
  animation: cam-spin .85s linear infinite;
}

/* 轻微呼吸：克制、低打扰 */
@keyframes cam-breathe {
  0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
  50% { opacity: .75; box-shadow: 0 0 0 5px rgba(16, 185, 129, 0); }
}
@keyframes cam-spin { to { transform: rotate(360deg); } }

@media (max-width: 900px) {
  /* 核心魔法 2：让相机框按手机屏幕比例自动缩放，绝不超出屏幕 */
  .camera-container {
    width: 100%;
    height: auto;
    aspect-ratio: 4 / 3;
    margin: 0 auto;
    border-radius: var(--radius-md);
  }
  .cam-chip { bottom: 12px; right: 12px; }
}
</style>
