<template>
  <div class="admin-report-subscriptions-page">
    <!-- 报表订阅 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">报表订阅</h3>
          <p class="text-xs text-g-500 mt-1">
            定时 / 周期报表邮件：按日报 / 周报 / 月报把站内关键数据定时发到指定管理员邮箱；阈值命中时加急发送。订阅人只许超管本人或指定管理员邮箱。
          </p>
          <p class="text-xs text-g-500 mt-1">来源：Metabase 定时订阅概念（AGPL-3.0），只借概念，本页全部自写，详见仓库根目录 THIRD_PARTY_NOTICES.md。</p>
        </div>
        <ElButton type="primary" :disabled="editorOpen" @click="startCreate">新建订阅</ElButton>
      </div>
    </div>

    <!-- 统计卡 -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ counts.enabled }}</div>
        <div class="stat-label">启用中</div>
        <div class="stat-hint">按周期定时发送的订阅</div>
      </div>
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ counts.disabled }}</div>
        <div class="stat-label">已停用</div>
        <div class="stat-hint">停用后不再发送，可再启用</div>
      </div>
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ counts.sent7d }}</div>
        <div class="stat-label">近 7 天已发送</div>
        <div class="stat-hint">成功发送的报表邮件数</div>
      </div>
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ counts.failed }}</div>
        <div class="stat-label">失败待重试</div>
        <div class="stat-hint">发送失败的记录，下方列表可重试</div>
      </div>
    </div>

    <!-- 新建 / 编辑订阅（451 订阅人选择 / 452 报表类型与发送时间 / 448 阈值加急） -->
    <div v-if="editorOpen" class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-2">
        <div>
          <h3 class="text-base font-bold">{{ editingId ? '编辑订阅' : '新建订阅' }}</h3>
          <p class="text-xs text-g-500 mt-1">订阅人只许超管本人或指定管理员邮箱（下拉里没有的邮箱填不进来，后端也会再校验一次）。</p>
        </div>
        <ElButton size="small" @click="closeEditor">取消</ElButton>
      </div>

      <div class="editor-grid">
        <div class="field-row">
          <span class="field-label">订阅人</span>
          <ElSelect v-model="editorSubscriber" placeholder="选择订阅人邮箱" class="field-control" :loading="recipientLoading">
            <ElOption v-for="o in recipientOptions" :key="o.email" :label="o.label" :value="o.email" />
          </ElSelect>
        </div>
        <div class="field-row">
          <span class="field-label">报表类型</span>
          <ElRadioGroup v-model="editorType">
            <ElRadioButton v-for="t in REPORT_TYPES" :key="t" :value="t">{{ REPORT_TYPE_LABELS[t] }}</ElRadioButton>
          </ElRadioGroup>
        </div>
        <div class="field-row">
          <span class="field-label">发送时间</span>
          <ElTimePicker v-model="editorSendTime" format="HH:mm" value-format="HH:mm" placeholder="选择发送时间" class="field-control" />
          <span class="text-xs text-g-500">北京时间，每天该时刻由定时器发送</span>
        </div>
        <div v-if="editorType === 'weekly'" class="field-row">
          <span class="field-label">发送 weekday</span>
          <ElSelect v-model="editorSendWeekday" placeholder="选择星期" class="field-control">
            <ElOption v-for="d in SEND_WEEKDAYS" :key="d.value" :label="d.label" :value="d.value" />
          </ElSelect>
        </div>
        <div v-if="editorType === 'monthly'" class="field-row">
          <span class="field-label">发送日期</span>
          <ElInputNumber v-model="editorSendDay" :min="1" :max="28" :step="1" controls-position="right" class="field-control" />
          <span class="text-xs text-g-500">每月该日发送（1~28 日）</span>
        </div>
        <div v-if="!editingId" class="field-row">
          <span class="field-label">启用</span>
          <ElSwitch v-model="editorEnabled" active-text="启用" inactive-text="停用" />
        </div>
      </div>

      <!-- 阈值加急（448）：单一开关 + 倍数，今日举报+反馈 > 前 7 天日均 × 倍数时加急发一份 -->
      <div class="threshold-block">
        <div class="flex-cb mb-2">
          <div>
            <h4 class="text-sm font-bold">阈值加急</h4>
            <p class="text-xs text-g-500 mt-1">开启后，今日举报+反馈超过前 7 天日均 × 倍数时，当天追加一封加急报表；关闭则只按周期发送。</p>
          </div>
        </div>
        <div class="field-row">
          <span class="field-label">阈值加急</span>
          <ElSwitch v-model="editorThresholdEnabled" active-text="开启" inactive-text="关闭" />
        </div>
        <div v-if="editorThresholdEnabled" class="field-row mt-4">
          <span class="field-label">加急倍数</span>
          <ElInputNumber v-model="editorThresholdMultiplier" :min="1.01" :max="10" :step="0.5" :precision="2" controls-position="right" class="field-control" />
          <span class="text-xs text-g-500">倍（必须大于 1，默认 2）</span>
        </div>
      </div>

      <div class="editor-actions">
        <ElButton type="primary" :loading="saveBusy" @click="saveSubscription">{{ saveBusy ? '保存中…' : '保存订阅' }}</ElButton>
        <ElButton @click="closeEditor">取消</ElButton>
      </div>
    </div>

    <!-- 订阅列表（447 最近发送状态） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">订阅列表</h3>
          <p class="text-xs text-g-500 mt-1">最近发送按发送记录实时汇总；没有发送记录的订阅显示「尚未发送」。</p>
        </div>
        <ElButton size="small" :loading="loading" @click="loadAll">刷新</ElButton>
      </div>

      <p v-if="loading && !rows.length" class="empty-text">正在读取订阅…</p>
      <p v-else-if="!loading && !rows.length" class="empty-text">
        暂无报表订阅，点右上「新建订阅」添加。
      </p>

      <div v-else class="table-wrap">
        <ElTable :data="rows" stripe style="width: 100%" :min-width="720">
          <ElTableColumn prop="subscriber_email" label="订阅人" min-width="200" show-overflow-tooltip />
          <ElTableColumn label="报表类型" min-width="140">
            <template #default="{ row }">
              <div>{{ reportTypeLabel(row.report_type) }}</div>
              <div class="text-xs text-g-500">{{ describeSendSchedule(row) }}</div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="阈值加急" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">{{ describeThreshold(row.threshold_enabled, row.threshold_multiplier) }}</template>
          </ElTableColumn>
          <ElTableColumn label="最近发送" min-width="190">
            <template #default="{ row }">
              <template v-if="latestSend(row.id)">
                <div>{{ latestSend(row.id)!.sent_at ? new Date(latestSend(row.id)!.sent_at!).toLocaleString() : '时间未知' }}</div>
                <ElTag :type="latestSend(row.id)!.status === 'sent' ? 'success' : latestSend(row.id)!.status === 'failed' ? 'danger' : 'info'" size="small">
                  {{ latestSend(row.id)!.status === 'sent' ? '发送成功' : latestSend(row.id)!.status === 'failed' ? '发送失败' : '发送中' }}
                </ElTag>
                <span v-if="latestSend(row.id)!.status === 'sent'" class="text-xs text-g-500"> · {{ latestSend(row.id)!.opened_at ? '已打开' : '未打开' }}</span>
              </template>
              <span v-else class="text-xs text-g-500">尚未发送</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="状态" min-width="110">
            <template #default="{ row }">
              <!-- 453 停用开关：调后端停用 RPC。邮件底部的退订链接文案由后端邮件模板出，前端只负责这里的停用开关。 -->
              <ElSwitch
                :model-value="row.is_enabled"
                :loading="toggleBusyId === row.id"
                :disabled="toggleBusyId === row.id"
                active-text="启用"
                inactive-text="停用"
                @change="(v: string | number | boolean) => toggleEnabled(row, v === true)"
              />
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" min-width="150" fixed="right">
            <template #default="{ row }">
              <ElButton size="small" :loading="previewBusyId === row.id" @click="openPreview(row)">预览本次报表</ElButton>
              <ElButton size="small" :disabled="editorOpen" @click="startEdit(row)">编辑</ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>

    <!-- 发送记录（450 失败重试） -->
    <div class="art-card deai-card p-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">发送记录</h3>
          <p class="text-xs text-g-500 mt-1">最近 50 条报表发送记录；失败的可点「重试」再发一次。打开情况按邮件打开回传统计，未回传的写「未打开」。</p>
        </div>
        <div class="logs-actions">
          <ElSwitch v-model="onlyFailed" active-text="只看失败" />
          <ElButton size="small" :loading="logsLoading" @click="loadSends">刷新记录</ElButton>
        </div>
      </div>

      <p v-if="logsLoading && !visibleSends.length" class="empty-text">正在读取发送记录…</p>
      <p v-else-if="!visibleSends.length" class="empty-text">
        {{ onlyFailed ? '暂无失败的发送记录。' : '暂无发送记录。' }}
      </p>
      <div v-else class="table-wrap">
        <ElTable :data="visibleSends" stripe style="width: 100%" :min-width="720">
          <ElTableColumn prop="recipient_email" label="收件人" min-width="200" show-overflow-tooltip />
          <ElTableColumn label="报表类型" min-width="80">
            <template #default="{ row }">{{ reportTypeLabel(row.report_type) }}</template>
          </ElTableColumn>
          <ElTableColumn label="发送时间" min-width="160">
            <template #default="{ row }">{{ row.sent_at ? new Date(row.sent_at).toLocaleString() : '尚未发送' }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" min-width="90">
            <template #default="{ row }">
              <ElTag :type="row.status === 'sent' ? 'success' : row.status === 'failed' ? 'danger' : 'info'" size="small">
                {{ row.status === 'sent' ? '成功' : row.status === 'failed' ? '失败' : '发送中' }}
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="打开情况" min-width="160">
            <template #default="{ row }">
              {{ row.opened_at ? `已打开（${new Date(row.opened_at).toLocaleString()}）` : '未打开' }}
            </template>
          </ElTableColumn>
          <ElTableColumn prop="error_message" label="失败原因" min-width="180" show-overflow-tooltip />
          <ElTableColumn label="操作" min-width="90" fixed="right">
            <template #default="{ row }">
              <ElButton
                v-if="row.status === 'failed'"
                size="small"
                type="primary"
                :loading="retryBusyId === row.id"
                :disabled="retryBusyId === row.id"
                @click="retrySend(row)"
              >
                重试
              </ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>

    <!-- 预览本次报表（446） -->
    <ElDialog v-model="previewOpen" :title="previewTitle" width="min(680px, 94vw)" :close-on-click-modal="false">
      <p v-if="previewData?.period_label" class="text-xs text-g-500 mb-2">统计口径：{{ previewData.period_label }}</p>
      <p v-if="previewData?.generated_at" class="text-xs text-g-500 mb-2">生成于：{{ new Date(previewData.generated_at).toLocaleString() }}</p>
      <pre v-if="previewData?.text" class="report-pre">{{ previewData.text }}</pre>
      <p v-else class="text-xs text-g-500">后端未返回报表内容。</p>
      <template #footer>
        <ElButton type="primary" @click="previewOpen = false">关闭</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    REPORT_TYPES,
    REPORT_TYPE_LABELS,
    SEND_WEEKDAYS,
    reportTypeLabel,
    describeThreshold,
    describeSendSchedule,
    listReportSubscriptions,
    createReportSubscription,
    updateReportSubscription,
    setReportSubscriptionEnabled,
    previewReport,
    listReportSendLogs,
    retryReportSend,
    latestSendBySubscription,
    rpcErrMsg
  } from '@/utils/reportSubscriptions'
  import type { ReportSubscription, ReportSendLog, ReportPreview, ReportType } from '@/utils/reportSubscriptions'

  const rows = ref<ReportSubscription[]>([])
  const sends = ref<ReportSendLog[]>([])
  const loading = ref(false)
  const logsLoading = ref(false)
  const onlyFailed = ref(false)
  const toggleBusyId = ref<string | null>(null)
  const retryBusyId = ref<string | null>(null)
  const previewBusyId = ref<string | null>(null)

  // 编辑器
  const editorOpen = ref(false)
  const editingId = ref<string | null>(null)
  const editorSubscriber = ref('')
  const editorType = ref<ReportType>('daily')
  const editorSendTime = ref('08:00')
  const editorSendWeekday = ref(1)
  const editorSendDay = ref(1)
  const editorEnabled = ref(true)
  const editorThresholdEnabled = ref(true)
  const editorThresholdMultiplier = ref(2)
  const saveBusy = ref(false)

  // 订阅人候选（451）：超管本人邮箱置顶 + 管理员邮箱（admin_member_accounts role=admin/super_admin）。
  const recipientOptions = ref<{ email: string; label: string }[]>([])
  const recipientLoading = ref(false)

  // 预览（446）
  const previewOpen = ref(false)
  const previewData = ref<ReportPreview | null>(null)
  const previewTitle = ref('预览本次报表')

  const counts = computed(() => {
    const now = Date.now()
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000
    return {
      enabled: rows.value.filter((r) => r.is_enabled).length,
      disabled: rows.value.filter((r) => !r.is_enabled).length,
      sent7d: sends.value.filter((s) => s.status === 'sent' && s.sent_at && new Date(s.sent_at).getTime() >= sevenDaysAgo).length,
      failed: sends.value.filter((s) => s.status === 'failed').length
    }
  })

  const latestSendMap = computed(() => latestSendBySubscription(sends.value))
  const latestSend = (subscriptionId: string): ReportSendLog | undefined => latestSendMap.value.get(subscriptionId)
  const visibleSends = computed(() => (onlyFailed.value ? sends.value.filter((s) => s.status === 'failed') : sends.value))

  onMounted(() => {
    void loadAll()
    void loadRecipients()
  })

  async function loadList(): Promise<void> {
    loading.value = true
    const res = await listReportSubscriptions()
    if (res.error) {
      ElMessage.error('订阅列表加载失败：' + res.error)
      rows.value = []
    } else {
      rows.value = res.rows
    }
    loading.value = false
  }

  async function loadSends(): Promise<void> {
    logsLoading.value = true
    const res = await listReportSendLogs()
    if (res.error) {
      ElMessage.error('发送记录加载失败：' + res.error)
      sends.value = []
    } else {
      sends.value = res.rows
    }
    logsLoading.value = false
  }

  async function loadAll(): Promise<void> {
    await loadList()
    await loadSends()
  }

  // 451：订阅人只许超管本人或指定管理员邮箱。候选 = 当前登录用户邮箱（超管本人）+ admin_member_accounts
  // 里 role 为 admin / super_admin 的邮箱；下拉外没有自由输入入口，后端再校验一次。
  async function loadRecipients(): Promise<void> {
    recipientLoading.value = true
    const options: { email: string; label: string }[] = []
    const seen = new Set<string>()
    const push = (email: string | null | undefined, label: string) => {
      if (!email) return
      const key = email.trim().toLowerCase()
      if (!key || seen.has(key)) return
      seen.add(key)
      options.push({ email: email.trim(), label })
    }
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()
      push(user?.email ?? null, user?.email ? `${user.email}（超管本人）` : '')
    } catch {
      // 取不到当前用户邮箱时只用管理员列表兜底。
    }
    try {
      const { data, error } = await supabase.rpc('admin_member_accounts')
      if (!error && Array.isArray(data)) {
        ;(data as { email?: string | null; username?: string; display_name?: string | null; role?: string }[])
          .filter((a) => (a.role === 'admin' || a.role === 'super_admin') && !!a.email)
          .forEach((a) => {
            const name = a.display_name || a.username || a.email || ''
            push(a.email, `${a.email}（${a.role === 'super_admin' ? '超管' : '管理员'}${name && name !== a.email ? ' · ' + name : ''}）`)
          })
      }
    } catch {
      // 管理员列表取不到时只留超管本人兜底。
    }
    recipientOptions.value = options
    recipientLoading.value = false
  }

  function startCreate(): void {
    editingId.value = null
    editorSubscriber.value = recipientOptions.value[0]?.email ?? ''
    editorType.value = 'daily'
    editorSendTime.value = '08:00'
    editorSendWeekday.value = 1
    editorSendDay.value = 1
    editorEnabled.value = true
    editorThresholdEnabled.value = true
    editorThresholdMultiplier.value = 2
    editorOpen.value = true
  }

  function startEdit(row: ReportSubscription): void {
    editingId.value = row.id
    editorSubscriber.value = row.subscriber_email
    editorType.value = row.report_type
    editorSendTime.value = (row.send_time ?? '08:00').slice(0, 5)
    editorSendWeekday.value = row.send_weekday ?? 1
    editorSendDay.value = row.send_day ?? 1
    editorEnabled.value = row.is_enabled
    editorThresholdEnabled.value = row.threshold_enabled
    editorThresholdMultiplier.value = Number(row.threshold_multiplier ?? 2)
    editorOpen.value = true
  }

  function closeEditor(): void {
    editorOpen.value = false
    editingId.value = null
  }

  function validateEditor(): string | null {
    if (!editorSubscriber.value) return '请选择订阅人。'
    if (!recipientOptions.value.some((o) => o.email.toLowerCase() === editorSubscriber.value.toLowerCase())) {
      return '订阅人只许超管本人或指定管理员邮箱。'
    }
    if (!/^\d{2}:\d{2}$/.test(editorSendTime.value)) return '发送时间格式应为 HH:mm（如 08:00）。'
    if (editorType.value === 'weekly' && (editorSendWeekday.value < 0 || editorSendWeekday.value > 6)) {
      return '周报须选择发送 weekday（周日~周六）。'
    }
    if (editorType.value === 'monthly' && (editorSendDay.value < 1 || editorSendDay.value > 28)) {
      return '月报发送日期须在 1~28 日之间。'
    }
    if (editorThresholdEnabled.value && !(editorThresholdMultiplier.value > 1)) return '阈值加急倍数必须大于 1。'
    return null
  }

  async function saveSubscription(): Promise<void> {
    const err = validateEditor()
    if (err) {
      ElMessage.warning(err)
      return
    }
    saveBusy.value = true
    try {
      if (editingId.value) {
        const res = await updateReportSubscription({
          id: editingId.value,
          subscriber_email: editorSubscriber.value,
          report_type: editorType.value,
          send_time: editorSendTime.value,
          send_weekday: editorType.value === 'weekly' ? editorSendWeekday.value : null,
          send_day: editorType.value === 'monthly' ? editorSendDay.value : null,
          threshold_enabled: editorThresholdEnabled.value,
          threshold_multiplier: editorThresholdMultiplier.value
        })
        if (!res.ok) {
          throw new Error(res.error ?? '保存订阅失败。')
        }
        ElMessage.success('订阅已保存。')
        await logAdminAction('report_subscription_update', { id: editingId.value, recipient: editorSubscriber.value, type: editorType.value })
      } else {
        const res = await createReportSubscription({
          subscriber_email: editorSubscriber.value,
          report_type: editorType.value,
          send_time: editorSendTime.value,
          send_weekday: editorType.value === 'weekly' ? editorSendWeekday.value : null,
          send_day: editorType.value === 'monthly' ? editorSendDay.value : null,
          threshold_enabled: editorThresholdEnabled.value,
          threshold_multiplier: editorThresholdMultiplier.value,
          is_enabled: editorEnabled.value
        })
        if (!res.ok) {
          throw new Error(res.error ?? '新建订阅失败。')
        }
        ElMessage.success('订阅已新建。')
        await logAdminAction('report_subscription_create', { recipient: editorSubscriber.value, type: editorType.value })
      }
      closeEditor()
      await loadAll()
    } catch (e) {
      ElMessage.error(rpcErrMsg(e, '保存订阅失败。'))
    } finally {
      saveBusy.value = false
    }
  }

  // 453：停用 / 启用开关。
  async function toggleEnabled(row: ReportSubscription, enabled: boolean): Promise<void> {
    toggleBusyId.value = row.id
    try {
      const res = await setReportSubscriptionEnabled(row.id, enabled)
      if (!res.ok) {
        throw new Error(res.error ?? '切换订阅状态失败。')
      }
      row.is_enabled = enabled
      ElMessage.success(enabled ? '订阅已启用。' : '订阅已停用，不再发送报表。')
      await logAdminAction('report_subscription_toggle', { id: row.id, enabled })
    } catch (e) {
      ElMessage.error(rpcErrMsg(e, '切换订阅状态失败。'))
    } finally {
      toggleBusyId.value = null
    }
  }

  // 446：预览本次报表（用该订阅的报表类型调 admin_generate_report，前端拼文本）。
  async function openPreview(row: ReportSubscription): Promise<void> {
    previewBusyId.value = row.id
    try {
      const res = await previewReport(row)
      if (!res.preview) {
        throw new Error(res.error || '预览报表失败。')
      }
      previewData.value = res.preview
      previewTitle.value = `${res.preview.title} · ${row.subscriber_email}`
      previewOpen.value = true
    } catch (e) {
      ElMessage.error(rpcErrMsg(e, '预览报表失败。'))
    } finally {
      previewBusyId.value = null
    }
  }

  // 450：重试一条失败的发送记录。
  async function retrySend(send: ReportSendLog): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `重新给 ${send.recipient_email ?? '该订阅人'} 发一次${send.report_type ? reportTypeLabel(send.report_type) : '报表'}吗？`,
        '重试发送',
        { confirmButtonText: '确认重试', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    retryBusyId.value = send.id
    try {
      const res = await retryReportSend(send.id)
      if (!res.ok) {
        throw new Error(res.error ?? '重试发送失败。')
      }
      // 后端重试只是把记录置回 pending、retry_count +1，实际重发由 report-scheduler 下一轮执行。
      ElMessage.success('已加入重试队列，定时器下一轮执行重发。')
      await logAdminAction('report_send_retry', { log_id: send.id, recipient: send.recipient_email })
      await loadSends()
    } catch (e) {
      ElMessage.error(rpcErrMsg(e, '重试发送失败。'))
    } finally {
      retryBusyId.value = null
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

  .editor-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  .field-row {
    display: flex;
    gap: var(--deai-space-2);
    align-items: center;
    flex-wrap: wrap;
  }

  .field-label {
    width: 72px;
    flex-shrink: 0;
    font-size: 13px;
    font-weight: 600;
  }

  .field-control {
    flex: 1;
    min-width: 220px;
  }

  .threshold-block {
    margin-top: 16px;
    padding-top: var(--deai-space-2);
    border-top: 1px dashed var(--el-border-color);
  }

  .editor-actions {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }

  .table-wrap {
    overflow-x: auto;
    margin-top: var(--deai-space-2);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .logs-actions {
    display: flex;
    gap: var(--deai-space-2);
    align-items: center;
  }

  .report-pre {
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 13px;
    line-height: 1.7;
    background: var(--el-fill-color-light);
    border-radius: 8px;
    padding: var(--deai-space-2);
    max-height: 55vh;
    overflow: auto;
    margin: 0;
  }

  @media (max-width: 640px) {
    .stat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
