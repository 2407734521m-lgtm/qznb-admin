<template>
  <div class="art-card h-128 max-sm:h-auto p-5 mb-5 max-sm:mb-4">
    <div class="art-card-header">
      <div class="title">
        <h4>最近操作</h4>
        <p>
          管理审计记录
          <span v-if="loadError" class="text-danger">（读取失败）</span>
        </p>
      </div>
      <ElButton size="small" @click="refresh">刷新</ElButton>
    </div>

    <div class="h-9/10 mt-2 overflow-hidden">
      <ElScrollbar>
        <div
          class="h-17.5 leading-17.5 border-b border-g-300 text-sm overflow-hidden last:border-b-0"
          v-for="item in list"
          :key="item.id"
        >
          <span class="text-g-800 font-medium">{{ item.action }}</span>
          <span class="mx-2 text-g-600">{{ item.time }}</span>
        </div>
        <p v-if="!loading && list.length === 0 && !loadError" class="text-sm text-g-500 mt-4">
          暂无管理操作记录
        </p>
        <p v-if="loading" class="text-sm text-g-500 mt-4">正在加载…</p>
      </ElScrollbar>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { loadRecentLogs, timeAgo } from '@/utils/overview'

  interface LogItem {
    id: string
    action: string
    time: string
  }

  /** 最近 5 条管理审计记录（真实数据，口径与主站 Overview.tsx 一致）。 */
  const list = ref<LogItem[]>([])
  const loading = ref(true)
  const loadError = ref(false)

  async function refresh() {
    loading.value = true
    loadError.value = false
    try {
      const logs = await loadRecentLogs()
      list.value = logs.map((log) => ({ id: log.id, action: log.action, time: timeAgo(log.created_at) }))
    } catch {
      loadError.value = true
    } finally {
      loading.value = false
    }
  }

  onMounted(() => {
    void refresh()
  })
</script>
