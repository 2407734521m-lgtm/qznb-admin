import { supabase } from './supabase'

/**
 * 工作台真实数据查询（口径与主站 src/pages/admin/Overview.tsx 一致）。
 * 所有函数只读；失败时返回 null / 抛出，由调用方展示“读取失败，点刷新重试”。
 */

/** 相对时间文案（刚刚 / N 分钟前 / N 小时前 / N 天前，30 天以上显示日期）。 */
export function timeAgo(s: string): string {
  const d = (Date.now() - new Date(s).getTime()) / 1000
  if (d < 60) return '刚刚'
  if (d < 3600) return `${Math.floor(d / 60)} 分钟前`
  if (d < 86400) return `${Math.floor(d / 3600)} 小时前`
  if (d < 86400 * 30) return `${Math.floor(d / 86400)} 天前`
  return new Date(s).toLocaleDateString()
}

/** 把 created_at 列表按天分桶（近 days 天，每天一个数）。 */
export function bucketDays(rows: { created_at: string }[], days: number): number[] {
  const buckets: number[] = Array(days).fill(0)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (days - 1))
  rows.forEach((r) => {
    const d = new Date(r.created_at)
    d.setHours(0, 0, 0, 0)
    const i = Math.round((d.getTime() - start.getTime()) / 864e5)
    if (i >= 0 && i < days) buckets[i]++
  })
  return buckets
}

export function bucket30(rows: { created_at: string }[]): number[] {
  return bucketDays(rows, 30)
}

/** 近 30 天每天的 M-D 标签（与分桶下标一一对应）。 */
export function last30DayLabels(): string[] {
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (29 - i))
    return `${d.getMonth() + 1}-${d.getDate()}`
  })
}

export interface TodoCounts {
  love: number
  song: number
  game: number
  report: number
  feedback: number
}

/** 待办中心：五个待处理队列的计数（与 Overview.tsx TodoCenter 同口径）。 */
export async function loadTodoCounts(): Promise<TodoCounts> {
  const res = await Promise.all([
    supabase.from('love_wall_posts').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('song_posts').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('game_profiles').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('feedbacks').select('id', { count: 'exact', head: true }).eq('status', 'open')
  ])
  if (res.some((r) => r.error)) throw new Error('待办计数读取失败')
  return {
    love: res[0].count ?? 0,
    song: res[1].count ?? 0,
    game: res[2].count ?? 0,
    report: res[3].count ?? 0,
    feedback: res[4].count ?? 0
  }
}

export interface MemberStats {
  members: number
  posts: number
  dailyPosts: number
  photos: number
  comments: number
  new7: number
  new30: number
  dailyNew: number[]
  cumulative: number[]
  dbOk: boolean
  dbMs: number
}

/** 核心计数 + 30 天每日新增成员桶 + 累计曲线 + 数据库 ping（Overview.tsx 同口径）。 */
export async function loadMemberStats(): Promise<MemberStats> {
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString()
  const week = new Date(Date.now() - 7 * 864e5).toISOString()
  const [m, p, pd, ph, c, pr, new7] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('posts').select('id', { count: 'exact', head: true }).eq('section', 'feed').is('deleted_at', null),
    supabase.from('posts').select('id', { count: 'exact', head: true }).eq('section', 'daily').is('deleted_at', null),
    supabase.from('album_photos').select('id', { count: 'exact', head: true }),
    supabase.from('comments').select('id', { count: 'exact', head: true }).is('deleted_at', null),
    supabase.from('profiles').select('created_at').gte('created_at', since30),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', week)
  ])
  if ([m, p, pd, ph, c, pr, new7].some((r) => r.error)) {
    throw new Error('核心统计读取失败，请检查权限或网络后重试。')
  }
  const dailyNew = bucket30((pr.data ?? []) as { created_at: string }[])
  const t0 = Date.now()
  const { error: pingErr } = await supabase.from('profiles').select('id', { head: true }).limit(1)
  let acc = (m.count ?? 0) - dailyNew.reduce((a, b) => a + b, 0)
  const cumulative = dailyNew.map((v) => (acc += v))
  return {
    members: m.count ?? 0,
    posts: p.count ?? 0,
    dailyPosts: pd.count ?? 0,
    photos: ph.count ?? 0,
    comments: c.count ?? 0,
    new7: new7.count ?? 0,
    new30: dailyNew.reduce((a, b) => a + b, 0),
    dailyNew,
    cumulative,
    dbOk: !pingErr,
    dbMs: Date.now() - t0
  }
}

export interface RecentMember {
  id: string
  display_name: string | null
  username: string | null
  created_at: string
}

/** 最近 5 名成员。 */
export async function loadRecentMembers(): Promise<RecentMember[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, username, created_at')
    .order('created_at', { ascending: false })
    .limit(5)
  if (error) throw error
  return (data ?? []) as RecentMember[]
}

export interface AuditLog {
  id: string
  action: string
  created_at: string
}

/** 最近 5 条管理审计记录。 */
export async function loadRecentLogs(): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('admin_audit_logs')
    .select('id, action, created_at')
    .order('created_at', { ascending: false })
    .limit(5)
  if (error) throw error
  return (data ?? []) as AuditLog[]
}

export interface PresenceSummary {
  online: number
  active: number
  sampledAt: string
}

/** 在线/活跃统计（admin_presence_summary RPC；Realtime 不可用时的备用口径）。 */
export async function loadPresenceSummary(): Promise<PresenceSummary | null> {
  const { data, error } = await supabase.rpc('admin_presence_summary')
  if (error || !data || typeof data !== 'object') return null
  const summary = data as Record<string, unknown>
  return {
    online: typeof summary.online_count === 'number' ? summary.online_count : 0,
    active: typeof summary.active_count === 'number' ? summary.active_count : 0,
    sampledAt: typeof summary.sampled_at === 'string' ? summary.sampled_at : new Date().toISOString()
  }
}

export interface ClientStats {
  total: number
  app: number
  web: number
  admin: number
  unknown: number
  versions: { kind: string; version: string; count: number }[]
}

/** 客户端构成（admin_client_stats RPC）。 */
export async function loadClientStats(): Promise<ClientStats> {
  const { data, error } = await supabase.rpc('admin_client_stats')
  if (error || !data) throw new Error('客户端统计读取失败')
  return data as ClientStats
}

/** 写管理员审计日志（log_admin_action RPC），失败只记 warn，不阻塞流程。 */
export async function logAdminAction(action: string, detail: unknown): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('log_admin_action', {
      p_action: action,
      p_detail: JSON.stringify(detail)
    })
    if (error) {
      console.warn('管理员审计日志写入失败：', error.message)
      return false
    }
    return true
  } catch (error) {
    console.warn('管理员审计日志写入失败：', error instanceof Error ? error.message : 'unknown error')
    return false
  }
}
