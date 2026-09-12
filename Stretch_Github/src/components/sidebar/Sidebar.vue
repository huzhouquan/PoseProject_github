<template>
  <div class="sidebar card">
    <h2 class="sidebar-title">💻 前端视觉识别测试 Demo</h2>

    <div class="sidebar-warn">
      <p>
        ⚠️ 核心声明：<br>
        本网站为个人前端技术练习项目，不具备任何医疗诊断功能。仅供代码调试与展示。
      </p>
    </div>

    <button class="btn btn-info" @click="emit('open-intro')" style="margin-bottom: 10px; text-align: left;">📖 查看产品说明书</button>
    <button class="btn" @click="emit('open-disclaimer')" style="background-color: var(--warning-soft); color: #b45309; border: 1px solid rgba(245,158,11,.30); font-weight: bold; margin-bottom: 10px;">
      ⚠️ 查看免责声明与安全提示
    </button>
    <button class="btn" @click="emit('open-history')" style="background-color: var(--purple-soft); color: var(--purple); border: 1px solid rgba(124,92,240,.26); font-weight: bold; margin-bottom: 5px;">📊 查看我的训练记录</button>
    <button class="btn" @click="emit('open-dashboard')" style="background-color: var(--primary-soft); color: var(--primary-hover); border: 1px solid rgba(37,99,235,.24); font-weight: bold; margin-bottom: 20px;">📈 开启数据看板</button>

    <div style="margin-top: 5px;">
      <div class="section-title">硬件控制</div>

      <button class="btn" @click="emit('toggle-mode')" :style="modeButtonStyle">
        {{ isTestMode ? '🥷 当前：静默运行模式 (无辅助线)' : '🎓 当前：常规测试模式 (显示坐标)' }}
      </button>

      <button class="btn btn-start" @click="emit('start-camera')" :disabled="isCameraLoading || cameraRunning">▶️ 启动视觉系统</button>
      <button class="btn btn-stop" @click="emit('stop-camera')">⏹️ 关闭视觉系统</button>
      <p v-if="isCameraLoading" class="cam-status cam-loading">⏳ 正在启动摄像头，请稍候…</p>
      <p v-else-if="cameraErrorMessage" class="cam-status cam-error">⚠️ {{ cameraErrorMessage }}</p>
      <button class="btn" @click="emit('toggle-mic')" :style="micButtonStyle" style="margin-top: 5px; text-align: left;">
        {{ isVoiceControlEnabled ? '🎙️ 语音声控已开启 (听指令中...)' : '🔇 开启语音声控' }}
      </button>

      <div class="section-title" style="margin-top: 12px;">🎯 识别精度</div>
      <div class="quality-row">
        <button
          v-for="q in qualityOptions"
          :key="q.value"
          class="btn btn-quality"
          :class="{ 'active-item': modelComplexity === q.value }"
          @click="emit('update-quality', q.value)"
        >{{ q.label }}</button>
      </div>
    </div>

    <div style="margin-top: 15px;">
      <button class="btn" @click="emit('toggle-poses')" style="background-color: var(--accent-soft); color: var(--accent-hover); font-weight: bold; border: 1px solid rgba(16,185,129,.30);">
        🧘‍♀️ {{ showPoses ? '收起测试样例库' : '展开前端测试动作' }}
      </button>

      <Transition name="pose">
      <div v-show="showPoses" class="pose-panel">
        <div class="section-title">动作库列表</div>

        <div v-if="Object.keys(poseData).length === 0" style="padding: 10px; color: var(--text-3); font-size: 13px; text-align: center;">
          📭 动作库正在加载或当前为空...
        </div>

        <button
          v-for="(pose, id) in poseData"
          :key="id"
          class="btn"
          :class="{ 'active-item': activePoseId === id }"
          @click="emit('select-pose', id, pose.image)"
        >
          {{ pose.name }}
        </button>

        <img :src="currentImagePath" class="reference-img" alt="动作图示">
      </div>
      </Transition>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  isTestMode: Boolean,
  cameraRunning: Boolean,
  isCameraLoading: Boolean,
  cameraErrorMessage: String,
  isVoiceControlEnabled: Boolean,
  poseData: { type: Object, default: () => ({}) },
  activePoseId: String,
  currentImagePath: String,
  showPoses: Boolean,
  modelComplexity: Number
});

const emit = defineEmits([
  'open-intro', 'open-disclaimer', 'open-history', 'open-dashboard',
  'toggle-mode', 'start-camera', 'stop-camera', 'toggle-mic',
  'toggle-poses', 'select-pose', 'update-quality'
]);

// 识别精度档位（O6）：0=流畅(快) 1=均衡(默认) 2=精准(最准最慢)
const qualityOptions = [
  { value: 0, label: '流畅' },
  { value: 1, label: '均衡' },
  { value: 2, label: '精准' }
];

// 模式切换按钮配色（训练=翠绿 / 盲测=紫）
const modeButtonStyle = computed(() => ({
  backgroundColor: props.isTestMode ? 'var(--purple-soft)' : 'var(--accent-soft)',
  color: props.isTestMode ? 'var(--purple)' : 'var(--accent-hover)',
  border: '1px solid ' + (props.isTestMode ? 'rgba(124,92,240,.26)' : 'rgba(16,185,129,.28)'),
  fontWeight: 'bold', marginBottom: '15px'
}));

// 语音控制按钮配色
const micButtonStyle = computed(() => {
  return props.isVoiceControlEnabled
    ? { backgroundColor: 'var(--primary-soft)', color: 'var(--primary-hover)', border: '1px solid rgba(37,99,235,.24)' }
    : { backgroundColor: 'var(--surface-3)', color: 'var(--text-2)', border: '1px solid transparent' };
});
</script>

<style scoped>
/* 🟢 左侧控制台：固定宽度，自己可以滚动 */
.sidebar {
  flex: 0 0 320px;
  width: 320px;
  height: 100%;
  background: var(--surface);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  border: 1px solid var(--border);
  padding: 22px 20px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.sidebar-title {
  font-size: 18px;
  padding-bottom: 14px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--border);
  color: var(--text-1);
  font-weight: 700;
}

.sidebar-warn {
  background: var(--warning-soft);
  border: 1px solid rgba(245, 158, 11, .30);
  padding: 12px 14px;
  border-radius: var(--radius-md);
  margin-bottom: 14px;
}
.sidebar-warn p { margin: 0; color: #b45309; font-size: 13.5px; line-height: 1.55; font-weight: 600; }

.cam-status { font-size: 13px; margin: 8px 0 2px; font-weight: 600; line-height: 1.4; }
.cam-loading { color: var(--primary); }
.cam-error { color: var(--danger); }

/* O6 识别精度分段控件 */
.quality-row { display: flex; gap: 8px; }
.btn-quality {
  flex: 1;
  text-align: center;
  padding: 9px 4px;
  margin-bottom: 0;
  font-size: 13px;
}

.pose-panel {
  margin-top: 10px;
  padding: 15px;
  background: var(--surface-2);
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
}

/* 动作库展开/收起过渡 */
.pose-enter-active, .pose-leave-active { transition: opacity .22s var(--ease), transform .22s var(--ease); }
.pose-enter-from, .pose-leave-to { opacity: 0; transform: translateY(-6px); }

@media (max-width: 900px) {
  /* 控制台铺满手机屏幕下方 */
  .sidebar {
    width: 100%;
    height: auto;
    overflow: visible;
    flex: none;
    padding: 15px;
    box-shadow: var(--shadow-sm);
    border: 1px solid var(--border);
  }
}
</style>
