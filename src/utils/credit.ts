import { supabase } from '@/utils/supabase'

/**
 * 成员信用分 / 信任等级（工单 #55 第 12 批，wo55-511~519）管理后台 RPC 封装。
 *
 * 契约唯一依据：主站 qznb 仓 docs/wo55-big12-credit-contract.md（后端 PR #1188，
 * 迁移 20261220170000_wo55_big12_credit.sql 已落生产库）。
 * 不自拟 RPC 名、参数名、返回值形状或错误码；参数名逐字按契约核对过。
 *
 * 来源与许可证（契约实查结论）：信任等级 0~4 模型、新人沙盒、举报扣分、
 * 每日回分、低于阈值自动限制、申诉通道照抄 discourse/discourse
 * （https://github.com/discourse/discourse，GPL-2.0，仓库根 LICENSE.txt
 * 与 GitHub API 的 license 字段均为 GPL-2.0；清单记的 GPL-2.0 与实查一致）。
 * Discourse 是 Ruby on Rails + Ember 栈，无法原样跑在本站 TypeScript +
 * Supabase 架构上，模型已由后端按原样逐行移植成 SQL，本仓只调 RPC / 读表，
 * 不抄上游代码。见 THIRD_PARTY_NOTICES.md。
 *
 * 分数与阈值是本站适配层（契约 第3节，数值只进 credit_settings 配置表、不进代码）：
 * 初始分 100；举报成立 -10；禁言 -15；每日回分 +2（须连续 7 天无违规）；
 * 限制 <60 自动限制；恢复 >=70 自动解除；新人沙盒 7 天；举报权重按等级 1/2/3/5/8。
 *
 * 读他人信用分走 get_member_credit（管理员可读他人，契约 第8.2节）；
 * 改信用配置数值没有后端 RPC（契约 第8.1节），本页只展示 credit_settings 的读值，
 * 不画改配置的按钮（不做假按钮）。
 *
 * 错误分流（契约 第4节 通则）：42501 未登录 / 权限不足 / 未完成二级 PIN；
 * 22023 参数非法 / 成员不存在。
 */

export interface CreditListRow {
  profile_id: string
  username: string | null
  display_name: string | null
  avatar_path: string | null
  score: number
  level: number
  last_violation_at: string | null
  restricted: boolean
}

export interface CreditEventItem {
  id: number | null
  event_type: string
  points: number
  ref_type: string | null
  ref_id: string | null
  reason: string | null
  created_at: string
}

export interface MemberCredit {
  profile_id: string
  username: string | null
  display_name: string | null
  avatar_path: string | null
  score: number
  level: number
  level_name: string
  manual_level: number | null
  last_violation_at: string | null
  consecutive_clean_days: number
  report_weight: number
  allows: { post_image: boolean; post_link: boolean }
  history: CreditEventItem[]
  recent_events: CreditEventItem[]
}

export interface CreditSetting {
  key: string
  value: number
  note: string
}

export interface AdjustResult {
  applied: boolean
  profile_id: string
  event_id: number | null
  score: number
  level: number
  level_name: string
  restricted: boolean
  reason?: string
}

export interface SetLevelResult {
  profile_id: string
  level: number
  level_name: string
  manual_level: number | null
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

function asCreditListRow(x: Record<string, unknown>): CreditListRow {
  return {
    profile_id: String(x.profile_id ?? ''),
    username: typeof x.username === 'string' ? x.username : null,
    display_name: typeof x.display_name === 'string' ? x.display_name : null,
    avatar_path: typeof x.avatar_path === 'string' ? x.avatar_path : null,
    score: num(x.score),
    level: num(x.level),
    last_violation_at: typeof x.last_violation_at === 'string' ? x.last_violation_at : null,
    restricted: x.restricted === true
  }
}

function asCreditEvent(x: Record<string, unknown>): CreditEventItem {
  return {
    id: typeof x.id === 'number' ? x.id : null,
    event_type: String(x.event_type ?? ''),
    points: num(x.points),
    ref_type: typeof x.ref_type === 'string' ? x.ref_type : null,
    ref_id: typeof x.ref_id === 'string' ? x.ref_id : x.ref_id != null ? String(x.ref_id) : null,
    reason: typeof x.reason === 'string' ? x.reason : null,
    created_at: String(x.created_at ?? '')
  }
}

function asMemberCredit(x: Record<string, unknown>): MemberCredit {
  const allows = (x.allows ?? {}) as Record<string, unknown>
  const history = Array.isArray(x.history) ? (x.history as Record<string, unknown>[]).map(asCreditEvent) : []
  const recent = Array.isArray(x.recent_events)
    ? (x.recent_events as Record<string, unknown>[]).map(asCreditEvent)
    : []
  return {
    profile_id: String(x.profile_id ?? ''),
    username: typeof x.username === 'string' ? x.username : null,
    display_name: typeof x.display_name === 'string' ? x.display_name : null,
    avatar_path: typeof x.avatar_path === 'string' ? x.avatar_path : null,
    score: num(x.score),
    level: num(x.level),
    level_name: String(x.level_name ?? ''),
    manual_level: typeof x.manual_level === 'number' ? x.manual_level : null,
    last_violation_at: typeof x.last_violation_at === 'string' ? x.last_violation_at : null,
    consecutive_clean_days: num(x.consecutive_clean_days),
    report_weight: num(x.report_weight),
    allows: { post_image: allows.post_image === true, post_link: allows.post_link === true },
    history,
    recent_events: recent
  }
}

/** 517：信用分列表（admin / super_admin，按 score ASC，风险高到低）。 */
export async function adminListCredit(
  limit = 50,
  offset = 0
): Promise<RpcResult<{ total: number; rows: CreditListRow[]; limit: number; offset: number }>> {
  const { data, error } = await supabase.rpc('admin_list_credit', { p_limit: limit, p_offset: offset })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const rows = Array.isArray(obj.rows) ? (obj.rows as Record<string, unknown>[]).map(asCreditListRow) : []
  return {
    data: { total: num(obj.total), rows, limit: num(obj.limit) || limit, offset: num(obj.offset) || offset },
    error: null,
    errorCode: null
  }
}

/** 516：读某成员信用分与变动明细（本人或 admin / super_admin，否则 42501）。 */
export async function getMemberCredit(profileId: string): Promise<RpcResult<MemberCredit>> {
  const { data, error } = await supabase.rpc('get_member_credit', { p_profile_id: profileId })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: asMemberCredit((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/**
 * 517：手动调分（仅超管，my_role() 含二级 PIN 门）。
 * p_points [-100, 100] 非 0；p_reason 8~500 字必填（太短后端报 22023）。
 */
export async function adminAdjustCredit(
  profileId: string,
  points: number,
  reason: string
): Promise<RpcResult<AdjustResult>> {
  const { data, error } = await supabase.rpc('admin_adjust_credit', {
    p_profile_id: profileId,
    p_points: points,
    p_reason: reason
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: {
      applied: obj.applied === true,
      profile_id: String(obj.profile_id ?? profileId),
      event_id: typeof obj.event_id === 'number' ? obj.event_id : null,
      score: num(obj.score),
      level: num(obj.level),
      level_name: String(obj.level_name ?? ''),
      restricted: obj.restricted === true,
      reason: typeof obj.reason === 'string' ? obj.reason : undefined
    },
    error: null,
    errorCode: null
  }
}

/**
 * 517：手动锁定等级（仅超管）。p_level 0~4 或 NULL（NULL = 解锁、恢复自动定级）；
 * 4 级（领袖）只走这里锁定，不自动晋升。
 */
export async function adminSetCreditLevel(
  profileId: string,
  level: number | null
): Promise<RpcResult<SetLevelResult>> {
  const { data, error } = await supabase.rpc('admin_set_credit_level', {
    p_profile_id: profileId,
    p_level: level
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: {
      profile_id: String(obj.profile_id ?? profileId),
      level: num(obj.level),
      level_name: String(obj.level_name ?? ''),
      manual_level: typeof obj.manual_level === 'number' ? obj.manual_level : null
    },
    error: null,
    errorCode: null
  }
}

/** 信用配置读值（契约 第8.1节：改数值无 RPC，只展示；RLS cs_sel 放行登录成员只读）。 */
export async function listCreditSettings(): Promise<RpcResult<CreditSetting[]>> {
  const { data, error } = await supabase
    .from('credit_settings')
    .select('key, value, note')
    .order('key', { ascending: true })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const rows = ((data ?? []) as Record<string, unknown>[]).map((x) => ({
    key: String(x.key ?? ''),
    value: num(x.value),
    note: String(x.note ?? '')
  }))
  return { data: rows, error: null, errorCode: null }
}

/** 等级名中文（契约 第2节：0 新手 / 1 初级 / 2 成员 / 3 活跃 / 4 领袖）。 */
export function levelNameZh(level: number): string {
  switch (level) {
    case 0:
      return '新手'
    case 1:
      return '初级'
    case 2:
      return '成员'
    case 3:
      return '活跃'
    case 4:
      return '领袖'
    default:
      return `Lv${level}`
  }
}

/** 事件类型中文（契约 第1.3节：report_upheld / mute / manual_adjust / daily_recovery）。 */
export function eventTypeLabel(eventType: string): string {
  switch (eventType) {
    case 'report_upheld':
      return '举报成立'
    case 'mute':
      return '禁言'
    case 'manual_adjust':
      return '手动调分'
    case 'daily_recovery':
      return '每日回分'
    default:
      return eventType || '—'
  }
}

/** 配置键中文（契约 第3节；改数值只改配置行，不改代码）。 */
export function settingKeyLabel(key: string): string {
  switch (key) {
    case 'initial_score':
      return '新成员初始信用分'
    case 'report_upheld_points':
      return '举报成立扣分'
    case 'mute_points':
      return '禁言扣分'
    case 'daily_recovery_points':
      return '每日回分加分'
    case 'daily_recovery_clean_days':
      return '回分要求连续无违规天数'
    case 'restrict_threshold':
      return '自动限制阈值（分数低于此值）'
    case 'restore_threshold':
      return '自动解除阈值（分数达到此值）'
    case 'new_user_days':
      return '新人沙盒天数'
    case 'report_weight_0':
      return '举报权重（0 级）'
    case 'report_weight_1':
      return '举报权重（1 级）'
    case 'report_weight_2':
      return '举报权重（2 级）'
    case 'report_weight_3':
      return '举报权重（3 级）'
    case 'report_weight_4':
      return '举报权重（4 级）'
    default:
      return key
  }
}
