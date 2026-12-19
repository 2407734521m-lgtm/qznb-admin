<template>
  <div class="line-chart">
    <svg viewBox="0 0 720 240" role="img" :aria-label="ariaLabel" class="line-svg">
      <line v-for="t in ticks" :key="t.v" :x1="PAD_L" :x2="712" :y1="t.y" :y2="t.y" stroke="#eee" stroke-width="1" />
      <text v-for="t in ticks" :key="'t' + t.v" :x="PAD_L - 6" :y="t.y + 4" text-anchor="end" class="axis-text">{{ t.v }}</text>
      <path v-for="s in lines" :key="s.key + '-area'" :d="s.area" :fill="s.color" fill-opacity="0.08" />
      <polyline v-for="s in lines" :key="s.key" :points="s.points" fill="none" :stroke="s.color" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <line :x1="PAD_L" :x2="712" :y1="BASE_Y" :y2="BASE_Y" stroke="#ddd" stroke-width="1" />
      <text v-for="l in xLabels" :key="l.text + l.x" :x="l.x" :y="232" text-anchor="middle" class="axis-text">{{ l.text }}</text>
    </svg>
    <div class="legend">
      <span v-for="s in series" :key="s.key" class="legend-item">
        <i class="legend-dot" :style="{ background: s.color }" />{{ s.label }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  export interface LineSeries {
    key: string
    label: string
    color: string
    values: number[]
  }

  const PAD_L = 40
  const PAD_T = 10
  const PAD_B = 26
  const BASE_Y = 240 - PAD_B

  const props = withDefaults(defineProps<{ labels: string[]; series: LineSeries[]; ariaLabel?: string }>(), {
    ariaLabel: '趋势图'
  })

  const maxVal = computed(() => Math.max(1, ...props.series.flatMap((s) => s.values)))
  const xOf = (i: number) => {
    const n = props.labels.length
    return n <= 1 ? PAD_L : PAD_L + (i * (712 - PAD_L)) / (n - 1)
  }
  const yOf = (v: number) => PAD_T + (1 - v / maxVal.value) * (BASE_Y - PAD_T)

  const lines = computed(() =>
    props.series.map((s) => {
      const pts = s.values.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`)
      const area =
        pts.length === 0
          ? ''
          : `M ${pts[0].replace(',', ' ')} ` +
            pts.map((p) => `L ${p.replace(',', ' ')}`).join(' ') +
            ` L ${xOf(s.values.length - 1).toFixed(1)},${BASE_Y} L ${xOf(0).toFixed(1)},${BASE_Y} Z`
      return { ...s, points: pts.join(' '), area }
    })
  )
  const ticks = computed(() =>
    [0, 0.5, 1].map((f) => ({ v: Math.round(maxVal.value * f), y: yOf(maxVal.value * f) }))
  )
  // 横轴标签太密时隔取，最多约 10 个
  const xLabels = computed(() => {
    const n = props.labels.length
    const step = Math.max(1, Math.ceil(n / 10))
    return props.labels
      .map((text, i) => ({ text, x: xOf(i), i }))
      .filter((l) => l.i % step === 0 || l.i === n - 1)
  })
</script>

<style scoped>
  .line-chart {
    margin-top: 8px;
  }

  .line-svg {
    width: 100%;
    height: auto;
    display: block;
  }

  .axis-text {
    font-size: 10px;
    fill: #999;
  }

  .legend {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    margin-top: 6px;
    font-size: 12px;
    color: var(--el-text-color-regular);
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .legend-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    display: inline-block;
  }
</style>
