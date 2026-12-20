<template>
  <div class="admin-member-segments-page">
    <!-- 顶部说明卡 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">成员分群</h3>
          <p class="text-xs text-g-500 mt-1">
            分群是规则实时算人，不存静态名单：每次打开、预览或发送时都按当前规则重新算一遍人数，成员入班、换头像、上线后会自动进出分群。
          </p>
          <p class="text-xs text-g-500 mt-1">来源：PostHog Cohorts（分群）概念，MIT 许可证，详见仓库根目录 THIRD_PARTY_NOTICES.md。</p>
          <p v-if="!isSuper" class="text-xs mt-1 non-super-hint">
            仅超管可建/改/删分群：当前会话不是超管身份（或二级 PIN 未验证/已过期），新建、编辑、删除与启用 / 停用均已置灰（权限以后端为准，这里置灰只是提示）。
          </p>
        </div>
        <ElButton type="primary" :disabled="!isSuper" :title="isSuper ? '' : '需要超管权限'" @click="startCreate">
          新建分群
        </ElButton>
      </div>
    </div>

    <!-- 预置分群区（432） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">预置分群</h3>
          <p class="text-xs text-g-500 mt-1">系统自带的三条分群，可编辑、启用 / 停用，不可删除（前端拦住：预置分群的删除按钮已置灰；后端删除接口本身不禁预置，删预置请走后端约定）；停用后不会出现在发通知 / 发邮件的选分群下拉里。</p>
        </div>
        <ElButton size="small" :loading="loading" @click="loadList">刷新</ElButton>
      </div>

      <p v-if="loading && !segments.length" class="empty-text">正在读取分群…</p>
      <template v-else-if="loadError">
        <p class="empty-text error-text">{{ loadError }}</p>
        <div v-if="pinGateError" class="pin-relogin-wrap">
          <ElButton size="small" type="primary" :loading="reloginBusy" @click="reverifyPin">重新登录验证</ElButton>
        </div>
      </template>
      <p v-else-if="!presetSegments.length" class="empty-text">暂无预置分群。</p>

      <div v-else class="preset-list">
        <div v-for="seg in presetSegments" :key="seg.id" class="preset-item">
          <div class="preset-main">
            <div class="preset-name">
              {{ seg.name }}
              <ElTag type="info" size="small">预置</ElTag>
              <ElTag :type="seg.is_enabled ? 'success' : 'info'" size="small">{{ seg.is_enabled ? '已启用' : '已停用' }}</ElTag>
            </div>
            <div class="preset-desc">{{ presetDescription(seg.name) }}</div>
            <div class="preset-rule">{{ describeRules(seg.rules) }}</div>
            <div class="preset-count">实时命中 {{ seg.member_count.toLocaleString() }} 人</div>
          </div>
          <div class="preset-actions">
            <ElButton size="small" @click="viewSegment(seg)">查看规则</ElButton>
            <ElButton size="small" :disabled="!isSuper" :title="isSuper ? '' : '需要超管权限'" @click="startEdit(seg)">编辑</ElButton>
            <ElButton
              size="small"
              :type="seg.is_enabled ? 'warning' : 'primary'"
              :disabled="!isSuper || toggleBusyId === seg.id"
              :loading="toggleBusyId === seg.id"
              :title="isSuper ? '' : '需要超管权限'"
              @click="togglePreset(seg)"
            >
              {{ seg.is_enabled ? '停用' : '启用' }}
            </ElButton>
            <ElButton
              size="small"
              type="danger"
              :disabled="!isSuper || seg.is_preset"
              :title="!isSuper ? '需要超管权限' : seg.is_preset ? '预置分群不可删除' : ''"
              @click="deleteSegment(seg)"
            >
              删除
            </ElButton>
          </div>
        </div>
      </div>
    </div>

    <!-- 新建 / 编辑器（427）+ 实时预览（429） -->
    <div v-if="editorOpen" class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">{{ editingId ? '编辑分群' : '新建分群' }}</h3>
          <p class="text-xs text-g-500 mt-1">条件之间用“全部满足（AND）”或“任一满足（OR）”组合；字段切换时比较方式与值会联动清空。</p>
        </div>
        <ElButton size="small" @click="closeEditor">取消</ElButton>
      </div>

      <div class="editor-grid">
        <div class="editor-left">
          <div class="field-row">
            <span class="field-label">分群名称</span>
            <ElInput v-model="editorName" placeholder="1~60 字，如：好久没来的老成员" maxlength="60" show-word-limit />
          </div>
          <div class="field-row">
            <span class="field-label">条件关系</span>
            <ElRadioGroup v-model="editorLogic">
              <ElRadioButton value="and">全部满足（AND）</ElRadioButton>
              <ElRadioButton value="or">任一满足（OR）</ElRadioButton>
            </ElRadioGroup>
          </div>

          <div v-for="(cond, idx) in conditions" :key="idx" class="cond-row">
            <ElSelect v-model="cond.field" placeholder="字段" class="cond-field" @change="() => onFieldChange(cond)">
              <ElOption v-for="f in FIELD_DEFS" :key="f.key" :label="f.label" :value="f.key" />
            </ElSelect>
            <ElSelect v-model="cond.op" placeholder="比较方式" class="cond-op" @change="() => onOperatorChange(cond)">
              <ElOption v-for="op in operatorsFor(cond.field)" :key="op.value" :label="op.label" :value="op.value" />
            </ElSelect>
            <span class="cond-value">
              <ElInputNumber
                v-if="valueKind(cond) === 'int'"
                v-model="cond.value"
                :min="0"
                :step="1"
                :precision="0"
                placeholder="数字"
                controls-position="right"
              />
              <ElSelect v-else-if="valueKind(cond) === 'role'" v-model="cond.value" placeholder="选择角色">
                <ElOption label="成员" value="member" />
                <ElOption label="管理员" value="admin" />
                <ElOption label="超管" value="super_admin" />
              </ElSelect>
              <ElSelect v-else-if="valueKind(cond) === 'bool'" v-model="cond.value" placeholder="选择">
                <ElOption label="是" :value="true" />
                <ElOption label="否" :value="false" />
              </ElSelect>
              <span v-else class="text-xs text-g-500">无需填值</span>
            </span>
            <ElButton size="small" :disabled="conditions.length <= 1" @click="removeCondition(idx)">删除</ElButton>
          </div>

          <div class="field-row">
            <span class="field-label">是否启用</span>
            <ElSwitch v-model="editorEnabled" active-text="启用" inactive-text="停用" />
          </div>

          <div class="editor-actions">
            <ElButton size="small" :disabled="conditions.length >= 10" @click="addCondition">+ 加一条条件</ElButton>
            <ElButton type="primary" :loading="saveBusy" :disabled="!isSuper || saveBusy" :title="isSuper ? '' : '需要超管权限'" @click="saveSegment">
              保存分群
            </ElButton>
          </div>
          <p v-if="editorError" class="error-text">{{ editorError }}</p>
        </div>

        <div class="editor-right">
          <h4 class="preview-title">实时预览</h4>
          <p v-if="previewLoading" class="empty-text">正在按规则算人…</p>
          <p v-else-if="previewError" class="error-text">{{ previewError }}</p>
          <div v-else-if="preview">
            <div class="preview-count">
              命中 <b>{{ preview.count.toLocaleString() }}</b> 人
            </div>
            <div v-if="preview.members.length" class="preview-members">
              <div v-for="m in preview.members" :key="m.id" class="preview-member">
                {{ m.display_name || m.username }}<span class="text-xs text-g-500">（{{ m.username }}）</span>
              </div>
            </div>
            <p v-else class="empty-text">该规则目前没有命中任何成员。</p>
          </div>
          <p v-else class="empty-text">改一下规则，这里会实时算出命中人数与前 5 名成员。</p>
        </div>
      </div>
    </div>

    <!-- 分群列表（428） -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">全部自建分群</h3>
      <p class="text-xs text-g-500 mt-1">命中人数为打开本页时实时算出；点开一行可看规则（只读）。</p>

      <p v-if="loading && !segments.length" class="empty-text">正在读取分群…</p>
      <template v-else-if="loadError">
        <p class="empty-text error-text">{{ loadError }}</p>
        <div v-if="pinGateError" class="pin-relogin-wrap">
          <ElButton size="small" type="primary" :loading="reloginBusy" @click="reverifyPin">重新登录验证</ElButton>
        </div>
      </template>
      <p v-else-if="!customSegments.length" class="empty-text">还没有自建分群，点右上角「新建分群」创建一个。</p>

      <div v-else class="table-wrap">
        <ElTable :data="customSegments" stripe style="width: 100%" :min-width="560">
          <ElTableColumn prop="name" label="名称" min-width="160" show-overflow-tooltip />
          <ElTableColumn label="命中人数" min-width="90">
            <template #default="{ row }">{{ row.member_count.toLocaleString() }} 人</template>
          </ElTableColumn>
          <ElTableColumn label="更新时间" min-width="170">
            <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" min-width="130">
            <template #default="{ row }">
              <ElTag :type="row.is_enabled ? 'success' : 'info'">{{ row.is_enabled ? '已启用' : '已停用' }}</ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" min-width="240" fixed="right">
            <template #default="{ row }">
              <ElButton size="small" @click="viewSegment(row)">查看规则</ElButton>
              <ElButton size="small" :disabled="!isSuper" :title="isSuper ? '' : '需要超管权限'" @click="startEdit(row)">编辑</ElButton>
              <ElButton
                size="small"
                type="danger"
                :disabled="!isSuper"
                :title="isSuper ? '' : '需要超管权限'"
                @click="deleteSegment(row)"
              >
                删除
              </ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>

    <!-- 只读规则查看 -->
    <div v-if="viewing" class="art-card deai-card p-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">「{{ viewing.name }}」的规则（只读）</h3>
          <p class="text-xs text-g-500 mt-1">想改规则请点列表里的「编辑」（预置分群也可以编辑）。</p>
        </div>
        <div class="view-actions">
          <ElButton
            size="small"
            type="danger"
            :disabled="!isSuper || viewing.is_preset"
            :title="!isSuper ? '需要超管权限' : viewing.is_preset ? '预置分群不可删除' : ''"
            @click="deleteSegment(viewing)"
          >
            删除
          </ElButton>
          <ElButton size="small" @click="viewing = null">关闭</ElButton>
        </div>
      </div>
      <div class="view-rule">{{ describeRules(viewing.rules) }}</div>
      <div v-for="(cond, idx) in viewing.rules?.conditions ?? []" :key="idx" class="view-cond">
        {{ describeCondition(cond) }}
      </div>
      <p class="text-xs text-g-500 mt-2">关系：{{ viewing.rules?.logic === 'or' ? '任一满足（OR）' : '全部满足（AND）' }}</p>
      <div v-if="sendLogsVisible" class="send-logs">
        <h4 class="preview-title">最近发送记录</h4>
        <p v-if="!sendLogs.length" class="empty-text">该分群还没有发送记录。</p>
        <div v-else class="send-log-list">
          <div v-for="log in sendLogs" :key="log.id" class="send-log-item">
            <span>{{ log.channel === 'notification' ? '站内通知' : log.channel === 'email' ? '邮件' : log.channel }}</span>
            <span>{{ log.recipient_count }} 人</span>
            <span class="text-xs text-g-500">{{ formatTime(log.created_at) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { useRouter } from 'vue-router'

  const router = useRouter()

  // 规则 JSON 契约（与生产库迁移 20261220000000_member_segments.sql 一致）：
  // {"logic":"and"|"or","conditions":[{"field","op","value"}]}，conditions 1~10 条。
  type FieldKey = 'created_days_ago' | 'last_active_days_ago' | 'role' | 'has_avatar' | 'joined' | 'age'
  type LogicValue = 'and' | 'or'

  interface SegmentCondition {
    field: FieldKey
    op: string
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    value: any
  }
  interface SegmentRules {
    logic: LogicValue
    conditions: SegmentCondition[]
  }
  interface SegmentRow {
    id: string
    name: string
    rules: SegmentRules
    is_preset: boolean
    is_enabled: boolean
    created_by: string | null
    created_at: string
    updated_at: string
    member_count: number
  }
  interface PreviewMember {
    id: string
    display_name: string | null
    username: string
  }
  interface PreviewResult {
    count: number
    members: PreviewMember[]
  }

  const NUMERIC_OPS = [
    { value: 'eq', label: '等于' },
    { value: 'ne', label: '不等于' },
    { value: 'lt', label: '少于' },
    { value: 'lte', label: '不超过' },
    { value: 'gt', label: '超过' },
    { value: 'gte', label: '不少于' }
  ]
  const FIELD_DEFS: { key: FieldKey; label: string; ops: { value: string; label: string }[] }[] = [
    { key: 'created_days_ago', label: '入班天数', ops: NUMERIC_OPS },
    {
      key: 'last_active_days_ago',
      label: '最后上线天数',
      ops: [
        ...NUMERIC_OPS,
        { value: 'is_null', label: '从未上线' },
        { value: 'is_not_null', label: '上线过' }
      ]
    },
    {
      key: 'role',
      label: '角色',
      ops: [
        { value: 'eq', label: '等于' },
        { value: 'ne', label: '不等于' }
      ]
    },
    {
      key: 'has_avatar',
      label: '有无头像',
      ops: [
        { value: 'eq', label: '等于' },
        { value: 'ne', label: '不等于' }
      ]
    },
    {
      key: 'joined',
      label: '是否入班',
      ops: [
        { value: 'eq', label: '等于' },
        { value: 'ne', label: '不等于' }
      ]
    },
    { key: 'age', label: '年龄', ops: NUMERIC_OPS }
  ]

  const FIELD_LABEL: Record<FieldKey, string> = {
    created_days_ago: '入班天数',
    last_active_days_ago: '最后上线天数',
    role: '角色',
    has_avatar: '有无头像',
    joined: '是否入班',
    age: '年龄'
  }
  const OP_LABEL: Record<string, string> = {
    eq: '等于',
    ne: '不等于',
    lt: '少于',
    lte: '不超过',
    gt: '超过',
    gte: '不少于',
    is_null: '从未上线（为空）',
    is_not_null: '上线过（非空）'
  }
  const ROLE_LABEL: Record<string, string> = { member: '成员', admin: '管理员', super_admin: '超管' }

  function errMsg(e: unknown, fallback = '操作失败。'): string {
    if (e && typeof e === 'object' && 'message' in e) {
      const m = String((e as { message: unknown }).message)
      return m || fallback
    }
    return String(e ?? fallback)
  }

  /** 时间按 Asia/Shanghai 显示。 */
  function formatTime(v: string | null): string {
    if (!v) return '时间未知'
    const d = new Date(v)
    if (Number.isNaN(d.getTime())) return '时间未知'
    return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  }

  const isSuper = ref(false)
  const segments = ref<SegmentRow[]>([])
  const loading = ref(false)
  const loadError = ref('')
  const pinGateError = ref(false)
  const reloginBusy = ref(false)
  const viewing = ref<SegmentRow | null>(null)

  // ---- 最近发送记录（详情区） ----
  interface SendLogRow {
    id: number
    segment_id: string
    channel: string
    recipient_count: number
    sent_by: string | null
    created_at: string
  }
  const sendLogs = ref<SendLogRow[]>([])
  const sendLogsVisible = ref(false)

  /** 最近发送记录：segment_send_logs 表（生产库已建，RLS 仅超管可读）；读不到时静默隐藏，不打断页面。 */
  async function loadSendLogs(segmentId: string) {
    sendLogs.value = []
    sendLogsVisible.value = false
    const { data, error } = await supabase
      .from('segment_send_logs')
      .select('id,segment_id,channel,recipient_count,sent_by,created_at')
      .eq('segment_id', segmentId)
      .order('created_at', { ascending: false })
      .limit(10)
    if (error || !Array.isArray(data)) return
    sendLogs.value = data as SendLogRow[]
    sendLogsVisible.value = true
  }

  const presetSegments = computed(() => segments.value.filter((s) => s.is_preset))
  const customSegments = computed(() => segments.value.filter((s) => !s.is_preset))

  // ---- 编辑器（427） ----
  const editorOpen = ref(false)
  const editingId = ref<string | null>(null)
  const editorName = ref('')
  const editorLogic = ref<LogicValue>('and')
  const editorEnabled = ref(true)
  const conditions = ref<SegmentCondition[]>([{ field: 'last_active_days_ago', op: 'gt', value: 30 }])
  const saveBusy = ref(false)
  const editorError = ref('')

  // ---- 实时预览（429） ----
  const preview = ref<PreviewResult | null>(null)
  const previewLoading = ref(false)
  const previewError = ref('')
  const toggleBusyId = ref<string | null>(null)
  let previewTimer: ReturnType<typeof setTimeout> | null = null

  function operatorsFor(field: FieldKey) {
    return FIELD_DEFS.find((f) => f.key === field)?.ops ?? []
  }

  /** 值输入的种类：int 整数 / role 角色 / bool 是-否 / none 无需填值（is_null/is_not_null）。 */
  function valueKind(cond: SegmentCondition): 'int' | 'role' | 'bool' | 'none' {
    if (cond.op === 'is_null' || cond.op === 'is_not_null') return 'none'
    if (cond.field === 'role') return 'role'
    if (cond.field === 'has_avatar' || cond.field === 'joined') return 'bool'
    return 'int'
  }

  /** 字段切换时比较方式与值联动清空，给一个合理默认值。 */
  function onFieldChange(cond: SegmentCondition) {
    const first = operatorsFor(cond.field)[0]
    cond.op = first ? first.value : ''
    cond.value = defaultValueFor(cond)
  }

  /** 比较方式切换时值联动清空：is_null/is_not_null 不需要值，其余给默认值。 */
  function onOperatorChange(cond: SegmentCondition) {
    cond.value = defaultValueFor(cond)
  }

  function defaultValueFor(cond: SegmentCondition): number | string | boolean | null {
    const kind = valueKind(cond)
    if (kind === 'none') return null
    if (kind === 'role') return 'member'
    if (kind === 'bool') return true
    return cond.field === 'age' ? 18 : 30
  }

  function addCondition() {
    if (conditions.value.length >= 10) return
    const cond: SegmentCondition = { field: 'created_days_ago', op: 'eq', value: 30 }
    conditions.value.push(cond)
  }

  function removeCondition(idx: number) {
    if (conditions.value.length <= 1) return
    conditions.value.splice(idx, 1)
  }

  /** 只拼条件（不含名称校验），供实时预览用；不合法时返回错误原因。 */
  function buildConditions(): { ok: true; conditions: SegmentCondition[] } | { ok: false; error: string } {
    if (conditions.value.length < 1 || conditions.value.length > 10) return { ok: false, error: '条件为 1~10 条。' }
    const out: SegmentCondition[] = []
    for (const cond of conditions.value) {
      const legal = operatorsFor(cond.field).some((o) => o.value === cond.op)
      if (!legal) return { ok: false, error: `字段「${FIELD_LABEL[cond.field]}」不支持该比较方式。` }
      const kind = valueKind(cond)
      if (kind === 'none') {
        // is_null / is_not_null：规则里不带 value 键（与种子数据形状一致）。
        out.push({ field: cond.field, op: cond.op, value: undefined })
      } else if (kind === 'int') {
        const n = Number(cond.value)
        if (!Number.isInteger(n) || n < 0) return { ok: false, error: '数字须为 ≥ 0 的整数。' }
        out.push({ field: cond.field, op: cond.op, value: n })
      } else if (kind === 'role') {
        if (!['member', 'admin', 'super_admin'].includes(String(cond.value ?? '')))
          return { ok: false, error: '请为角色条件选择一个角色。' }
        out.push({ field: cond.field, op: cond.op, value: cond.value })
      } else {
        if (typeof cond.value !== 'boolean') return { ok: false, error: '请为该条件选择“是”或“否”。' }
        out.push({ field: cond.field, op: cond.op, value: cond.value })
      }
    }
    return { ok: true, conditions: out }
  }

  /** 把编辑器里的条件拼成规则 JSON；不合法时返回错误原因。 */
  function buildRules(): { ok: true; rules: SegmentRules } | { ok: false; error: string } {
    const name = editorName.value.trim()
    if (!name) return { ok: false, error: '请先填分群名称。' }
    if (name.length > 60) return { ok: false, error: '分群名称最多 60 字。' }
    const built = buildConditions()
    if (!built.ok) return built
    return { ok: true, rules: { logic: editorLogic.value, conditions: built.conditions } }
  }

  /** 规则每改一次防抖 400ms 调 match_member_segment 做实时预览。 */
  function schedulePreview() {
    if (previewTimer) clearTimeout(previewTimer)
    previewTimer = setTimeout(() => void runPreview(), 400)
  }

  async function runPreview() {
    const built = buildConditions()
    if (!built.ok) {
      preview.value = null
      previewError.value = built.error
      previewLoading.value = false
      return
    }
    previewLoading.value = true
    previewError.value = ''
    const { data, error } = await supabase.rpc('match_member_segment', {
      p_rules: { logic: editorLogic.value, conditions: built.conditions }
    })
    previewLoading.value = false
    if (error) {
      // 非法规则时服务端直接 raise：把服务端报错原文显示出来，不显示人数。
      preview.value = null
      previewError.value = '预览失败：' + errMsg(error)
      return
    }
    const payload = data as { count?: unknown; members?: unknown } | null
    if (!payload || typeof payload.count !== 'number' || !Array.isArray(payload.members)) {
      preview.value = null
      previewError.value = '预览失败：返回格式异常。'
      return
    }
    preview.value = {
      count: payload.count,
      members: payload.members as PreviewMember[]
    }
  }

  watch(
    () => [editorLogic.value, JSON.stringify(conditions.value)],
    () => {
      if (editorOpen.value) schedulePreview()
    }
  )

  function startCreate() {
    if (!isSuper.value) return
    editingId.value = null
    editorName.value = ''
    editorLogic.value = 'and'
    editorEnabled.value = true
    conditions.value = [{ field: 'last_active_days_ago', op: 'gt', value: 30 }]
    editorError.value = ''
    preview.value = null
    previewError.value = ''
    editorOpen.value = true
    schedulePreview()
  }

  /** 预置分群也可以编辑（改名/改规则/改启用态，后端无 preset 只读限制）。 */
  function startEdit(row: SegmentRow) {
    if (!isSuper.value) return
    editingId.value = row.id
    editorName.value = row.name
    editorLogic.value = row.rules?.logic === 'or' ? 'or' : 'and'
    editorEnabled.value = row.is_enabled
    conditions.value = (row.rules?.conditions ?? []).map((c) => ({
      field: c.field as FieldKey,
      op: c.op as string,
      value: 'value' in c ? c.value : null
    }))
    if (!conditions.value.length) conditions.value = [{ field: 'last_active_days_ago', op: 'gt', value: 30 }]
    editorError.value = ''
    preview.value = null
    previewError.value = ''
    editorOpen.value = true
    schedulePreview()
  }

  function closeEditor() {
    editorOpen.value = false
    editingId.value = null
    if (previewTimer) clearTimeout(previewTimer)
  }

  async function saveSegment() {
    const built = buildRules()
    if (!built.ok) {
      editorError.value = built.error
      return
    }
    editorError.value = ''
    saveBusy.value = true
    if (editingId.value) {
      // update 四参必填；不存在返回 false。
      const { data, error } = await supabase.rpc('admin_update_member_segment', {
        p_segment_id: editingId.value,
        p_name: editorName.value.trim(),
        p_rules: built.rules,
        p_is_enabled: editorEnabled.value
      })
      saveBusy.value = false
      if (error) {
        editorError.value = '保存失败：' + errMsg(error)
        return
      }
      if (data === false) {
        editorError.value = '保存失败：该分群不存在，可能已被删除。'
        return
      }
      ElMessage.success('分群已更新。')
    } else {
      // create 返回新分群 id（uuid 字符串）。
      const { data, error } = await supabase.rpc('admin_create_member_segment', {
        p_name: editorName.value.trim(),
        p_rules: built.rules
      })
      saveBusy.value = false
      if (error) {
        editorError.value = '保存失败：' + errMsg(error)
        return
      }
      if (typeof data !== 'string' || !data) {
        editorError.value = '保存失败：返回格式异常。'
        return
      }
      ElMessage.success('分群已创建。')
    }
    closeEditor()
    await loadList()
  }

  function viewSegment(row: SegmentRow) {
    viewing.value = row
    void loadSendLogs(row.id)
  }

  /** 预置分群不可删（前端拦住：后端删除接口本身不禁预置）；自建分群走站内确认弹窗。 */
  async function deleteSegment(row: SegmentRow) {
    if (!isSuper.value) return
    if (row.is_preset) {
      ElMessage.warning('预置分群不可删除。')
      return
    }
    try {
      await ElMessageBox.confirm(`确定删除分群「${row.name}」吗？删除后发通知 / 发邮件时将无法再选它。`, '删除分群', {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    const { data, error } = await supabase.rpc('admin_delete_member_segment', { p_segment_id: row.id })
    if (error) {
      ElMessage.error('删除失败：' + errMsg(error))
      return
    }
    if (data === false) {
      ElMessage.error('删除失败：该分群不存在，可能已被删除。')
      return
    }
    ElMessage.success('分群已删除。')
    if (viewing.value?.id === row.id) viewing.value = null
    await loadList()
  }

  /** 启用/停用：update 四参必填，须把当前 name + rules 原样传回。 */
  async function togglePreset(seg: SegmentRow) {
    if (!isSuper.value) return
    toggleBusyId.value = seg.id
    const { data, error } = await supabase.rpc('admin_update_member_segment', {
      p_segment_id: seg.id,
      p_name: seg.name,
      p_rules: seg.rules,
      p_is_enabled: !seg.is_enabled
    })
    toggleBusyId.value = null
    if (error) {
      ElMessage.error((seg.is_enabled ? '停用' : '启用') + '失败：' + errMsg(error))
      return
    }
    if (data === false) {
      ElMessage.error('操作失败：该分群不存在，可能已被删除。')
      return
    }
    ElMessage.success(seg.is_enabled ? '预置分群已停用。' : '预置分群已启用。')
    await loadList()
  }

  /** 二级 PIN 未验证/已过期时退出当前会话，回登录页重新验证。 */
  async function reverifyPin() {
    if (reloginBusy.value) return
    reloginBusy.value = true
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch {
      // 退出失败也不拦回登录页。
    } finally {
      reloginBusy.value = false
    }
    await router.push({ name: 'Login' })
  }

  async function loadList() {
    loading.value = true
    loadError.value = ''
    pinGateError.value = false
    const { data, error } = await supabase.rpc('admin_list_member_segments')
    loading.value = false
    if (error) {
      segments.value = []
      const msg = errMsg(error)
      pinGateError.value = msg.toLowerCase().includes('administrator required')
      loadError.value = pinGateError.value
        ? '二级 PIN 未验证或已过期：请重新登录并验证 6 位二级 PIN 后再试。'
        : '分群列表加载失败：' + msg
      return
    }
    // 契约：直接返回数组行 {id, name, rules, is_preset, is_enabled, created_by, created_at, updated_at, member_count}。
    if (!Array.isArray(data)) {
      segments.value = []
      loadError.value = '分群列表加载失败：返回格式异常。'
      return
    }
    segments.value = (data as Array<Record<string, unknown>>)
      .map((r) => ({
        id: typeof r.id === 'string' ? r.id : '',
        name: typeof r.name === 'string' ? r.name : '',
        rules: (r.rules as SegmentRules) ?? { logic: 'and', conditions: [] },
        is_preset: r.is_preset === true,
        is_enabled: r.is_enabled === true,
        created_by: typeof r.created_by === 'string' ? r.created_by : null,
        created_at: typeof r.created_at === 'string' ? r.created_at : '',
        updated_at: typeof r.updated_at === 'string' ? r.updated_at : '',
        member_count: typeof r.member_count === 'number' ? r.member_count : 0
      }))
      .filter((s) => s.id)
  }

  /** 单条条件的中文展示。 */
  function describeCondition(cond: SegmentCondition): string {
    const field = FIELD_LABEL[cond.field] ?? cond.field
    const op = OP_LABEL[cond.op] ?? cond.op
    const kind = valueKind(cond)
    if (kind === 'none') {
      return cond.op === 'is_null' ? '从未上线' : '上线过'
    }
    if (kind === 'role') {
      return `角色 ${op} ${ROLE_LABEL[String(cond.value ?? '')] ?? String(cond.value ?? '')}`
    }
    if (kind === 'bool') {
      const yes = cond.value === true
      const positive = cond.op === 'eq' ? yes : !yes
      if (cond.field === 'has_avatar') return positive ? '有头像' : '没头像'
      if (cond.field === 'joined') return positive ? '已入班' : '未入班'
      return `${field} ${op} ${yes ? '是' : '否'}`
    }
    // int：天数 / 年龄。
    const n = cond.value
    const unit = cond.field === 'age' ? '岁' : '天'
    if (cond.field === 'last_active_days_ago') {
      if (cond.op === 'gt') return `最后上线超过 ${n} 天前`
      if (cond.op === 'gte') return `最后上线不少于 ${n} 天前`
      if (cond.op === 'lt') return `最后上线在 ${n} 天以内`
      if (cond.op === 'lte') return `最后上线不超过 ${n} 天前`
      if (cond.op === 'eq') return `最后上线正好是 ${n} 天前`
      if (cond.op === 'ne') return `最后上线不是 ${n} 天前`
    }
    if (cond.field === 'created_days_ago') {
      if (cond.op === 'gt') return `入班在 ${n} 天以前`
      if (cond.op === 'gte') return `入班不少于 ${n} 天`
      if (cond.op === 'lt') return `入班在 ${n} 天以内`
      if (cond.op === 'lte') return `入班不超过 ${n} 天`
      if (cond.op === 'eq') return `入班正好 ${n} 天`
      if (cond.op === 'ne') return `入班不是 ${n} 天`
    }
    return `${field} ${op} ${n} ${unit}`
  }

  /** 整条规则的中文展示（条件之间按 logic 连接）。 */
  function describeRules(rules: SegmentRules | null | undefined): string {
    if (!rules || !Array.isArray(rules.conditions) || !rules.conditions.length) return '（无规则）'
    const joiner = rules.logic === 'or' ? ' 或 ' : ' 且 '
    return rules.conditions.map(describeCondition).join(joiner)
  }

  /** 预置三条的固定中文说明（写清口径：数值比较遇 NULL 不命中）。 */
  function presetDescription(name: string): string {
    if (name === '30 天没上线') return '最后上线超过 30 天前；从未上线的不算在内，见「从未上线」分群。'
    if (name === '没填头像的新成员') return '没有头像，且入班 30 天内（新成员 = 入班 30 天内）。'
    if (name === '从未上线') return '最后上线为空，即从未上线的人。'
    return ''
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    await loadList()
  })
</script>

<style scoped>
  .admin-member-segments-page {
    padding: 0;
  }

  .non-super-hint {
    color: var(--el-color-warning);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .error-text {
    font-size: 13px;
    color: var(--deai-danger);
    text-align: center;
    padding: var(--deai-space-2) 0;
  }

  .pin-relogin-wrap {
    text-align: center;
    padding: 4px 0 var(--deai-space-2);
  }

  .preset-list {
    display: flex;
    flex-direction: column;
    margin-top: var(--deai-space-2);
  }

  .preset-item {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--deai-space-2);
    padding: var(--deai-space-2) 0;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .preset-item:last-child {
    border-bottom: none;
  }

  .preset-main {
    min-width: 0;
  }

  .preset-name {
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
  }

  .preset-desc {
    font-size: 13px;
    margin-top: 4px;
  }

  .preset-rule {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 4px;
  }

  .preset-count {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 4px;
  }

  .preset-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .editor-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
    gap: 16px;
    margin-top: var(--deai-space-2);
  }

  .field-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: var(--deai-space-2);
  }

  .field-label {
    font-size: 13px;
    flex-shrink: 0;
    width: 64px;
  }

  .cond-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    flex-wrap: wrap;
  }

  .cond-field {
    width: 130px;
  }

  .cond-op {
    width: 170px;
  }

  .cond-value {
    min-width: 180px;
    flex: 1;
  }

  .editor-actions {
    display: flex;
    gap: 8px;
    margin-top: var(--deai-space-2);
  }

  .editor-right {
    border-left: 1px solid var(--deai-border-subtle);
    padding-left: 16px;
  }

  .preview-title {
    font-size: 14px;
    font-weight: 700;
    margin: 0 0 8px;
  }

  .preview-count {
    font-size: 15px;
    margin-bottom: 8px;
  }

  .preview-members {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .preview-member {
    font-size: 13px;
  }

  .view-rule {
    font-size: 14px;
    font-weight: 700;
    margin-top: var(--deai-space-2);
  }

  .view-cond {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    margin-top: 4px;
  }

  .view-actions {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  .send-logs {
    border-top: 1px solid var(--deai-border-subtle);
    margin-top: var(--deai-space-2);
    padding-top: var(--deai-space-2);
  }

  .send-log-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 8px;
  }

  .send-log-item {
    display: flex;
    gap: var(--deai-space-2);
    align-items: baseline;
    font-size: 13px;
  }

  @media (max-width: 768px) {
    .editor-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .editor-right {
      border-left: none;
      padding-left: 0;
      border-top: 1px solid var(--deai-border-subtle);
      padding-top: var(--deai-space-2);
    }

    .preset-item {
      flex-direction: column;
    }

    .cond-field,
    .cond-op {
      width: 140px;
    }
  }
</style>
