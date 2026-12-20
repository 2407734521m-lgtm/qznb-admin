<template>
  <div class="admin-authorized-requests-page">
    <!-- 统计卡：点卡切换筛选（口径与旧站 AdminAuthorizedRequests.tsx 一致：待办 = selected + pending；已办 = 其余） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="filter = 'todo'">
        <div class="stat-value">{{ counts.todo }}</div>
        <div class="stat-label">待办</div>
        <div class="stat-hint">今日处理中 + 候选中</div>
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
          <p class="text-xs text-g-500 mt-1">按申请时间排序 · 每日最多完成一项 · 通过/驳回需二次确认并留备注</p>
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
        <ElTableColumn label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <span v-if="row.status === 'selected'" style="display: inline-flex; gap: var(--deai-space-1); flex-wrap: wrap">
              <ElButton size="small" type="danger" plain :disabled="busy === row.id" @click="() => void resolveRequest(row, false)">
                未找到 / 递补
              </ElButton>
              <ElButton size="small" type="primary" :disabled="busy === row.id" @click="() => void resolveRequest(row, true)">
                标记完成
              </ElButton>
            </span>
            <span v-else class="text-xs text-g-500">{{ row.status === 'pending' ? '候选中，等待排到今日处理' : '—' }}</span>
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
  }

  type Filter = 'all' | 'todo' | 'done'

  const statusLabel: Record<string, string> = {
    selected: '今日处理中',
    pending: '候选中',
    not_found: '未找到',
    completed: '已完成',
    closed: '今日名额已用完'
  }
  // 待办 = selected + pending；已办 = completed + not_found + closed（旧站 TODO 集合口径）。
  const TODO = new Set(['selected', 'pending'])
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
  function isMissingFunctionError(e: unknown): boolean {
    if (!e || typeof e !== 'object') return false
    const code = (e as { code?: unknown }).code
    const message = (e as { message?: unknown }).message
    return code === 'PGRST202' || (typeof message === 'string' && message.includes('Could not find the function'))
  }

  async function load(): Promise<void> {
    loading.value = true
    // select('*')：resolution_note 列随迁移上线，迁移前行里没有该字段也能正常读（undefined 视为无备注）。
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
    // 通过/驳回需二次确认并留备注：先填备注（可留空），再二次确认（旧站 promptDialog + confirmDialog 两步口径）。
    let note: string
    try {
      const { value } = await ElMessageBox.prompt(
        found ? '标记为已完成，可留备注（申请人可见的处理说明）：' : '标记为未找到并通知申请人、递补下一位，可留备注：',
        found ? '标记完成' : '标记未找到',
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
    const promptText = found ? '确认将这项申请标记为已完成？' : '确认标记为未找到，并通知申请人、递补下一位？'
    try {
      await ElMessageBox.confirm(promptText, '确认操作', {
        confirmButtonText: found ? '确认完成' : '确认未找到',
        cancelButtonText: '取消',
        type: found ? undefined : 'warning'
      })
    } catch {
      return
    }
    busy.value = item.id
    msg.value = ''
    // 备注随新签名落库；迁移未执行时新签名不存在（PGRST202），退回旧签名先完成处理，并如实告诉管理员备注没存上。
    const trimmedNote = note.trim().slice(0, 500) || null
    let result = await supabase.rpc('admin_resolve_authorized_request', {
      p_request_id: item.id,
      p_found: found,
      p_note: trimmedNote
    })
    let noteDropped = false
    if (result.error && isMissingFunctionError(result.error)) {
      noteDropped = trimmedNote !== null
      result = await supabase.rpc('admin_resolve_authorized_request', {
        p_request_id: item.id,
        p_found: found
      })
    }
    const { data, error } = result
    busy.value = null
    if (error) {
      msg.value = '处理失败：' + errMsg(error)
      return
    }
    const dataMessage = (data as { message?: string } | null)?.message
    const text =
      (dataMessage || (found ? '申请已完成。' : '已标记未找到并处理递补。')) +
      (noteDropped ? '（备注未保存：数据库迁移尚未执行，请执行迁移后重新备注。）' : '')
    msg.value = text
    await logAdminAction('authorized_request_resolve', {
      id: item.id,
      found,
      noteDropped
    })
    ElMessage.success(text)
    await load()
  }

  onMounted(() => {
    void load()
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
