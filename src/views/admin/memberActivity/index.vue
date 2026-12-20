<template>
  <div class="admin-member-activity-page">
    <AdminPageHeader
      title="成员活跃分析"
      description="30 天新增趋势与沉寂成员 · 增长数据复用总览口径，沉寂名单取自成员账号接口，不展示邮箱"
    >
      <template #actions>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="statsError" class="text-sm mb-4" style="color: var(--deai-danger)">增长统计读取失败：{{ statsError }}</p>
    <p v-if="loading && !stats" class="text-sm text-g-500 mb-4">正在汇总数据…</p>

    <div v-if="stats" class="stat-grid">
      <div class="art-card deai-card stat-card">
        <p class="stat-label">总成员</p>
        <p class="stat-value">{{ stats.members.toLocaleString() }}</p>
      </div>
      <div class="art-card deai-card stat-card">
        <p class="stat-label">近 7 日新增</p>
        <p class="stat-value">{{ stats.new7.toLocaleString() }}</p>
      </div>
      <div class="art-card deai-card stat-card">
        <p class="stat-label">近 30 日新增</p>
        <p class="stat-value">{{ stats.new30.toLocaleString() }}</p>
      </div>
      <div class="art-card deai-card stat-card">
        <p class="stat-label">超 30 天未登录</p>
        <p class="stat-value">{{ dormantCount.toLocaleString() }}</p>
        <p class="text-xs text-g-500">不含从未登录</p>
      </div>
      <div class="art-card deai-card stat-card">
        <p class="stat-label">从未登录</p>
        <p class="stat-value">{{ neverCount.toLocaleString() }}</p>
      </div>
    </div>

    <div v-if="stats" class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">30 天增长趋势</h3>
      <LineChart
        :labels="trendLabels"
        :series="[
          { key: 'daily', label: '每日新增', color: '#b48df3', values: stats.dailyNew },
          { key: 'total', label: '累计成员', color: '#67c23a', values: stats.cumulative }
        ]"
        aria-label="近 30 天每日新增成员与累计成员趋势"
      />
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-1">沉寂成员（超 30 天未登录，前 20 名）</h3>
      <p class="text-xs text-g-500 mb-4">按最后上线时间从早到晚排列；只显示用户名与显示名，不展示邮箱等隐私字段。</p>
      <p v-if="accountsError" class="text-sm mb-4" style="color: var(--deai-danger)">沉寂名单读取失败：{{ accountsError }}</p>
      <div class="table-scroll">
        <ElTable :data="dormantTop" style="width: 100%" :empty-text="accountsError ? '读取失败' : '暂无沉寂成员'">
          <ElTableColumn label="用户名" prop="username" min-width="120" />
          <ElTableColumn label="显示名" min-width="120">
            <template #default="{ row }">{{ row.display_name || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="最后上线" min-width="140">
            <template #default="{ row }">{{ timeAgoText(row.last_sign_in_at) }}</template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>

    <div class="art-card deai-card p-4">
      <h3 class="text-base font-bold mb-1">从未登录（前 20 名）</h3>
      <p class="text-xs text-g-500 mb-4">注册后从未登录过的账号，按注册时间从早到晚排列。</p>
      <div class="table-scroll">
        <ElTable :data="neverTop" style="width: 100%" :empty-text="accountsError ? '读取失败' : '暂无从未登录的成员'">
          <ElTableColumn label="用户名" prop="username" min-width="120" />
          <ElTableColumn label="显示名" min-width="120">
            <template #default="{ row }">{{ row.display_name || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="注册时间" min-width="140">
            <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { supabase } from '@/utils/supabase'
  import { loadMemberStats, last30DayLabels, timeAgo, type MemberStats } from '@/utils/overview'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import LineChart from '../analytics/LineChart.vue'

  /**
   * 成员活跃分析（V2 新建，/admin/data/memberActivity，仅超管）。
   * 数据来源全部复用已有接口，不新增后端：
   * - 增长趋势：loadMemberStats()（总览口径：30 天每日新增分桶 + 累计曲线）。
   * - 沉寂成员：admin_member_accounts（成员管理页同款 RPC），按 last_sign_in_at 计算；
   *   超过 30 天未登录为沉寂，从未登录（last_sign_in_at 为空）单独列出。
   *   表格只显示用户名 / 显示名与最后上线文案，不展示邮箱。
   */

  interface AccountRow {
    id: string
    username: string
    display_name: string | null
    created_at: string
    email: string | null
    last_sign_in_at: string | null
  }

  const loading = ref(false)
  const stats = ref<MemberStats | null>(null)
  const statsError = ref('')
  const accounts = ref<AccountRow[]>([])
  const accountsError = ref('')
  const trendLabels = last30DayLabels()

  const dormant = computed(() => {
    const cutoff = Date.now() - 30 * 864e5
    return accounts.value
      .filter((a) => a.last_sign_in_at && new Date(a.last_sign_in_at).getTime() < cutoff)
      .sort((a, b) => new Date(a.last_sign_in_at as string).getTime() - new Date(b.last_sign_in_at as string).getTime())
  })
  const dormantCount = computed(() => dormant.value.length)
  const dormantTop = computed(() => dormant.value.slice(0, 20))
  const neverList = computed(() =>
    accounts.value
      .filter((a) => !a.last_sign_in_at)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  )
  const neverCount = computed(() => neverList.value.length)
  const neverTop = computed(() => neverList.value.slice(0, 20))

  function timeAgoText(v: string | null): string {
    if (!v) return '从未登录'
    return timeAgo(v)
  }

  function fmtTime(v: string): string {
    const d = new Date(v)
    return Number.isFinite(d.getTime()) ? d.toLocaleString() : '—'
  }

  function errText(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load(): Promise<void> {
    loading.value = true
    statsError.value = ''
    accountsError.value = ''
    const [s, a] = await Promise.allSettled([
      loadMemberStats(),
      supabase.rpc('admin_member_accounts')
    ])
    loading.value = false
    if (s.status === 'fulfilled') {
      stats.value = s.value
    } else {
      stats.value = null
      statsError.value = errText(s.reason)
    }
    if (a.status === 'fulfilled' && !a.value.error) {
      accounts.value = (a.value.data ?? []) as AccountRow[]
    } else {
      accounts.value = []
      accountsError.value =
        a.status === 'rejected'
          ? errText(a.reason)
          : '账号资料加载失败：' + errText(a.value.error) + '（可能需要重新验证二级 PIN）'
    }
  }

  onMounted(() => void load())
</script>

<style scoped>
  .admin-member-activity-page {
    min-width: 0;
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: var(--deai-space-2);
    margin-bottom: var(--deai-space-2);
  }

  .stat-card {
    padding: var(--deai-space-2);
  }

  .stat-label {
    font-size: 12px;
    color: var(--deai-text-muted);
  }

  .stat-value {
    font-size: 24px;
    font-weight: 700;
    margin-top: 4px;
  }

  .table-scroll {
    overflow-x: auto;
  }

  @media (max-width: 900px) {
    .stat-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }
</style>
