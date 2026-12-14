<template>
  <ModalFrame :show="show" title="开始前，了解使用须知" eyebrow="使用须知与安全提示" :dismissible="false">
    <p class="dialog-lead">请先了解这个个人姿态追踪演示的用途与数据处理方式。</p>
    <div class="notice-box"><strong>本项目用于个人技术学习与展示，不提供医疗诊断，也不能替代专业康复指导。</strong></div>
    <div class="info-section"><h3>在舒适范围内完成动作</h3><p>参考图用于演示。出现不适时停止训练，不要为了获得更高评分强行拉伸。</p></div>
    <div class="info-section"><h3>摄像头画面在本地处理</h3><p>视频在浏览器内进行姿态识别，不上传视频。训练时长、动作名称、评分与关节分析会保存至本地服务。</p></div>
    <div class="info-section"><h3>识别结果可能不完整</h3><p>光照、遮挡与设备性能会影响结果。识别不到的关节显示为盲区，不计为零分。</p></div>
    <template #footer><label class="agree-label"><input type="checkbox" v-model="isAgreed"/>我已阅读并了解上述使用须知</label><button class="btn btn-primary" :disabled="!isAgreed" @click="emit('confirm')">继续到训练工作台<AppIcon name="arrow"/></button></template>
  </ModalFrame>
</template>
<script setup>
import { ref } from 'vue';
import ModalFrame from '../ui/ModalFrame.vue';
import AppIcon from '../ui/AppIcon.vue';
defineProps({ show: Boolean });
const emit = defineEmits(['confirm']);
const isAgreed = ref(false);
</script>
