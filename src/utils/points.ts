import { supabase } from '@/utils/supabase'

/**
 * 积分 / 徽章 / 等级（工单 #55 第 11 批，wo55-501~510）管理后台 RPC 与读表封装。
 *
 * 契约唯一依据：主站 qznb 仓 docs/wo55-big11-points-contract.md（后端 PR #1186，
 * 迁移 20261220160000_wo55_big11_points.sql 已落生产库）。
 * 不自拟 RPC 名、参数名、返回值形状或错误码；参数名逐字按契约核对过。
 *
 * 来源与许可证（契约实查结论）：规则照抄 qcod/laravel-gamify
 * （https://github.com/qcod/laravel-gamify，MIT——清单记的 GPL-3.0 是错的，
 * 以根 LICENSE.md 与 GitHub API 实查的 MIT 为准）；PHP 包无法原样跑在本站
 * TypeScript + Supabase 架构上，记账与徽章判定已由后端按原样逐行移植成 SQL，
 * 本仓只调 RPC / 读表，不抄上游代码。见 THIRD_PARTY_NOTICES.md。
 *
 * 读他人账本的口径（契约 第1.1节，实查后定）：没有“管理员读他人账本”的 RPC，
 * 不要编一个去调；管理员读他人账本走 point_ledger 表直读，RLS pl_sel 明确放行
 * “my_role() 为 admin / super_admin（PIN 已验证）可读全部”，本人读自己亦同。
 * 未完成二级 PIN 的管理员 my_role() 返回 member，表直读只能看到自己的行，
 * 此时本页只展示自己的账本并提示先完成 PIN 验证。等级与总分读 member_level
 * 视图（契约 第5.2节，前端直接查视图）。
 * 徽章改规则没有后端 RPC：本批只做展示与说明，不画改规则的按钮（不做假按钮）。
 *
 * 错误分流（契约 第2节 通则）：P0001 业务错误（not authenticated / forbidden /
 * invalid points / invalid ref_type / invalid limit / member not found）；
 * 42501 RLS 拒绝（未登录 / 非管理员 / 未完成二级 PIN）。
 */

export interface LedgerRow {
  id: number
  profile_id: string | null
  points: number
  reason: string
  ref_type: string | null
  ref_id: number | null
  actor_id: string | null
  created_at: string
}

export interface MemberLevel {
  profile_id: string
  total_points: number
  level: number
  level_name: string
}

export interface BadgeItem {
  id: string
  name: string
  icon: string
  description: string
  level: number
  rule: Record<string, unknown>
  unlocked: boolean
  unlocked_at: string | null
}

export interface MemberBadge {
  id: string
  name: string
  icon: string
  description: string
  level: number
  unlocked_at: string | null
}

export interface LeaderboardEntry {
  rank: number
  profile_id: string
  username: string | null
  display_name: string | null
  avatar_path: string | null
  total_points: number
  level: number
  level_name: string
}

export interface AwardResult {
  awarded: boolean
  profile_id: string
  points: number
  reason: string
  total_points: number | null
  newly_unlocked: Array<{ badge_id: string; name: string }>
  newly_removed: Array<{ badge_id: string; name: string }>
}

export interface MemberOption {
  id: string
  display_name: string | null
  username: string | null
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

function asLedgerRow(x: Record<string, unknown>): LedgerRow {
  return {
    id: num(x.id),
    profile_id: typeof x.profile_id === 'string' ? x.profile_id : null,
    points: num(x.points),
    reason: String(x.reason ?? ''),
    ref_type: typeof x.ref_type === 'string' ? x.ref_type : null,
    ref_id: typeof x.ref_id === 'number' ? x.ref_id : null,
    actor_id: typeof x.actor_id === 'string' ? x.actor_id : null,
    created_at: String(x.created_at ?? '')
  }
}

function asBadge(x: Record<string, unknown>): BadgeItem {
  const rule = x.rule
  return {
    id: String(x.id ?? ''),
    name: String(x.name ?? ''),
    icon: String(x.icon ?? ''),
    description: String(x.description ?? ''),
    level: num(x.level) || 1,
    rule: rule && typeof rule === 'object' ? (rule as Record<string, unknown>) : {},
    unlocked: x.unlocked === true,
    unlocked_at: typeof x.unlocked_at === 'string' ? x.unlocked_at : null
  }
}

function asMemberBadge(x: Record<string, unknown>): MemberBadge {
  return {
    id: String(x.id ?? ''),
    name: String(x.name ?? ''),
    icon: String(x.icon ?? ''),
    description: String(x.description ?? ''),
    level: num(x.level) || 1,
    unlocked_at: typeof x.unlocked_at === 'string' ? x.unlocked_at : null
  }
}

function asLeaderboardEntry(x: Record<string, unknown>): LeaderboardEntry {
  return {
    rank: num(x.rank),
    profile_id: String(x.profile_id ?? ''),
    username: typeof x.username === 'string' ? x.username : null,
    display_name: typeof x.display_name === 'string' ? x.display_name : null,
    avatar_path: typeof x.avatar_path === 'string' ? x.avatar_path : null,
    total_points: num(x.total_points),
    level: num(x.level) || 1,
    level_name: String(x.level_name ?? 'beginner')
  }
}

/** 509：读自己的账本 + 总分（只能读自己，limit 1..100，offset >= 0）。 */
export async function getMyLedger(
  limit = 20,
  offset = 0
): Promise<RpcResult<{ profile_id: string; total_points: number; rows: LedgerRow[] }>> {
  const { data, error } = await supabase.rpc('get_my_ledger', { p_limit: limit, p_offset: offset })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const rows = Array.isArray(obj.rows) ? (obj.rows as Record<string, unknown>[]).map(asLedgerRow) : []
  return {
    data: {
      profile_id: String(obj.profile_id ?? ''),
      total_points: num(obj.total_points),
      rows
    },
    error: null,
    errorCode: null
  }
}

/**
 * 管理员读某成员账本：没有现成 RPC，走 point_ledger 表直读（RLS pl_sel：
 * admin / super_admin（PIN 已验证）可读全部）。未完成 PIN 的管理员只能看到自己的行，
 * 调用方据 my_role() 决定是否展示他人账本。
 */
export async function listLedgerForMember(
  profileId: string,
  limit = 20,
  offset = 0
): Promise<RpcResult<{ rows: LedgerRow[]; total: number }>> {
  const { data, error, count } = await supabase
    .from('point_ledger')
    .select('id, profile_id, points, reason, ref_type, ref_id, actor_id, created_at', { count: 'exact' })
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + limit - 1)
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return {
    data: {
      rows: ((data ?? []) as Record<string, unknown>[]).map(asLedgerRow),
      total: count ?? 0
    },
    error: null,
    errorCode: null
  }
}

/** 505：读某成员等级与总分（member_level 视图，前端直接查视图）。 */
export async function getMemberLevel(profileId: string): Promise<RpcResult<MemberLevel>> {
  const { data, error } = await supabase
    .from('member_level')
    .select('profile_id, total_points, level, level_name')
    .eq('profile_id', profileId)
    .maybeSingle()
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  if (!data) {
    return { data: { profile_id: profileId, total_points: 0, level: 1, level_name: 'beginner' }, error: null, errorCode: null }
  }
  const row = data as Record<string, unknown>
  return {
    data: {
      profile_id: String(row.profile_id ?? profileId),
      total_points: num(row.total_points),
      level: num(row.level) || 1,
      level_name: String(row.level_name ?? 'beginner')
    },
    error: null,
    errorCode: null
  }
}

/** 509：全部徽章 + 本人解锁状态。 */
export async function listBadges(): Promise<RpcResult<BadgeItem[]>> {
  const { data, error } = await supabase.rpc('list_badges')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const badges = Array.isArray(obj.badges) ? (obj.badges as Record<string, unknown>[]).map(asBadge) : []
  return { data: badges, error: null, errorCode: null }
}

/** 509：读某成员已解锁的徽章（徽章公开，登录成员可读任何人）。 */
export async function getMemberBadges(profileId: string): Promise<RpcResult<MemberBadge[]>> {
  const { data, error } = await supabase.rpc('get_member_badges', { p_profile_id: profileId })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const badges = Array.isArray(obj.badges)
    ? (obj.badges as Record<string, unknown>[]).map(asMemberBadge)
    : []
  return { data: badges, error: null, errorCode: null }
}

/** 510：排行榜（只含累计积分 > 0 的成员）。 */
export async function getPointsLeaderboard(limit = 20): Promise<RpcResult<LeaderboardEntry[]>> {
  const { data, error } = await supabase.rpc('get_points_leaderboard', { p_limit: limit })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const list = Array.isArray(obj.leaderboard)
    ? (obj.leaderboard as Record<string, unknown>[]).map(asLeaderboardEntry)
    : []
  return { data: list, error: null, errorCode: null }
}

/**
 * 504：手动发分 / 扣分（仅超管，my_role() 含二级 PIN 门）。
 * p_points 非 0 且在 [-10000, 10000] 内；reason 恒为 manual。
 */
export async function awardPoints(
  profileId: string,
  points: number,
  refType: 'post' | 'event' | null,
  refId: number | null
): Promise<RpcResult<AwardResult>> {
  const { data, error } = await supabase.rpc('award_points', {
    p_profile_id: profileId,
    p_points: points,
    p_ref_type: refType,
    p_ref_id: refId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const pickBadges = (v: unknown): Array<{ badge_id: string; name: string }> =>
    Array.isArray(v)
      ? (v as Record<string, unknown>[]).map((b) => ({
          badge_id: String(b.badge_id ?? ''),
          name: String(b.name ?? '')
        }))
      : []
  return {
    data: {
      awarded: obj.awarded === true,
      profile_id: String(obj.profile_id ?? profileId),
      points: num(obj.points),
      reason: String(obj.reason ?? 'manual'),
      total_points: typeof obj.total_points === 'number' ? obj.total_points : null,
      newly_unlocked: pickBadges(obj.newly_unlocked),
      newly_removed: pickBadges(obj.newly_removed)
    },
    error: null,
    errorCode: null
  }
}

/** 508：手动重算自己的徽章（补算用，只对调用者本人）。 */
export async function recheckMyBadges(): Promise<
  RpcResult<{ newly_unlocked: Array<{ badge_id: string; name: string }>; newly_removed: Array<{ badge_id: string; name: string }> }>
> {
  const { data, error } = await supabase.rpc('recheck_my_badges')
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const pickBadges = (v: unknown): Array<{ badge_id: string; name: string }> =>
    Array.isArray(v)
      ? (v as Record<string, unknown>[]).map((b) => ({
          badge_id: String(b.badge_id ?? ''),
          name: String(b.name ?? '')
        }))
      : []
  return {
    data: { newly_unlocked: pickBadges(obj.newly_unlocked), newly_removed: pickBadges(obj.newly_removed) },
    error: null,
    errorCode: null
  }
}

/** 已入班成员选择器（与沟通中心 / 群管理同款口径）。 */
export async function listMemberOptions(): Promise<MemberOption[]> {
  const { data } = await supabase
    .from('profiles')
    .select('id, display_name, username')
    .eq('joined', true)
    .in('role', ['member', 'admin', 'super_admin'])
    .order('created_at', { ascending: false })
    .limit(1000)
  return ((data ?? []) as MemberOption[]) ?? []
}

/** 记账原因中文（契约 第4节 分值表：发动态 +20、被点赞 +10、活动签到 +10、手动超管指定）。 */
export function reasonLabel(reason: string): string {
  switch (reason) {
    case 'post_published':
      return '发动态（+20）'
    case 'post_liked':
      return '被点赞（+10）'
    case 'event_checkin':
      return '活动签到（+10）'
    case 'manual':
      return '手动发分'
    default:
      return reason || '—'
  }
}

/** 徽章规则 JSON 转中文说明（契约 第5.1节：kind + op + min）。 */
export function ruleText(rule: Record<string, unknown>): string {
  const kind = String(rule.kind ?? '')
  const op = String(rule.op ?? '>=')
  const min = num(rule.min)
  const opZh = op === '=' ? '恰好等于' : op === '>=' ? '达到' : op
  switch (kind) {
    case 'total_points':
      return `累计积分${opZh} ${min}`
    case 'post_count':
      return `发动态数${opZh} ${min} 条`
    case 'like_count':
      return `被点赞数${opZh} ${min} 次`
    case 'checkin_count':
      return `活动签到次数${opZh} ${min} 次`
    default:
      return `未知规则（${JSON.stringify(rule)}）`
  }
}

/** 徽章中文显示名（仅前端展示建议，契约 第5.1节；不存库）。 */
export function badgeZhName(name: string): string | null {
  if (name === 'First Contribution') return '初露锋芒'
  if (name === 'First Thousand Points') return '千分达成'
  return null
}

/** 等级名中文（契约 第5.2节：badge_levels 分段，成员等级 = 已解锁徽章最高 level）。 */
export function levelNameZh(levelName: string): string {
  switch (levelName) {
    case 'beginner':
      return '初级'
    case 'intermediate':
      return '中级'
    case 'advanced':
      return '高级'
    default:
      return levelName || '—'
  }
}

/** 总分格式化（契约 第5.2节 short_number：1000+ 显示 1K+、1000000+ 显示 1M+）。 */
export function shortNumber(n: number): string {
  if (n >= 1000000000) return `${Math.floor(n / 1000000000)}B+`
  if (n >= 1000000) return `${Math.floor(n / 1000000)}M+`
  if (n >= 1000) return `${Math.floor(n / 1000)}K+`
  return String(n)
}
