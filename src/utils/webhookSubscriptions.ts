import { supabase } from '@/utils/supabase'

/**
 * 事件 Webhook 对外推送（工单 #55 第 14 批，wo55-529~537）管理后台 RPC 封装。
 *
 * 契约唯一依据（与后端线共用；后端第一版在写，RPC 名与字段名先按任务书契约，
 * 开 PR 前用 GitHub API 核对后端 PR / 契约，有改名按后端最终版对齐再推）：
 * - RPC：admin_create_webhook_subscription / admin_list_webhook_subscriptions /
 *   admin_update_webhook_subscription / admin_delete_webhook_subscription /
 *   admin_test_webhook_subscription / admin_list_webhook_deliveries /
 *   admin_retry_webhook_delivery。
 * - 事件类型：member_joined、report_upheld、event_full、broadcast_published。
 * - 订阅字段：event_types（多选）、target_url、is_enabled；创建响应里 secret
 *   明文只返回一次（本文件只把它透传给创建成功页的内存 state，不写文件、不留存）。
 * 不自拟 RPC 名、参数名、返回值形状或错误码；参数名逐字按契约核对过。
 * 返回值做防御式解析（后端第一版字段名未定型时，兼容几种常见键名）。
 *
 * 来源与许可证（任务书指定，直接抄模型）：Svix 的 webhook 模型——订阅 =
 * 目标 URL + 订阅事件类型 + 签名密钥，事件发生即投递，每次投递记一条投递
 * 记录（状态、响应码、失败原因、尝试次数），失败可手动重推，测试推送发一条
 * 示例事件。照抄 svix/svix-webhooks（https://github.com/svix/svix-webhooks，
 * MIT，GitHub API license 字段为 MIT；注意旧路径 svix/svix 已 404， live 仓
 * 是 svix-webhooks）。Svix 服务端是 Rust / Go 栈，无法原样跑在本站 Supabase
 * 架构上，模型已由后端按原样逐行移植成 SQL + Edge Function，本仓只调 RPC，
 * 不抄上游代码。见 THIRD_PARTY_NOTICES.md。
 *
 * 权限：页面仅 admin / 超管（走 my_role()，含二级 PIN 门，未完成二级 PIN 的
 * 管理员会话按成员处理）；后端 RPC 再校验一次。创建 / 改动把事件引向外部
 * 地址，与改邮件发件域同级风险，权限口径以后端契约最终版为准（见
 * docs/webhook-subscriptions-admin.md 待对齐项）。
 *
 * 错误分流（与第 13 批同通则）：42501 未登录 / 权限不足 / 未完成二级 PIN；
 * 22023 参数非法。
 */

export const WEBHOOK_EVENT_TYPES = [
  'member_joined',
  'report_upheld',
  'event_full',
  'broadcast_published'
] as const

export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number]

export interface WebhookSubscriptionRow {
  id: number
  event_types: string[]
  target_url: string
  is_enabled: boolean
  created_at: string | null
  updated_at: string | null
}

export interface WebhookDeliveryRow {
  id: number
  subscription_id: number | null
  event_type: string
  status: string
  attempt_count: number
  response_status: number | null
  error: string | null
  created_at: string
  updated_at: string | null
}

export interface CreateSubscriptionResult {
  subscription: WebhookSubscriptionRow
  /** 创建时只返回一次的签名密钥明文；调用方只放进内存 state 展示一次，绝不留存。 */
  secret: string | null
}

export interface TestPushResult {
  ok: boolean
  statusCode: number | null
  deliveryId: number | null
  error: string | null
  message: string | null
}

export interface RetryWebhookResult {
  retried: boolean
  deliveryId?: number
  status?: string
  error?: string | null
  reason?: string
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

export type RpcResult<T> = { data: T | null; error: string | null; errorCode: string | null }

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function asStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean)
  return []
}

function asSubscriptionRow(x: Record<string, unknown>): WebhookSubscriptionRow {
  return {
    id: num(x.id),
    event_types: asStringArray(x.event_types),
    target_url: str(x.target_url),
    is_enabled: x.is_enabled === true,
    created_at: typeof x.created_at === 'string' ? x.created_at : null,
    updated_at: typeof x.updated_at === 'string' ? x.updated_at : null
  }
}

function asDeliveryRow(x: Record<string, unknown>): WebhookDeliveryRow {
  const statusCode = x.response_status_code ?? x.response_status ?? x.http_status ?? x.status_code
  return {
    id: num(x.id),
    subscription_id: x.subscription_id == null ? null : num(x.subscription_id),
    event_type: str(x.event_type),
    status: str(x.status),
    attempt_count: num(x.attempt_count ?? x.attempts ?? 1),
    response_status:
      typeof statusCode === 'number' ? statusCode : Number.isFinite(Number(statusCode)) ? Number(statusCode) : null,
    error: typeof x.error === 'string' ? x.error : typeof x.error_code === 'string' ? x.error_code : null,
    created_at: str(x.created_at),
    updated_at: typeof x.updated_at === 'string' ? x.updated_at : null
  }
}

/** 534：订阅列表（admin / super_admin）。 */
export async function adminListWebhookSubscriptions(): Promise<RpcResult<WebhookSubscriptionRow[]>> {
  const { data, error } = await supabase.rpc('admin_list_webhook_subscriptions')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asSubscriptionRow) : []
  return { data: rows, error: null, errorCode: null }
}

/**
 * 534 / 537：新建订阅。创建响应里 secret 明文只返回一次，调用方只放内存展示，
 * 绝不写文件、不留存、不记日志。
 */
export async function adminCreateWebhookSubscription(
  eventTypes: string[],
  targetUrl: string,
  isEnabled = true
): Promise<RpcResult<CreateSubscriptionResult>> {
  const { data, error } = await supabase.rpc('admin_create_webhook_subscription', {
    p_event_types: eventTypes,
    p_target_url: targetUrl,
    p_is_enabled: isEnabled
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const rowObj = (obj.subscription ?? obj) as Record<string, unknown>
  const secret =
    typeof obj.secret === 'string'
      ? obj.secret
      : typeof obj.signing_secret === 'string'
        ? obj.signing_secret
        : typeof obj.webhook_secret === 'string'
          ? obj.webhook_secret
          : typeof rowObj.secret === 'string'
            ? rowObj.secret
            : null
  return { data: { subscription: asSubscriptionRow(rowObj), secret }, error: null, errorCode: null }
}

/** 534：改订阅（事件类型 / 目标地址 / 开关；只传要改的字段）。 */
export async function adminUpdateWebhookSubscription(
  subscriptionId: number,
  patch: { event_types?: string[]; target_url?: string; is_enabled?: boolean }
): Promise<RpcResult<WebhookSubscriptionRow>> {
  const { data, error } = await supabase.rpc('admin_update_webhook_subscription', {
    p_subscription_id: subscriptionId,
    p_event_types: patch.event_types ?? null,
    p_target_url: patch.target_url ?? null,
    p_is_enabled: patch.is_enabled ?? null
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: asSubscriptionRow((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/** 534：删订阅（删除后该订阅不再收事件；已产生的投递记录由后端决定是否保留）。 */
export async function adminDeleteWebhookSubscription(subscriptionId: number): Promise<RpcResult<boolean>> {
  const { data, error } = await supabase.rpc('admin_delete_webhook_subscription', {
    p_subscription_id: subscriptionId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: data !== false, error: null, errorCode: null }
}

/**
 * 535：给指定订阅发一条测试事件。返回通 / 不通：ok 为真且响应码 2xx 即通；
 * 失败时 error / message 带原因。
 */
export async function adminTestWebhookSubscription(subscriptionId: number): Promise<RpcResult<TestPushResult>> {
  const { data, error } = await supabase.rpc('admin_test_webhook_subscription', {
    p_subscription_id: subscriptionId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const codeRaw = obj.status_code ?? obj.response_status_code ?? obj.response_status ?? obj.http_status
  const statusCode =
    typeof codeRaw === 'number' ? codeRaw : Number.isFinite(Number(codeRaw)) ? Number(codeRaw) : null
  const ok =
    obj.ok === true ||
    obj.success === true ||
    obj.delivered === true ||
    (statusCode !== null && statusCode >= 200 && statusCode < 300)
  const err = typeof obj.error === 'string' ? obj.error : typeof obj.error_code === 'string' ? obj.error_code : null
  return {
    data: {
      ok,
      statusCode,
      deliveryId: typeof obj.delivery_id === 'number' ? obj.delivery_id : null,
      error: err,
      message: typeof obj.message === 'string' ? obj.message : null
    },
    error: null,
    errorCode: null
  }
}

/**
 * 536：投递记录（admin / super_admin；limit 1~100）。
 * 后端返回 {total, rows, limit, offset} 或数组时都兼容。
 */
export async function adminListWebhookDeliveries(
  subscriptionId: number | null = null,
  limit = 50,
  offset = 0,
  status: string | null = null
): Promise<RpcResult<{ total: number; rows: WebhookDeliveryRow[]; limit: number; offset: number }>> {
  const { data, error } = await supabase.rpc('admin_list_webhook_deliveries', {
    p_subscription_id: subscriptionId,
    p_limit: limit,
    p_offset: offset,
    p_status: status
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  if (Array.isArray(data)) {
    const rows = (data as Record<string, unknown>[]).map(asDeliveryRow)
    return { data: { total: rows.length, rows, limit, offset }, error: null, errorCode: null }
  }
  const obj = (data ?? {}) as Record<string, unknown>
  const rows = Array.isArray(obj.rows) ? (obj.rows as Record<string, unknown>[]).map(asDeliveryRow) : []
  return {
    data: { total: num(obj.total), rows, limit: num(obj.limit) || limit, offset: num(obj.offset) || offset },
    error: null,
    errorCode: null
  }
}

/** 536：失败行手动重推（只对失败行重发；其它状态后端返回 retried=false）。 */
export async function adminRetryWebhookDelivery(deliveryId: number): Promise<RpcResult<RetryWebhookResult>> {
  const { data, error } = await supabase.rpc('admin_retry_webhook_delivery', {
    p_delivery_id: deliveryId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: {
      retried: obj.retried === true,
      deliveryId: typeof obj.delivery_id === 'number' ? obj.delivery_id : deliveryId,
      status: typeof obj.status === 'string' ? obj.status : undefined,
      error: typeof obj.error === 'string' ? obj.error : typeof obj.error_code === 'string' ? obj.error_code : null,
      reason: typeof obj.reason === 'string' ? obj.reason : undefined
    },
    error: null,
    errorCode: null
  }
}

/** 事件类型中文（契约事件集合）。 */
export function eventTypeNameZh(type: string): string {
  switch (type) {
    case 'member_joined':
      return '新成员加入'
    case 'report_upheld':
      return '举报成立'
    case 'event_full':
      return '活动满员'
    case 'broadcast_published':
      return '广播发布'
    default:
      return type || '—'
  }
}

/** 投递状态中文（Svix 四态：sending / success / pending / failed；兼容 sent / skipped）。 */
export function webhookDeliveryStatusLabel(status: string): string {
  switch (status) {
    case 'success':
    case 'sent':
      return '已送达'
    case 'failed':
      return '失败'
    case 'sending':
      return '发送中'
    case 'pending':
      return '待处理'
    case 'skipped':
      return '已跳过'
    default:
      return status || '—'
  }
}
