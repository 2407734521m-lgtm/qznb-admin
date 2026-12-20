import { supabase } from '@/utils/supabase'

/**
 * 多渠道通知路由（工单 #55 第 13 批，wo55-520~528）管理后台 RPC 封装。
 *
 * 契约唯一依据：主站 qznb 仓 docs/wo55-big13-notify-contract.md（后端 PR #1190，
 * 迁移 20261220180000_wo55_big13_notify.sql 已落生产库；Edge Function
 * dispatch-notification 已部署 v1，verify_jwt=true）。
 * 不自拟 RPC 名、参数名、返回值形状或错误码；参数名逐字按契约核对过。
 *
 * 来源与许可证（契约实查结论）：通知路由模型（通知 = 模板 + 收件人 + 渠道优先级，
 * 先推 A、失败 fallback 到 B；每个渠道一个 Provider；发送记录统一记）照抄
 * novuhq/novu（https://github.com/novuhq/novu，MIT 核心——仓库根 LICENSE-MIT
 * 正文即 MIT 全文，GitHub API 的 license 字段为 NOASSERTION；企业包
 * LICENSE-ENTERPRISE 与 EE-PACKAGES-LICENSE 另有许可证，本批不碰）。
 * Novu 是 TypeScript 栈，无法原样跑在本站 Supabase 架构上，模型已由后端按原样
 * 逐行移植成 SQL + Edge Function，本仓只调 RPC / 调 Edge Function，不抄上游代码。
 * 见 THIRD_PARTY_NOTICES.md。
 *
 * 默认值是本站适配层（契约第 5 节，改数值只改种子行 / 配置，不改代码）：
 * 默认路由按 wechat(1)、qq(2)、email(3)、in_app(4) 的顺序依次尝试，站内信永远最后保底；
 * 渠道启用：in_app / email 启用，wechat / qq 停用（未配 webhook_url）；
 * 成员默认偏好 {email:false, wechat:false, qq:false}，in_app 恒 true。
 *
 * 权限（契约第 3 节）：5 个管理 RPC 只许 admin / super_admin（走 my_role()，含二级
 * PIN 门，未完成二级 PIN 的管理员会话按成员处理）；wechat / qq 的配置改动只许
 * super_admin（webhook_url 一旦被改就能把通知引到外部地址，与改邮件发件域同级
 * 风险）。失败重试调 Edge Function dispatch-notification 的 retry 动作，须管理员 JWT。
 *
 * 错误分流（契约第 4 节通则）：42501 未登录 / 权限不足 / 未完成二级 PIN；
 * 22023 参数非法。config 只许 webhook_url 键、须 https://、≤500 字。
 */

export type NotifyChannel = 'in_app' | 'email' | 'wechat' | 'qq'
export type DeliveryStatus = 'pending' | 'sent' | 'failed' | 'skipped'

export interface NotificationChannelRow {
  channel: string
  display_name: string
  enabled: boolean
  config: Record<string, unknown>
  updated_at: string | null
}

export interface NotificationRouteRow {
  notification_type: string
  channel: string
  priority: number
}

export interface DeliveryRow {
  id: number
  dispatch_id: string
  notification_type: string
  profile_id: string
  channel: string
  status: string
  attempt_count: number
  error_code: string | null
  provider_message_id: string | null
  title: string
  body: string
  link: string | null
  created_at: string
  updated_at: string | null
  username: string | null
  display_name: string | null
}

export interface RetryResult {
  retried: boolean
  delivery_id?: number
  channel?: string
  status?: string
  error_code?: string | null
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

function asChannelRow(x: Record<string, unknown>): NotificationChannelRow {
  const cfg = (x.config ?? {}) as Record<string, unknown>
  return {
    channel: String(x.channel ?? ''),
    display_name: String(x.display_name ?? ''),
    enabled: x.enabled === true,
    config: cfg,
    updated_at: typeof x.updated_at === 'string' ? x.updated_at : null
  }
}

function asRouteRow(x: Record<string, unknown>): NotificationRouteRow {
  return {
    notification_type: String(x.notification_type ?? ''),
    channel: String(x.channel ?? ''),
    priority: num(x.priority)
  }
}

function asDeliveryRow(x: Record<string, unknown>): DeliveryRow {
  return {
    id: num(x.id),
    dispatch_id: String(x.dispatch_id ?? ''),
    notification_type: String(x.notification_type ?? ''),
    profile_id: String(x.profile_id ?? ''),
    channel: String(x.channel ?? ''),
    status: String(x.status ?? ''),
    attempt_count: num(x.attempt_count),
    error_code: typeof x.error_code === 'string' ? x.error_code : null,
    provider_message_id: typeof x.provider_message_id === 'string' ? x.provider_message_id : null,
    title: String(x.title ?? ''),
    body: String(x.body ?? ''),
    link: typeof x.link === 'string' ? x.link : null,
    created_at: String(x.created_at ?? ''),
    updated_at: typeof x.updated_at === 'string' ? x.updated_at : null,
    username: typeof x.username === 'string' ? x.username : null,
    display_name: typeof x.display_name === 'string' ? x.display_name : null
  }
}

/** 527：渠道列表（admin / super_admin，返回 4 行，按 channel 排序）。 */
export async function adminListNotificationChannels(): Promise<RpcResult<NotificationChannelRow[]>> {
  const { data, error } = await supabase.rpc('admin_list_notification_channels')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asChannelRow) : []
  return { data: rows, error: null, errorCode: null }
}

/**
 * 527：改渠道开关 / 配置（admin / super_admin；wechat / qq 的配置改动只许 super_admin）。
 * p_config=null 时保留旧配置；传配置时只许 webhook_url 键（须 https://、≤500 字），
 * 后端再校验一次。返回改后行。
 */
export async function adminUpsertNotificationChannel(
  channel: string,
  enabled: boolean,
  config: { webhook_url?: string } | null = null
): Promise<RpcResult<NotificationChannelRow>> {
  const { data, error } = await supabase.rpc('admin_upsert_notification_channel', {
    p_channel: channel,
    p_enabled: enabled,
    p_config: config
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: asChannelRow((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/** 527：全部路由行（admin / super_admin，按类型、priority 排序）。 */
export async function adminListNotificationRoutes(): Promise<RpcResult<NotificationRouteRow[]>> {
  const { data, error } = await supabase.rpc('admin_list_notification_routes')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asRouteRow) : []
  return { data: rows, error: null, errorCode: null }
}

/**
 * 527：整型替换某通知类型的路由（admin / super_admin）。
 * 类型须 ^[a-z0-9_]{1,64}$；列表 1~4 个、无重复、全在渠道集合内、必须含 in_app
 * （保底渠道）；不合规后端报 22023。返回全量路由列表。
 */
export async function adminSetNotificationRoute(
  notificationType: string,
  channels: string[]
): Promise<RpcResult<NotificationRouteRow[]>> {
  const { data, error } = await supabase.rpc('admin_set_notification_route', {
    p_notification_type: notificationType,
    p_channels: channels
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asRouteRow) : []
  return { data: rows, error: null, errorCode: null }
}

/**
 * 527：发送记录（admin / super_admin；limit 1~100，返回 {total, rows, limit, offset}，
 * 行含 username / display_name）。p_channel / p_status 只接受集合内的值。
 */
export async function adminListNotificationDeliveries(
  limit = 50,
  offset = 0,
  channel: string | null = null,
  status: string | null = null
): Promise<RpcResult<{ total: number; rows: DeliveryRow[]; limit: number; offset: number }>> {
  const { data, error } = await supabase.rpc('admin_list_notification_deliveries', {
    p_limit: limit,
    p_offset: offset,
    p_channel: channel,
    p_status: status
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const rows = Array.isArray(obj.rows) ? (obj.rows as Record<string, unknown>[]).map(asDeliveryRow) : []
  return {
    data: { total: num(obj.total), rows, limit: num(obj.limit) || limit, offset: num(obj.offset) || offset },
    error: null,
    errorCode: null
  }
}

/**
 * 527：失败重试——调 Edge Function dispatch-notification 的 retry 动作
 *（契约第 2 节 / 第 6 节：只对 status='failed' 的行重发，用该行存的标题 / 正文 / 链接
 * 快照重发同一渠道；其它状态返回 {retried:false}）。须管理员 JWT。
 */
export async function retryDelivery(deliveryId: number): Promise<RpcResult<RetryResult>> {
  const { data, error } = await supabase.functions.invoke('dispatch-notification', {
    body: { action: 'retry', delivery_id: deliveryId }
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: {
      retried: obj.retried === true,
      delivery_id: typeof obj.delivery_id === 'number' ? obj.delivery_id : deliveryId,
      channel: typeof obj.channel === 'string' ? obj.channel : undefined,
      status: typeof obj.status === 'string' ? obj.status : undefined,
      error_code: typeof obj.error_code === 'string' ? obj.error_code : null,
      reason: typeof obj.reason === 'string' ? obj.reason : undefined
    },
    error: null,
    errorCode: null
  }
}

/** 渠道中文名（契约第 1.1 节：站内信 / 邮件 / 微信 / QQ）。 */
export function channelNameZh(channel: string): string {
  switch (channel) {
    case 'in_app':
      return '站内信'
    case 'email':
      return '邮件'
    case 'wechat':
      return '微信'
    case 'qq':
      return 'QQ'
    default:
      return channel || '—'
  }
}

/** 发送状态中文（契约第 1.3 节：pending / sent / failed / skipped 四态）。 */
export function deliveryStatusLabel(status: string): string {
  switch (status) {
    case 'pending':
      return '待处理'
    case 'sent':
      return '已送达'
    case 'failed':
      return '失败'
    case 'skipped':
      return '已跳过'
    default:
      return status || '—'
  }
}

/** 失败 / 跳过原因中文（契约第 1.3 节 error_code）。 */
export function errorCodeLabel(code: string | null): string {
  if (!code) return '—'
  switch (code) {
    case 'no_email':
      return '成员未留邮箱'
    case 'not_configured':
      return '渠道未配置 webhook'
    case 'superseded':
      return '已被先成功的渠道顶掉'
    case 'webhook_network_error':
      return 'webhook 网络错误'
    default:
      if (code.startsWith('webhook_http_')) return `webhook 返回 ${code.slice('webhook_http_'.length)}`
      return code
  }
}
