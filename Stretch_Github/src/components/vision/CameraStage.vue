<template>
  <section class="vision-panel" aria-label="摄像头训练舞台">
    <div class="stage-toolbar">
      <span class="stage-source"><AppIcon name="camera"/>实时画面</span>
      <span class="stage-status"><i :class="{ live: visionStatus.phase === 'running', connecting: ['connecting', 'preparing'].includes(visionStatus.phase) }"></i>{{ visionStatus.label }}</span>
    </div>
    <div ref="containerEl" class="camera-container" :class="{ 'is-running': running, 'has-error': errorMessage }">
      <video ref="videoEl" class="input_video" width="1280" height="960" autoplay muted playsinline webkit-playsinline></video>
      <canvas ref="canvasEl" class="output_canvas" width="1280" height="960" role="img" aria-label="摄像头镜像画面"></canvas>
      <div v-show="danmakuEnabled && !hud?.isTestMode" ref="danmakuEl" class="danmaku" aria-hidden="true"></div>
      <div v-if="!running || visionStatus.phase === 'preparing'" class="cam-empty">
        <PoseFigure/>
        <span class="frame-corner corner-tl"></span><span class="frame-corner corner-tr"></span><span class="frame-corner corner-bl"></span><span class="frame-corner corner-br"></span>
        <div class="cam-empty-copy">
          <p class="stage-eyebrow">{{ visionStatus.phase === 'idle' ? '准备好，让身体舒展开' : visionStatus.label }}</p>
          <h2>{{ visionStatus.phase === 'idle' ? '你的训练，从这里开始' : visionStatus.timeNote }}</h2>
          <p>{{ visionStatus.description }}</p>
        </div>
      </div>
      <div v-if="visionStatus.phase === 'running'" class="stage-live-tag"><i></i>{{ hud?.isTestMode ? '考核记录中' : '实时姿态追踪' }}</div>
      <div v-else-if="running" class="stage-wait-tag">{{ visionStatus.label }} · {{ visionStatus.timeNote }}</div>
      <span class="stage-local"><AppIcon name="shield"/>视频仅在本地处理</span>
    </div>
    <div v-if="errorMessage" class="camera-error" role="alert"><AppIcon name="alert"/><div><strong>{{ visionStatus.phase === 'paused' ? '识别暂时中断' : visionStatus.phase === 'preparing' ? '识别画面尚未就绪' : '暂时无法开始识别' }}</strong><p>{{ errorMessage }}</p></div></div>
    <div class="feedback-strip" :class="{ 'exam-feedback': hud?.isTestMode }">
      <div class="feedback-status">
        <span class="feedback-label">{{ hud?.isTestMode ? '考核状态' : '动作反馈' }}</span>
        <strong :class="{ 'feedback-good': running && hud?.isPoseStandard && !hud?.isTestMode }">{{ feedbackText }}</strong>
        <p>{{ visionStatus.phase !== 'running' ? visionStatus.timeNote : hud?.isTestMode ? '评分在后台记录，结束后查看报告。' : '仅可见关节参与评分，盲区不计为零分。' }}</p>
      </div>
      <div v-if="!hud?.isTestMode" class="timer-item score-item"><span class="feedback-label">姿态得分</span><strong>{{ running && hud?.show ? (hud?.score ?? '—') : '—' }}</strong></div>
      <div class="timer-item"><span class="feedback-label">实际时长</span><strong>{{ hud?.actualTime || '00:00' }}</strong></div>
      <div v-if="!hud?.isTestMode" class="timer-item effective-timer"><span class="feedback-label">有效时长</span><strong>{{ hud?.effectiveTime || '00:00' }}</strong></div>
    </div>
  </section>
</template>
<script setup>
import { ref, watch, onUnmounted, computed } from 'vue';
import AppIcon from '../ui/AppIcon.vue';
import PoseFigure from '../ui/MediaPipePoseFigure.vue';
const props = defineProps({ running: Boolean, loading: Boolean, visionStatus: { type: Object, default: () => ({ phase: 'idle', label: '摄像头未开启', description: '选择动作和模式，然后开始。', timeNote: '计时未开始' }) }, boxAspect: { type: String, default: '1.3333' }, danmaku: { type: Object, default: null }, danmakuEnabled: { type: Boolean, default: true }, hud: { type: Object, default: null }, errorMessage: String });
const videoEl = ref(null), canvasEl = ref(null), containerEl = ref(null), danmakuEl = ref(null);
defineExpose({ videoEl, canvasEl });
const feedbackText = computed(() => {
  if (props.visionStatus.phase !== 'running') return props.visionStatus.phase === 'idle' ? (props.hud?.isTestMode ? '等待开始考核' : '等待开始训练') : props.visionStatus.label;
  if (props.hud?.isTestMode) return props.running ? '正在记录本次考核' : '等待开始考核';
  if (props.loading) return '正在连接摄像头';
  if (!props.running) return '等待开始训练';
  if (!props.hud?.show) return '尚未识别到完整姿态';
  return (props.hud.status || '正在识别').replace(/[✅❌⚠️]/gu, '').replace('纠正:', '').trim();
});
// 庆祝提示仍由低频事件触发，不进入逐帧绘制流程。
let danmakuAnimation = null;
const cancelDanmaku = () => { danmakuAnimation?.cancel(); danmakuAnimation = null; };
const showDanmaku = (text) => {
  const el = danmakuEl.value, box = containerEl.value;
  if (!el || !box || !props.danmakuEnabled || !props.running || props.loading || props.errorMessage || props.hud?.isTestMode) return;
  cancelDanmaku();
  el.textContent = text;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const travel = Math.max(box.clientWidth, 1) + el.offsetWidth + 60;
  danmakuAnimation = el.animate([{ transform: 'translateX(0)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1, offset: .05 }, { transform: 'translateX(' + (-travel) + 'px)', opacity: 1, offset: .95 }, { transform: 'translateX(' + (-travel) + 'px)', opacity: 0 }], { duration: 4000, easing: 'linear' });
  danmakuAnimation.onfinish = danmakuAnimation.oncancel = () => { danmakuAnimation = null; };
};
watch(() => props.danmaku?.fire, (fire, oldFire) => { if (fire != null && oldFire != null && fire !== oldFire && props.danmaku?.text) showDanmaku(props.danmaku.text); });
watch(() => [props.running, props.loading, props.errorMessage], ([running, loading, error]) => { if (!running || loading || error) cancelDanmaku(); });
watch(() => [props.danmakuEnabled, props.hud?.isTestMode], ([enabled, isTestMode]) => { if (!enabled || isTestMode) cancelDanmaku(); });
onUnmounted(cancelDanmaku);
</script>
<style scoped>
.vision-panel { overflow: hidden; border-radius: var(--radius-lg); border: 1px solid #364345; background: var(--stage); color: #eef4f2; min-width: 0; }
.stage-toolbar { display: flex; justify-content: space-between; align-items: center; padding: 15px 22px; border-bottom: 1px solid #3a4749; font-size: 12px; }.stage-source,.stage-status { display: flex; align-items: center; gap: 9px; }.stage-source { font-weight: 600; }.stage-source svg { width: 17px; }.stage-status { color: #b9c9c5; }.stage-status i { width: 6px; height: 6px; background: #96a7a2; border-radius: 50%; }.stage-status i.live { background: #80c4af; }.stage-status i.connecting { background: #b9d5ef; }
.camera-container { position: relative; width: 100%; height: clamp(300px, 52vh, 540px); overflow: hidden; background: var(--stage); }
.input_video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; opacity: 0; pointer-events: none; }
.output_canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; transform: scaleX(-1); }
.cam-empty { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px; text-align: center; }
.cam-empty .pose-figure { height: clamp(130px, 23vh, 235px); width: 235px; color: #89bfb2; margin-bottom: 16px; }
.cam-empty-copy h2 { color: #f1f5f4; font-weight: 600; font-size: clamp(20px, 2vw, 25px); letter-spacing: .02em; margin: 6px 0 9px; }.cam-empty-copy > p:last-child { color: #bbc9c6; font-size: 12px; max-width: 370px; line-height: 1.9; }.stage-eyebrow { color: #a7cabe; font-size: 11px; letter-spacing: .1em; }
.frame-corner { position: absolute; width: 20px; height: 20px; border-color: #536a63; border-style: solid; border-width: 0; }.corner-tl { top: 25px; left: 25px; border-top-width: 1px; border-left-width: 1px; }.corner-tr { top: 25px; right: 25px; border-top-width: 1px; border-right-width: 1px; }.corner-bl { bottom: 55px; left: 25px; border-bottom-width: 1px; border-left-width: 1px; }.corner-br { bottom: 55px; right: 25px; border-bottom-width: 1px; border-right-width: 1px; }
.stage-local { position: absolute; bottom: 14px; left: 22px; display: flex; align-items: center; gap: 6px; font-size: 10px; color: #b3c1bd; }.stage-local svg { width: 13px; height: 13px; }.stage-live-tag { position: absolute; top: 14px; left: 18px; background: #202b2d; border: 1px solid #60736c; border-radius: 5px; padding: 6px 9px; font-size: 11px; display: flex; align-items: center; gap: 7px; }.stage-live-tag i { width: 6px; height: 6px; background: #9eccbd; border-radius: 50%; }
.feedback-strip { display: grid; grid-template-columns: minmax(0, 1fr) 85px 115px 115px; border-top: 1px solid #3a4749; background: #263234; padding: 23px 22px; gap: 18px; }.feedback-label { display: block; font-size: 10px; color: #b4c4bf; margin-bottom: 8px; }.feedback-status strong { display: block; font-size: 15px; font-weight: 600; line-height: 1.6; overflow-wrap: anywhere; }.feedback-status p { color: #b4c4bf; font-size: 11px; margin-top: 5px; }.feedback-status strong.feedback-good { color: #a3dcc6; }.timer-item { padding-left: 18px; border-left: 1px solid #465554; }.timer-item strong { font-family: var(--font-data); font-size: 30px; font-weight: 400; line-height: 1.3; font-variant-numeric: tabular-nums; }.effective-timer strong { color: #a3dcc6; }.exam-feedback { grid-template-columns: minmax(0, 1fr) 150px; }
.camera-error { display: flex; gap: 10px; padding: 16px 22px; border-top: 1px solid #66563f; background: #3b352b; color: #f2d5a4; font-size: 12px; }.camera-error strong { font-weight: 600; }.camera-error p { margin-top: 4px; line-height: 1.7; }.camera-error svg { width: 17px; }
.danmaku { position: absolute; left: 100%; top: 14%; z-index: 5; font-size: 20px; font-weight: 600; color: #e1f1e9; background: #263234; padding: 8px 14px; border-radius: 6px; white-space: nowrap; opacity: 0; pointer-events: none; }
@media (max-width: 1100px) { .feedback-strip { grid-template-columns: repeat(3, 1fr); gap: 16px; padding: 18px; }.feedback-status { grid-column: 1 / -1; }.timer-item { padding-left: 12px; }.score-item { padding-left: 0; border-left: 0; }.timer-item strong { font-size: 25px; }.feedback-status strong { font-size: 13px; }.exam-feedback { grid-template-columns: minmax(0, 1fr) 90px; }.exam-feedback .feedback-status { grid-column: auto; } }
@media (max-width: 700px) { .stage-toolbar { padding: 13px 16px; font-size: 11px; }.camera-container { height: clamp(200px, 33dvh, 280px); }.cam-empty { padding: 18px; }.cam-empty .pose-figure { height: 135px; margin-bottom: 10px; }.cam-empty-copy h2 { font-size: 18px; }.cam-empty-copy > p:last-child { font-size: 11px; }.stage-eyebrow { font-size: 10px; }.frame-corner { width: 12px; height: 12px; }.corner-tl,.corner-tr { top: 16px; }.corner-tl,.corner-bl { left: 16px; }.corner-tr,.corner-br { right: 16px; }.feedback-strip { grid-template-columns: 1fr 1fr; gap: 18px; padding: 18px 16px; }.feedback-status { grid-column: 1 / -1; }.timer-item { border-left: 0; padding: 0; }.feedback-label { font-size: 11px; }.timer-item strong { font-size: 27px; }.exam-feedback .feedback-status { grid-column: auto; }.exam-feedback { grid-template-columns: minmax(0, 1fr) 90px; }.stage-local { font-size: 9px; left: 16px; } }
</style>
<style scoped>
.stage-wait-tag { position: absolute; top: 18px; left: 20px; padding: 6px 10px; border-radius: 5px; background: #263234; color: #e1d3ad; font-size: 12px; }
@media (max-width: 700px) { .stage-toolbar, .feedback-label, .cam-empty-copy > p:last-child, .stage-eyebrow { font-size: 12px; }.feedback-label { margin-bottom: 4px; }.cam-empty { padding-bottom: 42px; }.feedback-status p { font-size: 12px; }.stage-local { font-size: 11px; }.stage-wait-tag { left: 16px; top: 12px; }.timer-item strong { font-size: 24px; } }
</style>
<style scoped>
@media (max-width: 700px) { .camera-container:not(.is-running) { height: 210px; }.cam-empty .pose-figure { height: 50px; }.camera-container.has-error:not(.is-running) { height: 160px; }.has-error:not(.is-running) .pose-figure { display: none; }.feedback-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 12px 16px; gap: 10px 12px; }.feedback-status { grid-column: 1 / -1; }.timer-item strong { font-size: 25px; }.feedback-label { font-size: 12px; }.exam-feedback { grid-template-columns: minmax(0, 1fr) 85px; }.exam-feedback .feedback-status { grid-column: auto; } }
</style>
