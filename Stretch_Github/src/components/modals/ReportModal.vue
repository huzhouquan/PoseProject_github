<template>
  <ModalFrame :show="show" title="本次训练报告" eyebrow="训练结果 · 姿态与时间" :width="720" @update:show="emit('update:show', $event)">
    <template v-if="report">
      <p v-if="saving" class="dialog-lead" role="status">正在保存本次训练记录…</p>
      <div v-if="saveError" class="notice-box" role="alert">{{ saveError }}<button class="text-button" @click="emit('retry-save')">重新保存</button></div>
      <div class="report-title-row"><div><h3>{{ report.poseName }}</h3><p>{{ report.startTime }}</p></div><span class="mode-tag" :class="{ exam: report.mode === '考核模式' }">{{ report.mode || '训练模式' }}</span></div>
      <div class="report-metrics"><div class="report-main-score"><span>综合评分</span><strong>{{ report.score ?? '—' }}<small> / 100</small></strong></div><div><span>实际时长</span><strong>{{ report.actualTime || '—' }}</strong></div><div><span>有效时长</span><strong>{{ report.effectiveTime || '—' }}</strong></div></div>
      <p class="score-explanation">{{ report.scoringVersion === 'pose-v1' ? '综合评分 = 平均姿态评分 × 60% + 有效时间占比 × 40%。' : '此记录未标明当前评分规则，显示原始保存结果，不按现行公式重算。' }}</p>
      <div v-if="report.advice" class="notice-box">{{ report.advice }}</div>
      <div class="report-section-head"><h3>关节角度分析</h3><span>最佳匹配帧</span></div>
      <div v-if="!report.jointAnalysis || report.jointAnalysis.message" class="report-empty"><AppIcon name="pose"/><p>{{ report.jointAnalysis?.message || '此记录没有关节分析。' }}</p><small>调整设备位置，让所需关节完整入镜后再试。</small></div>
      <div v-else class="report-table-wrap"><table class="report-table"><thead><tr><th>监测部位</th><th>检测角度</th><th>目标角度</th><th>偏差</th><th>状态</th></tr></thead><tbody>
        <tr v-for="(detail, key) in report.jointAnalysis" :key="key"><td class="report-part">{{ detail.name }}</td><td data-label="检测角度">{{ angle(detail.currentAngle) }}</td><td data-label="目标角度">{{ angle(detail.targetAngle) }}</td><td data-label="偏差">{{ angle(detail.diff) }}</td><td class="report-status"><span class="report-pill" :class="statusClass(detail.status)">{{ statusText(detail.status) }}</span></td></tr>
      </tbody></table></div>
      <p class="report-footnote">盲区关节不参与评分。此结果反映动作与参考姿态的匹配程度，不代表健康状况。</p>
    </template>
    <div v-else class="empty-state"><AppIcon name="file"/><h3>暂时没有报告</h3><p>完成一次训练后查看结果。</p></div>
    <template #footer><button class="btn btn-primary" @click="emit('update:show', false)">返回训练工作台</button></template>
  </ModalFrame>
</template>
<script setup>
import ModalFrame from '../ui/ModalFrame.vue';
import AppIcon from '../ui/AppIcon.vue';
defineProps({ show: Boolean, report: { type: Object, default: null }, saveError: String, saving: Boolean });
const emit = defineEmits(['update:show', 'retry-save']);
const angle = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? value + '°' : '—';
const statusClass = status => String(status).includes('盲区') ? 'blind' : String(status).includes('优秀') ? 'good' : 'adjust';
const statusText = status => String(status || '未记录').replace(/[✅❌⚠️]/gu, '').replace('严重代偿变形', '偏差较大').replace('动作轻微不到位', '需调整').trim();
</script>
<style scoped>
.report-title-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; }.report-title-row h3 { font-size: 17px; }.report-title-row p { color: var(--text-3); font-size: 11px; margin-top: 4px; }.report-metrics { display: grid; grid-template-columns: 1.25fr 1fr 1fr; margin: 23px 0 12px; padding: 22px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 10px; gap: 20px; }.report-metrics > div { display: flex; flex-direction: column; justify-content: center; }.report-metrics > div + div { border-left: 1px solid var(--border); padding-left: 20px; }.report-metrics span { font-size: 11px; color: var(--text-2); margin-bottom: 8px; }.report-metrics strong { font-family: var(--font-data); font-size: 25px; }.report-main-score strong { font-size: 42px; line-height: 1.2; color: var(--accent); }.report-main-score small { font-size: 13px; color: var(--text-3); }.score-explanation { color: var(--text-3); font-size: 11px; margin-bottom: 25px; }.report-section-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 13px; }.report-section-head h3 { font-size: 14px; }.report-section-head span { font-size: 11px; color: var(--text-3); }.report-table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; }.report-table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; }.report-table th { font-weight: 600; background: var(--surface-2); color: var(--text-2); padding: 12px 10px; white-space: nowrap; }.report-table td { padding: 14px 10px; border-top: 1px solid var(--border); }.report-table td:not(:first-child) { font-variant-numeric: tabular-nums; }.report-part { font-weight: 600; }.report-pill { display: inline-block; padding: 4px 7px; border-radius: 4px; font-size: 10px; white-space: nowrap; background: var(--warning-soft); color: #745222; }.report-pill.good { background: var(--accent-soft); color: var(--accent-hover); }.report-pill.blind { background: var(--surface-3); color: var(--text-2); }.report-empty { padding: 25px; text-align: center; background: var(--surface-2); border: 1px solid var(--border); border-radius: 9px; }.report-empty svg { width: 28px; height: 28px; color: var(--accent); }.report-empty p { margin: 12px 0 7px; font-size: 13px; }.report-empty small,.report-footnote { color: var(--text-3); font-size: 11px; }.report-footnote { margin-top: 17px; line-height: 1.8; }
@media(max-width:700px) { .report-metrics { gap: 12px; padding: 16px; grid-template-columns: 1fr 1fr; }.report-main-score { grid-column: 1 / -1; }.report-metrics > div + div { border-left: 0; padding-left: 0; }.report-metrics strong { font-size: 24px; }.report-main-score strong { font-size: 38px; }.report-table { min-width: 460px; }.report-table-wrap { position: relative; }.score-explanation { font-size: 10px; }.report-title-row h3 { font-size: 15px; } }
</style>
<style scoped>
@media (max-width: 700px) { .report-table { display: block; min-width: 0; }.report-table thead { display: none; }.report-table tbody { display: block; }.report-table tr { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px 8px; padding: 16px 12px; border-top: 1px solid var(--border); }.report-table tr:first-child { border-top: 0; }.report-table td { border: 0; padding: 0; }.report-part { grid-column: 1 / 3; }.report-status { grid-column: 3; grid-row: 1; text-align: right; }.report-table td[data-label] { grid-row: 2; font-family: var(--font-data); font-size: 14px; }.report-table td[data-label]::before { content: attr(data-label); display: block; color: var(--text-3); font-family: var(--font); font-size: 10px; margin-bottom: 4px; }.report-pill { font-size: 9px; white-space: normal; } }
</style>
