<template>
  <div class="vision-boot" :class="{ leaving }">
    <header class="boot-header"><div class="brand"><span class="brand-mark"><AppIcon name="pose"/></span><strong>舒展<span>姿态训练工作台</span></strong></div><span class="demo-badge">个人技术演示</span></header>
    <main class="boot-main">
      <div class="boot-copy"><p class="eyebrow">让每一次动作，都清晰可见</p><h1>留一点时间，<br/>给身体<span>舒展。</span></h1><p class="boot-description">跟随动作参考，观察实时姿态。<br/>用有效时间，记录每一次认真完成的拉伸。</p>
        <ol class="boot-flow"><li><span>01</span>选择动作</li><li><span>02</span>开启摄像头</li><li><span>03</span>查看训练结果</li></ol>
        <button class="btn btn-primary boot-enter" @click="$emit('enter')">进入训练工作台<AppIcon name="arrow"/></button>
        <p class="boot-note"><AppIcon name="shield"/>进入后再授权摄像头 · 视频在本地处理</p>
      </div>
      <div class="boot-illustration"><div class="illustration-top"><span>姿态 · 关节 · 动作</span><AppIcon name="pose"/></div><PoseFigure/><div class="illustration-bottom"><span>以动作参考为起点</span><span>以真实记录看进展</span></div></div>
    </main>
    <footer class="boot-footer"><span>专注动作，循序渐进。</span><span>本项目不提供医疗诊断或治疗建议。</span></footer>
  </div>
</template>
<script setup>
import AppIcon from '../ui/AppIcon.vue';
import PoseFigure from '../ui/MediaPipePoseFigure.vue';
defineProps({ leaving: Boolean });
defineEmits(['enter']);
</script>
<style scoped>
.vision-boot { width: 100%; min-height: 100dvh; display: flex; flex-direction: column; padding: 0 clamp(24px, 7vw, 112px); background: var(--bg); }
.boot-header { display: flex; align-items: center; justify-content: space-between; padding: 32px 0; border-bottom: 1px solid var(--border); }
.boot-main { flex: 1; display: grid; grid-template-columns: 1.12fr 1fr; gap: 9vw; align-items: center; padding: 60px 0; max-width: 1250px; width: 100%; margin: auto; }
.boot-copy h1 { font-size: clamp(40px, 4.8vw, 72px); font-weight: 700; line-height: 1.35; letter-spacing: -.04em; margin: 20px 0; }.boot-copy h1 span { color: var(--accent); font-weight: 700; }.boot-description { font-size: 16px; line-height: 2; color: var(--text-2); }
.boot-flow { display: flex; gap: 22px; list-style: none; padding: 0; margin: 30px 0; font-size: 12px; color: var(--text-2); }.boot-flow li { display: flex; align-items: center; gap: 7px; }.boot-flow span { font-family: var(--font-data); font-size: 10px; color: var(--accent); }
.boot-enter { width: auto; min-width: 235px; padding: 15px 20px; gap: 25px; }.boot-enter svg { margin-left: auto; }.boot-note { display: flex; align-items: center; gap: 7px; margin-top: 15px; color: var(--text-3); font-size: 11px; }.boot-note svg { width: 14px; }
.boot-illustration { position: relative; background: var(--stage); border-radius: 16px; color: #a1cec1; min-height: 450px; padding: 25px 30px; display: flex; flex-direction: column; justify-content: space-between; }.boot-illustration .pose-figure { height: 325px; width: 100%; }.illustration-top { display: flex; justify-content: space-between; align-items: center; font-size: 11px; letter-spacing: .08em; }.illustration-top svg { width: 16px; }.illustration-bottom { display: flex; justify-content: space-between; padding-top: 20px; border-top: 1px solid #4e635d; color: #bdcec8; font-size: 10px; }
.boot-footer { display: flex; justify-content: space-between; gap: 20px; padding: 23px 0; border-top: 1px solid var(--border); font-size: 11px; color: var(--text-3); }
@media (max-width: 700px) { .vision-boot { padding: 0 22px; }.boot-header { padding: 20px 0; }.boot-main { grid-template-columns: 1fr; gap: 30px; padding: 38px 0; }.boot-copy h1 { font-size: 42px; }.boot-description { font-size: 14px; }.boot-flow { gap: 16px; font-size: 11px; margin: 25px 0; }.boot-enter { width: 100%; }.boot-illustration { min-height: 230px; padding: 18px; }.boot-illustration .pose-figure { height: 175px; }.boot-footer { flex-direction: column; gap: 4px; }.demo-badge { font-size: 10px; padding: 5px 8px; } }
</style>
