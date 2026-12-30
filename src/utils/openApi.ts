import { supabase } from '@/utils/supabase'
import { rpcErrCode, rpcErrMsg, type RpcResult } from '@/utils/webhookSubscriptions'

/**
 * 开放 API / API Key 管理（工单 #55 第 15 批，wo55-538~546）管理后台 RPC 封装。
 *
 * 契约依据：后端契约 docs/wo55-big15-openapi-contract.md（qznb 主仓，
 * 后端 PR 待合并，迁移 20261231020000_wo55_big15_openapi_recycle）。
 * 6 个 RPC 的参数名已按迁移 SQL 逐字核对：消费者新建 p_name / p_purpose；
 * 发 Key p_consumer_id / p_scopes / p_per_minute_limit / p_expires_at；
 * 列表 p_consumer_id；吊销 p_key_id；用量 p_key_id / p_days。
 * - 权限范围：posts.read（公开动态列表）、members.stats（成员统计），
 *   先开放只读类这两项（543），不开放写接口。
 * - Key 明文只在发 Key 那一次返回（本文件只把它透传给创建成功页的内存
 *   state，不写文件、不留存）；库里只存 SHA-256 哈希，列表里只有前缀与指纹。
 * - 限流：每分钟限额取 Key 的 per_minute_limit，超限验签回 429（546）；
 *   用量按 Key、按天汇总，429 次数单列（544）。
 * 不自拟 RPC 名、参数名、返回值形状或错误码。
 * 返回值做防御式解析（兼容几种常见键名）。
 *
 * 来源与许可证（任务书指定，直接抄模型）：Kong 的 key-auth + rate-limiting
 * 插件模型——Consumer（消费者）+ key-auth credential（一行 = 一个 Key）+
 * rate-limiting（per-consumer 限额、超限 429）。照抄 Kong/kong
 * （https://github.com/Kong/kong，Apache-2.0，2026-12-31 实查）。
 * Kong 是 OpenResty/Nginx 网关 + Lua 插件，无法原样跑在本站 Supabase
 * 架构上，模型已由后端按原样逐行移植成 SQL + Edge Function public-api，
 * 本仓只调 RPC，不抄上游代码。见 THIRD_PARTY_NOTICES.md。
 *
 * 权限（后端契约 §5）：消费者的新建 / 列表、Key 的发放 / 列表 / 吊销、
 * 用量统计只许超管；前端按 my_role() 置灰（见 index.vue），后端再校验一次。
 *
 * 错误分流（与第 14 批同通则）：42501 未登录 / 权限不足 / 未完成二级 PIN；
 * 22023 参数非法。
 */

export const API_KEY_SCOPES = ['posts.read', 'members.stats'] as const

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number]

export interface ApiConsumerRow {
  id: number
  name: string
  purpose: string
  key_count: number
  created_by: string | null
  created_at: string | null
  updated_at: string | null
}

export interface ApiKeyRow {
  id: number
  consumer_id: number
  key_prefix: string
  key_fingerprint: string
  scopes: string[]
  per_minute_limit: number
  expires_at: string | null
  revoked_at: string | null
  created_by: string | null
  created_at: string | null
  updated_at: string | null
}

export interface IssueApiKeyResult {
  key: ApiKeyRow
  /** 发 Key 时只返回一次的 Key 明文；调用方只放进内存 state 展示一次，绝不留存。 */
  secret: string | null
}

export interface ApiKeyUsageRow {
  day: string
  key_id: number
  endpoint: string
  calls: number
  ok: number
  rate_limited: number
}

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

function asConsumerRow(x: Record<string, unknown>): ApiConsumerRow {
  return {
    id: num(x.id),
    name: str(x.name),
    purpose: str(x.purpose),
    key_count: num(x.key_count),
    created_by: typeof x.created_by === 'string' ? x.created_by : null,
    created_at: typeof x.created_at === 'string' ? x.created_at : null,
    updated_at: typeof x.updated_at === 'string' ? x.updated_at : null
  }
}

function asApiKeyRow(x: Record<string, unknown>): ApiKeyRow {
  return {
    id: num(x.id),
    consumer_id: num(x.consumer_id),
    key_prefix: str(x.key_prefix),
    key_fingerprint: str(x.key_fingerprint),
    scopes: asStringArray(x.scopes),
    per_minute_limit: num(x.per_minute_limit),
    expires_at: typeof x.expires_at === 'string' ? x.expires_at : null,
    revoked_at: typeof x.revoked_at === 'string' ? x.revoked_at : null,
    created_by: typeof x.created_by === 'string' ? x.created_by : null,
    created_at: typeof x.created_at === 'string' ? x.created_at : null,
    updated_at: typeof x.updated_at === 'string' ? x.updated_at : null
  }
}

function asUsageRow(x: Record<string, unknown>): ApiKeyUsageRow {
  return {
    day: str(x.day),
    key_id: num(x.key_id),
    endpoint: str(x.endpoint),
    calls: num(x.calls),
    ok: num(x.ok),
    rate_limited: num(x.rate_limited)
  }
}

/** 538：消费者列表（仅超管；附每个消费者的 Key 数）。 */
export async function adminListApiConsumers(): Promise<RpcResult<ApiConsumerRow[]>> {
  const { data, error } = await supabase.rpc('admin_list_api_consumers')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asConsumerRow) : []
  return { data: rows, error: null, errorCode: null }
}

/** 538：新建消费者（仅超管）。 */
export async function adminCreateApiConsumer(
  name: string,
  purpose = ''
): Promise<RpcResult<ApiConsumerRow>> {
  const { data, error } = await supabase.rpc('admin_create_api_consumer', {
    p_name: name,
    p_purpose: purpose
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: asConsumerRow((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/** 542：Key 列表（仅超管；不含明文、不含完整哈希，只有前缀与指纹）。 */
export async function adminListApiKeys(
  consumerId: number | null = null
): Promise<RpcResult<ApiKeyRow[]>> {
  const { data, error } = await supabase.rpc('admin_list_api_keys', {
    p_consumer_id: consumerId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asApiKeyRow) : []
  return { data: rows, error: null, errorCode: null }
}

/**
 * 542 / 543：发 Key。Key 明文只返回一次，调用方只放内存展示，绝不写文件、
 * 不留存、不记日志。expiresAt 传 ISO 字符串或 null（不过期）。
 */
export async function adminIssueApiKey(
  consumerId: number,
  scopes: string[],
  perMinuteLimit = 60,
  expiresAt: string | null = null
): Promise<RpcResult<IssueApiKeyResult>> {
  const { data, error } = await supabase.rpc('admin_issue_api_key', {
    p_consumer_id: consumerId,
    p_scopes: scopes,
    p_per_minute_limit: perMinuteLimit,
    p_expires_at: expiresAt
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const secret =
    typeof obj.key === 'string'
      ? obj.key
      : typeof obj.secret === 'string'
        ? obj.secret
        : typeof obj.api_key === 'string'
          ? obj.api_key
          : null
  return { data: { key: asApiKeyRow(obj), secret }, error: null, errorCode: null }
}

/** 545：吊销（仅超管；吊销立即生效）。 */
export async function adminRevokeApiKey(keyId: number): Promise<RpcResult<{ id: number; revoked_at: string | null }>> {
  const { data, error } = await supabase.rpc('admin_revoke_api_key', {
    p_key_id: keyId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: {
      id: num(obj.id) || keyId,
      revoked_at: typeof obj.revoked_at === 'string' ? obj.revoked_at : null
    },
    error: null,
    errorCode: null
  }
}

/** 544：用量统计（仅超管；按 Key、按天汇总；429 次数单列）。 */
export async function adminListApiKeyUsage(
  keyId: number | null = null,
  days = 7
): Promise<RpcResult<ApiKeyUsageRow[]>> {
  const { data, error } = await supabase.rpc('admin_list_api_key_usage', {
    p_key_id: keyId,
    p_days: days
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = Array.isArray(data) ? (data as Record<string, unknown>[]).map(asUsageRow) : []
  return { data: rows, error: null, errorCode: null }
}

/** 权限范围中文（契约范围集合，先开放只读类两项）。 */
export function apiScopeNameZh(scope: string): string {
  switch (scope) {
    case 'posts.read':
      return '公开动态列表'
    case 'members.stats':
      return '成员统计'
    default:
      return scope || '—'
  }
}

/** 验签 Edge Function public-api 的公开地址（部署后填入，供调用方复制）。 */
export function publicApiBaseUrl(): string {
  const url = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SUPABASE_URL
  if (typeof url === 'string' && url) return `${url.replace(/\/$/, '')}/functions/v1/public-api`
  return ''
}
