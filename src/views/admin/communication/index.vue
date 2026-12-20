<template>
  <div class="admin-communication-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">沟通中心</h2>
          <p class="panel-sub">统一管理成员弹窗、站内通知和定向消息。预约广播到达设定时间后，在成员下一轮页面同步时显示。</p>
        </div>
        <div class="flex gap-2">
          <ElButton size="small" type="primary" plain @click="goChatRooms">群管理</ElButton>
          <ElButton size="small" type="primary" plain @click="goBroadcastHistory">查看统计 · 历史记录</ElButton>
        </div>
      </div>
      <div class="chip-row" role="tablist" aria-label="沟通类型">
        <ElButton
          v-for="tab in tabs"
          :key="tab.id"
          round
          size="small"
          role="tab"
          :aria-selected="section === tab.id"
          :type="section === tab.id ? 'primary' : 'default'"
          @click="section = tab.id"
        >
          {{ tab.label }}
        </ElButton>
      </div>
      <p class="panel-note">
        三个渠道共用同一套模板与收件人口径：弹窗广播支持定时发布，到点自动生效；站内通知与定向消息即时发送，进入成员的通知中心。
      </p>
    </div>

    <!-- 弹窗广播与预约：已搬迁的广播页签 -->
    <BroadcastView v-if="section === 'broadcast'" />
    <!-- 站内通知：已搬迁的通知页签 -->
    <NotificationsView v-else-if="section === 'notifications'" />

    <!-- 定向成员消息 -->
    <div v-else class="art-card deai-card p-4">
      <div class="panel-head">
        <div>
          <h3 class="panel-title">定向成员消息</h3>
          <p class="panel-sub">通过成员的通知中心发送站内消息，不会冒充手机系统推送；每次最多 100 位收件人。</p>
        </div>
        <span class="panel-count">{{ selectedIds.length }}/100 已选</span>
      </div>
      <p v-if="!isSuper" class="panel-note">
        批量定向成员消息仅限超级管理员使用。若你是超级管理员却看到这句提示，可能是二级 PIN 未验证或已过期，请重新登录并验证 6 位二级 PIN 后再试。
      </p>
      <template v-else>
        <div class="chip-row">
          <ElSelect v-model="templatePick" placeholder="套用广播模板" style="width: 260px" clearable>
            <ElOption label="不使用模板" value="" />
            <ElOption v-for="t in templates" :key="t.id" :label="t.name" :value="String(t.id)" />
          </ElSelect>
          <span class="panel-note">与弹窗广播共用同一模板库，只取标题与正文；收件人与发送时间不入模板。</span>
        </div>
        <div class="field-block">
          <div class="field-label">搜索成员</div>
          <ElInput v-model="memberQuery" placeholder="搜索成员昵称或用户名" clearable />
        </div>
        <div class="chip-row">
          <ElButton size="small" @click="selectShown">选择当前筛选</ElButton>
          <ElButton size="small" @click="selectedIds = []">清空选择</ElButton>
          <ElButton
            size="small"
            round
            :type="onlySelected ? 'primary' : 'default'"
            :aria-pressed="onlySelected"
            @click="onlySelected = !onlySelected"
          >
            {{ onlySelected ? '只看已选：开' : '只看已选：关' }}（已选 {{ selectedIds.length }} 人）
          </ElButton>
          <ElButton size="small" type="primary" :disabled="!selectedIds.length" @click="openComposer">编写成员消息</ElButton>
        </div>
        <div class="member-list">
          <p v-if="loadingMembers" class="empty-text">正在加载已加入成员…</p>
          <template v-else>
            <label v-for="person in shownMembers" :key="person.id" class="member-row">
              <ElCheckbox :model-value="selectedIds.includes(person.id)" @change="toggleMember(person.id)">
                <strong>{{ person.name }}</strong>
                <span class="text-xs text-g-500">@{{ person.username || '—' }}</span>
              </ElCheckbox>
            </label>
            <p v-if="shownMembers.length === 0" class="empty-text">没有符合条件的成员。</p>
          </template>
        </div>
      </template>
    </div>

    <!-- 定向消息编写器：旧站 AdminMemberMessageComposer 的移植，带模板预填 -->
    <ElDialog v-model="composerOpen" title="发送站内消息" width="600px" :close-on-click-modal="false" @close="composerOpen = false">
      <p class="text-xs text-g-500">消息会进入成员的通知中心，并显示为「管理员消息」。</p>
      <div class="recipients-box">
        <div class="text-xs font-bold">收件成员 · {{ chosenRecipients.length }}/100</div>
        <div v-if="chosenRecipients.length > 0 && chosenRecipients.length <= 8" class="text-xs text-g-500 mt-1">
          {{ chosenRecipients.map((r) => r.name).join('、') }}
        </div>
        <ElCollapse v-else-if="chosenRecipients.length > 8">
          <ElCollapseItem :title="`查看收件名单（${chosenRecipients.length} 人）`">
            <div class="recipients-list">
              <div v-for="r in chosenRecipients" :key="r.id" class="text-xs text-g-500">{{ r.name }}</div>
            </div>
          </ElCollapseItem>
        </ElCollapse>
        <p v-if="chosenRecipients.length > 100" class="text-xs text-danger">一次最多选择 100 位成员，请减少选中人数。</p>
        <p v-if="chosenRecipients.length === 0" class="text-xs text-g-500">没有有效收件人，请返回成员列表重新选择。</p>
      </div>
      <div class="form-grid">
        <label class="field-label">消息标题 · 最多 120 字</label>
        <ElInput v-model="composerTitle" :maxlength="120" show-word-limit placeholder="例如：关于近期网站安排的通知" />
        <label class="field-label">消息正文 · 最多 2000 字</label>
        <ElInput v-model="composerBody" type="textarea" :rows="5" :maxlength="2000" show-word-limit placeholder="输入要告诉成员的内容……" />
        <label class="field-label">点击通知后的站内跳转</label>
        <ElInput v-model="composerLink" :maxlength="300" placeholder="/me/notifications" />
        <p class="text-xs text-g-500">只接受站内路径，不会把成员跳转到外部网站。</p>
      </div>
      <template #footer>
        <ElButton :disabled="composerSending" @click="composerOpen = false">取消</ElButton>
        <ElButton type="primary" :disabled="!canSendComposer || composerSending" :loading="composerSending" @click="sendComposer">
          {{ composerSending ? '发送中…' : '确认发送' }}
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { useRouter } from 'vue-router'
  import BroadcastView from '../broadcast/index.vue'
  import NotificationsView from '../notifications/index.vue'

  interface Member {
    id: string
    name: string
    username: string
  }
  interface MessageTemplate {
    id: number
    name: string
    title: string | null
    body: string | null
  }

  const tabs = [
    { id: 'broadcast' as const, label: '弹窗广播与预约' },
    { id: 'notifications' as const, label: '站内通知' },
    { id: 'member-messages' as const, label: '成员消息' }
  ]
  type Section = (typeof tabs)[number]['id']

  const section = ref<Section>('broadcast')
  const isSuper = ref(false)
  const router = useRouter()

  /**
   * 跳到群管理页签（工单 #55 第 10 批，归「消息与通知」分组，与沟通中心同组）。
   */
  function goChatRooms(): void {
    void router.push('/admin/messaging/chatRooms')
  }

  /**
   * 跳到弹窗广播的统计与历史区（同一页签内往下翻才看得到，页头给一个真入口）。
   */
  function goBroadcastHistory(): void {
    section.value = 'broadcast'
    nextTick(() => {
      document.getElementById('broadcast-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // —— 定向成员消息（旧站 AdminCommunicationCenter 成员消息区） ——
  const members = ref<Member[]>([])
  const membersLoaded = ref(false)
  const loadingMembers = ref(false)
  const memberQuery = ref('')
  const selectedIds = ref<string[]>([])
  // wo55-221 只看已选收件人：开关打开后成员列表只显示已勾选的成员，
  // 方便复核 100 人以内的收件名单；开关旁显示已选人数。
  const onlySelected = ref(false)
  const composerOpen = ref(false)
  // 与弹窗广播共用同一模板库（broadcast_templates）：只取标题与正文
  // 预填定向消息编写器，收件人与发送渠道仍各走各的现有逻辑。
  const templates = ref<MessageTemplate[]>([])
  const templatesLoaded = ref(false)
  const templatePick = ref('')

  // —— 定向消息编写器（旧站 AdminMemberMessageComposer，模板预填版） ——
  const composerTitle = ref('')
  const composerBody = ref('')
  const composerLink = ref('/me/notifications')
  const composerSending = ref(false)

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  const shownMembers = computed<Member[]>(() => {
    const q = memberQuery.value.trim().toLocaleLowerCase()
    const selected = new Set(selectedIds.value)
    return members.value.filter(
      (person) =>
        (!onlySelected.value || selected.has(person.id)) &&
        (!q || `${person.name} ${person.username} ${person.id}`.toLocaleLowerCase().includes(q))
    )
  })

  const chosenRecipients = computed<{ id: string; name: string }[]>(() => {
    const selected = new Set(selectedIds.value)
    return members.value.filter((person) => selected.has(person.id)).map((person) => ({ id: person.id, name: person.name }))
  })

  const canSendComposer = computed<boolean>(
    () =>
      chosenRecipients.value.length > 0 &&
      chosenRecipients.value.length <= 100 &&
      composerTitle.value.trim().length > 0 &&
      composerTitle.value.trim().length <= 120 &&
      composerBody.value.trim().length > 0 &&
      composerBody.value.trim().length <= 2000 &&
      composerLink.value.trim().length <= 300 &&
      composerLink.value.trim().startsWith('/') &&
      !composerLink.value.trim().startsWith('//')
  )

  function toggleMember(id: string): void {
    if (selectedIds.value.includes(id)) {
      selectedIds.value = selectedIds.value.filter((value) => value !== id)
      return
    }
    if (selectedIds.value.length >= 100) {
      ElMessage.warning('每次最多选择 100 位成员。')
      return
    }
    selectedIds.value = [...selectedIds.value, id]
  }

  function selectShown(): void {
    const next = new Set(selectedIds.value)
    shownMembers.value.forEach((person) => {
      if (next.size < 100) next.add(person.id)
    })
    selectedIds.value = [...next]
  }

  async function loadCommMembers(): Promise<void> {
    if (membersLoaded.value || loadingMembers.value) return
    loadingMembers.value = true
    const { data, error } = await supabase
      .from('profiles')
      .select('id, display_name, username')
      .eq('joined', true)
      .in('role', ['member', 'admin', 'super_admin']) // P1-3: 定向消息收件人须含管理员与超管（原只取普通成员，admin/super_admin 选不到）
      .order('created_at', { ascending: false })
      .limit(1000)
    if (error) {
      ElMessage.error('成员名单读取失败：' + errMsg(error))
    } else {
      members.value = ((data ?? []) as { id: string; display_name: string | null; username: string | null }[]).map((person) => ({
        id: person.id,
        name: person.display_name || person.username || '成员',
        username: person.username || ''
      }))
    }
    membersLoaded.value = true
    loadingMembers.value = false
  }

  async function loadCommTemplates(): Promise<void> {
    if (templatesLoaded.value) return
    const { data } = await supabase.from('broadcast_templates').select('id, name, title, body').order('created_at', { ascending: false })
    templates.value = (data ?? []) as MessageTemplate[]
    templatesLoaded.value = true
  }

  function prefillComposerFromTemplate(): void {
    const t = templates.value.find((item) => String(item.id) === templatePick.value)
    composerTitle.value = t?.title ?? ''
    composerBody.value = t?.body ?? ''
  }

  function openComposer(): void {
    if (!chosenRecipients.value.length) return
    // 旧站 key={templatePick || 'blank'}：打开编写器时按当前所选模板预填标题与正文。
    prefillComposerFromTemplate()
    composerLink.value = '/me/notifications'
    composerOpen.value = true
  }

  // 旧站 key={templatePick || 'blank'}：编写器打开期间换模板会重挂载、
  // 按新模板重填标题与正文；此处用 watch 复现同一行为。
  watch(templatePick, () => {
    if (composerOpen.value) prefillComposerFromTemplate()
  })

  async function sendComposer(): Promise<void> {
    if (!canSendComposer.value) {
      ElMessage.warning('请检查标题、正文、站内跳转路径和收件人数。每次最多发送给 100 位成员。')
      return
    }
    try {
      await ElMessageBox.confirm('确认向 ' + chosenRecipients.value.length + ' 位成员发送站内消息？发送后无法撤回。', '确认操作', {
        confirmButtonText: '确认发送',
        cancelButtonText: '取消',
        type: 'info'
      })
    } catch {
      return
    }
    composerSending.value = true
    const { data, error } = await supabase.rpc('admin_send_member_message', {
      p_title: composerTitle.value.trim(),
      p_body: composerBody.value.trim(),
      p_recipient_ids: chosenRecipients.value.map((recipient) => recipient.id),
      p_link: composerLink.value.trim() || '/me/notifications'
    })
    composerSending.value = false
    if (error) {
      ElMessage.error('站内消息发送失败：' + errMsg(error))
      return
    }
    await logAdminAction('member_message_send', { count: chosenRecipients.value.length, title: composerTitle.value.trim() })
    ElMessage.success('站内消息已发送，成功写入 ' + String(data ?? 0) + ' 位成员的通知中心。')
    composerOpen.value = false
  }

  watch([section, isSuper], ([next, super_]) => {
    if (next !== 'member-messages') return
    void loadCommTemplates()
    if (super_) void loadCommMembers()
  })

  onMounted(async () => {
    const {
      data: { user }
    } = await supabase.auth.getUser()
    if (!user) return
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
  })
</script>

<style scoped>
  .panel-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--deai-space-2);
  }

  .panel-title {
    font-size: 16px;
    font-weight: 700;
    margin: 0;
  }

  .panel-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin: 4px 0 0;
    line-height: 1.6;
  }

  .panel-count {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .panel-note {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    line-height: 1.6;
    margin: var(--deai-space-2) 0 0;
  }

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-2);
  }

  .field-block {
    margin-top: var(--deai-space-2);
  }

  .field-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-bottom: var(--deai-space-1);
  }

  .member-list {
    max-height: 390px;
    overflow-y: auto;
    margin-top: var(--deai-space-2);
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .member-row {
    display: block;
    padding: var(--deai-space-1) 2px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    cursor: pointer;
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .recipients-box {
    margin-top: var(--deai-space-2);
    border: 1px solid var(--el-border-color-lighter);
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

  .text-danger {
    color: var(--deai-danger);
  }
</style>
