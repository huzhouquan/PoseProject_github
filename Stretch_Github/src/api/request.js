// 本地接口有界等待；超时同时取消网络请求，迟到响应不能改变调用方状态。
// 恢复标记单独保存，避免与合法动作 ID 或服务端数据字段冲突。
const recoveredResponses = new WeakSet();
export const wasStorageRecovered = data => recoveredResponses.has(data);
export async function requestJson(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener('abort', abort, { once: true });
  if (options.signal?.aborted) controller.abort();
  let timer;
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { ...options, signal: controller.signal });
        const data = await response.json();
        if (!response.ok || data?.success === false || (options.method && options.method !== 'GET' && data?.success !== true)) {
          const error = new Error(data?.message || `HTTP ${response.status}`);
          error.status = response.status;
          throw error;
        }
        if (response.headers.get('X-Data-Recovery') && data && typeof data === 'object') {
          recoveredResponses.add(data);
        }
        return data;
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error('本地服务响应超时');
          error.name = 'TimeoutError';
          reject(error);
          controller.abort();
        }, timeoutMs);
      })
    ]);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}
