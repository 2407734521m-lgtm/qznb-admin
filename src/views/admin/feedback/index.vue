<template>
  <div class="admin-feedback-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">反馈与申诉</h3>
          <p class="text-xs text-g-500 mt-1">
            待处理 {{ statusCounts.open }} · 处理中 {{ statusCounts.in_progress }} · 已处理 {{ statusCounts.done }} · 共 {{ list.length }} 条
          </p>
        </div>
        <span class="todo-pill">{{ todo }} 条待跟进</span>
      </div>
      <div class="filter-row">
        <ElButtonGroup>
          <ElButton
            v-for="opt in statusOptions"
            :key="opt.value"
            :type="filter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="filter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
        <ElButton size="small" :loading="loading" @click="refresh">刷新</ElButton>
        <!-- wo55-343 反馈导出 CSV：只导当前筛选后的反馈（shown）；列与列表一致；无反馈时禁用。 -->
        <ElButton size="small" :disabled="shown.length === 0" @click="exportFeedbacksCsv">
          {{ `导出反馈 CSV（${shown.length} 条）` }}
        </ElButton>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">分类：</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in kindOptions"
            :key="opt.value"
            :type="kindFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="kindFilter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <p v-if="loadError" class="err-text">读取失败：{{ loadError }}</p>
    </div>

    <p v-if="!loading && shown.length === 0 && !loadError" class="empty-text">暂无反馈</p>
    <p v-if="loading" class="empty-text">正在读取反馈…</p>

    <div v-for="f in shown" :key="f.id" class="art-card deai-card feedback-item">
      <div class="feedback-meta">
        <span class="text-xs text-g-500">{{ f.kind === 'login' ? '登录反馈' : '意见反馈' }} · {{ (f.created_at || '').slice(0, 16).replace('T', ' ') }}</span>
        <ElTag :type="f.status === 'open' ? 'warning' : f.status === 'in_progress' ? 'info' : 'success'">
          {{ statusLabel[f.status] || f.status }}
        </ElTag>
        <span v-if="f.name || f.contact" class="text-xs text-g-500">— {{ f.name ?? '' }}{{ f.name && f.contact ? ' / ' : '' }}{{ f.contact ?? '' }}</span>
      </div>
      <div class="feedback-body">
        <template v-if="f.content.length > 200">
          {{ f.content.slice(0, 200) }}……
          <ElCollapse>
            <ElCollapseItem title="展开全文">
              <div>{{ f.content }}</div>
            </ElCollapseItem>
          </ElCollapse>
        </template>
        <template v-else>{{ f.content }}</template>
      </div>
      <label class="feedback-label">给提交人的处理说明（最多 500 字）</label>
      <ElInput
        v-model="noteDrafts[f.id]"
        type="textarea"
        :rows="2"
        :maxlength="500"
        show-word-limit
        placeholder="填写用户可见的处理结果或下一步安排…"
      />
      <div class="actions-row">
        <ElButton size="small" type="primary" :loading="busyId === f.id" @click="saveFeedback(f, f.status || 'open')">
          保存说明并通知
        </ElButton>
        <ElButton v-if="f.status === 'open'" size="small" :disabled="busyId === f.id" @click="saveFeedback(f, 'in_progress')">
          开始处理
        </ElButton>
        <ElButton v-if="f.status !== 'done'" size="small" :disabled="busyId === f.id" @click="saveFeedback(f, 'done')">
          标记已处理
        </ElButton>
        <ElButton v-if="f.status === 'done'" size="small" :disabled="busyId === f.id" @click="saveFeedback(f, 'open')">
          重新打开
        </ElButton>
        <ElButton v-if="f.user_id" size="small" @click="replyOpen = replyOpen === f.id ? null : f.id">站内私信</ElButton>
        <!-- wo55-344 复制反馈内容：提交人 + 分类 + 内容 + 时间进剪贴板。 -->
        <ElButton size="small" @click="copyFeedback(f)">复制反馈内容</ElButton>
        <ElButton v-if="isSuper" size="small" type="danger" @click="delFeedback(f.id)">删除</ElButton>
      </div>
      <div v-if="f.handled_at" class="handled-at">最近处理：{{ new Date(f.handled_at).toLocaleString() }}</div>
      <div v-if="replyOpen === f.id" class="reply-box">
        <ElInput
          v-model="replyText[f.id]"
          type="textarea"
          :rows="3"
          :maxlength="2000"
          show-word-limit
          placeholder="发送一条站内私信…"
        />
        <div class="actions-row">
          <ElButton size="small" type="primary" :loading="replyBusy" @click="sendReply(f)">发送私信</ElButton>
          <ElButton size="small" @click="replyOpen = null">取消</ElButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface FeedbackRow {
    id: number
    name: string | null
    contact: string | null
    content: string
    kind: string
    status: string
    created_at: string
    user_id: string | null
    admin_note: string | null
    handled_at: string | null
  }

  const statusLabel: Record<string, string> = {
    open: '待处理',
    in_progress: '处理中',
    done: '已处理'
  }

  const list = ref<FeedbackRow[]>([])
  const filter = ref('all')
  const kindFilter = ref<'all' | 'login' | 'other'>('all')
  const replyOpen = ref<number | null>(null)
  const replyText = ref<Record<number, string>>({})
  const noteDrafts = ref<Record<number, string>>({})
  const replyBusy = ref(false)
  const busyId = ref<number | null>(null)
  const loadError = ref('')
  const loading = ref(false)
  const isSuper = ref(false)

  const statusOptions = [
    { value: 'all', label: '全部' },
    { value: 'open', label: '待处理' },
    { value: 'in_progress', label: '处理中' },
    { value: 'done', label: '已处理' }
  ]
  const kindOptions = [
    { value: 'all', label: '全部分类' },
    { value: 'login', label: '登录反馈' },
    { value: 'other', label: '意见反馈' }
  ] as const

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load() {
    loading.value = true
    const { data, error } = await supabase
      .from('feedbacks')
      .select('id, name, contact, content, kind, status, created_at, user_id, admin_note, handled_at')
      .order('created_at', { ascending: false })
      .limit(100)
    loading.value = false
    if (error) {
      loadError.value = errMsg(error)
      return
    }
    loadError.value = ''
    const rows = (data ?? []) as FeedbackRow[]
    list.value = rows
    const drafts: Record<number, string> = {}
    rows.forEach((item) => {
      drafts[item.id] = item.admin_note ?? ''
    })
    noteDrafts.value = drafts
  }

  async function refresh() {
    await load()
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    await load()
  })

  async function saveFeedback(fb: FeedbackRow, status: string) {
    if (busyId.value !== null) return
    const note = (noteDrafts.value[fb.id] ?? fb.admin_note ?? '').trim()
    if (note.length > 500) {
      ElMessage.warning('给用户的处理说明不能超过 500 字。')
      return
    }
    busyId.value = fb.id
    const { error } = await supabase.rpc('admin_update_feedback', {
      p_feedback_id: fb.id,
      p_status: status,
      p_admin_note: note || undefined
    })
    busyId.value = null
    if (error) {
      ElMessage.error('更新反馈失败：' + errMsg(error))
      return
    }
    ElMessage.success('反馈状态已更新' + (fb.user_id ? '，已向提交人发送进度通知。' : '。'))
    await load()
  }

  // wo55-343 反馈导出 CSV（写法照旧站 wo55-138 exportAppealsCsv：Blob + '\uFEFF' + '\r\n'）：
  // 只导当前筛选后的反馈（shown：状态/分类筛选都生效）；列为提交人 / 内容 / 分类 / 状态 / 提交时间 / 处理说明，与列表一致；
  // 提交人取 name、没有写「匿名」；分类 login=登录反馈、其余=意见反馈；处理说明取 admin_note；没有的字段留空，不编造。
  function exportFeedbacksCsv() {
    if (!shown.value.length) {
      ElMessage.warning('当前筛选没有可导出的反馈。')
      return
    }
    const escapeCell = (value: string) => '"' + value.replace(/"/g, '""') + '"'
    const feedbackStatusLabel = (s: string) => statusLabel[s] ?? s
    const lines = [['提交人', '内容', '分类', '状态', '提交时间', '处理说明'].map(escapeCell).join(',')]
    shown.value.forEach((f) => {
      lines.push(
        [
          f.name || '匿名',
          f.content ?? '',
          f.kind === 'login' ? '登录反馈' : '意见反馈',
          feedbackStatusLabel(f.status),
          new Date(f.created_at).toLocaleString(),
          f.admin_note ?? ''
        ]
          .map(escapeCell)
          .join(',')
      )
    })
    const stamp = new Date().toISOString().slice(0, 10)
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'qznb-feedbacks-' + stamp + '.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    ElMessage.success(`已导出 ${shown.value.length} 条反馈记录。`)
  }

  // wo55-344 单条反馈复制内容：提交人 + 分类 + 内容 + 时间拼成纯文本进剪贴板，只复制当前行已加载字段；
  // 剪贴板不可用时只报失败，不拦审核。
  async function copyFeedback(f: FeedbackRow) {
    const text = [
      `提交人：${f.name || '匿名'}`,
      `分类：${f.kind === 'login' ? '登录反馈' : '意见反馈'}`,
      `内容：${f.content || '（未填写）'}`,
      `时间：${new Date(f.created_at).toLocaleString()}`
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success('反馈内容已复制。')
    } catch {
      ElMessage.error('复制失败：这个浏览器不允许直接复制')
    }
  }

  async function delFeedback(id: number) {
    try {
      await ElMessageBox.confirm('删除这条反馈？删除后无法恢复。', '确认操作', {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    const { error } = await supabase.from('feedbacks').delete().eq('id', id)
    if (!error) {
      await logAdminAction('feedback_delete', { id })
      await load()
    } else ElMessage.error('删除失败：' + errMsg(error))
  }

  async function sendReply(fb: FeedbackRow) {
    const text = (replyText.value[fb.id] || '').trim()
    if (!text || !fb.user_id || replyBusy.value) return
    replyBusy.value = true
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()
      if (!user) throw new Error('未登录')
      const { data: cid, error: e1 } = await supabase.rpc('get_or_create_conversation', { other: fb.user_id })
      if (e1) throw e1
      const { error: e2 } = await supabase
        .from('messages')
        .insert({ conversation_id: Number(cid), sender_id: user.id, body: text.slice(0, 2000) })
      if (e2) throw e2
      replyText.value = { ...replyText.value, [fb.id]: '' }
      replyOpen.value = null
      await logAdminAction('feedback_reply', { id: fb.id })
      ElMessage.success('消息已发送，对方在「好友 - 聊天」里能看到。')
    } catch (e) {
      ElMessage.error('发送失败：' + errMsg(e))
    } finally {
      replyBusy.value = false
    }
  }

  const shown = computed(() =>
    list.value.filter(
      (f) =>
        (filter.value === 'all' ? true : f.status === filter.value) &&
        (kindFilter.value === 'all' ? true : kindFilter.value === 'login' ? f.kind === 'login' : f.kind !== 'login')
    )
  )
  const todo = computed(() => list.value.filter((f) => f.status === 'open' || f.status === 'in_progress').length)
  const statusCounts = computed(() => ({
    open: list.value.filter((f) => f.status === 'open').length,
    in_progress: list.value.filter((f) => f.status === 'in_progress').length,
    done: list.value.filter((f) => f.status === 'done').length
  }))
</script>

<style scoped>
  .todo-pill {
    background: var(--el-color-warning-light-9);
    color: var(--el-color-warning);
    font-weight: 700;
    font-size: 12px;
    border-radius: 999px;
    padding: 4px var(--deai-space-2);
  }

  .filter-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-2);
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

  .feedback-item {
    padding: 16px;
    margin-bottom: var(--deai-space-2);
  }

  .feedback-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--deai-space-1);
  }

  .feedback-body {
    font-size: 14px;
    line-height: 1.7;
    overflow-wrap: anywhere;
    margin-bottom: var(--deai-space-2);
  }

  .feedback-label {
    display: block;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-bottom: var(--deai-space-1);
  }

  .actions-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .handled-at {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: var(--deai-space-1);
  }

  .reply-box {
    margin-top: var(--deai-space-1);
  }
</style>
