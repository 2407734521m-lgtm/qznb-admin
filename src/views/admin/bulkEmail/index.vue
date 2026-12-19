<template>
  <div class="admin-bulk-email-page">
    <!-- 批量发送邮件 -->
    <div class="art-card p-5 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">批量发送邮件</h3>
          <p class="text-xs text-g-500 mt-1">
            搜索并勾选收件账号，再填写邮件标题和正文。系统会逐个发送，不会把其他收件人的邮箱地址暴露给彼此。每次最多 100 个账号。
          </p>
        </div>
        <span class="text-xs text-g-500">已选择 {{ selected.length }} 个账号</span>
      </div>

      <div class="compose-form">
        <div>
          <div class="field-label">常用模板</div>
          <div class="chip-row">
            <ElButton v-for="preset in EMAIL_PRESETS" :key="preset.name" size="small" round @click="applyPreset(preset)">
              {{ preset.name }}
            </ElButton>
          </div>
        </div>

        <div>
          <div class="field-label">受众分组</div>
          <div class="chip-row">
            <ElButton size="small" round @click="applyGroup('all')">全部成员</ElButton>
            <ElButton size="small" round @click="applyGroup('recent30')">近 30 天加入</ElButton>
          </div>
        </div>

        <div>
          <div class="field-label">搜索收件账号</div>
          <ElInput v-model="query" placeholder="搜索昵称、姓名或用户名…" clearable />
        </div>

        <div class="chip-row">
          <span class="text-xs text-g-500">
            已选择 {{ selected.length }} 个账号 · 可发送 {{ sendableCount }} 个
            <template v-if="noEmailCount > 0"> · 其中 {{ noEmailCount }} 人没有邮箱，发不出去</template>
          </span>
          <ElButton size="small" @click="toggleVisible">
            {{ filtered.length && filtered.every((p) => selected.includes(p.id)) ? '取消选择当前列表' : '选择当前列表' }}
          </ElButton>
        </div>

        <div class="recipient-list">
          <p v-if="loading" class="empty-text">加载成员中…</p>
          <label v-for="p in filtered" v-else :key="p.id" class="recipient-row">
            <ElCheckbox :model-value="selected.includes(p.id)" @change="toggle(p.id)">
              <strong>{{ p.display_name || p.real_name || p.username || '未命名账号' }}</strong>
              <span class="text-xs text-g-500">{{ emails[p.id] || p.username || p.id.slice(0, 8) }}</span>
            </ElCheckbox>
          </label>
          <p v-if="!loading && !filtered.length" class="empty-text">没有匹配的账号。</p>
        </div>

        <div>
          <div class="field-label">邮件标题 · 最多 160 字 <span class="text-g-500">{{ subject.length }}/160</span></div>
          <ElInput v-model="subject" :maxlength="160" placeholder="例如：班级活动通知" />
        </div>

        <div>
          <div class="field-label">邮件内容 · 最多 10000 字 <span class="text-g-500">{{ body.length }}/10000</span></div>
          <ElInput v-model="body" type="textarea" :rows="6" :maxlength="10000" show-word-limit placeholder="写下邮件正文…" />
        </div>

        <ElButton type="primary" :loading="busy" :disabled="busy" class="send-btn" @click="send">
          {{ busy ? '发送中…' : sentDone ? '已发送' : `发送给已选择的 ${selected.length} 个账号` }}
        </ElButton>

        <p class="text-xs text-g-500">
          只向你明确勾选的账号发送；请勿发送骚扰、敏感或与社区无关的邮件。发送记录只保存邮件主题、数量和状态，不保存正文或邮箱地址。
        </p>
      </div>
    </div>

    <!-- 最近发送记录 -->
    <div class="art-card p-5">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">最近发送记录</h3>
          <p class="text-xs text-g-500 mt-1">
            最近 30 次邮件任务；记录不代表收件箱最终送达。失败口径：状态为发送失败，或失败数 / 服务商失败数大于 0（含部分失败）。
          </p>
        </div>
        <div class="chip-row">
          <ElButton size="small" :loading="historyLoading" @click="loadHistory">{{ historyLoading ? '刷新中…' : '刷新' }}</ElButton>
          <ElButton
            size="small"
            :disabled="!filteredHistory.length"
            :title="filteredHistory.length ? `导出当前筛选的 ${filteredHistory.length} 条发送记录为 CSV` : '当前筛选下暂无发送记录可导出'"
            @click="exportHistoryCsv"
          >
            导出 CSV{{ filteredHistory.length ? `（${filteredHistory.length} 条）` : '' }}
          </ElButton>
        </div>
      </div>

      <div class="chip-row mt-3" role="group" aria-label="按发送状态筛选记录">
        <ElButton
          v-for="opt in statusOptions"
          :key="opt.value"
          size="small"
          round
          :type="statusFilter === opt.value ? 'primary' : 'default'"
          :aria-pressed="statusFilter === opt.value"
          @click="statusFilter = opt.value"
        >
          {{ opt.label }}（{{ opt.count }}）
        </ElButton>
      </div>

      <p v-if="historyLoading && !history.length" class="empty-text">正在读取发送记录…</p>
      <p v-else-if="!historyLoading && !history.length" class="empty-text">暂无邮件发送记录。</p>
      <p v-else-if="!historyLoading && history.length > 0 && filteredHistory.length === 0" class="empty-text">当前状态下暂无发送记录。</p>

      <div v-if="filteredHistory.length > 0" class="chip-row mt-3">
        <ElButton
          size="small"
          :aria-pressed="countSort !== 'off'"
          title="按收件人数排序发送记录；收件人数缺失的记录排最后"
          @click="countSort = countSort === 'off' ? 'desc' : countSort === 'desc' ? 'asc' : 'off'"
        >
          {{ countSort === 'off' ? '收件人数排序' : countSort === 'desc' ? '收件人数多在前 ↓' : '收件人数少在前 ↑' }}
        </ElButton>
        <ElButton
          size="small"
          :aria-pressed="timeSort === 'asc'"
          title="按发送时间排序发送记录；无发送时间的记录排最后"
          @click="timeSort = timeSort === 'desc' ? 'asc' : 'desc'"
        >
          {{ timeSort === 'desc' ? '发送时间最新在前 ↓' : '发送时间最早在前 ↑' }}
        </ElButton>
      </div>

      <div class="history-list">
        <article v-for="item in sortedHistory" :key="item.id" class="art-card history-card">
          <div class="history-head">
            <strong class="history-subject">{{ item.subject }}</strong>
            <ElTag :type="CAMPAIGN_STATUS_TAG[item.status] ?? 'info'">{{ CAMPAIGN_STATUS_TEXT[item.status] ?? '处理中' }}</ElTag>
          </div>
          <div class="history-meta">
            <span>#{{ item.id }}</span>
            <span>{{ item.created_at ? new Date(item.created_at).toLocaleString() : '时间未知' }}</span>
            <span>{{ item.actor_name }}</span>
          </div>
          <div class="history-counts">
            <span>选中 {{ item.selected_count }}</span>
            <span class="count-sent">已提交 {{ item.sent_count }}</span>
            <span :class="item.failed_count ? 'count-failed' : 'text-g-500'">失败 {{ item.failed_count }}</span>
            <span v-if="item.no_email_count > 0">无邮箱 {{ item.no_email_count }}</span>
            <span v-if="item.provider_failure_count > 0">服务商失败 {{ item.provider_failure_count }}</span>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface Person {
    id: string
    username: string | null
    display_name: string | null
    real_name: string | null
    created_at: string
  }
  interface Campaign {
    id: number
    subject: string
    selected_count: number
    sent_count: number
    failed_count: number
    no_email_count: number
    provider_failure_count: number
    status: string
    created_at: string
    completed_at: string | null
    actor_name: string
  }
  type StatusFilter = 'all' | 'sent' | 'failed' | 'pending'
  type CountSort = 'off' | 'desc' | 'asc'
  type TimeSort = 'desc' | 'asc'

  // Opensend 式内置邮件模板（只填标题与正文，不接新服务、不另建名单库）：
  // 每人单独一封，不会把其他收件人的邮箱暴露给彼此；模板本身不存库，改后直接发。
  const EMAIL_PRESETS = [
    { name: '活动通知', subject: '班级活动通知', body: '同学你好：\n\n近期班级有一场活动，详情见站内公告。欢迎参加，如有问题请在站内反馈。\n\nClass Memory' },
    { name: '新功能上线', subject: '网站新功能上线通知', body: '同学你好：\n\n网站上线了新功能，登录后即可体验。遇到问题请在站内反馈，我们会尽快处理。\n\nClass Memory' },
    { name: '节日问候', subject: '节日快乐', body: '同学你好：\n\n节日快乐，愿你开心顺利。\n\nClass Memory' }
  ] as const

  const CAMPAIGN_STATUS_TAG: Record<string, 'success' | 'warning' | 'danger' | 'info'> = {
    completed: 'success',
    partial: 'warning',
    failed: 'danger',
    processing: 'info'
  }
  const CAMPAIGN_STATUS_TEXT: Record<string, string> = {
    completed: '全部已提交给服务商',
    partial: '部分提交失败',
    failed: '发送失败',
    processing: '处理中'
  }

  function errMsg(e: unknown, fallback = '操作失败。'): string {
    if (e && typeof e === 'object' && 'message' in e) {
      const m = String((e as { message: unknown }).message)
      return m || fallback
    }
    return String(e ?? fallback)
  }

  const people = ref<Person[]>([])
  const emails = ref<Record<string, string>>({})
  const selected = ref<string[]>([])
  const query = ref('')
  const subject = ref('')
  const body = ref('')
  const busy = ref(false)
  // 发送成功后短暂显示完成态，2.6 秒后回落（旧站 DgLiquidPill 完成态同款）。
  const sentDone = ref(false)
  const loading = ref(true)
  const history = ref<Campaign[]>([])
  const historyLoading = ref(false)
  // wo55-258：发送记录按状态筛选。三档口径以已有记录字段为准：
  // 已发送 = 已完成且无失败（status completed）；失败 = status failed，或
  // 失败数 failed_count / 服务商失败数 provider_failure_count 大于 0（含部分
  // 失败 partial）；待发送 = status processing（处理中）。
  const statusFilter = ref<StatusFilter>('all')
  // wo55-313：发送记录按收件人数排序切换（关 / 多在前 / 少在前）；收件
  // 人数取记录已有的 selected_count，缺失（非数字）排最后。
  const countSort = ref<CountSort>('off')
  // wo55-330（顶替项）：发送记录按发送时间排序切换（最新在前 / 最早在前）。
  // 原定「按收件人搜索」做不了：admin_email_campaign_history 返回的记录只有
  // 主题、数量、状态、发送者与时间，没有逐条收件人邮箱/姓名，不新增收件人明细表。
  const timeSort = ref<TimeSort>('desc')

  function campaignBucket(item: Campaign): 'sent' | 'failed' | 'pending' {
    if (item.status === 'processing') return 'pending'
    if (item.status === 'failed' || item.failed_count > 0 || item.provider_failure_count > 0) return 'failed'
    return 'sent'
  }

  const statusCounts = computed(() => {
    const counts = { all: history.value.length, sent: 0, failed: 0, pending: 0 }
    history.value.forEach((item) => {
      counts[campaignBucket(item)] += 1
    })
    return counts
  })

  const statusOptions = computed<Array<{ value: StatusFilter; label: string; count: number }>>(() => [
    { value: 'all', label: '全部', count: statusCounts.value.all },
    { value: 'sent', label: '已发送', count: statusCounts.value.sent },
    { value: 'failed', label: '失败', count: statusCounts.value.failed },
    { value: 'pending', label: '待发送', count: statusCounts.value.pending }
  ])

  const filteredHistory = computed<Campaign[]>(() =>
    statusFilter.value === 'all' ? history.value : history.value.filter((item) => campaignBucket(item) === statusFilter.value)
  )

  const sortedHistory = computed<Campaign[]>(() => {
    const byTime = [...filteredHistory.value].sort((a, b) => {
      const ta = a.created_at ? Date.parse(a.created_at) : NaN
      const tb = b.created_at ? Date.parse(b.created_at) : NaN
      if (Number.isNaN(ta) && Number.isNaN(tb)) return 0
      if (Number.isNaN(ta)) return 1
      if (Number.isNaN(tb)) return -1
      return timeSort.value === 'desc' ? tb - ta : ta - tb
    })
    if (countSort.value === 'off') return byTime
    return byTime.sort((a, b) => {
      const ca = typeof a.selected_count === 'number' ? a.selected_count : null
      const cb = typeof b.selected_count === 'number' ? b.selected_count : null
      if (ca === null && cb === null) return 0
      if (ca === null) return 1
      if (cb === null) return -1
      return countSort.value === 'desc' ? cb - ca : ca - cb
    })
  })

  const filtered = computed<Person[]>(() => {
    const q = query.value.trim().toLowerCase()
    return people.value.filter(
      (p) =>
        !q ||
        [p.username, p.display_name, p.real_name, p.id, emails.value[p.id]].some((v) => (v || '').toLowerCase().includes(q))
    )
  })

  // wo55-212：已选成员中取不到邮箱的人数（发不出去），不计入可发送数。
  const noEmailCount = computed<number>(() => selected.value.filter((id) => !emails.value[id]).length)
  const sendableCount = computed<number>(() => selected.value.length - noEmailCount.value)

  onMounted(() => {
    void loadPeople()
    void loadEmails()
    void loadHistory()
  })

  async function loadPeople(): Promise<void> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id,username,display_name,real_name,created_at')
      .order('created_at', { ascending: false })
      .limit(1000)
    if (error) ElMessage.error('成员列表加载失败。')
    else people.value = (data || []) as Person[]
    loading.value = false
  }

  // 邮箱在登录账号里、不在 profiles 表：复用账号管理页的管理员 RPC 取邮箱，
  // 显示在名字下方；取不到时静默回退显示用户名，不影响勾选和发送。
  async function loadEmails(): Promise<void> {
    const { data, error } = await supabase.rpc('admin_member_accounts')
    if (error || !Array.isArray(data)) return
    const map: Record<string, string> = {}
    ;(data as Array<Record<string, unknown>>).forEach((r) => {
      if (typeof r?.id === 'string' && typeof r?.email === 'string') map[r.id] = r.email
    })
    emails.value = map
  }

  async function loadHistory(): Promise<void> {
    historyLoading.value = true
    const { data, error } = await supabase.rpc('admin_email_campaign_history')
    if (error) {
      ElMessage.error('邮件历史读取失败：' + errMsg(error))
      history.value = []
    } else {
      history.value = Array.isArray(data) ? (data as Campaign[]) : []
    }
    historyLoading.value = false
  }

  function toggle(id: string): void {
    selected.value = selected.value.includes(id) ? selected.value.filter((x) => x !== id) : [...selected.value, id]
  }

  function applyPreset(preset: (typeof EMAIL_PRESETS)[number]): void {
    subject.value = preset.subject
    body.value = preset.body
    ElMessage.info(`已套用「${preset.name}」模板，检查无误后再发送。`)
  }

  // 受众分组快选（仍取本站成员表，不另建名单库）：单次上限 100 人，超出时取最近加入的 100 人。
  function applyGroup(kind: 'all' | 'recent30'): void {
    const cutoff = kind === 'recent30' ? Date.now() - 30 * 24 * 60 * 60 * 1000 : 0
    const recentCount = people.value.filter((p) => !cutoff || new Date(p.created_at).getTime() >= cutoff).length
    const ids = people.value
      .filter((p) => !cutoff || new Date(p.created_at).getTime() >= cutoff)
      .map((p) => p.id)
      .slice(0, 100)
    selected.value = ids
    ElMessage.info(
      kind === 'recent30'
        ? `已选近 30 天加入的 ${ids.length} 个账号${recentCount > 100 ? '（单次上限 100 人，已取最近加入的 100 人）' : ''}。`
        : `已选全部 ${ids.length} 个账号${people.value.length > 100 ? '（单次上限 100 人，已取最近加入的 100 人）' : ''}。`
    )
  }

  function toggleVisible(): void {
    const ids = filtered.value.map((p) => p.id)
    const all = ids.length > 0 && ids.every((id) => selected.value.includes(id))
    selected.value = all ? selected.value.filter((id) => !ids.includes(id)) : [...new Set([...selected.value, ...ids])]
  }

  async function send(): Promise<void> {
    sentDone.value = false
    if (!selected.value.length) { ElMessage.warning('请先选择收件账号。'); return }
    if (!subject.value.trim() || subject.value.trim().length > 160) { ElMessage.warning('邮件标题需填写，且不超过 160 个字。'); return }
    if (!body.value.trim() || body.value.trim().length > 10000) { ElMessage.warning('邮件内容需填写，且不超过 10000 个字。'); return }
    if (selected.value.length > 100) { ElMessage.warning('单次最多选择 100 个账号，请分批发送。'); return }
    try {
      await ElMessageBox.confirm(
        `确认向已选择的 ${selected.value.length} 个账号发送邮件？发送后无法撤回。`,
        '确认发送',
        { confirmButtonText: '确认发送', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    busy.value = true
    ElMessage.info('正在发送邮件，请不要关闭页面…')
    try {
      const {
        data: { session }
      } = await supabase.auth.getSession()
      if (!session) throw new Error('登录状态已失效，请重新登录。')
      const { data: result, error: invokeError } = await supabase.functions.invoke('admin-bulk-email', {
        body: { userIds: selected.value, subject: subject.value.trim(), text: body.value.trim() }
      })
      if (invokeError) throw new Error(errMsg(invokeError, '发送失败。请检查邮件服务配置。'))
      const res = result as { sent?: number; failed?: number; detail?: string; error?: string } | null
      if (res?.error) throw new Error(res.error || '发送失败。请检查邮件服务配置。')
      ElMessage.success(
        `发送任务完成：已提交 ${res?.sent || 0} 封，未提交 ${res?.failed || 0} 封。${res?.detail ? '失败原因：' + res.detail : ''}`
      )
      sentDone.value = true
      window.setTimeout(() => {
        sentDone.value = false
      }, 2600)
      await logAdminAction('bulk_email_send', {
        subject: subject.value.trim(),
        selectedCount: selected.value.length,
        sent: res?.sent || 0,
        failed: res?.failed || 0
      })
      selected.value = []
      await loadHistory()
    } catch (e) {
      ElMessage.error(errMsg(e, '发送失败。'))
    } finally {
      busy.value = false
    }
  }

  // wo55-271：导出当前筛选后（wo55-258 状态筛选后）的发送记录 CSV。
  // 列与发送记录展示一致：主题、状态、选中/已提交/失败/无邮箱/服务商失败
  // 人数、发送者、时间；无记录时按钮禁用，不导出空文件。
  function exportHistoryCsv(): void {
    if (!filteredHistory.value.length) return
    const csvCell = (v: string): string => '"' + v.replace(/"/g, '""') + '"'
    const lines = [
      ['主题', '状态', '选中人数', '已提交', '失败', '无邮箱', '服务商失败', '发送者', '时间'].map(csvCell).join(','),
      ...filteredHistory.value.map((item) =>
        [
          item.subject,
          CAMPAIGN_STATUS_TEXT[item.status] ?? item.status,
          String(item.selected_count),
          String(item.sent_count),
          String(item.failed_count),
          String(item.no_email_count),
          String(item.provider_failure_count),
          item.actor_name,
          item.created_at ? new Date(item.created_at).toLocaleString() : ''
        ]
          .map(csvCell)
          .join(',')
      )
    ]
    const stamp = new Date().toISOString().slice(0, 10)
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '批量邮件发送记录-' + stamp + '.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success('已导出当前筛选的 ' + filteredHistory.value.length + ' 条发送记录为 CSV。')
  }
</script>

<style scoped>
  .compose-form {
    display: grid;
    gap: 12px;
    margin-top: 14px;
  }

  .field-label {
    font-size: 12.5px;
    margin-bottom: 6px;
  }

  .chip-row {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
  }

  .recipient-list {
    max-height: 190px;
    overflow-y: auto;
    border: 1px solid var(--el-border-color);
    border-radius: 8px;
    padding: 6px 10px;
  }

  .recipient-row {
    display: block;
    padding: 4px 0;
    cursor: pointer;
  }

  .send-btn {
    width: 100%;
    border-radius: 999px;
    background: #ec4899;
    border-color: #ec4899;
    font-weight: 700;
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: 24px 0;
  }

  .history-list {
    display: grid;
    gap: 10px;
    margin-top: 14px;
  }

  .history-card {
    padding: 14px;
    margin-bottom: 0;
  }

  .history-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: flex-start;
  }

  .history-subject {
    font-size: 13.5px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .history-meta {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 4px;
  }

  .history-counts {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 12px;
    margin-top: 6px;
  }

  .count-sent {
    color: #389e0d;
  }

  .count-failed {
    color: #be123c;
  }
</style>
