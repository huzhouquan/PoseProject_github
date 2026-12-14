<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="show" class="modal-overlay" @click.self="dismissible && close()">
        <section ref="dialog" class="modal-content" :style="{ maxWidth: width + 'px' }" role="dialog" :aria-modal="isTop ? 'true' : undefined" :aria-hidden="isTop ? undefined : 'true'" :inert="!isTop" :aria-labelledby="titleId" tabindex="-1" @keydown="onKeydown">
          <header class="dialog-header"><div><p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p><h2 :id="titleId" class="modal-title">{{ title }}</h2></div><button v-if="dismissible" class="icon-button" aria-label="关闭弹窗" @click="close"><AppIcon name="close"/></button></header>
          <div class="dialog-body"><slot/></div>
          <footer v-if="$slots.footer" class="dialog-footer"><slot name="footer"/></footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
<script setup>
import { ref, watch, nextTick, onUnmounted, useId, computed } from 'vue';
import AppIcon from './AppIcon.vue';
import { activeModalIds } from './modalState.js';
const props = defineProps({ show: Boolean, title: String, eyebrow: String, width: { type: Number, default: 640 }, dismissible: { type: Boolean, default: true } });
const emit = defineEmits(['update:show']);
const dialog = ref(null);
const titleId = useId();
const isTop = computed(() => activeModalIds.value.at(-1) === titleId);
let previousFocus = null;
const close = () => emit('update:show', false);
// 对话框支持循环焦点；嵌套报告关闭后回到原记录按钮。
const focusables = () => [...(dialog.value?.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]') || [])].filter(el => !el.disabled && el.getClientRects().length);
const onKeydown = (event) => {
  if (event.key === 'Escape' && props.dismissible) { event.stopPropagation(); close(); }
  if (event.key !== 'Tab') return;
  const items = focusables();
  const first = items[0], last = items.at(-1);
  if (!first) { event.preventDefault(); return; }
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.value)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.value)) { event.preventDefault(); first.focus(); }
};
watch(() => props.show, async (show) => {
  if (show) {
    previousFocus = document.activeElement;
    activeModalIds.value = [...activeModalIds.value.filter(id => id !== titleId), titleId];
    await nextTick();
    dialog.value?.focus();
  } else {
    activeModalIds.value = activeModalIds.value.filter(id => id !== titleId);
    await nextTick();
    if (previousFocus?.isConnected) previousFocus.focus();
  }
}, { immediate: true });
onUnmounted(() => { activeModalIds.value = activeModalIds.value.filter(id => id !== titleId); if (props.show && previousFocus?.isConnected) previousFocus.focus(); });
</script>
