<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="app-icon">
    <template v-if="name === 'pose'"><circle cx="12" cy="4" r="2"/><path d="M12 6v7M4 9h16M12 13l-5 8m5-8 5 8"/><circle cx="12" cy="9" r="1"/></template>
    <template v-else-if="name === 'camera'"><rect x="3" y="6" width="14" height="12" rx="3"/><path d="m17 10 4-3v10l-4-3"/></template>
    <template v-else-if="name === 'play'"><path d="m9 5 11 7-11 7Z"/></template>
    <template v-else-if="name === 'stop'"><rect x="6" y="6" width="12" height="12" rx="2"/></template>
    <template v-else-if="name === 'history'"><path d="M3 11a9 9 0 1 1 2.6 7M3 4v7h7m2-4v5l3 2"/></template>
    <template v-else-if="name === 'chart'"><path d="M4 3v17h17M8 16v-5m5 5V7m5 9V4"/></template>
    <template v-else-if="name === 'help'"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1.5 1-1.5 1-1.5 2m0 3h.01"/></template>
    <template v-else-if="name === 'shield'"><path d="m12 3 8 3v5c0 6-8 10-8 10S4 17 4 11V6Z"/><path d="m8 11 3 3 5-5"/></template>
    <template v-else-if="name === 'check'"><path d="m5 12 4 4L19 6"/></template>
    <template v-else-if="name === 'arrow'"><path d="M4 12h16m-6-6 6 6-6 6"/></template>
    <template v-else-if="name === 'chevron'"><path d="m6 9 6 6 6-6"/></template>
    <template v-else-if="name === 'close'"><path d="m6 6 12 12M18 6 6 18"/></template>
    <template v-else-if="name === 'mic'"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/></template>
    <template v-else-if="name === 'settings'"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--surface)"/><circle cx="16" cy="17" r="3" fill="var(--surface)"/></template>
    <template v-else-if="name === 'clock'"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></template>
    <template v-else-if="name === 'alert'"><path d="m12 3 10 18H2Zm0 6v5m0 3h.01"/></template>
    <template v-else-if="name === 'file'"><path d="M14 3H5v18h14V8Zm0 0v5h5M8 12h8m-8 4h6"/></template>
  </svg>
</template>
<script setup>
defineProps({ name: String });
</script>
<style scoped>.app-icon { width: 20px; height: 20px; flex: none; vertical-align: middle; }</style>
