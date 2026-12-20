<template>
  <svg :width="width" :height="height" viewBox="0 0 120 36" aria-hidden="true" class="sparkline">
    <polyline :points="points" fill="none" :stroke="color" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
  </svg>
</template>

<script setup lang="ts">
  const props = withDefaults(defineProps<{ values: number[]; color?: string; width?: number; height?: number }>(), {
    color: '#b48df3',
    width: 120,
    height: 36
  })

  const points = computed(() => {
    const vals = props.values
    if (vals.length === 0) return ''
    const max = Math.max(1, ...vals)
    const min = Math.min(0, ...vals)
    const span = max - min || 1
    return vals
      .map((v, i) => {
        const x = vals.length <= 1 ? 60 : (i * 120) / (vals.length - 1)
        const y = 33 - ((v - min) / span) * 30
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')
  })
</script>

<style scoped>
  .sparkline {
    display: block;
    margin-top: var(--deai-space-1);
  }
</style>
