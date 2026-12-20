<template>
  <div class="admin-maintenance-subscribers-page">
    <!-- 维护订阅 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">维护订阅</h3>
          <p class="text-xs text-g-500 mt-1">
            维护期间留邮箱的访客：网站恢复后给他们发一封恢复通知邮件，发送成功后该订阅会被移除。访客邮箱是隐私数据，本页仅超管可见。
          </p>
        </div>
        <ElButton type="primary" :loading="notifyBusy" :disabled="notifyBusy || counts.toNotify === 0" @click="notifyAll">
          {{ notifyBusy ? '发送中…' : '一键恢复通知' }}
        </ElButton>
      </div>
    </div>

    <!-- 统计卡 -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="applyStatusFilter('toNotify')">
        <div class="stat-value">{{ counts.toNotify }}</div>
        <div class="stat-label">待通知</div>
        <div class="stat-hint">已确认且未退订 · 点卡只看待通知</div>
      </div>
      <div class="art-card deai-card stat-card" @click="applyStatusFilter('confirmed')">
        <div class="stat-value">{{ counts.confirmed }}</div>
        <div class="stat-label">已确认</div>
        <div class="stat-hint">点卡只看已确认</div>
      </div>
      <div class="art-card deai-card stat-card" @click="applyStatusFilter('pending')">
        <div class="stat-value">{{ counts.pending }}</div>
        <div class="stat-label">待确认</div>
        <div class="stat-hint">点卡只看待确认</div>
      </div>
      <div class="art-card deai-card stat-card" @click="applyStatusFilter('unsubscribed')">
        <div class="stat-value">{{ counts.unsubscribed }}</div>
        <div class="stat-label">已退订</div>
        <div class="stat-hint">点卡只看已退订</div>
      </div>
    </div>

    <!-- 订阅列表 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">订阅列表</h3>
          <p class="text-xs text-g-500 mt-1">
            {{
              countsFromServer
                ? '统计为服务端全量计数；列表分页按服务端总数。'
                : '统计按最近 100 条订阅在前端分状态数；订阅总数超过 100 时统计为抽样数，列表分页按服务端总数。'
            }}
          </p>
        </div>
        <ElButton size="small" :loading="loading" @click="loadAll">刷新</ElButton>
      </div>

      <div class="filter-block">
        <ElInput v-model="query" placeholder="按邮箱搜索" clearable class="search-input" @keyup.enter="loadList" />
        <ElSelect v-model="statusFilter" placeholder="按状态筛选" class="status-select" @change="onStatusChange">
          <ElOption label="全部" value="all" />
          <ElOption label="待通知" value="toNotify" />
          <ElOption label="已确认" value="confirmed" />
          <ElOption label="待确认" value="pending" />
          <ElOption label="已退订" value="unsubscribed" />
        </ElSelect>
        <ElButton size="small" type="primary" @click="loadList">搜索</ElButton>
      </div>

      <p v-if="loading && !rows.length" class="empty-text">正在读取订阅…</p>
      <p v-else-if="!loading && !rows.length" class="empty-text">没有符合条件的订阅。</p>

      <div v-else class="table-wrap">
        <ElTable :data="rows" stripe style="width: 100%" :min-width="560">
          <ElTableColumn prop="email" label="邮箱" min-width="200" show-overflow-tooltip />
          <ElTableColumn label="订阅时间" min-width="160">
            <template #default="{ row }">{{ row.subscribed_at ? new Date(row.subscribed_at).toLocaleString() : '时间未知' }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" min-width="90">
            <template #default="{ row }">
              <ElTag :type="statusTag(rowStatus(row))">{{ statusText(rowStatus(row)) }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" min-width="120" fixed="right">
            <template #default="{ row }">
              <ElButton
                size="small"
                type="primary"
                :disabled="!!row.unsubscribed_at || singleBusyId === row.id"
                :loading="singleBusyId === row.id"
                @click="notifySingle(row)"
              >
                单独发邮件
              </ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>

      <div v-if="total > 0" class="pager">
        <ElButton size="small" :disabled="page <= 1" @click="page = Math.max(1, page - 1); loadList()">上一页</ElButton>
        <span class="text-xs text-g-500">第 {{ page }} 页 / 共 {{ totalPages }} 页（共 {{ total }} 条）</span>
        <ElButton size="small" :disabled="page >= totalPages" @click="page = Math.min(totalPages, page + 1); loadList()">下一页</ElButton>
      </div>
    </div>

    <!-- 发送记录 -->
    <div class="art-card deai-card p-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">发送记录</h3>
          <p class="text-xs text-g-500 mt-1">群发记录与单发记录只保存发送状态与服务商消息 id，不保存邮件正文。「只看失败」一个开关同时过滤群发与单发两张表。</p>
        </div>
        <div class="logs-actions">
          <ElSwitch v-model="onlyFailed" active-text="只看失败" />
          <ElButton size="small" :loading="logsLoading" @click="loadLogs">刷新记录</ElButton>
        </div>
      </div>

      <div class="logs-title-row">
        <div class="logs-title logs-title-inline">群发记录</div>
        <ElButton
          size="small"
          type="primary"
          title="只重发给上次群发失败后仍留在名单里的订阅者"
          :loading="retryBusy"
          :disabled="retryBusy"
          @click="retryFailed"
        >
          {{ retryBusy ? '重试发送中…' : '重试失败' }}
        </ElButton>
      </div>
      <p v-if="logsLoading && !visibleDispatchLogs.length" class="empty-text">正在读取发送记录…</p>
      <p v-else-if="!visibleDispatchLogs.length" class="empty-text">
        {{ onlyFailed ? '暂无失败的群发记录。' : '暂无群发记录。' }}
      </p>
      <div v-else class="table-wrap">
        <ElTable :data="visibleDispatchLogs" stripe style="width: 100%" :min-width="560">
          <ElTableColumn prop="event_key" label="事件" min-width="140" show-overflow-tooltip />
          <ElTableColumn prop="status" label="状态" min-width="100" />
          <ElTableColumn prop="provider_message_id" label="服务商消息 id" min-width="180" show-overflow-tooltip />
          <ElTableColumn label="时间" min-width="160">
            <template #default="{ row }">{{ row.updated_at || row.created_at ? new Date(row.updated_at || row.created_at).toLocaleString() : '时间未知' }}</template>
          </ElTableColumn>
        </ElTable>
      </div>

      <div class="logs-title">单发记录</div>
      <p v-if="logsLoading && !visibleSingleLogs.length" class="empty-text">正在读取发送记录…</p>
      <p v-else-if="!visibleSingleLogs.length" class="empty-text">
        {{ onlyFailed ? '暂无失败的单发记录。' : '暂无单发记录。' }}
      </p>
      <div v-else class="table-wrap">
        <ElTable :data="visibleSingleLogs" stripe style="width: 100%" :min-width="560">
          <ElTableColumn prop="subscriber_email" label="邮箱" min-width="200" show-overflow-tooltip />
          <ElTableColumn prop="kind" label="类型" min-width="100" />
          <ElTableColumn prop="status" label="状态" min-width="100" />
          <ElTableColumn label="时间" min-width="160">
            <template #default="{ row }">{{ row.created_at ? new Date(row.created_at).toLocaleString() : '时间未知' }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作" min-width="90" fixed="right">
            <template #default="{ row }">
              <ElButton
                v-if="row.status === 'failed' && row.subscriber_id != null"
                size="small"
                type="primary"
                :disabled="singleBusyId === String(row.subscriber_id)"
                :loading="singleBusyId === String(row.subscriber_id)"
                @click="retrySingle(row)"
              >
                重试
              </ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface Subscriber {
    id: string
    email: string
    subscribed_at: string
    confirmed_at: string | null
    unsubscribed_at: string | null
  }
  interface DispatchLog {
    event_key: string
    status: string
    provider_message_id: string | null
    created_at: string
    updated_at: string | null
  }
  interface SingleLog {
    subscriber_email: string
    kind: string
    status: string
    provider_message_id: string | null
    error_code: string | null
    created_at: string
    // 失败单发的订阅编号：由 admin_list_maintenance_send_logs 的 singles 返回。
    // 只有带它的失败行才显示「重试」按钮；后端没返回该字段时按钮不出现。
    subscriber_id?: number | null
  }
  // 列表状态：all / confirmed / pending / unsubscribed 直通 RPC 的 p_status；
  // toNotify（待通知 = 已确认且未退订，即群发实际可发的人数）与 confirmed 同一批人，
  // 走 p_status='confirmed'，总数用服务端返回的 total。
  type StatusFilter = 'all' | 'toNotify' | 'confirmed' | 'pending' | 'unsubscribed'
  type RowStatus = 'confirmed' | 'pending' | 'unsubscribed'

  const PAGE_SIZE = 20

  function errMsg(e: unknown, fallback = '操作失败。'): string {
    if (e && typeof e === 'object' && 'message' in e) {
      const m = String((e as { message: unknown }).message)
      return m || fallback
    }
    return String(e ?? fallback)
  }

  function rowStatus(row: Subscriber): RowStatus {
    if (row.unsubscribed_at) return 'unsubscribed'
    if (row.confirmed_at) return 'confirmed'
    return 'pending'
  }

  const statusText = (s: RowStatus): string => ({ confirmed: '已确认', pending: '待确认', unsubscribed: '已退订' })[s]
  const statusTag = (s: RowStatus): 'success' | 'warning' | 'info' =>
    ({ confirmed: 'success', pending: 'warning', unsubscribed: 'info' })[s] as 'success' | 'warning' | 'info'

  const rows = ref<Subscriber[]>([])
  const total = ref(0)
  const page = ref(1)
  const query = ref('')
  const statusFilter = ref<StatusFilter>('all')
  const loading = ref(false)
  const counts = ref({ toNotify: 0, confirmed: 0, pending: 0, unsubscribed: 0 })
  const dispatchLogs = ref<DispatchLog[]>([])
  const singleLogs = ref<SingleLog[]>([])
  const logsLoading = ref(false)
  const notifyBusy = ref(false)
  const singleBusyId = ref<string | null>(null)
  // 「只看失败」：一个开关同时过滤群发与单发两张表。
  const onlyFailed = ref(false)
  const retryBusy = ref(false)
  // 统计卡数字是否来自服务端全量 counts（后端没部署时为 false，走抽样兜底）。
  const countsFromServer = ref(false)

  const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

  // 发送记录按「只看失败」开关过滤：只留 status='failed' 的行。
  const visibleDispatchLogs = computed(() =>
    onlyFailed.value ? dispatchLogs.value.filter((row) => row.status === 'failed') : dispatchLogs.value
  )
  const visibleSingleLogs = computed(() =>
    onlyFailed.value ? singleLogs.value.filter((row) => row.status === 'failed') : singleLogs.value
  )

  onMounted(() => {
    void loadAll()
  })

  // 统计卡：后端在返回值里加了全量 counts 键就直接用；没有 counts 时
  // 退回旧逻辑，用 all 取最近 100 行在前端分状态数（抽样数，不报错）。
  async function loadCounts(): Promise<void> {
    const { data, error } = await supabase.rpc('admin_list_maintenance_subscribers', {
      p_search: null,
      p_status: 'all',
      p_limit: 100,
      p_offset: 0
    })
    if (error || !data || typeof data !== 'object') return
    const payload = data as {
      counts?: { toNotify?: unknown; confirmed?: unknown; pending?: unknown; unsubscribed?: unknown }
      rows?: unknown
    }
    if (payload.counts && typeof payload.counts === 'object') {
      const c = payload.counts
      counts.value = {
        toNotify: typeof c.toNotify === 'number' ? c.toNotify : 0,
        confirmed: typeof c.confirmed === 'number' ? c.confirmed : 0,
        pending: typeof c.pending === 'number' ? c.pending : 0,
        unsubscribed: typeof c.unsubscribed === 'number' ? c.unsubscribed : 0
      }
      countsFromServer.value = true
      return
    }
    countsFromServer.value = false
    const list = payload.rows
    if (!Array.isArray(list)) return
    const next = { toNotify: 0, confirmed: 0, pending: 0, unsubscribed: 0 }
    ;(list as Subscriber[]).forEach((row) => {
      const s = rowStatus(row)
      next[s] += 1
      if (s === 'confirmed') next.toNotify += 1
    })
    counts.value = next
  }

  async function loadList(): Promise<void> {
    loading.value = true
    const { data, error } = await supabase.rpc('admin_list_maintenance_subscribers', {
      p_search: query.value.trim() || null,
      p_status: statusFilter.value === 'toNotify' ? 'confirmed' : statusFilter.value,
      p_limit: PAGE_SIZE,
      p_offset: (page.value - 1) * PAGE_SIZE
    })
    if (error) {
      ElMessage.error('订阅列表加载失败：' + errMsg(error))
      rows.value = []
      total.value = 0
    } else if (data && typeof data === 'object') {
      const payload = data as { total?: number; rows?: unknown }
      const list = Array.isArray(payload.rows) ? (payload.rows as Subscriber[]) : []
      rows.value = list
      total.value = typeof payload.total === 'number' ? payload.total : list.length
    } else {
      rows.value = []
      total.value = 0
    }
    loading.value = false
  }

  async function loadLogs(): Promise<void> {
    logsLoading.value = true
    const { data, error } = await supabase.rpc('admin_list_maintenance_send_logs', { p_limit: 50 })
    if (error) {
      ElMessage.error('发送记录加载失败：' + errMsg(error))
      dispatchLogs.value = []
      singleLogs.value = []
    } else if (data && typeof data === 'object') {
      const payload = data as { dispatch?: unknown; singles?: unknown }
      dispatchLogs.value = Array.isArray(payload.dispatch) ? (payload.dispatch as DispatchLog[]) : []
      singleLogs.value = Array.isArray(payload.singles) ? (payload.singles as SingleLog[]) : []
    } else {
      dispatchLogs.value = []
      singleLogs.value = []
    }
    logsLoading.value = false
  }

  async function loadAll(): Promise<void> {
    await loadCounts()
    await loadList()
    await loadLogs()
  }

  function applyStatusFilter(value: StatusFilter): void {
    statusFilter.value = value
    page.value = 1
    void loadList()
  }

  function onStatusChange(): void {
    page.value = 1
    void loadList()
  }

  // 单独发邮件：只发给这一个邮箱，发送成功后该订阅会被移除。
  async function notifySingle(row: Subscriber): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `只发给这一个邮箱（${row.email}），发送成功后该订阅会被移除。确认发送恢复通知邮件吗？`,
        '单独发邮件',
        { confirmButtonText: '确认发送', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    singleBusyId.value = row.id
    try {
      const { data: result, error: invokeError } = await supabase.functions.invoke('maintenance-notify-single', {
        body: { subscriber_id: row.id }
      })
      if (invokeError) throw new Error(errMsg(invokeError, '发送失败。'))
      const res = result as { ok?: boolean; sent?: number; error?: string } | null
      if (res?.error) throw new Error(res.error)
      if (res && res.ok === false) throw new Error('发送失败。')
      ElMessage.success('恢复通知已发送：已发送 1 封。')
      await logAdminAction('maintenance_notify_single', { email: row.email, sent: 1 })
      await loadAll()
    } catch (e) {
      ElMessage.error(errMsg(e, '发送失败。'))
    } finally {
      singleBusyId.value = null
    }
  }

  // 重试一条失败的单发：只对带 subscriber_id 的失败行显示按钮。
  // 失败的单发订阅行仍在名单里（只有成功才删除），可再发一次。
  async function retrySingle(log: SingleLog): Promise<void> {
    if (log.subscriber_id == null) return
    try {
      await ElMessageBox.confirm(
        `重新给 ${log.subscriber_email} 发一次恢复通知吗？发送成功后该订阅会被移除。`,
        '重试单发',
        { confirmButtonText: '确认重试', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    singleBusyId.value = String(log.subscriber_id)
    try {
      const { data: result, error: invokeError } = await supabase.functions.invoke('maintenance-notify-single', {
        body: { subscriber_id: log.subscriber_id }
      })
      if (invokeError) throw new Error(errMsg(invokeError, '重试失败。'))
      const res = result as { ok?: boolean; sent?: number; error?: string } | null
      if (res?.error) throw new Error(res.error)
      if (res && res.ok === false) throw new Error('重试失败。')
      ElMessage.success('重试已发送：已发送 1 封。')
      await logAdminAction('maintenance_notify_single_retry', { email: log.subscriber_email, sent: 1 })
      await loadAll()
    } catch (e) {
      ElMessage.error(errMsg(e, '重试失败。'))
    } finally {
      singleBusyId.value = null
    }
  }

  // 重试失败的群发：重调 maintenance-notify，服务端只发给上次失败后仍留在
  // 名单里的订阅者。重试次数上限（3 次）由服务端强制，前端不计数、不承诺无限重试。
  async function retryFailed(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '只重发给上次群发失败后仍留在名单里的订阅者；重试次数由服务端限制（最多 3 次），不会无限重发。确认重试吗？',
        '重试失败',
        { confirmButtonText: '确认重试', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    retryBusy.value = true
    try {
      const { data: result, error: invokeError } = await supabase.functions.invoke('maintenance-notify', { body: {} })
      if (invokeError) throw new Error(errMsg(invokeError, '重试失败。'))
      const res = result as { sent?: number; failed?: number; total?: number; error?: string } | null
      if (res?.error) throw new Error(res.error)
      const sent = res?.sent ?? 0
      const failed = res?.failed ?? 0
      const totalCount = res?.total ?? sent + failed
      ElMessage.success(`重试已发送：已发送 ${sent} 封，失败 ${failed} 封，共 ${totalCount} 人`)
      await logAdminAction('maintenance_recovery_notify_retry', { sent, failed, total: totalCount })
      await loadAll()
    } catch (e) {
      ElMessage.error(errMsg(e, '重试失败。'))
    } finally {
      retryBusy.value = false
    }
  }

  // 一键恢复通知：给全部待通知的订阅者发恢复邮件，成功后移除已发送的订阅。
  async function notifyAll(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `给全部待通知的订阅者（共 ${counts.value.toNotify} 人）发恢复邮件，成功后移除已发送的订阅。确认发送吗？`,
        '一键恢复通知',
        { confirmButtonText: '确认发送', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    notifyBusy.value = true
    try {
      const { data: result, error: invokeError } = await supabase.functions.invoke('maintenance-notify', { body: {} })
      if (invokeError) throw new Error(errMsg(invokeError, '发送失败。'))
      const res = result as { sent?: number; failed?: number; total?: number; error?: string } | null
      if (res?.error) throw new Error(res.error)
      const sent = res?.sent ?? 0
      const failed = res?.failed ?? 0
      const totalCount = res?.total ?? sent + failed
      ElMessage.success(`恢复通知已发送：已发送 ${sent} 封，失败 ${failed} 封，共 ${totalCount} 人`)
      await logAdminAction('maintenance_recovery_notify', { sent, failed, total: totalCount })
      await loadAll()
    } catch (e) {
      // 仍在维护时后端报 409，错误文案直接带中文原因，原样显示。
      ElMessage.error(errMsg(e, '发送失败。'))
    } finally {
      notifyBusy.value = false
    }
  }
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-bottom: 16px;
  }

  .stat-card {
    padding: 16px;
    cursor: pointer;
  }

  .stat-value {
    font-size: 26px;
    font-weight: 800;
    line-height: 1.2;
  }

  .stat-label {
    font-size: 13px;
    margin-top: 4px;
  }

  .stat-hint {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .filter-block {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-2);
  }

  .search-input {
    flex: 1;
    min-width: 180px;
  }

  .status-select {
    width: 140px;
  }

  .table-wrap {
    overflow-x: auto;
    margin-top: var(--deai-space-2);
  }

  .pager {
    display: flex;
    gap: var(--deai-space-2);
    align-items: center;
    justify-content: center;
    margin-top: var(--deai-space-2);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .logs-title {
    font-size: 14px;
    font-weight: 700;
    margin: var(--deai-space-2) 0 4px;
  }

  .logs-title-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin: var(--deai-space-2) 0 4px;
  }

  .logs-title-inline {
    margin: 0;
  }

  .logs-actions {
    display: flex;
    gap: var(--deai-space-2);
    align-items: center;
  }

  @media (max-width: 640px) {
    .stat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .status-select {
      width: 120px;
    }
  }
</style>
