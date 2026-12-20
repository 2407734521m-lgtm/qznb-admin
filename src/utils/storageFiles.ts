import { supabase } from './supabase'

/**
 * 工单 #55 第 7 批（wo55-464~472）：附件 / 图片管理。
 * 概念来源：FileBrowser Quantum（gtsteffaniak/filebrowser，Apache-2.0）——只借
 * 文件管理界面的思路与交互做法（目录树浏览、按大小 / 时间 / 类型筛选、预览、
 * 批量操作、分享链接），后端是我们自己的 Supabase RPC，不照搬它的 Go 后端。
 * 详见 THIRD_PARTY_NOTICES.md。
 *
 * 后端契约（以生产库已落地的迁移 20261220090000_storage_files.sql 为准，
 * 前端已按落库后端对齐；不自拟 RPC 名与参数）：
 * - 8 个桶：avatars、chat-media、db-backups、media、site-assets、song-audio、videos（0 对象）、x-media。
 * - list_storage_files(p_bucket, p_prefix=null, p_limit=50, p_offset=0)
 *   -> {"total","rows","limit","offset"}；行含 bucket/path/name/size/mimetype/owner/uploader/created_at；
 *   p_limit 夹在 1~200。错误：42501 非超管；22023 桶名不在 8 个实查桶内。
 * - check_file_references(p_bucket, p_path)
 *   -> {"bucket","path","referenced","references":[{"table","column","row_id","value"}]}；
 *   无引用为空数组 + referenced=false；传入完整 API 地址也可。
 * - find_duplicate_files(p_bucket=null，null 查全部桶）
 *   -> {"groups":[...],"group_count":n}；每组含 bucket/kind/etag/size/file_count/
 *   files[{path,size,created_at,is_derived,referenced}]；kind=duplicate（同桶同 eTag）
 *   或 suspected（eTag 为空时按桶+大小+后缀）；is_derived=true 的是 _128/_480 派生小图，
 *   删原图时成组处理；referenced 字段可直接用于“保留被引用那份”的判断。
 * - list_orphan_files(p_bucket, p_limit=50, p_offset=0)
 *   -> {"total","rows","limit","offset"}，行结构与 list_storage_files 一致。
 *   孤儿列表直接调它，不要自己循环 464+465。
 * - delete_storage_files(p_bucket, p_paths text[])
 *   -> {"deleted":[...],"rejected":[{"path","reason","referenced_by"?}],"audit_id":...}；
 *   reason 为 referenced（附 referenced_by 如 ["posts.image_url"]）/not_found/
 *   not_a_storage_path_for_bucket。
 *   诚实说明：后端只删 storage.objects 行，S3 实体字节仍在，需前端随后调
 *   Storage API remove（supabase.storage.from(bucket).remove(paths)）才算删干净；
 *   不要谎称删干净了。
 * - reassign_file_reference(p_bucket, p_old_path, p_new_path)
 *   -> {"updated":[{"table","column","row_id"}],"audit_id":...}；新路径必须已在该桶存在；
 *   改后值存为桶内相对路径规范形式。
 * - get_storage_usage()
 *   -> {"buckets":[{"bucket","file_count","total_bytes"}],"total_files","total_bytes"}；
 *   0 对象桶（videos）也返回一行。
 * - 删除审计走 log_admin_action_id；删除记录在日志页签筛 action='delete_storage_files' /
 *   'reassign_file_reference' 可见（后端 RPC 内已写审计，前端不再重复记一条）。
 * - 全部只许超管，未完成二级 PIN 的会话会报 42501，前端应提示去完成二级验证。
 * - 后端已部署上线，不再做“后端未部署”降级判定——调用失败只意味着调用写错了
 *   或后端报错，页面直接展示后端返回的文案。
 */

export const STORAGE_BUCKETS: string[] = [
  'avatars',
  'chat-media',
  'db-backups',
  'media',
  'site-assets',
  'song-audio',
  'videos',
  'x-media'
]

export const BUCKET_LABELS: Record<string, string> = {
  avatars: '头像',
  'chat-media': '私信媒体',
  'db-backups': '数据库备份',
  media: '媒体',
  'site-assets': '站点资源',
  'song-audio': '歌曲音频',
  videos: '视频',
  'x-media': 'X 媒体'
}

export function bucketLabel(bucket: string): string {
  return BUCKET_LABELS[bucket] ?? bucket
}

export interface StorageFileRow {
  bucket: string
  path: string
  name: string
  size: number | null
  mimetype: string | null
  owner: string | null
  uploader: string | null
  created_at: string | null
}

export interface FileReference {
  table: string
  column: string
  row_id: string | number | null
  value: string | null
}

export interface DuplicateFile {
  path: string
  size: number | null
  created_at: string | null
  is_derived: boolean
  referenced: boolean
}

export interface DuplicateGroup {
  bucket: string
  kind: 'duplicate' | 'suspected' | string
  etag: string | null
  size: number | null
  file_count: number
  files: DuplicateFile[]
}

export interface BucketUsage {
  bucket: string
  file_count: number
  total_bytes: number
}

export interface DeleteRejected {
  path: string
  reason: string
  referenced_by?: string[] | null
}

export interface ReassignUpdated {
  table: string
  column: string
  row_id: string | number | null
}

export type FileKind = 'image' | 'video' | 'audio' | 'other'

export const FILE_KIND_OPTIONS: { value: FileKind | 'all'; label: string }[] = [
  { value: 'all', label: '全部类型' },
  { value: 'image', label: '图片' },
  { value: 'video', label: '视频' },
  { value: 'audio', label: '音频' },
  { value: 'other', label: '其他' }
]

export function kindLabel(kind: FileKind | string): string {
  if (kind === 'image') return '图片'
  if (kind === 'video') return '视频'
  if (kind === 'audio') return '音频'
  return '其他'
}

/** 按 mimetype 判类型，缺失时按后缀兜底；未知一律归“其他”，不编造预览能力。 */
export function fileKindOf(row: Pick<StorageFileRow, 'mimetype' | 'path' | 'name'>): FileKind {
  const mt = (row.mimetype || '').toLowerCase()
  if (mt.startsWith('image/')) return 'image'
  if (mt.startsWith('video/')) return 'video'
  if (mt.startsWith('audio/')) return 'audio'
  const ext = ((row.name || row.path || '').split('.').pop() || '').toLowerCase()
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif'].includes(ext)) return 'image'
  if (['mp4', 'webm', 'mov', 'mkv', 'avi'].includes(ext)) return 'video'
  if (['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'].includes(ext)) return 'audio'
  return 'other'
}

export function formatBytes(n: number | null | undefined): string {
  const v = Number(n ?? 0)
  if (!Number.isFinite(v) || v <= 0) return '0 B'
  if (v < 1024) return `${v} B`
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`
  if (v < 1024 * 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`
  return `${(v / 1024 / 1024 / 1024).toFixed(2)} GB`
}

/** 路径取最后一段作显示名（后端 name 为空时的兜底）。 */
export function baseName(path: string): string {
  const p = (path || '').replace(/\/+$/, '')
  const i = p.lastIndexOf('/')
  return i >= 0 ? p.slice(i + 1) : p
}

/** 相对当前前缀的第一段：含 '/' 说明该行属于子目录，返回子目录名，否则返回 null。 */
export function childFolderOf(path: string, prefix: string): string | null {
  const rel = prefix ? path.slice(prefix.length) : path
  const i = rel.indexOf('/')
  return i > 0 ? rel.slice(0, i) : null
}

export function rpcErrMsg(e: unknown, fallback = '操作失败。'): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const m = String((e as { message: unknown }).message)
    return m || fallback
  }
  return String(e ?? fallback)
}

/** PostgREST 错误码（如 42501 未完成二级验证 / 非超管），调用方据此给 PIN 提示。 */
export function rpcErrCode(e: unknown): string | null {
  if (e && typeof e === 'object' && 'code' in e) {
    const c = (e as { code?: unknown }).code
    return typeof c === 'string' && c ? c : null
  }
  return null
}

function asRows<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === 'object') {
    const payload = data as { rows?: unknown }
    if (Array.isArray(payload.rows)) return payload.rows as T[]
  }
  return []
}

function num(v: unknown): number {
  const n = Number(v ?? 0)
  return Number.isFinite(n) ? n : 0
}

function asStorageRow(v: unknown): StorageFileRow {
  const r = (v ?? {}) as Partial<StorageFileRow>
  return {
    bucket: String(r.bucket ?? ''),
    path: String(r.path ?? ''),
    name: String(r.name ?? '') || baseName(String(r.path ?? '')),
    size: r.size === null || r.size === undefined ? null : num(r.size),
    mimetype: r.mimetype ?? null,
    owner: r.owner ?? null,
    uploader: r.uploader ?? null,
    created_at: r.created_at ?? null
  }
}

function pageResult<T>(data: unknown): { total: number; rows: T[]; limit: number; offset: number } {
  if (data && typeof data === 'object') {
    const d = data as { total?: unknown; rows?: unknown; limit?: unknown; offset?: unknown }
    return {
      total: num(d.total),
      rows: asRows<T>(d.rows),
      limit: num(d.limit),
      offset: num(d.offset)
    }
  }
  return { total: 0, rows: [], limit: 0, offset: 0 }
}

/** 把对象下载成 JSON 文件（删前备份清单用；文件名由调用方定）。 */
export function downloadJsonFile(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 470：各桶用量 + 总文件数 / 总字节数；0 对象桶也返回一行。 */
export async function getStorageUsage(): Promise<{
  buckets: BucketUsage[]
  total_files: number
  total_bytes: number
  error: string | null
  errorCode: string | null
}> {
  const { data, error } = await supabase.rpc('get_storage_usage')
  if (error) {
    return { buckets: [], total_files: 0, total_bytes: 0, error: rpcErrMsg(error, '用量加载失败。'), errorCode: rpcErrCode(error) }
  }
  const d = (data ?? {}) as { buckets?: unknown; total_files?: unknown; total_bytes?: unknown }
  const buckets = (Array.isArray(d.buckets) ? d.buckets : []).map((b) => {
    const x = (b ?? {}) as Partial<BucketUsage>
    return { bucket: String(x.bucket ?? ''), file_count: num(x.file_count), total_bytes: num(x.total_bytes) }
  })
  return { buckets, total_files: num(d.total_files), total_bytes: num(d.total_bytes), error: null, errorCode: null }
}

/** 464：按桶列文件；p_prefix 为目录前缀（如 '2026/12/'），空串 / null 查整桶。 */
export async function listStorageFiles(input: {
  bucket: string
  prefix?: string | null
  limit?: number
  offset?: number
}): Promise<{
  total: number
  rows: StorageFileRow[]
  limit: number
  offset: number
  error: string | null
  errorCode: string | null
}> {
  const { data, error } = await supabase.rpc('list_storage_files', {
    p_bucket: input.bucket,
    p_prefix: input.prefix || null,
    p_limit: input.limit ?? 50,
    p_offset: input.offset ?? 0
  })
  if (error) {
    return { total: 0, rows: [], limit: input.limit ?? 50, offset: input.offset ?? 0, error: rpcErrMsg(error, '文件列表加载失败。'), errorCode: rpcErrCode(error) }
  }
  const page = pageResult<unknown>(data)
  return { total: page.total, rows: page.rows.map(asStorageRow), limit: page.limit, offset: page.offset, error: null, errorCode: null }
}

/** 465：查单个文件的引用情况。 */
export async function checkFileReferences(input: {
  bucket: string
  path: string
}): Promise<{
  referenced: boolean
  references: FileReference[]
  error: string | null
  errorCode: string | null
}> {
  const { data, error } = await supabase.rpc('check_file_references', {
    p_bucket: input.bucket,
    p_path: input.path
  })
  if (error) {
    return { referenced: false, references: [], error: rpcErrMsg(error, '引用检查失败。'), errorCode: rpcErrCode(error) }
  }
  const d = (data ?? {}) as { referenced?: unknown; references?: unknown }
  const refs = (Array.isArray(d.references) ? d.references : []).map((r) => {
    const x = (r ?? {}) as Partial<FileReference>
    return {
      table: String(x.table ?? ''),
      column: String(x.column ?? ''),
      row_id: x.row_id ?? null,
      value: x.value ?? null
    }
  })
  return { referenced: Boolean(d.referenced), references: refs, error: null, errorCode: null }
}

/**
 * 465（列表页批量查）：只对当前页的行并行查引用，不对整桶 N+1 循环。
 * 单行失败记为未检查（error 字段留空串占位），不阻塞其他行。
 */
export async function checkFileReferencesPage(
  bucket: string,
  rows: StorageFileRow[]
): Promise<Map<string, { referenced: boolean; references: FileReference[]; error: string | null }>> {
  const out = new Map<string, { referenced: boolean; references: FileReference[]; error: string | null }>()
  const settled = await Promise.allSettled(rows.map((r) => checkFileReferences({ bucket, path: r.path })))
  settled.forEach((s, i) => {
    if (s.status === 'fulfilled') {
      out.set(rows[i].path, { referenced: s.value.referenced, references: s.value.references, error: s.value.error })
    } else {
      out.set(rows[i].path, { referenced: false, references: [], error: rpcErrMsg(s.reason, '引用检查失败。') })
    }
  })
  return out
}

/** 466：重复文件分组；bucket 为 null 查全部桶。 */
export async function findDuplicateFiles(bucket: string | null): Promise<{
  groups: DuplicateGroup[]
  group_count: number
  error: string | null
  errorCode: string | null
}> {
  const { data, error } = await supabase.rpc('find_duplicate_files', { p_bucket: bucket })
  if (error) {
    return { groups: [], group_count: 0, error: rpcErrMsg(error, '重复文件加载失败。'), errorCode: rpcErrCode(error) }
  }
  const d = (data ?? {}) as { groups?: unknown; group_count?: unknown }
  const groups = (Array.isArray(d.groups) ? d.groups : []).map((g) => {
    const x = (g ?? {}) as Partial<DuplicateGroup> & { files?: unknown }
    return {
      bucket: String(x.bucket ?? ''),
      kind: String(x.kind ?? ''),
      etag: (x.etag as string | null) ?? null,
      size: x.size === null || x.size === undefined ? null : num(x.size),
      file_count: num(x.file_count),
      files: (Array.isArray(x.files) ? x.files : []).map((f) => {
        const y = (f ?? {}) as Partial<DuplicateFile>
        return {
          path: String(y.path ?? ''),
          size: y.size === null || y.size === undefined ? null : num(y.size),
          created_at: y.created_at ?? null,
          is_derived: Boolean(y.is_derived),
          referenced: Boolean(y.referenced)
        }
      })
    }
  })
  return { groups, group_count: num(d.group_count) || groups.length, error: null, errorCode: null }
}

/** 467：孤儿文件列表（直接调它，不要自己循环 464+465）。 */
export async function listOrphanFiles(input: {
  bucket: string
  limit?: number
  offset?: number
}): Promise<{
  total: number
  rows: StorageFileRow[]
  limit: number
  offset: number
  error: string | null
  errorCode: string | null
}> {
  const { data, error } = await supabase.rpc('list_orphan_files', {
    p_bucket: input.bucket,
    p_limit: input.limit ?? 50,
    p_offset: input.offset ?? 0
  })
  if (error) {
    return { total: 0, rows: [], limit: input.limit ?? 50, offset: input.offset ?? 0, error: rpcErrMsg(error, '孤儿文件加载失败。'), errorCode: rpcErrCode(error) }
  }
  const page = pageResult<unknown>(data)
  return { total: page.total, rows: page.rows.map(asStorageRow), limit: page.limit, offset: page.offset, error: null, errorCode: null }
}

/**
 * 468：删 storage.objects 行。后端先复核：被引用的会进 rejected 并逐个返回原因，
 * 不会误删被引用的文件。注意：这一步只删数据库行，S3 实体字节仍在，
 * 调用方随后必须调 removeStorageObjects 清实体，才算删干净。
 */
export async function deleteStorageFiles(input: {
  bucket: string
  paths: string[]
}): Promise<{
  deleted: string[]
  rejected: DeleteRejected[]
  audit_id: number | string | null
  error: string | null
  errorCode: string | null
}> {
  const { data, error } = await supabase.rpc('delete_storage_files', {
    p_bucket: input.bucket,
    p_paths: input.paths
  })
  if (error) {
    return { deleted: [], rejected: [], audit_id: null, error: rpcErrMsg(error, '删除失败。'), errorCode: rpcErrCode(error) }
  }
  const d = (data ?? {}) as { deleted?: unknown; rejected?: unknown; audit_id?: unknown }
  const rejected = (Array.isArray(d.rejected) ? d.rejected : []).map((r) => {
    const x = (r ?? {}) as Partial<DeleteRejected>
    return {
      path: String(x.path ?? ''),
      reason: String(x.reason ?? ''),
      referenced_by: Array.isArray(x.referenced_by) ? (x.referenced_by as string[]) : null
    }
  })
  return {
    deleted: (Array.isArray(d.deleted) ? d.deleted : []).map((p) => String(p)),
    rejected,
    audit_id: (d.audit_id as number | string | null) ?? null,
    error: null,
    errorCode: null
  }
}

/**
 * 468 第二步：清 S3 实体字节。只对后端已删的 paths 调，不对被拒绝的调。
 * 失败时返回 error，调用方必须如实告诉用户“数据库记录已删、实体未清干净”，
 * 不要谎称删干净了。
 */
export async function removeStorageObjects(input: {
  bucket: string
  paths: string[]
}): Promise<{ removed: number; error: string | null }> {
  if (input.paths.length === 0) return { removed: 0, error: null }
  const { data, error } = await supabase.storage.from(input.bucket).remove(input.paths)
  if (error) {
    return { removed: 0, error: rpcErrMsg(error, 'S3 实体清理失败。') }
  }
  return { removed: Array.isArray(data) ? data.length : 0, error: null }
}

/**
 * 469：把旧路径的引用改到新路径（改后值存为桶内相对路径规范形式）。
 * 新路径必须已在该桶存在，否则后端报错。
 */
export async function reassignFileReference(input: {
  bucket: string
  oldPath: string
  newPath: string
}): Promise<{
  updated: ReassignUpdated[]
  audit_id: number | string | null
  error: string | null
  errorCode: string | null
}> {
  const { data, error } = await supabase.rpc('reassign_file_reference', {
    p_bucket: input.bucket,
    p_old_path: input.oldPath,
    p_new_path: input.newPath
  })
  if (error) {
    return { updated: [], audit_id: null, error: rpcErrMsg(error, '改引用失败。'), errorCode: rpcErrCode(error) }
  }
  const d = (data ?? {}) as { updated?: unknown; audit_id?: unknown }
  const updated = (Array.isArray(d.updated) ? d.updated : []).map((u) => {
    const x = (u ?? {}) as Partial<ReassignUpdated>
    return { table: String(x.table ?? ''), column: String(x.column ?? ''), row_id: x.row_id ?? null }
  })
  return { updated, audit_id: (d.audit_id as number | string | null) ?? null, error: null, errorCode: null }
}

/** 预览地址：优先签名地址（私有桶也能看，1 小时有效），失败回落公开地址。 */
export async function previewUrl(bucket: string, path: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600)
    if (!error && data?.signedUrl) return data.signedUrl
  } catch {
    // 回落公开地址。
  }
  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return data?.publicUrl || null
}
