// ================= 时间工具 =================
// 从 App.vue 原内联逻辑原样迁移。

/** 秒 → "MM:SS"（补零） */
export function formatTime(sec) {
  let m = Math.floor(sec / 60).toString().padStart(2, '0');
  let s = (sec % 60).toString().padStart(2, '0');
  return m + ":" + s;
}

/** "MM:SS" → 秒（ECharts 看板计算时长用） */
export function timeToSeconds(timeStr) {
  const [m, s] = timeStr.split(':').map(Number);
  return m * 60 + s;
}
