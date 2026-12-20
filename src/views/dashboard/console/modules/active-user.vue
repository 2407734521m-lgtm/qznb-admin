<template>
  <div class="art-card deai-card h-104 max-sm:h-auto p-4 box-border mb-4">
    <div
      v-if="!loaded"
      class="box-border p-2 flex-cc text-sm text-g-500"
      style="height: 13.5rem"
    >
      统计加载中…
    </div>
    <ArtBarChart
      v-else
      class="box-border p-2"
      barWidth="50%"
      height="13.5rem"
      unit="人"
      :showAxisLine="false"
      :data="chartData"
      :xAxisData="xAxisLabels"
    />
    <div class="ml-1">
      <h3 class="mt-4 text-lg font-medium">新增成员</h3>
      <p class="mt-2 text-sm">
        今日新增 <span class="text-success font-medium tabular-nums">{{ todayNew }} 人</span>
        <span v-if="loadError" class="text-danger">（读取失败）</span>
      </p>
      <p class="mt-2 text-sm">
        近 7 天日均 <span class="text-success font-medium tabular-nums">{{ avg7 }} 人</span>
      </p>
    </div>
    <div class="flex-b mt-2">
      <div class="flex-1" v-for="(item, index) in list" :key="index">
        <p class="text-2xl text-g-900 tabular-nums">{{ item.num }}</p>
        <p class="text-xs text-g-500">{{ item.name }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { loadMemberStats, loadPresenceSummary, last30DayLabels } from '@/utils/overview'

  interface UserStatItem {
    name: string
    num: string
  }

  // 近 30 天每天新增成员数（真实数据）；未加载完不画图，见 loaded
  const chartData = ref<number[]>(Array(30).fill(0))
  const xAxisLabels = last30DayLabels()
  const new30 = ref(0)
  const new7 = ref(0)
  const todayNew = ref(0)
  const loadError = ref(false)
  const loaded = ref(false)
  // 近 7 天日均新增（new7 的真实派生值，保留 1 位小数）
  const avg7 = computed(() => (new7.value / 7).toFixed(1))

  /**
   * 底部四格（去 AI 味第一批）：全部业务口径——注册成员 / 近 30 天新增 /
   * 当前在线 / 待处理事项；「数据库延迟」技术指标已移出。
   * 待处理事项数暂未接进本卡（待办在 todo-list 卡里已有真实计数），写「待接通」不编数。
   */
  const list = reactive<UserStatItem[]>([
    { name: '注册成员', num: '—' },
    { name: '近 30 天新增', num: '—' },
    { name: '当前在线', num: '—' },
    { name: '待处理事项', num: '待接通' }
  ])

  async function refresh() {
    try {
      const [stats, presence] = await Promise.all([loadMemberStats(), loadPresenceSummary()])
      chartData.value = stats.dailyNew
      new30.value = stats.new30
      new7.value = stats.new7
      todayNew.value = stats.dailyNew[stats.dailyNew.length - 1] ?? 0
      list[0].num = String(stats.members)
      list[1].num = `+${stats.new30}`
      list[2].num = presence ? String(presence.online) : '待接通'
      loadError.value = false
    } catch {
      loadError.value = true
    } finally {
      loaded.value = true
    }
  }

  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    void refresh()
    // 在线数 15 秒轮询（与主站 Overview.tsx 同口径）
    timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 15 * 1000)
  })
  onUnmounted(() => {
    if (timer) clearInterval(timer)
  })
</script>
