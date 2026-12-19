import { supabase } from './supabase'

/**
 * 工单 #55 第 5 批（wo55-445~453）：定时 / 周期报表邮件。
 * 概念来源：Metabase 的定时订阅 / 邮件报表（AGPL-3.0）——只借概念与产品形态，
 * 本文件与本批前端全部自写，没有照搬 Metabase 的代码。详见 THIRD_PARTY_NOTICES.md。
 *
 * 后端契约（与后端线约定，前端先行实现；后端未落地前所有调用走 missingBackend 降级）：
 * - admin_list_report_subscriptions() -> { rows: ReportSubscription[], total: number }
 * - admin_create_report_subscription({ p_recipient_email, p_report_type, p_threshold_rules, p_enabled })
 * - admin_update_report_subscription({ p_id, p_recipient_email, p_report_type, p_threshold_rules })
 * - admin_set_report_subscription_enabled({ p_id, p_enabled })
 * - admin_preview_report({ p_subscription_id }) -> { subject, text, html?, period_label, generated_at }
 * - admin_list_report_sends({ p_subscription_id, p_limit }) -> { rows: ReportSend[] }
 * - admin_retry_report_send({ p_send_id }) -> { ok: boolean, error?: string }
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

/** 阈值规则（wo55-448）：今日量与均值比较，超阈值时加急发送。 */
export interface ThresholdRule {
  /** 指标键：new_members 今日新增成员 / posts 今日动态 / reports_feedback 今日举报与反馈 / active_members 今日活跃成员 */
  metric: string
  /** 比较方式：gt_avg_multiple 今日量 > 均值 × 倍数 / lt_avg_multiple 今日量 < 均值 × 倍数 */
  op: 'gt_avg_multiple' | 'lt_avg_multiple'
  /** 倍数，如 2 表示均值的 2 倍 */
  multiple: number
}

export const THRESHOLD_METRICS: { key: string; label: string }[] = [
  { key: 'new_members', label: '今日新增成员' },
  { key: 'posts', label: '今日动态数' },
  { key: 'reports_feedback', label: '今日举报与反馈' },
  { key: 'active_members', label: '今日活跃成员' }
]

export const THRESHOLD_OPS: { value: ThresholdRule['op']; label: string }[] = [
  { value: 'gt_avg_multiple', label: '大于均值 ×' },
  { value: 'lt_avg_multiple', label: '低于均值 ×' }
]

export function describeThresholdRules(rules: ThresholdRule[] | null | undefined): string {
  if (!rules || !rules.length) return '无阈值规则（只按周期发送）'
  return rules
    .map((r) => {
      const metric = THRESHOLD_METRICS.find((m) => m.key === r.metric)?.label ?? r.metric
      const op = r.op === 'lt_avg_multiple' ? '低于均值 ×' : '大于均值 ×'
      return `${metric}${op}${r.multiple}`
    })
    .join('；')
}

export interface ReportSubscription {
  id: string
  recipient_email: string
  report_type: ReportType
  threshold_rules: ThresholdRule[] | null
  is_enabled: boolean
  created_at: string | null
  updated_at: string | null
}

export type ReportSendStatus = 'sent' | 'failed' | 'pending'

export interface ReportSend {
  id: string
  subscription_id: string | null
  recipient_email: string | null
  report_type: ReportType | null
  status: ReportSendStatus
  sent_at: string | null
  opened_at: string | null
  opens_count: number | null
  error_message: string | null
}

export interface ReportPreview {
  subject: string
  text: string | null
  html: string | null
  period_label: string | null
  generated_at: string | null
}

/** 后端函数尚未部署（PostgREST 42883 / function does not exist）时为 true，调用方据此显示降级提示。 */
export function isMissingFunctionError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false
  const err = e as { code?: unknown; message?: unknown }
  if (err.code === '42883' || err.code === 'PGRST202') return true
  const msg = String(err.message ?? '')
  return msg.includes('does not exist') || msg.includes('Could not find the function')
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

export async function listReportSubscriptions(): Promise<{
  rows: ReportSubscription[]
  missingBackend: boolean
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_list_report_subscriptions')
  if (error) {
    return { rows: [], missingBackend: isMissingFunctionError(error), error: rpcErrMsg(error, '订阅列表加载失败。') }
  }
  return { rows: asRows<ReportSubscription>(data), missingBackend: false, error: null }
}

export async function createReportSubscription(input: {
  recipient_email: string
  report_type: ReportType
  threshold_rules: ThresholdRule[]
  is_enabled: boolean
}): Promise<{ ok: boolean; missingBackend: boolean; error: string | null }> {
  const { error } = await supabase.rpc('admin_create_report_subscription', {
    p_recipient_email: input.recipient_email,
    p_report_type: input.report_type,
    p_threshold_rules: input.threshold_rules,
    p_enabled: input.is_enabled
  })
  if (error) {
    return { ok: false, missingBackend: isMissingFunctionError(error), error: rpcErrMsg(error, '新建订阅失败。') }
  }
  return { ok: true, missingBackend: false, error: null }
}

export async function updateReportSubscription(input: {
  id: string
  recipient_email: string
  report_type: ReportType
  threshold_rules: ThresholdRule[]
}): Promise<{ ok: boolean; missingBackend: boolean; error: string | null }> {
  const { error } = await supabase.rpc('admin_update_report_subscription', {
    p_id: input.id,
    p_recipient_email: input.recipient_email,
    p_report_type: input.report_type,
    p_threshold_rules: input.threshold_rules
  })
  if (error) {
    return { ok: false, missingBackend: isMissingFunctionError(error), error: rpcErrMsg(error, '保存订阅失败。') }
  }
  return { ok: true, missingBackend: false, error: null }
}

export async function setReportSubscriptionEnabled(
  id: string,
  enabled: boolean
): Promise<{ ok: boolean; missingBackend: boolean; error: string | null }> {
  const { error } = await supabase.rpc('admin_set_report_subscription_enabled', {
    p_id: id,
    p_enabled: enabled
  })
  if (error) {
    return { ok: false, missingBackend: isMissingFunctionError(error), error: rpcErrMsg(error, '切换订阅状态失败。') }
  }
  return { ok: true, missingBackend: false, error: null }
}

export async function previewReport(subscriptionId: string): Promise<{
  preview: ReportPreview | null
  missingBackend: boolean
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_preview_report', { p_subscription_id: subscriptionId })
  if (error) {
    return { preview: null, missingBackend: isMissingFunctionError(error), error: rpcErrMsg(error, '预览报表失败。') }
  }
  if (!data || typeof data !== 'object') return { preview: null, missingBackend: false, error: '后端未返回报表内容。' }
  const p = data as ReportPreview
  return {
    preview: {
      subject: typeof p.subject === 'string' ? p.subject : '报表预览',
      text: typeof p.text === 'string' ? p.text : null,
      html: typeof p.html === 'string' ? p.html : null,
      period_label: typeof p.period_label === 'string' ? p.period_label : null,
      generated_at: typeof p.generated_at === 'string' ? p.generated_at : null
    },
    missingBackend: false,
    error: null
  }
}

export async function listReportSends(subscriptionId?: string | null): Promise<{
  rows: ReportSend[]
  missingBackend: boolean
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_list_report_sends', {
    p_subscription_id: subscriptionId ?? null,
    p_limit: 50
  })
  if (error) {
    return { rows: [], missingBackend: isMissingFunctionError(error), error: rpcErrMsg(error, '发送记录加载失败。') }
  }
  return { rows: asRows<ReportSend>(data), missingBackend: false, error: null }
}

export async function retryReportSend(sendId: string): Promise<{
  ok: boolean
  missingBackend: boolean
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_retry_report_send', { p_send_id: sendId })
  if (error) {
    return { ok: false, missingBackend: isMissingFunctionError(error), error: rpcErrMsg(error, '重试发送失败。') }
  }
  const res = data as { ok?: boolean; error?: string } | null
  if (res && res.ok === false) return { ok: false, missingBackend: false, error: res.error || '重试发送失败。' }
  if (res?.error) return { ok: false, missingBackend: false, error: res.error }
  return { ok: true, missingBackend: false, error: null }
}

/** 最近一次发送：按订阅 id 分组取最新一条（wo55-447 最近发送状态）。 */
export function latestSendBySubscription(sends: ReportSend[]): Map<string, ReportSend> {
  const map = new Map<string, ReportSend>()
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
