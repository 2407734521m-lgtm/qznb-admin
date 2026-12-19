<template>
  <div class="bar-chart">
    <svg viewBox="0 0 720 240" role="img" :aria-label="ariaLabel" class="bar-svg">
      <line v-for="t in ticks" :key="t.v" :x1="PAD_L" :x2="712" :y1="t.y" :y2="t.y" stroke="#eee" stroke-width="1" />
      <text v-for="t in ticks" :key="'t' + t.v" :x="PAD_L - 6" :y="t.y + 4" text-anchor="end" class="axis-text">{{ t.v }}</text>
      <rect v-for="b in bars" :key="b.label + b.x" :x="b.x" :y="b.y" :width="b.w" :height="b.h" :fill="color" rx="2">
        <title>{{ b.label }}：{{ b.value }}</title>
      </rect>
      <line :x1="PAD_L" :x2="712" :y1="BASE_Y" :y2="BASE_Y" stroke="#ddd" stroke-width="1" />
      <text v-for="l in xLabels" :key="l.text + l.x" :x="l.x" :y="232" text-anchor="middle" class="axis-text">{{ l.text }}</text>
    </svg>
  </div>
</template>

<script setup lang="ts">
  const PAD_L = 40
  const PAD_T = 10
  const PAD_B = 26
  const BASE_Y = 240 - PAD_B

  const props = withDefaults(
    defineProps<{ labels: string[]; values: number[]; color?: string; ariaLabel?: string }>(),
    { color: '#5b8def', ariaLabel: '柱状图' }
  )

  const maxVal = computed(() => Math.max(1, ...props.values))
  const yOf = (v: number) => PAD_T + (1 - v / maxVal.value) * (BASE_Y - PAD_T)

  const bars = computed(() => {
    const n = props.values.length
    const slot = n === 0 ? 0 : (712 - PAD_L) / n
    return props.values.map((v, i) => ({
      x: PAD_L + i * slot + slot * 0.15,
      y: yOf(v),
      w: Math.max(2, slot * 0.7),
      h: Math.max(0, BASE_Y - yOf(v)),
      label: props.labels[i] ?? '',
      value: v
    }))
  })
  const ticks = computed(() =>
    [0, 0.5, 1].map((f) => ({ v: Math.round(maxVal.value * f), y: yOf(maxVal.value * f) }))
  )
  const xLabels = computed(() => {
    const n = props.labels.length
    const step = Math.max(1, Math.ceil(n / 10))
    return props.labels
      .map((text, i) => ({ text, x: PAD_L + (i + 0.5) * ((712 - PAD_L) / Math.max(1, n)), i }))
      .filter((l) => l.i % step === 0 || l.i === n - 1)
  })
</script>

<style scoped>
  .bar-chart {
    margin-top: 8px;
  }

  .bar-svg {
    width: 100%;
    height: auto;
    display: block;
  }

  .axis-text {
    font-size: 10px;
    fill: #999;
  }
</style>
