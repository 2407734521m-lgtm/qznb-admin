<template>
  <div class="admin-chatrooms-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">群管理</h3>
          <p class="text-xs text-g-500 mt-1">
            班级群聊后台管理：建群、解散 / 恢复、成员管理、群禁言与消息撤回。群聊复用主站 conversations（type='group'），
            消息复用 messages 表；解散只软删，消息与成员行保留备查，前端不提供真删消息的入口。
          </p>
          <p class="text-xs text-g-500 mt-1">
            模型只借 Rocket.Chat 的群聊做法（频道公开 / 私有、成员与角色、禁言、撤回、解散软删），未抄其代码。
          </p>
        </div>
        <div class="flex gap-2">
          <ElButton @click="() => void load()">刷新数据</ElButton>
          <ElButton type="primary" :disabled="!canManage" @click="openCreate">新建群聊</ElButton>
        </div>
      </div>
      <p v-if="!canManage && roleChecked" class="text-sm mt-2" style="color: var(--deai-danger)">
        群管理仅管理员可用，当前账号不是管理员。
      </p>
      <p v-if="pinBlocked" class="text-sm mt-2" style="color: var(--deai-danger)">
        当前会话未完成二级验证（42501），请先完成二级验证再使用群管理。全部接口只许管理员。
      </p>
      <p v-if="loadErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ loadErr }}</p>
      <div class="toolbar">
        <ElSelect v-model="dissolvedFilter" size="small" style="width: 150px" aria-label="按解散状态筛选" @change="() => void load(true)">
          <ElOption label="全部群聊" value="all" />
          <ElOption label="仅正常群" value="active" />
          <ElOption label="仅已解散群" value="dissolved" />
        </ElSelect>
        <ElInput v-model="searchText" placeholder="按群名搜索" size="small" style="width: 200px" clearable aria-label="按群名搜索" />
        <span class="text-xs text-g-500">共 {{ total }} 个群</span>
      </div>
    </div>

    <div class="art-card deai-card p-4">
      <p v-if="loading && rooms.length === 0" class="text-sm text-g-500">正在读取群列表…</p>
      <ElTable
        v-else
        :data="visibleRooms"
        style="width: 100%"
        :empty-text="rooms.length === 0 ? '还没有群聊，先新建一个。' : '当前筛选下没有群聊。'"
      >
        <ElTableColumn label="群名" min-width="200">
          <template #default="{ row }">
            <div class="font-bold text-sm">{{ row.group_name }}</div>
            <div class="text-xs text-g-500 mt-1">#{{ row.id }} · 建于 {{ formatShanghai(row.created_at) }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="可见性" width="80">
          <template #default="{ row }">
            <ElTag size="small" :type="row.visibility === 'public' ? 'success' : undefined">
              {{ row.visibility === 'public' ? '公开' : '私有' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="成员" width="70">
          <template #default="{ row }">{{ row.member_count }}</template>
        </ElTableColumn>
        <ElTableColumn label="最近消息" width="170">
          <template #default="{ row }">{{ row.last_message_at ? formatShanghai(row.last_message_at) : '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="150">
          <template #default="{ row }">
            <ElTag v-if="row.dissolved_at" size="small" type="danger">已解散</ElTag>
            <ElTag v-else size="small" type="success">正常</ElTag>
            <div v-if="row.dissolved_at" class="text-xs text-g-500 mt-1">解散于 {{ formatShanghai(row.dissolved_at) }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="330" fixed="right">
          <template #default="{ row }">
            <ElButton size="small" @click="() => void openMessages(row)">消息</ElButton>
            <ElButton size="small" :disabled="!canManage || Boolean(row.dissolved_at)" @click="() => void openMembers(row)">
              成员
            </ElButton>
            <ElButton
              size="small"
              :disabled="!canManage || Boolean(row.dissolved_at)"
              @click="() => void toggleVisibility(row)"
            >
              {{ row.visibility === 'public' ? '改私有' : '改公开' }}
            </ElButton>
            <ElButton
              v-if="!row.dissolved_at"
              size="small"
              type="danger"
              plain
              :disabled="!canManage"
              @click="() => void openDissolve(row)"
            >
              解散
            </ElButton>
            <ElButton v-else size="small" type="warning" plain :disabled="!canManage" @click="() => void restoreRoom(row)">
              恢复
            </ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <div v-if="total > pageSize" class="mt-4 flex justify-end">
        <ElPagination
          :current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="prev, pager, next"
          @current-change="(p: number) => void onPageChange(p)"
        />
      </div>
    </div>

    <!-- 新建群聊 -->
    <ElDialog v-model="createVisible" title="新建群聊" width="600px" :close-on-click-modal="false" @closed="resetCreate">
      <ElForm label-width="96px" label-position="left">
        <ElFormItem label="群名" required>
          <ElInput v-model="createForm.groupName" placeholder="1~40 字" maxlength="40" show-word-limit />
        </ElFormItem>
        <ElFormItem label="可见性">
          <ElSelect v-model="createForm.visibility" style="width: 160px" aria-label="群可见性">
            <ElOption label="私有（仅邀请）" value="private" />
            <ElOption label="公开（成员可列表、加入）" value="public" />
          </ElSelect>
          <span class="text-xs text-g-500 ml-4">公开群任何已入班成员可列表、加入；私有群仅邀请。</span>
        </ElFormItem>
        <ElFormItem label="初始成员">
          <ElSelect
            v-model="createForm.memberIds"
            multiple
            filterable
            collapse-tags
            collapse-tags-tooltip
            placeholder="可选：搜索用户名 / 展示名添加成员（上限 50 人，含自己）"
            style="width: 100%"
            aria-label="初始成员"
          >
            <ElOption
              v-for="p in memberOptions"
              :key="p.id"
              :label="`${p.display_name || p.username}（@${p.username}）`"
              :value="p.id"
            />
          </ElSelect>
          <p class="text-xs text-g-500 mt-1">不选也可以：创建者本人单独成群，之后再加人。</p>
        </ElFormItem>
      </ElForm>
      <p v-if="createErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ createErr }}</p>
      <template #footer>
        <ElButton @click="createVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="creating" @click="() => void submitCreate()">创建</ElButton>
      </template>
    </ElDialog>

    <!-- 解散确认（站内弹窗，不用原生 confirm） -->
    <ElDialog v-model="dissolveVisible" title="解散群聊" width="560px" :close-on-click-modal="false" @closed="resetDissolve">
      <p class="text-sm">
        解散「<strong>{{ dissolveRow?.group_name }}</strong>」？解散只软删：群从成员列表消失、不能再发言，
        但消息与成员行全部保留备查，之后还可恢复。本页不提供真删消息的入口。
      </p>
      <ElForm label-width="96px" label-position="left" class="mt-4">
        <ElFormItem label="解散原因" required>
          <ElInput
            v-model="dissolveReason"
            type="textarea"
            :rows="3"
            placeholder="8~500 字，写入审计才有意义"
            maxlength="500"
            show-word-limit
          />
        </ElFormItem>
      </ElForm>
      <p v-if="dissolveErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ dissolveErr }}</p>
      <template #footer>
        <ElButton @click="dissolveVisible = false">取消</ElButton>
        <ElButton type="danger" :loading="dissolving" @click="() => void submitDissolve()">确认解散</ElButton>
      </template>
    </ElDialog>

    <!-- 成员管理：加人 / 移出 / 禁言 / 解禁 -->
    <ElDialog
      v-model="membersVisible"
      :title="`成员管理：${membersRow?.group_name ?? ''}`"
      width="640px"
      :close-on-click-modal="false"
      @closed="resetMembers"
    >
      <p class="text-xs text-g-500 mb-4">
        没有“管理员列某群成员”的接口（后端只放群成员读成员表），这里不拼当前成员列表：
        加人从已入班成员里选；移出 / 禁言按用户名选人，后端校验“是否在本群”。群主不能直接移出，须先转让群主。
      </p>
      <ElForm label-width="96px" label-position="left">
        <ElFormItem label="加成员">
          <div class="w-full">
            <ElSelect
              v-model="addMemberIds"
              multiple
              filterable
              collapse-tags
              collapse-tags-tooltip
              placeholder="搜索用户名 / 展示名"
              style="width: 100%"
              aria-label="加成员"
            >
              <ElOption
                v-for="p in memberOptions"
                :key="p.id"
                :label="`${p.display_name || p.username}（@${p.username}）`"
                :value="p.id"
              />
            </ElSelect>
            <ElButton size="small" type="primary" class="mt-2" :loading="addingMembers" @click="() => void submitAddMembers()">
              加入所选成员
            </ElButton>
          </div>
        </ElFormItem>
        <ElFormItem label="移出成员">
          <div class="w-full">
            <ElSelect
              v-model="removeTargetId"
              filterable
              clearable
              placeholder="搜索用户名 / 展示名"
              style="width: 100%"
              aria-label="移出成员"
            >
              <ElOption
                v-for="p in memberOptions"
                :key="p.id"
                :label="`${p.display_name || p.username}（@${p.username}）`"
                :value="p.id"
              />
            </ElSelect>
            <ElButton size="small" type="danger" plain class="mt-2" :disabled="!removeTargetId" @click="() => void submitRemoveMember()">
              移出该成员
            </ElButton>
          </div>
        </ElFormItem>
        <ElFormItem label="禁言">
          <div class="w-full">
            <ElSelect
              v-model="muteTargetId"
              filterable
              clearable
              placeholder="搜索用户名 / 展示名（只针对普通成员）"
              style="width: 100%"
              aria-label="禁言成员"
            >
              <ElOption
                v-for="p in memberOptions"
                :key="p.id"
                :label="`${p.display_name || p.username}（@${p.username}）`"
                :value="p.id"
              />
            </ElSelect>
            <ElInput
              v-model="muteReason"
              type="textarea"
              :rows="2"
              placeholder="禁言原因，8~500 字"
              maxlength="500"
              show-word-limit
              class="mt-2"
            />
            <div class="flex gap-2 mt-2">
              <ElSelect v-model="muteDuration" style="width: 150px" aria-label="禁言时长">
                <ElOption label="1 小时" :value="1" />
                <ElOption label="24 小时" :value="24" />
                <ElOption label="72 小时" :value="72" />
                <ElOption label="7 天" :value="168" />
                <ElOption label="长期（手动解除）" value="permanent" />
              </ElSelect>
              <ElButton size="small" type="warning" :loading="muting" @click="() => void submitMute()">禁言</ElButton>
            </div>
          </div>
        </ElFormItem>
        <ElFormItem label="解除禁言">
          <div class="w-full">
            <ElSelect
              v-model="unmuteTargetId"
              filterable
              clearable
              placeholder="搜索用户名 / 展示名"
              style="width: 100%"
              aria-label="解除禁言成员"
            >
              <ElOption
                v-for="p in memberOptions"
                :key="p.id"
                :label="`${p.display_name || p.username}（@${p.username}）`"
                :value="p.id"
              />
            </ElSelect>
            <ElInput v-model="unmuteReason" placeholder="解除原因，1~500 字" maxlength="500" show-word-limit class="mt-2" />
            <ElButton size="small" class="mt-2" :loading="unmuting" @click="() => void submitUnmute()">解除禁言</ElButton>
          </div>
        </ElFormItem>
      </ElForm>
      <p v-if="membersErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ membersErr }}</p>
      <p v-if="membersOk" class="text-xs mt-4" style="color: #15803d">{{ membersOk }}</p>
    </ElDialog>

    <!-- 群消息备查 + 撤回 -->
    <ElDialog
      v-model="messagesVisible"
      :title="`群消息：${messagesRow?.group_name ?? ''}`"
      width="760px"
      :close-on-click-modal="false"
      @closed="resetMessages"
    >
      <p class="text-xs text-g-500 mb-4">
        备查读任意群（含已解散）的消息原文，倒序。撤回后行不删，只显示撤回态；撤回过的消息原文摘要只在审计日志里，
        这里不显示。本页不提供真删消息的按钮。
      </p>
      <p v-if="messagesErr" class="text-xs mb-4" style="color: var(--deai-danger)">{{ messagesErr }}</p>
      <div v-if="messages.length > 0" class="mb-3 flex gap-2 items-center">
        <ElSelect v-model="messageSenderFilter" placeholder="按发送人筛选" clearable style="width: 240px" aria-label="按发送人筛选群消息">
          <ElOption label="全部发送人" value="" />
          <ElOption
            v-for="s in messageSenders"
            :key="s.id"
            :label="`@${s.name}（${s.count} 条）`"
            :value="s.id"
          />
        </ElSelect>
        <span class="text-xs text-g-500">只筛选已加载的 {{ messages.length }} 条；翻页加载更早消息后可再筛。</span>
      </div>
      <p v-if="messagesLoading && messages.length === 0" class="text-sm text-g-500">正在读取消息…</p>
      <div v-else-if="messages.length === 0" class="text-sm text-g-500">这个群还没有消息。</div>
      <div v-else-if="filteredMessages.length === 0" class="text-sm text-g-500">已加载的消息中没有该发送人的消息。</div>
      <div v-for="m in filteredMessages" :key="m.id" class="message-row">
        <div class="message-head">
          <span class="font-bold text-sm">@{{ m.sender_username || '未知' }}</span>
          <span class="text-xs text-g-500 ml-2">{{ formatShanghai(m.created_at) }}</span>
          <span v-if="m.reply_to_id" class="text-xs text-g-500 ml-2">回复 #{{ m.reply_to_id }}</span>
          <ElTag v-if="m.recalled_at || m.deleted_at" size="small" type="info" class="ml-2">已撤回</ElTag>
        </div>
        <p v-if="m.recalled_at || m.deleted_at" class="text-sm text-g-500 mt-1">该消息已被撤回（撤回于 {{ formatShanghai(m.recalled_at ?? m.deleted_at ?? '') }}）。</p>
        <p v-else class="text-sm mt-1 message-body">{{ m.body }}</p>
        <div class="mt-2 flex gap-2">
          <ElButton
            v-if="!m.recalled_at && !m.deleted_at"
            size="small"
            type="danger"
            plain
            :disabled="!canManage"
            @click="() => void openRecall(m)"
          >
            撤回
          </ElButton>
          <ElButton
            v-if="!m.recalled_at && !m.deleted_at && m.sender_id"
            size="small"
            :disabled="!canManage || Boolean(messagesRow?.dissolved_at)"
            @click="() => void openMembersFor(m.sender_id ?? '')"
          >
            禁言此人
          </ElButton>
        </div>
      </div>
      <div v-if="messages.length > 0" class="mt-4 flex justify-center">
        <ElButton size="small" :loading="messagesLoading" @click="() => void loadMoreMessages()">加载更早的消息</ElButton>
      </div>
    </ElDialog>

    <!-- 撤回确认 -->
    <ElDialog v-model="recallVisible" title="撤回群消息" width="520px" :close-on-click-modal="false" @closed="resetRecall">
      <p class="text-sm">
        撤回 @{{ recallMessage?.sender_username || '未知' }} 的消息（#{{ recallMessage?.id }}）？行不删，
        正文清空并显示撤回态；非本人撤回会写入审计日志（含原文前 200 字摘要）。
      </p>
      <p class="text-sm mt-2 message-body">{{ recallMessage?.body }}</p>
      <ElInput v-model="recallReason" placeholder="撤回原因（可留空）" maxlength="500" show-word-limit class="mt-4" />
      <p v-if="recallErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ recallErr }}</p>
      <template #footer>
        <ElButton @click="recallVisible = false">取消</ElButton>
        <ElButton type="danger" :loading="recalling" @click="() => void submitRecall()">确认撤回</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    adminCreateRoom,
    adminDissolveRoom,
    adminListRoomMessages,
    adminListRooms,
    adminRestoreRoom,
    adminRoomAddMember,
    adminRoomMuteMember,
    adminRoomRemoveMember,
    adminRoomUnmuteMember,
    adminSetRoomVisibility,
    recallRoomMessage,
    rpcErrCode,
    type ChatRoom,
    type ChatRoomMessage
  } from '@/utils/chatRooms'

  /**
   * 群管理（工单 #55 第 10 批，wo55-491~500）管理后台页签，归「消息与通知」分组。
   * 只调契约 RPC：admin_list_rooms / admin_create_room / admin_set_room_visibility /
   * admin_dissolve_room / admin_restore_room / admin_room_add_member /
   * admin_room_remove_member / admin_room_mute_member / admin_room_unmute_member /
   * admin_list_room_messages / recall_room_message；成员选择读 profiles 表
   * （与沟通中心 / 弹窗广播同款口径）。不直读 conversations / messages 表。
   * 解散只软删、消息留档：前端不提供真删消息的按钮；撤回后只显示撤回态，不删行。
   * 权限走 my_role()：仅 admin / super_admin；未完成二级 PIN 的管理员返回 member，
   * 此时全部操作按钮置灰并说明原因（后端管理 RPC 会报 42501）。
   * gap1-4（拉齐大厂差距第 1 批第 4 项）：群消息原文查看此前不落审计日志、
   * 也不支持按用户筛选，已补——打开查看写 room_messages_view（只记群编号/
   * 群名/条数，不记正文），弹窗内可按发送人筛选已加载的消息。注意：这是群
   * 消息（群内成员本来就可见），不是 1v1 私信；1v1 私信无任何管理员查看
   * 入口，messages 表 RLS（m_sel）只放会话成员读，后端也无相关管理 RPC。
   * 是否把本页查看收紧为仅超管，需另行定夺并改 admin_list_room_messages
   * 的角色校验（待执行 SQL，见本批回报），前端不擅自收口。
   */

  const canManage = ref(false)
  const roleChecked = ref(false)
  const pinBlocked = ref(false)
  const loading = ref(false)
  const loadErr = ref('')
  const rooms = ref<ChatRoom[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = 50
  const dissolvedFilter = ref<'all' | 'active' | 'dissolved'>('all')
  const searchText = ref('')

  const visibleRooms = computed(() => {
    const q = searchText.value.trim()
    const list = rooms.value.filter((r) => {
      if (dissolvedFilter.value === 'active' && r.dissolved_at) return false
      if (dissolvedFilter.value === 'dissolved' && !r.dissolved_at) return false
      return true
    })
    if (!q) return list
    return list.filter((r) => r.group_name.includes(q) || String(r.id).includes(q))
  })

  function formatShanghai(iso: string): string {
    if (!iso) return '—'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  }

  async function load(resetPage = false): Promise<void> {
    if (resetPage) page.value = 1
    loading.value = true
    loadErr.value = ''
    pinBlocked.value = false
    const { data: role } = await supabase.rpc('my_role')
    canManage.value = role === 'admin' || role === 'super_admin'
    roleChecked.value = true
    const includeDissolved = dissolvedFilter.value !== 'active'
    const res = await adminListRooms(includeDissolved, pageSize, (page.value - 1) * pageSize)
    if (res.error) {
      loadErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      rooms.value = []
      total.value = 0
    } else {
      rooms.value = res.data?.rooms ?? []
      total.value = res.data?.total ?? 0
    }
    loading.value = false
  }

  async function onPageChange(p: number): Promise<void> {
    page.value = p
    await load()
  }

  // ---------- 已入班成员（加人 / 移出 / 禁言选择器共用） ----------
  interface MemberOption {
    id: string
    display_name: string | null
    username: string | null
  }
  const memberOptions = ref<MemberOption[]>([])
  const membersLoaded = ref(false)

  async function loadMemberOptions(): Promise<void> {
    if (membersLoaded.value) return
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name, username')
      .eq('joined', true)
      .in('role', ['member', 'admin', 'super_admin'])
      .order('created_at', { ascending: false })
      .limit(1000)
    memberOptions.value = (data ?? []) as MemberOption[]
    membersLoaded.value = true
  }

  function memberLabel(id: string): string {
    const p = memberOptions.value.find((m) => m.id === id)
    return p ? `@${p.username ?? p.display_name ?? id}` : id
  }

  // ---------- 新建群聊 ----------
  const createVisible = ref(false)
  const creating = ref(false)
  const createErr = ref('')
  const createForm = ref<{ groupName: string; visibility: 'public' | 'private'; memberIds: string[] }>({
    groupName: '',
    visibility: 'private',
    memberIds: []
  })

  function openCreate(): void {
    void loadMemberOptions()
    createVisible.value = true
  }

  function resetCreate(): void {
    createErr.value = ''
    creating.value = false
    createForm.value = { groupName: '', visibility: 'private', memberIds: [] }
  }

  async function submitCreate(): Promise<void> {
    createErr.value = ''
    const name = createForm.value.groupName.trim()
    if (!name || name.length > 40) {
      createErr.value = '群名须为 1~40 字。'
      return
    }
    if (createForm.value.memberIds.length > 49) {
      createErr.value = '初始成员最多 49 人（加上自己上限 50 人）。'
      return
    }
    creating.value = true
    const res = await adminCreateRoom(name, createForm.value.visibility, createForm.value.memberIds)
    creating.value = false
    if (res.error) {
      createErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    ElMessage.success(`群聊已创建（#${res.data ?? ''}）。`)
    createVisible.value = false
    await load(true)
  }

  // ---------- 解散 / 恢复 ----------
  const dissolveVisible = ref(false)
  const dissolveRow = ref<ChatRoom | null>(null)
  const dissolveReason = ref('')
  const dissolveErr = ref('')
  const dissolving = ref(false)

  function openDissolve(row: ChatRoom): void {
    dissolveRow.value = row
    dissolveReason.value = ''
    dissolveErr.value = ''
    dissolveVisible.value = true
  }

  function resetDissolve(): void {
    dissolveErr.value = ''
    dissolving.value = false
    dissolveRow.value = null
    dissolveReason.value = ''
  }

  async function submitDissolve(): Promise<void> {
    const row = dissolveRow.value
    if (!row) return
    dissolveErr.value = ''
    const reason = dissolveReason.value.trim()
    if (reason.length < 8 || reason.length > 500) {
      dissolveErr.value = '解散原因须为 8~500 字。'
      return
    }
    dissolving.value = true
    const res = await adminDissolveRoom(row.id, reason)
    dissolving.value = false
    if (res.error) {
      dissolveErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    ElMessage.success(`「${row.group_name}」已解散（软删，消息留档，可恢复）。`)
    dissolveVisible.value = false
    await load()
  }

  async function restoreRoom(row: ChatRoom): Promise<void> {
    try {
      await ElMessageBox.confirm(`恢复「${row.group_name}」？恢复后群重新出现在成员列表，可继续发言。`, '确认恢复', {
        type: 'warning',
        confirmButtonText: '确认恢复',
        cancelButtonText: '取消'
      })
    } catch {
      return
    }
    const res = await adminRestoreRoom(row.id)
    if (res.error) {
      if (res.errorCode === '42501') pinBlocked.value = true
      ElMessage.error(`恢复失败：${res.error}`)
      return
    }
    ElMessage.success(`「${row.group_name}」已恢复。`)
    await load()
  }

  async function toggleVisibility(row: ChatRoom): Promise<void> {
    const next = row.visibility === 'public' ? 'private' : 'public'
    const label = next === 'public' ? '公开' : '私有'
    try {
      await ElMessageBox.confirm(
        `把「${row.group_name}」改成${label}？公开群任何已入班成员可列表、加入；私有群仅邀请。`,
        '确认修改可见性',
        { type: 'warning', confirmButtonText: `改成${label}`, cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    const res = await adminSetRoomVisibility(row.id, next)
    if (res.error) {
      if (res.errorCode === '42501') pinBlocked.value = true
      ElMessage.error(`修改失败：${res.error}`)
      return
    }
    ElMessage.success(`「${row.group_name}」已改成${label}。`)
    await load()
  }

  // ---------- 成员管理 ----------
  const membersVisible = ref(false)
  const membersRow = ref<ChatRoom | null>(null)
  const membersErr = ref('')
  const membersOk = ref('')
  const addMemberIds = ref<string[]>([])
  const addingMembers = ref(false)
  const removeTargetId = ref('')
  const muteTargetId = ref('')
  const muteReason = ref('')
  const muteDuration = ref<number | 'permanent'>('permanent')
  const muting = ref(false)
  const unmuteTargetId = ref('')
  const unmuteReason = ref('')
  const unmuting = ref(false)

  function openMembers(row: ChatRoom, prefillMuteTarget = ''): void {
    membersRow.value = row
    membersErr.value = ''
    membersOk.value = ''
    if (prefillMuteTarget) muteTargetId.value = prefillMuteTarget
    void loadMemberOptions()
    membersVisible.value = true
  }

  function openMembersFor(senderId: string): void {
    const row = messagesRow.value
    if (!row) return
    messagesVisible.value = false
    openMembers(row, senderId)
  }

  function resetMembers(): void {
    membersErr.value = ''
    membersOk.value = ''
    membersRow.value = null
    addMemberIds.value = []
    addingMembers.value = false
    removeTargetId.value = ''
    muteTargetId.value = ''
    muteReason.value = ''
    muteDuration.value = 'permanent'
    muting.value = false
    unmuteTargetId.value = ''
    unmuteReason.value = ''
    unmuting.value = false
  }

  async function submitAddMembers(): Promise<void> {
    const row = membersRow.value
    if (!row) return
    membersErr.value = ''
    membersOk.value = ''
    if (addMemberIds.value.length === 0) {
      membersErr.value = '请先选择要加入的成员。'
      return
    }
    addingMembers.value = true
    const res = await adminRoomAddMember(row.id, addMemberIds.value)
    addingMembers.value = false
    if (res.error) {
      membersErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    membersOk.value = `已加入 ${res.data ?? 0} 人（重复加入的不计入）。`
    addMemberIds.value = []
    await load()
  }

  async function submitRemoveMember(): Promise<void> {
    const row = membersRow.value
    if (!row || !removeTargetId.value) return
    membersErr.value = ''
    membersOk.value = ''
    try {
      await ElMessageBox.confirm(`把 ${memberLabel(removeTargetId.value)} 移出「${row.group_name}」？`, '确认移出', {
        type: 'warning',
        confirmButtonText: '确认移出',
        cancelButtonText: '取消'
      })
    } catch {
      return
    }
    const res = await adminRoomRemoveMember(row.id, removeTargetId.value)
    if (res.error) {
      membersErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    membersOk.value = `已把 ${memberLabel(removeTargetId.value)} 移出本群。`
    removeTargetId.value = ''
    await load()
  }

  async function submitMute(): Promise<void> {
    const row = membersRow.value
    if (!row || !muteTargetId.value) return
    membersErr.value = ''
    membersOk.value = ''
    const reason = muteReason.value.trim()
    if (reason.length < 8 || reason.length > 500) {
      membersErr.value = '禁言原因须为 8~500 字。'
      return
    }
    muting.value = true
    const durationHours = muteDuration.value === 'permanent' ? null : muteDuration.value
    const res = await adminRoomMuteMember(row.id, muteTargetId.value, reason, durationHours)
    muting.value = false
    if (res.error) {
      membersErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    membersOk.value = `已禁言 ${memberLabel(muteTargetId.value)}（${durationHours === null ? '长期' : durationHours + ' 小时'}）。`
    muteTargetId.value = ''
    muteReason.value = ''
  }

  async function submitUnmute(): Promise<void> {
    const row = membersRow.value
    if (!row || !unmuteTargetId.value) return
    membersErr.value = ''
    membersOk.value = ''
    const reason = unmuteReason.value.trim()
    if (reason.length < 1 || reason.length > 500) {
      membersErr.value = '解除原因须为 1~500 字。'
      return
    }
    unmuting.value = true
    const res = await adminRoomUnmuteMember(row.id, unmuteTargetId.value, reason)
    unmuting.value = false
    if (res.error) {
      membersErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    membersOk.value = `已解除 ${memberLabel(unmuteTargetId.value)} 的禁言。`
    unmuteTargetId.value = ''
    unmuteReason.value = ''
  }

  // ---------- 群消息备查 + 撤回 ----------
  const messagesVisible = ref(false)
  const messagesRow = ref<ChatRoom | null>(null)
  const messages = ref<ChatRoomMessage[]>([])
  const messagesLoading = ref(false)
  const messagesErr = ref('')
  // gap1-4：按发送人筛选（只筛已加载批次；全量按用户查需后端加 p_sender_id 参数，见本批回报）。
  const messageSenderFilter = ref('')
  const messageSenders = computed<{ id: string; name: string; count: number }[]>(() => {
    const counts = new Map<string, { name: string; count: number }>()
    messages.value.forEach((m) => {
      const id = m.sender_id ?? ''
      const entry = counts.get(id) ?? { name: m.sender_username || '未知', count: 0 }
      entry.count += 1
      counts.set(id, entry)
    })
    return [...counts.entries()]
      .map(([id, entry]) => ({ id, name: entry.name, count: entry.count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN'))
  })
  const filteredMessages = computed<ChatRoomMessage[]>(() => {
    if (!messageSenderFilter.value) return messages.value
    return messages.value.filter((m) => (m.sender_id ?? '') === messageSenderFilter.value)
  })

  async function openMessages(row: ChatRoom): Promise<void> {
    messagesRow.value = row
    messages.value = []
    messagesErr.value = ''
    messageSenderFilter.value = ''
    messagesVisible.value = true
    await loadMessages()
    // gap1-4：查看群消息原文落审计日志（只记群编号/群名/条数，不记正文）。
    if (!messagesErr.value) {
      void logAdminAction('room_messages_view', { room_id: row.id, group_name: row.group_name, count: messages.value.length })
    }
  }

  async function loadMessages(): Promise<void> {
    const row = messagesRow.value
    if (!row) return
    messagesLoading.value = true
    messagesErr.value = ''
    const res = await adminListRoomMessages(row.id, 50, null)
    messagesLoading.value = false
    if (res.error) {
      messagesErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    messages.value = res.data ?? []
  }

  async function loadMoreMessages(): Promise<void> {
    const row = messagesRow.value
    if (!row || messages.value.length === 0) return
    messagesLoading.value = true
    const beforeId = messages.value[messages.value.length - 1]?.id ?? null
    const res = await adminListRoomMessages(row.id, 50, beforeId)
    messagesLoading.value = false
    if (res.error) {
      messagesErr.value = res.error
      return
    }
    const more = res.data ?? []
    if (more.length === 0) {
      ElMessage.info('没有更早的消息了。')
      return
    }
    messages.value = [...messages.value, ...more]
  }

  function resetMessages(): void {
    messagesErr.value = ''
    messagesLoading.value = false
    messagesRow.value = null
    messages.value = []
    messageSenderFilter.value = ''
  }

  const recallVisible = ref(false)
  const recallMessage = ref<ChatRoomMessage | null>(null)
  const recallReason = ref('')
  const recallErr = ref('')
  const recalling = ref(false)

  function openRecall(m: ChatRoomMessage): void {
    recallMessage.value = m
    recallReason.value = ''
    recallErr.value = ''
    recallVisible.value = true
  }

  function resetRecall(): void {
    recallErr.value = ''
    recalling.value = false
    recallMessage.value = null
    recallReason.value = ''
  }

  async function submitRecall(): Promise<void> {
    const m = recallMessage.value
    if (!m) return
    recallErr.value = ''
    recalling.value = true
    const reason = recallReason.value.trim()
    const res = await recallRoomMessage(m.id, reason ? reason : null)
    recalling.value = false
    if (res.error) {
      recallErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      return
    }
    ElMessage.success('消息已撤回（行保留，只显示撤回态）。')
    recallVisible.value = false
    await loadMessages()
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .message-row {
    padding: var(--deai-space-2) 2px;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .message-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
  }

  .message-body {
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
