// 待保存报告只存本机；按记录 ID 分开存放，避免不同页面互相覆盖。
const PREFIX = 'stretch:pending-report:v1:';
export function storeDraft(record) {
  localStorage.setItem(PREFIX + record.id, JSON.stringify(record));
}
export function removeDraft(id) {
  localStorage.removeItem(PREFIX + id);
}
export function readDrafts(nickname) {
  const drafts = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    // 无法解析的本机内容保留，不能影响其他报告恢复。
    try {
      const record = JSON.parse(localStorage.getItem(key));
      if (record && Number.isSafeInteger(record.id) && record.id > 0 && key === PREFIX + record.id
          && record.nickname === nickname && typeof record.poseName === 'string'
          && ['训练模式', '考核模式'].includes(record.mode)
          && typeof record.actualTime === 'string' && typeof record.effectiveTime === 'string'
          && Number.isFinite(record.score)) drafts.push(record);
    } catch { /* 保留无法识别的草稿，不擅自删除 */ }
  }
  return drafts.sort((a, b) => a.id - b.id);
}
