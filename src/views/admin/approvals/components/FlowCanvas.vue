<template>
  <div class="flow-canvas-wrap">
    <!-- 节点面板（438）：四种节点可拖进画布；窄屏只读时只做图例，不可拖。 -->
    <div v-if="!readonly" class="flow-palette">
      <div class="palette-title">节点面板（拖进画布）</div>
      <div class="palette-items">
        <div
          v-for="item in PALETTE"
          :key="item.type"
          class="palette-item"
          :class="`palette-${item.type}`"
          draggable="true"
          @dragstart="(e) => onDragStart(e, item.type)"
        >
          <span class="palette-dot" />
          {{ item.label }}
        </div>
      </div>
      <div class="palette-hint">拖节点到画布里；拖节点之间的圆点可连线；点节点改属性，点连线改分支 / 删除。</div>
    </div>
    <div v-else class="flow-palette flow-palette-readonly">
      <div class="palette-title">只读查看：可缩放平移，点节点看详情</div>
      <div class="palette-items">
        <div v-for="item in PALETTE" :key="item.type" class="palette-item" :class="`palette-${item.type}`">
          <span class="palette-dot" />
          {{ item.label }}
        </div>
      </div>
    </div>

    <div class="flow-canvas" @dragover.prevent @drop="onDrop">
      <VueFlow
        id="approval-flow-canvas"
        v-model:nodes="flowNodes"
        v-model:edges="flowEdges"
        :nodes-draggable="!readonly"
        :nodes-connectable="!readonly"
        :elements-selectable="true"
        :edges-updatable="!readonly"
        :zoom-on-scroll="true"
        :zoom-on-pinch="true"
        :pan-on-drag="true"
        fit-view-on-init
        @connect="onConnect"
        @node-click="onNodeClick"
        @edge-click="onEdgeClick"
      >
      </VueFlow>
    </div>

    <!-- 节点属性编辑 / 只读详情（438 / 443）：只读时输入全禁用、无保存按钮。 -->
    <ElDialog
      v-model="nodeDialogOpen"
      :title="readonly ? '节点详情' : '编辑节点'"
      width="420px"
      :close-on-click-modal="false"
      @close="closeNodeDialog"
    >
      <div v-if="nodeDraft" class="node-form">
        <div class="form-row">
          <span class="form-label">节点类型</span>
          <span>{{ FLOW_NODE_TYPE_LABEL[nodeDraft.type] }}</span>
        </div>
        <div class="form-row">
          <span class="form-label">名称</span>
          <ElInput v-model="nodeDraft.data.label" :disabled="readonly" maxlength="40" placeholder="节点名称" />
        </div>
        <div v-if="nodeDraft.type === 'approver'" class="form-row">
          <span class="form-label">审批人角色</span>
          <ElSelect v-model="nodeDraft.data.approver_role" :disabled="readonly" placeholder="选择审批人角色">
            <ElOption label="内容管理员" value="admin" />
            <ElOption label="超级管理员" value="super_admin" />
          </ElSelect>
        </div>
        <div v-if="nodeDraft.type === 'action'" class="form-row">
          <span class="form-label">动作</span>
          <ElSelect v-model="nodeDraft.data.action" :disabled="readonly" placeholder="选择动作">
            <ElOption label="通过" value="approve" />
            <ElOption label="驳回" value="reject" />
          </ElSelect>
        </div>
        <template v-if="nodeDraft.type === 'condition' && nodeDraft.data.condition">
          <div class="form-row">
            <span class="form-label">条件字段</span>
            <ElSelect v-model="nodeDraft.data.condition.field" :disabled="readonly" placeholder="选择字段">
              <ElOption label="申请的角色" value="requested_role" />
              <ElOption label="审批动作类型" value="action_type" />
            </ElSelect>
          </div>
          <div class="form-row">
            <span class="form-label">比较方式</span>
            <ElSelect v-model="nodeDraft.data.condition.op" :disabled="readonly" placeholder="选择比较方式">
              <ElOption label="等于" value="eq" />
              <ElOption label="不等于" value="ne" />
            </ElSelect>
          </div>
          <div class="form-row">
            <span class="form-label">比较值</span>
            <ElInput v-model="nodeDraft.data.condition.value" :disabled="readonly" maxlength="60" placeholder="如：admin / delete_member_account" />
          </div>
        </template>
      </div>
      <template #footer>
        <ElButton v-if="!readonly && nodeDraft" type="danger" plain @click="deleteNode">删除节点</ElButton>
        <ElButton @click="closeNodeDialog">{{ readonly ? '关闭' : '取消' }}</ElButton>
        <ElButton v-if="!readonly" type="primary" @click="applyNodeDraft">保存</ElButton>
      </template>
    </ElDialog>

    <!-- 连线编辑：改分支标签 / 删除连线；只读时只看。 -->
    <ElDialog v-model="edgeDialogOpen" :title="readonly ? '连线详情' : '编辑连线'" width="420px" :close-on-click-modal="false" @close="closeEdgeDialog">
      <div v-if="edgeDraft" class="node-form">
        <div class="form-row">
          <span class="form-label">从</span>
          <span>{{ nodeLabelById(edgeDraft.source) }}</span>
        </div>
        <div class="form-row">
          <span class="form-label">到</span>
          <span>{{ nodeLabelById(edgeDraft.target) }}</span>
        </div>
        <div class="form-row">
          <span class="form-label">分支</span>
          <ElSelect v-model="edgeDraft.branch" :disabled="readonly" placeholder="无分支" clearable>
            <ElOption label="条件成立（true）" value="true" />
            <ElOption label="条件不成立（false）" value="false" />
          </ElSelect>
        </div>
        <div class="form-row">
          <span class="form-label">连线文字</span>
          <ElInput v-model="edgeDraft.label" :disabled="readonly" maxlength="20" placeholder="如：通过 / 不通过" clearable />
        </div>
      </div>
      <template #footer>
        <ElButton v-if="!readonly && edgeDraft" type="danger" plain @click="deleteEdge">删除连线</ElButton>
        <ElButton @click="closeEdgeDialog">{{ readonly ? '关闭' : '取消' }}</ElButton>
        <ElButton v-if="!readonly" type="primary" @click="applyEdgeDraft">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { VueFlow, useVueFlow } from '@vue-flow/core'
  import type { Connection, Edge, EdgeMouseEvent, Node, NodeMouseEvent } from '@vue-flow/core'
  import '@vue-flow/core/dist/style.css'
  import { ElMessage } from 'element-plus'
  import {
    FLOW_NODE_TYPE_DEFAULT_LABEL,
    FLOW_NODE_TYPE_LABEL,
    type FlowEdge,
    type FlowNode,
    type FlowNodeType
  } from '@/utils/approvalFlows'

  const props = defineProps<{
    nodes: FlowNode[]
    edges: FlowEdge[]
    readonly: boolean
  }>()

  const emit = defineEmits<{
    'update:nodes': [nodes: FlowNode[]]
    'update:edges': [edges: FlowEdge[]]
  }>()

  const PALETTE: { type: FlowNodeType; label: string }[] = [
    { type: 'submitter', label: '提交人' },
    { type: 'approver', label: '审批人' },
    { type: 'condition', label: '条件分支' },
    { type: 'action', label: '通过 / 驳回动作' }
  ]

  // useVueFlow 与 <VueFlow id="approval-flow-canvas"> 共用同一个 id，
  // 拿到的 screenToFlowCoordinate 与画布是同一份 store。
  const { screenToFlowCoordinate } = useVueFlow('approval-flow-canvas')

  // ---- 契约格式（type 为业务类型）与 Vue Flow 格式（type 为节点组件类型）的互转 ----
  // Vue Flow 的节点 type 一律用 'default'（默认节点只渲染 data.label）；
  // 业务类型存在 data.nodeType 里，颜色用 class 区分；存表前再转回契约格式。
  type FlowNodeData = FlowNode['data'] & { nodeType: FlowNodeType }

  function toFlowNode(n: FlowNode): Node<FlowNodeData> {
    return {
      id: n.id,
      type: 'default',
      position: { ...n.position },
      data: { ...n.data, nodeType: n.type },
      class: `flow-node-${n.type}`
    }
  }

  function toFlowEdge(e: FlowEdge): Edge {
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      data: e.data ? { ...e.data } : undefined
    }
  }

  function fromFlowNode(n: Node<FlowNodeData>): FlowNode {
    const { nodeType, ...data } = n.data ?? { nodeType: 'submitter' as FlowNodeType, label: '' }
    return {
      id: n.id,
      type: nodeType,
      position: { x: n.position.x, y: n.position.y },
      data
    }
  }

  function fromFlowEdge(e: Edge): FlowEdge {
    const out: FlowEdge = { id: e.id, source: e.source, target: e.target }
    if (typeof e.label === 'string' && e.label) out.label = e.label
    const branch = (e.data as { branch?: unknown } | undefined)?.branch
    if (branch === 'true' || branch === 'false') out.data = { branch }
    return out
  }

  const flowNodes = ref<Node<FlowNodeData>[]>([])
  const flowEdges = ref<Edge[]>([])
  let nodeSeq = 0

  // 父级 nodes/edges 变化时同步进画布（JSON 相同不重复写，避免回环）。
  watch(
    () => props.nodes,
    (nodes) => {
      const next = nodes.map(toFlowNode)
      if (JSON.stringify(next) !== JSON.stringify(flowNodes.value)) flowNodes.value = next
    },
    { deep: true, immediate: true }
  )
  watch(
    () => props.edges,
    (edges) => {
      const next = edges.map(toFlowEdge)
      if (JSON.stringify(next) !== JSON.stringify(flowEdges.value)) flowEdges.value = next
    },
    { deep: true, immediate: true }
  )

  // 画布内拖动 / 连线 / 改属性后，把契约格式回传给父级。
  watch(
    flowNodes,
    (nodes) => {
      const next = nodes.map(fromFlowNode)
      if (JSON.stringify(next) !== JSON.stringify(props.nodes)) emit('update:nodes', next)
    },
    { deep: true }
  )
  watch(
    flowEdges,
    (edges) => {
      const next = edges.map(fromFlowEdge)
      if (JSON.stringify(next) !== JSON.stringify(props.edges)) emit('update:edges', next)
    },
    { deep: true }
  )

  function defaultDataFor(type: FlowNodeType): FlowNode['data'] {
    if (type === 'approver') return { label: FLOW_NODE_TYPE_DEFAULT_LABEL[type], approver_role: 'admin' }
    if (type === 'action') return { label: FLOW_NODE_TYPE_DEFAULT_LABEL[type], action: 'approve' }
    if (type === 'condition')
      return {
        label: FLOW_NODE_TYPE_DEFAULT_LABEL[type],
        condition: { field: 'requested_role', op: 'eq', value: 'admin' }
      }
    return { label: FLOW_NODE_TYPE_DEFAULT_LABEL[type] }
  }

  function onDragStart(e: DragEvent, type: FlowNodeType) {
    if (props.readonly) return
    e.dataTransfer?.setData('application/vueflow', type)
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
  }

  function onDrop(e: DragEvent) {
    if (props.readonly) return
    const type = e.dataTransfer?.getData('application/vueflow') as FlowNodeType | ''
    if (type !== 'submitter' && type !== 'approver' && type !== 'condition' && type !== 'action') return
    const position = screenToFlowCoordinate({ x: e.clientX, y: e.clientY })
    nodeSeq++
    const id = `n-${Date.now()}-${nodeSeq}`
    flowNodes.value = [
      ...flowNodes.value,
      toFlowNode({ id, type, position: { x: position.x, y: position.y }, data: defaultDataFor(type) })
    ]
  }

  function onConnect(connection: Connection) {
    if (props.readonly) return
    if (!connection.source || !connection.target) return
    if (connection.source === connection.target) {
      ElMessage.warning('不能把节点连到自己。')
      return
    }
    if (flowEdges.value.some((e) => e.source === connection.source && e.target === connection.target)) {
      ElMessage.warning('这两个节点之间已经有连线了。')
      return
    }
    flowEdges.value = [
      ...flowEdges.value,
      {
        id: `e-${connection.source}-${connection.target}-${Date.now()}`,
        source: connection.source,
        target: connection.target
      }
    ]
  }

  // ---- 节点属性编辑 ----
  const nodeDialogOpen = ref(false)
  const nodeDraft = ref<FlowNode | null>(null)

  function onNodeClick({ node }: NodeMouseEvent) {
    const found = flowNodes.value.find((n) => n.id === node.id)
    if (!found) return
    nodeDraft.value = JSON.parse(JSON.stringify(fromFlowNode(found))) as FlowNode
    nodeDialogOpen.value = true
  }

  function closeNodeDialog() {
    nodeDialogOpen.value = false
    nodeDraft.value = null
  }

  function applyNodeDraft() {
    const draft = nodeDraft.value
    if (!draft) return
    const label = draft.data.label.trim()
    if (!label) {
      ElMessage.warning('请先填节点名称。')
      return
    }
    draft.data.label = label
    flowNodes.value = flowNodes.value.map((n) => (n.id === draft.id ? toFlowNode(draft) : n))
    closeNodeDialog()
  }

  function deleteNode() {
    if (!nodeDraft.value) return
    const id = nodeDraft.value.id
    flowNodes.value = flowNodes.value.filter((n) => n.id !== id)
    flowEdges.value = flowEdges.value.filter((e) => e.source !== id && e.target !== id)
    closeNodeDialog()
  }

  // ---- 连线编辑 ----
  const edgeDialogOpen = ref(false)
  const edgeDraft = ref<{ id: string; source: string; target: string; label: string; branch: string } | null>(null)

  function nodeLabelById(id: string): string {
    return flowNodes.value.find((n) => n.id === id)?.data?.label ?? id
  }

  function onEdgeClick({ edge }: EdgeMouseEvent) {
    const branch = (edge.data as { branch?: unknown } | undefined)?.branch
    edgeDraft.value = {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: typeof edge.label === 'string' ? edge.label : '',
      branch: branch === 'true' || branch === 'false' ? branch : ''
    }
    edgeDialogOpen.value = true
  }

  function closeEdgeDialog() {
    edgeDialogOpen.value = false
    edgeDraft.value = null
  }

  function applyEdgeDraft() {
    if (!edgeDraft.value) return
    const draft = edgeDraft.value
    flowEdges.value = flowEdges.value.map((e) => {
      if (e.id !== draft.id) return e
      const next: Edge = { ...e }
      if (draft.label.trim()) next.label = draft.label.trim()
      else delete next.label
      if (draft.branch === 'true' || draft.branch === 'false') next.data = { branch: draft.branch }
      else delete next.data
      return next
    })
    closeEdgeDialog()
  }

  function deleteEdge() {
    if (!edgeDraft.value) return
    flowEdges.value = flowEdges.value.filter((e) => e.id !== edgeDraft.value?.id)
    closeEdgeDialog()
  }
</script>

<style scoped>
  .flow-canvas-wrap {
    display: flex;
    flex-direction: column;
    gap: var(--deai-space-2);
  }

  .flow-palette {
    border: 1px dashed var(--el-border-color);
    border-radius: 8px;
    padding: var(--deai-space-1) var(--deai-space-2);
  }

  .palette-title {
    font-size: 13px;
    font-weight: 700;
    margin-bottom: 8px;
  }

  .palette-items {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .palette-item {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    font-size: 13px;
    border: 1px solid var(--el-border-color);
    border-radius: 6px;
    padding: var(--deai-space-1) var(--deai-space-1);
    cursor: grab;
    background: var(--el-bg-color);
  }

  .flow-palette-readonly .palette-item {
    cursor: default;
  }

  .palette-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .palette-submitter .palette-dot {
    background: #909399;
  }

  .palette-approver .palette-dot {
    background: #409eff;
  }

  .palette-condition .palette-dot {
    background: #e6a23c;
  }

  .palette-action .palette-dot {
    background: #67c23a;
  }

  .palette-hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 8px;
  }

  .flow-canvas {
    height: 480px;
    border: 1px solid var(--el-border-color);
    border-radius: 8px;
    overflow: hidden;
    background: var(--el-bg-color-page);
  }

  .node-form {
    display: flex;
    flex-direction: column;
    gap: var(--deai-space-2);
  }

  .form-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .form-label {
    font-size: 13px;
    flex-shrink: 0;
    width: 72px;
  }

  .form-row .el-select,
  .form-row .el-input {
    flex: 1;
    min-width: 0;
  }

  /* 节点按业务类型着色：默认节点只渲染 data.label，颜色走 class。 */
  .flow-canvas :deep(.vue-flow__node.flow-node-submitter) {
    background: #f4f4f5;
    border-color: #909399;
  }

  .flow-canvas :deep(.vue-flow__node.flow-node-approver) {
    background: #ecf5ff;
    border-color: #409eff;
  }

  .flow-canvas :deep(.vue-flow__node.flow-node-condition) {
    background: #fdf6ec;
    border-color: #e6a23c;
  }

  .flow-canvas :deep(.vue-flow__node.flow-node-action) {
    background: #f0f9eb;
    border-color: #67c23a;
  }

  @media (max-width: 768px) {
    .flow-canvas {
      height: 380px;
    }
  }
</style>
