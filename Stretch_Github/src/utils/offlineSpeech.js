// 免费中文指令识别：模型和 WASM 由本站提供，声音只在浏览器内处理。
const MODEL_URL = new URL('/voice/model-cn.tar.gz', window.location.href).href;
const verbs = ['打开', '关闭', '启动', '停止'];
// 此版本中文词表用 <UNK> 表示未知词；保留未知词与否定句，避免强制匹配指令。
const COMMAND_GRAMMAR = JSON.stringify([...verbs.flatMap(verb => [verb, `${verb} 摄像头`, `请 ${verb}`, `请 ${verb} 摄像头`, `不要 ${verb}`, `不要 ${verb} 摄像头`, `别 ${verb}`, `别 ${verb} 摄像头`]), '<UNK>']);
let scriptTask = null;
const releaseModel = model => {
  model.terminate();
  // 固定的 0.0.8 版本只释放模型；同时结束其 Worker，回收 WASM 内存。
  model.worker?.terminate();
};
const loadScript = () => {
  if (window.Vosk?.Model) return Promise.resolve();
  if (scriptTask) return scriptTask;
  scriptTask = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    const timer = setTimeout(() => finish(new Error('离线语音资源加载超时')), 20000);
    const finish = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      script.onload = script.onerror = null;
      if (error) { script.remove(); reject(error); } else resolve();
    };
    script.src = '/voice/vosk-0.0.8.js';
    script.async = true;
    script.onload = () => finish(window.Vosk?.Model ? null : new Error('离线语音资源未就绪'));
    script.onerror = () => finish(new Error('离线语音资源加载失败'));
    document.head.appendChild(script);
  }).finally(() => { scriptTask = null; });
  return scriptTask;
};

export class OfflineSpeechRecognition {
  processLocally = true;
  constructor() {
    this.model = null;
    this.modelTask = null;
    this.session = null;
    this.disposed = false;
  }
  prepare() {
    if (this.disposed) return Promise.reject(new Error('语音识别已释放'));
    if (this.model?.ready) return Promise.resolve();
    if (this.modelTask) return this.modelTask;
    this.modelTask = loadScript().then(() => new Promise((resolve, reject) => {
      if (this.disposed) { reject(new Error('语音识别已释放')); return; }
      const model = this.model = new window.Vosk.Model(MODEL_URL, -1);
      let settled = false;
      const timer = setTimeout(() => finish(new Error('中文离线模型准备超时')), 60000);
      const finish = error => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.cancelPreparation = null;
        if (error) { releaseModel(model); if (this.model === model) this.model = null; reject(error); }
        else { this.onready?.(); resolve(); }
      };
      this.cancelPreparation = () => finish(new Error('语音识别已释放'));
      model.on('load', message => finish(message.result ? null : new Error('中文离线模型加载失败')));
      model.on('error', () => finish(new Error('中文离线模型加载失败')));
    })).finally(() => { this.modelTask = null; });
    return this.modelTask;
  }
  start() {
    if (this.disposed || this.session) throw new DOMException('语音识别尚未释放', 'InvalidStateError');
    const session = this.session = { cancelled: false, acquiring: false, ended: false };
    this.prepare().then(async () => {
      if (session.cancelled || this.disposed) return;
      session.acquiring = true;
      try {
        session.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
      } finally { session.acquiring = false; }
      if (session.cancelled || this.disposed) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      session.audio = new AudioContext();
      await session.audio.resume();
      if (session.cancelled || this.disposed) return;
      session.recognizer = new this.model.KaldiRecognizer(session.audio.sampleRate, COMMAND_GRAMMAR);
      session.recognizer.on('result', message => {
        if (session.cancelled || this.session !== session || this.disposed) return;
        const transcript = message.result?.text || '';
        if (!transcript) return;
        const result = Object.assign([{ transcript }], { isFinal: true });
        this.onresult?.({ resultIndex: 0, results: [result] });
      });
      session.recognizer.on('error', () => {
        if (session.cancelled || this.disposed) return;
        this.onerror?.({ error: 'recognition-failed' });
        this.abort();
      });
      session.source = session.audio.createMediaStreamSource(session.stream);
      session.processor = session.audio.createScriptProcessor(4096, 1, 1);
      // 必须接通输出以持续收音；静音节点防止把麦克风声音播放出来。
      session.mute = session.audio.createGain();
      session.mute.gain.value = 0;
      session.processor.onaudioprocess = event => {
        if (session.cancelled || this.disposed) return;
        try { session.recognizer.acceptWaveform(event.inputBuffer); }
        catch { this.onerror?.({ error: 'recognition-failed' }); this.abort(); }
      };
      session.source.connect(session.processor);
      session.processor.connect(session.mute);
      session.mute.connect(session.audio.destination);
      this.onstart?.();
      this.onaudiostart?.();
    }).catch(error => {
      if (session.cancelled || this.disposed) return;
      const code = ['NotAllowedError', 'SecurityError'].includes(error.name) ? 'not-allowed'
        : ['NotFoundError', 'NotReadableError', 'OverconstrainedError'].includes(error.name) ? 'audio-capture' : 'model-load';
      this.onerror?.({ error: code });
      session.cancelled = true;
    }).finally(() => { if (session.cancelled || this.disposed) this.finish(session); });
  }
  finish(session) {
    if (session.acquiring || session.ended) return;
    session.ended = true;
    if (session.processor) session.processor.onaudioprocess = null;
    session.source?.disconnect();
    session.processor?.disconnect();
    session.mute?.disconnect();
    session.stream?.getTracks().forEach(track => track.stop());
    session.recognizer?.remove();
    const closing = session.audio?.close();
    Promise.resolve(closing).catch(() => {}).finally(() => {
      if (this.session === session) this.session = null;
      if (!this.disposed) this.onend?.();
    });
  }
  abort() {
    if (!this.session) return;
    this.session.cancelled = true;
    this.finish(this.session);
  }
  stop() { this.abort(); }
  dispose() {
    this.disposed = true;
    this.abort();
    this.cancelPreparation?.();
    if (this.model) releaseModel(this.model);
    this.model = null;
  }
}
