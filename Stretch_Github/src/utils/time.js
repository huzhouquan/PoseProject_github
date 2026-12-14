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
  if (typeof timeStr !== 'string' || !/^\d+:[0-5]\d$/.test(timeStr)) return 0;
  const [m, s] = timeStr.split(':').map(Number);
  return m * 60 + s;
}

/** 新记录按开始时间，旧记录按时间戳 ID 的保存时间排序；不改写原记录。 */
export function recordTimestamp(record) {
  const started = typeof record.startedAt === 'string' ? Date.parse(record.startedAt) : NaN;
  if (Number.isFinite(started)) return started;
  const id = Number(record.id);
  return id >= 946684800000 && id < 4102444800000 ? id : 0;
}

export function recordDateKey(record) {
  const timestamp = recordTimestamp(record);
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** 含今天的最近若干自然日；用本机日历减天，避免跨月、跨年及夏令时偏移。 */
export function recentDateRange(days, today = new Date()) {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  from.setDate(from.getDate() - days + 1);
  const key = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { from: key(from), to: key(today) };
}

export function sortRecordsNewest(records) {
  return [...records].sort((a, b) => recordTimestamp(b) - recordTimestamp(a) || (Number(b.id) || 0) - (Number(a.id) || 0));
}

export function filterHistoryRecords(records, { pose = '', mode = '', from = '', to = '' } = {}) {
  return records.filter(record => {
    if (pose && record.poseName !== pose) return false;
    if (mode && (record.mode || '训练模式') !== mode) return false;
    if (!from && !to) return true;
    const day = recordDateKey(record);
    return !!day && (!from || day >= from) && (!to || day <= to);
  });
}

export function effectiveRatio(record) {
  const actual = timeToSeconds(record.actualTime);
  return actual > 0 ? (timeToSeconds(record.effectiveTime) / actual * 100).toFixed(1) + '%' : '—';
}
