<template>
  <ElDialog :model-value="true" title="向成员单独弹窗" width="520px" @close="$emit('close')">
    <p class="text-xs text-g-500">
      仅发送给：<strong>{{ recipient.name }}</strong>
    </p>
    <div class="form-grid">
      <label class="field-label">弹窗标题 · 最多 60 字</label>
      <ElInput v-model="title" :maxlength="60" show-word-limit placeholder="输入弹窗标题" />
      <label class="field-label">弹窗正文 · 最多 500 字</label>
      <ElInput v-model="body" type="textarea" :rows="5" :maxlength="500" show-word-limit placeholder="输入只想让这位成员看到的内容" />
      <label class="field-label">确认按钮文字 · 最多 12 字</label>
      <ElInput v-model="buttonLabel" :maxlength="12" placeholder="知道了" />
      <label class="field-label">图片 HTTPS 地址（可选）</label>
      <ElInput v-model="imageUrl" :maxlength="1000" placeholder="https://…" />
      <label class="field-label">站内跳转路径（可选）</label>
      <ElInput v-model="actionUrl" :maxlength="300" placeholder="/discover" />
      <template v-if="actionUrl.trim()">
        <label class="field-label">跳转按钮文字</label>
        <ElInput v-model="actionLabel" :maxlength="20" />
      </template>
      <div>
        <div class="field-label">弹窗样式</div>
        <div class="chip-row">
          <ElButton
            v-for="opt in visualStyleOptions"
            :key="opt.value"
            :type="visualStyle === opt.value ? 'primary' : 'default'"
            size="small"
            @click="visualStyle = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </div>
      </div>
      <div>
        <div class="field-label">最多展示次数</div>
        <div class="chip-row">
          <ElButton
            v-for="v in ['1', '2', '3', '5']"
            :key="v"
            :type="maxImpressions === v ? 'primary' : 'default'"
            size="small"
            @click="maxImpressions = v as '1' | '2' | '3' | '5'"
          >
            {{ v }} 次
          </ElButton>
        </div>
      </div>
      <div>
        <div class="field-label">重复展示间隔</div>
        <div class="chip-row">
          <ElButton
            v-for="opt in repeatOptions"
            :key="opt.value"
            :type="repeatIntervalHours === opt.value ? 'primary' : 'default'"
            size="small"
            @click="repeatIntervalHours = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </div>
      </div>
      <div>
        <div class="field-label">弹窗有效期</div>
        <div class="chip-row">
          <ElButton
            v-for="opt in expiryOptions"
            :key="opt.value"
            :type="expiryDays === opt.value ? 'primary' : 'default'"
            size="small"
            @click="expiryDays = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </div>
      </div>
      <p class="text-xs text-g-500">成员端只会按这位成员的账号 ID 显示弹窗，其他成员不会收到。有效期默认 7 天。</p>
    </div>
    <template #footer>
      <ElButton :disabled="busy" @click="$emit('close')">取消</ElButton>
      <ElButton type="primary" :disabled="busy || (!title.trim() && !body.trim())" :loading="busy" @click="publish">
        {{ busy ? '发布中…' : '发布单独弹窗' }}
      </ElButton>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const props = defineProps<{ recipient: { id: string; name: string }; createdBy: string }>()
  const emit = defineEmits<{ (e: 'close'): void }>()

  const title = ref('')
  const body = ref('')
  const buttonLabel = ref('知道了')
  const imageUrl = ref('')
  const actionUrl = ref('')
  const actionLabel = ref('查看详情')
  const visualStyle = ref<'standard' | 'highlight' | 'compact'>('standard')
  const maxImpressions = ref<'1' | '2' | '3' | '5'>('1')
  const repeatIntervalHours = ref<'1' | '6' | '12' | '24' | '72'>('24')
  const expiryDays = ref<'1' | '3' | '7' | '0'>('7')
  const busy = ref(false)

  const visualStyleOptions = [
    { value: 'standard', label: '标准' },
    { value: 'highlight', label: '重点提醒' },
    { value: 'compact', label: '紧凑' }
  ] as const
  const repeatOptions = [
    { value: '1', label: '1 小时' },
    { value: '6', label: '6 小时' },
    { value: '12', label: '12 小时' },
    { value: '24', label: '24 小时' },
    { value: '72', label: '3 天' }
  ] as const
  const expiryOptions = [
    { value: '1', label: '1 天' },
    { value: '3', label: '3 天' },
    { value: '7', label: '7 天' },
    { value: '0', label: '不过期' }
  ] as const

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function publish() {
    const normalizedTitle = title.value.trim()
    const normalizedBody = body.value.trim()
    if (!normalizedTitle && !normalizedBody) {
      ElMessage.warning('弹窗标题和正文至少填写一项。')
      return
    }
    if (!props.createdBy) {
      ElMessage.warning('管理员会话已失效，请重新登录。')
      return
    }
    if (imageUrl.value.trim() && !/^https:\/\//i.test(imageUrl.value.trim())) {
      ElMessage.warning('图片地址必须使用 HTTPS。')
      return
    }
    if (actionUrl.value.trim() && (!actionUrl.value.trim().startsWith('/') || actionUrl.value.trim().startsWith('//'))) {
      ElMessage.warning('跳转地址只能填写站内路径，例如 /discover。')
      return
    }
    const { data: eligibleMember, error: memberError } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', props.recipient.id)
      .eq('joined', true)
      .maybeSingle()
    if (memberError || !eligibleMember) {
      ElMessage.error(memberError ? '无法确认该成员状态：' + errMsg(memberError) : '该成员当前未加入，不能向其发送弹窗。')
      return
    }
    const days = Number(expiryDays.value)
    const deliveryDescription =
      days > 0
        ? '对方在线时会在下一轮页面同步时看到；离线时会在 ' + days + ' 天有效期内下次打开网站或软件版时看到。'
        : '对方在线时会在下一轮页面同步时看到；离线时下次打开网站或软件版时也会看到。'
    try {
      await ElMessageBox.confirm('确认只向「' + props.recipient.name + '」发布这条弹窗？' + deliveryDescription + '这不是手机系统推送。', '确认操作', {
        confirmButtonText: '发布给此成员',
        cancelButtonText: '取消',
        type: 'info'
      })
    } catch {
      return
    }
    busy.value = true
    const { error } = await supabase.from('admin_broadcasts').insert({
      kind: 'popup',
      title: normalizedTitle,
      body: normalizedBody,
      button_label: buttonLabel.value.trim() || '知道了',
      audience: 'selected',
      created_by: props.createdBy,
      options: [],
      target_ids: [props.recipient.id],
      image_url: imageUrl.value.trim() || null,
      action_url: actionUrl.value.trim() || null,
      action_label: actionLabel.value.trim() || '查看详情',
      visual_style: visualStyle.value,
      max_impressions: Number(maxImpressions.value),
      repeat_interval_hours: Number(repeatIntervalHours.value),
      starts_at: null,
      expires_at: days > 0 ? new Date(Date.now() + days * 864e5).toISOString() : null
    })
    busy.value = false
    if (error) {
      ElMessage.error('单独弹窗发布失败：' + errMsg(error))
      return
    }
    await logAdminAction('broadcast_post', { kind: 'popup', audience: 'selected', targets: 1, entrypoint: 'member_account' })
    ElMessage.success('已向「' + props.recipient.name + '」发布单独弹窗。')
    emit('close')
  }
</script>

<style scoped>
  .form-grid {
    display: grid;
    gap: 8px;
    margin-top: 16px;
  }

  .field-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }
</style>
