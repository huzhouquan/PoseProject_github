import { ref } from 'vue';

// 保证同时打开历史与报告时，仅最上层对话框响应键盘与读屏。
export const activeModalIds = ref([]);
