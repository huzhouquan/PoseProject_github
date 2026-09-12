<template>
  <Transition name="modal-fade">
    <div v-if="show" class="modal-overlay">
      <div class="modal-content" style="max-width: 760px;">
        <h3 class="modal-title" style="color: var(--purple);">📊 我的拉伸训练记录</h3>

        <div class="modal-text" style="padding: 0; border: none; background: transparent;">
          <div v-if="records.length > 0" class="hist-toolbar">
            <label class="hist-check-label">
              <input type="checkbox" v-model="selectAll" class="hist-check"> 全选
            </label>
            <div>
              <button class="hist-btn hist-del-selected" @click="onDeleteSelected" :disabled="selected.length === 0" :style="{ opacity: selected.length === 0 ? 0.5 : 1, cursor: selected.length === 0 ? 'not-allowed' : 'pointer' }">🗑️ 删除选中</button>
              <button class="hist-btn hist-del-all" @click="emit('delete-all')">🚨 一键清空</button>
            </div>
          </div>

          <div v-if="records.length === 0" class="hist-empty">
            暂无训练数据，赶快开始你的第一次拉伸吧！
          </div>

          <div v-else class="hist-scroll">
            <table class="hist-table">
              <thead>
                <tr>
                  <th style="width: 42px; text-align: center;"></th>
                  <th>开始时间</th>
                  <th>动作名称</th>
                  <th>模式</th>
                  <th>实际时长</th>
                  <th>有效时长</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="record in records" :key="record.id">
                  <td style="text-align: center;">
                    <input type="checkbox" :value="record.id" v-model="selected" class="hist-check">
                  </td>
                  <td class="hist-time">{{ record.startTime }}</td>
                  <td class="hist-name">{{ record.poseName }}</td>
                  <td class="hist-mode" :style="{ color: record.mode === '考核模式' ? 'var(--purple)' : 'var(--primary-hover)' }">
                    {{ record.mode || '训练模式' }}
                  </td>
                  <td class="hist-time">{{ record.actualTime }}</td>
                  <td class="hist-effective">{{ record.effectiveTime }}</td>
                  <td class="hist-actions">
                    <button class="hist-btn hist-view" @click="emit('view-report', record)">📄 详情</button>
                    <button class="hist-del-one" @click="emit('delete-one', record.id)">删除</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div style="text-align: center; margin-top: 20px;">
          <button class="btn btn-info hist-close" @click="emit('update:show', false)">关 闭</button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref, computed, watch } from 'vue';

const props = defineProps({
  show: Boolean,
  records: { type: Array, default: () => [] }
});

const emit = defineEmits(['update:show', 'delete-one', 'delete-selected', 'delete-all', 'view-report']);

// 选中状态仅在弹窗内维护；父级删除记录后按 records 变化同步修剪
const selected = ref([]);

const selectAll = computed({
  get: () => props.records.length > 0 && selected.value.length === props.records.length,
  set: (val) => {
    selected.value = val ? props.records.map(r => r.id) : [];
  }
});

watch(() => props.records, (recs) => {
  selected.value = selected.value.filter(id => recs.some(r => r.id === id));
});

const onDeleteSelected = () => {
  emit('delete-selected', [...selected.value]);
};
</script>

<style scoped>
.hist-toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; padding: 0 10px; }
.hist-check-label { cursor: pointer; display: inline-flex; align-items: center; gap: 8px; color: var(--text-2); font-weight: 600; font-size: 15px; }
.hist-check { width: 17px; height: 17px; cursor: pointer; accent-color: var(--purple); }

.hist-empty { text-align: center; padding: 40px 20px; color: var(--text-3); font-size: 16px; }

.hist-scroll { max-height: 350px; overflow-y: auto; border: 1px solid var(--border); border-radius: var(--radius-md); }
.hist-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 15px; }
.hist-table thead { position: sticky; top: 0; background: var(--surface-2); z-index: 1; }
.hist-table th { padding: 12px; font-weight: 700; color: var(--text-2); border-bottom: 1px solid var(--border); font-size: 13.5px; }
.hist-table td { padding: 12px; border-bottom: 1px solid var(--border); }
.hist-table tbody tr { transition: background-color .15s var(--ease); }
.hist-table tbody tr:hover { background: var(--surface-2); }
.hist-time { color: var(--text-2); }
.hist-name { font-weight: 600; color: var(--text-1); }
.hist-mode { font-weight: 700; }
.hist-effective { color: var(--accent-hover); font-weight: 700; }
.hist-actions { white-space: nowrap; }

.hist-btn { border-radius: 8px; padding: 6px 12px; font-weight: 600; cursor: pointer; font-size: 13.5px; transition: transform .15s var(--ease), box-shadow .15s var(--ease), background-color .15s var(--ease); border: 1px solid transparent; }
.hist-btn:hover { transform: translateY(-1px); box-shadow: var(--shadow-sm); }
.hist-btn:disabled { opacity: .5; cursor: not-allowed; transform: none; box-shadow: none; }
.hist-view { background: var(--primary-soft); border-color: rgba(37, 99, 235, .22); color: var(--primary-hover); margin-right: 8px; }
.hist-del-selected { background: var(--warning-soft); border-color: rgba(245, 158, 11, .30); color: #b45309; margin-right: 8px; }
.hist-del-all { background: var(--danger-soft); border-color: rgba(239, 68, 68, .28); color: var(--danger); }
.hist-del-one { background: none; border: none; color: var(--danger); text-decoration: underline; cursor: pointer; padding: 6px 4px; font-size: 13.5px; }

.hist-close { width: 100%; font-size: 16px; padding: 13px; font-weight: 700; background: var(--primary-soft); color: var(--primary-hover); border-radius: 999px; }
.hist-close:hover { background: #dce8ff; color: var(--primary-hover); }
</style>
