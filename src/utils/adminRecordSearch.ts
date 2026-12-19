/**
 * 跨页签全局搜索「记录搜索引擎」（工单 #55 新后台第 2 批，编号 353~370）。
 *
 * 第 3 批（wo55-371/376）补充：最近搜索词条带搜索时间（供导出历史 CSV）、
 * searchAdminRecords 支持 opts.recentDays（只搜最近 N 天）、CSV 导出工具函数。
 *
 * 只做数据层：按 16 类记录分类查表/RPC、映射成统一的 RecordSearchHit。
 * 防抖 260ms 与 UI（命令面板）在 W2 的 art-global-search/index.vue 里做，
 * 本文件不含任何 UI、不弹原生弹窗。
 *
 * 口径与旧后台 AdminWorkspace.tsx 的搜索 useEffect 一致：
 * - 查询词 trim 后不足 2 字不搜；清洗用 value.replace(/[%_\\,()]/g, ' ').trim()
 * - 每类最多 4 条（opts.limitPerKind 可改）；禁用分类不发请求
 * - 招聘 / 问答 / 审批三类与工单记录只在超管时查，非超管给空结果不报错
 * - 表直读失败（RLS 拦住等）时该类给空结果、不抛错、不影响其他类
 * - label 截断 56 字
 *
 * isSuper 判定照搬 reviewCenter/index.vue：supabase.rpc('my_role') 返回
 * 'super_admin' 时为超管，由调用方（W2）传入，本文件只消费布尔值。
 */
import { supabase } from './supabase'

export interface AdminSearchScope {
  key: string
  label: string
}

export const SEARCH_SCOPES: readonly AdminSearchScope[] = [
  { key: 'members', label: '成员记录' },
  { key: 'posts', label: '动态记录' },
  { key: 'feedbacks', label: '反馈记录' },
  { key: 'events', label: '活动记录' },
  { key: 'workOrders', label: '工单记录' },
  { key: 'love', label: '表白记录' },
  { key: 'song', label: '歌声记录' },
  { key: 'reports', label: '举报记录' },
  { key: 'board', label: '公告记录' },
  { key: 'invite', label: '邀请码记录' },
  { key: 'game', label: '段位记录' },
  { key: 'logs', label: '日志记录' },
  { key: 'musicDownloads', label: '音乐下载记录' },
  { key: 'recruit', label: '招聘记录' },
  { key: 'quiz', label: '问答记录' },
  { key: 'approvals', label: '审批记录' }
]

export interface RecordSearchHit {
  id: string
  label: string
  group: string
  description: string
  kind: string
  tabRoute: string
  memberQuery?: string
  createdAt?: string | null
}

export interface RecordSearchOptions {
  limitPerKind?: number
  /** wo55-376：只返回 created_at 在最近 N 天内的记录（不传则不过滤）。 */
  recentDays?: number
}

/** 清洗查询词：去掉 PostgREST ilike 通配符/转义字符，避免注入式通配。 */
export function sanitizeSearchKeyword(raw: string): string {
  return raw.replace(/[%_\\,()]/g, ' ').trim()
}

const LABEL_MAX = 56

function truncateLabel(value: string | null | undefined, fallback: string): string {
  return (value || fallback).slice(0, LABEL_MAX)
}

// tabRoute 必须是路由表（src/router/modules/admin.ts）里真实存在的页签路由。
const TAB_ROUTES: Record<string, string> = {
  members: '/admin/members/accounts',
  posts: '/admin/pending/moderate',
  feedbacks: '/admin/pending/feedback',
  events: '/admin/content/events',
  workOrders: '/admin/messaging/zhiOrders',
  love: '/admin/pending/loveWall',
  song: '/admin/pending/songWall',
  reports: '/admin/pending/moderate',
  board: '/admin/content/board',
  invite: '/admin/members/invite',
  game: '/admin/pending/game',
  logs: '/admin/system/logs',
  musicDownloads: '/admin/content/musicDownloads',
  recruit: '/admin/content/recruit',
  quiz: '/admin/messaging/coupleQuiz',
  approvals: '/admin/pending/approvals'
}

interface ProfileRow {
  id: string
  display_name: string | null
  username: string | null
  role: string | null
  created_at: string
}
interface PostRow {
  id: string
  content: string | null
  moderation_status: string | null
  created_at: string
}
interface FeedbackRow {
  id: string
  kind: string | null
  content: string | null
  status: string | null
  created_at: string
}
interface EventRow {
  id: string
  title: string | null
  created_at: string
}
interface WorkOrderRow {
  id: string
  title: string | null
  status: string | null
  created_at: string
}
interface LoveRow {
  id: string
  content: string | null
  recipient_name: string | null
  status: string | null
  created_at: string
}
interface SongRow {
  id: string
  title: string | null
  description: string | null
  status: string | null
  created_at: string
}
interface ReportRow {
  id: number
  reason: string | null
  target_type: string | null
  status: string | null
  created_at: string
}
interface BoardRow {
  id: number
  title: string | null
  content: string | null
  created_at: string
}
interface InviteRow {
  id: number
  nickname: string | null
  role: string | null
  use_count: number | null
  max_uses: number | null
  created_at: string
}
interface GameRow {
  id: number
  game_name: string | null
  game_uid: string | null
  rank: string | null
  status: string | null
  created_at: string
}
interface LogRow {
  id: number
  action: string | null
  actor: string | null
  target: string | null
  created_at: string
}
interface MusicDownloadRow {
  id: number
  song_name: string | null
  artist: string | null
  site_username: string | null
  status: string | null
  created_at: string
}
interface RecruitApplicationRow {
  id: number
  name: string | null
  qq_email: string | null
  intro: string | null
  position_title: string | null
  status: string | null
  created_at: string | null
}
interface RecruitPositionRow {
  id: number
  title: string | null
  department: string | null
  is_open: boolean | null
  created_at: string | null
}
interface QuizSessionRow {
  id: string
  to_name: string | null
  from_name: string | null
  status: string | null
  created_at: string | null
}
interface ApprovalRequestRow {
  id: string
  action_type: string | null
  target_name: string | null
  reason: string | null
  status: string | null
  created_at: string | null
}

export async function searchAdminRecords(
  keyword: string,
  enabledKinds: string[],
  isSuper: boolean,
  opts?: RecordSearchOptions
): Promise<RecordSearchHit[]> {
  const trimmed = keyword.trim()
  if (trimmed.length < 2) return []
  const safe = sanitizeSearchKeyword(trimmed)
  if (!safe) return []
  const limit = Math.max(0, opts?.limitPerKind ?? 4)
  if (limit === 0) return []
  const pattern = `%${safe}%`
  // wo55-376：只搜最近 N 天的截止时间（ISO）；开关关闭时为 null，不过滤。
  const cutoffIso =
    opts?.recentDays && opts.recentDays > 0
      ? new Date(Date.now() - opts.recentDays * 24 * 60 * 60 * 1000).toISOString()
      : null
  // wo55-376：给表查询加 created_at 下限。supabase-js 的过滤方法会原地改写
  // 查询构造器并返回自身，所以这里直接调用 gte 后原样返回构造器即可。
  const recentOnly = <T extends { gte: (column: string, value: string) => unknown }>(
    query: T
  ): T => {
    if (cutoffIso) query.gte('created_at', cutoffIso)
    return query
  }
  const enabled = (scopeKey: string) => enabledKinds.includes(scopeKey)
  // 禁用分类不发请求：对应项直接给空结果，下标与 rows(index) 的映射不变。
  const empty = Promise.resolve({ data: [], error: null })

  const results = await Promise.allSettled([
    enabled('members')
      ? recentOnly(
          supabase
            .from('profiles')
            .select('id, display_name, username, role, created_at')
            .or(`display_name.ilike.${pattern},username.ilike.${pattern}`)
            .limit(limit)
        )
      : empty,
    enabled('posts')
      ? recentOnly(
          supabase
            .from('posts')
            .select('id, content, created_at, moderation_status')
            .ilike('content', pattern)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    enabled('feedbacks')
      ? recentOnly(
          supabase
            .from('feedbacks')
            .select('id, kind, content, status, created_at')
            .ilike('content', pattern)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    enabled('events')
      ? recentOnly(
          supabase
            .from('events')
            .select('id, title, event_at, created_at')
            .ilike('title', pattern)
            .order('event_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    enabled('workOrders')
      ? isSuper
        ? recentOnly(
            supabase
              .from('zhi_work_orders')
              .select('id, title, content, status, created_at')
              .or(`title.ilike.${pattern},content.ilike.${pattern}`)
              .order('created_at', { ascending: false })
              .limit(limit)
          )
        : empty
      : empty,
    // wo55-027：表白记录 love_wall_posts（内容 / 收件人名）。
    enabled('love')
      ? recentOnly(
          supabase
            .from('love_wall_posts')
            .select('id, content, recipient_name, status, created_at')
            .or(`content.ilike.${pattern},recipient_name.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-028：歌声记录 song_posts（标题 / 描述）。
    enabled('song')
      ? recentOnly(
          supabase
            .from('song_posts')
            .select('id, title, description, status, created_at')
            .or(`title.ilike.${pattern},description.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-029：举报记录 reports（原因 / 目标类型）。
    enabled('reports')
      ? recentOnly(
          supabase
            .from('reports')
            .select('id, reason, target_type, status, created_at')
            .or(`reason.ilike.${pattern},target_type.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-031：公告记录 board_messages（公告以前者为准，不查 admin_broadcasts）。
    enabled('board')
      ? recentOnly(
          supabase
            .from('board_messages')
            .select('id, title, content, created_at')
            .or(`title.ilike.${pattern},content.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-032：邀请码记录 invite_codes（按昵称）。
    enabled('invite')
      ? recentOnly(
          supabase
            .from('invite_codes')
            .select('id, nickname, role, use_count, max_uses, created_at')
            .ilike('nickname', pattern)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-033：段位记录 game_profiles（游戏名 / UID / 段位）。
    enabled('game')
      ? recentOnly(
          supabase
            .from('game_profiles')
            .select('id, game_name, game_uid, rank, status, created_at')
            .or(`game_name.ilike.${pattern},game_uid.ilike.${pattern},rank.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-034：日志记录 admin_audit_logs（动作 / 操作人 / 目标）。
    enabled('logs')
      ? recentOnly(
          supabase
            .from('admin_audit_logs')
            .select('id, action, actor, target, created_at')
            .or(`action.ilike.${pattern},actor.ilike.${pattern},target.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-037：音乐下载记录 music_download_logs（歌名 / 歌手 / 站内用户名）。
    enabled('musicDownloads')
      ? recentOnly(
          supabase
            .from('music_download_logs')
            .select('id, song_name, artist, site_username, status, created_at')
            .or(`song_name.ilike.${pattern},artist.ilike.${pattern},site_username.ilike.${pattern}`)
            .order('created_at', { ascending: false })
            .limit(limit)
        )
      : empty,
    // wo55-030：招聘记录——申请与职位一律走管理端同款 SECURITY DEFINER
    // 列表 RPC（两张表不对管理员直接开放读），拿到列表后再在前端过滤。
    // 仅超管可查，非超管给空结果不报错。
    enabled('recruit')
      ? isSuper
        ? supabase.rpc('admin_list_recruit_applications', { p_limit: 100 })
        : empty
      : empty,
    enabled('recruit') ? (isSuper ? supabase.rpc('admin_list_recruit_positions') : empty) : empty,
    // wo55-035：问答记录——问答表不对任何角色直接开放读，走超管专属列表 RPC，前端过滤。
    enabled('quiz')
      ? isSuper
        ? supabase.rpc('couple_quiz_admin_list', { p_limit: 50 })
        : empty
      : empty,
    // wo55-036：审批记录——审批表在 admin_private 下不对前端开放，走超管专属列表 RPC，前端过滤。
    enabled('approvals')
      ? isSuper
        ? supabase.rpc('admin_sensitive_action_requests')
        : empty
      : empty
  ])

  // 某一类失败（RLS 拦住等）时该类给空结果、不抛错、不影响其他类。
  const rows = <T>(index: number): T[] => {
    const item = results[index]
    return item.status === 'fulfilled' && !item.value.error && Array.isArray(item.value.data)
      ? (item.value.data as T[])
      : []
  }
  // RPC 列表没有服务端搜索参数：用同一清洗词在前端做包含匹配。
  const needle = safe.toLocaleLowerCase()
  const rpcRows = <T>(index: number, haystack: (row: T) => string): T[] =>
    rows<T>(index).filter((row) => haystack(row).toLocaleLowerCase().includes(needle))

  // 招聘记录含申请与职位两项、申请优先，两项合计仍按 limitPerKind 封顶
  //（申请先占位，职位补足余量）。
  const recruitApps = rpcRows<RecruitApplicationRow>(
    13,
    (row) =>
      `${row.name ?? ''} ${row.qq_email ?? ''} ${row.intro ?? ''} ${row.position_title ?? ''}`
  ).slice(0, limit)
  const recruitPositions = rpcRows<RecruitPositionRow>(
    14,
    (row) => `${row.title ?? ''} ${row.department ?? ''}`
  ).slice(0, Math.max(0, limit - recruitApps.length))

  const hits: RecordSearchHit[] = [
    ...rows<ProfileRow>(0).map((row) => ({
      id: `profile-${row.id}`,
      label: truncateLabel(row.display_name || row.username, '未命名成员'),
      group: '成员记录',
      description: `${row.username ? `@${row.username} · ` : ''}${row.role ?? 'member'}`,
      kind: 'members',
      tabRoute: TAB_ROUTES.members,
      memberQuery: row.username || row.display_name || '',
      createdAt: row.created_at
    })),
    ...rows<PostRow>(1).map((row) => ({
      id: `post-${row.id}`,
      label: truncateLabel(row.content, '无文字动态'),
      group: '动态记录',
      description: `审核状态：${row.moderation_status ?? 'visible'}`,
      kind: 'posts',
      tabRoute: TAB_ROUTES.posts,
      createdAt: row.created_at
    })),
    ...rows<FeedbackRow>(2).map((row) => ({
      id: `feedback-${row.id}`,
      label: truncateLabel(row.content, '反馈'),
      group: '反馈记录',
      description: `${row.kind ?? '反馈'} · ${row.status ?? ''}`,
      kind: 'feedbacks',
      tabRoute: TAB_ROUTES.feedbacks,
      createdAt: row.created_at
    })),
    ...rows<EventRow>(3).map((row) => ({
      id: `event-${row.id}`,
      label: truncateLabel(row.title, '未命名活动'),
      group: '活动记录',
      description: '打开活动管理',
      kind: 'events',
      tabRoute: TAB_ROUTES.events,
      createdAt: row.created_at
    })),
    ...rows<WorkOrderRow>(4).map((row) => ({
      id: `work-order-${row.id}`,
      label: truncateLabel(row.title, '未命名工单'),
      group: '工单记录',
      description: `状态：${row.status ?? ''}`,
      kind: 'workOrders',
      tabRoute: TAB_ROUTES.workOrders,
      createdAt: row.created_at
    })),
    ...rows<LoveRow>(5).map((row) => ({
      id: `love-${row.id}`,
      label: truncateLabel(row.content, '表白内容'),
      group: '表白记录',
      description: `收件人：${row.recipient_name ?? '—'} · ${row.status ?? ''}`,
      kind: 'love',
      tabRoute: TAB_ROUTES.love,
      createdAt: row.created_at
    })),
    ...rows<SongRow>(6).map((row) => ({
      id: `song-${row.id}`,
      label: truncateLabel(row.title || row.description, '歌声投稿'),
      group: '歌声记录',
      description: `状态：${row.status ?? ''}`,
      kind: 'song',
      tabRoute: TAB_ROUTES.song,
      createdAt: row.created_at
    })),
    ...rows<ReportRow>(7).map((row) => ({
      id: `report-${row.id}`,
      label: truncateLabel(row.reason, '举报'),
      group: '举报记录',
      description: `${row.target_type ?? ''} · ${row.status ?? ''}`,
      kind: 'reports',
      tabRoute: TAB_ROUTES.reports,
      createdAt: row.created_at
    })),
    ...rows<BoardRow>(8).map((row) => ({
      id: `board-${row.id}`,
      label: truncateLabel(row.title || row.content, '公告'),
      group: '公告记录',
      description: '打开公告管理',
      kind: 'board',
      tabRoute: TAB_ROUTES.board,
      createdAt: row.created_at
    })),
    ...rows<InviteRow>(9).map((row) => ({
      id: `invite-${row.id}`,
      label: row.nickname ? `邀请码 · ${row.nickname}` : `邀请码 #${row.id}`,
      group: '邀请码记录',
      description: `${row.role ?? ''} · 已用 ${row.use_count ?? 0}/${row.max_uses ?? '—'}`,
      kind: 'invite',
      tabRoute: TAB_ROUTES.invite,
      createdAt: row.created_at
    })),
    ...rows<GameRow>(10).map((row) => ({
      id: `game-${row.id}`,
      label: truncateLabel(row.game_name || row.game_uid, '段位记录'),
      group: '段位记录',
      description: `段位：${row.rank ?? '—'} · ${row.status ?? ''}`,
      kind: 'game',
      tabRoute: TAB_ROUTES.game,
      createdAt: row.created_at
    })),
    ...rows<LogRow>(11).map((row) => ({
      id: `log-${row.id}`,
      label: truncateLabel(row.action, '日志'),
      group: '日志记录',
      description: `操作人：${row.actor ?? '—'} · 目标：${row.target ?? '—'}`,
      kind: 'logs',
      tabRoute: TAB_ROUTES.logs,
      createdAt: row.created_at
    })),
    ...rows<MusicDownloadRow>(12).map((row) => ({
      id: `musicdl-${row.id}`,
      label: truncateLabel(
        `${row.song_name ?? '未知歌曲'}${row.artist ? ` - ${row.artist}` : ''}`,
        '未知歌曲'
      ),
      group: '音乐下载记录',
      description: `${row.site_username ?? ''} · ${row.status ?? ''}`,
      kind: 'musicDownloads',
      tabRoute: TAB_ROUTES.musicDownloads,
      createdAt: row.created_at
    })),
    ...recruitApps.map((row) => ({
      id: `recruit-app-${row.id}`,
      label: truncateLabel(`${row.name ?? '应聘者'} · ${row.position_title ?? ''}`, '应聘者'),
      group: '招聘记录',
      description: `申请 ${row.position_title ?? ''} · ${row.status ?? ''}`,
      kind: 'recruit',
      tabRoute: TAB_ROUTES.recruit,
      createdAt: row.created_at
    })),
    ...recruitPositions.map((row) => ({
      id: `recruit-position-${row.id}`,
      label: truncateLabel(row.title, '职位'),
      group: '招聘记录',
      description: `${row.department ?? ''} · ${row.is_open ? '在招' : '已关闭'}`,
      kind: 'recruit',
      tabRoute: TAB_ROUTES.recruit,
      createdAt: row.created_at
    })),
    ...rpcRows<QuizSessionRow>(15, (row) => `${row.to_name ?? ''} ${row.from_name ?? ''}`)
      .slice(0, limit)
      .map((row) => ({
        id: `quiz-${row.id}`,
        label: truncateLabel(
          `${row.from_name ?? '小陈'} → ${row.to_name ?? ''} 的问答`,
          '问答记录'
        ),
        group: '问答记录',
        description: `状态：${row.status ?? ''}`,
        kind: 'quiz',
        tabRoute: TAB_ROUTES.quiz,
        createdAt: row.created_at
      })),
    ...rpcRows<ApprovalRequestRow>(
      16,
      (row) => `${row.target_name ?? ''} ${row.reason ?? ''} ${row.action_type ?? ''}`
    )
      .slice(0, limit)
      .map((row) => ({
        id: `approval-${row.id}`,
        label: row.action_type === 'delete_member_account' ? '永久删除成员账号' : '设置角色',
        group: '审批记录',
        description: `${row.target_name ?? ''} · ${row.status ?? ''} · ${(row.reason ?? '').slice(0, 28)}`,
        kind: 'approvals',
        tabRoute: TAB_ROUTES.approvals,
        createdAt: row.created_at
      }))
  ]
  // wo55-376：RPC 列表（招聘/问答/审批）没有服务端时间过滤参数，在这里按 createdAt 过滤；
  // 表查询已在 SQL 层 .gte 过滤，这里是同一口径的兜底。无 created_at 的记录开启时不显示。
  if (!cutoffIso) return hits
  const cutoffMs = Date.parse(cutoffIso)
  return hits.filter((hit) => {
    const t = hit.createdAt ? Date.parse(hit.createdAt) : NaN
    return !Number.isNaN(t) && t >= cutoffMs
  })
}

// wo55-145 / wo55-163：命令面板搜索范围开关的本地存储。
export const SEARCH_SCOPES_STORAGE_KEY = 'qznb-admin-search-scopes'

export function loadSearchScopes(): Record<string, boolean> {
  const fallback: Record<string, boolean> = {}
  for (const scope of SEARCH_SCOPES) fallback[scope.key] = true
  try {
    const raw = window.localStorage.getItem(SEARCH_SCOPES_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return fallback
    // 缺失的键按启用计。
    for (const scope of SEARCH_SCOPES) {
      const value = parsed[scope.key]
      if (typeof value === 'boolean') fallback[scope.key] = value
    }
    return fallback
  } catch {
    return fallback
  }
}

export function saveSearchScopes(scopes: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(SEARCH_SCOPES_STORAGE_KEY, JSON.stringify(scopes))
  } catch {
    // storage 不可用时不抛错。
  }
}

// wo55-112 / wo55-113：最近搜索词的本地存储。
// wo55-371：词条改为带搜索时间的对象；旧格式 string[] 读时兼容（时间记为 null）。
export const RECENT_SEARCHES_STORAGE_KEY = 'qznb-admin-recent-searches'
export const RECENT_SEARCHES_MAX = 8

export interface RecentSearchEntry {
  term: string
  searchedAt: string | null
}

export function loadRecentSearchEntries(): RecentSearchEntry[] {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    const entries: RecentSearchEntry[] = []
    for (const item of parsed) {
      if (typeof item === 'string') {
        if (item.trim()) entries.push({ term: item, searchedAt: null })
      } else if (item && typeof item === 'object') {
        const term = (item as { term?: unknown }).term
        const searchedAt = (item as { searchedAt?: unknown }).searchedAt
        if (typeof term === 'string' && term.trim()) {
          entries.push({ term, searchedAt: typeof searchedAt === 'string' ? searchedAt : null })
        }
      }
    }
    return entries.slice(0, RECENT_SEARCHES_MAX)
  } catch {
    return []
  }
}

export function saveRecentSearchEntries(entries: RecentSearchEntry[]): void {
  try {
    window.localStorage.setItem(
      RECENT_SEARCHES_STORAGE_KEY,
      JSON.stringify(entries.slice(0, RECENT_SEARCHES_MAX))
    )
  } catch {
    // storage 不可用时不抛错。
  }
}

/** wo55-371：记一条最近搜索（去重后置顶，带本次搜索时间），返回更新后的列表。 */
export function recordRecentSearchEntry(term: string): RecentSearchEntry[] {
  const keyword = term.trim()
  if (keyword.length < 2) return loadRecentSearchEntries()
  const entries = [
    { term: keyword, searchedAt: new Date().toISOString() },
    ...loadRecentSearchEntries().filter((item) => item.term !== keyword)
  ].slice(0, RECENT_SEARCHES_MAX)
  saveRecentSearchEntries(entries)
  return entries
}

export function loadRecentSearches(): string[] {
  return loadRecentSearchEntries().map((entry) => entry.term)
}

export function saveRecentSearches(terms: string[]): void {
  // 只传词时保留已存词条的搜索时间，不丢时间戳。
  const kept = new Map(
    loadRecentSearchEntries().map((entry) => [entry.term, entry.searchedAt] as const)
  )
  saveRecentSearchEntries(
    terms
      .slice(0, RECENT_SEARCHES_MAX)
      .map((term) => ({ term, searchedAt: kept.get(term) ?? null }))
  )
}

// wo55-371 / wo55-372：CSV 导出（照抄 views/admin/notifications/index.vue 的
// escapeCell + \uFEFF + Blob 下载写法；src/utils 里没有共享的 CSV 工具）。
export function escapeCsvCell(value: string): string {
  return '"' + value.replace(/"/g, '""') + '"'
}

export function downloadCsv(filename: string, header: string[], rows: string[][]): void {
  const lines = [
    header.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(','))
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** wo55-371 / wo55-372：导出文件名用的 YYYY-MM-DD 日期戳。 */
export function csvDateStamp(date = new Date()): string {
  return (
    date.getFullYear() +
    '-' +
    String(date.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getDate()).padStart(2, '0')
  )
}

// wo55-374：置顶搜索词（最多 3 条），独立于最近搜索列表存储；
// 清空最近搜索不影响置顶，置顶词点选同样重搜。
export const PINNED_SEARCHES_STORAGE_KEY = 'qznb-admin-pinned-searches'
export const PINNED_SEARCHES_MAX = 3

export function loadPinnedSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(PINNED_SEARCHES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, PINNED_SEARCHES_MAX)
  } catch {
    return []
  }
}

export function savePinnedSearches(terms: string[]): void {
  try {
    window.localStorage.setItem(
      PINNED_SEARCHES_STORAGE_KEY,
      JSON.stringify(terms.slice(0, PINNED_SEARCHES_MAX))
    )
  } catch {
    // storage 不可用时不抛错。
  }
}
