<template>
  <Transition name="modal-fade">
    <div v-if="show" class="modal-overlay">
      <div class="modal-content">
        <h3 class="modal-title" style="color: var(--text-1);">⚠️ 免责声明与安全提示</h3>
        <div class="modal-text">
          <div class="core-notice">
            <strong>⚠️ 核心声明：本网站为个人前端技术练习项目，不具备任何医疗诊断功能。</strong>
          </div>

          <p>1. 欢迎访问本站！本页面为本人个人学习前端开发（Vue3 + Canvas）及浏览器 WebGL 接口的纯代码测试 Demo。</p>
          <p>2. 页面中涉及的所有坐标捕捉功能，均调用开源的本地 JS 库，没有任何商业、医疗或专业指导用途，仅用于代码运行状态的可视化展示。</p>
          <p>3. 本页面不收集任何个人隐私，视频流仅在您本地浏览器内存中处理，刷新即销毁。</p>
          <p style="font-weight: bold; color: var(--text-1); margin-top: 15px;">点击同意即代表您已知晓本站仅为个人技术学习分享主页。</p>
        </div>
        <div style="text-align: center;">
          <label class="agree-label">
            <input type="checkbox" v-model="isAgreed"> 我已知晓并同意上述条款
          </label>
          <p v-if="showWarning" class="agree-warn">请先勾选“我已知晓”方可进入系统</p>
          <button class="btn btn-start modal-confirm" @click="onConfirm">确 定</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref } from 'vue';

const props = defineProps({
  show: Boolean
});

const emit = defineEmits(['confirm']);

const isAgreed = ref(false);
const showWarning = ref(false);

// 勾选后才 emit confirm（是否进入系统的决策由父级完成，如展示 Intro）
const onConfirm = () => {
  if (isAgreed.value) {
    emit('confirm');
  } else {
    showWarning.value = true;
  }
};
</script>

<style scoped>
.core-notice {
  background: var(--danger-soft);
  border-left: 4px solid var(--danger);
  padding: 12px 14px;
  margin-bottom: 15px;
  border-radius: 10px;
}
.core-notice strong { color: var(--danger); font-size: 15.5px; }

.agree-label {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 10px;
  color: var(--text-1);
}
.agree-label input { width: 18px; height: 18px; cursor: pointer; accent-color: var(--accent); }

.agree-warn { color: var(--danger); font-size: 14px; margin: 0 0 15px 0; font-weight: 600; }

.modal-confirm {
  width: 100%;
  justify-content: center;
  text-align: center;
  font-size: 17px;
  padding: 14px;
  background: var(--accent);
  color: #fff;
  border-radius: 999px;
}
.modal-confirm:hover { background: var(--accent-hover); }
</style>
