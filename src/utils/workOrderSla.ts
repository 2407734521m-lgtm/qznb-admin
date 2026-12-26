import { supabase } from '@/utils/supabase'

/**
 * 工单 SLA 与自动升级（工单 #55，wo55-574~581）管理后台 RPC 封装。
 *
 * 适用范围（用户 2026-12-26 09:04 确认）：SLA 只针对网站后台「给栀的工单」
 *（public.zhi_work_orders），时限、提醒、升级都只针对这些工单。
 *
 * 契约状态：后端契约 docs/wo55-big17-sla-contract.md 尚未进 qznb 主仓（后端
 * 未合并），以下 RPC 名、参数名、返回值形状是本仓按本站既有命名惯例（第 13
 * 批 notificationChannels、第 14 批 webhookSubscriptions 同款 admin_ 前缀）
 * 拟的，**全部待后端对齐**（见 docs/work-order-sla-admin.md「待对齐项」）。
 * 不自拟之外的名字；后端契约进主仓后逐项核对生产库 information_schema，
 * 有改名就改本文件与调用处、重建、重推。调用方一律做防御式解析。
 *
 * 拟用的 7 个 RPC：
 * - admin_list_work_order_slas：SLA 规则列表（类型 / 优先级 / 首次响应时限 / 解决时限）。
 * - admin_upsert_work_order_sla：新建 / 改规则（只许超管）。
 * - admin_delete_work_order_sla：删规则（只许超管）。
 * - admin_list_work_order_sla_status：按工单 id 批量取 SLA 状态（剩余时间、是否超时、升级次数）。
 * - admin_list_work_order_sla_overdue：超时未处理工单列表（供待办中心置顶）。
 * - admin_list_work_order_sla_stats：各类型平均处理时长与 SLA 达成率。
 * - admin_list_work_order_sla_events：某工单的升级记录。
 *
 * 规则口径（清单 578）：按类型设时限，默认普通 24 小时、紧急 4 小时起步。
 * zhi_work_orders 表目前没有 type / priority 列（2026-12-26 实查，列只有
 * id / created_by / title / content / source / code_verified / status /
 * admin_reply / created_at / confirmed_at / confirmed_by / handled_at /
 * updated_at），规则键的 (order_type, priority) 语义以后端契约为准；
 * 本仓暂定 order_type 默认 'zhi_work_order'、priority 取 normal（普通）/
 * urgent（紧急），见待对齐项 #1。
 *
 * SLA 只管提醒与升级，不自动改工单内容、不自动结单（清单 576）；超时升级
 * 只改工单优先级字段。配置改动只许超管，后端再校验一次。
 *
 * 来源与许可证（任务书指定，直接抄模型）：FreeScout 的 SLA 模型——工单按
 * 类型 / 优先级配时限（首次响应、解决），超时前提醒、超时后升级，SLA 达成
 * 率进统计。照抄 freescout-help-desk/freescout
 *（https://github.com/freescout-help-desk/freescout，AGPL-3.0；仓库路径经
 * API 核实，freescout-helpdesk/freescout 为 404）。FreeScout 是 PHP 栈，
 * 无法原样跑在本站 TypeScript + Supabase 架构上，没有照搬上游的 PHP 代码，
 * 模型由后端按原样逐行移植成 SQL + Edge Function，本仓只调 RPC。见
 * THIRD_PARTY_NOTICES.md。
 *
 * 错误分流（与第 13 / 14 批同通则）：42501 未登录 / 权限不足 / 未完成二级
 * PIN；22023 参数非法。PGRST202（函数不存在）表示 SLA 后端尚未上线，调用
 * 方据此显示“待后端上线”，不要当成普通报错刷屏（见 isSlaNotDeployed）。
 */

export const SLA_DEFAULTS = {
  normalFirstResponseMinutes: 24 * 60,
  normalResolveMinutes: 24 * 60,
  urgentFirstResponseMinutes: 4 * 60,
  urgentResolveMinutes: 4 * 60
} as const

export const SLA_PRIORITY_LABELS: Record<string, string> = {
  normal: '普通',
  urgent: '紧急'
}

export function slaPriorityLabel(priority: string): string {
  return SLA_PRIORITY_LABELS[priority] ?? priority ?? '—'
}

export interface WorkOrderSlaRule {
  id: number
  order_type: string
  priority: string
  first_response_minutes: number
  resolve_minutes: number
  created_at: string | null
  updated_at: string | null
}

export interface WorkOrderSlaStatus {
  order_id: number
  /** 工单当前状态（awaiting_confirm / confirmed / in_progress / done / cancelled）。 */
  status: string
  is_overdue: boolean
  /** 超时种类：first_response（首次响应超时）/ resolve（解决超时）/ null（未超时）。 */
  overdue_kind: string | null
  /** 首次响应剩余秒数（负数表示已超时，绝对值为超时时长）。 */
  remaining_first_response_seconds: number | null
  /** 解决剩余秒数（负数表示已超时）。 */
  remaining_resolve_seconds: number | null
  first_response_deadline: string | null
  resolve_deadline: string | null
  escalations_count: number
  last_escalation_at: string | null
}

export interface WorkOrderSlaEvent {
  id: number
  order_id: number
  /** 事件类型：reminder（快超时提醒）/ escalation（超时升级）/ timeout（超时）。 */
  event_type: string
  detail: string | null
  created_at: string
}

export interface WorkOrderSlaStats {
  /** 各类型平均处理时长（秒）与 SLA 达成率，后端返回什么键就透传什么，调用方防御式读。 */
  by_type: Array<Record<string, unknown>>
  total_orders: number
  resolved_orders: number
  avg_resolve_seconds: number | null
  achievement_rate: number | null
}

export function rpcErrMsg(e: unknown, fallback = '操作失败。'): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const m = String((e as { message: unknown }).message)
    return m || fallback
  }
  return String(e ?? fallback)
}

/** PostgREST 错误码（如 42501 未登录 / 无权限），调用方据此分流。 */
export function rpcErrCode(e: unknown): string | null {
  if (e && typeof e === 'object' && 'code' in e) {
    const c = (e as { code?: unknown }).code
    return typeof c === 'string' && c ? c : null
  }
  return null
}

/** PGRST202：函数不存在，即 SLA 后端尚未上线（不是用户操作错）。 */
export function isSlaNotDeployed(e: unknown): boolean {
  return rpcErrCode(e) === 'PGRST202'
}

export type RpcResult<T> = { data: T | null; error: string | null; errorCode: string | null }

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function asRule(x: Record<string, unknown>): WorkOrderSlaRule {
  return {
    id: num(x.id),
    order_type: str(x.order_type) || 'zhi_work_order',
    priority: str(x.priority) || 'normal',
    first_response_minutes: num(x.first_response_minutes ?? x.first_response_min ?? 0),
    resolve_minutes: num(x.resolve_minutes ?? x.resolve_min ?? 0),
    created_at: typeof x.created_at === 'string' ? x.created_at : null,
    updated_at: typeof x.updated_at === 'string' ? x.updated_at : null
  }
}

function asStatus(x: Record<string, unknown>): WorkOrderSlaStatus {
  return {
    order_id: num(x.order_id ?? x.id),
    status: str(x.status),
    is_overdue: x.is_overdue === true || x.overdue === true,
    overdue_kind:
      typeof x.overdue_kind === 'string'
        ? x.overdue_kind
        : typeof x.overdue_type === 'string'
          ? x.overdue_type
          : null,
    remaining_first_response_seconds:
      x.remaining_first_response_seconds == null ? null : num(x.remaining_first_response_seconds),
    remaining_resolve_seconds:
      x.remaining_resolve_seconds == null ? null : num(x.remaining_resolve_seconds),
    first_response_deadline:
      typeof x.first_response_deadline === 'string' ? x.first_response_deadline : null,
    resolve_deadline: typeof x.resolve_deadline === 'string' ? x.resolve_deadline : null,
    escalations_count: num(x.escalations_count ?? x.escalation_count ?? 0),
    last_escalation_at: typeof x.last_escalation_at === 'string' ? x.last_escalation_at : null
  }
}

function asEvent(x: Record<string, unknown>): WorkOrderSlaEvent {
  return {
    id: num(x.id),
    order_id: num(x.order_id),
    event_type: str(x.event_type ?? x.event ?? ''),
    detail: typeof x.detail === 'string' ? x.detail : typeof x.note === 'string' ? x.note : null,
    created_at: str(x.created_at)
  }
}

function asStats(x: Record<string, unknown>): WorkOrderSlaStats {
  const byType = Array.isArray(x.by_type)
    ? (x.by_type as Record<string, unknown>[])
    : Array.isArray(x.byType)
      ? (x.byType as Record<string, unknown>[])
      : []
  return {
    by_type: byType,
    total_orders: num(x.total_orders ?? x.total ?? 0),
    resolved_orders: num(x.resolved_orders ?? x.resolved ?? 0),
    avg_resolve_seconds:
      x.avg_resolve_seconds == null ? null : num(x.avg_resolve_seconds),
    achievement_rate: x.achievement_rate == null ? null : num(x.achievement_rate)
  }
}

/** 574 / 578：SLA 规则列表。 */
export async function adminListWorkOrderSlas(): Promise<RpcResult<WorkOrderSlaRule[]>> {
  const { data, error } = await supabase.rpc('admin_list_work_order_slas')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asRule) : []
  return { data: rows, error: null, errorCode: null }
}

/** 578：新建 / 改规则（只许超管；新建时不传 id，改时传 id）。 */
export async function adminUpsertWorkOrderSla(rule: {
  id?: number | null
  order_type: string
  priority: string
  first_response_minutes: number
  resolve_minutes: number
}): Promise<RpcResult<WorkOrderSlaRule>> {
  const { data, error } = await supabase.rpc('admin_upsert_work_order_sla', {
    p_id: rule.id ?? null,
    p_order_type: rule.order_type,
    p_priority: rule.priority,
    p_first_response_minutes: rule.first_response_minutes,
    p_resolve_minutes: rule.resolve_minutes
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: asRule((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/** 578：删规则（只许超管）。 */
export async function adminDeleteWorkOrderSla(ruleId: number): Promise<RpcResult<boolean>> {
  const { data, error } = await supabase.rpc('admin_delete_work_order_sla', { p_id: ruleId })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: data !== false, error: null, errorCode: null }
}

/** 577：按工单 id 批量取 SLA 状态（剩余时间、是否超时、升级次数）。 */
export async function adminListWorkOrderSlaStatus(
  orderIds: number[]
): Promise<RpcResult<WorkOrderSlaStatus[]>> {
  if (orderIds.length === 0) return { data: [], error: null, errorCode: null }
  const { data, error } = await supabase.rpc('admin_list_work_order_sla_status', {
    p_order_ids: orderIds
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asStatus) : []
  return { data: rows, error: null, errorCode: null }
}

/** 579：超时未处理工单列表（供待办中心置顶；limit 默认 50）。 */
export async function adminListWorkOrderSlaOverdue(
  limit = 50
): Promise<RpcResult<WorkOrderSlaStatus[]>> {
  const { data, error } = await supabase.rpc('admin_list_work_order_sla_overdue', {
    p_limit: limit
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  if (Array.isArray(data)) {
    return { data: (data as Record<string, unknown>[]).map(asStatus), error: null, errorCode: null }
  }
  const obj = (data ?? {}) as Record<string, unknown>
  const rows = Array.isArray(obj.rows) ? (obj.rows as Record<string, unknown>[]).map(asStatus) : []
  return { data: rows, error: null, errorCode: null }
}

/** 577：某工单的升级记录（提醒 / 升级 / 超时事件）。 */
export async function adminListWorkOrderSlaEvents(
  orderId: number,
  limit = 20,
  offset = 0
): Promise<RpcResult<{ total: number; rows: WorkOrderSlaEvent[] }>> {
  const { data, error } = await supabase.rpc('admin_list_work_order_sla_events', {
    p_order_id: orderId,
    p_limit: limit,
    p_offset: offset
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  if (Array.isArray(data)) {
    return {
      data: { total: data.length, rows: (data as Record<string, unknown>[]).map(asEvent) },
      error: null,
      errorCode: null
    }
  }
  const obj = (data ?? {}) as Record<string, unknown>
  const rows = Array.isArray(obj.rows) ? (obj.rows as Record<string, unknown>[]).map(asEvent) : []
  return { data: { total: num(obj.total), rows }, error: null, errorCode: null }
}

/** 580：SLA 达成统计（各类型平均处理时长与达成率）。 */
export async function adminListWorkOrderSlaStats(): Promise<RpcResult<WorkOrderSlaStats>> {
  const { data, error } = await supabase.rpc('admin_list_work_order_sla_stats')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: asStats((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/** SLA 事件类型中文。 */
export function slaEventTypeLabel(type: string): string {
  switch (type) {
    case 'reminder':
      return '快超时提醒'
    case 'escalation':
      return '超时升级'
    case 'timeout':
      return '超时'
    default:
      return type || '—'
  }
}

/**
 * 剩余时间文案：秒数 →「剩 3 小时 20 分」/「剩 45 分」/「剩 5 天 2 小时」；
 * 负数 →「超时 2 小时 5 分」。null 表示无时限。
 */
export function formatRemaining(seconds: number | null): string {
  if (seconds == null) return '无时限'
  const abs = Math.abs(seconds)
  const days = Math.floor(abs / 86400)
  const hours = Math.floor((abs % 86400) / 3600)
  const mins = Math.floor((abs % 3600) / 60)
  const parts: string[] = []
  if (days > 0) parts.push(`${days} 天`)
  if (hours > 0) parts.push(`${hours} 小时`)
  if (parts.length === 0 || mins > 0) parts.push(`${mins} 分`)
  return (seconds < 0 ? '超时 ' : '剩 ') + parts.join(' ')
}

/** 分钟数 →「24 小时」/「90 分钟」/「2 天」这类短文案（配置区用）。 */
export function formatMinutes(minutes: number): string {
  if (minutes >= 1440 && minutes % 1440 === 0) return `${minutes / 1440} 天`
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60} 小时`
  return `${minutes} 分钟`
}
