import { supabase } from '@/utils/supabase'

/**
 * 问卷调查 / 投票系统（工单 #55 第 9 批，wo55-481~490）管理后台 RPC 封装。
 *
 * 契约唯一依据：主站 qznb 仓 docs/wo55-big9-survey-contract.md（后端 PR #1176，
 * 迁移 20261220130000_wo55_big9_surveys.sql 已落生产库；管理员列表
 * admin_list_surveys 见补丁迁移 20261220140000_wo55_big9_admin_list_surveys.sql，
 * 后端 PR #1177）。不自拟 RPC 名、参数名、返回值形状或错误码。
 *
 * 思路只借 Formbricks 的问卷模型（问题列表 + 跳转规则 + 匿名限答 + 聚合统计），
 * 不抄任何 AGPL 代码；本文件与对应页签全部自写，详见 THIRD_PARTY_NOTICES.md。
 *
 * 错误分流（契约通则）：error.code 为 42501 时看 message——
 *   'not logged in' 是登录失效；'not authorized' 是非管理员 / 未完成二级 PIN；
 *   'results not published' 是进行中问卷结果未公示（前端文案“结果将于截止后公示”，
 *   不要当登录失效处理）。22023 为参数或业务校验失败，message 即后端中文以外短句。
 * 统计绝不返回成员 id（490 硬要求），前端也不从任何地方拼提交人。
 */

export type SurveyKind = 'survey' | 'vote'
export type SurveyStatus = 'draft' | 'open' | 'closed'
export type QuestionType = 'single' | 'multiple' | 'text' | 'rating' | 'ranking'

export interface SurveyJump {
  answer: string
  target: string
}

export interface SurveyQuestion {
  id: string
  type: QuestionType
  prompt: string
  options?: string[]
  max?: number
  max_length?: number
  jumps?: SurveyJump[]
}

export interface SurveyRow {
  id: number
  title: string
  description: string
  kind: SurveyKind
  is_anonymous: boolean
  status: SurveyStatus
  ends_at: string | null
  created_at: string
  created_by?: string
  response_count: number
  mine_submitted: boolean
  questions?: SurveyQuestion[]
}

export interface SurveyResultQuestion {
  id: string
  prompt: string
  type: QuestionType
  total: number
  distribution?: Array<{ option?: string; value?: number; count?: number; average_rank?: number; first_place_count?: number }>
  average?: number
  answered_count?: number
}

export interface SurveyResults {
  survey_id: number
  title: string
  kind: SurveyKind
  status: SurveyStatus
  total_responses: number
  questions: SurveyResultQuestion[]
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

function asRows<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  return []
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function asSurveyRow(x: Record<string, unknown>): SurveyRow {
  return {
    id: num(x.id),
    title: String(x.title ?? ''),
    description: String(x.description ?? ''),
    kind: (x.kind === 'vote' ? 'vote' : 'survey') as SurveyKind,
    is_anonymous: Boolean(x.is_anonymous),
    status: (x.status as SurveyStatus) ?? 'draft',
    ends_at: typeof x.ends_at === 'string' ? x.ends_at : null,
    created_at: String(x.created_at ?? ''),
    created_by: typeof x.created_by === 'string' ? x.created_by : undefined,
    response_count: num(x.response_count),
    mine_submitted: Boolean(x.mine_submitted),
    questions: Array.isArray(x.questions) ? (x.questions as SurveyQuestion[]) : undefined
  }
}

/** 486：管理员读全部问卷列表（含草稿）。仅 admin / super_admin。 */
export async function adminListSurveys(): Promise<{ surveys: SurveyRow[]; error: string | null; errorCode: string | null }> {
  const { data, error } = await supabase.rpc('admin_list_surveys')
  if (error) return { surveys: [], error: rpcErrMsg(error, '问卷列表加载失败。'), errorCode: rpcErrCode(error) }
  const d = (data ?? {}) as { surveys?: unknown }
  return { surveys: asRows<Record<string, unknown>>(d.surveys).map(asSurveyRow), error: null, errorCode: null }
}

/** 486：管理员建问卷 / 投票。p_status 只许 draft / open。 */
export async function createSurvey(input: {
  title: string
  description?: string
  questions: SurveyQuestion[]
  kind: SurveyKind
  is_anonymous: boolean
  ends_at?: string | null
  status: 'draft' | 'open'
}): Promise<{ id: number | null; error: string | null; errorCode: string | null }> {
  const { data, error } = await supabase.rpc('create_survey', {
    p_title: input.title,
    p_description: input.description ?? '',
    p_questions: input.questions,
    p_kind: input.kind,
    p_is_anonymous: input.is_anonymous,
    p_ends_at: input.ends_at ?? null,
    p_status: input.status
  })
  if (error) return { id: null, error: rpcErrMsg(error, '创建失败。'), errorCode: rpcErrCode(error) }
  return { id: num(data), error: null, errorCode: null }
}

/** 487：管理员改问卷。只传要改的字段；有提交后问题/类型/匿名不可改（后端 22023）。 */
export async function updateSurvey(input: {
  survey_id: number
  title?: string | null
  description?: string | null
  questions?: SurveyQuestion[] | null
  kind?: SurveyKind | null
  is_anonymous?: boolean | null
  ends_at?: string | null
  clear_ends_at?: boolean
  status?: SurveyStatus | null
}): Promise<{ ok: boolean; error: string | null; errorCode: string | null }> {
  const { data, error } = await supabase.rpc('update_survey', {
    p_survey_id: input.survey_id,
    p_title: input.title ?? null,
    p_description: input.description ?? null,
    p_questions: input.questions ?? null,
    p_kind: input.kind ?? null,
    p_is_anonymous: input.is_anonymous ?? null,
    p_ends_at: input.ends_at ?? null,
    p_clear_ends_at: input.clear_ends_at ?? false,
    p_status: input.status ?? null
  })
  if (error) return { ok: false, error: rpcErrMsg(error, '保存失败。'), errorCode: rpcErrCode(error) }
  return { ok: Boolean(data), error: null, errorCode: null }
}

/** 487：读问卷详情（含 questions）。草稿对成员报 22023 survey not found。 */
export async function getSurvey(surveyId: number): Promise<{ survey: SurveyRow | null; error: string | null; errorCode: string | null }> {
  const { data, error } = await supabase.rpc('get_survey', { p_survey_id: surveyId })
  if (error) return { survey: null, error: rpcErrMsg(error, '问卷详情加载失败。'), errorCode: rpcErrCode(error) }
  return { survey: asSurveyRow((data ?? {}) as Record<string, unknown>), error: null, errorCode: null }
}

/** 484 / 490：统计。只返聚合，绝无成员 id；进行中对非管理员/创建人报 42501 results not published。 */
export async function surveyResults(surveyId: number): Promise<{ results: SurveyResults | null; error: string | null; errorCode: string | null }> {
  const { data, error } = await supabase.rpc('survey_results', { p_survey_id: surveyId })
  if (error) return { results: null, error: rpcErrMsg(error, '统计加载失败。'), errorCode: rpcErrCode(error) }
  const d = (data ?? {}) as Record<string, unknown>
  return {
    results: {
      survey_id: num(d.survey_id),
      title: String(d.title ?? ''),
      kind: (d.kind === 'vote' ? 'vote' : 'survey') as SurveyKind,
      status: (d.status as SurveyStatus) ?? 'open',
      total_responses: num(d.total_responses),
      questions: asRows<SurveyResultQuestion>(d.questions)
    },
    error: null,
    errorCode: null
  }
}

/** 状态中文名。 */
export function statusLabel(status: SurveyStatus): string {
  return status === 'draft' ? '草稿' : status === 'open' ? '进行中' : '已截止'
}

/** 类型中文名。 */
export function kindLabel(kind: SurveyKind): string {
  return kind === 'vote' ? '投票' : '问卷'
}

export function questionTypeLabel(type: QuestionType): string {
  return type === 'single'
    ? '单选'
    : type === 'multiple'
      ? '多选'
      : type === 'text'
        ? '填空'
        : type === 'rating'
          ? '评分'
          : '排序'
}

/** 校验问题数组（与后端同款口径，前端先拦一遍，后端再校验一次）。返回首条错误，无错返回 null。 */
export function validateQuestions(questions: SurveyQuestion[]): string | null {
  if (questions.length < 1 || questions.length > 100) return '问题须为 1~100 题。'
  const ids = new Set<string>()
  for (const q of questions) {
    if (!q.id || q.id.length > 64) return '每题 id 不可为空且不超过 64 字。'
    if (ids.has(q.id)) return `问题 id 重复：${q.id}。`
    ids.add(q.id)
    if (!q.prompt || q.prompt.length > 500) return '每题题干不可为空且不超过 500 字。'
    if (q.type === 'single' || q.type === 'multiple' || q.type === 'ranking') {
      const opts = q.options ?? []
      if (opts.length < 2 || opts.length > 20) return `「${q.prompt}」的选项须为 2~20 个。`
      if (opts.some((o) => !o || o.length > 100)) return `「${q.prompt}」的选项不可为空且不超过 100 字。`
      if (new Set(opts).size !== opts.length) return `「${q.prompt}」的选项不可重复。`
    }
    if (q.type === 'rating' && q.max !== undefined && (q.max < 3 || q.max > 10)) return `「${q.prompt}」的评分上限须为 3~10。`
    if (q.type === 'text' && q.max_length !== undefined && (q.max_length < 1 || q.max_length > 2000)) return `「${q.prompt}」的填空上限须为 1~2000。`
    for (const j of q.jumps ?? []) {
      if (q.type !== 'text' && q.type !== 'rating' && !(q.options ?? []).includes(j.answer)) {
        return `「${q.prompt}」的跳转答案须是该题选项之一。`
      }
      if (!j.answer) return `「${q.prompt}」的跳转答案不可为空。`
      if (j.target !== 'end' && !ids.has(j.target) && !questions.some((x) => x.id === j.target)) {
        return `「${q.prompt}」的跳转目标须是已存在的问题 id 或“end”。`
      }
      if (j.target === q.id) return `「${q.prompt}」的跳转目标不能是本题自己。`
    }
  }
  return null
}
