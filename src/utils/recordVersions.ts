import { supabase } from './supabase'

/**
 * 工单 #55 第 6 批（wo55-454~463）：审计时间线——前后值对比 + 一键还原。
 * 概念来源：PaperTrail（MIT）——只借“每次改动记改前 / 改后快照 + 可还原”的思路，
 * 没有抄上游代码；以下全部是本站自有的 Postgres / Supabase 实现。详见 THIRD_PARTY_NOTICES.md。
 *
 * 后端契约（以生产库已落地的迁移 20261220040000_record_versions.sql 为准，
 * 前端已按落库后端对齐）：
 * - record_versions 表列：id（bigint）, target_table（只取 'profiles' /
 *   'board_messages' / 'app_announcements' / 'events'）, target_id（text）,
 *   operation（'update' / 'delete' / 'restore'）, before_data（jsonb）,
 *   after_data（jsonb）, diff（jsonb，形状 {字段名: {"before": 值, "after": 值}}）,
 *   actor（uuid）, created_at。RLS 仅超管可读；写入只走 SECURITY DEFINER 函数与
 *   服务端触发器，不给前端直插。
 * - admin_list_record_versions(p_target_table=null, p_actor=null, p_from=null,
 *   p_to=null, p_limit=50, p_offset=0) -> {"total":总数,"rows":[...],"limit":..,
 *   "offset":..}；rows 每行：id, target_table, target_id, operation, before_data,
 *   after_data, diff, actor, actor_display_name, created_at，按 created_at desc,
 *   id desc；p_to 为开区间上界（created_at < p_to）；p_limit 夹在 1~200，默认 50。
 *   只许超管（42501）；非法目标表 22023。
 * - restore_record_version(p_version_id) -> {"ok":true,"version_id":..,
 *   "target_table":..,"target_id":..,"operation":..,"restored":true,"audit_id":..}；
 *   只许超管。只还原 diff 里的字段（排除 id / created_at / role / username /
 *   joined 身份类字段）；删过的记录按快照整行插回；还原本身记一版
 *   operation='restore'。常见错误：42501 非超管；P0002 版本不存在 / 记录已被删；
 *   22023 无可还原内容；23503 关联数据缺失（后端明文，原样显示）；P0001 记录已
 *   存在（可能已还原过）。
 * - 还原成功后调用方再调 logAdminAction('record_version_restore', …) 写审计
 *   （src/utils/overview.ts，第 5 批同款调用）；后端还原函数内也经
 *   log_admin_action_id 写了一条审计。
 * 注意：成员自改资料（profiles 直连 p_upd）不在本次埋点内；表里目前 0 行，
 * 版本数据要等真实改动发生后才有。
 */

export type RecordVersionTargetTable = 'profiles' | 'board_messages' | 'app_announcements' | 'events'

export type RecordVersionOperation = 'update' | 'delete' | 'restore'

export const TARGET_TABLE_LABELS: Record<RecordVersionTargetTable, string> = {
  profiles: '成员资料',
  board_messages: '公告板',
  app_announcements: 'App 公告',
  events: '活动'
}

/** 目标表中文名；未收录的显示原表名。 */
export function targetTableLabel(t: string | null | undefined): string {
  if (!t) return '—'
  return TARGET_TABLE_LABELS[t as RecordVersionTargetTable] ?? t
}

export const OPERATION_LABELS: Record<RecordVersionOperation, string> = {
  update: '修改',
  delete: '删除',
  restore: '还原'
}

/** 操作中文名；未收录的显示原代码。 */
export function operationLabel(op: string | null | undefined): string {
  if (!op) return '—'
  return OPERATION_LABELS[op as RecordVersionOperation] ?? op
}

export interface DiffEntry {
  key: string
  before: unknown
  after: unknown
}

export interface RecordVersion {
  id: number
  target_table: string
  target_id: string
  operation: string
  before_data: Record<string, unknown> | null
  after_data: Record<string, unknown> | null
  diff: Record<string, { before?: unknown; after?: unknown }> | null
  actor: string | null
  actor_display_name: string | null
  created_at: string
}

export interface RecordVersionListResult {
  total: number
  rows: RecordVersion[]
  limit: number
  offset: number
}

/** 敏感字段：对比值里一旦出现就打码，不在页面上显示原文（与 logs 页签 SENSITIVE_KEY_RE 同口径）。 */
export const SENSITIVE_KEY_RE = /passw|secret|token|totp|pin|api[-_ ]?key|private/i
export const MASKED_VALUE = '••••••（已打码）'

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_RE.test(key)
}

export function rpcErrMsg(e: unknown, fallback = '操作失败。'): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const m = String((e as { message: unknown }).message)
    return m || fallback
  }
  return String(e ?? fallback)
}

/** 把后端 diff 对象转成字段级条目数组（保持后端返回的字段顺序）。 */
export function diffEntries(version: Pick<RecordVersion, 'diff'>): DiffEntry[] {
  const diff = version.diff
  if (!diff || typeof diff !== 'object') return []
  return Object.entries(diff).map(([key, pair]) => ({
    key,
    before: pair && typeof pair === 'object' ? pair.before : undefined,
    after: pair && typeof pair === 'object' ? pair.after : undefined
  }))
}

/** 未改字段：快照里有、diff 里没有的字段名（只列字段名，不取值）。 */
export function unchangedKeys(version: Pick<RecordVersion, 'before_data' | 'after_data' | 'diff'>): string[] {
  const snapshot = version.before_data ?? version.after_data ?? {}
  if (!snapshot || typeof snapshot !== 'object') return []
  const changed = new Set(Object.keys(version.diff ?? {}))
  return Object.keys(snapshot).filter((k) => !changed.has(k))
}

/** 对比值转可读文本：null / undefined 显示“—”，对象数组拼 JSON，敏感字段打码。 */
export function formatDiffValue(key: string, value: unknown): string {
  if (isSensitiveKey(key)) return MASKED_VALUE
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export interface ListRecordVersionsParams {
  targetTable?: string | null
  actor?: string | null
  from?: string | null
  to?: string | null
  limit?: number
  offset?: number
}

/** 版本列表：服务端筛选（目标表 / 操作人 / 时间），返回行 + 总数。 */
export async function listRecordVersions(params: ListRecordVersionsParams = {}): Promise<{
  result: RecordVersionListResult | null
  error: string | null
}> {
  const { data, error } = await supabase.rpc('admin_list_record_versions', {
    p_target_table: params.targetTable ?? null,
    p_actor: params.actor ?? null,
    p_from: params.from ?? null,
    p_to: params.to ?? null,
    p_limit: params.limit ?? 50,
    p_offset: params.offset ?? 0
  })
  if (error) {
    return { result: null, error: rpcErrMsg(error, '版本记录加载失败。') }
  }
  if (!data || typeof data !== 'object') return { result: null, error: '后端未返回版本记录。' }
  const payload = data as {
    total?: unknown
    rows?: unknown
    limit?: unknown
    offset?: unknown
  }
  const rows = Array.isArray(payload.rows) ? (payload.rows as RecordVersion[]) : []
  return {
    result: {
      total: Number(payload.total ?? rows.length) || 0,
      rows,
      limit: Number(payload.limit ?? params.limit ?? 50) || 50,
      offset: Number(payload.offset ?? params.offset ?? 0) || 0
    },
    error: null
  }
}

/** 一键还原：只许超管；失败原样返回后端文案，调用方直接展示，不自己编成功态。 */
export async function restoreRecordVersion(versionId: number): Promise<{
  ok: boolean
  result: {
    version_id?: number
    target_table?: string
    target_id?: string
    operation?: string
    audit_id?: number
  } | null
  error: string | null
}> {
  const { data, error } = await supabase.rpc('restore_record_version', {
    p_version_id: versionId
  })
  if (error) {
    return { ok: false, result: null, error: rpcErrMsg(error, '还原失败。') }
  }
  const res = data as { ok?: boolean; error?: string } | null
  if (res && res.ok === false) return { ok: false, result: null, error: res.error || '还原失败。' }
  if (res?.error) return { ok: false, result: null, error: res.error }
  return { ok: true, result: (data ?? null) as { version_id?: number; target_table?: string; target_id?: string; operation?: string; audit_id?: number } | null, error: null }
}
