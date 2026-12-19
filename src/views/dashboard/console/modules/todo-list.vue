<template>
  <div class="art-card h-128 p-5 mb-5 max-sm:mb-4">
    <div class="art-card-header">
      <div class="title">
        <h4>待处理{{ total > 0 ? `（共 ${total} 件）` : '' }}</h4>
        <p>
          五个待处理队列
          <span v-if="loadError" class="text-danger">（读取失败）</span>
        </p>
      </div>
      <ElButton size="small" @click="refresh">刷新</ElButton>
    </div>

    <div class="h-[calc(100%-40px)] overflow-auto">
      <ElScrollbar>
        <p v-if="loading" class="text-sm text-g-500 mt-4">正在统计…</p>
        <p v-else-if="!loadError && total === 0" class="text-sm mt-4" style="color: #2e7d4f">
          全部处理完了，没有积压。
        </p>
        <div
          class="flex-cb h-17.5 border-b border-g-300 text-sm last:border-b-0"
          v-for="item in list"
          :key="item.key"
        >
          <span class="text-sm">{{ item.label }}</span>
          <span
            v-if="item.count > 0"
            style="
              background: #b0404f;
              color: #fff;
              font-weight: 800;
              font-size: 12px;
              border-radius: 999px;
              padding: 2px 9px;
            "
          >
            {{ item.count }}
          </span>
          <span v-else class="text-xs text-g-500">无</span>
        </div>
      </ElScrollbar>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { loadTodoCounts, type TodoCounts } from '@/utils/overview'

  interface TodoItem {
    key: keyof TodoCounts
    label: string
    count: number
  }

  /**
   * 待办中心（真实数据，口径与主站 Overview.tsx TodoCenter 一致）。
   * 本批次只有工作台，行不可点（对应页签尚未搬过来）。
   */
  const counts = ref<TodoCounts | null>(null)
  const loading = ref(true)
  const loadError = ref(false)

  const labels: { key: keyof TodoCounts; label: string }[] = [
    { key: 'love', label: '表白待审核' },
    { key: 'song', label: '歌曲待审核' },
    { key: 'game', label: '段位待审核' },
    { key: 'report', label: '举报待处理' },
    { key: 'feedback', label: '反馈未处理' }
  ]

  const list = computed<TodoItem[]>(() =>
    labels.map(({ key, label }) => ({ key, label, count: counts.value?.[key] ?? 0 }))
  )
  const total = computed(() => list.value.reduce((a, item) => a + item.count, 0))

  async function refresh() {
    loading.value = true
    loadError.value = false
    try {
      counts.value = await loadTodoCounts()
    } catch {
      counts.value = null
      loadError.value = true
    } finally {
      loading.value = false
    }
  }

  onMounted(() => {
    void refresh()
  })
</script>
