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
          :class="item.to ? 'todo-row-link' : ''"
          v-for="item in list"
          :key="item.key"
          :title="item.to ? '点此打开对应页签' : '对应页签尚未搬过来'"
          @click="item.to && go(item.to)"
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
  import { useRouter } from 'vue-router'
  import { loadTodoCounts, type TodoCounts } from '@/utils/overview'

  const router = useRouter()

  interface TodoItem {
    key: keyof TodoCounts
    label: string
    count: number
    /** 对应页签路由；为空时该行不可点（对应页签尚未搬过来）。 */
    to: string | null
  }

  /**
   * 待办中心（真实数据，口径与主站 Overview.tsx TodoCenter 一致）。
   * 第 1 批已搬 moderate / feedback：表白、歌曲、段位待审核跳审核页，
   * 反馈未处理跳反馈页；举报待处理对应 reviewCenter（第 2 批），仍不可点。
   */
  const counts = ref<TodoCounts | null>(null)
  const loading = ref(true)
  const loadError = ref(false)

  const labels: { key: keyof TodoCounts; label: string; to: string | null }[] = [
    { key: 'love', label: '表白待审核', to: '/admin/pending/moderate' },
    { key: 'song', label: '歌曲待审核', to: '/admin/pending/moderate' },
    { key: 'game', label: '段位待审核', to: '/admin/pending/moderate' },
    { key: 'report', label: '举报待处理', to: null },
    { key: 'feedback', label: '反馈未处理', to: '/admin/pending/feedback' }
  ]

  const list = computed<TodoItem[]>(() =>
    labels.map(({ key, label, to }) => ({ key, label, to, count: counts.value?.[key] ?? 0 }))
  )
  const total = computed(() => list.value.reduce((a, item) => a + item.count, 0))

  function go(to: string) {
    void router.push(to)
  }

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

<style scoped>
  .todo-row-link {
    cursor: pointer;
  }

  .todo-row-link:hover {
    background: var(--el-fill-color-light);
  }
</style>
