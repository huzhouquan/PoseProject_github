# 中文本机语音资源

仅在用户准备或开启语音控制时加载。模型、识别 Worker 与麦克风处理都在浏览器内运行，不上传音频，也不需要付费服务或 API Key。

- `vosk-0.0.8.js`：固定版本 `vosk-browser@0.0.8` 的发布文件，来自 [npm 官方包](https://registry.npmjs.org/vosk-browser/-/vosk-browser-0.0.8.tgz)；[源项目](https://github.com/ccoreilly/vosk-browser)，Apache-2.0，许可见同目录 `LICENSE.txt`。
- `model-cn.tar.gz`：作者示例分发的 `vosk-model-small-cn-0.3` 中文模型，来自 [原始模型文件](https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-cn-0.3.tar.gz)。归档内保留原作者 README；模型由 Kaldi multi-cn 等公开资源编译。

模型约 32 MB，浏览器在首次使用时解压并缓存。保留这些文件，前端生产构建会把它们复制到 `dist/voice/`。摄像头与姿态评分不依赖此目录。
