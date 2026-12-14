<template>
  <ModalFrame :show="show" title="训练统计" eyebrow="从真实记录中，回顾训练节奏" :width="920" @update:show="emit('update:show', $event)">
    <p class="dialog-lead">按动作、模式与时间回顾训练时长。有效占比为有效时长 ÷ 实际时长，评分规则不同的记录不会混合生成评分趋势。</p>
    <div class="dashboard-filters" :class="{ 'has-custom-dates': dateFilter.preset === 'custom' }"><label>统计动作<select aria-label="统计动作" v-model="poseFilter"><option value="">全部动作</option><option v-for="name in poseOptions" :key="name">{{ name }}</option></select></label><label>统计模式<select aria-label="统计模式" v-model="modeFilter"><option value="">全部模式</option><option>训练模式</option><option>考核模式</option></select></label><DateRangeFilter v-model="dateFilter" label="统计时间"/></div>
    <div v-if="records.length" class="dashboard-filter-note"><span>近7天、近30天均包含今天。无完整日期的记录仅参与全部时间的统计。</span><button class="text-button" :disabled="!hasFilters" @click="resetFilters">清除筛选</button></div>
    <p v-if="dateFilter.from && dateFilter.to && dateFilter.from > dateFilter.to" class="notice-box" role="alert">起始日期不能晚于结束日期。</p>
    <p v-if="loading" role="status" class="chart-loading">正在读取训练记录…</p>
    <div v-else-if="errorMessage" class="notice-box" role="alert">{{ errorMessage }}<button class="text-button" @click="emit('retry')">重新加载</button></div>
    <div v-if="!loading && filteredRecords.length" class="dashboard-summary"><span><b>{{ filteredRecords.length }}</b> 次训练记录</span><span>累计有效时间 <b>{{ totalEffectiveTime }}</b></span><span>有效占比 <b>{{ totalRatio }}</b></span></div>
    <div v-show="!loading && filteredRecords.length > 0" class="charts-grid">
      <section class="chart-panel"><h3>拉伸训练有效时长统计 <span>单位：{{ chartUnit }}</span></h3><div ref="barChartRef" class="chart-box" role="img" :aria-label="'训练有效时长统计，共 ' + filteredRecords.length + ' 条记录'"></div></section>
      <section class="chart-panel"><h3>动作训练分布</h3><div ref="pieChartRef" class="chart-box" role="img" :aria-label="'动作训练分布：' + distributionText"></div></section>
    </div>
    <details v-if="!loading && filteredRecords.length" class="chart-data"><summary>查看统计明细</summary><ul><li v-for="(count, name) in poseCounts" :key="name"><span>{{ name }}</span><strong>{{ count }} 次</strong></li></ul><div class="detail-scroll"><table><caption>当前筛选结果，最近记录在前；零实际时长的有效占比以「—」显示。</caption><thead><tr><th>开始时间</th><th>动作</th><th>模式</th><th>实际时长</th><th>有效时长</th><th>有效占比</th></tr></thead><tbody><tr v-for="record in filteredRecords" :key="record.id"><td>{{ record.startTime || '未知时间' }}</td><td>{{ record.poseName || '未命名动作' }}</td><td>{{ record.mode || '训练模式' }}</td><td>{{ record.actualTime }}</td><td>{{ record.effectiveTime }}</td><td>{{ effectiveRatio(record) }}</td></tr></tbody></table></div></details>
    <div v-if="!loading && records.length && !filteredRecords.length" class="empty-state"><h3>没有符合条件的统计记录</h3><button class="btn btn-secondary" @click="resetFilters">查看全部统计</button></div>
    <div v-if="!loading && !errorMessage && !records.length" class="empty-state"><AppIcon name="chart"/><h3>完成训练后，再来看看进展</h3><p>这里将显示有效时长与动作分布。当前还没有可统计的训练记录。</p><button class="btn btn-primary" @click="emit('update:show', false)">返回并开始训练</button></div>
    <template #footer><button class="btn btn-secondary" @click="emit('update:show', false)">返回训练工作台</button></template>
  </ModalFrame>
</template>
<script setup>
import { ref, watch, nextTick, onUnmounted, computed } from 'vue';
import * as echarts from 'echarts/core';
import { BarChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, DataZoomComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import ModalFrame from '../ui/ModalFrame.vue';
import AppIcon from '../ui/AppIcon.vue';
import DateRangeFilter from '../ui/DateRangeFilter.vue';
import { formatTime, timeToSeconds, filterHistoryRecords, sortRecordsNewest, effectiveRatio } from '../../utils/time.js';

// 只注册现有统计所需的图表，减少首次页面加载的资源量。
echarts.use([BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, CanvasRenderer]);

const props = defineProps({
  show: Boolean,
  records: { type: Array, default: () => [] },
  loading: Boolean,
  errorMessage: String
});

const emit = defineEmits(['update:show', 'retry']);

const poseFilter = ref(''), modeFilter = ref('');
const dateFilter = ref({ preset: 'all', from: '', to: '' });
const hasFilters = computed(() => !!(poseFilter.value || modeFilter.value || dateFilter.value.preset !== 'all'));
const resetFilters = () => { poseFilter.value = ''; modeFilter.value = ''; dateFilter.value = { preset: 'all', from: '', to: '' }; };
const poseOptions = computed(() => [...new Set(props.records.map(r => r.poseName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')));
const filteredRecords = computed(() => sortRecordsNewest(filterHistoryRecords(props.records, { pose: poseFilter.value, mode: modeFilter.value, from: dateFilter.value.from, to: dateFilter.value.to })));
const effectiveTotal = computed(() => filteredRecords.value.reduce((sum, r) => sum + timeToSeconds(r.effectiveTime), 0));
const totalEffectiveTime = computed(() => formatTime(effectiveTotal.value));
const totalRatio = computed(() => { const actual = filteredRecords.value.reduce((sum, r) => sum + timeToSeconds(r.actualTime), 0); return actual > 0 ? (effectiveTotal.value / actual * 100).toFixed(1) + '%' : '—'; });
const chartUnit = computed(() => filteredRecords.value.some(r => timeToSeconds(r.effectiveTime) > 120) ? '分钟' : '秒');
const poseCounts = computed(() => filteredRecords.value.reduce((counts, r) => { const name = r.poseName || '未命名动作'; counts[name] = (counts[name] || 0) + 1; return counts; }, Object.create(null)));
const distributionText = computed(() => Object.entries(poseCounts.value).map(([name, count]) => name + ' ' + count + ' 次').join('，'));
const barChartRef = ref(null);
const pieChartRef = ref(null);

let barChart = null;
let pieChart = null;

// 复用同一份实例、打开时更新 setOption；关闭/卸载时 dispose 并解绑 resize
const renderCharts = () => {
  if (!props.show || props.loading || filteredRecords.value.length === 0) { disposeCharts(); return; }

  if (barChartRef.value?.clientWidth && barChartRef.value?.clientHeight) {
    if (!barChart) barChart = echarts.init(barChartRef.value);

    // ================= 数据逻辑（保持不变，只优化表现与交互） =================
    // 当前筛选结果逐条参与统计，按开始时间（旧记录按保存时间）正序展示。
    const sorted = [...filteredRecords.value].reverse();

    // 统一把有效时长换算为秒；字段缺失/异常按 0 处理，杜绝类型转换导致考核记录被误滤
    const toSec = (r) => {
      const sec = timeToSeconds(r.effectiveTime || '00:00');
      return Number.isFinite(sec) && sec >= 0 ? sec : 0;
    };
    const maxSec = Math.max(0, ...sorted.map(toSec));

    // 单位：全程 ≤ 2 分钟用秒，否则用分钟（纵轴标题明确标注，避免歧义）
    const useMinutes = maxSec > 120;
    const unit = useMinutes ? '分钟' : '秒';
    const fmtVal = (r) => {
      const sec = toSec(r);
      return useMinutes ? Number((sec / 60).toFixed(1)) : sec;
    };

    // 纵轴最大值向上取整到「1/2/5×10^n」档，避免大量留白、避免柱子过矮
    const niceCeil = (x) => {
      if (x <= 0) return 1;
      const pow = Math.pow(10, Math.floor(Math.log10(x)));
      const step = x <= 1 * pow ? 0.2 * pow
                 : x <= 2 * pow ? 0.5 * pow
                 : x <= 5 * pow ? 1 * pow
                 : 2 * pow;
      return Math.ceil(x / step) * step;
    };
    const yMax = niceCeil((maxSec * 1.15) / (useMinutes ? 60 : 1));

    // ================= 横轴：简洁的 M.D 日期（动作名移入 Tooltip，避免拥挤） =================
    // "8月16日" -> "8.16"；无日期时兜底；同日多条各自成格、互不合并
    const dateLabel = (r) => {
      const d = String(r.startTime || '').split(' ')[0] || '';
      const m = d.match(/^(\d{1,2})月(\d{1,2})日/);
      return m ? `${Number(m[1])}.${Number(m[2])}` : (d || '未知');
    };
    // 记录较多时默认只显示部分日期标签（每 labelStep 个显示一个），
    // 数据本身一条不丢，完整信息（日期时间/动作名/模式/时长）在 Tooltip 中查看
    const labelCapacity = Math.max(4, Math.floor(barChartRef.value.clientWidth / 55));
    const labelStep = Math.max(1, Math.ceil(sorted.length / labelCapacity));

    // 双系列：常规训练主色（绿）+ 考核模式紫色；非本模式的格子补 null（留空不绘制）
    const trainingData = sorted.map(r => (r.mode === '考核模式' ? null : fmtVal(r)));
    const examData = sorted.map(r => (r.mode === '考核模式' ? fmtVal(r) : null));

    // ================= dataZoom：现代浅色滑块（滚轮 + 拖动），不显示多余折线背景 =================
    const needSlider = sorted.length > 12;
    const dataZoom = [{ type: 'inside', start: 0, end: 100 }];
    if (needSlider) {
      dataZoom.push({
        type: 'slider',
        height: 28,          // 更高，更容易被发现与操作
        bottom: 6,
        start: 0,
        end: 100,
        borderColor: '#d3dae6',
        backgroundColor: '#f8fafc',
        fillerColor: 'rgba(37, 99, 235, 0.14)', // 选中区间高亮
        // 关闭滑块内置的迷你折线背景，消除底部「疑似残留折线图」的视觉噪音
        dataBackground: { lineStyle: { color: 'transparent' }, areaStyle: { color: 'transparent' } },
        // 明显的左右拖动手柄（白底 + 蓝描边 + 柔和阴影，不刺眼）
        handleStyle: { color: '#ffffff', borderColor: '#386a9c', borderWidth: 2, shadowBlur: 6, shadowColor: 'rgba(37, 99, 235, 0.30)', shadowOffsetY: 2 },
        // 中部拖动条，明确「整体平移窗口」的可操作区域
        moveHandleSize: 8,
        moveHandleStyle: { color: '#386a9c' },
        textStyle: { color: '#64776e', fontSize: 12 },
        emphasis: { handleStyle: { color: '#eaf1ff', borderColor: '#386a9c', borderWidth: 2, shadowBlur: 8, shadowColor: 'rgba(37, 99, 235, 0.40)' } },
        brushSelect: false,
        showDataShadow: false
      });
    }

    barChart.setOption({
      animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      legend: { data: ['训练模式', '考核模式'], top: 12, itemWidth: 16, itemHeight: 10, textStyle: { color: '#536960', fontSize: 12 } },
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          if (!Array.isArray(params) || params.length === 0) return '';
          const rec = sorted[params[0].dataIndex];
          const sec = toSec(rec);
          const mode = rec.mode === '考核模式' ? '考核模式' : '训练模式';
          // Tooltip 展示完整日期时间、动作名称、模式与有效时长
          return `${rec.startTime || '未知时间'} · ${rec.poseName || '未知动作'}\n${mode}：${fmtVal(rec)} ${unit}（${formatTime(sec)}）`;
        }
      },
      grid: { left: 44, right: 16, top: 48, bottom: needSlider ? 58 : 36 },
      xAxis: {
        type: 'category',
        data: sorted.map(dateLabel),
        axisLine: { lineStyle: { color: '#d3dae6' } },
        axisTick: { alignWithLabel: true },
        axisLabel: { color: '#536960', fontSize: 12, margin: 12, interval: (i) => i % labelStep === 0 }
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: yMax,
        splitLine: { lineStyle: { color: '#e6eaf2' } },
        axisLabel: { color: '#64776e', fontSize: 12 }
      },
      dataZoom,
      series: [
        {
          name: '训练模式',
          type: 'bar',
          data: trainingData,
          itemStyle: { color: '#147d70', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 28,
          barCategoryGap: '18%',
          barGap: '0%'
        },
        {
          name: '考核模式',
          type: 'bar',
          data: examData,
          itemStyle: { color: '#386a9c', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 28,
          barCategoryGap: '18%',
          barGap: '0%'
        }
      ]
    }, { replaceMerge: ['dataZoom'] });
  }

  if (pieChartRef.value?.clientWidth && pieChartRef.value?.clientHeight) {
    if (!pieChart) pieChart = echarts.init(pieChartRef.value);
    const pieData = Object.entries(poseCounts.value).map(([name, value]) => ({ name, value }));

    pieChart.setOption({
      animation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      tooltip: { trigger: 'item', renderMode: 'richText', formatter: '{b}: {c} 次 ({d}%)' },
      legend: { type: 'scroll', bottom: 8, textStyle: { color: '#536960', fontSize: 12 } },
      color: ['#386a9c', '#147d70', '#8ca77c', '#b28a48', '#71817e', '#ac665f'],
      series: [{
        type: 'pie', radius: ['38%', '62%'], center: ['50%', '48%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: false, position: 'center' },
        emphasis: { label: { show: true, fontSize: 16, fontWeight: 'bold', color: '#0f172a' } },
        data: pieData
      }]
    });
  }
};

const disposeCharts = () => {
  if (barChart) { barChart.dispose(); barChart = null; }
  if (pieChart) { pieChart.dispose(); pieChart = null; }
};

const handleResize = () => {
  if (barChart) barChart.resize();
  if (pieChart) pieChart.resize();
};

let chartObserver = null;
const stopObserving = () => {
  window.removeEventListener('resize', handleResize);
  chartObserver?.disconnect();
  chartObserver = null;
};
watch(() => props.show, async show => {
  stopObserving();
  if (show) {
    await nextTick();
    if (!props.show) return;
    renderCharts();
    window.addEventListener('resize', handleResize);
    chartObserver = new ResizeObserver(handleResize);
    if (barChartRef.value) chartObserver.observe(barChartRef.value);
    if (pieChartRef.value) chartObserver.observe(pieChartRef.value);
  } else disposeCharts();
}, { immediate: true });
watch(() => [filteredRecords.value, props.loading], async () => {
  if (props.show) { await nextTick(); renderCharts(); }
});
onUnmounted(() => { stopObserving(); disposeCharts(); });
</script>
<style scoped>
.dashboard-summary { display: flex; justify-content: space-between; gap: 20px; padding-bottom: 20px; font-size: 12px; color: var(--text-2); }.dashboard-summary b { font-family: var(--font-data); color: var(--accent); font-size: 18px; padding: 0 4px; }.charts-grid { display: grid; gap: 18px; grid-template-columns: 1fr 1fr; }.chart-box { min-width: 0; width: 100%; height: 300px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 9px; }.chart-loading { padding: 30px; text-align: center; color: var(--text-2); }.chart-data { margin-top: 20px; font-size: 12px; }.chart-data summary { cursor: pointer; color: var(--accent); min-height: 44px; padding: 12px 0; }.chart-data ul { list-style: none; padding: 0; }.chart-data li { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--border); }.chart-data strong { font-family: var(--font-data); }
@media(max-width:700px) { .charts-grid { grid-template-columns: 1fr; }.chart-box { height: 280px; }.dashboard-summary { flex-direction: column; gap: 5px; } }
.chart-panel { min-width: 0; }.chart-panel h3 { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 14px; margin: 0 0 10px; line-height: 1.6; }.chart-panel h3 span { font-size: 12px; color: var(--text-2); font-weight: 400; }.dashboard-summary { flex-wrap: wrap; }.dashboard-filters { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }.dashboard-filters label { display: grid; gap: 6px; font-size: 12px; min-width: 0; }.dashboard-filters select { min-width: 0; width: 100%; min-height: 44px; padding: 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--text-1); font: inherit; }.detail-scroll { overflow-x: auto; }.detail-scroll table { border-collapse: collapse; width: 100%; text-align: left; }.detail-scroll caption { text-align: left; color: var(--text-2); line-height: 1.6; padding: 10px 0; }.detail-scroll th,.detail-scroll td { padding: 10px 8px; border-bottom: 1px solid var(--border); white-space: nowrap; font-size: 12px; }

.dashboard-filters.has-custom-dates { grid-template-columns: repeat(5, minmax(0, 1fr)); }
@media(max-width:900px) { .dashboard-filters,.dashboard-filters.has-custom-dates { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.dashboard-filter-note { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin: -8px 0 18px; font-size: 12px; color: var(--text-2); line-height: 1.6; }.dashboard-filter-note span { flex: 1; }.dashboard-filter-note button { flex-shrink: 0; }
</style>
