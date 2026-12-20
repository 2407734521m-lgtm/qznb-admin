<template>
  <div class="art-card h-105 max-sm:h-auto p-4 box-border mb-5 max-sm:mb-4">
    <ArtBarChart
      class="box-border p-2"
      barWidth="50%"
      height="13.7rem"
      :showAxisLine="false"
      :data="chartData"
      :xAxisData="xAxisLabels"
    />
    <div class="ml-1">
      <h3 class="mt-5 text-lg font-medium">新增成员</h3>
      <p class="mt-1 text-sm">
        近 30 天新增 <span class="text-success font-medium">{{ new30 }} 人</span>
        <span v-if="loadError" class="text-danger">（读取失败）</span>
      </p>
      <p class="mt-1 text-sm">每日新注册成员数（近 30 天）</p>
    </div>
    <div class="flex-b mt-2">
      <div class="flex-1" v-for="(item, index) in list" :key="index">
        <p class="text-2xl text-g-900">{{ item.num }}</p>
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

  // 近 30 天每天新增成员数（真实数据）
  const chartData = ref<number[]>(Array(30).fill(0))
  const xAxisLabels = last30DayLabels()
  const new30 = ref(0)
  const loadError = ref(false)

  const list = reactive<UserStatItem[]>([
    { name: '注册成员', num: '—' },
    { name: '近 30 天新增', num: '—' },
    { name: '当前在线', num: '—' },
    { name: '数据库延迟', num: '—' }
  ])

  async function refresh() {
    try {
      const [stats, presence] = await Promise.all([loadMemberStats(), loadPresenceSummary()])
      chartData.value = stats.dailyNew
      new30.value = stats.new30
      list[0].num = String(stats.members)
      list[1].num = `+${stats.new30}`
      list[2].num = presence ? String(presence.online) : '—'
      list[3].num = stats.dbOk ? `${stats.dbMs} ms` : '异常'
      loadError.value = false
    } catch {
      loadError.value = true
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
