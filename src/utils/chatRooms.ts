import { supabase } from '@/utils/supabase'

/**
 * 班级群聊管理（工单 #55 第 10 批，wo55-491~500）管理后台 RPC 封装。
 *
 * 契约唯一依据：主站 qznb 仓 docs/wo55-big10-chat-contract.md（后端 PR #1181，
 * 迁移 20261220150000_wo55_big10_chat_rooms.sql 已落生产库）。
 * 不自拟 RPC 名、参数名、返回值形状或错误码；参数名逐字按迁移 SQL 核对过。
 *
 * 模型只借 Rocket.Chat 的群聊做法（频道公开/私有、成员与角色、已读回执、
 * @提及、禁言、撤回、解散软删），Rocket.Chat 是 Meteor + Mongo 栈，没法原样
 * 跑在本站 Supabase 架构上，代码按本站表结构与 RPC 口径自己写，未抄代码。
 *
 * 关键模型（后端实查后定）：群聊早已存在，不建平行表——chat_rooms 就是
 * conversations（conversation_type='group'）+ visibility/dissolved_at/
 * dissolved_by 扩展列；chat_room_members 就是 conversation_members；
 * 群消息复用 messages 表（conversation_id 即房间 id），没有 room_id 列。
 * 真新建的表只有 chat_room_reads、chat_message_mentions、chat_room_mutes。
 *
 * 成员列表口径：没有“管理员列某群成员”的 RPC；get_group_conversation_details
 * 要求调用者本人是群成员（站管未入群时返回空），conversation_members 的 RLS
 * 同样只放成员读。本页成员管理因此不拼“当前成员列表”：加人从已入班成员里
 * 选（后端去重、满 50 人报 22023）；移出 / 禁言按用户名查成员（后端校验
 * “是否在本群”，不在群报 22023），消息列表里每条消息的发信人可一键带入。
 *
 * 错误分流（契约通则）：42501 未授权——未登录 / 非管理员 / 未完成二级 PIN
 * （my_role() 此时返回 member）；22023 参数或状态非法，message 即原因。
 */

export interface ChatRoom {
  id: number
  group_name: string
  visibility: 'public' | 'private'
  member_count: number
  created_by: string | null
  created_at: string
  dissolved_at: string | null
  dissolved_by: string | null
  last_message_at: string | null
}

export interface ChatRoomMessage {
  id: number
  sender_id: string | null
  sender_username: string | null
  body: string
  created_at: string
  deleted_at: string | null
  recalled_by: string | null
  recalled_at: string | null
  reply_to_id: number | null
  forwarded_from_message_id: number | null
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

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function asChatRoom(x: Record<string, unknown>): ChatRoom {
  return {
    id: num(x.id),
    group_name: String(x.group_name ?? ''),
    visibility: x.visibility === 'public' ? 'public' : 'private',
    member_count: num(x.member_count),
    created_by: typeof x.created_by === 'string' ? x.created_by : null,
    created_at: String(x.created_at ?? ''),
    dissolved_at: typeof x.dissolved_at === 'string' ? x.dissolved_at : null,
    dissolved_by: typeof x.dissolved_by === 'string' ? x.dissolved_by : null,
    last_message_at: typeof x.last_message_at === 'string' ? x.last_message_at : null
  }
}

function asChatRoomMessage(x: Record<string, unknown>): ChatRoomMessage {
  return {
    id: num(x.id),
    sender_id: typeof x.sender_id === 'string' ? x.sender_id : null,
    sender_username: typeof x.sender_username === 'string' ? x.sender_username : null,
    body: String(x.body ?? ''),
    created_at: String(x.created_at ?? ''),
    deleted_at: typeof x.deleted_at === 'string' ? x.deleted_at : null,
    recalled_by: typeof x.recalled_by === 'string' ? x.recalled_by : null,
    recalled_at: typeof x.recalled_at === 'string' ? x.recalled_at : null,
    reply_to_id: typeof x.reply_to_id === 'number' ? x.reply_to_id : null,
    forwarded_from_message_id: typeof x.forwarded_from_message_id === 'number' ? x.forwarded_from_message_id : null
  }
}

export type RpcResult<T> = { data: T | null; error: string | null; errorCode: string | null }

/** 498：后台群列表。p_include_dissolved=true 时含已解散群（只读查看 + 恢复入口）。 */
export async function adminListRooms(
  includeDissolved: boolean,
  limit = 50,
  offset = 0
): Promise<RpcResult<{ rooms: ChatRoom[]; total: number }>> {
  const { data, error } = await supabase.rpc('admin_list_rooms', {
    p_include_dissolved: includeDissolved,
    p_limit: limit,
    p_offset: offset
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const rooms = Array.isArray(obj.rooms) ? (obj.rooms as Record<string, unknown>[]).map(asChatRoom) : []
  return { data: { rooms, total: num(obj.total) }, error: null, errorCode: null }
}

/** 498：后台建群。群名 1~40 字；创建者本人自动为群主，可单独成群；上限 50 人。 */
export async function adminCreateRoom(
  groupName: string,
  visibility: 'public' | 'private',
  memberIds: string[]
): Promise<RpcResult<number>> {
  const { data, error } = await supabase.rpc('admin_create_room', {
    p_group_name: groupName,
    p_visibility: visibility,
    p_member_ids: memberIds
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: num(data), error: null, errorCode: null }
}

/** 498：改群公开 / 私有。已解散群报 22023。 */
export async function adminSetRoomVisibility(roomId: number, visibility: 'public' | 'private'): Promise<RpcResult<null>> {
  const { error } = await supabase.rpc('admin_set_room_visibility', { p_room_id: roomId, p_visibility: visibility })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: null, error: null, errorCode: null }
}

/** 499：解散群。理由 8~500 字；只软删（置 dissolved_at / dissolved_by），消息与成员行保留。 */
export async function adminDissolveRoom(roomId: number, reason: string): Promise<RpcResult<null>> {
  const { error } = await supabase.rpc('admin_dissolve_room', { p_room_id: roomId, p_reason: reason })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: null, error: null, errorCode: null }
}

/** 499：恢复已解散的群（清掉软删标记）。未解散的群恢复报 22023。 */
export async function adminRestoreRoom(roomId: number): Promise<RpcResult<null>> {
  const { error } = await supabase.rpc('admin_restore_room', { p_room_id: roomId })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: null, error: null, errorCode: null }
}

/** 498：后台加人。不限好友关系；已解散群 / 满 50 人报 22023；重复加的不计入。返回新增人数。 */
export async function adminRoomAddMember(roomId: number, memberIds: string[]): Promise<RpcResult<number>> {
  const { data, error } = await supabase.rpc('admin_room_add_member', { p_room_id: roomId, p_member_ids: memberIds })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: num(data), error: null, errorCode: null }
}

/** 498：后台移人。群主不能直接移（须先转让群主，报 22023）；不在群里报 22023。 */
export async function adminRoomRemoveMember(roomId: number, targetProfileId: string): Promise<RpcResult<null>> {
  const { error } = await supabase.rpc('admin_room_remove_member', {
    p_room_id: roomId,
    p_target_profile_id: targetProfileId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: null, error: null, errorCode: null }
}

/**
 * 498：群禁言。理由 8~500 字；时长只许 1 / 24 / 72 / 168 小时或永久（null）；
 * 只针对普通成员（role='member'），不禁管理员、不禁自己。返回禁言记录 id。
 */
export async function adminRoomMuteMember(
  roomId: number,
  targetProfileId: string,
  reason: string,
  durationHours: number | null
): Promise<RpcResult<string>> {
  const { data, error } = await supabase.rpc('admin_room_mute_member', {
    p_room_id: roomId,
    p_target_profile_id: targetProfileId,
    p_reason: reason,
    p_duration_hours: durationHours
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: typeof data === 'string' ? data : String(data ?? ''), error: null, errorCode: null }
}

/** 498：解除群禁言。理由 1~500 字；没禁言报 22023。 */
export async function adminRoomUnmuteMember(
  roomId: number,
  targetProfileId: string,
  reason: string
): Promise<RpcResult<null>> {
  const { error } = await supabase.rpc('admin_room_unmute_member', {
    p_room_id: roomId,
    p_target_profile_id: targetProfileId,
    p_reason: reason
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: null, error: null, errorCode: null }
}

/**
 * 498 / 499：备查读任意群（含已解散）的消息原文，倒序；p_before_id 用于翻页。
 * 撤回过的消息 body 为 ''，原文摘要只在 admin_audit_logs 里，不在此返回。
 */
export async function adminListRoomMessages(
  roomId: number,
  limit = 50,
  beforeId: number | null = null
): Promise<RpcResult<ChatRoomMessage[]>> {
  const { data, error } = await supabase.rpc('admin_list_room_messages', {
    p_room_id: roomId,
    p_limit: limit,
    p_before_id: beforeId
  })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  const obj = (data ?? {}) as Record<string, unknown>
  const messages = Array.isArray(obj.messages)
    ? (obj.messages as Record<string, unknown>[]).map(asChatRoomMessage)
    : []
  return { data: messages, error: null, errorCode: null }
}

/**
 * 500：管理员撤回群消息。行不删：body 清空 + deleted_at / recalled_by /
 * recalled_at 置值；非本人撤回写 admin_audit_logs。已撤回的再撤回报 42501；
 * 私聊消息不走这里（报 22023，仍用 delete_chat_message）。
 */
export async function recallRoomMessage(messageId: number, reason: string | null): Promise<RpcResult<null>> {
  const { error } = await supabase.rpc('recall_room_message', { p_message_id: messageId, p_reason: reason })
  if (error) return { data: null, error: rpcErrMsg(error), errorCode: rpcErrCode(error) }
  return { data: null, error: null, errorCode: null }
}
