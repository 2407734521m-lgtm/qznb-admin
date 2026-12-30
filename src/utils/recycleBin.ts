import { supabase } from '@/utils/supabase'
import { rpcErrCode, rpcErrMsg, type RpcResult } from '@/utils/webhookSubscriptions'

/**
 * 回收站（工单 #55 第 16 批，wo55-547~555）管理后台 RPC 封装。
 *
 * 契约依据：后端契约 docs/wo55-big15-openapi-contract.md（qznb 主仓，
 * 后端 PR 待合并，迁移 20261231020000_wo55_big15_openapi_recycle）。
 * 5 个 RPC 的参数名已按迁移 SQL 逐字核对：列表 p_kind / p_status /
 * p_limit / p_offset；恢复 p_trash_id；彻底删除 p_trash_id；批量清空
 * p_trash_ids。
 * - 恢复只许本人或超管（554）；彻底删除与批量清空只许超管；列表
 *   admin / 超管（552）。
 * - 恢复前后端检查关联数据（555）：照片的所属相册没了、原行被真删了，
 *   都恢复失败并给明确提示。
 * - 超期倒计时：列表行的 expires_at 即彻底删除时间，前端按它算剩余天数（551）。
 * 不自拟 RPC 名、参数名、返回值形状或错误码。
 * 返回值做防御式解析（兼容几种常见键名）。
 *
 * 来源与许可证（任务书指定，直接抄模型）：Directus 的修订快照模型——
 * 每次内容变动记一条快照（revision 行含 collection、item、data 快照），
 * 删改可按快照恢复。照抄 directus/directus（https://github.com/directus/directus，
 * 自 v12.0.0 起 MSCL-1.0-GPL，source-available、四周年后转 GPL-3.0；
 * 2026-12-31 实查，任务清单写的 MSCL-1.0-GPL 与实查一致）。
 * Directus 本身没有回收站页，本批的恢复 RPC / 每日清理 / 后台页签 /
 * 成员端找回是任务清单 550~553 的本站实现；模型已由后端按原样逐行移植成
 * SQL + Edge Function trash-cleanup，本仓只调 RPC，不抄上游代码。
 * 见 THIRD_PARTY_NOTICES.md。
 *
 * 权限（后端契约 §5）：恢复只许本人或超管；彻底删除与批量清空只许超管；
 * 列表 admin / 超管。前端按 my_role() 置灰（见 index.vue），后端再校验一次。
 *
 * 错误分流（与第 14 批同通则）：42501 未登录 / 权限不足 / 未完成二级 PIN；
 * 22023 参数非法。
 */

export type TrashKind = 'post' | 'confession' | 'announcement' | 'photo'
export type TrashStatus = 'trashed' | 'restored' | 'purged'

export interface TrashItemRow {
  id: number
  kind: TrashKind
  original_table: string
  original_id: string
  deleted_by: string | null
  preview: string
  status: TrashStatus
  deleted_at: string | null
  expires_at: string | null
  restored_at: string | null
  purged_at: string | null
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function asTrashRow(x: Record<string, unknown>): TrashItemRow {
  const kind = str(x.kind)
  return {
    id: num(x.id),
    kind: (['post', 'confession', 'announcement', 'photo'].includes(kind) ? kind : 'post') as TrashKind,
    original_table: str(x.original_table),
    original_id: str(x.original_id),
    deleted_by: typeof x.deleted_by === 'string' ? x.deleted_by : null,
    preview: str(x.preview),
    status: (['trashed', 'restored', 'purged'].includes(str(x.status)) ? str(x.status) : 'trashed') as TrashStatus,
    deleted_at: typeof x.deleted_at === 'string' ? x.deleted_at : null,
    expires_at: typeof x.expires_at === 'string' ? x.expires_at : null,
    restored_at: typeof x.restored_at === 'string' ? x.restored_at : null,
    purged_at: typeof x.purged_at === 'string' ? x.purged_at : null
  }
}

/**
 * 552：后台回收站列表（admin / 超管；按类型与状态筛选，分页 50 条）。
 * 后端返回 {total, rows, limit, offset} 或数组时都兼容。
 */
export async function adminListTrashItems(
  kind: string | null = null,
  status: string | null = null,
  limit = 50,
  offset = 0
): Promise<RpcResult<{ total: number; rows: TrashItemRow[]; limit: number; offset: number }>> {
  const { data, error } = await supabase.rpc('admin_list_trash_items', {
    p_kind: kind,
    p_status: status,
    p_limit: limit,
    p_offset: offset
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  if (Array.isArray(data)) {
    const rows = (data as Record<string, unknown>[]).map(asTrashRow)
    return { data: { total: rows.length, rows, limit, offset }, error: null, errorCode: null }
  }
  const obj = (data ?? {}) as Record<string, unknown>
  const rows = Array.isArray(obj.rows) ? (obj.rows as Record<string, unknown>[]).map(asTrashRow) : []
  return {
    data: { total: num(obj.total), rows, limit: num(obj.limit) || limit, offset: num(obj.offset) || offset },
    error: null,
    errorCode: null
  }
}

/** 550 / 554 / 555：恢复（只许本人或超管；关联数据没了恢复失败）。 */
export async function restoreTrashItem(trashId: number): Promise<RpcResult<{ restored: boolean }>> {
  const { data, error } = await supabase.rpc('restore_trash_item', {
    p_trash_id: trashId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return { data: { restored: obj.restored === true }, error: null, errorCode: null }
}

/** 552：彻底删除（只许超管；真删原行，回收站行记 purged 留审计）。 */
export async function adminPurgeTrashItem(trashId: number): Promise<RpcResult<{ purged: boolean; reason?: string }>> {
  const { data, error } = await supabase.rpc('admin_purge_trash_item', {
    p_trash_id: trashId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: {
      purged: obj.purged === true,
      reason: typeof obj.reason === 'string' ? obj.reason : undefined
    },
    error: null,
    errorCode: null
  }
}

/** 552：批量清空（只许超管；逐个彻底删除，失败的行跳过并计数）。 */
export async function adminPurgeTrashItems(
  trashIds: number[]
): Promise<RpcResult<{ purged: number; skipped: number }>> {
  const { data, error } = await supabase.rpc('admin_purge_trash_items', {
    p_trash_ids: trashIds
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  return {
    data: { purged: num(obj.purged), skipped: num(obj.skipped) },
    error: null,
    errorCode: null
  }
}

/** 回收站类型中文（契约类型集合：动态 / 表白 / 公告 / 照片）。 */
export function trashKindNameZh(kind: string): string {
  switch (kind) {
    case 'post':
      return '动态'
    case 'confession':
      return '表白'
    case 'announcement':
      return '公告'
    case 'photo':
      return '照片'
    default:
      return kind || '—'
  }
}

/** 回收站状态中文（后端三态：trashed / restored / purged）。 */
export function trashStatusLabel(status: string): string {
  switch (status) {
    case 'trashed':
      return '回收站中'
    case 'restored':
      return '已恢复'
    case 'purged':
      return '已彻底删除'
    default:
      return status || '—'
  }
}

/** 剩几天过期（551：回收站“超期倒计时”显示用）。 */
export function trashDaysLeft(expiresAt: string | null): number {
  if (!expiresAt) return 0
  const ms = new Date(expiresAt).getTime() - Date.now()
  if (Number.isNaN(ms)) return 0
  return Math.max(0, Math.ceil(ms / (24 * 3600 * 1000)))
}
