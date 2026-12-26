import { supabase } from '@/utils/supabase'

/**
 * 事件 Webhook 对外推送（工单 #55 第 14 批，wo55-529~537）管理后台 RPC 封装。
 *
 * 契约依据：后端契约 docs/wo55-big14-webhook-contract.md（qznb 主仓，后端 PR #1198
 * 已合并 3c4df3a8，迁移 20261226080000_wo55_big14_webhook，生产登记 version
 * 20261226002556、总数 231 条）。7 个 RPC 的参数名已按生产库 information_schema
 * 逐字核对（2026-12-26）：update / delete / test / retry 的 id 参数一律叫 p_id；
 * 列表投递 p_subscription_id / p_status / p_limit / p_offset。
 * - 事件类型：member_joined、report_upheld、event_full、broadcast_published。
 * - 订阅字段：event_types（多选）、target_url、is_enabled；创建响应里 secret
 *   明文只返回一次（本文件只把它透传给创建成功页的内存 state，不写文件、不留存）。
 * - 投递状态：pending / sending / sent / failed（后端无 success、skipped）。
 * - 测试推送：admin_test_webhook_subscription 只建一条 pending 测试投递，
 *   前端随后调 emit-webhook 的 send 动作立即发出一次，通 / 不通按发送结果显示。
 * 不自拟 RPC 名、参数名、返回值形状或错误码。
 * 返回值做防御式解析（兼容几种常见键名）。
 *
 * 来源与许可证（任务书指定，直接抄模型）：Svix 的 webhook 模型——订阅 =
 * 目标 URL + 订阅事件类型 + 签名密钥，事件发生即投递，每次投递记一条投递
 * 记录（状态、响应码、失败原因、重试次数），失败可手动重推，测试推送发一条
 * 示例事件。照抄 svix/svix-webhooks（https://github.com/svix/svix-webhooks，
 * MIT，GitHub API license 字段为 MIT；注意旧路径 svix/svix 已 404， live 仓
 * 是 svix-webhooks）。Svix 服务端是 Rust / Go 栈，无法原样跑在本站 Supabase
 * 架构上，模型已由后端按原样逐行移植成 SQL + Edge Function，本仓只调 RPC
 * 与 emit-webhook 的 send 动作，不抄上游代码。见 THIRD_PARTY_NOTICES.md。
 *
 * 权限（后端契约 §5）：订阅的新建 / 改动 / 删除 / 测试 / 重推与订阅列表只许
 * super_admin；投递列表 admin / super_admin。前端按 my_role() 置灰超管专属
 * 按钮（见 index.vue），后端再校验一次。创建 / 改动把事件引向外部地址，与改
 * 邮件发件域同级风险。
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
  /** 后端字段 retry_count：失败后已重试的次数（0~3）。 */
  retry_count: number
  response_status: number | null
  /** 后端字段 response_summary：目标返回的摘要 / 失败原因原文（截断 500 字）。 */
  error: string | null
  created_at: string
  updated_at: string | null
}

export interface CreateSubscriptionResult {
  subscription: WebhookSubscriptionRow
  /** 创建时只返回一次的签名密钥明文；调用方只放进内存 state 展示一次，绝不留存。 */
  secret: string | null
}

/** 测试推送建出的投递（后端只建 pending 行，不立即发）。 */
export interface TestDeliveryCreated {
  deliveryId: number | null
  eventType: string
  status: string
}

/** 立即发送一条投递的结果（emit-webhook 的 send 动作返回）。 */
export interface SendDeliveryResult {
  sent: boolean
  deliveryId: number | null
  status: string
  httpStatus: number | null
  errorCode: string | null
  reason: string | null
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
  const failReason =
    typeof x.response_summary === 'string'
      ? x.response_summary
      : typeof x.error === 'string'
        ? x.error
        : typeof x.error_code === 'string'
          ? x.error_code
          : null
  return {
    id: num(x.id),
    subscription_id: x.subscription_id == null ? null : num(x.subscription_id),
    event_type: str(x.event_type),
    status: str(x.status),
    retry_count: num(x.retry_count ?? x.attempt_count ?? x.attempts ?? 0),
    response_status:
      typeof statusCode === 'number' ? statusCode : Number.isFinite(Number(statusCode)) ? Number(statusCode) : null,
    error: failReason,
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

/** 534：改订阅（事件类型 / 目标地址 / 开关；只传要改的字段）。仅超管。 */
export async function adminUpdateWebhookSubscription(
  subscriptionId: number,
  patch: { event_types?: string[]; target_url?: string; is_enabled?: boolean }
): Promise<RpcResult<WebhookSubscriptionRow>> {
  const { data, error } = await supabase.rpc('admin_update_webhook_subscription', {
    p_id: subscriptionId,
    p_event_types: patch.event_types ?? null,
    p_target_url: patch.target_url ?? null,
    p_is_enabled: patch.is_enabled ?? null
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: asSubscriptionRow((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/** 534：删订阅（删除后该订阅不再收事件；已产生的投递记录由后端决定是否保留）。仅超管。 */
export async function adminDeleteWebhookSubscription(subscriptionId: number): Promise<RpcResult<boolean>> {
  const { data, error } = await supabase.rpc('admin_delete_webhook_subscription', {
    p_id: subscriptionId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: data !== false, error: null, errorCode: null }
}

/**
 * 535：给指定订阅建一条测试投递（后端只建 pending 行，不立即发）。
 * 返回 {delivery_id, event_type, status: 'pending'}；调用方随后调
 * sendWebhookDeliveryNow 立即发出一次，通 / 不通按发送结果显示。
 * 仅超管。
 */
export async function adminTestWebhookSubscription(
  subscriptionId: number
): Promise<RpcResult<TestDeliveryCreated>> {
  const { data, error } = await supabase.rpc('admin_test_webhook_subscription', {
    p_id: subscriptionId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: {
      deliveryId: typeof obj.delivery_id === 'number' ? obj.delivery_id : null,
      eventType: typeof obj.event_type === 'string' ? obj.event_type : '',
      status: typeof obj.status === 'string' ? obj.status : ''
    },
    error: null,
    errorCode: null
  }
}

/**
 * 535 / 536：立即发一条 pending 的投递（emit-webhook 的 send 动作，契约 §6）。
 * 测试推送与手动重推的入口；不是 pending 返回 {sent: false, reason}。
 * 须管理员 JWT（admin / super_admin）。
 */
export async function sendWebhookDeliveryNow(deliveryId: number): Promise<RpcResult<SendDeliveryResult>> {
  const { data, error } = await supabase.functions.invoke('emit-webhook', {
    body: { action: 'send', delivery_id: deliveryId }
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const httpRaw = obj.http_status
  return {
    data: {
      sent: obj.sent === true,
      deliveryId: typeof obj.delivery_id === 'number' ? obj.delivery_id : deliveryId,
      status: typeof obj.status === 'string' ? obj.status : '',
      httpStatus:
        typeof httpRaw === 'number' ? httpRaw : Number.isFinite(Number(httpRaw)) ? Number(httpRaw) : null,
      errorCode: typeof obj.error_code === 'string' ? obj.error_code : null,
      reason: typeof obj.reason === 'string' ? obj.reason : null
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

/** 536：失败行手动重推（只对失败行重发；其它状态后端返回 retried=false）。仅超管。 */
export async function adminRetryWebhookDelivery(deliveryId: number): Promise<RpcResult<RetryWebhookResult>> {
  const { data, error } = await supabase.rpc('admin_retry_webhook_delivery', {
    p_id: deliveryId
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

/** 投递状态中文（后端四态：pending / sending / sent / failed；兼容 success / skipped 旧值）。 */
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
