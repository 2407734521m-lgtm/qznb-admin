import { supabase } from '@/utils/supabase'

// 审批流可视化编辑器（工单 #55 第 4 批，wo55-435~444）——后端 RPC 集中封装。
// 后端契约（表 approval_flows + 8 个 RPC）：若后端函数名/签名最终有出入，
// 只改这一个文件；画布与列表都不直接调 supabase.rpc('admin_*approval_flow*')。

export type FlowNodeType = 'submitter' | 'approver' | 'condition' | 'action'

export interface FlowCondition {
  field: 'requested_role' | 'action_type'
  op: 'eq' | 'ne'
  value: string
}

export interface FlowNodeData {
  label: string
  approver_role?: 'admin' | 'super_admin'
  action?: 'approve' | 'reject'
  condition?: FlowCondition
}

export interface FlowNode {
  id: string
  type: FlowNodeType
  position: { x: number; y: number }
  data: FlowNodeData
}

export interface FlowEdge {
  id: string
  source: string
  target: string
  label?: string
  data?: { branch?: 'true' | 'false' }
}

export interface ApprovalFlow {
  id: string
  name: string
  flow_type: string
  nodes: FlowNode[]
  edges: FlowEdge[]
  is_enabled: boolean
  created_at: string
  updated_at: string
}

export interface FlowValidation {
  valid: boolean
  errors: string[]
}

export interface FlowCurrentNode {
  flow_id: string | null
  flow_name?: string | null
  node_id?: string | null
  node_type?: string | null
  node_label?: string | null
}

export interface FlowTypeOption {
  value: string
  label: string
}

export const FLOW_NODE_TYPE_LABEL: Record<FlowNodeType, string> = {
  submitter: '提交人',
  approver: '审批人',
  condition: '条件分支',
  action: '通过 / 驳回动作'
}

export const FLOW_NODE_TYPE_DEFAULT_LABEL: Record<FlowNodeType, string> = {
  submitter: '提交人',
  approver: '审批人',
  condition: '条件分支',
  action: '通过'
}

/** 已知审批动作类型（admin_list_approval_flow_types 读不到时的兜底）。 */
export const FALLBACK_FLOW_TYPES: FlowTypeOption[] = [
  { value: 'delete_member_account', label: '永久删除成员账号' },
  { value: 'set_role', label: '调整成员角色' }
]

export function flowTypeLabel(value: string, options: FlowTypeOption[]): string {
  return options.find((o) => o.value === value)?.label ?? value
}

function errMsg(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return String(e)
}

function asFlowNodes(v: unknown): FlowNode[] {
  if (!Array.isArray(v)) return []
  return v.filter((n): n is FlowNode => !!n && typeof (n as FlowNode).id === 'string')
}

function asFlowEdges(v: unknown): FlowEdge[] {
  if (!Array.isArray(v)) return []
  return v.filter((e): e is FlowEdge => !!e && typeof (e as FlowEdge).id === 'string')
}

function normalizeFlow(r: Record<string, unknown>): ApprovalFlow | null {
  if (typeof r.id !== 'string' || !r.id) return null
  return {
    id: r.id,
    name: typeof r.name === 'string' ? r.name : '',
    flow_type: typeof r.flow_type === 'string' ? r.flow_type : '',
    nodes: asFlowNodes(r.nodes),
    edges: asFlowEdges(r.edges),
    is_enabled: r.is_enabled === true,
    created_at: typeof r.created_at === 'string' ? r.created_at : '',
    updated_at: typeof r.updated_at === 'string' ? r.updated_at : ''
  }
}

export async function listApprovalFlows(): Promise<ApprovalFlow[]> {
  const { data, error } = await supabase.rpc('admin_list_approval_flows')
  if (error) throw new Error(errMsg(error))
  if (!Array.isArray(data)) throw new Error('返回格式异常。')
  return (data as Array<Record<string, unknown>>)
    .map(normalizeFlow)
    .filter((f): f is ApprovalFlow => f !== null)
}

export async function listApprovalFlowTypes(): Promise<FlowTypeOption[]> {
  const { data, error } = await supabase.rpc('admin_list_approval_flow_types')
  if (error) throw new Error(errMsg(error))
  if (!Array.isArray(data)) throw new Error('返回格式异常。')
  const out: FlowTypeOption[] = []
  for (const item of data as Array<unknown>) {
    if (typeof item === 'string' && item) {
      out.push({ value: item, label: item })
    } else if (item && typeof item === 'object') {
      const r = item as Record<string, unknown>
      const value = r.value ?? r.flow_type ?? r.type ?? r.action_type
      if (typeof value === 'string' && value) {
        out.push({
          value,
          label: typeof r.label === 'string' && r.label ? r.label : value
        })
      }
    }
  }
  return out.length ? out : FALLBACK_FLOW_TYPES
}

export async function validateApprovalFlow(nodes: FlowNode[], edges: FlowEdge[]): Promise<FlowValidation> {
  const { data, error } = await supabase.rpc('validate_approval_flow', {
    p_nodes: nodes,
    p_edges: edges
  })
  if (error) throw new Error(errMsg(error))
  const payload = data as { valid?: unknown; errors?: unknown } | null
  return {
    valid: payload?.valid === true,
    errors: Array.isArray(payload?.errors) ? payload.errors.map((e) => String(e)) : []
  }
}

export async function createApprovalFlow(
  name: string,
  flowType: string,
  nodes: FlowNode[],
  edges: FlowEdge[]
): Promise<string> {
  const { data, error } = await supabase.rpc('admin_create_approval_flow', {
    p_name: name,
    p_flow_type: flowType,
    p_nodes: nodes,
    p_edges: edges
  })
  if (error) throw new Error(errMsg(error))
  if (typeof data !== 'string' || !data) throw new Error('返回格式异常。')
  return data
}

export async function updateApprovalFlow(
  flowId: string,
  name: string,
  flowType: string,
  nodes: FlowNode[],
  edges: FlowEdge[]
): Promise<void> {
  const { data, error } = await supabase.rpc('admin_update_approval_flow', {
    p_flow_id: flowId,
    p_name: name,
    p_flow_type: flowType,
    p_nodes: nodes,
    p_edges: edges
  })
  if (error) throw new Error(errMsg(error))
  if (data === false) throw new Error('该流程图不存在，可能已被删除。')
}

export async function deleteApprovalFlow(flowId: string): Promise<void> {
  const { data, error } = await supabase.rpc('admin_delete_approval_flow', { p_flow_id: flowId })
  if (error) throw new Error(errMsg(error))
  if (data === false) throw new Error('该流程图不存在，可能已被删除。')
}

export async function setApprovalFlowEnabled(flowId: string, enabled: boolean): Promise<void> {
  const { data, error } = await supabase.rpc('admin_set_approval_flow_enabled', {
    p_flow_id: flowId,
    p_enabled: enabled
  })
  if (error) throw new Error(errMsg(error))
  if (data === false) throw new Error('该流程图不存在，可能已被删除。')
}

export async function getFlowCurrentNode(requestId: string): Promise<FlowCurrentNode> {
  const { data, error } = await supabase.rpc('admin_get_flow_current_node', { p_request_id: requestId })
  if (error) throw new Error(errMsg(error))
  const payload = (data ?? {}) as Record<string, unknown>
  return {
    flow_id: typeof payload.flow_id === 'string' ? payload.flow_id : null,
    flow_name: typeof payload.flow_name === 'string' ? payload.flow_name : null,
    node_id: typeof payload.node_id === 'string' ? payload.node_id : null,
    node_type: typeof payload.node_type === 'string' ? payload.node_type : null,
    node_label: typeof payload.node_label === 'string' ? payload.node_label : null
  }
}
