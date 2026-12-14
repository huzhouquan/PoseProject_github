<template>
  <svg viewBox="0 0 260 300" fill="none" aria-hidden="true" class="pose-figure">
    <g class="figure-guides" stroke="currentColor" opacity=".18"><path d="M30 38h15M30 38v15m185-15h15v15M30 247v15h15m170 0h15v-15"/><path d="M42 150h176" stroke-dasharray="3 7"/></g>
    <ellipse cx="130" cy="42" rx="38" ry="30" stroke="currentColor" stroke-width="1.4" opacity=".5"/>
    <g class="pose-connections" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <line v-for="([from, to], index) in connections" :key="index" :x1="landmarks[from][0]" :y1="landmarks[from][1]" :x2="landmarks[to][0]" :y2="landmarks[to][1]"/>
    </g>
    <g class="pose-landmarks" fill="var(--stage, #202b2d)" stroke="currentColor" stroke-width="1.5">
      <circle v-for="([x, y], index) in landmarks" :key="index" :cx="x" :cy="y" :r="index < 11 ? 1.9 : 3.2"/>
    </g>
  </svg>
</template>

<script setup>
// 封面与摄像头待机区域共用的静态示意，不依赖识别引擎或摄像头。
// 按 MediaPipe 的 0–32 顺序排列，姿态与提供的标准示意图一致。
const landmarks = [
  [130, 41], // 鼻尖
  [121, 30], [115, 29], [109, 30], // 左眼内侧、中心、外侧
  [139, 30], [145, 29], [151, 30], // 右眼内侧、中心、外侧
  [105, 42], [156, 42], // 双耳
  [123, 54], [139, 54], // 双侧嘴角
  [92, 80], [169, 80], // 双肩
  [67, 106], [194, 106], // 双肘
  [42, 94], [220, 94], // 双腕
  [22, 94], [241, 94], // 小指
  [29, 76], [233, 76], // 食指
  [42, 81], [220, 81], // 拇指
  [104, 150], [156, 150], // 双髋
  [92, 196], [168, 196], // 双膝
  [104, 247], [156, 247], // 双踝
  [112, 259], [149, 259], // 脚跟
  [86, 263], [174, 263] // 脚尖
];

// 与 MediaPipe POSE_CONNECTIONS 一致，不添加虚构的颈部或鼻尖到肩部连线。
// 来源：https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/python/solutions/pose_connections.py
const connections = [
  [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5], [5, 6], [6, 8], [9, 10],
  [11, 12], [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28],
  [27, 29], [28, 30], [29, 31], [30, 32], [27, 31], [28, 32]
];
</script>
