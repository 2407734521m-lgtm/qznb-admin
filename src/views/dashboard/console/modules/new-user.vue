<template>
  <div class="art-card deai-card p-4 h-128 max-sm:h-auto overflow-hidden mb-4">
    <div class="art-card-header">
      <div class="title">
        <h4>最近加入</h4>
        <p>
          最新注册的成员
          <span v-if="loadError" class="text-danger">（读取失败）</span>
        </p>
      </div>
      <ElButton size="small" @click="refresh">刷新</ElButton>
    </div>
    <ArtTable
      class="w-full"
      :data="tableData"
      style="width: 100%"
      size="large"
      :border="false"
      :stripe="false"
      :header-cell-style="{ background: 'transparent' }"
    >
      <template #default>
        <ElTableColumn label="成员" width="120px">
          <template #default="scope">
            <div style="display: flex; align-items: center">
              <span
                style="
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  width: 32px;
                  height: 32px;
                  border-radius: var(--deai-radius-sm);
                  background: var(--art-primary);
                  color: #fff;
                  font-weight: 600;
                "
              >
                {{ (scope.row.displayName || scope.row.username || '用').slice(0, 1) }}
              </span>
              <span class="ml-2">{{ scope.row.displayName || scope.row.username }}</span>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="用户名" prop="username" min-width="80" />
        <ElTableColumn label="注册时间" prop="joinedAt" min-width="120">
          <template #default="scope">
            <span style="white-space: nowrap">{{ scope.row.joinedAt }}</span>
          </template>
        </ElTableColumn>
      </template>
    </ArtTable>
    <p v-if="!loading && tableData.length === 0 && !loadError" class="text-sm text-g-500 mt-4">
      暂时还没有新成员
    </p>
    <p v-if="loading" class="text-sm text-g-500 mt-4">正在加载…</p>
  </div>
</template>

<script setup lang="ts">
  import { loadRecentMembers, timeAgo } from '@/utils/overview'

  interface MemberTableItem {
    displayName: string
    username: string
    joinedAt: string
  }

  /** 最近 5 名成员（真实数据，口径与主站 Overview.tsx 一致）。 */
  const tableData = ref<MemberTableItem[]>([])
  const loading = ref(true)
  const loadError = ref(false)

  async function refresh() {
    loading.value = true
    loadError.value = false
    try {
      const members = await loadRecentMembers()
      tableData.value = members.map((m) => ({
        displayName: m.display_name ?? '',
        username: m.username ?? '',
        joinedAt: timeAgo(m.created_at)
      }))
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
