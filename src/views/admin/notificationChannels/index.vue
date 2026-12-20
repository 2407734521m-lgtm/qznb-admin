<template>
  <div class="admin-notify-channels-page">
    <AdminPageHeader
      title="渠道与路由"
      description="多渠道通知路由：通知按路由优先级依次尝试各渠道，先成功的渠道送达、其余跳过，失败自动换下一个。默认路由按微信、QQ、邮件、站内信的顺序依次尝试，站内信永远最后保底。微信 / QQ 须先配 webhook 地址并由超管打开开关，未配之前只会跳过，不会报错。"
    >
      <template #actions>
        <ElButton :loading="refreshing" @click="() => void refreshAll()">刷新数据</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="roleChecked && !isAdmin" class="pin-tip">
      当前会话未完成二级 PIN 验证（my_role() 返回 member）：渠道与路由只对管理员与超管开放。
      请先完成二级 PIN 验证再使用本页。
    </p>
    <p v-if="loadErr" class="text-sm mb-4" style="color: var(--deai-danger)">{{ loadErr }}</p>

    <div class="art-card deai-card p-4 mb-4">
      <ElTabs v-model="activeTab" @tab-change="() => void onTabChange()">
        <!-- 渠道开关 -->
        <ElTabPane label="渠道开关" name="channels">
          <p v-if="channelsLoading && channels.length === 0" class="text-sm text-g-500">正在读取渠道列表…</p>
          <ElTable
            v-else
            :data="channels"
            style="width: 100%"
            empty-text="还没有渠道记录（应有站内信 / 邮件 / 微信 / QQ 共 4 行）。">
            <ElTableColumn label="渠道" min-width="140">
              <template #default="{ row }">
                <div class="font-bold text-sm">{{ row.display_name }}</div>
                <div class="text-xs text-g-500 mt-1">{{ row.channel }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="100">
              <template #default="{ row }">
                <ElTag v-if="row.enabled" size="small" type="success">已启用</ElTag>
                <ElTag v-else size="small" type="info">已停用</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="开关" width="120">
              <template #default="{ row }">
                <ElSwitch
                  :model-value="row.enabled"
                  :loading="savingChannel === row.channel"
                  :disabled="!isAdmin || savingChannel === row.channel"
                  @change="(val: boolean) => void toggleChannel(row, val)"
                />
              </template>
            </ElTableColumn>
            <ElTableColumn label="webhook 配置" min-width="260">
              <template #default="{ row }">
                <template v-if="row.channel === 'wechat' || row.channel === 'qq'">
                  <div v-if="isSuper" class="flex items-center gap-2">
                    <ElInput
                      v-model="webhookDraft[row.channel]"
                      placeholder="https:// 机器人 webhook 地址（可空）"
                      clearable
                      :disabled="savingChannel === row.channel"
                    />
                    <ElButton
                      size="small"
                      :loading="savingChannel === row.channel"
                      @click="() => void saveWebhook(row)"
                    >
                      保存
                    </ElButton>
                  </div>
                  <span v-else class="text-xs text-g-500">
                    webhook 地址只许超管配置；当前地址：
                    {{ webhookOf(row) ? '已配置' : '未配置' }}
                  </span>
                </template>
                <span v-else class="text-xs text-g-500">内置渠道，无需配置。</span>
              </template>
            </ElTableColumn>
          </ElTable>
          <p class="text-xs text-g-500 mt-4">
            渠道开关调 admin_upsert_notification_channel（p_config=null 时保留旧配置）；
            微信 / QQ 的 webhook 配置改动只许超管（后端再校验一次），配置只许 webhook_url 一个键、
            须 https://、≤500 字。微信 / QQ 未配 webhook 时该渠道分发即跳过，不记失败。
          </p>
        </ElTabPane>

        <!-- 路由配置 -->
        <ElTabPane label="路由配置" name="routes">
          <p v-if="routesLoading && routeGroups.length === 0" class="text-sm text-g-500">正在读取路由配置…</p>
          <div v-for="group in routeGroups" :key="group.type" class="route-group">
            <div class="flex items-center gap-2 mb-2">
              <strong class="text-sm">通知类型：{{ group.type }}</strong>
              <ElTag v-if="group.type === 'default'" size="small" type="info">默认路由</ElTag>
              <span class="text-xs text-g-500">拖动排序，先推排在前面的渠道；站内信必须在列（保底）。</span>
            </div>
            <VueDraggable
              v-model="group.channels"
              :disabled="!isAdmin || savingRoute === group.type"
              class="drag-list"
            >
              <div v-for="(ch, idx) in group.channels" :key="ch" class="drag-row">
                <span class="drag-handle" title="拖动排序"><ArtSvgIcon icon="ri:drag-move-line" class="drag-handle-icon" /></span>
                <span class="font-bold text-sm">{{ idx + 1 }}. {{ channelNameZh(ch) }}</span>
                <span class="text-xs text-g-500">{{ ch }}</span>
                <span class="flex-1" />
                <ElButton
                  size="small"
                  :disabled="idx === 0 || !isAdmin || savingRoute === group.type"
                  @click="() => moveChannel(group, idx, -1)"
                >
                  上移
                </ElButton>
                <ElButton
                  size="small"
                  :disabled="idx === group.channels.length - 1 || !isAdmin || savingRoute === group.type"
                  @click="() => moveChannel(group, idx, 1)"
                >
                  下移
                </ElButton>
              </div>
            </VueDraggable>
            <div class="mt-2">
              <ElButton
                size="small"
                type="primary"
                :loading="savingRoute === group.type"
                :disabled="!isAdmin"
                @click="() => void saveRoute(group)"
              >
                保存此类型路由
              </ElButton>
            </div>
          </div>
          <p v-if="routeGroups.length === 0 && !routesLoading" class="text-sm text-g-500">
            还没有任何路由配置（应至少有 default 类型一行）。
          </p>

          <div class="mt-6 pt-4" style="border-top: 1px solid var(--deai-border-subtle)">
            <div class="field-label">新增通知类型路由</div>
            <div class="flex items-center gap-2 flex-wrap">
              <ElInput
                v-model="newType"
                placeholder="类型名：小写字母、数字、下划线，1~64 字（如 order_reminder）"
                style="width: 280px"
                :disabled="!isAdmin"
              />
              <ElCheckboxGroup v-model="newChannels" :disabled="!isAdmin">
                <ElCheckbox v-for="ch in allChannels" :key="ch" :label="ch" :disabled="ch === 'in_app'">
                  {{ channelNameZh(ch) }}
                </ElCheckbox>
              </ElCheckboxGroup>
              <ElButton size="small" type="primary" :loading="savingRoute === '__new__'" :disabled="!isAdmin" @click="() => void createRoute()">
                新建路由
              </ElButton>
            </div>
            <p class="text-xs text-g-500 mt-2">
              站内信默认勾选且不可取消（保底渠道，路由必须含 in_app）；类型名不合规或未含站内信时后端报 22023。
            </p>
          </div>
          <p class="text-xs text-g-500 mt-4">
            路由列表调 admin_list_notification_routes；拖完整个列表一次提交调
            admin_set_notification_route（整型替换该类型的路由行）。没有该类型路由的通知走 default 路由。
          </p>
        </ElTabPane>

        <!-- 发送记录 -->
        <ElTabPane label="发送记录" name="deliveries">
          <div class="flex items-center gap-2 flex-wrap mb-4">
            <ElSelect v-model="filterChannel" placeholder="按渠道筛选" clearable style="width: 160px" @change="() => void loadDeliveries(true)">
              <ElOption label="全部渠道" value="" />
              <ElOption v-for="ch in allChannels" :key="ch" :label="channelNameZh(ch)" :value="ch" />
            </ElSelect>
            <ElSelect v-model="filterStatus" placeholder="按状态筛选" clearable style="width: 160px" @change="() => void loadDeliveries(true)">
              <ElOption label="全部状态" value="" />
              <ElOption label="待处理" value="pending" />
              <ElOption label="已送达" value="sent" />
              <ElOption label="失败" value="failed" />
              <ElOption label="已跳过" value="skipped" />
            </ElSelect>
            <ElButton size="small" :loading="deliveriesLoading" @click="() => void loadDeliveries(true)">刷新记录</ElButton>
          </div>
          <p v-if="deliveriesLoading && deliveries.length === 0" class="text-sm text-g-500">正在读取发送记录…</p>
          <ElTable
            v-else
            :data="deliveries"
            style="width: 100%"
            empty-text="还没有发送记录（发通知后按路由逐渠道尝试，每条尝试记一行）。">
            <ElTableColumn label="收件人" min-width="150">
              <template #default="{ row }">
                <div class="font-bold text-sm">{{ row.display_name || row.username || '—' }}</div>
                <div class="text-xs text-g-500 mt-1">@{{ row.username ?? '' }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="通知类型" width="130">
              <template #default="{ row }">{{ row.notification_type }}</template>
            </ElTableColumn>
            <ElTableColumn label="渠道" width="90">
              <template #default="{ row }">{{ channelNameZh(row.channel) }}</template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag v-if="row.status === 'sent'" size="small" type="success">已送达</ElTag>
                <ElTag v-else-if="row.status === 'failed'" size="small" type="danger">失败</ElTag>
                <ElTag v-else-if="row.status === 'skipped'" size="small" type="info">已跳过</ElTag>
                <ElTag v-else size="small" type="warning">待处理</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="失败 / 跳过原因" min-width="150">
              <template #default="{ row }">{{ errorCodeLabel(row.error_code) }}</template>
            </ElTableColumn>
            <ElTableColumn label="尝试次数" width="90">
              <template #default="{ row }">{{ row.attempt_count }}</template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="150">
              <template #default="{ row }">{{ formatShanghai(row.created_at) }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="100">
              <template #default="{ row }">
                <ElButton
                  v-if="row.status === 'failed'"
                  size="small"
                  :loading="retryingId === row.id"
                  @click="() => void retryRow(row)"
                >
                  重试
                </ElButton>
                <span v-else class="text-xs text-g-500">—</span>
              </template>
            </ElTableColumn>
          </ElTable>
          <div v-if="deliveryTotal > pageSize" class="mt-4 flex justify-center items-center gap-4">
            <ElButton size="small" :disabled="deliveryOffset === 0 || deliveriesLoading" @click="() => void changeDeliveryPage(-1)">
              上一页
            </ElButton>
            <span class="text-sm text-g-500">共 {{ deliveryTotal }} 条 · 第 {{ Math.floor(deliveryOffset / pageSize) + 1 }} 页</span>
            <ElButton
              size="small"
              :disabled="deliveryOffset + pageSize >= deliveryTotal || deliveriesLoading"
              @click="() => void changeDeliveryPage(1)"
            >
              下一页
            </ElButton>
          </div>
          <p class="text-xs text-g-500 mt-4">
            发送记录调 admin_list_notification_deliveries（行含收件人昵称）；失败行点“重试”调 Edge Function
            dispatch-notification 的 retry 动作，用该行存的标题 / 正文 / 链接快照重发同一渠道，非失败行不重发。
          </p>
        </ElTabPane>
      </ElTabs>
    </div>

    <p class="text-xs text-g-500">
      规则来源：novuhq/novu（MIT 核心，以实查为准），通知路由模型（模板 + 收件人 + 渠道优先级，
      先推 A、失败 fallback 到 B；每个渠道一个 Provider；发送记录统一记）照抄上游，已由后端移植成
      SQL + Edge Function；本页只调契约 RPC 与契约允许的 Edge Function 动作，不自拟接口。
      详见 THIRD_PARTY_NOTICES.md 与 docs/notify-channels-admin.md。
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { VueDraggable } from 'vue-draggable-plus'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import {
    adminListNotificationChannels,
    adminListNotificationDeliveries,
    adminListNotificationRoutes,
    adminSetNotificationRoute,
    adminUpsertNotificationChannel,
    channelNameZh,
    deliveryStatusLabel,
    errorCodeLabel,
    retryDelivery,
    type DeliveryRow,
    type NotificationChannelRow
  } from '@/utils/notificationChannels'

  /**
   * 多渠道通知路由（工单 #55 第 13 批，wo55-520~528）管理后台「渠道与路由」页，归
   * 「消息与通知」分组。只调契约 RPC：admin_list_notification_channels /
   * admin_upsert_notification_channel / admin_list_notification_routes /
   * admin_set_notification_route / admin_list_notification_deliveries；失败重试调
   * Edge Function dispatch-notification 的 retry 动作。权限走 my_role()：页面仅
   * admin / 超管；wechat / qq 的 webhook 配置只许超管；未完成二级 PIN 的管理员返回
   * member，入口置灰并说明原因（后端再校验一次）。
   */

  const activeTab = ref<'channels' | 'routes' | 'deliveries'>('channels')
  const refreshing = ref(false)
  const loadErr = ref('')

  // ---------- 角色 ----------
  const role = ref<string | null>(null)
  const roleChecked = ref(false)
  const isSuper = computed(() => role.value === 'super_admin')
  const isAdmin = computed(() => role.value === 'admin' || role.value === 'super_admin')

  const allChannels = ['in_app', 'email', 'wechat', 'qq'] as const

  function formatShanghai(iso: string | null): string {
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

  // ---------- 渠道开关 ----------
  const channels = ref<NotificationChannelRow[]>([])
  const channelsLoading = ref(false)
  const savingChannel = ref<string | null>(null)
  const webhookDraft = ref<Record<string, string>>({})

  function webhookOf(row: NotificationChannelRow): string {
    const v = row.config?.webhook_url
    return typeof v === 'string' ? v : ''
  }

  async function loadChannels(): Promise<void> {
    if (!isAdmin.value) return
    channelsLoading.value = true
    const res = await adminListNotificationChannels()
    channelsLoading.value = false
    if (res.error) {
      loadErr.value = `渠道列表读取失败：${res.error}`
      channels.value = []
      return
    }
    channels.value = res.data ?? []
    for (const row of channels.value) {
      webhookDraft.value[row.channel] = webhookOf(row)
    }
  }

  async function toggleChannel(row: NotificationChannelRow, enabled: boolean): Promise<void> {
    savingChannel.value = row.channel
    const res = await adminUpsertNotificationChannel(row.channel, enabled, null)
    savingChannel.value = null
    if (res.error) {
      loadErr.value = `渠道开关修改失败：${res.error}`
      await loadChannels()
      return
    }
    ElMessage.success(`${row.display_name}已${enabled ? '启用' : '停用'}。`)
    await loadChannels()
  }

  async function saveWebhook(row: NotificationChannelRow): Promise<void> {
    const url = (webhookDraft.value[row.channel] ?? '').trim()
    if (url && !url.startsWith('https://')) {
      ElMessage.error('webhook 地址须以 https:// 开头。')
      return
    }
    if (url.length > 500) {
      ElMessage.error('webhook 地址不能超过 500 字。')
      return
    }
    try {
      await ElMessageBox.confirm(
        `把${row.display_name}的通知外发地址改成${url || '（空，即清除）'}？改动后该渠道的通知会发到这个地址。`,
        '确认修改 webhook',
        { confirmButtonText: '确认修改', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    savingChannel.value = row.channel
    const res = await adminUpsertNotificationChannel(
      row.channel,
      row.enabled,
      url ? { webhook_url: url } : {}
    )
    savingChannel.value = null
    if (res.error) {
      loadErr.value = `webhook 保存失败：${res.error}`
      return
    }
    ElMessage.success(`${row.display_name}的 webhook 已保存。配好地址后还须把开关打开，渠道才会参与分发。`)
    await loadChannels()
  }

  // ---------- 路由配置 ----------
  interface RouteGroup {
    type: string
    channels: string[]
  }
  const routeGroups = ref<RouteGroup[]>([])
  const routesLoading = ref(false)
  const savingRoute = ref<string | null>(null)
  const newType = ref('')
  const newChannels = ref<string[]>(['in_app'])

  async function loadRoutes(): Promise<void> {
    if (!isAdmin.value) return
    routesLoading.value = true
    const res = await adminListNotificationRoutes()
    routesLoading.value = false
    if (res.error) {
      loadErr.value = `路由配置读取失败：${res.error}`
      routeGroups.value = []
      return
    }
    const byType = new Map<string, { channel: string; priority: number }[]>()
    for (const row of res.data ?? []) {
      const list = byType.get(row.notification_type) ?? []
      list.push({ channel: row.channel, priority: row.priority })
      byType.set(row.notification_type, list)
    }
    const groups: RouteGroup[] = []
    for (const [type, list] of byType) {
      list.sort((a, b) => a.priority - b.priority)
      groups.push({ type, channels: list.map((x) => x.channel) })
    }
    groups.sort((a, b) => (a.type === 'default' ? -1 : b.type === 'default' ? 1 : a.type.localeCompare(b.type)))
    routeGroups.value = groups
  }

  function moveChannel(group: RouteGroup, idx: number, delta: number): void {
    const target = idx + delta
    if (target < 0 || target >= group.channels.length) return
    const [item] = group.channels.splice(idx, 1)
    group.channels.splice(target, 0, item)
  }

  async function saveRoute(group: RouteGroup): Promise<void> {
    if (!group.channels.includes('in_app')) {
      ElMessage.error('路由必须含站内信（保底渠道）。')
      return
    }
    savingRoute.value = group.type
    const res = await adminSetNotificationRoute(group.type, [...group.channels])
    savingRoute.value = null
    if (res.error) {
      loadErr.value = `路由保存失败：${res.error}`
      await loadRoutes()
      return
    }
    ElMessage.success(`「${group.type}」的路由已保存：${group.channels.map(channelNameZh).join('、')}。`)
    await loadRoutes()
  }

  async function createRoute(): Promise<void> {
    const type = newType.value.trim()
    if (!/^[a-z0-9_]{1,64}$/.test(type)) {
      ElMessage.error('类型名只许小写字母、数字、下划线，1~64 字。')
      return
    }
    const channels = [...newChannels.value]
    if (!channels.includes('in_app')) channels.unshift('in_app')
    if (routeGroups.value.some((g) => g.type === type)) {
      ElMessage.error(`类型「${type}」已有路由，请直接在上面拖动排序后保存。`)
      return
    }
    savingRoute.value = '__new__'
    const res = await adminSetNotificationRoute(type, channels)
    savingRoute.value = null
    if (res.error) {
      loadErr.value = `路由新建失败：${res.error}`
      return
    }
    ElMessage.success(`「${type}」的路由已新建。`)
    newType.value = ''
    newChannels.value = ['in_app']
    await loadRoutes()
  }

  // ---------- 发送记录 ----------
  const deliveries = ref<DeliveryRow[]>([])
  const deliveryTotal = ref(0)
  const deliveryOffset = ref(0)
  const pageSize = 50
  const deliveriesLoading = ref(false)
  const filterChannel = ref('')
  const filterStatus = ref('')
  const retryingId = ref<number | null>(null)

  async function loadDeliveries(reset = false): Promise<void> {
    if (!isAdmin.value) return
    if (reset) deliveryOffset.value = 0
    deliveriesLoading.value = true
    const res = await adminListNotificationDeliveries(
      pageSize,
      deliveryOffset.value,
      filterChannel.value || null,
      filterStatus.value || null
    )
    deliveriesLoading.value = false
    if (res.error) {
      loadErr.value = `发送记录读取失败：${res.error}`
      deliveries.value = []
      deliveryTotal.value = 0
      return
    }
    deliveries.value = res.data?.rows ?? []
    deliveryTotal.value = res.data?.total ?? 0
  }

  async function changeDeliveryPage(delta: number): Promise<void> {
    deliveryOffset.value = Math.max(0, deliveryOffset.value + delta * pageSize)
    await loadDeliveries()
  }

  async function retryRow(row: DeliveryRow): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `用该行存的标题 / 正文 / 链接快照重发一次（${channelNameZh(row.channel)}）？`,
        '确认重试',
        { confirmButtonText: '确认重试', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    retryingId.value = row.id
    const res = await retryDelivery(row.id)
    retryingId.value = null
    if (res.error) {
      loadErr.value = `重试失败：${res.error}`
      return
    }
    if (res.data?.retried) {
      ElMessage.success(`已重发（${channelNameZh(row.channel)}，状态：${deliveryStatusLabel(res.data.status ?? '')}）。`)
    } else {
      ElMessage.info(res.data?.reason ? `未重发：${res.data.reason}` : '该行不是失败状态，未重发。')
    }
    await loadDeliveries()
  }

  // ---------- 汇总 ----------
  async function onTabChange(): Promise<void> {
    loadErr.value = ''
    if (activeTab.value === 'channels') await loadChannels()
    else if (activeTab.value === 'routes') await loadRoutes()
    else await loadDeliveries(true)
  }

  async function refreshAll(): Promise<void> {
    refreshing.value = true
    loadErr.value = ''
    await Promise.all([loadChannels(), loadRoutes(), loadDeliveries(true)])
    refreshing.value = false
  }

  onMounted(async () => {
    const { data: roleData } = await supabase.rpc('my_role')
    role.value = typeof roleData === 'string' ? roleData : null
    roleChecked.value = true
    if (!isAdmin.value) return
    await refreshAll()
  })
</script>

<style scoped>
  .pin-tip {
    margin-bottom: 16px;
    padding: var(--deai-space-2);
    border-radius: 8px;
    background: #fff7ed;
    color: #9a3412;
    font-size: 13px;
    line-height: 1.6;
  }

  .field-label {
    margin-bottom: 8px;
    font-size: 13px;
    font-weight: 600;
  }

  .route-group {
    margin-bottom: var(--deai-space-3);
    padding: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
  }

  .drag-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .drag-row {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    padding: var(--deai-space-1) var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    background: var(--el-bg-color);
  }

  .drag-handle {
    cursor: grab;
    color: var(--el-text-color-secondary);
  }

  .drag-handle-icon {
    font-size: 16px;
    vertical-align: -2px;
  }
</style>
