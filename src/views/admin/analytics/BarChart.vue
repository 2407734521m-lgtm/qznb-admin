<template>
  <div class="bar-chart">
    <svg viewBox="0 0 720 240" role="img" :aria-label="ariaLabel" class="bar-svg">
      <line v-for="t in ticks" :key="t.v" :x1="PAD_L" :x2="712" :y1="t.y" :y2="t.y" class="grid-line" />
      <text v-for="t in ticks" :key="'t' + t.v" :x="PAD_L - 6" :y="t.y + 4" text-anchor="end" class="axis-text">{{ t.v.toLocaleString() }}</text>
      <rect v-for="b in bars" :key="b.label + b.x" :x="b.x" :y="b.y" :width="b.w" :height="b.h" :fill="color" rx="2">
        <title>{{ b.label }}：{{ b.value.toLocaleString() }}</title>
      </rect>
      <line :x1="PAD_L" :x2="712" :y1="BASE_Y" :y2="BASE_Y" class="axis-line" />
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
    { color: '#b48df3', ariaLabel: '柱状图' }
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
  // Y 轴只出整数刻度：步进取整，刻度值与刻度位置一一对应（旧写法 f=0.5 时
  // 标签 Math.round 后与位置错位，且百分比类小数最大值会出半值刻度）。
  const ticks = computed(() => {
    const top = Math.ceil(maxVal.value)
    const step = Math.max(1, Math.ceil(top / 4))
    const out: { v: number; y: number }[] = []
    for (let v = 0; v <= top; v += step) out.push({ v, y: yOf(v) })
    if (out[out.length - 1].v !== top) out.push({ v: top, y: yOf(top) })
    return out
  })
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
    margin-top: var(--deai-space-1);
  }

  .grid-line {
    stroke: var(--deai-border-subtle);
    stroke-width: 0.5;
  }

  .axis-line {
    stroke: var(--deai-border-subtle);
    stroke-width: 1;
  }

  .bar-svg {
    width: 100%;
    height: auto;
    display: block;
  }

  .axis-text {
    font-size: 10px;
    fill: var(--deai-text-muted);
  }
</style>
