<template>
  <Transition name="modal-fade">
    <div v-if="show" class="modal-overlay">
      <div class="modal-content" style="max-width: 800px;">
        <h3 class="modal-title" style="color: var(--primary-hover);">📈 ECharts 前端图表渲染测试</h3>

        <div class="modal-text dash-wrap">
          <div v-if="records.length === 0" style="text-align: center; padding: 40px 20px; color: var(--text-3); font-size: 16px; width: 100%;">
            暂无训练数据，做几次拉伸再来看看你的专属图表吧！
          </div>

          <div v-show="records.length > 0" ref="barChartRef" class="chart-box"></div>
          <div v-show="records.length > 0" ref="pieChartRef" class="chart-box"></div>
        </div>

        <div style="text-align: center; margin-top: 10px;">
          <button class="btn btn-info dash-close" @click="emit('update:show', false)">关 闭 看 板</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref, watch, nextTick, onUnmounted } from 'vue';
import * as echarts from 'echarts';
import { formatTime, timeToSeconds } from '../../utils/time.js';

const props = defineProps({
  show: Boolean,
  records: { type: Array, default: () => [] }
});

const emit = defineEmits(['update:show']);

const barChartRef = ref(null);
const pieChartRef = ref(null);

let barChart = null;
let pieChart = null;

// 复用同一份实例、打开时更新 setOption；关闭/卸载时 dispose 并解绑 resize
const renderCharts = () => {
  if (props.records.length === 0) return;

  if (barChartRef.value) {
    if (barChart) { barChart.dispose(); barChart = null; }
    barChart = echarts.init(barChartRef.value);

    // ================= 数据逻辑（保持不变，只优化表现与交互） =================
    // 真实历史记录：全部参与统计（不因美化丢弃任何一条），按 id 升序 = 时间正序
    const sorted = [...props.records].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));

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
    const labelStep = Math.max(1, Math.ceil(sorted.length / 16));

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
        handleStyle: { color: '#ffffff', borderColor: '#2563eb', borderWidth: 2, shadowBlur: 6, shadowColor: 'rgba(37, 99, 235, 0.30)', shadowOffsetY: 2 },
        // 中部拖动条，明确「整体平移窗口」的可操作区域
        moveHandleSize: 8,
        moveHandleStyle: { color: '#2563eb' },
        textStyle: { color: '#94a3b8', fontSize: 11 },
        emphasis: { handleStyle: { color: '#eaf1ff', borderColor: '#2563eb', borderWidth: 2, shadowBlur: 8, shadowColor: 'rgba(37, 99, 235, 0.40)' } },
        brushSelect: false
      });
    }

    barChart.setOption({
      title: { text: '拉伸训练有效时长统计', left: 'center', textStyle: { color: '#52617a', fontSize: 15, fontWeight: 600 } },
      legend: { data: ['训练模式', '考核模式'], top: 30, itemWidth: 16, itemHeight: 10, textStyle: { color: '#52617a', fontSize: 13 } },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          if (!Array.isArray(params) || params.length === 0) return '';
          const rec = sorted[params[0].dataIndex];
          const sec = toSec(rec);
          const mode = rec.mode === '考核模式' ? '考核模式' : '训练模式';
          // Tooltip 展示完整日期时间、动作名称、模式与有效时长
          return `<b>${rec.startTime || '未知时间'}</b> · ${rec.poseName || '未知动作'}<br/>${mode}：${fmtVal(rec)} ${unit}（${formatTime(sec)}）`;
        }
      },
      grid: { left: 52, right: 20, top: 66, bottom: needSlider ? 58 : 32 },
      xAxis: {
        type: 'category',
        data: sorted.map(dateLabel),
        axisLine: { lineStyle: { color: '#d3dae6' } },
        axisTick: { alignWithLabel: true },
        axisLabel: { color: '#52617a', fontSize: 11, margin: 12, interval: (i) => i % labelStep === 0 }
      },
      yAxis: {
        type: 'value',
        name: `有效时长（${unit}）`,
        nameTextStyle: { color: '#94a3b8', align: 'right', padding: [0, 0, 6, 0] },
        min: 0,
        max: yMax,
        splitLine: { lineStyle: { color: '#e6eaf2' } },
        axisLabel: { color: '#94a3b8' }
      },
      dataZoom,
      series: [
        {
          name: '训练模式',
          type: 'bar',
          data: trainingData,
          itemStyle: { color: '#10b981', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 28,
          barCategoryGap: '18%',
          barGap: '0%'
        },
        {
          name: '考核模式',
          type: 'bar',
          data: examData,
          itemStyle: { color: '#7c5cf0', borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 28,
          barCategoryGap: '18%',
          barGap: '0%'
        }
      ]
    });
  }

  if (pieChartRef.value) {
    if (pieChart) { pieChart.dispose(); pieChart = null; }
    pieChart = echarts.init(pieChartRef.value);
    const poseCounts = {};
    props.records.forEach(r => { poseCounts[r.poseName] = (poseCounts[r.poseName] || 0) + 1; });
    const pieData = Object.keys(poseCounts).map(key => ({ name: key, value: poseCounts[key] }));

    pieChart.setOption({
      title: { text: '拉伸部位偏好', left: 'center', textStyle: { color: '#52617a', fontSize: 15, fontWeight: 600 } },
      tooltip: { trigger: 'item' },
      color: ['#2563eb', '#10b981', '#7c5cf0', '#f59e0b', '#94a3b8', '#ef4444'],
      series: [{
        type: 'pie', radius: ['40%', '70%'],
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

watch(() => props.show, async (val) => {
  if (val) {
    await nextTick(); // 等弹窗渲染完成、容器非零尺寸后再初始化
    renderCharts();
    window.addEventListener('resize', handleResize);
  } else {
    window.removeEventListener('resize', handleResize);
    disposeCharts();
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  disposeCharts();
});
</script>

<style scoped>
/* 弹窗内容较高时允许滚动，避免饼图等底部内容被裁切（仅作用于数据看板弹窗） */
.modal-overlay { overflow-y: auto; }
.modal-overlay .modal-content { margin: auto; }

.dash-wrap { padding: 20px; border: none; background: transparent; display: flex; flex-wrap: wrap; gap: 20px; justify-content: center; max-height: none; overflow: visible; }
.chart-box {
  width: 100%;
  height: 280px;
  background: var(--surface-2);
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  padding: 8px;
  box-sizing: border-box;
}
.dash-close { width: 100%; font-size: 16px; padding: 13px; font-weight: 700; background: var(--primary-soft); color: var(--primary-hover); border-radius: 999px; }
.dash-close:hover { background: #dce8ff; color: var(--primary-hover); }
</style>
