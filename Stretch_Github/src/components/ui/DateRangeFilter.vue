<template>
  <div class="date-range-fields">
    <label class="range-preset">{{ label }}<select :aria-label="label" :value="modelValue.preset" :disabled="disabled" @change="choosePreset($event.target.value)"><option value="all">全部时间</option><option value="7">近7天</option><option value="30">近30天</option><option value="custom">自定义日期</option></select></label>
    <template v-if="modelValue.preset === 'custom'">
      <label class="range-boundary">起始日期<input type="date" :value="modelValue.from" :disabled="disabled" @input="editDate('from', $event.target.value)"/></label>
      <label class="range-boundary">结束日期<input type="date" :value="modelValue.to" :disabled="disabled" @input="editDate('to', $event.target.value)"/></label>
    </template>
  </div>
</template>
<script setup>
import { onMounted } from 'vue';
import { recentDateRange } from '../../utils/time.js';
const props = defineProps({ modelValue: { type: Object, required: true }, label: { type: String, default: '时间筛选' }, disabled: Boolean });
const emit = defineEmits(['update:modelValue']);
const choosePreset = preset => {
  const range = preset === 'all' ? { from: '', to: '' }
    : preset === 'custom' ? props.modelValue : recentDateRange(Number(preset));
  emit('update:modelValue', { preset, from: range.from, to: range.to });
};
const editDate = (field, value) => emit('update:modelValue', { ...props.modelValue, preset: 'custom', [field]: value });
// 重新打开弹窗时更新相对日期，保留用户选择的时间方案。
onMounted(() => {
  if (['7', '30'].includes(props.modelValue.preset)) choosePreset(props.modelValue.preset);
});
</script>
<style scoped>
.date-range-fields { display: contents; }
label { display: grid; gap: 6px; min-width: 0; font-size: 12px; color: var(--text-2); }
select,input { width: 100%; min-width: 0; min-height: 44px; border: 1px solid var(--border); border-radius: 6px; padding: 7px; background: var(--surface); color: var(--text-1); font: inherit; }
@media(max-width:900px) { .range-preset { grid-column: 1 / -1; } }
@media(max-width:440px) { .range-boundary { grid-column: 1 / -1; } }
</style>
