<template>
  <ElDialog :model-value="true" title="成员详情" width="600px" @close="$emit('close')">
    <p v-if="msg" class="note-text">{{ msg }}</p>
    <p v-if="!profile">加载中…</p>
    <template v-else>
      <div class="member-head">
        <div class="avatar-circle">{{ (profile.display_name || profile.username || '?').slice(0, 1) }}</div>
        <div>
          <div class="member-name">{{ profile.display_name || profile.username }}</div>
          <div class="text-xs text-g-500">@{{ profile.username }}{{ profile.real_name ? ` · ${profile.real_name}` : '' }}</div>
        </div>
      </div>

      <h4 class="section-title">基础信息</h4>
      <div class="detail-list">
        <div class="detail-row"><span>用户名</span><span>{{ profile.username }}</span></div>
        <div class="detail-row"><span>邮箱</span><span>{{ email || '—' }}</span></div>
        <div class="detail-row"><span>真实姓名</span><span>{{ profile.real_name || '—' }}</span></div>
        <div v-if="contact" class="detail-row"><span>联系方式</span><span>{{ contact }}</span></div>
        <div class="detail-row"><span>站内动态</span><span>{{ stats || '—' }}</span></div>
        <div class="detail-row">
          <span>角色</span><span>{{ profile.role === 'super_admin' ? '超级管理员' : profile.role === 'admin' ? '管理员' : '成员' }}</span>
        </div>
        <div class="detail-row"><span>状态</span><span>{{ profile.joined ? '已加入班级' : '未加入' }}</span></div>
        <div class="detail-row"><span>注册</span><span>{{ (profile.created_at || '').slice(0, 16).replace('T', ' ') }}</span></div>
        <div v-if="presence" class="detail-row"><span>位置 / 设备</span><span>{{ presence }}</span></div>
        <div v-if="game" class="detail-row"><span>游戏</span><span>{{ game }}</span></div>
      </div>

      <section v-if="isSuper" class="activity-box">
        <h4 class="section-title">账号活动与会话概览</h4>
        <p v-if="activityLoading" class="text-xs text-g-500">正在读取活动记录…</p>
        <p v-else-if="activityError" class="text-danger text-xs">读取失败：{{ activityError }}</p>
        <template v-else>
          <div class="activity-grid">
            <div class="activity-cell">
              <div class="text-xs text-g-500">未过期会话</div>
              <strong class="activity-num">{{ activity?.sessions?.active_count ?? 0 }}</strong>
            </div>
            <div class="activity-cell">
              <div class="text-xs text-g-500">动态</div>
              <strong class="activity-num">{{ activity?.counts?.posts ?? 0 }}</strong>
            </div>
            <div class="activity-cell">
              <div class="text-xs text-g-500">评论</div>
              <strong class="activity-num">{{ activity?.counts?.comments ?? 0 }}</strong>
            </div>
            <div class="activity-cell">
              <div class="text-xs text-g-500">照片</div>
              <strong class="activity-num">{{ activity?.counts?.photos ?? 0 }}</strong>
            </div>
            <div class="activity-cell">
              <div class="text-xs text-g-500">普通留言</div>
              <strong class="activity-num">{{ activity?.counts?.board_messages ?? 0 }}</strong>
            </div>
            <div class="activity-cell">
              <div class="text-xs text-g-500">提交举报</div>
              <strong class="activity-num">{{ activity?.counts?.reports_submitted ?? 0 }}</strong>
            </div>
          </div>
          <div class="text-xs text-g-500 mt-2">
            最近会话活动：{{ activity?.sessions?.latest_activity_at ? new Date(activity.sessions.latest_activity_at).toLocaleString() : '暂无记录' }}
          </div>
          <h5 class="section-title mt-4">最近活动时间线</h5>
          <p v-if="!activity?.timeline?.length" class="text-xs text-g-500">暂无活动记录。</p>
          <div v-else class="timeline-list">
            <div v-for="(event, index) in activity.timeline" :key="event.event_type + event.happened_at + index" class="timeline-row">
              <div class="timeline-type">{{ event.event_type }}</div>
              <div class="timeline-body">
                <div class="text-xs">{{ event.summary }}</div>
                <div class="text-xs text-g-500">{{ new Date(event.happened_at).toLocaleString() }}</div>
              </div>
            </div>
          </div>
          <p class="text-xs text-g-500 mt-2">仅超级管理员可查看。会话仅显示未过期数量与最近活动时间，不显示 IP、设备标识、令牌或内容正文。</p>
        </template>
      </section>

      <!-- wo55-422 常用设备清单 + wo55-420 一键下线全部会话（仅超管） -->
      <section v-if="isSuper" class="activity-box">
        <h4 class="section-title">常用设备</h4>
        <p v-if="devicesLoading" class="text-xs text-g-500">正在读取设备记录…</p>
        <p v-else-if="devicesError" class="text-danger text-xs">读取失败：{{ devicesError }}</p>
        <template v-else>
          <p v-if="!devices.length" class="text-xs text-g-500">暂无设备记录（该成员登录后才会记一条）。</p>
          <div v-else class="detail-list">
            <div v-for="d in devices" :key="d.id" class="detail-row">
              <span>{{ deviceTypeLabel(d.device_type) }}{{ d.is_current ? ' · 本机' : '' }}</span>
              <span>{{ d.ip_network || '未知网络' }} · {{ (d.last_seen_at || '').slice(0, 16).replace('T', ' ') }}</span>
            </div>
          </div>
          <p class="text-xs text-g-500 mt-2">只显示设备类型与 /24 网段，不存原始 IP 与原始设备标识；“本机”指当前这台浏览器。</p>
          <div class="actions-row">
            <ElButton size="small" type="danger" :loading="revoking" @click="revokeAll">下线全部会话</ElButton>
          </div>
        </template>
      </section>

      <h4 class="section-title">详细资料</h4>
      <div class="detail-list">
        <div class="detail-row"><span>年龄</span><span>{{ profile.age ?? '—' }}</span></div>
        <div class="detail-row"><span>性格</span><span>{{ profile.personality || '—' }}</span></div>
        <div class="detail-row"><span>签名</span><span>{{ profile.signature || '—' }}</span></div>
        <div class="detail-row"><span>简介</span><span>{{ profile.bio || '—' }}</span></div>
        <div class="detail-row"><span>爱好</span><span>{{ profile.hobbies || '—' }}</span></div>
      </div>

      <template v-if="profile.intro_video_status !== 'none' || profile.intro_video_path">
        <h4 class="section-title">自我介绍视频</h4>
        <video v-if="videoUrl" :src="videoUrl" controls playsinline class="intro-video" />
        <p v-else class="text-xs text-g-500">视频加载中…</p>
      </template>

      <div class="actions-row">
        <ElButton size="small" @click="edit = !edit">{{ edit ? '取消编辑' : '高级修改' }}</ElButton>
      </div>
      <div v-if="edit" class="edit-form">
        <div v-for="field in editFields" :key="field.key" class="edit-field">
          <label class="text-xs text-g-500">{{ field.label }}</label>
          <ElInput
            v-if="field.key === 'bio' || field.key === 'hobbies'"
            v-model="form[field.key]"
            type="textarea"
            :rows="2"
          />
          <ElInput v-else v-model="form[field.key]" :inputmode="field.key === 'age' ? 'numeric' : undefined" />
        </div>
        <ElButton type="primary" :loading="busy" class="save-btn" @click="save">保存修改</ElButton>
      </div>
    </template>
    <template #footer>
      <ElButton @click="$emit('close')">关闭</ElButton>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { getSignedUrl } from '@/utils/media'
  import { getDeviceFingerprint } from '@/utils/deviceFingerprint'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface ActivityData {
    sessions?: { active_count?: number; latest_activity_at?: string | null }
    counts?: { posts?: number; comments?: number; photos?: number; board_messages?: number; reports_submitted?: number; moderation_actions?: number }
    timeline?: Array<{ event_type: string; happened_at: string; summary: string }>
  }
  interface ProfileFull {
    id: string
    username: string
    display_name: string | null
    real_name: string | null
    role: string
    joined: boolean
    created_at: string
    age: number | null
    personality: string | null
    signature: string | null
    bio: string | null
    hobbies: string | null
    avatar_path: string | null
    intro_video_path: string | null
    intro_video_status: string
  }

  const props = defineProps<{ memberId: string; isSuper: boolean }>()
  const emit = defineEmits<{ (e: 'close'): void; (e: 'changed'): void }>()

  const profile = ref<ProfileFull | null>(null)
  const email = ref('')
  const game = ref('')
  const presence = ref('')
  const contact = ref('')
  const stats = ref('')
  const activity = ref<ActivityData | null>(null)
  const activityError = ref('')
  const activityLoading = ref(false)
  const edit = ref(false)
  const form = ref({ display_name: '', signature: '', bio: '', personality: '', hobbies: '', age: '' })
  const msg = ref('')
  const busy = ref(false)
  const videoUrl = ref<string | null>(null)

  // wo55-422 常用设备清单 + wo55-420 一键下线全部会话（仅超管）。
  interface MemberDevice {
    id: string
    device_type: string
    ip_network: string | null
    first_seen_at: string
    last_seen_at: string
    muted: boolean
    is_current: boolean
  }
  const devices = ref<MemberDevice[]>([])
  const devicesLoading = ref(false)
  const devicesError = ref('')
  const revoking = ref(false)

  function deviceTypeLabel(value: string): string {
    return ({ desktop: '电脑', mobile: '手机', tablet: '平板', other: '其他设备' })[value] ?? value
  }

  async function loadDevices(): Promise<void> {
    devicesLoading.value = true
    devicesError.value = ''
    try {
      const { uaHash } = await getDeviceFingerprint()
      const { data, error } = await supabase.rpc('admin_list_member_devices', {
        p_target: props.memberId,
        p_current_ua_hash: uaHash
      })
      if (error) devicesError.value = errMsg(error)
      else {
        const payload = (data ?? {}) as { rows?: MemberDevice[] }
        devices.value = Array.isArray(payload.rows) ? payload.rows : []
      }
    } catch (e) {
      devicesError.value = errMsg(e)
    } finally {
      devicesLoading.value = false
    }
  }

  async function revokeAll(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `确定要下线 ${profile.value?.display_name || profile.value?.username || '该成员'} 在全部设备上的登录吗？下线后该成员每台设备都要重新登录。`,
        '下线全部会话',
        { confirmButtonText: '确认下线', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    revoking.value = true
    try {
      const { data, error } = await supabase.rpc('revoke_all_sessions', { p_target: props.memberId })
      if (error) {
        ElMessage.error('下线失败：' + errMsg(error))
        return
      }
      const payload = (data ?? {}) as { ok?: boolean }
      if (payload.ok !== true) {
        ElMessage.error('下线失败，请稍后重试。')
        return
      }
      await logAdminAction('revoke_all_sessions', { target: props.memberId })
      ElMessage.success('已下线该成员全部会话。')
    } catch (e) {
      ElMessage.error('下线失败：' + errMsg(e))
    } finally {
      revoking.value = false
    }
  }

  const editFields = [
    { key: 'display_name', label: '显示名' },
    { key: 'age', label: '年龄' },
    { key: 'personality', label: '性格' },
    { key: 'signature', label: '签名' },
    { key: 'bio', label: '个人简介' },
    { key: 'hobbies', label: '兴趣爱好' }
  ] as const

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  onMounted(async () => {
    const { data } = await supabase
      .from('profiles')
      .select(
        'id, username, display_name, real_name, role, joined, created_at, age, personality, signature, bio, hobbies, avatar_path, intro_video_path, intro_video_status'
      )
      .eq('id', props.memberId)
      .maybeSingle()
    if (data) {
      const row = data as ProfileFull
      profile.value = row
      form.value = {
        display_name: row.display_name || '',
        signature: row.signature || '',
        bio: row.bio || '',
        personality: row.personality || '',
        hobbies: row.hobbies || '',
        age: row.age != null ? String(row.age) : ''
      }
      if (row.intro_video_path) videoUrl.value = await getSignedUrl('videos', row.intro_video_path)
    }
    const { data: em } = await supabase.from('profile_emails').select('email').eq('profile_id', props.memberId).maybeSingle()
    if (em) email.value = (em as { email: string }).email || ''
    const { data: gp } = await supabase
      .from('game_profiles')
      .select('game_name, rank, status')
      .eq('profile_id', props.memberId)
      .maybeSingle()
    if (gp) {
      const g = gp as { game_name: string; rank: string | null; status: string }
      game.value = `${g.game_name}${g.rank ? ' · ' + g.rank : ''}（${g.status === 'approved' ? '已通过' : g.status === 'pending' ? '待审核' : '已驳回'}）`
    }
    if (props.isSuper) {
      const { data: accounts } = await supabase.rpc('admin_member_accounts')
      const accountRows = (accounts ?? []) as Array<{ id: string; location: string | null; device: string | null }>
      const account = accountRows.find((row) => row.id === props.memberId)
      if (account) {
        const parts = [
          account.location ? '自愿分享地区：' + account.location : '',
          account.device ? '登录设备：' + account.device : ''
        ].filter(Boolean)
        presence.value = parts.join(' · ')
      }
    }
    const { data: ct } = await supabase.from('profile_contacts').select('contact, social').eq('profile_id', props.memberId).maybeSingle()
    if (ct) {
      const c = ct as { contact: string | null; social: string | null }
      const parts: string[] = []
      if (c.contact) parts.push(c.contact)
      if (c.social) parts.push(c.social)
      if (parts.length) contact.value = parts.join('；')
    }
    const pc = await supabase.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', props.memberId)
    const hc = await supabase.from('album_photos').select('id', { count: 'exact', head: true }).eq('uploaded_by', props.memberId)
    stats.value = `${pc.count ?? 0}条动态 · ${hc.count ?? 0}张照片`
    if (props.isSuper) {
      activityLoading.value = true
      const { data: activityData, error: activityRpcError } = await supabase.rpc('admin_member_activity', { p_target: props.memberId })
      if (activityRpcError) activityError.value = errMsg(activityRpcError)
      else activity.value = activityData as ActivityData
      activityLoading.value = false
      await loadDevices()
    }
  })

  async function save() {
    busy.value = true
    msg.value = ''
    const ageNum = form.value.age.trim() === '' ? null : parseInt(form.value.age, 10)
    const { error } = await supabase.rpc('admin_update_profile', {
      target: props.memberId,
      p_display_name: form.value.display_name.trim() || undefined,
      p_signature: form.value.signature.trim() || undefined,
      p_bio: form.value.bio.trim() || undefined,
      p_personality: form.value.personality.trim() || undefined,
      p_hobbies: form.value.hobbies.trim() || undefined,
      p_age: ageNum ?? undefined
    })
    busy.value = false
    if (error) {
      msg.value = '保存失败：' + errMsg(error)
      return
    }
    msg.value = '已保存'
    ElMessage.success('已保存')
    edit.value = false
    emit('changed')
    if (profile.value) profile.value = { ...profile.value, display_name: form.value.display_name.trim() || profile.value.display_name }
  }
</script>

<style scoped>
  .note-text {
    font-size: 13px;
    color: var(--el-color-success);
    margin: 0 0 8px;
  }

  .member-head {
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    margin-bottom: var(--deai-space-2);
  }

  .avatar-circle {
    font-size: 30px;
    font-weight: 800;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: linear-gradient(135deg, #a5b4fc, #f0abfc);
    color: #1c2030;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .member-name {
    font-size: 16px;
    font-weight: 700;
  }

  .section-title {
    margin: 0 0 var(--deai-space-1);
    font-size: 13px;
  }

  .detail-list {
    font-size: 13px;
    line-height: 1.9;
    margin-bottom: var(--deai-space-2);
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: 4px 0;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .activity-box {
    margin-bottom: var(--deai-space-2);
    padding: var(--deai-space-2);
    border-radius: 12px;
    border: 1px solid var(--deai-border-subtle);
    background: var(--el-fill-color-lighter);
  }

  .activity-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .activity-cell {
    padding: var(--deai-space-1);
    border-radius: 9px;
    background: var(--el-fill-color-light);
  }

  .activity-num {
    font-size: 19px;
  }

  .timeline-list {
    display: grid;
    gap: var(--deai-space-1);
  }

  .timeline-row {
    display: flex;
    gap: var(--deai-space-1);
    border-top: 1px solid var(--deai-border-subtle);
    padding-top: var(--deai-space-1);
  }

  .timeline-type {
    min-width: 68px;
    font-size: 11px;
    font-weight: 700;
  }

  .timeline-body {
    min-width: 0;
    flex: 1;
  }

  .intro-video {
    width: 100%;
    border-radius: 10px;
    background: #000;
    margin-bottom: var(--deai-space-2);
  }

  .actions-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .edit-form {
    margin-top: var(--deai-space-1);
  }

  .edit-field {
    margin-bottom: 8px;
  }

  .save-btn {
    width: 100%;
  }

  .text-danger {
    color: var(--deai-danger);
  }
</style>
