<template>
  <div class="art-card deai-card h-104 max-sm:h-auto p-4 mb-4">
    <div class="art-card-header">
      <div class="title">
        <h4>成员增长</h4>
        <p>
          近 30 天新增
          <span class="text-success tabular-nums">{{ new30 }} 人</span>，累计注册
          <span class="text-success tabular-nums">{{ members }} 人</span>
          <span v-if="loadError" class="text-danger">（读取失败）</span>
        </p>
      </div>
    </div>
    <div
      v-if="!loaded"
      class="flex-cc text-sm text-g-500"
      style="height: calc(100% - 56px)"
    >
      统计加载中…
    </div>
    <ArtLineChart
      v-else
      height="calc(100% - 56px)"
      :data="data"
      :xAxisData="xAxisData"
      unit="人"
      :showAreaColor="true"
      :showAxisLine="false"
    />
  </div>
</template>

<script setup lang="ts">
  import { loadMemberStats, last30DayLabels } from '@/utils/overview'

  /** 累计注册成员曲线（近 30 天，真实数据）；未加载完不画图，见 loaded */
  const data = ref<number[]>(Array(30).fill(0))
  const xAxisData = last30DayLabels()
  const new30 = ref(0)
  const members = ref(0)
  const loadError = ref(false)
  const loaded = ref(false)

  onMounted(async () => {
    try {
      const stats = await loadMemberStats()
      data.value = stats.cumulative
      new30.value = stats.new30
      members.value = stats.members
    } catch {
      loadError.value = true
    } finally {
      loaded.value = true
    }
  })
</script>
