<template>
  <ModalFrame :show="show" title="训练记录" eyebrow="回顾每一次认真完成的动作" :width="930" @update:show="emit('update:show', $event)">
    <p class="dialog-lead">记录本地保存的训练与考核结果，选择一条记录查看完整报告。</p>
    <p v-if="loading" class="history-loading" role="status">正在读取训练记录…</p>
    <div v-else-if="errorMessage" class="notice-box" role="alert">{{ errorMessage }}<button class="text-button" @click="emit('retry')">重新加载</button></div>
    <p v-if="deleting" class="dialog-lead" role="status">正在删除所选记录…</p>
    <div v-if="operationError" class="notice-box" role="alert">{{ operationError }}</div>
    <template v-if="!loading && records.length">
      <div class="history-filters" :class="{ 'has-custom-dates': dateFilter.preset === 'custom' }">
        <label>动作筛选<select aria-label="动作筛选" v-model="poseFilter" :disabled="deleting"><option value="">全部动作</option><option v-for="name in poseOptions" :key="name">{{ name }}</option></select></label>
        <label>模式筛选<select aria-label="模式筛选" v-model="modeFilter" :disabled="deleting"><option value="">全部模式</option><option>训练模式</option><option>考核模式</option></select></label>
        <DateRangeFilter v-model="dateFilter" :disabled="deleting"/>
      </div>
      <div class="filter-note"><span>近7天、近30天均包含今天。旧记录按保存日期筛选，无完整日期的记录可在全部记录中查看。</span><button class="text-button" :disabled="deleting || !hasFilters" @click="resetFilters">清除筛选</button></div>
      <p v-if="dateFrom && dateTo && dateFrom > dateTo" class="notice-box" role="alert">起始日期不能晚于结束日期。</p>
      <div class="hist-toolbar"><label class="hist-check-label"><input type="checkbox" v-model="selectAll" :disabled="deleting || !visibleRecords.length" :indeterminate="selected.length > 0 && !selectAll"/>全选 <span>{{ selected.length ? '已选 ' + selected.length + ' 条' : '显示 ' + visibleRecords.length + ' / ' + records.length + ' 次训练' }}</span></label><div><button class="hist-btn" @click="emit('delete-selected', [...selected])" :disabled="deleting || !selected.length">删除选中</button><button class="hist-btn danger-text" :disabled="deleting" @click="emit('delete-all')">清空记录</button></div></div>
      <p v-if="hasFilters" class="filter-note">全选仅选择当前筛选结果；清空记录会删除当前用户的全部记录，包括未显示的记录。</p>
      <div v-if="visibleRecords.length" class="hist-scroll"><table class="hist-table"><thead><tr><th><span class="sr-only">选择</span></th><th>开始时间</th><th>动作名称</th><th>模式</th><th>实际时长</th><th>有效时长</th><th>操作</th></tr></thead>
        <tbody><tr v-for="record in visibleRecords" :key="record.id">
          <td class="hist-select"><label class="hist-select-control"><input type="checkbox" :value="record.id" v-model="selected" :disabled="deleting" :aria-label="'选择 ' + record.poseName + ' ' + record.startTime"/></label></td>
          <td class="hist-time" data-label="开始时间">{{ record.startTime }}</td><td class="hist-name" data-label="动作">{{ record.poseName }}</td>
          <td data-label="模式"><span class="mode-tag" :class="{ exam: record.mode === '考核模式' }">{{ record.mode || '训练模式' }}</span></td>
          <td class="hist-number" data-label="实际时长">{{ record.actualTime }}</td><td class="hist-number hist-effective" data-label="有效时长">{{ record.effectiveTime }}</td>
          <td class="hist-actions"><button class="hist-btn hist-view" @click="emit('view-report', record)"><AppIcon name="file"/>查看报告</button><button class="text-button danger-text" :disabled="deleting" @click="emit('delete-one', record.id)" :aria-label="'删除 ' + record.poseName + ' ' + record.startTime">删除</button></td>
        </tr></tbody></table></div>
      <div v-else class="empty-state"><h3>没有符合条件的记录</h3><button class="btn btn-secondary" :disabled="deleting" @click="resetFilters">查看全部记录</button></div>
    </template>
    <div v-else-if="!loading && !errorMessage" class="empty-state"><AppIcon name="history"/><h3>还没有训练记录</h3><p>完成一次训练后，动作、时长与评分会保存在这里。</p><button class="btn btn-primary" @click="emit('update:show', false)">去选择一个动作</button></div>
    <template #footer><button class="btn btn-secondary" @click="emit('update:show', false)">返回训练工作台</button></template>
  </ModalFrame>
</template>
<script setup>
import { ref, computed, watch } from 'vue';
import ModalFrame from '../ui/ModalFrame.vue';
import AppIcon from '../ui/AppIcon.vue';
import DateRangeFilter from '../ui/DateRangeFilter.vue';
import { filterHistoryRecords, sortRecordsNewest } from '../../utils/time.js';
const props = defineProps({ show: Boolean, records: { type: Array, default: () => [] }, loading: Boolean, errorMessage: String, deleting: Boolean, operationError: String });
const emit = defineEmits(['update:show', 'delete-one', 'delete-selected', 'delete-all', 'view-report', 'retry']);
const selected = ref([]);
const poseFilter = ref(''), modeFilter = ref('');
const dateFilter = ref({ preset: 'all', from: '', to: '' });
const dateFrom = computed(() => dateFilter.value.from), dateTo = computed(() => dateFilter.value.to);
const poseOptions = computed(() => [...new Set(props.records.map(r => r.poseName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')));
const hasFilters = computed(() => !!(poseFilter.value || modeFilter.value || dateFilter.value.preset !== 'all'));
const resetFilters = () => { poseFilter.value = ''; modeFilter.value = ''; dateFilter.value = { preset: 'all', from: '', to: '' }; };
const visibleRecords = computed(() => sortRecordsNewest(filterHistoryRecords(props.records, { pose: poseFilter.value, mode: modeFilter.value, from: dateFrom.value, to: dateTo.value })));
const selectAll = computed({ get: () => visibleRecords.value.length > 0 && selected.value.length === visibleRecords.value.length, set: val => { selected.value = val ? visibleRecords.value.map(r => r.id) : []; } });
watch([poseFilter, modeFilter, dateFilter], () => { selected.value = []; });
watch(() => props.records, records => { selected.value = selected.value.filter(id => records.some(r => r.id === id)); });
watch(() => props.show, show => { if (!show) selected.value = []; });
</script>
<style scoped>
.hist-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 18px; }.hist-toolbar > div { display: flex; gap: 5px; }.hist-check-label { display: flex; align-items: center; gap: 9px; font-size: 12px; min-height: 44px; }.hist-check-label span { color: var(--text-3); font-size: 11px; margin-left: 8px; }.hist-scroll { border: 1px solid var(--border); border-radius: 8px; overflow: auto; }.hist-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; }.hist-table th { background: var(--surface-2); color: var(--text-2); padding: 12px 10px; font-weight: 600; white-space: nowrap; }.hist-table td { padding: 12px 10px; border-top: 1px solid var(--border); }.hist-table tr:hover { background: var(--surface-2); }.hist-name { font-weight: 600; }.hist-time { color: var(--text-2); font-size: 11px; white-space: nowrap; }.hist-number { font-family: var(--font-data); font-size: 13px; }.hist-effective { color: var(--accent); }.hist-actions { white-space: nowrap; }.hist-btn { border: 1px solid var(--border); background: var(--surface); min-height: 44px; padding: 8px 10px; border-radius: 6px; font-size: 11px; }.hist-btn:hover:not(:disabled) { background: var(--surface-3); }.hist-view { display: inline-flex; align-items: center; gap: 4px; color: var(--accent); }.hist-view svg { width: 14px; }.danger-text { color: var(--danger); }.hist-actions .text-button { font-size: 11px; padding-left: 10px; }.history-loading { color: var(--text-2); padding: 30px; text-align: center; }
@media(max-width:700px) { .hist-toolbar { flex-direction: column; align-items: stretch; }.hist-toolbar > div { justify-content: flex-end; }.hist-scroll { border: 0; overflow: visible; }.hist-table,.hist-table tbody { display: block; }.hist-table thead { display: none; }.hist-table tr { display: grid; grid-template-columns: 25px 1fr 1fr; gap: 12px 8px; border: 1px solid var(--border); border-radius: 9px; padding: 14px; margin-bottom: 12px; }.hist-table td { border: 0; padding: 0; white-space: normal; }.hist-select { grid-column: 1; grid-row: 1 / 3; }.hist-time { grid-column: 2 / 4; font-size: 11px; }.hist-name { grid-column: 2; }.hist-table td:nth-child(4) { grid-column: 3; text-align: right; }.hist-number { grid-row: 3; padding-top: 7px !important; }.hist-number::before { content: attr(data-label); display: block; font-family: var(--font); color: var(--text-3); font-size: 10px; margin-bottom: 3px; }.hist-number:nth-child(5) { grid-column: 2; }.hist-number:nth-child(6) { grid-column: 3; text-align: right; }.hist-actions { grid-column: 2 / 4; display: flex; justify-content: space-between; border-top: 1px solid var(--border) !important; padding-top: 12px !important; } }
</style>
<style scoped>
.hist-select-control { display: grid; place-items: center; width: 44px; height: 44px; cursor: pointer; }
.history-filters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }.history-filters label { display: grid; gap: 6px; min-width: 0; font-size: 12px; color: var(--text-2); }.history-filters select,.history-filters input { width: 100%; min-width: 0; min-height: 44px; border: 1px solid var(--border); border-radius: 6px; padding: 7px; background: var(--surface); color: var(--text-1); font: inherit; }.filter-note { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--text-2); line-height: 1.6; margin: 10px 0; }.filter-note span { flex: 1; }.filter-note button { flex-shrink: 0; }.hist-time,.hist-btn,.hist-actions .text-button,.hist-check-label span { font-size: 12px; }
@media(max-width:700px) { .hist-table tr { grid-template-columns: 44px 1fr 1fr; }.hist-select-control { margin-top: -10px; } }
@media(max-width:700px) { .history-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }.hist-number::before,.hist-time { font-size: 12px; }.filter-note { flex-wrap: wrap; } }

.history-filters.has-custom-dates { grid-template-columns: repeat(5, minmax(0, 1fr)); }
@media(max-width:900px) { .history-filters,.history-filters.has-custom-dates { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
