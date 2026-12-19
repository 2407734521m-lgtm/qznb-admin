<template>
  <div class="approval-flows">
    <div class="art-card p-5 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">审批流程图</h3>
          <p class="text-xs text-g-500 mt-1">
            一张流程图对应一种审批动作类型；启用一张会自动停用同类型的其他图（以后端为准，开关后列表会刷新核对）。
          </p>
        </div>
        <div class="header-actions">
          <ElButton size="small" :loading="loading" @click="loadList">刷新</ElButton>
          <ElButton type="primary" :disabled="editorOpen" @click="startCreate">新建流程图</ElButton>
        </div>
      </div>
      <p v-if="loadError" class="err-text">读取失败：{{ loadError }}</p>
    </div>

    <!-- 新建 / 编辑器：名称 + 适用类型 + 画布 + 保存（先校验再写表，439） -->
    <div v-if="editorOpen" class="art-card p-5 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">{{ editingId ? '编辑流程图' : '新建流程图' }}</h3>
          <p class="text-xs text-g-500 mt-1">
            {{ isNarrow ? '手机端画布只读：可缩放平移、点节点看详情，不能拖拽、连线或编辑。' : '从左侧节点面板把节点拖进画布，拖节点圆点连线，点节点改属性。' }}
          </p>
        </div>
        <ElButton size="small" @click="closeEditor">取消</ElButton>
      </div>

      <div class="editor-fields">
        <div class="field-row">
          <span class="field-label">流程图名称</span>
          <ElInput v-model="editorName" placeholder="1~60 字，如：删号双人审批" maxlength="60" show-word-limit :disabled="isNarrow" />
        </div>
        <div class="field-row">
          <span class="field-label">适用类型</span>
          <ElSelect v-model="editorFlowType" placeholder="选择适用类型" :disabled="isNarrow" :loading="typesLoading">
            <ElOption v-for="o in flowTypeOptions" :key="o.value" :label="o.label" :value="o.value" />
          </ElSelect>
        </div>
        <div class="field-row">
          <span class="field-label">是否启用</span>
          <ElSwitch v-model="editorEnabled" active-text="启用" inactive-text="停用" :disabled="isNarrow" />
        </div>
      </div>

      <FlowCanvas v-model:nodes="editorNodes" v-model:edges="editorEdges" :readonly="isNarrow" />

      <ElAlert v-if="validationErrors.length" type="error" :closable="false" class="mt-4">
        <template #title>流程图不合法，尚未保存：</template>
        <ul class="validate-list">
          <li v-for="(err, idx) in validationErrors" :key="idx">{{ err }}</li>
        </ul>
      </ElAlert>
      <p v-if="editorError" class="err-text">{{ editorError }}</p>

      <div class="editor-actions">
        <ElButton type="primary" :loading="saveBusy" :disabled="isNarrow || saveBusy" :title="isNarrow ? '手机端只读，不能保存' : ''" @click="saveFlow">
          保存流程图
        </ElButton>
        <ElButton @click="closeEditor">取消</ElButton>
      </div>
    </div>

    <!-- 流程图列表 -->
    <div class="art-card p-5">
      <h3 class="text-base font-bold">全部流程图</h3>
      <p v-if="loading && !flows.length" class="empty-text">正在读取流程图…</p>
      <p v-else-if="!flows.length && !loadError" class="empty-text">还没有流程图，点右上角「新建流程图」创建一个。</p>
      <div v-else class="table-wrap">
        <ElTable :data="flows" stripe style="width: 100%" :min-width="560">
          <ElTableColumn prop="name" label="名称" min-width="160" show-overflow-tooltip />
          <ElTableColumn label="适用类型" min-width="150">
            <template #default="{ row }">{{ flowTypeLabel(row.flow_type, flowTypeOptions) }}</template>
          </ElTableColumn>
          <ElTableColumn label="是否启用" min-width="130">
            <template #default="{ row }">
              <ElSwitch
                :model-value="row.is_enabled"
                :loading="toggleBusyId === row.id"
                :disabled="toggleBusyId === row.id"
                active-text="启用"
                inactive-text="停用"
                @change="(v: string | number | boolean) => toggleEnabled(row, v === true)"
              />
            </template>
          </ElTableColumn>
          <ElTableColumn label="更新时间" min-width="170">
            <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作" min-width="180" fixed="right">
            <template #default="{ row }">
              <ElButton size="small" @click="startEdit(row)">编辑</ElButton>
              <ElButton size="small" type="danger" @click="deleteFlow(row)">删除</ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useMediaQuery } from '@vueuse/core'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import FlowCanvas from './FlowCanvas.vue'
  import {
    FALLBACK_FLOW_TYPES,
    createApprovalFlow,
    deleteApprovalFlow,
    flowTypeLabel,
    listApprovalFlowTypes,
    listApprovalFlows,
    setApprovalFlowEnabled,
    updateApprovalFlow,
    validateApprovalFlow,
    type ApprovalFlow,
    type FlowEdge,
    type FlowNode,
    type FlowTypeOption
  } from '@/utils/approvalFlows'

  // 443：窄屏（≤768px）画布只读，只做查看与点选节点看详情。
  const isNarrow = useMediaQuery('(max-width: 768px)')

  const flows = ref<ApprovalFlow[]>([])
  const loading = ref(false)
  const loadError = ref('')
  const flowTypeOptions = ref<FlowTypeOption[]>(FALLBACK_FLOW_TYPES)
  const typesLoading = ref(false)
  const toggleBusyId = ref<string | null>(null)

  // ---- 编辑器 ----
  const editorOpen = ref(false)
  const editingId = ref<string | null>(null)
  const editorName = ref('')
  const editorFlowType = ref('')
  const editorEnabled = ref(true)
  const editorNodes = ref<FlowNode[]>([])
  const editorEdges = ref<FlowEdge[]>([])
  const validationErrors = ref<string[]>([])
  const editorError = ref('')
  const saveBusy = ref(false)

  function formatTime(v: string | null): string {
    if (!v) return '时间未知'
    const d = new Date(v)
    if (Number.isNaN(d.getTime())) return '时间未知'
    return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  }

  function errText(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function loadTypes() {
    typesLoading.value = true
    try {
      flowTypeOptions.value = await listApprovalFlowTypes()
    } catch {
      // 适用类型读不到时用兜底（删号 / 改角色），不拦新建。
      flowTypeOptions.value = FALLBACK_FLOW_TYPES
    } finally {
      typesLoading.value = false
    }
  }

  async function loadList() {
    loading.value = true
    loadError.value = ''
    try {
      flows.value = await listApprovalFlows()
    } catch (e) {
      flows.value = []
      loadError.value = '流程图列表加载失败：' + errText(e) + '（后端流程图接口可能尚未部署。）'
    } finally {
      loading.value = false
    }
  }

  function blankFlow(): { nodes: FlowNode[]; edges: FlowEdge[] } {
    return {
      nodes: [{ id: `n-${Date.now()}`, type: 'submitter', position: { x: 40, y: 160 }, data: { label: '提交人' } }],
      edges: []
    }
  }

  function startCreate() {
    editingId.value = null
    editorName.value = ''
    editorFlowType.value = flowTypeOptions.value[0]?.value ?? ''
    editorEnabled.value = true
    const blank = blankFlow()
    editorNodes.value = blank.nodes
    editorEdges.value = blank.edges
    validationErrors.value = []
    editorError.value = ''
    editorOpen.value = true
  }

  function startEdit(row: ApprovalFlow) {
    editingId.value = row.id
    editorName.value = row.name
    editorFlowType.value = row.flow_type
    editorEnabled.value = row.is_enabled
    editorNodes.value = JSON.parse(JSON.stringify(row.nodes)) as FlowNode[]
    editorEdges.value = JSON.parse(JSON.stringify(row.edges)) as FlowEdge[]
    validationErrors.value = []
    editorError.value = ''
    editorOpen.value = true
  }

  function closeEditor() {
    editorOpen.value = false
    editingId.value = null
    validationErrors.value = []
    editorError.value = ''
  }

  // 439：保存先调 validate，不合法把 errors 逐条展示、不保存；合法才调 create/update。
  async function saveFlow() {
    const name = editorName.value.trim()
    if (!name) {
      editorError.value = '请先填流程图名称。'
      return
    }
    if (!editorFlowType.value) {
      editorError.value = '请先选适用类型。'
      return
    }
    editorError.value = ''
    validationErrors.value = []
    saveBusy.value = true
    try {
      const validation = await validateApprovalFlow(editorNodes.value, editorEdges.value)
      if (!validation.valid) {
        validationErrors.value = validation.errors.length ? validation.errors : ['流程图不合法。']
        return
      }
      if (editingId.value) {
        const prev = flows.value.find((f) => f.id === editingId.value)
        await updateApprovalFlow(editingId.value, name, editorFlowType.value, editorNodes.value, editorEdges.value)
        // update 契约不带 is_enabled：启用态改过时再调一次启用接口同步。
        if (prev && prev.is_enabled !== editorEnabled.value) {
          await setApprovalFlowEnabled(editingId.value, editorEnabled.value)
        }
        ElMessage.success('流程图已更新。')
      } else {
        const id = await createApprovalFlow(name, editorFlowType.value, editorNodes.value, editorEdges.value)
        // create 契约不带 is_enabled：建完按编辑器的启用开关同步一次。
        await setApprovalFlowEnabled(id, editorEnabled.value)
        ElMessage.success('流程图已创建。')
      }
      closeEditor()
      await loadList()
    } catch (e) {
      editorError.value = '保存失败：' + errText(e)
    } finally {
      saveBusy.value = false
    }
  }

  async function deleteFlow(row: ApprovalFlow) {
    try {
      await ElMessageBox.confirm(`确定删除流程图「${row.name}」吗？删除后该类型的审批将不再走这张图。`, '删除流程图', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    try {
      await deleteApprovalFlow(row.id)
      ElMessage.success('流程图已删除。')
      if (editingId.value === row.id) closeEditor()
      await loadList()
    } catch (e) {
      ElMessage.error('删除失败：' + errText(e))
    }
  }

  // 442：启用一张自动停用同类型其他图（后端保证），开关后刷新列表核对。
  async function toggleEnabled(row: ApprovalFlow, enabled: boolean) {
    toggleBusyId.value = row.id
    try {
      await setApprovalFlowEnabled(row.id, enabled)
      ElMessage.success(enabled ? '流程图已启用，同类型其他图已自动停用。' : '流程图已停用。')
      await loadList()
    } catch (e) {
      ElMessage.error((enabled ? '启用' : '停用') + '失败：' + errText(e))
    } finally {
      toggleBusyId.value = null
    }
  }

  onMounted(async () => {
    await Promise.all([loadList(), loadTypes()])
  })
</script>

<style scoped>
  .header-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  .err-text {
    color: var(--el-color-danger);
    font-size: 13px;
    margin-top: 10px;
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: 24px 0;
  }

  .editor-fields {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 12px 0;
  }

  .field-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .field-label {
    font-size: 13px;
    flex-shrink: 0;
    width: 72px;
  }

  .field-row .el-select,
  .field-row .el-input {
    flex: 1;
    min-width: 0;
    max-width: 420px;
  }

  .validate-list {
    margin: 4px 0 0;
    padding-left: 18px;
    font-size: 13px;
  }

  .editor-actions {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }

  @media (max-width: 768px) {
    .field-row .el-select,
    .field-row .el-input {
      max-width: none;
    }
  }
</style>
