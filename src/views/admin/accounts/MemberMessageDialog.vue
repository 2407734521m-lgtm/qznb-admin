<template>
  <ElDialog :model-value="true" title="发送站内消息" width="600px" @close="$emit('close')">
    <p class="text-xs text-g-500">消息会进入成员的通知中心，并显示为「管理员消息」。</p>
    <div class="recipients-box">
      <div class="text-xs font-bold">收件成员 · {{ uniqueRecipients.length }}/100</div>
      <div v-if="uniqueRecipients.length > 0 && uniqueRecipients.length <= 8" class="text-xs text-g-500 mt-1">
        {{ uniqueRecipients.map((r) => r.name).join('、') }}
      </div>
      <ElCollapse v-else-if="uniqueRecipients.length > 8">
        <ElCollapseItem :title="`查看收件名单（${uniqueRecipients.length} 人）`">
          <div class="recipients-list">
            <div v-for="r in uniqueRecipients" :key="r.id" class="text-xs text-g-500">{{ r.name }}</div>
          </div>
        </ElCollapseItem>
      </ElCollapse>
      <p v-if="uniqueRecipients.length > 100" class="text-danger text-xs">一次最多选择 100 位成员，请减少选中人数。</p>
      <p v-if="uniqueRecipients.length === 0" class="text-xs text-g-500">没有有效收件人，请返回成员列表重新选择。</p>
    </div>
    <div class="form-grid">
      <label class="field-label">消息标题 · 最多 120 字</label>
      <ElInput v-model="title" :maxlength="120" show-word-limit placeholder="例如：关于近期网站安排的通知" />
      <label class="field-label">消息正文 · 最多 2000 字</label>
      <ElInput v-model="body" type="textarea" :rows="5" :maxlength="2000" show-word-limit placeholder="输入要告诉成员的内容……" />
      <label class="field-label">点击通知后的站内跳转</label>
      <ElInput v-model="link" :maxlength="300" placeholder="/me/notifications" />
      <p class="text-xs text-g-500">只接受站内路径，不会把成员跳转到外部网站。</p>
    </div>
    <template #footer>
      <ElButton :disabled="sending" @click="$emit('close')">取消</ElButton>
      <ElButton type="primary" :disabled="!canSend || sending" :loading="sending" @click="send">
        {{ sending ? '发送中…' : '确认发送' }}
      </ElButton>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface Recipient {
    id: string
    name: string
  }

  const props = defineProps<{ recipients: Recipient[] }>()
  const emit = defineEmits<{ (e: 'close'): void }>()

  const title = ref('')
  const body = ref('')
  const link = ref('/me/notifications')
  const sending = ref(false)

  const uniqueRecipients = computed(() => {
    const seen = new Set<string>()
    return props.recipients.filter((recipient) => {
      if (!recipient.id || seen.has(recipient.id)) return false
      seen.add(recipient.id)
      return true
    })
  })

  const canSend = computed(
    () =>
      uniqueRecipients.value.length > 0 &&
      uniqueRecipients.value.length <= 100 &&
      title.value.trim().length > 0 &&
      title.value.trim().length <= 120 &&
      body.value.trim().length > 0 &&
      body.value.trim().length <= 2000 &&
      link.value.trim().length <= 300 &&
      link.value.trim().startsWith('/') &&
      !link.value.trim().startsWith('//')
  )

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function send() {
    if (!canSend.value) {
      ElMessage.warning('请检查标题、正文、站内跳转路径和收件人数。每次最多发送给 100 位成员。')
      return
    }
    try {
      await ElMessageBox.confirm('确认向 ' + uniqueRecipients.value.length + ' 位成员发送站内消息？发送后无法撤回。', '确认操作', {
        confirmButtonText: '确认发送',
        cancelButtonText: '取消',
        type: 'info'
      })
    } catch {
      return
    }
    sending.value = true
    const { data, error } = await supabase.rpc('admin_send_member_message', {
      p_title: title.value.trim(),
      p_body: body.value.trim(),
      p_recipient_ids: uniqueRecipients.value.map((recipient) => recipient.id),
      p_link: link.value.trim() || '/me/notifications'
    })
    sending.value = false
    if (error) {
      ElMessage.error('站内消息发送失败：' + errMsg(error))
      return
    }
    ElMessage.success('站内消息已发送，成功写入 ' + String(data ?? 0) + ' 位成员的通知中心。')
    emit('close')
  }
</script>

<style scoped>
  .recipients-box {
    margin-top: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 12px;
    padding: var(--deai-space-1);
    background: var(--el-fill-color-lighter);
  }

  .recipients-list {
    max-height: 120px;
    overflow-y: auto;
  }

  .form-grid {
    display: grid;
    gap: 8px;
    margin-top: var(--deai-space-2);
  }

  .field-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .text-danger {
    color: var(--deai-danger);
  }
</style>
