<template>
  <Transition name="modal-fade">
    <div v-if="show" class="modal-overlay">
      <div class="modal-content">
        <h3 class="modal-title" style="color: var(--primary);">📖 个人体态追踪小工具 (测试版)</h3>
        <div class="modal-text" style="font-size: 15px;">
          <p><strong>🏋️‍♂️ 拉伸姿态评测</strong></p>
          <ul>
            <li><strong>实时防作弊：</strong>系统会自动检测您的鼻尖与双脚踝，确保全身入框才开始计分。</li>
            <li><strong>双重专注计时：</strong>不仅记录开启系统的“实际时间”，还会精准累加您动作达标时的“有效拉伸时间”。</li>
            <li><strong>数据追踪：</strong>自动记录每次训练的时长与动作，帮您建立拉伸闭环。</li>
          </ul>
          <p><strong>🎤 黑科技双模控制 (手动 + 声控)</strong></p>
          <ul>
            <li><strong>手动模式：</strong>点击左侧按钮，随时开启或关闭视觉引擎。</li>
            <li><strong>声控模式：</strong>点击“开启语音声控”，直接对电脑喊出 <strong>“打开”</strong> 或 <strong>“关闭”</strong>，即可隔空控制摄像头！</li>
          </ul>
          <p><strong>🎉 趣味互动体验</strong></p>
          <ul>
            <li>坚持拉伸每满 30 秒，系统会触发鼓励弹幕与专属欢呼音效！</li>
          </ul>
        </div>
        <div style="text-align: center;">
          <button class="btn btn-info intro-confirm" @click="emit('update:show', false)">我了解啦，开始体验！</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
defineProps({
  show: Boolean
});

const emit = defineEmits(['update:show']);
</script>

<style scoped>
.intro-confirm {
  width: 100%;
  font-size: 16px;
  padding: 13px;
  font-weight: 700;
  background: var(--primary);
  color: #fff;
  border-radius: 999px;
  justify-content: center;
}
.intro-confirm:hover { background: var(--primary-hover); color: #fff; }
</style>
