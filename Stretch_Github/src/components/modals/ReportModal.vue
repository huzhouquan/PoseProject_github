<template>
  <Transition name="modal-fade">
    <div v-if="show" class="modal-overlay" style="z-index: 10000;">
      <div class="modal-content" style="max-width: 660px;">
        <h3 class="modal-title" style="color: var(--text-1);">🩺 AI 拉伸动作诊断报告</h3>

        <div v-if="report" class="modal-text report-body">
          <div class="report-summary">
            <div><strong>🎯 动作：</strong>{{ report.poseName }}</div>
            <div><strong>⏱️ 有效时长：</strong><span class="report-effective">{{ report.effectiveTime }}</span></div>
            <div><strong>🏆 综合得分：</strong><span class="report-score">{{ report.score }} 分</span></div>
          </div>

          <div v-if="report.jointAnalysis && !report.jointAnalysis.message && report.score < 85" class="report-tip report-tip-warn">
            <strong>💡 算法提示：</strong> {{ report.advice || '代码运行正常，已获取基础关节坐标系。' }}
          </div>
          <div v-else-if="report.score >= 85" class="report-tip report-tip-good">
            <strong>💡 算法提示：</strong> 坐标点拟合度较高，浏览器渲染引擎工作正常。
          </div>

          <h4 class="report-sub">🧬 骨骼角度多维分析</h4>

          <div v-if="report.jointAnalysis && report.jointAnalysis.message" class="report-message">
            {{ report.jointAnalysis.message }}
          </div>

          <table v-else class="report-table">
            <thead>
              <tr>
                <th style="border-radius: 10px 0 0 0;">监测部位</th>
                <th>当前角度</th>
                <th>目标角度</th>
                <th>偏差</th>
                <th style="border-radius: 0 10px 0 0;">状态评估</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(detail, key) in report.jointAnalysis" :key="key">
                <td class="report-part">{{ detail.name }}</td>
                <td style="color: var(--text-2);">{{ detail.currentAngle }}°</td>
                <td style="color: var(--text-3);">{{ detail.targetAngle }}°</td>
                <td class="report-diff">{{ detail.diff }}°</td>
                <td>
                  <span class="report-pill" :style="{
                    background: detail.status.includes('优秀') ? 'var(--accent-soft)' : (detail.status.includes('不到位') ? 'var(--warning-soft)' : (detail.status.includes('盲区') ? 'var(--surface-3)' : 'var(--danger-soft)')),
                    color: detail.status.includes('优秀') ? 'var(--accent-hover)' : (detail.status.includes('不到位') ? '#b45309' : (detail.status.includes('盲区') ? 'var(--text-3)' : 'var(--danger)'))
                  }">{{ detail.status }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style="text-align: center;">
          <button class="btn report-close" @click="emit('update:show', false)">收起报告</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
defineProps({
  show: Boolean,
  report: { type: Object, default: null }
});

const emit = defineEmits(['update:show']);
</script>

<style scoped>
.report-body { background: var(--surface-2); border: 1px solid var(--border); box-shadow: none; padding: 20px; }

.report-summary { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; font-size: 15px; color: var(--text-2); }
.report-effective { color: var(--accent-hover); font-weight: 700; }
.report-score { color: var(--primary); font-weight: 700; }

.report-tip { padding: 12px 14px; border-radius: 10px; margin-bottom: 18px; font-size: 14px; line-height: 1.6; }
.report-tip-warn { background: var(--warning-soft); border-left: 4px solid var(--warning); color: #92400e; }
.report-tip-good { background: var(--accent-soft); border-left: 4px solid var(--accent); color: var(--accent-hover); }

.report-sub { margin: 0 0 10px; color: var(--text-2); font-weight: 650; font-size: 15px; }
.report-message { text-align: center; color: var(--text-3); padding: 20px; }

.report-table { width: 100%; border-collapse: collapse; font-size: 14px; text-align: center; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
.report-table thead { background: var(--surface-2); color: var(--text-2); }
.report-table th { padding: 10px; font-weight: 700; font-size: 13px; border-bottom: 1px solid var(--border); }
.report-table td { padding: 10px; border-bottom: 1px solid var(--border); }
.report-table tbody tr:last-child td { border-bottom: none; }
.report-part { font-weight: 600; color: var(--text-1); }
.report-diff { color: var(--danger); font-weight: 700; }

.report-pill { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }

.report-close { background: var(--surface-3); color: var(--text-2); width: 100%; font-size: 16px; padding: 12px; font-weight: 700; border-radius: 999px; justify-content: center; }
.report-close:hover { background: #e6ebf3; color: var(--text-1); }
</style>
