<template>
  <div class="admin-approvals-page">
    <!-- wo55-437 审批中心新增“流程图”页签：审批列表与流程图同页切换。 -->
    <ElTabs v-model="activeTab" class="approvals-tabs">
      <ElTabPane label="审批列表" name="list">
    <!-- 统计卡：点卡切换状态筛选（口径与旧站 AdminApprovalCenter 一致） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="filter = 'pending'">
        <div class="stat-value">{{ statusCounts.pending }}</div>
        <div class="stat-label">待审批</div>
        <div class="stat-hint">按到期时间升序，最快过期的在最前</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'approved'">
        <div class="stat-value">{{ statusCounts.approved }}</div>
        <div class="stat-label">已通过</div>
        <div class="stat-hint">批准后操作已由数据库执行</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'rejected'">
        <div class="stat-value">{{ statusCounts.rejected }}</div>
        <div class="stat-label">已驳回</div>
        <div class="stat-hint">驳回须写明原因，可重新发起</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'expired'">
        <div class="stat-value">{{ statusCounts.expired }}</div>
        <div class="stat-label">已过期</div>
        <div class="stat-hint">72 小时未处理自动过期</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'approved'">
        <div class="stat-value">{{ approvalRate.pct === null ? '—' : approvalRate.pct + '%' }}</div>
        <div class="stat-label">审批通过率</div>
        <div class="stat-hint">已通过 {{ approvalRate.approved }} 项 · 已处理 {{ approvalRate.decided }} 项</div>
      </div>
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ approvalDuration ? approvalDuration.avgText : '—' }}</div>
        <div class="stat-label">平均处理耗时</div>
        <div class="stat-hint">
          {{ approvalDuration ? `最长 ${approvalDuration.maxText} · 已处理 ${approvalDuration.count} 项` : '暂无已处理审批' }}
        </div>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">双人审批中心</h3>
          <p class="text-xs text-g-500 mt-1">高风险操作必须由另一位超级管理员批准；申请人不能批准自己的申请。</p>
        </div>
        <ElButton size="small" :loading="loading" @click="load">刷新</ElButton>
      </div>
      <p class="text-xs text-g-500 mt-2">
        申请有效期为 72 小时，超时未处理自动过期，不会再被执行。批准时会重新检查目标账号状态，防止过期或目标已变化的申请被执行。驳回请写明原因，申请人改后可重新发起。
      </p>
      <p v-if="loadError" class="err-text">读取失败：{{ loadError }}</p>
    </div>

    <!-- 24 小时内到期提醒横幅：点按跳到待办区并套用「24 小时内到期」分档 -->
    <ElAlert
      v-if="deadlineCounts.soon > 0"
      type="warning"
      :closable="false"
      class="mb-4 expiry-banner"
      @click="bannerToSoon"
    >
      有 {{ deadlineCounts.soon }} 项待审批申请将在 24 小时内到期，请尽快处理。点按查看 24 小时内到期的待办。
    </ElAlert>

    <div ref="todoSectionRef" class="art-card deai-card p-4 mb-4">
      <div class="filter-row">
        <span class="text-xs text-g-500">按申请人筛选：</span>
        <ElSelect v-model="applicantFilter" size="small" style="width: 220px" placeholder="全部申请人" clearable>
          <ElOption v-for="o in applicantOptions" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <span class="text-xs text-g-500">按处理人筛选：</span>
        <ElSelect v-model="handlerFilter" size="small" style="width: 220px" placeholder="全部处理人" clearable>
          <ElOption v-for="o in handlerOptions" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">目标类型：</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in actionTypeOptions"
            :key="opt.value"
            :type="actionTypeFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="actionTypeFilter = opt.value"
          >
            <ArtSvgIcon v-if="actionTypeFilter === opt.value" icon="ri:check-line" />{{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">是否我处理：</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in handlerSelfOptions"
            :key="opt.value"
            :type="handlerSelfFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="handlerSelfFilter = opt.value"
          >
            <ArtSvgIcon v-if="handlerSelfFilter === opt.value" icon="ri:check-line" />{{ opt.label }}
          </ElButton>
        </ElButtonGroup>
        <span v-if="rows.length > 0 && !myDisplayName" class="text-xs text-g-500">
          未取到当前登录人姓名，「我处理的 / 他人处理的」暂无结果。
        </span>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">处理结果：</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in statusOptions"
            :key="opt.value"
            :type="filter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="filter = opt.value"
          >
            <ArtSvgIcon v-if="filter === opt.value" icon="ri:check-line" />{{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">剩余期限：</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in deadlineOptions"
            :key="opt.value"
            :type="deadlineBucket === opt.value ? 'primary' : 'default'"
            size="small"
            @click="pickDeadlineBucket(opt.value)"
          >
            <ArtSvgIcon v-if="deadlineBucket === opt.value" icon="ri:check-line" />{{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <ElButton size="small" :type="onlyMine ? 'primary' : 'default'" @click="toggleOnlyMine">
          <ArtSvgIcon v-if="onlyMine" icon="ri:check-line" />只看待我审批（{{ onlyMineCount }}）
        </ElButton>
        <!-- wo55-346 只看我发起的：只显示当前登录人发起的申请；与「只看待我审批」互斥。 -->
        <ElButton size="small" :type="onlyMineInitiated ? 'primary' : 'default'" @click="toggleOnlyMineInitiated">
          <ArtSvgIcon v-if="onlyMineInitiated" icon="ri:check-line" />只看我发起的（{{ onlyMineInitiatedCount }}）
        </ElButton>
        <ElButton size="small" @click="toggleRemainingSort" title="点击切换待审批的剩余期限排序">
          {{ remainingSort === 'asc' ? '剩余最少在前' : '剩余最多在前' }}
        </ElButton>
        <ElButton size="small" @click="cycleSort" title="点击切换提交时间排序">
          {{ approvalSort === 'default' ? '默认排序' : approvalSort === 'newest' ? '提交最新在前' : '提交最早在前' }}
        </ElButton>
        <ElButton size="small" :disabled="visible.length === 0" @click="exportApprovalsCsv">
          导出审批记录 CSV（{{ visible.length }} 条）
        </ElButton>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">批量驳回理由：</span>
        <ElInput
          v-model="batchRejectReason"
          :maxlength="500"
          :disabled="batchRejectBusy"
          placeholder="统一驳回理由，可留空；留空时批量驳回会二次确认"
          class="batch-reason-input"
        />
        <span class="text-xs text-g-500">勾选待我审批的申请后，点表格上方的「批量驳回」。</span>
      </div>
      <div v-if="onlyMine" class="text-xs text-g-500 mb-2">仅显示待你审批的申请（本人发起的除外）。</div>
      <!-- wo55-346 我发起的筛选提示。 -->
      <div v-if="onlyMineInitiated" class="text-xs text-g-500 mb-2">仅显示你发起的申请。</div>

      <div class="toolbar">
        <ElInput v-model="searchText" placeholder="搜索申请、目标、申请人、原因…" clearable class="search-input" />
        <ElButton size="small" type="primary" :disabled="!selected.length || batchApproveBusy" @click="batchApprove">
          批量通过
        </ElButton>
        <ElButton size="small" type="danger" :disabled="!selected.length || batchRejectBusy" @click="batchReject">
          批量驳回
        </ElButton>
      </div>

      <p v-if="loading && rows.length === 0" class="empty-text">正在读取审批记录…</p>
      <p v-else-if="visible.length === 0 && !loadError" class="empty-text">{{ emptyText }}</p>
      <ElTable v-else :data="paged" row-key="id" stripe @selection-change="selected = $event">
        <ElTableColumn type="selection" width="44" />
        <ElTableColumn label="申请" min-width="220">
          <template #default="{ row }">
            <strong>{{ actionLabel(row) }}</strong>
            <ElTag v-if="isActionableForMe(row)" type="success" size="small" class="ml-1">待我审批</ElTag>
            <div v-if="expiringSoon(row)" class="cell-sub">24 小时内过期，请尽快处理；超时后申请自动作废。</div>
            <div v-if="row.requester_id === me && row.status === 'pending'" class="cell-sub">
              这是你发起的申请，需要由另一位超级管理员处理。
            </div>
            <!-- wo55-440/441 流程图当前节点：有流程才显示，无流程不显示该行、不报错。 -->
            <div v-if="currentNodeMap[row.id]" class="cell-sub">
              当前节点：{{ currentNodeMap[row.id]?.node_label }}（{{ nodeTypeLabel(currentNodeMap[row.id]?.node_type) }}）/
              所属流程：{{ currentNodeMap[row.id]?.flow_name }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="目标" width="120">
          <template #default="{ row }">{{ row.target_name }}</template>
        </ElTableColumn>
        <ElTableColumn label="申请人" width="110">
          <template #default="{ row }">{{ row.requester_name }}</template>
        </ElTableColumn>
        <ElTableColumn label="同申请人历史" width="150">
          <template #default="{ row }">
            <template v-if="sameApplicantHistory(row).length > 0">
              <ElButton size="small" @click="expandedHistoryId = expandedHistoryId === row.id ? null : row.id">
                {{ expandedHistoryId === row.id ? '收起同申请人历史' : `同申请人历史（${sameApplicantHistory(row).length}）` }}
              </ElButton>
              <div v-if="expandedHistoryId === row.id" class="history-box">
                <div class="text-xs text-g-500">
                  {{ row.requester_name?.trim() || row.requester_id.slice(0, 8) }} 的其他
                  {{ sameApplicantHistory(row).length }} 条审批记录：
                </div>
                <div v-for="h in sameApplicantHistory(row)" :key="h.id" class="history-item">
                  <div><strong>{{ actionLabel(h) }}</strong> · {{ h.target_name }}</div>
                  <div class="cell-sub">{{ statusLabel[h.status] }} · 提交于 {{ fmtTime(h.created_at) }}</div>
                  <div class="cell-sub">处理结果：{{ historyDecisionText(h) }}</div>
                </div>
              </div>
            </template>
            <span v-else class="text-xs text-g-500">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90">
          <template #default="{ row }">
            <ElTag :type="statusTagType(row.status)">{{ statusLabel[row.status as 'pending' | 'approved' | 'rejected' | 'expired'] }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="原因" min-width="160">
          <template #default="{ row }"><span class="cell-text">{{ row.reason }}</span></template>
        </ElTableColumn>
        <ElTableColumn label="提交 / 到期" width="190">
          <template #default="{ row }">
            <span style="white-space: nowrap">{{ timeAgo(row.created_at) }}</span>
            <div class="cell-sub">{{ fmtTime(row.created_at) }}</div>
            <div v-if="row.status === 'pending'" class="cell-sub">到期：{{ fmtTime(row.expires_at) }}</div>
            <div v-else class="cell-sub">
              处理：{{ row.decided_by_name || '管理员' }} · {{ row.decided_at ? fmtTime(row.decided_at) : '—' }}{{ row.decision_note ? ' · ' + row.decision_note : '' }}
            </div>
            <div v-if="row.decided_at" class="cell-sub">处理耗时：{{ formatDuration(new Date(row.decided_at).getTime() - new Date(row.created_at).getTime()) }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="240">
          <template #default="{ row }">
            <template v-if="row.status === 'pending'">
              <ElButton
                size="small"
                type="primary"
                :loading="busyId === row.id"
                :disabled="row.requester_id === me"
                @click="decide(row, true)"
              >
                批准并执行
              </ElButton>
              <ElButton
                size="small"
                type="danger"
                :loading="busyId === row.id"
                :disabled="row.requester_id === me"
                @click="decide(row, false)"
              >
                拒绝申请
              </ElButton>
              <!-- wo55-345 复制审批摘要：申请 + 目标 + 申请人 + 状态 + 到期时间进剪贴板。 -->
              <ElButton size="small" @click="() => void copyApprovalSummary(row)">复制审批摘要</ElButton>
            </template>
            <!-- wo55-345 已处理行同样可复制审批摘要（只读行不给批准/拒绝）。 -->
            <ElButton v-else size="small" @click="() => void copyApprovalSummary(row)">复制审批摘要</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <div class="pager-row">
        <ElPagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="visible.length"
          layout="prev, pager, next, total"
          small
          background
        />
      </div>
    </div>

    <div class="art-card deai-card p-4">
      <h3 class="text-base font-bold">当前审批范围</h3>
      <p class="text-xs text-g-500 mt-1">
        本阶段强制覆盖永久删除普通成员账号和成员角色调整。禁用/恢复仍按现有可逆权限流程执行；其他高风险模块会在逐项接入审批前保持原有权限边界，不会显示虚假的“已审批保护”。
      </p>
    </div>
      </ElTabPane>
      <ElTabPane label="流程图" name="flows" lazy>
        <FlowList />
      </ElTabPane>
    </ElTabs>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import FlowList from './components/FlowList.vue'
  import { FLOW_NODE_TYPE_LABEL, getFlowCurrentNode, type FlowCurrentNode } from '@/utils/approvalFlows'

  interface ApprovalRequest {
    id: string
    action_type: 'delete_member_account' | 'set_role'
    target_user_id: string
    target_name: string
    requester_id: string
    requester_name: string
    requested_role: string | null
    reason: string
    status: 'pending' | 'approved' | 'rejected' | 'expired'
    created_at: string
    expires_at: string
    decided_at: string | null
    decided_by_name: string
    decision_note: string | null
  }

  type StatusKey = ApprovalRequest['status']
  type FilterKey = StatusKey | 'all'
  type DeadlineBucket = 'all' | 'soon' | 'later' | 'overdue'

  const statusLabel: Record<StatusKey, string> = {
    pending: '待审批',
    approved: '已批准',
    rejected: '已拒绝',
    expired: '已过期'
  }

  function actionLabel(item: ApprovalRequest): string {
    return item.action_type === 'delete_member_account'
      ? '永久删除成员账号'
      : '调整成员角色为' + (item.requested_role === 'admin' ? '内容管理员' : '普通成员')
  }

  function statusTagType(s: StatusKey): 'warning' | 'success' | 'info' {
    return s === 'pending' ? 'warning' : s === 'approved' ? 'success' : 'info'
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function fmtTime(v: string | null): string {
    if (!v) return '—'
    const d = new Date(v)
    return Number.isFinite(d.getTime()) ? d.toLocaleString() : '—'
  }

  function timeAgo(v: string): string {
    const ms = Date.now() - new Date(v).getTime()
    if (!Number.isFinite(ms) || ms < 0) return '刚刚'
    const min = Math.floor(ms / 60000)
    if (min < 1) return '刚刚'
    if (min < 60) return `${min} 分钟前`
    const h = Math.floor(min / 60)
    if (h < 24) return `${h} 小时前`
    const d = Math.floor(h / 24)
    if (d < 30) return `${d} 天前`
    return fmtTime(v)
  }

  /** 处理耗时展示：<1 小时显示 X 分钟，<48 小时显示 X 小时，否则 X 天；保留 1 位小数。 */
  function formatDuration(ms: number): string {
    if (!Number.isFinite(ms) || ms < 0) return '—'
    if (ms < 3600 * 1000) return `${(ms / 60000).toFixed(1)} 分钟`
    if (ms < 48 * 3600 * 1000) return `${(ms / 3600000).toFixed(1)} 小时`
    return `${(ms / 86400000).toFixed(1)} 天`
  }

  const rows = ref<ApprovalRequest[]>([])
  const loading = ref(false)
  const loadError = ref('')
  const busyId = ref<string | null>(null)
  const me = ref('')
  const myName = ref('')
  // wo55-437 审批列表 / 流程图页签。
  const activeTab = ref<'list' | 'flows'>('list')
  // wo55-440/441 每条待审批的当前流程节点（request_id 对应当前节点；无流程的不进 map）。
  const currentNodeMap = ref<Record<string, FlowCurrentNode>>({})

  function nodeTypeLabel(t: string | null | undefined): string {
    if (!t) return '未知类型'
    return (FLOW_NODE_TYPE_LABEL as Record<string, string>)[t] ?? t
  }

  /** 读待审批的当前流程节点：逐条调接口，单条失败静默跳过、不打断列表。 */
  async function loadCurrentNodes() {
    const pending = rows.value.filter((item) => item.status === 'pending')
    const settled = await Promise.allSettled(pending.map((item) => getFlowCurrentNode(item.id)))
    const map: Record<string, FlowCurrentNode> = {}
    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled' && result.value.flow_id) {
        map[pending[idx].id] = result.value
      }
    })
    currentNodeMap.value = map
  }
  const filter = ref<FilterKey>('pending')
  const applicantFilter = ref('')
  const actionTypeFilter = ref<'all' | ApprovalRequest['action_type']>('all')
  const handlerFilter = ref('')
  const handlerSelfFilter = ref<'all' | 'mine' | 'others' | 'undecided'>('all')
  const approvalSort = ref<'default' | 'newest' | 'oldest'>('default')
  const deadlineBucket = ref<DeadlineBucket>('all')
  const onlyMine = ref(false)
  // wo55-346 只看我发起的开关：只显示我发起的申请（requester_id === me，
  // 与 wo55-168 本人判定同口径）；与「只看待我审批」互斥；与申请人/状态/
  // 目标类型筛选叠加；只改展示/筛选，不改审批逻辑与权限。
  const onlyMineInitiated = ref(false)
  const remainingSort = ref<'asc' | 'desc'>('asc')
  const batchRejectReason = ref('')
  const batchRejectBusy = ref(false)
  const batchApproveBusy = ref(false)
  const expandedHistoryId = ref<string | null>(null)
  const searchText = ref('')
  const selected = ref<ApprovalRequest[]>([])
  const page = ref(1)
  const pageSize = 20
  const todoSectionRef = ref<HTMLElement | null>(null)

  async function load() {
    loading.value = true
    loadError.value = ''
    const { data, error } = await supabase.rpc('admin_sensitive_action_requests')
    if (error) {
      loadError.value = errMsg(error)
      rows.value = []
    } else {
      rows.value = Array.isArray(data) ? (data as ApprovalRequest[]) : []
    }
    if (me.value) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('display_name,username')
        .eq('id', me.value)
        .maybeSingle()
      myName.value = prof?.display_name?.trim() || prof?.username?.trim() || ''
    }
    // wo55-440/441 待审批的当前流程节点与列表一起读（失败不拦列表）。
    await loadCurrentNodes()
    loading.value = false
  }

  onMounted(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    me.value = user?.id ?? ''
    await load()
  })

  const statusCounts = computed(() => {
    const counts: Record<StatusKey, number> = { pending: 0, approved: 0, rejected: 0, expired: 0 }
    rows.value.forEach((item) => { counts[item.status]++ })
    return counts
  })

  // 审批通过率：已通过 / 已处理（已通过 + 已驳回），已过期不算已处理。
  const approvalRate = computed(() => {
    const approved = statusCounts.value.approved
    const decided = statusCounts.value.approved + statusCounts.value.rejected
    return {
      approved,
      decided,
      pct: decided > 0 ? Math.round((approved / decided) * 1000) / 10 : null
    }
  })

  // 审批耗时统计：已处理 = decided_at 非空；耗时 = decided_at − created_at，负值不计入。
  const approvalDuration = computed(() => {
    const durations = rows.value
      .filter((item) => item.decided_at)
      .map((item) => new Date(item.decided_at as string).getTime() - new Date(item.created_at).getTime())
      .filter((ms) => Number.isFinite(ms) && ms >= 0)
    if (durations.length === 0) return null
    const avg = durations.reduce((a, b) => a + b, 0) / durations.length
    return {
      count: durations.length,
      avgText: formatDuration(avg),
      maxText: formatDuration(Math.max(...durations))
    }
  })

  // 待我审批：待审批且不是我发起的申请，我能处理（申请人不能批自己的申请）。
  function isActionableForMe(item: ApprovalRequest): boolean {
    return item.status === 'pending' && item.requester_id !== me.value
  }

  const deadlineCounts = computed(() => {
    const now = Date.now()
    const counts = { all: 0, soon: 0, later: 0, overdue: 0 }
    rows.value.forEach((item) => {
      if (item.status !== 'pending') return
      counts.all++
      const remain = new Date(item.expires_at).getTime() - now
      if (!Number.isFinite(remain) || remain < 0) counts.overdue++
      else if (remain < 24 * 3600 * 1000) counts.soon++
      else counts.later++
    })
    return counts
  })

  const onlyMineCount = computed(() => rows.value.filter((item) => isActionableForMe(item)).length)

  // wo55-346 我发起的计数：我发起的申请数（requester_id === me），从已加载记录派生。
  const onlyMineInitiatedCount = computed(() => rows.value.filter((item) => item.requester_id === me.value).length)

  // 当前登录人的显示名：myName 为主，取不到时用本人发起过的申请上的 requester_name 兜底。
  const myDisplayName = computed(() => {
    if (myName.value.trim()) return myName.value.trim()
    const mine = rows.value.find((item) => item.requester_id === me.value)
    return mine?.requester_name?.trim() || ''
  })

  function isHandledByMe(item: ApprovalRequest): boolean {
    return myDisplayName.value !== '' && item.decided_by_name !== '' && item.decided_by_name === myDisplayName.value
  }

  const handlerSelfCounts = computed(() => {
    let mine = 0
    let others = 0
    let undecided = 0
    rows.value.forEach((item) => {
      if (!item.decided_by_name) {
        undecided++
        return
      }
      if (myDisplayName.value !== '' && item.decided_by_name === myDisplayName.value) mine++
      else if (myDisplayName.value !== '') others++
    })
    return { all: rows.value.length, mine, others, undecided }
  })

  const applicantOptions = computed(() => {
    const byId = new Map<string, { name: string; count: number }>()
    rows.value.forEach((item) => {
      const entry = byId.get(item.requester_id) ?? { name: item.requester_name?.trim() || item.requester_id.slice(0, 8), count: 0 }
      entry.count++
      byId.set(item.requester_id, entry)
    })
    return [
      { value: '', label: `全部申请人（${rows.value.length} 项）` },
      ...[...byId.entries()].map(([id, entry]) => ({ value: id, label: `${entry.name}（${entry.count} 项）` }))
    ]
  })

  const actionTypeCounts = computed(() => {
    const counts: Record<ApprovalRequest['action_type'], number> = { delete_member_account: 0, set_role: 0 }
    rows.value.forEach((item) => { counts[item.action_type]++ })
    return counts
  })

  const handlerOptions = computed(() => {
    const byName = new Map<string, number>()
    let undecided = 0
    rows.value.forEach((item) => {
      if (item.decided_by_name) byName.set(item.decided_by_name, (byName.get(item.decided_by_name) ?? 0) + 1)
      else undecided++
    })
    return [
      { value: '', label: `全部处理人（${rows.value.length} 项）` },
      ...[...byName.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ value: name, label: `${name}（${count} 项）` })),
      ...(undecided > 0 ? [{ value: '__undecided__', label: `未处理（${undecided} 项）` }] : [])
    ]
  })

  const statusOptions = computed(() => [
    { value: 'all' as FilterKey, label: `全部（${rows.value.length}）` },
    { value: 'approved' as FilterKey, label: `已通过（${statusCounts.value.approved}）` },
    { value: 'rejected' as FilterKey, label: `已驳回（${statusCounts.value.rejected}）` },
    { value: 'pending' as FilterKey, label: `待审批（${statusCounts.value.pending}）` }
  ])

  const actionTypeOptions = computed(() => [
    { value: 'all' as const, label: `全部类型（${rows.value.length}）` },
    { value: 'delete_member_account' as const, label: `永久删除成员账号（${actionTypeCounts.value.delete_member_account}）` },
    { value: 'set_role' as const, label: `调整成员角色（${actionTypeCounts.value.set_role}）` }
  ])

  // wo55-388 「是否我处理」补「未处理」：只显示 decided_by_name 为空的记录；
  // 与「按处理人筛选」里的「未处理」是两个独立筛选、叠加生效，后者不动。
  const handlerSelfOptions = computed(() => [
    { value: 'all' as const, label: `全部（${handlerSelfCounts.value.all}）` },
    { value: 'mine' as const, label: `我处理的（${handlerSelfCounts.value.mine}）` },
    { value: 'others' as const, label: `他人处理的（${handlerSelfCounts.value.others}）` },
    { value: 'undecided' as const, label: `未处理（${handlerSelfCounts.value.undecided}）` }
  ])

  const deadlineOptions = computed(() => [
    { value: 'all' as DeadlineBucket, label: `全部待办（${deadlineCounts.value.all}）` },
    { value: 'soon' as DeadlineBucket, label: `24 小时内到期（${deadlineCounts.value.soon}）` },
    { value: 'later' as DeadlineBucket, label: `24 小时以上（${deadlineCounts.value.later}）` },
    { value: 'overdue' as DeadlineBucket, label: `已过期（${deadlineCounts.value.overdue}）` }
  ])

  const visible = computed(() => {
    let list = [...rows.value]
    if (applicantFilter.value) list = list.filter((item) => item.requester_id === applicantFilter.value)
    if (filter.value !== 'all') list = list.filter((item) => item.status === filter.value)
    if (actionTypeFilter.value !== 'all') list = list.filter((item) => item.action_type === actionTypeFilter.value)
    if (handlerFilter.value === '__undecided__') list = list.filter((item) => !item.decided_by_name)
    else if (handlerFilter.value) list = list.filter((item) => item.decided_by_name === handlerFilter.value)
    if (deadlineBucket.value !== 'all') {
      list = list.filter((item) => {
        if (item.status !== 'pending') return false
        const remain = new Date(item.expires_at).getTime() - Date.now()
        if (deadlineBucket.value === 'overdue') return !Number.isFinite(remain) || remain < 0
        if (deadlineBucket.value === 'soon') return Number.isFinite(remain) && remain >= 0 && remain < 24 * 3600 * 1000
        return Number.isFinite(remain) && remain >= 24 * 3600 * 1000
      })
    }
    if (onlyMine.value) list = list.filter((item) => isActionableForMe(item))
    // wo55-346 只看我发起的：只留我发起的申请（requester_id === me）；与上面全部筛选叠加。
    if (onlyMineInitiated.value) list = list.filter((item) => item.requester_id === me.value)
    if (handlerSelfFilter.value === 'mine') list = list.filter((item) => isHandledByMe(item))
    else if (handlerSelfFilter.value === 'others') {
      list = list.filter((item) => myDisplayName.value !== '' && !!item.decided_by_name && item.decided_by_name !== myDisplayName.value)
    }
    // wo55-388 未处理：只留 decided_by_name 为空的记录。
    else if (handlerSelfFilter.value === 'undecided') list = list.filter((item) => !item.decided_by_name)
    const q = searchText.value.trim()
    if (q) {
      list = list.filter((item) =>
        `${actionLabel(item)} ${item.target_name} ${item.requester_name} ${item.reason} ${statusLabel[item.status]}`.includes(q)
      )
    }
    // 待我审批置顶，再按原规则排：待办按到期升序、已办按提交降序。
    list.sort((a, b) => {
      const rankA = isActionableForMe(a) ? 0 : 1
      const rankB = isActionableForMe(b) ? 0 : 1
      if (rankA !== rankB) return rankA - rankB
      if (approvalSort.value === 'newest') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      if (approvalSort.value === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      if (filter.value === 'pending') {
        const diff = new Date(a.expires_at).getTime() - new Date(b.expires_at).getTime()
        return remainingSort.value === 'asc' ? diff : -diff
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
    return list
  })

  const paged = computed(() => visible.value.slice((page.value - 1) * pageSize, page.value * pageSize))

  watch([filter, applicantFilter, actionTypeFilter, handlerFilter, handlerSelfFilter, deadlineBucket, onlyMine, onlyMineInitiated, searchText], () => {
    page.value = 1
  })

  const emptyText = computed(() => {
    if (onlyMine.value) return '没有待你审批的申请。'
    // wo55-346 我发起的筛选为空时的提示。
    if (onlyMineInitiated.value) return '没有你发起的审批申请。'
    if (deadlineBucket.value !== 'all') return '该剩余期限分档下没有待审批申请。'
    if (handlerSelfFilter.value === 'mine') return '没有你处理的审批记录。'
    if (handlerSelfFilter.value === 'others') return '没有他人处理的审批记录。'
    // wo55-388 未处理筛选为空时的提示。
    if (handlerSelfFilter.value === 'undecided') return '没有未处理的审批记录。'
    if (handlerFilter.value !== '') return '该处理人没有符合筛选的审批记录。'
    if (applicantFilter.value !== '') return '该申请人没有符合状态筛选的申请。'
    if (actionTypeFilter.value !== 'all') return '该类型下没有符合筛选的申请。'
    if (filter.value === 'pending') return '目前没有待审批申请。'
    return '这个状态下暂无审批记录。'
  })

  function expiringSoon(item: ApprovalRequest): boolean {
    return item.status === 'pending' && new Date(item.expires_at).getTime() - Date.now() < 24 * 3600 * 1000
  }

  function sameApplicantHistory(item: ApprovalRequest): ApprovalRequest[] {
    return rows.value
      .filter((x) => x.requester_id === item.requester_id && x.id !== item.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }

  function historyDecisionText(item: ApprovalRequest): string {
    if (item.status === 'pending') return '待审批'
    if (item.status === 'expired') return '已过期，未处理'
    const parts = [item.decided_by_name || '管理员', item.decided_at ? fmtTime(item.decided_at) : '']
    return parts.filter(Boolean).join(' · ') + (item.decision_note ? ` · ${item.decision_note}` : '')
  }

  function pickDeadlineBucket(v: DeadlineBucket) {
    deadlineBucket.value = v
    if (v !== 'all') filter.value = 'pending'
  }

  function bannerToSoon() {
    deadlineBucket.value = 'soon'
    filter.value = 'pending'
    todoSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function toggleOnlyMine() {
    if (onlyMine.value) onlyMine.value = false
    else {
      onlyMine.value = true
      // wo55-346 与「只看我发起的」互斥：点一个、另一个关掉。
      onlyMineInitiated.value = false
      filter.value = 'pending'
    }
  }

  // wo55-346 只看我发起的开关：只显示我发起的申请；与「只看待我审批」互斥。
  function toggleOnlyMineInitiated() {
    if (onlyMineInitiated.value) onlyMineInitiated.value = false
    else {
      onlyMineInitiated.value = true
      onlyMine.value = false
    }
  }

  // wo55-345 审批行复制审批摘要：申请 + 目标 + 申请人 + 状态 + 到期时间
  // 拼成纯文本进剪贴板，只复制当前行已加载字段；到期时间缺失留空，不编造；
  // 复制完只给轻提示，剪贴板不可用时只报失败、不拦审核。
  async function copyApprovalSummary(item: ApprovalRequest): Promise<void> {
    const text = [
      `申请：${actionLabel(item)}`,
      `目标：${item.target_name}`,
      `申请人：${item.requester_name}`,
      `状态：${statusLabel[item.status]}`,
      `到期时间：${item.expires_at ? fmtTime(item.expires_at) : ''}`
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success('审批摘要已复制。')
    } catch {
      ElMessage.error('复制失败：这个浏览器不允许直接复制')
    }
  }

  function toggleRemainingSort() {
    remainingSort.value = remainingSort.value === 'asc' ? 'desc' : 'asc'
    filter.value = 'pending'
    approvalSort.value = 'default'
  }

  function cycleSort() {
    approvalSort.value = approvalSort.value === 'default' ? 'newest' : approvalSort.value === 'newest' ? 'oldest' : 'default'
  }

  function exportApprovalsCsv() {
    if (!visible.value.length) {
      ElMessage.info('当前没有审批记录可导出。')
      return
    }
    const escapeCell = (value: string) => '"' + value.replace(/"/g, '""') + '"'
    const lines = [[
      '申请', '目标', '申请人', '状态', '原因', '提交时间', '到期时间', '处理人', '处理时间', '处理备注', '处理耗时（小时）', '是否超期'
    ].map(escapeCell).join(',')]
    visible.value.forEach((item) => {
      lines.push([
        actionLabel(item),
        item.target_name,
        item.requester_name,
        statusLabel[item.status],
        item.reason,
        fmtTime(item.created_at),
        fmtTime(item.expires_at),
        item.decided_by_name || '',
        item.decided_at ? fmtTime(item.decided_at) : '',
        item.decision_note ?? '',
        item.decided_at
          ? (() => {
              const ms = new Date(item.decided_at as string).getTime() - new Date(item.created_at).getTime()
              return Number.isFinite(ms) && ms >= 0 ? (ms / 3600000).toFixed(1) : ''
            })()
          : '',
        (() => {
          const remain = new Date(item.expires_at).getTime() - Date.now()
          return Number.isFinite(remain) ? (remain < 0 ? '是' : '否') : ''
        })()
      ].map(escapeCell).join(','))
    })
    const stamp = new Date().toISOString().slice(0, 10)
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'qznb-approvals-' + stamp + '.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    ElMessage.success(`已导出 ${visible.value.length} 条审批记录。`)
  }

  async function decide(item: ApprovalRequest, approve: boolean) {
    if (item.status !== 'pending') return
    if (item.requester_id === me.value) {
      ElMessage.warning('这是你发起的申请，需要由另一位超级管理员处理；本人不能批准或拒绝自己的申请。')
      return
    }
    let note = ''
    if (approve) {
      try {
        await ElMessageBox.confirm(
          '批准后将立即执行「' + actionLabel(item) + '」。请先核对申请人、对象和原因。此操作可能不可逆。',
          '确认批准',
          {
            confirmButtonText: '批准并执行',
            cancelButtonText: '取消',
            type: item.action_type === 'delete_member_account' ? 'error' : 'warning'
          }
        )
      } catch {
        return
      }
    } else {
      try {
        const { value } = await ElMessageBox.prompt('填写拒绝原因（至少 3 个字）', '拒绝申请', {
          confirmButtonText: '确认拒绝',
          cancelButtonText: '取消',
          inputPlaceholder: '说明拒绝原因',
          inputValidator: (v: string) => (v && v.trim().length >= 3) || '拒绝原因至少 3 个字'
        })
        note = (value as string).trim()
      } catch {
        return
      }
    }

    busyId.value = item.id
    const { error: decisionError } = await supabase.rpc('admin_decide_sensitive_action', {
      p_request_id: item.id,
      p_approve: approve,
      p_note: note
    })
    busyId.value = null
    if (decisionError) {
      const selfApproval = decisionError.message.toLowerCase().includes('requester cannot approve their own request')
      if (selfApproval) {
        ElMessage.warning('这是你发起的申请，需要由另一位超级管理员处理；本人不能批准或拒绝自己的申请。')
        await load()
      } else {
        ElMessage.error((approve ? '审批执行失败：' : '拒绝申请失败：') + errMsg(decisionError))
      }
      return
    }
    await logAdminAction(approve ? 'approval_approve' : 'approval_reject', {
      request_id: item.id,
      action_type: item.action_type,
      target_user_id: item.target_user_id,
      note
    })
    ElMessage.success(approve ? '审批通过，操作已由数据库执行。' : '已拒绝该审批申请。')
    await load()
  }

  async function batchReject() {
    if (batchRejectBusy.value) return
    const targets = selected.value.filter((item) => isActionableForMe(item))
    const skipped = selected.value.length - targets.length
    if (!targets.length) {
      ElMessage.warning('选中的申请里没有可由你驳回的待审批项（本人发起或已处理的申请不进批量驳回）。')
      return
    }
    const note = batchRejectReason.value.trim().slice(0, 500)
    if (note.length > 0 && note.length < 3) {
      ElMessage.warning('批量驳回理由至少 3 个字，改好后再点批量驳回；留空则会二次确认。')
      return
    }
    if (!note) {
      try {
        await ElMessageBox.confirm(
          `未填写驳回理由，确定要批量驳回选中的 ${targets.length} 项待审批申请吗？驳回后申请人可按原因修改后重新发起。`,
          '确认批量驳回',
          { confirmButtonText: '确认批量驳回', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    batchRejectBusy.value = true
    let ok = 0
    const fails: { label: string; reason: string }[] = []
    for (const item of targets) {
      const { error: decisionError } = await supabase.rpc('admin_decide_sensitive_action', {
        p_request_id: item.id,
        p_approve: false,
        p_note: note
      })
      if (decisionError) fails.push({ label: `${actionLabel(item)}（${item.target_name}）`, reason: errMsg(decisionError) })
      else ok++
    }
    batchRejectBusy.value = false
    const failText = fails.length
      ? `\n失败明细：\n${fails.slice(0, 10).map((f) => `${f.label}：${f.reason}`).join('\n')}${fails.length > 10 ? `\n另有 ${fails.length - 10} 条失败未列出。` : ''}`
      : ''
    ElMessage.info(
      `批量驳回完成：成功 ${ok} 项，失败 ${fails.length} 项。${skipped > 0 ? `跳过 ${skipped} 项（本人发起或非待审批）。` : ''}${failText}`
    )
    if (ok > 0) await logAdminAction('approval_batch_reject', { ok, failed: fails.length, note })
    await load()
  }

  async function batchApprove() {
    if (batchApproveBusy.value) return
    const targets = selected.value.filter((item) => isActionableForMe(item))
    const skipped = selected.value.length - targets.length
    if (!targets.length) {
      ElMessage.warning('选中的申请里没有可由你通过的待审批项（本人发起或已处理的申请不进批量通过）。')
      return
    }
    try {
      await ElMessageBox.confirm(
        `确定要批量通过选中的 ${targets.length} 项待审批申请吗？批准后将立即执行对应操作，此操作可能不可逆。`,
        '确认批量通过',
        { confirmButtonText: '确认批量通过', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    batchApproveBusy.value = true
    let ok = 0
    const fails: { label: string; reason: string }[] = []
    for (const item of targets) {
      const { error: decisionError } = await supabase.rpc('admin_decide_sensitive_action', {
        p_request_id: item.id,
        p_approve: true,
        p_note: ''
      })
      if (decisionError) fails.push({ label: `${actionLabel(item)}（${item.target_name}）`, reason: errMsg(decisionError) })
      else ok++
    }
    batchApproveBusy.value = false
    const failText = fails.length
      ? `\n失败明细：\n${fails.slice(0, 10).map((f) => `${f.label}：${f.reason}`).join('\n')}${fails.length > 10 ? `\n另有 ${fails.length - 10} 条失败未列出。` : ''}`
      : ''
    ElMessage.info(
      `批量通过完成：成功 ${ok} 项，失败 ${fails.length} 项。${skipped > 0 ? `跳过 ${skipped} 项（本人发起或非待审批）。` : ''}${failText}`
    )
    if (ok > 0) await logAdminAction('approval_batch_approve', { ok, failed: fails.length })
    await load()
  }
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    gap: var(--deai-space-2);
    margin-bottom: 16px;
  }

  .stat-card {
    padding: var(--deai-space-2);
    cursor: pointer;
  }

  .stat-value {
    font-size: 24px;
    font-weight: 700;
    line-height: 1.2;
  }

  .stat-label {
    font-size: 13px;
    font-weight: 600;
    margin-top: 2px;
  }

  .stat-hint {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 4px;
  }

  .filter-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--deai-space-2);
  }

  .toolbar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--deai-space-2);
  }

  .search-input {
    flex: 1 1 260px;
    min-width: 200px;
  }

  .batch-reason-input {
    flex: 1 1 260px;
    min-width: 200px;
  }

  .err-text {
    color: var(--el-color-danger);
    font-size: 13px;
    margin-top: var(--deai-space-1);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: 24px 0;
  }

  .cell-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .cell-text {
    font-size: 13px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .history-box {
    margin-top: var(--deai-space-1);
    font-size: 12.5px;
  }

  .history-item {
    margin-top: var(--deai-space-1);
    padding-top: var(--deai-space-1);
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .pager-row {
    display: flex;
    justify-content: flex-end;
    margin-top: var(--deai-space-2);
  }

  .expiry-banner {
    cursor: pointer;
  }

  .approvals-tabs {
    margin-bottom: 4px;
  }
</style>
