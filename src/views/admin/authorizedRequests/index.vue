<template>
  <div class="admin-authorized-requests-page">
    <!-- 统计卡：点卡切换筛选（口径与旧站 AdminAuthorizedRequests.tsx 一致：待办 = selected + pending；已办 = 其余） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="filter = 'todo'">
        <div class="stat-value">{{ counts.todo }}</div>
        <div class="stat-label">待办</div>
        <div class="stat-hint">今日处理中 / 候选中 / 待复核</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'done'">
        <div class="stat-value">{{ counts.done }}</div>
        <div class="stat-label">已办</div>
        <div class="stat-hint">已完成 / 未找到 / 名额已用完</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'all'">
        <div class="stat-value">{{ counts.all }}</div>
        <div class="stat-label">全部</div>
        <div class="stat-hint">按申请时间排序，最多 100 项</div>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">开盒申请队列</h3>
          <p class="text-xs text-g-500 mt-1">按申请时间排序 · 每日最多完成一项 · 披露须填理由、经第二位管理员复核 · 申请仅当日有效</p>
        </div>
        <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>
      <ElInput v-model="query" placeholder="搜索申请类型、内容、申请人…" clearable class="mb-4" style="width: 100%" />
      <div class="toolbar">
        <ElButton
          v-for="opt in filterOptions"
          :key="opt.value"
          :type="filter === opt.value ? 'primary' : 'default'"
          size="small"
          @click="filter = opt.value"
        >
          {{ opt.label }}
        </ElButton>
      </div>
      <p class="text-xs text-g-500">当前显示 {{ shown.length }} 条 · 已加载 {{ rows.length }} 条</p>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <p v-if="loading && rows.length === 0" class="text-sm text-g-500">正在加载开盒申请队列…</p>
    <div v-else class="art-card deai-card p-4">
      <ElTable :data="shown" style="width: 100%" :empty-text="rows.length === 0 ? '暂无申请。' : '这个筛选下没有申请。'">
        <ElTableColumn prop="request_type" label="类型" width="110">
          <template #default="{ row }">
            <strong>{{ row.request_type }}</strong>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="description" label="申请内容" min-width="200">
          <template #default="{ row }">
            <span class="cell-text">{{ row.description }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="status" label="状态" width="130">
          <template #default="{ row }">
            <ElTag :type="isTodo(row.status) ? 'warning' : 'success'">{{ statusLabel[row.status] || row.status }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="profile_id" label="申请人" width="170">
          <template #default="{ row }">
            <span>{{ row.profile_id.slice(0, 8) }}…{{ row.contact ? ` · ${row.contact}` : '' }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="created_at" label="提交" width="190">
          <template #default="{ row }">
            <span style="white-space: nowrap">{{ formatTime(row.created_at) }}</span>
            <span v-if="isTodo(row.status)" class="cell-sub">已等待 {{ timeAgo(row.created_at) }}</span>
            <span class="cell-sub">日期：{{ row.request_date }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="resolution_note" label="处理备注" min-width="160">
          <template #default="{ row }">
            <span v-if="row.resolution_note" class="cell-text">{{ row.resolution_note }}</span>
            <span v-else class="text-xs text-g-500">—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="230" fixed="right">
          <template #default="{ row }">
            <span v-if="row.status === 'selected'" style="display: inline-flex; gap: var(--deai-space-1); flex-wrap: wrap">
              <ElButton size="small" type="danger" plain :disabled="busy === row.id" @click="() => void resolveRequest(row, false)">
                未找到 / 递补
              </ElButton>
              <ElButton size="small" type="primary" :disabled="busy === row.id" @click="() => void resolveRequest(row, true)">
                标记完成（待复核）
              </ElButton>
            </span>
            <span
              v-else-if="row.status === 'pending_confirm'"
              style="display: inline-flex; gap: var(--deai-space-1); flex-wrap: wrap"
            >
              <template v-if="row.resolved_by && row.resolved_by === me">
                <span class="text-xs text-g-500">你已提交，等待另一位管理员复核</span>
              </template>
              <template v-else>
                <span class="text-xs text-g-500">
                  提交人 {{ row.resolved_by ? row.resolved_by.slice(0, 8) : '—' }}…
                </span>
                <ElButton
                  size="small"
                  type="primary"
                  :disabled="busy === row.id"
                  @click="() => void confirmRequest(row, true)"
                >
                  复核确认
                </ElButton>
                <ElButton
                  size="small"
                  type="danger"
                  plain
                  :disabled="busy === row.id"
                  @click="() => void confirmRequest(row, false)"
                >
                  驳回复核
                </ElButton>
              </template>
            </span>
            <span v-else class="text-xs text-g-500">{{
              row.status === 'pending'
                ? '候选中，等待排到今日处理'
                : row.status === 'expired'
                  ? '已过期，未在当日处理'
                  : '—'
            }}</span>
          </template>
        </ElTableColumn>
      </ElTable>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction, timeAgo } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface AuthorizedRequestItem {
    id: string
    profile_id: string
    request_date: string
    request_type: string
    description: string
    contact: string | null
    status: string
    created_at: string
    resolution_note?: string | null
    resolved_by?: string | null
    resolved_at?: string | null
    confirmed_by?: string | null
    confirmed_at?: string | null
  }

  type Filter = 'all' | 'todo' | 'done'

  const statusLabel: Record<string, string> = {
    selected: '今日处理中',
    pending: '候选中',
    pending_confirm: '待复核',
    not_found: '未找到',
    completed: '已完成',
    closed: '今日名额已用完',
    expired: '已过期'
  }
  // 待办 = selected + pending + pending_confirm；已办 = completed + not_found + closed + expired（旧站 TODO 集合口径）。
  const TODO = new Set(['selected', 'pending', 'pending_confirm'])
  function isTodo(status: string): boolean {
    return TODO.has(status)
  }

  const FILTER_DEFS = [
    { value: 'todo', label: '待办' },
    { value: 'done', label: '已办' },
    { value: 'all', label: '全部' }
  ] as const

  const rows = ref<AuthorizedRequestItem[]>([])
  const filter = ref<Filter>('todo')
  const busy = ref<string | null>(null)
  const query = ref('')
  const loading = ref(true)
  const msg = ref('')
  const me = ref('')

  const counts = computed(() => ({
    all: rows.value.length,
    todo: rows.value.filter((r) => isTodo(r.status)).length,
    done: rows.value.filter((r) => !isTodo(r.status)).length
  }))

  const filterOptions = computed(() =>
    FILTER_DEFS.map(({ value, label }) => ({
      value: value as Filter,
      label: `${label} ${value === 'all' ? rows.value.length : counts.value[value as 'todo' | 'done']}`
    }))
  )

  const shown = computed(() => {
    const byStatus =
      filter.value === 'all'
        ? rows.value
        : rows.value.filter((r) => (filter.value === 'todo' ? isTodo(r.status) : !isTodo(r.status)))
    const q = query.value.trim().toLocaleLowerCase()
    if (!q) return byStatus
    return byStatus.filter((r) =>
      [r.request_type, r.description, r.profile_id, r.contact ?? ''].join(' ').toLocaleLowerCase().includes(q)
    )
  })

  function formatTime(s: string): string {
    return new Date(s).toLocaleString()
  }
  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }
  async function load(): Promise<void> {
    loading.value = true
    // select('*')：resolution_note / resolved_by 等列随迁移上线，迁移前行里没有这些字段也能正常读（undefined 视为无）。
    const { data, error } = await supabase
      .from('authorized_request_queue')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(100)
    loading.value = false
    if (error) {
      msg.value = '读取队列失败：' + errMsg(error)
      return
    }
    msg.value = ''
    rows.value = (data ?? []) as AuthorizedRequestItem[]
  }

  async function resolveRequest(item: AuthorizedRequestItem, found: boolean): Promise<void> {
    // 披露（标记完成）须填理由（至少 3 个字）并经第二位管理员复核：先填理由，再二次确认，
    // 提交后行进入待复核，不直接完成。未找到不披露，备注仍可留空。
    let note: string
    try {
      const { value } = await ElMessageBox.prompt(
        found
          ? '填写披露理由（必填，至少 3 个字，申请人可见）：'
          : '标记为未找到并通知申请人、递补下一位，可留备注：',
        found ? '标记完成（待复核）' : '标记未找到',
        {
          confirmButtonText: '下一步',
          cancelButtonText: '取消',
          inputPlaceholder: found ? '披露理由（必填，至少 3 个字）' : '备注（可留空）',
          inputValue: '',
          inputValidator: found
            ? (v: string) => (v && v.trim().length >= 3) || '披露理由至少 3 个字'
            : undefined
        }
      )
      note = value ?? ''
    } catch {
      return
    }
    const promptText = found
      ? '确认提交这项披露待复核？提交后需另一位管理员确认才会正式完成。'
      : '确认标记为未找到，并通知申请人、递补下一位？'
    try {
      await ElMessageBox.confirm(promptText, '确认操作', {
        confirmButtonText: found ? '提交待复核' : '确认未找到',
        cancelButtonText: '取消',
        type: found ? undefined : 'warning'
      })
    } catch {
      return
    }
    busy.value = item.id
    msg.value = ''
    const trimmedNote = note.trim().slice(0, 500) || null
    const { data, error } = await supabase.rpc('admin_resolve_authorized_request', {
      p_request_id: item.id,
      p_found: found,
      p_note: trimmedNote
    })
    busy.value = null
    if (error) {
      msg.value = '处理失败：' + errMsg(error)
      return
    }
    // 后端未升级时旧 RPC 直接完成（返回无 status），按返回的 status 选文案，不误导。
    const dataStatus = (data as { status?: string } | null)?.status
    const dataMessage = (data as { message?: string } | null)?.message
    const text =
      dataMessage ||
      (found
        ? dataStatus === 'pending_confirm'
          ? '已提交待复核，等待第二位管理员确认。'
          : '申请已完成。'
        : '已标记未找到并处理递补。')
    msg.value = text
    await logAdminAction('authorized_request_resolve', {
      id: item.id,
      found
    })
    ElMessage.success(text)
    await load()
  }

  async function confirmRequest(item: AuthorizedRequestItem, confirm: boolean): Promise<void> {
    // 第二人复核：通过则正式完成（通知申请人、关闭同日候选）；驳回须填理由，退回处理中。
    // 后端强制复核人不得与提交人相同，前端只做按钮级提示。
    let note = ''
    if (!confirm) {
      try {
        const { value } = await ElMessageBox.prompt(
          '填写驳回理由（必填，至少 3 个字）：',
          '驳回复核',
          {
            confirmButtonText: '下一步',
            cancelButtonText: '取消',
            inputPlaceholder: '驳回理由（必填，至少 3 个字）',
            inputValue: '',
            inputValidator: (v: string) => (v && v.trim().length >= 3) || '驳回理由至少 3 个字'
          }
        )
        note = value ?? ''
      } catch {
        return
      }
    } else {
      try {
        const { value } = await ElMessageBox.prompt(
          '复核通过，可留备注（可留空，将作为最终处理备注）：',
          '复核确认',
          {
            confirmButtonText: '下一步',
            cancelButtonText: '取消',
            inputPlaceholder: '备注（可留空）',
            inputValue: ''
          }
        )
        note = value ?? ''
      } catch {
        return
      }
    }
    const promptText = confirm
      ? '确认复核通过？确认后这项申请正式完成，并通知申请人。'
      : '确认驳回复核？申请将退回处理中状态，驳回理由申请人可见。'
    try {
      await ElMessageBox.confirm(promptText, '确认操作', {
        confirmButtonText: confirm ? '确认通过' : '确认驳回',
        cancelButtonText: '取消',
        type: confirm ? undefined : 'warning'
      })
    } catch {
      return
    }
    busy.value = item.id
    msg.value = ''
    const trimmedNote = note.trim().slice(0, 500) || null
    const { data, error } = await supabase.rpc('admin_confirm_authorized_request', {
      p_request_id: item.id,
      p_confirm: confirm,
      p_note: trimmedNote
    })
    busy.value = null
    if (error) {
      msg.value = '复核失败：' + errMsg(error)
      return
    }
    const dataMessage = (data as { message?: string } | null)?.message
    const text = dataMessage || (confirm ? '复核通过，申请已完成。' : '已驳回，申请退回处理中。')
    msg.value = text
    await logAdminAction('authorized_request_confirm', {
      id: item.id,
      confirm
    })
    ElMessage.success(text)
    await load()
  }

  onMounted(() => {
    void load()
    void (async () => {
      const { data } = await supabase.auth.getUser()
      me.value = data.user?.id ?? ''
    })()
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-bottom: 16px;
  }

  @media (max-width: 900px) {
    .stat-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .stat-grid {
      grid-template-columns: 1fr;
    }
  }

  .stat-card {
    padding: 16px;
    cursor: pointer;
  }

  .stat-value {
    font-size: 24px;
    font-weight: 800;
    line-height: 1.2;
  }

  .stat-label {
    font-size: 13px;
    font-weight: 700;
    margin-top: 4px;
  }

  .stat-hint {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 8px;
  }

  .cell-text {
    font-size: 13px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .cell-sub {
    display: block;
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }
</style>
