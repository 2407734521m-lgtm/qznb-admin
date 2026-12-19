import { supabase } from './supabase'

/**
 * 工单 #55 第 5 批（wo55-445~453）：定时 / 周期报表邮件。
 * 概念来源：Metabase 的定时订阅 / 邮件报表（AGPL-3.0）——只借概念与产品形态，
 * 本文件与本批前端全部自写，没有照搬 Metabase 的代码。详见 THIRD_PARTY_NOTICES.md。
 *
 * 后端契约（以生产库已落地的迁移 20261220020000_report_subscriptions.sql 为准，
 * 前端已按落库后端对齐；旧约定作废）：
 * - report_subscriptions 表列：id, subscriber_email, subscriber_user_id, report_type,
 *   send_time（time，默认 '08:00'）, send_weekday（0-6，周报用）, send_day（1-28，月报用）,
 *   threshold_enabled, threshold_multiplier（默认 2）, is_enabled, unsubscribe_token,
 *   unsubscribed_at, created_by, created_at, updated_at, last_sent_at。
 * - admin_list_report_subscriptions() -> JSON 数组（每项含 last_send_status / last_send_at）。
 * - admin_create_report_subscription(p_subscriber_email, p_report_type, p_send_time='08:00',
 *   p_send_weekday, p_send_day, p_threshold_enabled=true, p_threshold_multiplier=2)
 *   -> { id, unsubscribe_token }；无 p_enabled 参数，新建默认启用，建时选停用需先建再调停用 RPC。
 * - admin_update_report_subscription(p_subscription_id, p_subscriber_email, p_report_type,
 *   p_send_time, p_send_weekday, p_send_day, p_threshold_enabled, p_threshold_multiplier,
 *   p_is_enabled) -> { ok: true, id }（null = 不改该项）。
 * - admin_set_report_subscription_enabled(p_subscription_id, p_enabled) -> { ok, id, is_enabled }。
 * - admin_generate_report(p_report_type, p_reference_date=null, p_threshold_multiplier=2)
 *   -> { report_type, period_label, reference_date, period{start,end}, generated_at,
 *   metrics, backlog{pending_reports, open_feedbacks}, totals{members, reports}, threshold }，
 *   无 subject/text/html；预览由前端把 metrics/backlog/totals 拼成可读文本。
 * - admin_list_report_send_logs(p_limit=50) -> 数组（无 subscription 过滤参数、无 opens_count；
 *   打开情况只看 opened_at）。
 * - admin_retry_report_send(p_log_id) -> { ok, log_id, retry_count }。
 * - 阈值模型：单一开关 threshold_enabled + 倍数 threshold_multiplier，口径固定为
 *   「今日举报+反馈 > 前 7 天日均 × 倍数」（wo55-144 口径），不是多条规则数组。
 * 注意：后端已部署上线，不再做“后端未部署”降级判定——42883 只意味着调用写错了，
 * 调用方直接展示通用错误提示即可。
 * 订阅人邮箱只许超管本人或指定管理员邮箱（wo55-451），由调用方从 admin_member_accounts 取
 * role 为 admin / super_admin 的邮箱 + 当前登录用户邮箱组成候选；后端再校验一次。
 */

export type ReportType = 'daily' | 'weekly' | 'monthly'

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  daily: '日报',
  weekly: '周报',
  monthly: '月报'
}

export const REPORT_TYPES: ReportType[] = ['daily', 'weekly', 'monthly']

/** 模板里 ElTable 的 row 是 any，直接索引 REPORT_TYPE_LABELS 会报 TS7053，走这个函数。 */
export function reportTypeLabel(t: string | null | undefined): string {
  if (!t) return '—'
  return REPORT_TYPE_LABELS[t as ReportType] ?? t
}

/** 周报发送 weekday：0=周日 … 6=周六（与后端 send_weekday 一致）。 */
export const SEND_WEEKDAYS: { value: number; label: string }[] = [
  { value: 0, label: '周日' },
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' }
]

export function sendWeekdayLabel(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—'
  return SEND_WEEKDAYS.find((d) => d.value === v)?.label ?? `周${v}`
}

/** 阈值加急描述（wo55-448 单一开关 + 倍数口径）：「加急：开（>均值 ×2）/ 关」。 */
export function describeThreshold(enabled: boolean | null | undefined, multiplier: number | null | undefined): string {
  if (!enabled) return '加急：关'
  const m = multiplier === null || multiplier === undefined ? 2 : Number(multiplier)
  return `加急：开（>均值 ×${Number.isFinite(m) ? m : 2}）`
}

/** 发送时间表述：日报「08:00」/ 周报「08:00 · 每周一」/ 月报「08:00 · 每月 1 日」。 */
export function describeSendSchedule(sub: Pick<ReportSubscription, 'report_type' | 'send_time' | 'send_weekday' | 'send_day'>): string {
  const time = (sub.send_time ?? '08:00').slice(0, 5)
  if (sub.report_type === 'weekly') return `${time} · 每${sendWeekdayLabel(sub.send_weekday)}`
  if (sub.report_type === 'monthly') return `${time} · 每月 ${sub.send_day ?? 1} 日`
  return time
}

export interface ReportSubscription {
  id: string
  subscriber_email: string
  report_type: ReportType
  /** 后端 time 字段，PostgREST 返回如 '08:00:00'。 */
  send_time: string | null
  send_weekday: number | null
  send_day: number | null
  threshold_enabled: boolean
  threshold_multiplier: number
  is_enabled: boolean
  unsubscribed_at: string | null
  created_at: string | null
  updated_at: string | null
  last_sent_at: string | null
  /** 最近一次发送状态（后端列表附带，无发送记录时为 null）。 */
  last_send_status: string | null
  last_send_at: string | null
}

export type ReportSendStatus = 'sent' | 'failed' | 'pending' | 'skipped'

export interface ReportSendLog {
  id: string
  subscription_id: string | null
  subscriber_email: string | null
  report_type: ReportType | null
  recipient_email: string | null
  status: ReportSendStatus
  is_urgent: boolean
  report_date: string | null
  error_message: string | null
  retry_count: number
  summary: Record<string, unknown> | null
  /** 打开情况只看该字段：有值 = 已打开，空 = 未打开（打开追踪另立项再接）。 */
  opened_at: string | null
  sent_at: string | null
}

/** admin_generate_report 的返回体（无 subject/text/html，预览由前端拼文本）。 */
export interface GeneratedReport {
  report_type: ReportType
  period_label: string | null
  reference_date: string | null
  period: { start: string | null; end: string | null }
  generated_at: string | null
  metrics: Record<string, number>
  backlog: { pending_reports: number; open_feedbacks: number }
  totals: { members: number; reports: number }
  threshold: {
    today: number
    avg_7d: number
    multiplier: number
    exceeded: boolean
    comparable: boolean
  } | null
}

export interface ReportPreview {
  title: string
  text: string
  period_label: string | null
  generated_at: string | null
}

export function rpcErrMsg(e: unknown, fallback = '操作失败。'): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const m = String((e as { message: unknown }).message)
    return m || fallback
  }
  return String(e ?? fallback)
}

function asRows<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === 'object') {
    const payload = data as { rows?: unknown }
    if (Array.isArray(payload.rows)) return payload.rows as T[]
  }
  return []
}

function num(v: unknown): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

/** 把 admin_generate_report 的 metrics/backlog/totals 拼成可读文本（各类型 metrics 键名以迁移为准）。 */
export function formatGeneratedReportText(report: GeneratedReport): string {
  const m = report.metrics ?? {}
  const lines: string[] = []
  const period =
    report.period?.start && report.period?.end
      ? report.period.start === report.period.end
        ? report.period.start
        : `${report.period.start} ~ ${report.period.end}`
      : (report.reference_date ?? '')
  lines.push(`周期：${period}`)
  if (report.report_type === 'daily') {
    lines.push(`昨日新增成员：${num(m.new_members)} 人`)
    lines.push(`昨日举报：${num(m.reports)} 条`)
    lines.push(`昨日反馈：${num(m.feedbacks)} 条`)
  } else if (report.report_type === 'weekly') {
    lines.push(`本周新增成员：${num(m.new_members_this_week)} 人（上周 ${num(m.new_members_last_week)} 人）`)
    lines.push(`本周举报：${num(m.reports_this_week)} 条（上周 ${num(m.reports_last_week)} 条）`)
    lines.push(`本周反馈：${num(m.feedbacks_this_week)} 条（上周 ${num(m.feedbacks_last_week)} 条）`)
  } else {
    lines.push(`本月新增成员：${num(m.new_members_mtd)} 人`)
    lines.push(`本月举报：${num(m.reports_mtd)} 条`)
    lines.push(`本月反馈：${num(m.feedbacks_mtd)} 条`)
  }
  lines.push(`待办积压：待处理举报 ${num(report.backlog?.pending_reports)} 条，待处理反馈 ${num(report.backlog?.open_feedbacks)} 条`)
  lines.push(`成员总数：${num(report.totals?.members)} 人，举报累计：${num(report.totals?.reports)} 条`)
  if (report.threshold) {
    const t = report.threshold
    const avg = Number(t.avg_7d ?? 0)
    lines.push(
      `阈值加急：今日举报+反馈 ${num(t.today)} 条，前 7 天日均 ${Number.isFinite(avg) ? avg.toFixed(1) : avg} 条，倍数 ×${num(t.multiplier)}，${t.exceeded ? '已超阈值' : '未超阈值'}${t.comparable ? '' : '（暂无可比基数）'}`
    )
  }
  return lines.join('\n')
}

export function generatedReportTitle(report: GeneratedReport): string {
  const label = report.period_label ?? reportTypeLabel(report.report_type)
  const period =
    report.period?.start && report.period?.end
      ? report.period.start === report.period.end
        ? report.period.start
        : `${report.period.start} ~ ${report.period.end}`
      : (report.reference_date ?? '')
  return `Class Memory ${label} · ${period}`
}

export async function listReportSubscriptions(): Promise<{
  rows: ReportSubscription[]
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_list_report_subscriptions')
  if (error) {
    return { rows: [], error: rpcErrMsg(error, '订阅列表加载失败。') }
  }
  return { rows: asRows<ReportSubscription>(data), error: null }
}

export async function createReportSubscription(input: {
  subscriber_email: string
  report_type: ReportType
  send_time?: string
  send_weekday?: number | null
  send_day?: number | null
  threshold_enabled?: boolean
  threshold_multiplier?: number
  /** 建时是否启用：后端无 p_enabled 参数，false 时先建再调停用 RPC。 */
  is_enabled?: boolean
}): Promise<{ ok: boolean; id: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('admin_create_report_subscription', {
    p_subscriber_email: input.subscriber_email,
    p_report_type: input.report_type,
    p_send_time: input.send_time ?? '08:00',
    p_send_weekday: input.send_weekday ?? null,
    p_send_day: input.send_day ?? null,
    p_threshold_enabled: input.threshold_enabled ?? true,
    p_threshold_multiplier: input.threshold_multiplier ?? 2
  })
  if (error) {
    return { ok: false, id: null, error: rpcErrMsg(error, '新建订阅失败。') }
  }
  const id = data && typeof data === 'object' ? String((data as { id?: unknown }).id ?? '') || null : null
  if (input.is_enabled === false && id) {
    const off = await setReportSubscriptionEnabled(id, false)
    if (!off.ok) return { ok: false, id, error: off.error ?? '新建成功，但停用失败。' }
  }
  return { ok: true, id, error: null }
}

export async function updateReportSubscription(input: {
  id: string
  subscriber_email?: string | null
  report_type?: ReportType | null
  send_time?: string | null
  send_weekday?: number | null
  send_day?: number | null
  threshold_enabled?: boolean | null
  threshold_multiplier?: number | null
  is_enabled?: boolean | null
}): Promise<{ ok: boolean; error: string | null }> {
  const { error } = await supabase.rpc('admin_update_report_subscription', {
    p_subscription_id: input.id,
    p_subscriber_email: input.subscriber_email ?? null,
    p_report_type: input.report_type ?? null,
    p_send_time: input.send_time ?? null,
    p_send_weekday: input.send_weekday ?? null,
    p_send_day: input.send_day ?? null,
    p_threshold_enabled: input.threshold_enabled ?? null,
    p_threshold_multiplier: input.threshold_multiplier ?? null,
    p_is_enabled: input.is_enabled ?? null
  })
  if (error) {
    return { ok: false, error: rpcErrMsg(error, '保存订阅失败。') }
  }
  return { ok: true, error: null }
}

export async function setReportSubscriptionEnabled(
  id: string,
  enabled: boolean
): Promise<{ ok: boolean; error: string | null }> {
  const { error } = await supabase.rpc('admin_set_report_subscription_enabled', {
    p_subscription_id: id,
    p_enabled: enabled
  })
  if (error) {
    return { ok: false, error: rpcErrMsg(error, '切换订阅状态失败。') }
  }
  return { ok: true, error: null }
}

/** 预览：用该订阅的 report_type + 阈值倍数调 admin_generate_report，前端拼可读文本。 */
export async function previewReport(subscription: Pick<ReportSubscription, 'report_type' | 'threshold_multiplier'>): Promise<{
  preview: ReportPreview | null
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_generate_report', {
    p_report_type: subscription.report_type,
    p_threshold_multiplier: subscription.threshold_multiplier ?? 2
  })
  if (error) {
    return { preview: null, error: rpcErrMsg(error, '预览报表失败。') }
  }
  if (!data || typeof data !== 'object') return { preview: null, error: '后端未返回报表内容。' }
  const r = data as GeneratedReport
  if (!r.metrics || typeof r.metrics !== 'object') return { preview: null, error: '后端未返回报表内容。' }
  const report: GeneratedReport = {
    report_type: subscription.report_type,
    period_label: typeof r.period_label === 'string' ? r.period_label : null,
    reference_date: typeof r.reference_date === 'string' ? r.reference_date : null,
    period: {
      start: typeof r.period?.start === 'string' ? r.period.start : null,
      end: typeof r.period?.end === 'string' ? r.period.end : null
    },
    generated_at: typeof r.generated_at === 'string' ? r.generated_at : null,
    metrics: r.metrics as Record<string, number>,
    backlog: {
      pending_reports: num(r.backlog?.pending_reports),
      open_feedbacks: num(r.backlog?.open_feedbacks)
    },
    totals: { members: num(r.totals?.members), reports: num(r.totals?.reports) },
    threshold: r.threshold ?? null
  }
  return {
    preview: {
      title: generatedReportTitle(report),
      text: formatGeneratedReportText(report),
      period_label: report.period_label,
      generated_at: report.generated_at
    },
    error: null
  }
}

/** 发送记录：后端无 subscription 过滤参数，取最近 50 条后由调用方按 subscription_id 过滤。 */
export async function listReportSendLogs(limit = 50): Promise<{
  rows: ReportSendLog[]
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_list_report_send_logs', { p_limit: limit })
  if (error) {
    return { rows: [], error: rpcErrMsg(error, '发送记录加载失败。') }
  }
  return { rows: asRows<ReportSendLog>(data), error: null }
}

export async function retryReportSend(logId: string): Promise<{
  ok: boolean
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_retry_report_send', { p_log_id: logId })
  if (error) {
    return { ok: false, error: rpcErrMsg(error, '重试发送失败。') }
  }
  const res = data as { ok?: boolean; error?: string } | null
  if (res && res.ok === false) return { ok: false, error: res.error || '重试发送失败。' }
  if (res?.error) return { ok: false, error: res.error }
  return { ok: true, error: null }
}

/** 最近一次发送：按订阅 id 分组取最新一条（wo55-447 最近发送状态）。 */
export function latestSendBySubscription(sends: ReportSendLog[]): Map<string, ReportSendLog> {
  const map = new Map<string, ReportSendLog>()
  const sorted = [...sends].sort((a, b) => {
    const ta = a.sent_at ? new Date(a.sent_at).getTime() : 0
    const tb = b.sent_at ? new Date(b.sent_at).getTime() : 0
    return tb - ta
  })
  for (const s of sorted) {
    if (s.subscription_id && !map.has(s.subscription_id)) map.set(s.subscription_id, s)
  }
  return map
}
