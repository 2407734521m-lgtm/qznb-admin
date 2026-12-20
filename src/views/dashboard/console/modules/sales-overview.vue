<template>
  <div class="art-card h-105 max-sm:h-auto p-5 mb-5 max-sm:mb-4">
    <div class="art-card-header">
      <div class="title">
        <h4>成员增长</h4>
        <p>
          近 30 天新增 <span class="text-success">{{ new30 }} 人</span>
          <span v-if="loadError" class="text-danger">（读取失败）</span>
        </p>
      </div>
    </div>
    <ArtLineChart
      height="calc(100% - 56px)"
      :data="data"
      :xAxisData="xAxisData"
      :showAreaColor="true"
      :showAxisLine="false"
    />
  </div>
</template>

<script setup lang="ts">
  import { loadMemberStats, last30DayLabels } from '@/utils/overview'

  /** 累计注册成员曲线（近 30 天，真实数据）。 */
  const data = ref<number[]>(Array(30).fill(0))
  const xAxisData = last30DayLabels()
  const new30 = ref(0)
  const loadError = ref(false)

  onMounted(async () => {
    try {
      const stats = await loadMemberStats()
      data.value = stats.cumulative
      new30.value = stats.new30
    } catch {
      loadError.value = true
    }
  })
</script>
