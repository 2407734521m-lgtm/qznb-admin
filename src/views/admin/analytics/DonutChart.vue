<template>
  <div class="donut-wrap">
    <svg viewBox="0 0 200 200" role="img" :aria-label="centerLabel" class="donut-svg">
      <circle cx="100" cy="100" r="70" fill="none" class="donut-track" stroke-width="28" />
      <circle
        v-for="s in arcs"
        :key="s.label"
        cx="100"
        cy="100"
        r="70"
        fill="none"
        :stroke="s.color"
        stroke-width="28"
        :stroke-dasharray="`${s.len} ${CIRC - s.len}`"
        :stroke-dashoffset="s.offset"
        transform="rotate(-90 100 100)"
      >
        <title>{{ s.label }}：{{ s.value.toLocaleString() }}（{{ s.share }}%）</title>
      </circle>
      <text x="100" y="96" text-anchor="middle" class="donut-center">{{ centerLabel }}</text>
      <text x="100" y="116" text-anchor="middle" class="donut-total">{{ total.toLocaleString() }}</text>
    </svg>
    <ul class="donut-legend">
      <li v-for="s in arcs" :key="s.label">
        <i class="legend-dot" :style="{ background: s.color }" />{{ s.label }}：{{ s.value.toLocaleString() }}（{{ s.share }}%）
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
  export interface DonutSegment {
    label: string
    value: number
    color: string
  }

  const CIRC = 2 * Math.PI * 70

  const props = withDefaults(defineProps<{ segments: DonutSegment[]; centerLabel?: string }>(), {
    centerLabel: '累计内容'
  })

  const total = computed(() => props.segments.reduce((sum, s) => sum + s.value, 0))
  const arcs = computed(() => {
    let acc = 0
    return props.segments.map((s) => {
      const share = total.value > 0 ? (s.value / total.value) * 100 : 0
      const len = total.value > 0 ? (s.value / total.value) * CIRC : 0
      const offset = -acc
      acc += len
      return { ...s, len: Math.max(0, len - (len > 0 ? 1.5 : 0)), offset, share: share.toFixed(1) }
    })
  })
</script>

<style scoped>
  .donut-wrap {
    display: flex;
    gap: var(--deai-space-2);
    align-items: center;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .donut-track {
    stroke: var(--deai-border-subtle);
  }

  .donut-svg {
    width: 180px;
    height: 180px;
    flex: none;
  }

  .donut-center {
    font-size: 13px;
    fill: var(--deai-text-muted);
  }

  .donut-total {
    font-size: 18px;
    font-weight: 800;
    fill: var(--el-text-color-primary);
  }

  .donut-legend {
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: 12.5px;
    line-height: 2;
    color: var(--el-text-color-regular);
  }

  .legend-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
    margin-right: var(--deai-space-1);
  }
</style>
