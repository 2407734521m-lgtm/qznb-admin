<template>
  <ElDialog :model-value="true" title="成员纪律管理" width="600px" @close="$emit('close')">
    <p class="text-xs text-g-500">{{ memberName }} · 仅超级管理员可操作</p>

    <div class="apply-box">
      <div class="text-xs font-bold">新增处理</div>
      <label class="field-label">处理类型</label>
      <ElSelect v-model="actionType" class="full-select">
        <ElOption v-for="opt in actionTypeOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
      </ElSelect>
      <label class="field-label">限制时长</label>
      <div v-if="actionType === 'warning'" class="warning-note">警告记录，不设时长</div>
      <ElSelect v-else v-model="duration" class="full-select">
        <ElOption v-for="opt in durationOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
      </ElSelect>
      <label class="field-label">处理原因（至少 8 个字）</label>
      <ElInput v-model="reason" type="textarea" :rows="3" :maxlength="500" show-word-limit placeholder="记录具体情况和处理依据，便于后续复核" />
      <div class="apply-footer">
        <span class="text-xs text-g-500">{{ reason.trim().length }}/500</span>
        <ElButton type="primary" :disabled="busy === 'apply' || reason.trim().length < 8" :loading="busy === 'apply'" @click="applyAction">
          {{ actionType === 'warning' ? '记录警告' : '确认执行' }}
        </ElButton>
      </div>
    </div>

    <div class="mt-4">
      <div class="flex-cb">
        <div class="text-xs font-bold">当前生效限制（{{ activeActions.length }}）</div>
        <ElButton size="small" :loading="loading" @click="load">刷新记录</ElButton>
      </div>
      <p v-if="loading" class="text-xs text-g-500">正在读取纪律记录…</p>
      <p v-else-if="loadError" class="text-danger text-xs">读取失败：{{ loadError }}</p>
      <p v-else-if="activeActions.length === 0" class="text-xs text-g-500">当前没有生效中的限制。</p>
      <div v-else class="active-list">
        <div v-for="action in activeActions" :key="action.id" class="active-item">
          <div class="flex-cb">
            <strong class="text-xs">{{ actionLabels[action.action_type] }}</strong>
            <ElButton size="small" type="success" :loading="busy === action.id" @click="revokeAction(action)">解除限制</ElButton>
          </div>
          <div class="text-xs text-g-500 mt-1">截止时间：{{ stamp(action.expires_at) }}</div>
          <div class="text-xs text-g-500">执行人：{{ action.actor_name || '管理员' }} · {{ stamp(action.created_at) }}</div>
          <div class="text-xs mt-1">原因：{{ action.reason }}</div>
        </div>
      </div>
    </div>

    <div class="mt-4">
      <div class="text-xs font-bold">处理历史（{{ actions.length }}）</div>
      <p v-if="actions.length === 0 && !loading" class="text-xs text-g-500">暂无处理记录。</p>
      <div v-else class="history-list">
        <div v-for="action in actions" :key="action.id" class="history-item">
          <div class="flex-cb">
            <strong class="text-xs">{{ actionLabels[action.action_type] }}</strong>
            <span class="text-xs text-g-500">{{ actionStatus(action) }}</span>
          </div>
          <div class="text-xs text-g-500 mt-1">{{ stamp(action.created_at) }} · {{ action.actor_name || '管理员' }}</div>
          <div class="text-xs mt-1">{{ action.reason }}</div>
          <div v-if="action.revoked_at" class="text-xs text-g-500">
            解除时间：{{ stamp(action.revoked_at) }} · {{ action.revoked_by_name || '管理员' }} · {{ action.revocation_reason || '未填写解除说明' }}
          </div>
          <div v-else-if="action.action_type !== 'warning'" class="text-xs text-g-500">限制截止：{{ stamp(action.expires_at) }}</div>
        </div>
      </div>
    </div>
    <p class="text-xs text-g-500 mt-4">禁言由数据库权限执行，不只是隐藏前端按钮。被限制成员仍可登录、浏览内容、查看自己的资料及提交举报；解除后按原权限恢复。</p>
    <template #footer>
      <ElButton @click="$emit('close')">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'

  type ActionType = 'warning' | 'community_mute' | 'chat_mute' | 'interaction_suspend'
  interface ModerationAction {
    id: string
    action_type: ActionType
    reason: string
    created_at: string
    expires_at: string | null
    revoked_at: string | null
    revocation_reason: string | null
    active: boolean
    actor_name: string
    revoked_by_name: string | null
  }

  const props = defineProps<{ memberId: string; memberName: string }>()
  defineEmits<{ (e: 'close'): void }>()

  const actionTypeOptions = [
    { value: 'community_mute', label: '社区禁言 · 禁止动态、评论、留言等' },
    { value: 'chat_mute', label: '私聊禁言 · 禁止发送私信及消息互动' },
    { value: 'interaction_suspend', label: '全站互动限制 · 社区、私聊和好友申请' },
    { value: 'warning', label: '成员警告 · 只记录，不限制功能' }
  ] as const
  const durationOptions = [
    { value: '1', label: '1 小时' },
    { value: '24', label: '24 小时' },
    { value: '72', label: '3 天' },
    { value: '168', label: '7 天' },
    { value: 'unlimited', label: '长期，直到手动解除' }
  ] as const
  const actionLabels: Record<ActionType, string> = {
    warning: '成员警告',
    community_mute: '社区禁言',
    chat_mute: '私聊禁言',
    interaction_suspend: '全站互动限制'
  }

  const actions = ref<ModerationAction[]>([])
  const actionType = ref<ActionType>('community_mute')
  const duration = ref('24')
  const reason = ref('')
  const loading = ref(true)
  const busy = ref<string | null>(null)
  const loadError = ref('')

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function stamp(value: string | null): string {
    if (!value) return '长期，直到手动解除'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '时间未知' : date.toLocaleString()
  }

  function isActive(action: ModerationAction, now: number): boolean {
    return action.action_type !== 'warning' && !action.revoked_at && (!action.expires_at || Date.parse(action.expires_at) > now)
  }

  function actionStatus(action: ModerationAction): string {
    if (action.action_type === 'warning') return '警告记录'
    if (action.revoked_at) return '已解除'
    return isActive(action, Date.now()) ? '生效中' : '已到期'
  }

  async function load() {
    loading.value = true
    loadError.value = ''
    const { data, error } = await supabase.rpc('admin_member_moderation', { p_target_user_id: props.memberId })
    loading.value = false
    if (error) {
      loadError.value = errMsg(error)
      return
    }
    const payload = data as unknown as { actions?: ModerationAction[] }
    actions.value = Array.isArray(payload?.actions) ? payload.actions : []
  }

  onMounted(() => {
    void load()
  })

  const activeActions = computed(() => actions.value.filter((action) => isActive(action, Date.now())))

  async function applyAction() {
    if (reason.value.trim().length < 8) {
      ElMessage.warning('请填写至少 8 个字的处理原因。')
      return
    }
    busy.value = 'apply'
    const durationHours = actionType.value === 'warning' || duration.value === 'unlimited' ? null : Number(duration.value)
    const params: Record<string, unknown> = {
      p_target_user_id: props.memberId,
      p_action_type: actionType.value,
      p_reason: reason.value.trim()
    }
    if (durationHours !== null) params.p_duration_hours = durationHours
    const { error } = await supabase.rpc('admin_apply_member_moderation', params)
    busy.value = null
    if (error) {
      ElMessage.error('成员处理失败：' + errMsg(error))
      return
    }
    reason.value = ''
    ElMessage.success('已记录' + actionLabels[actionType.value] + '。')
    await load()
  }

  async function revokeAction(action: ModerationAction) {
    try {
      await ElMessageBox.confirm('确定解除该成员的「' + actionLabels[action.action_type] + '」吗？', '确认操作', {
        confirmButtonText: '确认解除',
        cancelButtonText: '取消',
        type: 'info'
      })
    } catch {
      return
    }
    let revokeReason = ''
    try {
      const { value } = await ElMessageBox.prompt('填写解除原因（至少 8 个字）', '解除限制', {
        confirmButtonText: '确认解除',
        cancelButtonText: '取消',
        inputPlaceholder: '说明为什么提前解除该限制'
      })
      revokeReason = (value ?? '').trim()
    } catch {
      return
    }
    if (revokeReason.length < 8) {
      ElMessage.warning('未解除：请填写至少 8 个字的解除原因。')
      return
    }
    busy.value = action.id
    const { error } = await supabase.rpc('admin_revoke_member_moderation', {
      p_action_id: action.id,
      p_reason: revokeReason
    })
    busy.value = null
    if (error) {
      ElMessage.error('解除限制失败：' + errMsg(error))
      return
    }
    ElMessage.success('已解除成员限制。')
    await load()
  }
</script>

<style scoped>
  .field-label {
    display: block;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin: var(--deai-space-1) 0 var(--deai-space-1);
  }

  .full-select {
    width: 100%;
  }

  .warning-note {
    font-size: 14px;
    opacity: 0.55;
    padding: var(--deai-space-1);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
  }

  .apply-box {
    margin-top: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 12px;
    padding: var(--deai-space-2);
    background: var(--el-fill-color-lighter);
  }

  .apply-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 8px;
  }

  .active-list {
    display: grid;
    gap: 8px;
    margin-top: 8px;
  }

  .active-item {
    border: 1px solid var(--el-color-warning-light-5);
    border-radius: 11px;
    padding: var(--deai-space-1);
    background: var(--el-color-warning-light-9);
  }

  .history-list {
    display: grid;
    gap: 8px;
    margin-top: 8px;
  }

  .history-item {
    border-top: 1px solid var(--deai-border-subtle);
    padding-top: 8px;
  }

  .text-danger {
    color: var(--deai-danger);
  }
</style>
