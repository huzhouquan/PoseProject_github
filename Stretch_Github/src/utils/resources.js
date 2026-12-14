// 应用外壳先显示；CDN 脚本按需加载，失败或永久等待时仍可查看动作与历史。
// 固定当前 CDN 实际使用的版本；脚本与模型资产必须来自同一版本。
export const poseAssetUrl = file => `https://fastly.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${file}`;
const scripts = [
  ['Camera', 'camera_utils@0.3.1675466862/camera_utils.js'],
  ['drawConnectors', 'drawing_utils@0.3.1675466124/drawing_utils.js'],
  ['Pose', 'pose@0.5.1675469404/pose.js']
];
let resourceTask = null;
let resourceAttempt = 0;

export function loadVisionResources(signal) {
  if (resourceTask) return resourceTask;
  const attempt = ++resourceAttempt;
  const controller = new AbortController();
  const cancelAll = () => controller.abort();
  signal?.addEventListener('abort', cancelAll, { once: true });
  if (signal?.aborted) controller.abort();
  resourceTask = Promise.all(scripts.map(([globalName, file]) => {
    if (typeof window[globalName] === 'function') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      let timer, settled = false;
      const finish = error => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        controller.signal.removeEventListener('abort', cancel);
        script.onload = script.onerror = null;
        if (error) { script.remove(); reject(error); } else resolve();
      };
      const cancel = () => finish(new DOMException('资源加载已取消', 'AbortError'));
      // 移除标签不一定取消旧下载；重试使用独立 URL，避开浏览器合并挂起请求。
      script.src = `https://fastly.jsdelivr.net/npm/@mediapipe/${file}${attempt > 1 ? '?stretch_retry=' + attempt : ''}`;
      script.crossOrigin = 'anonymous';
      script.async = true;
      script.onload = () => finish(typeof window[globalName] === 'function' ? null : new Error('识别资源未正确加载'));
      script.onerror = () => finish(new Error('识别资源下载失败'));
      timer = setTimeout(() => finish(new Error('识别资源下载超时')), 20000);
      controller.signal.addEventListener('abort', cancel, { once: true });
      if (controller.signal.aborted) cancel(); else document.head.appendChild(script);
    });
  })).then(() => {
    if (typeof window.drawLandmarks !== 'function') throw new Error('绘制资源未正确加载');
  }).catch(error => { controller.abort(); throw error; }).finally(() => {
    signal?.removeEventListener('abort', cancelAll);
    resourceTask = null;
  });
  return resourceTask;
}
