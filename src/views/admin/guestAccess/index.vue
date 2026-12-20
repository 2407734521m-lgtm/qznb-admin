<template>
  <div class="admin-guestaccess-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">游客访问管理</h3>
          <p class="text-xs text-g-500 mt-1">
            游客无需邮箱和密码，只能查看你允许公开的内容。昵称只保存在当前浏览器标签页，不创建正式账号，
            也不会计入成员人数或在线成员统计。
          </p>
          <p class="text-xs text-g-500 mt-1">
            未单独设置过的开关按「关闭」生效；上面显示的就是当前实际生效的值。
          </p>
        </div>
        <ElButton :loading="loading" @click="() => void refresh()">刷新状态</ElButton>
      </div>

      <div class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ browseEnabled ? '开放中' : '已关闭' }}</div>
          <div class="stat-label">游客入口</div>
          <div class="stat-hint">{{ entryVisible ? '登录页显示游客按钮' : '游客按钮已隐藏' }}</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ currentDurationLabel }}</div>
          <div class="stat-label">会话有效期</div>
          <div class="stat-hint">到期自动退出 · 浏览期间不延长</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ publicCount }} / 2 项</div>
          <div class="stat-label">公开内容</div>
          <div class="stat-hint">
            {{ showLoveWall ? '表白墙可见' : '表白墙不可见' }} ·
            {{ showAnnouncements ? '公告可见' : '公告不可见' }}
          </div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ scheduleEnabled ? '已启用' : '未启用' }}</div>
          <div class="stat-label">定时开放计划</div>
          <div class="stat-hint">
            {{ scheduleEnabled && scheduleStart ? fmtDisplay(scheduleStart) + ' 起' : '由总开关控制' }}
          </div>
        </div>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <p v-if="loading && !loadedOnce" class="text-sm text-g-500">正在读取游客设置…</p>
    <div v-else-if="loadErr" class="art-card deai-card p-4 mb-4">
      <p class="text-sm" style="color: var(--deai-danger)">{{ loadErr }}</p>
      <ElButton type="primary" class="mt-4" @click="() => void load()">重新读取</ElButton>
    </div>

    <div v-else>
      <!-- 会话时长档位（旧站 opsx-bars 版式照搬：对数高度，当前档位标出） -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="text-sm font-bold">会话时长档位</div>
        <p class="text-xs text-g-500 mt-1">
          当前档位以粉色标出；会话时长取会话聚合口径——游客从进入开始计时，到期退出。
        </p>
        <div class="duration-bars" role="img" :aria-label="'当前游客会话有效期为' + currentDurationLabel">
          <div
            v-for="option in SESSION_DURATIONS"
            :key="option.value"
            class="duration-bar-col"
            :class="{ 'is-current': sessionMinutes === option.value }"
          >
            <i :style="{ height: Math.max(12, Math.round((Math.log(option.value) / Math.log(1440)) * 100)) + '%' }" />
            <span>{{ option.label }}</span>
          </div>
        </div>
        <p class="text-xs text-g-500 mt-2">
          访问量、独立访客与实时访客时序图暂无数据源：本站不做 Cookie 追踪、也无访客会话统计表，
          待后端补聚合后再接，此处不展示编造数字。
        </p>
      </div>

      <!-- 游客入口链接（旧站 wo55-306 口径：本站没有单独的游客路由，入口就是主站首页） -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="text-sm font-bold">游客入口链接</div>
        <p class="text-xs text-g-500 mt-1">把这个地址发给同学，打开主站首页后点「游客登录」即可进入。</p>
        <div class="entry-link-row">
          <span class="entry-link-url">{{ guestEntryUrl }}</span>
          <ElButton size="small" @click="() => void copyGuestEntryLink()">复制游客入口链接</ElButton>
          <!-- wo55-351 复制游客开关一览：只抄已加载的 7 个开关值（纯文本），不含任何密钥。 -->
          <ElButton size="small" data-wo="wo55-351" @click="() => void copyGuestSettingsSummary()">复制游客开关一览</ElButton>
        </div>
      </div>

      <!-- 四个开关 -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="text-sm font-bold mb-4">游客访问开关</div>
        <div class="switch-list">
          <div v-for="item in switches" :key="item.key" class="switch-row">
            <div class="switch-text">
              <div class="text-sm font-bold">{{ item.label }}</div>
              <div class="text-xs text-g-500">{{ item.detail }}</div>
              <div class="switch-state" :class="{ on: isOn(item.key) }">
                {{ isOn(item.key) ? '已开启' : '已关闭' }}
              </div>
            </div>
            <ElSwitch
              :model-value="isOn(item.key)"
              :disabled="busy !== null || revokeBusy"
              :aria-label="item.label"
              @change="() => void toggleSwitch(item)"
            />
          </div>
        </div>
      </div>

      <!-- 会话有效期 -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="text-sm font-bold">游客会话有效期</div>
        <p class="text-xs text-g-500 mt-1">
          从游客进入时开始计时，到期自动退出；浏览期间不会自动延长。关闭浏览器标签页也会结束本次游客身份。
        </p>
        <div class="duration-picks">
          <ElButton
            v-for="option in SESSION_DURATIONS"
            :key="option.value"
            size="small"
            :type="sessionMinutes === option.value ? 'primary' : 'default'"
            :disabled="busy !== null || revokeBusy"
            @click="() => void save('guest_session_minutes', String(option.value), `游客会话有效期已设置为${option.label}。`)"
          >
            {{ option.label }}
          </ElButton>
        </div>
        <p class="text-xs text-g-500 mt-2">当前有效期：{{ currentDurationLabel }}</p>
      </div>

      <!-- 定时开放 -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="text-sm font-bold">定时开放游客入口</div>
        <p class="text-xs text-g-500 mt-1">
          按当前设备时区设置。计划启用后，只有在开始与结束时间之间允许游客进入；到期自动关闭，不需要管理员在线。
        </p>
        <div class="schedule-fields">
          <div>
            <label class="text-xs text-g-500">开放开始时间</label>
            <ElDatePicker
              v-model="scheduleStart"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm:ss"
              placeholder="选择开始时间"
              style="width: 100%; margin-top: var(--deai-space-1)"
            />
          </div>
          <div>
            <label class="text-xs text-g-500">开放结束时间</label>
            <ElDatePicker
              v-model="scheduleEnd"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm:ss"
              placeholder="选择结束时间"
              style="width: 100%; margin-top: var(--deai-space-1)"
            />
          </div>
        </div>
        <div class="schedule-actions">
          <ElButton
            type="primary"
            :loading="busy === 'guest_schedule'"
            :disabled="busy !== null || revokeBusy"
            @click="() => void saveGuestSchedule()"
          >
            保存并启用计划
          </ElButton>
          <ElButton :disabled="busy !== null || revokeBusy || !scheduleEnabled" @click="() => void clearGuestSchedule()">
            取消定时计划
          </ElButton>
        </div>
        <p v-if="scheduleEnabled" class="text-xs mt-2" style="color: #178a68">
          定时计划已启用 · {{ scheduleStart ? fmtDisplay(scheduleStart) : '未设置' }} 至
          {{ scheduleEnd ? fmtDisplay(scheduleEnd) : '未设置' }}
        </p>
      </div>

      <!-- 紧急清退 -->
      <div class="art-card deai-card p-4 danger-card">
        <div class="text-sm font-bold" style="color: var(--deai-danger)">紧急清退游客</div>
        <p class="text-xs text-g-500 mt-1">
          立即撤销所有当前游客会话。清退后游客需要重新输入昵称进入；不会影响正式成员或管理员。
        </p>
        <ElButton
          type="danger"
          class="mt-2"
          :loading="revokeBusy"
          :disabled="revokeBusy || busy !== null"
          @click="() => void revokeGuestSessions()"
        >
          立即结束全部游客会话
        </ElButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 游客管理：旧站 src/components/AdminGuestAccess.tsx 全量搬运。
   * 旧站 live main 85c99c813719ff9499abe109ed041d01b9aae45b 实查口径：
   * - 读：public.admin_get_guest_access_settings()（SECURITY DEFINER，admin / super_admin 可调），
   *   返回 site_settings 的 7 个键；写：public.admin_save_guest_access_setting(p_key, p_value)，
   *   白名单键 + 服务端写 admin_audit_logs（action='guest_setting_change'）。
   * - 权限：旧站 TABS_ALL 第三列为 false（管理员与超管均可），分组「系统与发布」。
   * - 键名注意：site_settings 里是 guest_browse_enabled；guest_browse_available 是服务端
   *   guest_api_private.guest_browse_available() 算出的实际可进状态（总开关 + 定时计划窗口），
   *   不是可写的设置键，不要混淆。
   * - 表白/公告两开关关着是既定改动，不是故障：照旧站口径搬，不「修」。
   * - 本站没有访客量/独立访客/实时访客数据源（无访客会话统计表），只展示设置聚合出的真实值，
   *   不编造访问数字；时序图待后端补访客会话聚合后再接。
   * - 游客入口：本站没有单独的游客路由（游客入口是主站登录页上的「游客登录」按钮），
   *   入口地址就是主站首页（旧站 WEB_BASE_URL = 'https://qianzhi.pw'，见 src/lib/webSync.ts）。
   */

  const SESSION_DURATIONS = [
    { value: 15, label: '15 分钟' },
    { value: 30, label: '30 分钟' },
    { value: 60, label: '1 小时' },
    { value: 120, label: '2 小时' },
    { value: 240, label: '4 小时' },
    { value: 480, label: '8 小时' },
    { value: 720, label: '12 小时' },
    { value: 1440, label: '24 小时' }
  ] as const

  // 游客入口链接：主站首页（旧站 wo55-306 口径）。
  const guestEntryUrl = 'https://qianzhi.pw/'

  type GuestSettings = Record<string, string>

  interface SwitchItem {
    key: string
    label: string
    detail: string
  }

  const switches: SwitchItem[] = [
    {
      key: 'guest_browse_enabled',
      label: '游客浏览总开关',
      detail: '关闭后停止新的游客进入，并让现有游客会话自动退出。'
    },
    {
      key: 'guest_entry_visible',
      label: '显示「游客登录」按钮',
      detail: '关闭后隐藏登录页、公开首页和登录入口关闭页中的游客按钮。'
    },
    {
      key: 'guest_show_love_wall',
      label: '允许游客查看表白墙',
      detail: '关闭后游客无法读取表白内容、评论数量及表白墙附件。'
    },
    {
      key: 'guest_show_announcements',
      label: '允许游客查看公告',
      detail: '关闭后游客首页不再显示公开公告，也无法打开公告列表。'
    }
  ]

  // 初始值照旧站组件的 useState 默认值；load 成功后由服务端返回覆盖。
  const settings = ref<GuestSettings>({
    guest_browse_enabled: 'false',
    guest_entry_visible: 'false',
    guest_session_minutes: '60',
    guest_session_epoch: '1',
    guest_show_love_wall: 'false',
    guest_show_announcements: 'false',
    guest_schedule: '{"enabled":false,"start_at":null,"end_at":null}'
  })
  const scheduleStart = ref('')
  const scheduleEnd = ref('')
  const scheduleEnabled = ref(false)
  const loading = ref(true)
  const loadedOnce = ref(false)
  const loadErr = ref('')
  const msg = ref('')
  const busy = ref<string | null>(null)
  const revokeBusy = ref(false)

  const browseEnabled = computed(() => settings.value.guest_browse_enabled !== 'false')
  const entryVisible = computed(() => settings.value.guest_entry_visible !== 'false')
  const showLoveWall = computed(() => settings.value.guest_show_love_wall !== 'false')
  const showAnnouncements = computed(() => settings.value.guest_show_announcements !== 'false')
  const sessionMinutes = computed(() => Number(settings.value.guest_session_minutes || 60))
  const currentDurationLabel = computed(
    () => SESSION_DURATIONS.find((x) => x.value === sessionMinutes.value)?.label || '1 小时'
  )
  const publicCount = computed(() => (showLoveWall.value ? 1 : 0) + (showAnnouncements.value ? 1 : 0))

  function isOn(key: string): boolean {
    return settings.value[key] !== 'false'
  }

  /** ISO 时间转本地 'YYYY-MM-DDTHH:mm:ss'（供 ElDatePicker value-format 用）。 */
  function toLocalDateTimeInput(value: string): string {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
      `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    )
  }

  function fmtDisplay(value: string): string {
    if (!value) return '未设置'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return '未设置'
    return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  }

  function showMsg(text: string): void {
    msg.value = text
    ElMessage.info(text)
  }

  async function load(): Promise<void> {
    loading.value = true
    loadErr.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_get_guest_access_settings')
      if (error || !data || typeof data !== 'object') {
        throw new Error(error?.message || '返回数据无效')
      }
      const next: GuestSettings = { ...settings.value, ...(data as Record<string, string>) }
      settings.value = next
      try {
        const plan = JSON.parse(next.guest_schedule || '{}') as {
          start_at?: string | null
          end_at?: string | null
          enabled?: boolean
        }
        scheduleStart.value = toLocalDateTimeInput(plan.start_at || '')
        scheduleEnd.value = toLocalDateTimeInput(plan.end_at || '')
        scheduleEnabled.value = plan.enabled === true
      } catch {
        scheduleStart.value = ''
        scheduleEnd.value = ''
        scheduleEnabled.value = false
        showMsg('游客定时计划格式异常，请重新设置。')
      }
      loadedOnce.value = true
    } catch (error) {
      loadErr.value = '读取游客访问设置失败：' + (error instanceof Error ? error.message : '返回数据无效')
    } finally {
      loading.value = false
    }
  }

  async function refresh(): Promise<void> {
    msg.value = ''
    await load()
  }

  async function save(key: string, value: string, successMessage?: string): Promise<boolean> {
    busy.value = key
    try {
      const { error } = await supabase.rpc('admin_save_guest_access_setting', {
        p_key: key,
        p_value: value
      })
      if (error) {
        showMsg('保存游客设置失败：' + error.message)
        return false
      }
      settings.value = { ...settings.value, [key]: value }
      await logAdminAction('guest_setting_change', { key, value })
      if (successMessage) showMsg(successMessage)
      return true
    } finally {
      busy.value = null
    }
  }

  async function toggleSwitch(item: SwitchItem): Promise<void> {
    const enabled = isOn(item.key)
    const next = !enabled
    if (!next) {
      try {
        await ElMessageBox.confirm(
          item.key === 'guest_browse_enabled'
            ? '关闭游客浏览后，游客将不能继续浏览；正式账号不受影响。确定关闭？'
            : `关闭「${item.label}」后，游客将无法再看到对应入口或内容。确定继续？`,
          '确认关闭',
          { confirmButtonText: '确定关闭', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    await save(item.key, String(next), `${item.label}已${next ? '开启' : '关闭'}。`)
  }

  async function saveGuestSchedule(): Promise<void> {
    if (!scheduleStart.value || !scheduleEnd.value) {
      showMsg('请同时设置游客开放开始和结束时间。')
      return
    }
    const start = new Date(scheduleStart.value)
    const end = new Date(scheduleEnd.value)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      showMsg('游客开放时间格式无效，请重新选择。')
      return
    }
    if (end <= start) {
      showMsg('游客开放结束时间必须晚于开始时间。')
      return
    }
    if (end <= new Date()) {
      showMsg('游客开放结束时间必须晚于当前时间。')
      return
    }
    const value = JSON.stringify({ enabled: true, start_at: start.toISOString(), end_at: end.toISOString() })
    const ok = await save('guest_schedule', value, '游客开放计划已保存；仅在设定时间段内允许游客进入。')
    if (ok) scheduleEnabled.value = true
  }

  async function clearGuestSchedule(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '取消游客定时开放计划？游客入口将改为由总开关控制。',
        '取消定时计划',
        { confirmButtonText: '取消计划', cancelButtonText: '保留', type: 'warning' }
      )
    } catch {
      return
    }
    const value = JSON.stringify({ enabled: false, start_at: null, end_at: null })
    const ok = await save('guest_schedule', value, '游客定时开放计划已取消。')
    if (ok) {
      scheduleEnabled.value = false
      scheduleStart.value = ''
      scheduleEnd.value = ''
    }
  }

  async function revokeGuestSessions(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '立即结束所有游客会话？已进入的游客会在下一次配置刷新时退出，最迟约 15 秒；今后仍可按设置重新进入。',
        '紧急清退游客',
        { confirmButtonText: '立即清退', cancelButtonText: '取消', type: 'error' }
      )
    } catch {
      return
    }
    const currentEpoch = Math.max(1, Number.parseInt(settings.value.guest_session_epoch || '1', 10) || 1)
    const nextEpoch = currentEpoch + 1
    revokeBusy.value = true
    try {
      const { error } = await supabase.rpc('admin_save_guest_access_setting', {
        p_key: 'guest_session_epoch',
        p_value: String(nextEpoch)
      })
      if (error) {
        showMsg('清退游客失败：' + error.message)
        return
      }
      settings.value = { ...settings.value, guest_session_epoch: String(nextEpoch) }
      await logAdminAction('guest_sessions_revoke', { epoch: nextEpoch })
      showMsg('清退指令已生效，当前游客会话将在配置刷新后自动结束。')
    } finally {
      revokeBusy.value = false
    }
  }

  async function copyGuestEntryLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(guestEntryUrl)
      showMsg('已复制游客入口链接')
    } catch {
      const ta = document.createElement('textarea')
      ta.value = guestEntryUrl
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        showMsg('已复制游客入口链接')
      } catch {
        showMsg('复制失败：当前浏览器不允许访问剪贴板，请手动复制。')
      }
      ta.remove()
    }
  }

  // wo55-351 复制游客开关一览：只抄已加载 settings 的 7 个开关值（纯文本），
  // 定时开放计划只抄 enabled 与起止时间（取已解析的 scheduleEnabled /
  // scheduleStart / scheduleEnd，不含任何密钥）；剪贴板写法复用上方的
  // copyGuestEntryLink（含临时文本域兜底）。
  async function copyGuestSettingsSummary(): Promise<void> {
    const onOff = (key: string) => (settings.value[key] !== 'false' ? '已开启' : '已关闭')
    const scheduleText = scheduleEnabled.value
      ? '已启用' + (scheduleStart.value ? ' ' + fmtDisplay(scheduleStart.value) : '') + ' 至 ' + (scheduleEnd.value ? fmtDisplay(scheduleEnd.value) : '')
      : '未启用'
    const text = [
      '游客开关一览',
      '游客浏览总开关：' + onOff('guest_browse_enabled'),
      '显示「游客登录」按钮：' + onOff('guest_entry_visible'),
      '允许游客查看表白墙：' + onOff('guest_show_love_wall'),
      '允许游客查看公告：' + onOff('guest_show_announcements'),
      '游客会话有效期：' + currentDurationLabel.value,
      '游客会话轮次：' + (settings.value.guest_session_epoch || ''),
      '定时开放计划：' + scheduleText
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      showMsg('已复制游客开关一览')
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        showMsg('已复制游客开关一览')
      } catch {
        showMsg('复制失败：当前浏览器不允许访问剪贴板，请手动复制。')
      }
      ta.remove()
    }
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  @media (max-width: 700px) {
    .stat-grid {
      grid-template-columns: 1fr;
    }
  }

  .stat-card {
    padding: var(--deai-space-2);
  }

  .stat-value {
    font-size: 24px;
    font-weight: 800;
    line-height: 1.2;
  }

  .stat-label {
    font-size: 13px;
    font-weight: 700;
    margin-top: 4px;
  }

  .stat-hint {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .duration-bars {
    display: flex;
    align-items: flex-end;
    gap: var(--deai-space-1);
    height: 120px;
    margin-top: var(--deai-space-2);
  }

  .duration-bar-col {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    height: 100%;
    gap: var(--deai-space-1);
  }

  .duration-bar-col i {
    display: block;
    width: 100%;
    max-width: 34px;
    border-radius: 6px 6px 0 0;
    background: var(--el-fill-color-dark);
  }

  .duration-bar-col.is-current i {
    background: #ec4899;
  }

  .duration-bar-col span {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    white-space: nowrap;
  }

  .duration-bar-col.is-current span {
    color: #ec4899;
    font-weight: 700;
  }

  .entry-link-row {
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .entry-link-url {
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .switch-list {
    display: grid;
    gap: var(--deai-space-1);
  }

  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) var(--deai-space-2);
    border-radius: var(--deai-radius-card);
    border: 1px solid var(--deai-border-subtle);
    background: #fff;
  }

  .switch-text {
    min-width: 0;
  }

  .switch-state {
    font-size: 10.5px;
    margin-top: 3px;
    color: var(--deai-danger);
  }

  .switch-state.on {
    color: #178a68;
  }

  .duration-picks {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .schedule-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-1);
  }

  @media (max-width: 700px) {
    .schedule-fields {
      grid-template-columns: 1fr;
    }
  }

  .schedule-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .danger-card {
    background: #fff7f7;
    border-color: var(--deai-border-subtle);
  }
</style>
