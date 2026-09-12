<template>
  <!-- 视觉系统启动界面：纯视觉层，不触碰 WebGL / MediaPipe 初始化逻辑 -->
  <div class="vision-boot" :class="{ leaving }" role="presentation">

    <!-- 背景动态：极淡漂移光晕 + 精密网格 + 极轻微噪点 -->
    <div class="vb-aura vb-aura-blue" aria-hidden="true"></div>
    <div class="vb-aura vb-aura-green" aria-hidden="true"></div>
    <div class="vb-grid" aria-hidden="true"></div>
    <div class="vb-noise" aria-hidden="true"></div>

    <!-- 顶部极简品牌 -->
    <div class="vb-brand">
      <span class="vb-brand-dot" aria-hidden="true"></span>
      <span class="vb-brand-name">姿态识别系统</span>
      <span class="vb-brand-tag">本地运算 · Local</span>
    </div>

    <!-- 中央视觉主体：人体骨架（关键点依次出现 → 连线依次生成 → 轻微呼吸） -->
    <div class="vb-stage">
      <svg class="vb-svg" viewBox="0 0 240 380" role="img" aria-label="人体姿态骨架正在建立">
        <defs>
          <!-- 关键：必须用 userSpaceOnUse。objectBoundingBox 渐变在“纯水平线”（零高 bbox）上
               不渲染（Chrome 行为），会导致 11-12 / 23-24 / 29-31 / 30-32 横线不可见；
               userSpaceOnUse 让整幅骨架从左上蓝渐变到右下绿，任意方向的线都正常绘制 -->
          <linearGradient id="vbLine" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="240" y2="380">
            <stop offset="0%" stop-color="#2563eb" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#10b981" stop-opacity="0.92"/>
          </linearGradient>
          <radialGradient id="vbScan" cx="50%" cy="0%" r="95%">
            <stop offset="0%" stop-color="rgba(37, 99, 235, 0.16)"/>
            <stop offset="100%" stop-color="rgba(37, 99, 235, 0)"/>
          </radialGradient>
          <clipPath id="vbFig">
            <rect x="28" y="34" width="184" height="262" rx="16"/>
          </clipPath>
        </defs>

        <!-- 动态扫描线：骨架成形后缓慢扫过，带柔和光晕，仅限定在图内 -->
        <g class="vb-scan" clip-path="url(#vbFig)" :class="{ on: revealed >= 8 }">
          <g class="vb-scan-inner">
            <rect class="vb-scan-glow" x="28" y="-12" width="184" height="120" fill="url(#vbScan)"/>
            <line class="vb-scan-line vb-scan-glowline" x1="28" y1="0" x2="212" y2="0"/>
            <line class="vb-scan-line" x1="28" y1="0" x2="212" y2="0"/>
          </g>
        </g>

        <!-- 连线：按顺序依次绘制生成 -->
        <g class="vb-lines">
          <line v-for="(c, i) in lines" :key="'l' + i"
                class="vb-line" :class="{ on: i < revealed }"
                :x1="joints[c[0]][0]" :y1="joints[c[0]][1]"
                :x2="joints[c[1]][0]" :y2="joints[c[1]][1]"
                pathLength="100" />
        </g>

        <!-- 关键点：随连线出现，出现后非常轻微的呼吸 -->
        <g class="vb-dots">
          <g v-for="(j, i) in joints" :key="'d' + i"
             class="vb-dot" :class="{ on: dotsOn.has(i) }" :style="{ '--i': i }">
            <circle :cx="j[0]" :cy="j[1]" r="2.4" />
          </g>
        </g>
      </svg>
    </div>

    <!-- 极简状态文字 + 动态指示器 -->
    <div class="vb-status">
      <p class="vb-status-main">{{ mainText }}</p>
      <p class="vb-status-sub">{{ subText }}</p>
      <div class="vb-dotrow" role="status" aria-label="系统加载中">
        <span v-for="n in 4" :key="n" class="vb-dotitem" :style="{ '--i': n - 1 }">
          <span class="vb-dotcore"></span>
        </span>
      </div>
    </div>

    <!-- 进入系统 -->
    <button class="landing-btn vb-enter" :class="{ ready: dots >= 4 }" @click="$emit('enter')">进入系统</button>
    <p class="vb-hint">摄像头画面仅在本地内存处理 · 刷新即销毁</p>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';

defineProps({ leaving: Boolean });
defineEmits(['enter']);

// ================= 骨架数据 =================
// 33 个关键点坐标（viewBox 0 0 240 380，正面自然站姿），
// 与 MediaPipe Pose 标准 33 landmark 完全一致（index 0~32），不含任何额外装饰点。
// 腿部采用轻微「外八」自然站姿：膝盖略向外偏、脚尖略向外打开，双脚间距 > 双膝间距。
const JOINTS = [
  [120, 56], [112, 50], [107, 49], [102, 48], [128, 50], [133, 49], [138, 48], [95, 54], [145, 54], // 0-8 头/眼/耳
  [114, 66], [126, 66],                                                              // 9-10 嘴
  [86, 92], [154, 92],                                                               // 11-12 肩（肩膀横线）
  [60, 128], [180, 128],                                                             // 13-14 肘
  [50, 168], [190, 168],                                                             // 15-16 腕
  [45, 179], [195, 179], [52, 174], [188, 174], [57, 170], [183, 170],                // 17-22 手
  [94, 156], [146, 156],                                                             // 23-24 髋（骨盆横线）
  [89, 213], [151, 213],                                                             // 25-26 膝（相对髋-踝连线略向外偏，自然外八）
  [98, 273], [142, 273],                                                             // 27-28 踝
  [100, 287], [140, 287], [82, 287], [158, 287]                                      // 29-32 足（29-31、30-32 为左右足弓横线，脚尖朝外）
];

// ================= 视觉连线 =================
// 明确的视觉连接列表：与 MediaPipe 官方 POSE_CONNECTIONS 完全一致（35 条），
// 不依赖运行时读取、不经过任何过滤，确保 11-12 / 23-24 / 29-31 / 30-32 必定绘制。
// 顺序即组装顺序：躯干核心 → 头部 → 双腿（含足弓线） → 双臂。
const VISUAL_LINES = [
  // 躯干核心（肩膀横线 → 骨盆横线 → 躯干侧线）
  [11, 12], [23, 24], [11, 23], [12, 24],
  // 头部
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8], [9, 10],
  // 左腿（含足弓 29-31）
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  // 右腿（含足弓 30-32）
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
  // 左臂
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  // 右臂
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20]
];

const joints = JOINTS;
const lines = ref(VISUAL_LINES);
const revealed = ref(0);
const dotsOn = ref(new Set());

// 状态文字 / 指示器
const mainText = ref('正在建立视觉模型');
const subText = ref('校准骨骼关键点');
const dots = ref(1);

let revealTimer = null;
let stepTimers = [];

onMounted(() => {
  // 连线依次生成（每 40ms 一条，~1.5s 完成），关键点随连线出现
  revealTimer = setInterval(() => {
    if (revealed.value >= lines.value.length) {
      clearInterval(revealTimer);
      revealTimer = null;
      return;
    }
    revealed.value += 1;
    const c = lines.value[revealed.value - 1];
    dotsOn.value = new Set([...dotsOn.value, c[0], c[1]]);
  }, 40);

  // 状态文字与指示器缓慢推进（只影响文案与圆点，绝不阻塞任何初始化）
  const steps = [
    { at: 0,    main: '正在建立视觉模型', sub: '校准骨骼关键点',   dots: 1 },
    { at: 900,  main: '正在建立视觉模型', sub: '构建姿态骨架',     dots: 2 },
    { at: 1700, main: '正在建立视觉模型', sub: '准备姿态识别系统', dots: 3 },
    { at: 2600, main: '视觉模型已就绪',   sub: '姿态识别系统就绪', dots: 4 }
  ];
  steps.forEach(s => {
    stepTimers.push(setTimeout(() => {
      mainText.value = s.main;
      subText.value = s.sub;
      dots.value = s.dots;
    }, s.at));
  });
});

onUnmounted(() => {
  if (revealTimer) clearInterval(revealTimer);
  stepTimers.forEach(t => clearTimeout(t));
});
</script>

<style scoped>
.vision-boot {
  position: relative;
  width: 100%;
  min-height: 100vh;
  box-sizing: border-box;
  padding: clamp(28px, 6vh, 56px) 24px 36px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(18px, 3.2vh, 30px);
  text-align: center;
  color: var(--text-1);
  font-family: var(--font);
  overflow: hidden;
}

/* 退出过渡：光晕减弱 + 骨架收缩淡出 + 文案上浮淡出（App 端随后淡出整个落地层） */
.leaving .vb-aura, .leaving .vb-grid, .leaving .vb-noise { opacity: 0; }
.leaving .vb-stage { transform: scale(.93) translateY(10px); opacity: 0; }
.leaving .vb-stage::before { animation: none; opacity: 0; }
.leaving .vb-brand, .leaving .vb-status, .leaving .vb-enter, .leaving .vb-hint {
  animation: none; opacity: 0; transform: translateY(6px);
}

/* ---------- 背景：环境光晕 ---------- */
.vb-aura {
  position: fixed; border-radius: 50%; filter: blur(72px);
  opacity: .55; pointer-events: none; will-change: transform;
  transition: opacity .55s var(--ease);
}
.vb-aura-blue {
  top: -20%; left: -14%; width: 46vw; height: 46vw;
  background: radial-gradient(circle, rgba(37, 99, 235, .20), transparent 64%);
  animation: vb-drift-a 27s ease-in-out infinite;
}
.vb-aura-green {
  bottom: -22%; right: -14%; width: 42vw; height: 42vw;
  background: radial-gradient(circle, rgba(16, 185, 129, .18), transparent 64%);
  animation: vb-drift-b 32s ease-in-out infinite;
}
@keyframes vb-drift-a { 0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(34px, 30px, 0); } }
@keyframes vb-drift-b { 0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(-30px, -34px, 0); } }

/* ---------- 背景：精密网格（径向遮罩，中心微微可见、四角隐没） ---------- */
.vb-grid {
  position: fixed; inset: 0; pointer-events: none;
  background-image:
    repeating-linear-gradient(0deg, rgba(37, 99, 235, .05) 0 1px, transparent 1px 52px),
    repeating-linear-gradient(90deg, rgba(16, 185, 129, .035) 0 1px, transparent 1px 52px);
  -webkit-mask-image: radial-gradient(ellipse 70% 62% at 50% 46%, #000 30%, transparent 78%);
  mask-image: radial-gradient(ellipse 70% 62% at 50% 46%, #000 30%, transparent 78%);
  opacity: .5; transition: opacity .55s var(--ease);
}

/* ---------- 背景：极轻微噪点 ---------- */
.vb-noise {
  position: fixed; inset: 0; pointer-events: none; opacity: 1;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)' opacity='0.045'/></svg>");
  transition: opacity .55s var(--ease);
}

/* ---------- 品牌 ---------- */
.vb-brand {
  display: inline-flex; align-items: center; gap: 10px;
  font-size: 13px; letter-spacing: .04em; color: var(--text-3);
  animation: vb-up .8s var(--ease) both;
  transition: opacity .55s var(--ease), transform .55s var(--ease);
}
.vb-brand-dot {
  width: 7px; height: 7px; border-radius: 50%; background: var(--primary);
  animation: vb-pulse-dot 2.6s ease-in-out infinite;
}
.vb-brand-name { font-weight: 600; color: var(--text-2); }
.vb-brand-tag {
  font-size: 11px; color: var(--text-3);
  border: 1px solid var(--border); border-radius: 999px;
  padding: 2px 10px; background: rgba(255, 255, 255, .55);
}
@keyframes vb-pulse-dot {
  0%, 100% { box-shadow: 0 0 0 0 rgba(37, 99, 235, .30); }
  50% { box-shadow: 0 0 0 6px rgba(37, 99, 235, 0); }
}

/* ---------- 中央骨架舞台 ---------- */
.vb-stage {
  position: relative; width: min(300px, 62vw);
  transition: transform .6s var(--ease), opacity .6s var(--ease);
  will-change: transform;
}
.vb-stage::before {
  content: ''; position: absolute; inset: -8% -14%; pointer-events: none;
  background:
    radial-gradient(ellipse 58% 52% at 50% 46%, rgba(37, 99, 235, .07), transparent 70%),
    radial-gradient(ellipse 46% 44% at 52% 50%, rgba(16, 185, 129, .05), transparent 70%);
  animation: vb-stage-glow 7s ease-in-out infinite;
}
@keyframes vb-stage-glow { 0%, 100% { opacity: .55; transform: scale(1); } 50% { opacity: 1; transform: scale(1.05); } }
.vb-svg { display: block; width: 100%; height: auto; }

/* 连线：按顺序依次“绘制”出现 */
.vb-lines .vb-line {
  fill: none; stroke: url(#vbLine); stroke-width: 1.7; stroke-linecap: round;
  stroke-dasharray: 100; stroke-dashoffset: 100;
  opacity: 0;
  transition: opacity .25s ease, stroke-dashoffset .34s var(--ease);
}
.vb-lines .vb-line.on { opacity: 1; stroke-dashoffset: 0; }

/* 关键点：出现后轻微呼吸 */
.vb-dot { opacity: 0; transition: opacity .3s ease; }
.vb-dot.on { opacity: 1; }
.vb-dot circle {
  fill: #2563eb;
  filter: drop-shadow(0 1px 2px rgba(37, 99, 235, .35));
  transform-box: fill-box; transform-origin: center;
}
.vb-dot.on circle {
  animation: vb-breathe 3.6s ease-in-out infinite;
  animation-delay: calc(var(--i) * -0.4s);
}
@keyframes vb-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.22); } }

/* 扫描线：缓慢经过，柔和光晕，循环周期长 */
.vb-scan { opacity: 0; transition: opacity 1s var(--ease); }
.vb-scan.on { opacity: 1; }
.vb-scan-inner { will-change: transform; }
.vb-scan.on .vb-scan-inner { animation: vb-scan-move 8.5s cubic-bezier(.45, 0, .55, 1) infinite; }
.vb-scan-line { stroke: rgba(37, 99, 235, .4); stroke-width: 2; }
.vb-scan-glowline { stroke: rgba(16, 185, 129, .14); stroke-width: 9; }
.vb-scan-glow { opacity: .55; }
@keyframes vb-scan-move {
  0% { transform: translateY(-14px); opacity: 0; }
  10% { opacity: 1; }
  88% { opacity: 1; }
  100% { transform: translateY(252px); opacity: 0; }
}

/* ---------- 状态文字与指示器 ---------- */
.vb-status { animation: vb-up .9s var(--ease) .15s both; transition: opacity .55s var(--ease), transform .55s var(--ease); }
.vb-status-main { margin: 0; font-size: clamp(17px, 2.4vw, 20px); font-weight: 650; color: var(--text-1); letter-spacing: .01em; }
.vb-status-sub { margin: 8px 0 0; font-size: 13.5px; color: var(--text-2); }
.vb-dotrow { display: flex; justify-content: center; gap: 12px; margin-top: 18px; }
/* 循环加载指示器：默认点浅灰蓝，激活点变蓝绿并带微光，逐点填充 → 逐点消散，持续循环。
   4 个点共用同一段动画、按 --i * 0.4s（周期/7）依次错峰，形成无空窗的连续流动；
   仅纯视觉层，不依赖任何 JS 计时器，也不阻塞初始化。 */
.vb-dotitem {
  position: relative;
  width: 8px; height: 8px; border-radius: 50%;
  background: #dde4f0;                                   /* 默认态：浅灰蓝 */
  border: 1px solid rgba(15, 23, 42, .06);
}
.vb-dotcore {
  position: absolute; inset: -1px; border-radius: 50%;
  background: linear-gradient(135deg, #2563eb, #10b981);
  box-shadow: 0 0 8px rgba(37, 99, 235, .40);
  opacity: 0;
  animation: vb-dot-cycle 2.8s linear infinite;
  animation-delay: calc(var(--i) * 0.4s);               /* 每点错峰 = 周期 / 7 */
}
@keyframes vb-dot-cycle {
  0%   { opacity: 0; }
  5%   { opacity: 1; }
  53%  { opacity: 1; }
  60%  { opacity: 0; }
  100% { opacity: 0; }
}

/* ---------- 进入按钮 ---------- */
.vb-enter {
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--primary); color: #fff;
  border: none; padding: 13px 38px; font-size: 16px; font-weight: 650;
  border-radius: 999px; cursor: pointer;
  box-shadow: 0 10px 26px var(--primary-ring);
  transition: transform .18s var(--ease), box-shadow .18s var(--ease), background-color .18s var(--ease), opacity .55s var(--ease);
  animation: vb-up .9s var(--ease) .25s both;
}
.vb-enter:hover { background: var(--primary-hover); transform: translateY(-2px); box-shadow: 0 14px 34px rgba(37, 99, 235, .30); }
.vb-enter:active { transform: translateY(0) scale(.98); }
.vb-enter.ready { animation: vb-up .9s var(--ease) .25s both, vb-ready 3s ease-in-out 1.4s infinite; }
@keyframes vb-ready {
  0%, 100% { box-shadow: 0 10px 26px var(--primary-ring); }
  50% { box-shadow: 0 10px 30px rgba(37, 99, 235, .40); }
}

.vb-hint { margin: 0; font-size: 12px; color: var(--text-3); animation: vb-up .9s var(--ease) .35s both; transition: opacity .55s var(--ease), transform .55s var(--ease); }

@keyframes vb-up {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 尊重系统减弱动态偏好：静止氛围动画全部关闭，界面仍完整可读 */
@media (prefers-reduced-motion: reduce) {
  .vb-aura, .vb-grid, .vb-stage::before, .vb-scan.on .vb-scan-inner,
  .vb-dot.on circle, .vb-brand-dot, .vb-enter.ready, .vb-dotcore { animation: none; }
}
</style>
