<template>
  <div class="admin-zhiorders-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">给栀的工单（{{ awaitingCount }} 条待确认）</h3>
          <p class="text-xs text-g-500 mt-1">
            在这里写要改什么，提交后先是待确认，你再点「确认执行」，栀才会开始改。
            邮件来单也一样：只有带了约定暗号的邮件才建单，没有暗号的不建单、不执行；
            建单后同样要你在这里点确认才执行。删数据、改权限这类事即使确认了，栀动手前也会再跟你确认一次。
          </p>
          <p class="text-xs text-g-500 mt-1">
            待确认 {{ statusCounts.awaiting_confirm ?? 0 }} · 已确认 {{ statusCounts.confirmed ?? 0 }} ·
            执行中 {{ statusCounts.in_progress ?? 0 }} · 已完成 {{ statusCounts.done ?? 0 }} ·
            已取消 {{ statusCounts.cancelled ?? 0 }} · 共 {{ list.length }} 条
          </p>
        </div>
        <ElButton :loading="loading" @click="refresh">刷新</ElButton>
      </div>

      <label class="order-label">标题（最多 100 字）</label>
      <ElInput
        v-model="title"
        :maxlength="100"
        show-word-limit
        placeholder="一句话写要改什么，比如：首页公告换成运动会通知"
      />
      <label class="order-label">要改的内容（最多 2000 字）</label>
      <ElInput
        v-model="content"
        type="textarea"
        :rows="4"
        :maxlength="2000"
        show-word-limit
        placeholder="写清楚改哪里、改成什么样。写得越具体，改得越准。"
      />
      <div class="actions-row">
        <ElButton type="primary" :loading="submitBusy" @click="submit">
          {{ submitBusy ? '提交中…' : '提交工单（先待确认）' }}
        </ElButton>
      </div>

      <div class="filter-row">
        <ElButtonGroup>
          <ElButton
            v-for="opt in filterOptions"
            :key="opt.value"
            :type="filter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="filter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <p v-if="loadError" class="err-text">读取失败：{{ loadError }}</p>
    </div>

    <p v-if="loading && list.length === 0" class="empty-text">正在读取工单…</p>
    <p v-else-if="shown.length === 0 && !loadError" class="empty-text">暂无工单</p>

    <div v-for="order in shown" :key="order.id" class="art-card deai-card order-item">
      <div class="order-meta">
        <span class="text-xs text-g-500">
          {{ order.source === 'email' ? '邮件来单' : '后台提交' }} ·
          {{ (order.created_at || '').slice(0, 16).replace('T', ' ') }}
        </span>
        <ElTag :type="tagType(order.status)">{{ statusLabel[order.status] || order.status }}</ElTag>
        <span
          class="text-xs"
          :style="{ color: order.code_verified ? '#2e7d32' : '#b45309' }"
        >
          {{ order.code_verified ? '暗号已验证' : '未带暗号' }}
        </span>
        <span v-if="order.confirmed_at" class="text-xs text-g-500">
          确认于 {{ order.confirmed_at.slice(0, 16).replace('T', ' ') }}
        </span>
      </div>
      <div v-if="slaStatus(order.id)" class="sla-line">
        <span :class="slaStatus(order.id)!.is_overdue ? 'sla-overdue' : 'sla-ok'">
          SLA：{{ slaLineText(slaStatus(order.id)!) }}
        </span>
        <span v-if="slaStatus(order.id)!.escalations_count > 0" class="text-xs text-g-500">
          · 已升级 {{ slaStatus(order.id)!.escalations_count }} 次
        </span>
      </div>
      <div v-if="slaEvents(order.id).length > 0" class="sla-events">
        <p v-for="ev in slaEvents(order.id)" :key="ev.id" class="text-xs text-g-500">
          {{ slaEventTypeLabel(ev.event_type) }} · {{ (ev.created_at || '').slice(0, 16).replace('T', ' ') }}<span v-if="ev.detail"> · {{ ev.detail }}</span>
        </p>
      </div>
      <div class="order-title">{{ order.title }}</div>
      <div v-if="order.status === 'cancelled'" class="text-xs text-g-500 cancelled-note">
        已取消 · 可重新打开、再确认执行
      </div>
      <div v-else class="flow-steps" :aria-label="'处理进度：' + (statusLabel[order.status] || order.status)">
        <span v-for="(step, i) in flowSteps" :key="step" class="flow-step">
          <span
            class="flow-step-label"
            :class="{ 'flow-step-active': isStepDone(order.status, i) || isStepCurrent(order.status, i) }"
          >
            <span
              class="flow-step-dot"
              :class="{ 'flow-step-dot-active': isStepDone(order.status, i) || isStepCurrent(order.status, i) }"
            />
            {{ statusLabel[step] }}
          </span>
          <span v-if="i < flowSteps.length - 1" class="flow-step-line" />
        </span>
      </div>
      <div class="order-content">{{ order.content }}</div>
      <div class="reply-label-row">
        <label class="order-label reply-label">处理说明（最多 500 字）</label>
        <button type="button" class="reply-expand-btn" @click="toggleReplyExpand(order.id)">
          {{ expandedReplies[order.id] ? '收起' : '展开全文' }}
        </button>
      </div>
      <ElInput
        v-model="replyDrafts[order.id]"
        type="textarea"
        :rows="expandedReplies[order.id] ? replyRows(order) : 2"
        :maxlength="500"
        show-word-limit
        placeholder="栀处理完会在这里留说明…"
      />
      <div class="actions-row">
        <ElButton size="small" type="primary" :loading="busyId === order.id" @click="saveReply(order)">
          {{ busyId === order.id ? '保存中…' : '保存说明' }}
        </ElButton>
        <ElButton
          v-if="order.status === 'awaiting_confirm'"
          size="small"
          :disabled="busyId === order.id"
          @click="confirmOrder(order)"
        >
          {{ busyId === order.id ? '确认中…' : '确认执行' }}
        </ElButton>
        <ElButton
          v-if="order.status === 'confirmed'"
          size="small"
          :disabled="busyId === order.id"
          @click="move(order, 'in_progress')"
        >
          开始处理
        </ElButton>
        <ElButton
          v-if="order.status === 'in_progress'"
          size="small"
          :disabled="busyId === order.id"
          @click="move(order, 'done')"
        >
          标记已完成
        </ElButton>
        <ElButton
          v-if="order.status === 'done' || order.status === 'cancelled'"
          size="small"
          :disabled="busyId === order.id"
          @click="move(order, order.status === 'done' ? 'confirmed' : 'awaiting_confirm')"
        >
          重新打开
        </ElButton>
        <ElButton
          v-if="order.status !== 'cancelled'"
          size="small"
          :disabled="busyId === order.id"
          @click="move(order, 'cancelled')"
        >
          取消工单
        </ElButton>
        <ElButton v-if="isSuper" size="small" type="danger" @click="del(order.id)">删除</ElButton>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">SLA 配置</h3>
          <p class="text-xs text-g-500 mt-1">
            按类型设时限：首次响应多久内要回、解决多久内要办完。快超时提醒、超时自动升级改优先级；只改优先级，不改工单内容、不自动结单。默认普通 24 小时、紧急 4 小时。
          </p>
        </div>
        <ElButton :loading="slaLoading" @click="loadSla">刷新</ElButton>
      </div>
      <p v-if="slaNotDeployed" class="text-xs text-g-500">SLA 后端未上线，配置区待后端合并后可用。</p>
      <p v-else-if="slaConfigError" class="err-text">读取失败：{{ slaConfigError }}</p>
      <template v-else>
        <p v-if="slaRules.length === 0" class="empty-text">暂无 SLA 配置</p>
        <div v-for="rule in slaRules" :key="rule.id" class="sla-rule-row">
          <span class="text-sm">{{ rule.order_type }} · {{ slaPriorityLabel(rule.priority) }}</span>
          <span class="text-xs text-g-500">
            首次响应 {{ formatMinutes(rule.first_response_minutes) }} · 解决 {{ formatMinutes(rule.resolve_minutes) }}
          </span>
          <span class="flex-1" />
          <ElButton v-if="isSuper" size="small" :disabled="cfgBusy" @click="startEditRule(rule)">编辑</ElButton>
          <ElButton v-if="isSuper" size="small" type="danger" :disabled="cfgBusy" @click="deleteRule(rule)">删除</ElButton>
        </div>
        <div v-if="!isSuper" class="text-xs text-g-500 mt-2">只有超管能改 SLA 配置。</div>
        <div v-if="isSuper" class="actions-row">
          <ElButton size="small" type="primary" :disabled="cfgBusy" @click="startNewRule">新增配置</ElButton>
        </div>
        <div v-if="cfgEditing && isSuper" class="sla-form">
          <label class="order-label">工单类型</label>
          <ElInput v-model="cfgForm.order_type" placeholder="比如：zhi_work_order" />
          <label class="order-label">优先级</label>
          <ElSelect v-model="cfgForm.priority" placeholder="选优先级">
            <ElOption label="普通" value="normal" />
            <ElOption label="紧急" value="urgent" />
          </ElSelect>
          <label class="order-label">首次响应时限（分钟）</label>
          <ElInput v-model.number="cfgForm.first_response_minutes" type="number" :min="1" />
          <label class="order-label">解决时限（分钟）</label>
          <ElInput v-model.number="cfgForm.resolve_minutes" type="number" :min="1" />
          <div class="actions-row">
            <ElButton size="small" type="primary" :loading="cfgBusy" @click="saveRule">
              {{ cfgBusy ? '保存中…' : '保存配置' }}
            </ElButton>
            <ElButton size="small" :disabled="cfgBusy" @click="cancelEditRule">取消</ElButton>
          </div>
        </div>
      </template>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-2">SLA 达成统计</h3>
      <p v-if="slaNotDeployed" class="text-xs text-g-500">SLA 后端未上线，统计区待后端合并后可用。</p>
      <p v-else-if="slaStatsError" class="err-text">读取失败：{{ slaStatsError }}</p>
      <div v-else-if="slaStats">
        <p class="text-sm">
          {{
            slaStatRowText({
              total_orders: slaStats.total_orders,
              resolved_orders: slaStats.resolved_orders,
              avg_resolve_seconds: slaStats.avg_resolve_seconds,
              achievement_rate: slaStats.achievement_rate
            })
          }}
        </p>
        <p v-for="(row, i) in slaStats.by_type" :key="i" class="text-xs text-g-500 mt-1">
          {{ slaStatRowText(row) }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    adminListWorkOrderSlas,
    adminUpsertWorkOrderSla,
    adminDeleteWorkOrderSla,
    adminListWorkOrderSlaStatus,
    adminListWorkOrderSlaEvents,
    adminListWorkOrderSlaStats,
    formatRemaining,
    formatMinutes,
    slaPriorityLabel,
    slaEventTypeLabel,
    SLA_DEFAULTS,
    type WorkOrderSlaRule,
    type WorkOrderSlaStatus,
    type WorkOrderSlaEvent,
    type WorkOrderSlaStats
  } from '@/utils/workOrderSla'

  /**
   * 给栀的工单：仅超管（旧站 Admin.tsx TABS_ALL 第三列 true，
   * AdminWorkspace 分组「消息触达」）。口径与旧站
   * src/pages/admin/ZhiWorkOrdersTab.tsx 一致（live main
   * 85c99c813719ff9499abe109ed041d01b9aae45b 实查）。
   *
   * 表 public.zhi_work_orders：读走直接查询（RLS zhi_sel 限管理员，
   * 20261205160000 已授 authenticated SELECT/DELETE）；写只走
   * SECURITY DEFINER RPC：create_zhi_work_order / confirm_zhi_work_order /
   * update_zhi_work_order；删除走直接 delete（RLS zhi_del 限超管）。
   * 三个 RPC 服务端已写 admin_audit_logs（zhi_work_order_created /
   * _confirmed / _updated），前端再补 log_admin_action 记一笔，与旧站
   * alog('zhi_work_order_confirmed' / 'zhi_work_order_delete') 对应。
   * 本页只做后台管理面，不改工单巡查逻辑、不执行任何工单。
   */

  interface Order {
    id: number
    title: string
    content: string
    source: string
    code_verified: boolean
    status: string
    admin_reply: string | null
    created_at: string
    confirmed_at: string | null
  }

  const statusLabel: Record<string, string> = {
    awaiting_confirm: '待确认',
    confirmed: '已确认·待执行',
    in_progress: '执行中',
    done: '已完成',
    cancelled: '已取消'
  }

  const tagType = (status: string): 'warning' | 'info' | 'primary' | 'success' => {
    if (status === 'awaiting_confirm') return 'warning'
    if (status === 'confirmed') return 'info'
    if (status === 'in_progress') return 'primary'
    if (status === 'done') return 'success'
    return 'info'
  }

  // ticketfy 式状态流转：待确认、已确认、执行中、已完成依次流转（已取消走分支，不占步骤）。
  const flowSteps = ['awaiting_confirm', 'confirmed', 'in_progress', 'done'] as const

  function stepIndex(status: string): number {
    return (flowSteps as readonly string[]).indexOf(status)
  }

  function isStepDone(status: string, i: number): boolean {
    const current = stepIndex(status)
    return current >= 0 && (i < current || (status === 'done' && i <= current))
  }

  function isStepCurrent(status: string, i: number): boolean {
    return stepIndex(status) === i
  }

  const filterOptions = [
    { value: 'all', label: '全部' },
    { value: 'awaiting_confirm', label: '待确认' },
    { value: 'confirmed', label: '已确认' },
    { value: 'in_progress', label: '执行中' },
    { value: 'done', label: '已完成' },
    { value: 'cancelled', label: '已取消' }
  ] as const

  const list = ref<Order[]>([])
  const filter = ref('all')
  const title = ref('')
  const content = ref('')
  const submitBusy = ref(false)
  const busyId = ref<number | null>(null)
  const replyDrafts = ref<Record<number, string>>({})
  // 工单 #69（#68 的跟进）：#68 的「展开全文」只在回复超 60 字或含换行时
  // 出现，且用 :autosize 切换高度——Element Plus 2.11.4 只在挂载、输入、
  // type 变化时重算 textarea 高度，不监听 autosize，点展开后框高根本
  // 不变，用户看到的就是「展开没有效果」；且只有刚那单（#68 回复 190 字）
  // 有按钮，别的卡片没有。改法：①按钮每张卡片都有；②展开改用 :rows 切换
  // （原生 rows 属性即时生效，不依赖 autosize 重算），行数按回复换行与
  // 长度估算（手机上一行约 22 字），上限 20 行，空回复展开给 8 行方便写；
  // ③仍只改这一个框的高度，不改列表结构、不做可展开行。
  const expandedReplies = ref<Record<number, boolean>>({})

  function replyRows(order: Order): number {
    const text = replyDrafts.value[order.id] ?? ''
    if (!text.trim()) return 8
    const lines = text
      .split('\n')
      .reduce((n, seg) => n + Math.max(1, Math.ceil(seg.length / 22)), 0)
    return Math.min(20, Math.max(2, lines))
  }

  function toggleReplyExpand(id: number): void {
    expandedReplies.value[id] = !expandedReplies.value[id]
  }
  const loadError = ref('')
  const loading = ref(false)
  const isSuper = ref(false)

  // 工单 SLA（#55，wo55-574~581）：577 SLA 列、578 配置区、580 统计区。
  // 列表保持原来正常渲染（用户 2026-12-26 令：不做展开/收起、不改列表结构），
  // SLA 行直接显示在每张卡片里。RPC 名已按后端契约对齐（2026-12-26 回读生产库核对无差异），见 src/utils/workOrderSla.ts。
  const slaStatusMap = ref<Record<number, WorkOrderSlaStatus>>({})
  const slaEventsMap = ref<Record<number, WorkOrderSlaEvent[]>>({})
  const slaRules = ref<WorkOrderSlaRule[]>([])
  const slaStats = ref<WorkOrderSlaStats | null>(null)
  const slaNotDeployed = ref(false)
  const slaConfigError = ref('')
  const slaStatsError = ref('')
  const slaLoading = ref(false)
  const cfgEditing = ref(false)
  const cfgBusy = ref(false)
  const cfgForm = ref({
    id: null as number | null,
    order_type: 'zhi_work_order',
    priority: 'normal',
    first_response_minutes: 1440,
    resolve_minutes: 1440
  })

  function slaStatus(orderId: number): WorkOrderSlaStatus | null {
    return slaStatusMap.value[orderId] ?? null
  }

  function slaEvents(orderId: number): WorkOrderSlaEvent[] {
    return slaEventsMap.value[orderId] ?? []
  }

  /** SLA 行文案：已办结的只写状态；进行中的写两路剩余时间；超时写超时时长与种类。 */
  function slaLineText(s: WorkOrderSlaStatus): string {
    if (s.status === 'done') return '已完成'
    if (s.status === 'cancelled') return '已取消'
    if (s.is_overdue) {
      const kind = s.overdue_kind === 'first_response' ? '首次响应超时' : '解决超时'
      const secs =
        s.overdue_kind === 'first_response'
          ? s.remaining_first_response_seconds
          : s.remaining_resolve_seconds
      return `已超时 ${formatRemaining(secs).replace(/^超时 /, '')}（${kind}）`
    }
    return `首次响应 ${formatRemaining(s.remaining_first_response_seconds)} · 解决 ${formatRemaining(s.remaining_resolve_seconds)}`
  }

  function slaStatRowText(row: Record<string, unknown>): string {
    const type = typeof row.order_type === 'string' ? row.order_type : ''
    const priority = typeof row.priority === 'string' ? slaPriorityLabel(row.priority) : ''
    const total = typeof row.total_orders === 'number' ? row.total_orders : typeof row.total === 'number' ? row.total : 0
    const resolved = typeof row.resolved_orders === 'number' ? row.resolved_orders : typeof row.resolved === 'number' ? row.resolved : 0
    const avg = typeof row.avg_resolve_seconds === 'number' ? row.avg_resolve_seconds : null
    const rate = typeof row.achievement_rate === 'number' ? row.achievement_rate : null
    const avgText = avg == null ? '—' : formatMinutes(Math.round(avg / 60))
    const rateText = rate == null ? '—' : `${(rate <= 1 ? rate * 100 : rate).toFixed(1)}%`
    return `${[type, priority].filter(Boolean).join(' · ') || '全部'}：共 ${total} 条 · 已解决 ${resolved} 条 · 平均处理 ${avgText} · 达成率 ${rateText}`
  }

  async function loadSla(): Promise<void> {
    if (slaNotDeployed.value) return
    slaLoading.value = true
    const [rulesRes, statsRes, statusRes] = await Promise.all([
      adminListWorkOrderSlas(),
      adminListWorkOrderSlaStats(),
      adminListWorkOrderSlaStatus(list.value.map((item) => item.id))
    ])
    slaLoading.value = false
    const firstNotDeployed = [rulesRes, statsRes, statusRes].find((r) => r.errorCode === 'PGRST202')
    if (firstNotDeployed) {
      slaNotDeployed.value = true
      slaConfigError.value = ''
      slaStatsError.value = ''
      return
    }
    slaConfigError.value = rulesRes.error ?? ''
    slaStatsError.value = statsRes.error ?? ''
    if (rulesRes.data) slaRules.value = rulesRes.data
    if (statsRes.data) slaStats.value = statsRes.data
    if (statusRes.data) {
      const next: Record<number, WorkOrderSlaStatus> = {}
      statusRes.data.forEach((item) => {
        next[item.order_id] = item
      })
      slaStatusMap.value = next
      // 有升级记录的工单才拉明细（最多 5 条），直接 inline 显示，不用展开按钮。
      const escalated = statusRes.data.filter((item) => item.escalations_count > 0)
      const settled = await Promise.allSettled(
        escalated.map((item) => adminListWorkOrderSlaEvents(item.order_id, 5, 0))
      )
      const eventsNext: Record<number, WorkOrderSlaEvent[]> = {}
      settled.forEach((r, i) => {
        if (r.status === 'fulfilled' && r.value.data) eventsNext[escalated[i].order_id] = r.value.data.rows
      })
      slaEventsMap.value = eventsNext
    }
  }

  function startEditRule(rule: WorkOrderSlaRule): void {
    cfgForm.value = {
      id: rule.id,
      order_type: rule.order_type,
      priority: rule.priority,
      first_response_minutes: rule.first_response_minutes,
      resolve_minutes: rule.resolve_minutes
    }
    cfgEditing.value = true
  }

  function startNewRule(): void {
    cfgForm.value = {
      id: null,
      order_type: 'zhi_work_order',
      priority: 'normal',
      first_response_minutes: SLA_DEFAULTS.normalFirstResponseMinutes,
      resolve_minutes: SLA_DEFAULTS.normalResolveMinutes
    }
    cfgEditing.value = true
  }

  function cancelEditRule(): void {
    cfgEditing.value = false
  }

  async function saveRule(): Promise<void> {
    const f = cfgForm.value
    if (!f.order_type.trim()) {
      ElMessage.warning('请先写工单类型。')
      return
    }
    if (!Number.isFinite(f.first_response_minutes) || f.first_response_minutes <= 0) {
      ElMessage.warning('首次响应时限要是大于 0 的分钟数。')
      return
    }
    if (!Number.isFinite(f.resolve_minutes) || f.resolve_minutes <= 0) {
      ElMessage.warning('解决时限要是大于 0 的分钟数。')
      return
    }
    if (cfgBusy.value) return
    cfgBusy.value = true
    const { error } = await adminUpsertWorkOrderSla({
      id: f.id,
      order_type: f.order_type.trim(),
      priority: f.priority,
      first_response_minutes: Math.round(f.first_response_minutes),
      resolve_minutes: Math.round(f.resolve_minutes)
    })
    cfgBusy.value = false
    if (error) {
      ElMessage.error('保存 SLA 配置失败：' + error)
      return
    }
    await logAdminAction('zhi_work_order_sla_upsert', { order_type: f.order_type, priority: f.priority })
    cfgEditing.value = false
    ElMessage.success('SLA 配置已保存。')
    await loadSla()
  }

  async function deleteRule(rule: WorkOrderSlaRule): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `删除这条 SLA 配置吗？\n「${rule.order_type} · ${slaPriorityLabel(rule.priority)}」\n删除后该类型工单不再按这条时限算。`,
        '确认删除',
        { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    const { error } = await adminDeleteWorkOrderSla(rule.id)
    if (error) {
      ElMessage.error('删除 SLA 配置失败：' + error)
      return
    }
    await logAdminAction('zhi_work_order_sla_delete', { id: rule.id })
    ElMessage.success('SLA 配置已删除。')
    await loadSla()
  }

  const shown = computed(() =>
    filter.value === 'all' ? list.value : list.value.filter((item) => item.status === filter.value)
  )

  const awaitingCount = computed(
    () => list.value.filter((item) => item.status === 'awaiting_confirm').length
  )

  const statusCounts = computed(() => {
    const counts: Record<string, number> = {}
    list.value.forEach((item) => {
      counts[item.status] = (counts[item.status] ?? 0) + 1
    })
    return counts
  })

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load(): Promise<void> {
    loading.value = true
    const { data, error } = await supabase
      .from('zhi_work_orders')
      .select('id, title, content, source, code_verified, status, admin_reply, created_at, confirmed_at')
      .order('created_at', { ascending: false })
      .limit(100)
    loading.value = false
    if (error) {
      loadError.value = errMsg(error)
      return
    }
    loadError.value = ''
    const rows = (data ?? []) as Order[]
    list.value = rows
    const drafts: Record<number, string> = {}
    rows.forEach((item) => {
      drafts[item.id] = item.admin_reply ?? ''
    })
    replyDrafts.value = drafts
    void loadSla()
  }

  async function refresh(): Promise<void> {
    await load()
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    await load()
  })

  async function submit(): Promise<void> {
    const t = title.value.trim()
    const c = content.value.trim()
    if (!t || !c) {
      ElMessage.warning('请先写标题和要改的内容。')
      return
    }
    if (t.length > 100) {
      ElMessage.warning('标题不能超过 100 字。')
      return
    }
    if (c.length > 2000) {
      ElMessage.warning('内容不能超过 2000 字。')
      return
    }
    if (submitBusy.value) return
    submitBusy.value = true
    const { data, error } = await supabase.rpc('create_zhi_work_order', { p_title: t, p_content: c })
    submitBusy.value = false
    if (error) {
      ElMessage.error('提交工单失败：' + errMsg(error))
      return
    }
    await logAdminAction('zhi_work_order_created', { order_id: data ?? null, source: 'admin' })
    title.value = ''
    content.value = ''
    ElMessage.success('工单已提交，还是待确认状态，点「确认执行」后栀才会开始执行。')
    await load()
  }

  async function confirmOrder(order: Order): Promise<void> {
    if (busyId.value !== null) return
    try {
      await ElMessageBox.confirm(
        `确认执行这条工单吗？\n「${order.title}」\n确认后栀才会开始按工单改站。`,
        '确认执行',
        { confirmButtonText: '确认执行', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    busyId.value = order.id
    const { error } = await supabase.rpc('confirm_zhi_work_order', { p_order_id: order.id })
    busyId.value = null
    if (error) {
      ElMessage.error('确认失败：' + errMsg(error))
      return
    }
    await logAdminAction('zhi_work_order_confirmed', { id: order.id })
    ElMessage.success('已确认执行，栀会按工单开始改，改好在聊天里告诉你。')
    await load()
  }

  async function move(order: Order, status: string): Promise<void> {
    if (busyId.value !== null) return
    const reply = (replyDrafts.value[order.id] ?? order.admin_reply ?? '').trim()
    if (reply.length > 500) {
      ElMessage.warning('处理说明不能超过 500 字。')
      return
    }
    if (status === 'cancelled') {
      try {
        await ElMessageBox.confirm('取消这条工单吗？取消后可以重新打开、再确认。', '确认取消', {
          confirmButtonText: '确认取消',
          cancelButtonText: '取消',
          type: 'warning'
        })
      } catch {
        return
      }
    }
    busyId.value = order.id
    const { error } = await supabase.rpc('update_zhi_work_order', {
      p_order_id: order.id,
      p_status: status,
      p_admin_reply: reply || undefined
    })
    busyId.value = null
    if (error) {
      ElMessage.error('更新工单失败：' + errMsg(error))
      return
    }
    await logAdminAction('zhi_work_order_updated', {
      order_id: order.id,
      from_status: order.status,
      status
    })
    ElMessage.success(
      status === 'done'
        ? '工单已标记完成。'
        : status === 'in_progress'
          ? '工单已开始处理。'
          : '工单状态已更新。'
    )
    await load()
  }

  async function saveReply(order: Order): Promise<void> {
    if (busyId.value !== null) return
    const reply = (replyDrafts.value[order.id] ?? '').trim()
    if (reply.length > 500) {
      ElMessage.warning('处理说明不能超过 500 字。')
      return
    }
    busyId.value = order.id
    const { error } = await supabase.rpc('update_zhi_work_order', {
      p_order_id: order.id,
      p_status: order.status,
      p_admin_reply: reply || undefined
    })
    busyId.value = null
    if (error) {
      ElMessage.error('保存说明失败：' + errMsg(error))
      return
    }
    await logAdminAction('zhi_work_order_updated', {
      order_id: order.id,
      from_status: order.status,
      status: order.status
    })
    ElMessage.success('处理说明已保存。')
    await load()
  }

  async function del(id: number): Promise<void> {
    try {
      await ElMessageBox.confirm('删除这条工单吗？删除后无法恢复。', '确认删除', {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    const { error } = await supabase.from('zhi_work_orders').delete().eq('id', id)
    if (!error) {
      await logAdminAction('zhi_work_order_delete', { id })
      await load()
    } else {
      ElMessage.error('删除失败：' + errMsg(error))
    }
  }
</script>

<style scoped>
  .order-label {
    display: block;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin: var(--deai-space-2) 0 var(--deai-space-1);
  }

  .order-label:first-of-type {
    margin-top: 0;
  }

  .reply-label-row {
    display: flex;
    gap: 8px;
    align-items: baseline;
    justify-content: space-between;
    margin: 12px 0 6px;
  }

  .reply-label-row .reply-label {
    margin: 0;
  }

  .reply-expand-btn {
    flex-shrink: 0;
    padding: 0;
    font-size: 12px;
    color: var(--el-color-primary);
    cursor: pointer;
    background: none;
    border: none;
  }

  .filter-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .err-text {
    color: var(--deai-danger);
    font-size: 13px;
    margin-top: var(--deai-space-1);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .order-item {
    padding: 16px;
    margin-bottom: var(--deai-space-2);
  }

  .order-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    font-size: 12px;
  }

  .order-title {
    font-size: 14px;
    font-weight: 700;
    margin: var(--deai-space-1) 0 2px;
    overflow-wrap: anywhere;
  }

  .cancelled-note {
    margin-bottom: var(--deai-space-1);
  }

  .flow-steps {
    display: flex;
    gap: 0;
    align-items: center;
    flex-wrap: wrap;
    margin-bottom: var(--deai-space-1);
  }

  .flow-step {
    display: flex;
    align-items: center;
  }

  .flow-step-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  .flow-step-active {
    color: #2e7d32;
    font-weight: 700;
  }

  .flow-step-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: transparent;
    border: 1px solid var(--el-text-color-secondary);
  }

  .flow-step-dot-active {
    background: #2e7d32;
    border-color: #2e7d32;
  }

  .flow-step-line {
    width: 14px;
    height: 1px;
    background: var(--el-border-color);
    margin: 0 4px;
  }

  .order-content {
    font-size: 14px;
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    margin-bottom: var(--deai-space-2);
  }

  .actions-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  /* 工单 SLA（#55，wo55-574~581）：SLA 行直接显示在卡片里，不折叠。 */
  .sla-line {
    font-size: 12px;
    margin: 2px 0;
  }

  .sla-ok {
    color: var(--el-text-color-secondary);
  }

  .sla-overdue {
    color: var(--deai-danger);
    font-weight: 700;
  }

  .sla-events {
    margin: 2px 0;
  }

  .sla-events p {
    margin: 2px 0;
  }

  .sla-rule-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    padding: 8px 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .sla-form {
    margin-top: var(--deai-space-2);
    padding-top: var(--deai-space-2);
    border-top: 1px solid var(--el-border-color-lighter);
  }
</style>
