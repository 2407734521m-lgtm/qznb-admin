<template>
  <div class="admin-todos-page">
    <AdminPageHeader title="待办中心" description="审核、审批、异常与运维提醒汇总 · 每项均为真实数据，点按跳到对应处理页">
      <template #actions>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="loading && rows.length === 0" class="text-sm text-g-500 mb-4">正在汇总各队列…</p>
    <p v-if="loadError" class="text-sm mb-4" style="color: var(--deai-danger)">汇总失败：{{ loadError }}</p>

    <div class="art-card p-5">
      <div class="table-scroll">
        <ElTable :data="rows" style="width: 100%" :empty-text="loading ? '正在汇总…' : '暂无待办'">
          <ElTableColumn label="待办事项" min-width="160">
            <template #default="{ row }">{{ row.label }}</template>
          </ElTableColumn>
          <ElTableColumn label="数量" width="140">
            <template #default="{ row }">
              <span v-if="row.failed" style="color: var(--deai-danger)">读取失败</span>
              <span v-else-if="row.isText" :style="row.danger ? { color: 'var(--deai-danger)' } : undefined">{{ row.value }}</span>
              <span v-else class="todo-count">{{ row.value }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="说明" min-width="180">
            <template #default="{ row }">
              <span class="text-xs text-g-500">{{ row.hint }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="110">
            <template #default="{ row }">
              <ElButton type="primary" link size="small" @click="() => go(row.routeName)">去处理</ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
      <p class="text-xs text-g-500 mt-3">
        待办计数口径与总览页一致；审批、开盒、登录异常、工单、SLA 超时与备份行各自独立读取，某一项失败只显示“读取失败”，不影响其他行。SLA 超时行置顶，超时工单点进去看 SLA 列。
        备份行只反映最近一次人工备份登记的状态，自动备份只做数据库导出，不代表 Storage 文件本体已备份。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { supabase } from '@/utils/supabase'
  import { loadTodoCounts } from '@/utils/overview'
  import { adminListWorkOrderSlaOverdue } from '@/utils/workOrderSla'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'

  /**
   * 统一待办中心（V2 新建，/dashboard/todos）。
   * 只做聚合，不另写一套待办后端；每一行复用对应页已有的查询办法：
   * - 表白 / 歌声 / 段位 / 举报 / 反馈：loadTodoCounts()（与总览页同口径）。
   * - 审批：admin_sensitive_action_requests（approvals 页同款），只数 pending。
   * - 开盒：authorized_request_queue（authorizedRequests 页同款表），只数 pending。
   * - 登录异常：admin_list_login_anomalies（security 页同款），只数 pending。
   * - 工单：zhi_work_orders（zhiOrders 页同款表），未处理 = awaiting_confirm / confirmed / in_progress。
   * - SLA 超时工单：admin_list_work_order_sla_overdue（#55，wo55-579），置顶第一行。
   * - 备份：admin_backup_overview（system 健康检查页同款），取最近一次人工备份登记。
   */

  interface TodoRow {
    key: string
    label: string
    hint: string
    routeName: string
    value: number | string
    isText: boolean
    failed: boolean
    /** 读数成功、但业务本身失败（如最近一次备份失败），文字走统一错误色；与 failed（读取失败）不是同一语义。 */
    danger?: boolean
  }

  const router = useRouter()
  const loading = ref(false)
  const loadError = ref('')
  const rows = ref<TodoRow[]>([])

  function go(routeName: string): void {
    void router.push({ name: routeName })
  }

  function errText(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load(): Promise<void> {
    loading.value = true
    loadError.value = ''
    const settled = await Promise.allSettled([
      // 0: 五项待办计数
      loadTodoCounts(),
      // 1: 待审批数
      supabase.rpc('admin_sensitive_action_requests'),
      // 2: 开盒待处理数
      supabase.from('authorized_request_queue').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      // 3: 未处理登录异常数
      supabase.rpc('admin_list_login_anomalies', { p_status: 'pending', p_limit: 1, p_offset: 0 }),
      // 4: 工单未处理数
      supabase
        .from('zhi_work_orders')
        .select('id', { count: 'exact', head: true })
        .in('status', ['awaiting_confirm', 'confirmed', 'in_progress']),
      // 5: 最近一次备份
      supabase.rpc('admin_backup_overview'),
      // 6: SLA 超时工单（#55，wo55-579）
      adminListWorkOrderSlaOverdue(50)
    ])
    loading.value = false

    const next: TodoRow[] = []
    const todo = settled[0]
    const todoLabels: Array<[keyof Awaited<ReturnType<typeof loadTodoCounts>>, string, string, string]> = [
      ['love', '表白墙待审核', '待审核的表白', 'LoveWall'],
      ['song', '歌声墙待审核', '待审核的歌声', 'SongWall'],
      ['game', '段位待审核', '待审核的段位', 'Game'],
      ['report', '举报待处理', '待处理的举报', 'ReviewCenter'],
      ['feedback', '反馈待处理', '待处理的反馈', 'Feedback']
    ]
    if (todo.status === 'fulfilled') {
      todoLabels.forEach(([key, label, hint, routeName]) => {
        next.push({ key, label, hint, routeName, value: todo.value[key], isText: false, failed: false })
      })
    } else {
      todoLabels.forEach(([key, label, hint, routeName]) => {
        next.push({ key, label, hint, routeName, value: 0, isText: false, failed: true })
      })
    }

    // 审批
    const approvals = settled[1]
    if (approvals.status === 'fulfilled' && !approvals.value.error) {
      const list = Array.isArray(approvals.value.data) ? approvals.value.data : []
      next.push({
        key: 'approvals',
        label: '审批待处理',
        hint: '待审批的敏感操作申请',
        routeName: 'Approvals',
        value: list.filter((r: { status?: string }) => r.status === 'pending').length,
        isText: false,
        failed: false
      })
    } else {
      next.push({
        key: 'approvals',
        label: '审批待处理',
        hint: '待审批的敏感操作申请',
        routeName: 'Approvals',
        value: 0,
        isText: false,
        failed: true
      })
    }

    // 开盒
    const queue = settled[2]
    if (queue.status === 'fulfilled' && !queue.value.error) {
      next.push({
        key: 'authorized',
        label: '开盒待处理',
        hint: '开盒队列中待处理的申请',
        routeName: 'AuthorizedRequests',
        value: queue.value.count ?? 0,
        isText: false,
        failed: false
      })
    } else {
      next.push({
        key: 'authorized',
        label: '开盒待处理',
        hint: '开盒队列中待处理的申请',
        routeName: 'AuthorizedRequests',
        value: 0,
        isText: false,
        failed: true
      })
    }

    // 登录异常
    const anomalies = settled[3]
    if (anomalies.status === 'fulfilled' && !anomalies.value.error) {
      const payload = (anomalies.value.data ?? {}) as { total?: number; rows?: unknown[] }
      const total =
        typeof payload.total === 'number' ? payload.total : Array.isArray(payload.rows) ? payload.rows.length : 0
      next.push({
        key: 'anomalies',
        label: '登录异常未处理',
        hint: '待处理的登录异常提醒',
        routeName: 'Security',
        value: total,
        isText: false,
        failed: false
      })
    } else {
      next.push({
        key: 'anomalies',
        label: '登录异常未处理',
        hint: '待处理的登录异常提醒',
        routeName: 'Security',
        value: 0,
        isText: false,
        failed: true
      })
    }

    // 工单
    const orders = settled[4]
    if (orders.status === 'fulfilled' && !orders.value.error) {
      next.push({
        key: 'orders',
        label: '给栀的工单未处理',
        hint: '待确认 / 已确认 / 执行中的工单',
        routeName: 'ZhiOrders',
        value: orders.value.count ?? 0,
        isText: false,
        failed: false
      })
    } else {
      next.push({
        key: 'orders',
        label: '给栀的工单未处理',
        hint: '待确认 / 已确认 / 执行中的工单',
        routeName: 'ZhiOrders',
        value: 0,
        isText: false,
        failed: true
      })
    }

    // 备份：最近一次人工备份登记；取不到就显示“未统计”，不编造。
    const backup = settled[5]
    if (backup.status === 'fulfilled' && !backup.value.error && backup.value.data) {
      const snap = backup.value.data as {
        manual_backup_logs?: Array<{ status: string; scope: string; created_at: string; note: string | null }>
      }
      const latest = Array.isArray(snap.manual_backup_logs) ? snap.manual_backup_logs[0] : undefined
      if (!latest) {
        next.push({
          key: 'backup',
          label: '最近一次备份',
          hint: '人工备份登记',
          routeName: 'Backups',
          value: '未统计',
          isText: true,
          failed: false
        })
      } else if (latest.status === 'fail' || latest.status === 'failed') {
        next.push({
          key: 'backup',
          label: '最近一次备份',
          hint: `备份失败（${new Date(latest.created_at).toLocaleString()}）`,
          routeName: 'Backups',
          value: '失败，请检查',
          isText: true,
          failed: false,
          danger: true
        })
      } else {
        next.push({
          key: 'backup',
          label: '最近一次备份',
          hint: '人工备份登记',
          routeName: 'Backups',
          value: `${latest.status} · ${new Date(latest.created_at).toLocaleString()}`,
          isText: true,
          failed: false
        })
      }
    } else {
      next.push({
        key: 'backup',
        label: '最近一次备份',
        hint: '人工备份登记',
        routeName: 'Backups',
        value: '未统计',
        isText: true,
        failed: false
      })
    }

    rows.value = next
    // SLA 超时工单（579）：置顶第一行。SLA 后端未上线时显示“待上线”，不刷失败；
    // 其它读取失败才标“读取失败”，与其余行互不影响。
    const sla = settled[6]
    if (sla.status === 'fulfilled' && sla.value.data) {
      const overdue = sla.value.data
      rows.value.unshift({
        key: 'sla-overdue',
        label: 'SLA 超时工单',
        hint: '已超时未处理的工单，点进去看 SLA 列',
        routeName: 'ZhiOrders',
        value: `${overdue.length} 条`,
        isText: true,
        failed: false,
        danger: overdue.length > 0
      })
    } else if (sla.status === 'fulfilled' && sla.value.errorCode === 'PGRST202') {
      rows.value.unshift({
        key: 'sla-overdue',
        label: 'SLA 超时工单',
        hint: 'SLA 后端未上线',
        routeName: 'ZhiOrders',
        value: '待上线',
        isText: true,
        failed: false
      })
    } else {
      rows.value.unshift({
        key: 'sla-overdue',
        label: 'SLA 超时工单',
        hint: '已超时未处理的工单',
        routeName: 'ZhiOrders',
        value: 0,
        isText: false,
        failed: true
      })
    }
    if (next.some((r) => r.failed)) {
      loadError.value =
        '部分队列读取失败（可能为权限不足：审批、工单与备份行仅超管可见），失败行已标“读取失败”，其余行不受影响。' +
        (todo.status === 'rejected' ? '待办计数失败：' + errText(todo.reason) : '')
    }
  }

  onMounted(() => void load())
</script>

<style scoped>
  .admin-todos-page {
    min-width: 0;
  }

  .table-scroll {
    overflow-x: auto;
  }

  .todo-count {
    font-weight: 700;
    font-size: 16px;
  }
</style>
