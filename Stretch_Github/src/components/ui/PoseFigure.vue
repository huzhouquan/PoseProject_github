<template>
  <svg viewBox="0 0 260 300" fill="none" aria-hidden="true" class="pose-figure">
    <g class="figure-guides" stroke="currentColor" opacity=".18"><path d="M30 38h15M30 38v15m185-15h15v15M30 247v15h15m170 0h15v-15"/><path d="M42 150h176" stroke-dasharray="3 7"/></g>
    <g stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="130" cy="57" r="17"/><path d="M130 74v24m-40 5h80m-80 0-40 4-25-4m145 0 40 4 25-4M90 103l14 75h52l14-75m-66 75-12 45-8 43m72-88 12 45 8 43m-92 0H70m106 0h14"/></g>
    <g fill="var(--stage, #202b2d)" stroke="currentColor" stroke-width="2"><circle v-for="([x,y], i) in points" :key="i" :cx="x" :cy="y" r="4.5"/></g>
    <path d="M90 130a27 27 0 0 1-27-23m107 23a27 27 0 0 0 27-23" stroke="currentColor" opacity=".5" stroke-dasharray="3 4"/>
  </svg>
</template>
<script setup>
const points = [[90,103],[170,103],[50,107],[210,107],[25,103],[235,103],[104,178],[156,178],[92,223],[168,223],[84,266],[176,266]];
</script>
