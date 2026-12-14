// ================= 训练记录接口 =================
// 从 App.vue 原内联 fetch 逻辑迁移，统一封装 /api/history 相关请求。
import { requestJson } from './request.js';

/** 获取全部训练记录（后端返回数组，前端再按昵称过滤） */
export async function fetchHistoryRecords() {
  const records = await requestJson('/api/history');
  if (!Array.isArray(records) || records.some(record => !record || typeof record !== 'object')) throw new Error('训练记录格式无效');
  return records;
}

/** 保存一条训练记录（关闭视觉系统结算时调用） */
export async function createHistoryRecord(record) {
  return requestJson('/api/history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record)
  });
}

/** 删除单条记录 */
export async function deleteHistoryRecord(id) {
  return requestJson(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** 批量删除记录 */
export async function batchDeleteHistoryRecords(ids) {
  return requestJson('/api/history/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids })
  });
}

/** 按昵称一键清空 */
export async function clearHistoryByNickname(nickname) {
  return requestJson('/api/history/all', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname })
  });
}
