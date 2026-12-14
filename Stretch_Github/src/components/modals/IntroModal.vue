<template>
  <ModalFrame :show="show" title="从选择动作，到完成一次训练" eyebrow="使用说明" @update:show="emit('update:show', $event)">
    <p class="dialog-lead">开始前，为身体留出足够的活动空间，并将摄像头放在稳定的位置。</p>
    <div class="intro-step"><span>01</span><div><h3>选择动作与模式</h3><p>点击当前动作打开动作库，参照图片完成准备。训练模式显示关节连线与动作建议；考核模式隐藏指导，结束后显示评分。</p></div></div>
    <div class="intro-step"><span>02</span><div><h3>开启摄像头，保持入镜</h3><p>点击“开始训练”并允许摄像头访问。让面部、双肩与所需关节清晰可见。盲区或未检测到姿态时，有效时间暂停累计。</p></div></div>
    <div class="intro-step"><span>03</span><div><h3>结束训练，查看结果</h3><p>实际时长记录会话时间，有效时长记录动作达标时间。点击“结束并查看报告”查看综合评分与最佳匹配帧的关节分析。</p></div></div>
    <div class="notice-box intro-note">高级设置中可调整识别精度或开启语音控制，说“打开”或“关闭”操作摄像头。浏览器语音服务可能需要联网。</div>
    <template #footer><button class="btn btn-primary" @click="emit('update:show', false)">开始选择动作<AppIcon name="arrow"/></button></template>
  </ModalFrame>
</template>
<script setup>
import ModalFrame from '../ui/ModalFrame.vue';
import AppIcon from '../ui/AppIcon.vue';
defineProps({ show: Boolean });
const emit = defineEmits(['update:show']);
</script>
<style scoped>
.intro-step { display: flex; gap: 18px; padding: 17px 0; border-top: 1px solid var(--border); }.intro-step > span { font-family: var(--font-data); color: var(--accent); font-size: 12px; padding-top: 2px; }.intro-step h3 { font-size: 14px; margin-bottom: 6px; }.intro-step p { font-size: 12px; color: var(--text-2); line-height: 1.9; }.intro-note { font-size: 12px; margin: 14px 0 0; }
</style>
