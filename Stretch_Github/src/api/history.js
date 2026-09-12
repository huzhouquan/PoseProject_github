// ================= 训练记录接口 =================
// 从 App.vue 原内联 fetch 逻辑迁移，统一封装 /api/history 相关请求。

/** 获取全部训练记录（后端返回数组，前端再按昵称过滤） */
export async function fetchHistoryRecords() {
  const res = await fetch('/api/history');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** 保存一条训练记录（关闭视觉系统结算时调用） */
export async function createHistoryRecord(record) {
  const res = await fetch('/api/history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** 删除单条记录 */
export async function deleteHistoryRecord(id) {
  const res = await fetch(`/api/history/${id}`, { method: 'DELETE' });
  return res.json();
}

/** 批量删除记录 */
export async function batchDeleteHistoryRecords(ids) {
  const res = await fetch('/api/history/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids })
  });
  return res.json();
}

/** 按昵称一键清空 */
export async function clearHistoryByNickname(nickname) {
  const res = await fetch('/api/history/all', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname })
  });
  return res.json();
}
