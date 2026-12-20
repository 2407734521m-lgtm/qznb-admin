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
      <label class="order-label">处理说明（最多 500 字）</label>
      <ElInput
        v-model="replyDrafts[order.id]"
        type="textarea"
        :rows="2"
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
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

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
  const loadError = ref('')
  const loading = ref(false)
  const isSuper = ref(false)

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
</style>
