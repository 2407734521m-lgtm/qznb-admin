<template>
  <div class="admin-webhook-subscriptions-page">
    <AdminPageHeader
      title="Webhook 订阅"
      description="事件 Webhook 对外推送：站里发生指定事件时，把事件推到订阅的目标地址。每个订阅选事件类型、填目标地址、配签名密钥；每次投递记一条记录，失败可以手动重推。创建时密钥只显示一次，请立即复制保存。"
    >
      <template #actions>
        <ElButton :loading="refreshing" @click="() => void refreshAll()">刷新数据</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="roleChecked && !isAdmin" class="pin-tip">
      当前会话未完成二级 PIN 验证（my_role() 返回 member）：Webhook 订阅只对管理员与超管开放。
      请先完成二级 PIN 验证再使用本页。
    </p>
    <p v-if="loadErr" class="text-sm mb-4" style="color: #be123c">{{ loadErr }}</p>

    <div class="art-card p-5 mb-4">
      <ElTabs v-model="activeTab" @tab-change="() => void onTabChange()">
        <!-- 订阅管理 -->
        <ElTabPane label="订阅管理" name="subscriptions">
          <!-- 537：创建成功页——密钥只显示一次 -->
          <div v-if="createdSecret" class="secret-once">
            <div class="secret-once-title">订阅已创建，签名密钥只显示一次，请立即复制保存</div>
            <p class="text-sm mt-1">
              这是订阅「{{ createdSubLabel }}」的签名密钥（对方收到事件后用它验签，证明事件确实来自本站）。
              离开本页签或刷新页面后不再显示，丢了只能删掉订阅重建。
            </p>
            <div class="flex items-center gap-2 flex-wrap mt-3">
              <ElInput :model-value="createdSecret" readonly style="flex: 1; min-width: 240px" />
              <ElButton type="primary" :loading="copying" @click="() => void copySecret()">复制密钥</ElButton>
              <ElButton @click="dismissSecret">知道了</ElButton>
            </div>
          </div>

          <!-- 534：新建 / 编辑订阅（仅超管；管理员只能看投递记录） -->
          <p v-if="isAdmin && !isSuperAdmin" class="pin-tip">
            订阅的新建 / 改动 / 删除 / 测试推送只许超管；当前是管理员，只能查看投递记录。
          </p>
          <div class="sub-form">
            <div class="field-label">{{ editingId === null ? '新建订阅' : `编辑订阅 #${editingId}` }}</div>
            <div class="flex items-center gap-2 flex-wrap">
              <ElInput
                v-model="formUrl"
                placeholder="目标地址：https:// 接收事件的地址"
                clearable
                style="flex: 1; min-width: 280px"
                :disabled="!isSuperAdmin || savingForm"
              />
            </div>
            <div class="flex items-center gap-2 flex-wrap mt-3">
              <span class="text-sm text-g-500">订阅事件：</span>
              <ElCheckboxGroup v-model="formTypes" :disabled="!isSuperAdmin || savingForm">
                <ElCheckbox v-for="t in WEBHOOK_EVENT_TYPES" :key="t" :label="t">
                  {{ eventTypeNameZh(t) }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </div>
            <div class="flex items-center gap-3 flex-wrap mt-3">
              <span class="text-sm text-g-500">启用：</span>
              <ElSwitch v-model="formEnabled" :disabled="!isSuperAdmin || savingForm" />
              <ElButton
                type="primary"
                :loading="savingForm"
                :disabled="!isSuperAdmin"
                @click="() => void submitForm()"
              >
                {{ editingId === null ? '创建订阅' : '保存修改' }}
              </ElButton>
              <ElButton v-if="editingId !== null" :disabled="savingForm" @click="cancelEdit">取消编辑</ElButton>
            </div>
            <p class="text-xs text-g-500 mt-2">
              目标地址须以 https:// 开头；至少订阅一个事件类型。新建订阅时后端生成签名密钥，
              只在创建成功时返回一次（见上方提示），列表里不显示密钥。
            </p>
          </div>

          <p v-if="subsLoading && subscriptions.length === 0" class="text-sm text-g-500">正在读取订阅列表…</p>
          <ElTable
            v-else
            :data="subscriptions"
            style="width: 100%"
            empty-text="还没有 Webhook 订阅（新建一个，站里事件就能推到目标地址）。">
            <ElTableColumn label="目标地址" min-width="220">
              <template #default="{ row }">
                <div class="text-sm break-all">{{ row.target_url }}</div>
                <div class="text-xs text-g-500 mt-1">订阅 #{{ row.id }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="订阅事件" min-width="200">
              <template #default="{ row }">
                <ElTag v-for="t in row.event_types" :key="t" size="small" type="info" class="mr-1 mb-1">
                  {{ eventTypeNameZh(t) }}
                </ElTag>
                <span v-if="row.event_types.length === 0" class="text-xs text-g-500">未订阅任何事件</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag v-if="row.is_enabled" size="small" type="success">已启用</ElTag>
                <ElTag v-else size="small" type="info">已停用</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="开关" width="100">
              <template #default="{ row }">
                <ElSwitch
                  :model-value="row.is_enabled"
                  :loading="savingSub === row.id"
                  :disabled="!isSuperAdmin || savingSub === row.id"
                  @change="(val: boolean) => void toggleEnabled(row, val)"
                />
              </template>
            </ElTableColumn>
            <ElTableColumn label="创建时间" width="150">
              <template #default="{ row }">{{ formatShanghai(row.created_at) }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="220">
              <template #default="{ row }">
                <ElButton
                  size="small"
                  :disabled="!isSuperAdmin"
                  :loading="testingId === row.id"
                  @click="() => void testPush(row)"
                >
                  测试推送
                </ElButton>
                <ElButton size="small" :disabled="!isSuperAdmin" @click="() => startEdit(row)">编辑</ElButton>
                <ElButton size="small" type="danger" :disabled="!isSuperAdmin" @click="() => void deleteSub(row)">
                  删除
                </ElButton>
                <div v-if="testResults[row.id]" class="text-xs mt-1" :style="{ color: testResults[row.id]?.ok ? '#15803d' : '#be123c' }">
                  {{ testResultText(testResults[row.id]!) }}
                </div>
              </template>
            </ElTableColumn>
          </ElTable>
          <p class="text-xs text-g-500 mt-3">
            订阅列表调 admin_list_webhook_subscriptions（仅超管）；开关调 admin_update_webhook_subscription
            （只改 is_enabled）；删除调 admin_delete_webhook_subscription（删后该订阅不再收事件）。
            「测试推送」先调 admin_test_webhook_subscription 建一条测试投递，再调 emit-webhook
            的 send 动作立即发出一次，通 / 不通当场显示。
          </p>
        </ElTabPane>

        <!-- 投递记录 -->
        <ElTabPane label="投递记录" name="deliveries">
          <div class="flex items-center gap-2 flex-wrap mb-3">
            <ElSelect v-model="filterSub" placeholder="按订阅筛选" clearable style="width: 280px" @change="() => void loadDeliveries(true)">
              <ElOption label="全部订阅" :value="0" />
              <ElOption v-for="s in subscriptions" :key="s.id" :label="s.target_url" :value="s.id" />
            </ElSelect>
            <ElSelect v-model="filterStatus" placeholder="按状态筛选" clearable style="width: 160px" @change="() => void loadDeliveries(true)">
              <ElOption label="全部状态" value="" />
              <ElOption label="待处理" value="pending" />
              <ElOption label="发送中" value="sending" />
              <ElOption label="已送达" value="sent" />
              <ElOption label="失败" value="failed" />
            </ElSelect>
            <ElButton size="small" :loading="deliveriesLoading" @click="() => void loadDeliveries(true)">刷新记录</ElButton>
          </div>
          <p v-if="deliveriesLoading && deliveries.length === 0" class="text-sm text-g-500">正在读取投递记录…</p>
          <ElTable
            v-else
            :data="deliveries"
            style="width: 100%"
            empty-text="还没有投递记录（事件发生后按订阅逐条投递，每条投递记一行）。">
            <ElTableColumn label="事件类型" width="120">
              <template #default="{ row }">{{ eventTypeNameZh(row.event_type) }}</template>
            </ElTableColumn>
            <ElTableColumn label="订阅" min-width="200">
              <template #default="{ row }">
                <div class="text-sm break-all">{{ subUrlOf(row.subscription_id) }}</div>
                <div class="text-xs text-g-500 mt-1">订阅 #{{ row.subscription_id ?? '—' }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag v-if="row.status === 'success' || row.status === 'sent'" size="small" type="success">已送达</ElTag>
                <ElTag v-else-if="row.status === 'failed'" size="small" type="danger">失败</ElTag>
                <ElTag v-else-if="row.status === 'sending'" size="small" type="warning">发送中</ElTag>
                <ElTag v-else size="small" type="warning">待处理</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="响应码" width="90">
              <template #default="{ row }">{{ row.response_status ?? '—' }}</template>
            </ElTableColumn>
            <ElTableColumn label="重试次数" width="90">
              <template #default="{ row }">{{ row.retry_count }}</template>
            </ElTableColumn>
            <ElTableColumn label="失败原因" min-width="150">
              <template #default="{ row }">{{ row.error ?? '—' }}</template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="150">
              <template #default="{ row }">{{ formatShanghai(row.created_at) }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="90">
              <template #default="{ row }">
                <ElButton
                  v-if="row.status === 'failed'"
                  size="small"
                  :disabled="!isSuperAdmin"
                  :loading="retryingId === row.id"
                  @click="() => void retryRow(row)"
                >
                  重推
                </ElButton>
                <span v-else class="text-xs text-g-500">—</span>
              </template>
            </ElTableColumn>
          </ElTable>
          <div v-if="deliveryTotal > pageSize" class="mt-4 flex justify-center items-center gap-3">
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
          <p class="text-xs text-g-500 mt-3">
            投递记录调 admin_list_webhook_deliveries（按订阅与状态筛选，分页 50 条）；
            失败行点“重推”调 admin_retry_webhook_delivery 重置回待处理，再调 emit-webhook
            的 send 动作立即发一次，非失败行不重推。
          </p>
        </ElTabPane>
      </ElTabs>
    </div>

    <p class="text-xs text-g-500">
      规则来源：svix/svix-webhooks（MIT，实查与清单一致），Webhook 模型（订阅 = 目标地址 +
      事件类型 + 签名密钥；事件发生即投递；每次投递记状态、响应码、失败原因与尝试次数；
      失败可手动重推）照抄上游，已由后端移植成 SQL，本页只调契约 RPC，不自拟接口。
      详见 THIRD_PARTY_NOTICES.md 与 docs/webhook-subscriptions-admin.md。
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import {
    WEBHOOK_EVENT_TYPES,
    adminCreateWebhookSubscription,
    adminDeleteWebhookSubscription,
    adminListWebhookDeliveries,
    adminListWebhookSubscriptions,
    adminRetryWebhookDelivery,
    adminTestWebhookSubscription,
    adminUpdateWebhookSubscription,
    eventTypeNameZh,
    sendWebhookDeliveryNow,
    webhookDeliveryStatusLabel,
    type TestPushResult,
    type WebhookDeliveryRow,
    type WebhookSubscriptionRow
  } from '@/utils/webhookSubscriptions'

  /**
   * 事件 Webhook 对外推送（工单 #55 第 14 批，wo55-529~537）管理后台「Webhook 订阅」页，
   * 归「消息与通知」分组。只调契约 RPC：admin_list_webhook_subscriptions /
   * admin_create_webhook_subscription / admin_update_webhook_subscription /
   * admin_delete_webhook_subscription / admin_test_webhook_subscription /
   * admin_list_webhook_deliveries / admin_retry_webhook_delivery。权限走 my_role()：
   * 订阅的新建 / 改动 / 删除 / 测试 / 重推与订阅列表只许超管；投递列表 admin /
   * 超管。未完成二级 PIN 的管理员返回 member，入口置灰并说明原因
   * （后端再校验一次）。签名密钥（537）只在创建成功后本页内存里显示一次，
   * 切页签 / 点“知道了”即清掉，刷新页面自然消失；绝不写文件、不留存、不记日志。
   */

  const activeTab = ref<'subscriptions' | 'deliveries'>('subscriptions')
  const refreshing = ref(false)
  const loadErr = ref('')

  // ---------- 角色 ----------
  const role = ref<string | null>(null)
  const roleChecked = ref(false)
  const isAdmin = computed(() => role.value === 'admin' || role.value === 'super_admin')
  const isSuperAdmin = computed(() => role.value === 'super_admin')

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

  // ---------- 订阅列表 ----------
  const subscriptions = ref<WebhookSubscriptionRow[]>([])
  const subsLoading = ref(false)
  const savingSub = ref<number | null>(null)

  async function loadSubscriptions(): Promise<void> {
    // 订阅列表 RPC 只许超管；管理员不调，直接留空并由页内提示说明。
    if (!isSuperAdmin.value) {
      subscriptions.value = []
      return
    }
    subsLoading.value = true
    const res = await adminListWebhookSubscriptions()
    subsLoading.value = false
    if (res.error) {
      loadErr.value = `订阅列表读取失败：${res.error}`
      subscriptions.value = []
      return
    }
    subscriptions.value = res.data ?? []
  }

  function subUrlOf(subscriptionId: number | null): string {
    if (subscriptionId === null) return '—'
    return subscriptions.value.find((s) => s.id === subscriptionId)?.target_url ?? `订阅 #${subscriptionId}`
  }

  async function toggleEnabled(row: WebhookSubscriptionRow, enabled: boolean): Promise<void> {
    savingSub.value = row.id
    const res = await adminUpdateWebhookSubscription(row.id, { is_enabled: enabled })
    savingSub.value = null
    if (res.error) {
      loadErr.value = `订阅开关修改失败：${res.error}`
      await loadSubscriptions()
      return
    }
    ElMessage.success(`订阅 #${row.id}已${enabled ? '启用' : '停用'}。`)
    await loadSubscriptions()
  }

  async function deleteSub(row: WebhookSubscriptionRow): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `删除订阅 #${row.id}（${row.target_url}）？删后该订阅不再收事件，已产生的投递记录不受影响。`,
        '确认删除订阅',
        { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    const res = await adminDeleteWebhookSubscription(row.id)
    if (res.error) {
      loadErr.value = `订阅删除失败：${res.error}`
      return
    }
    ElMessage.success(`订阅 #${row.id}已删除。`)
    await loadSubscriptions()
  }

  // ---------- 新建 / 编辑订阅（534）+ 创建成功页（537） ----------
  const formUrl = ref('')
  const formTypes = ref<string[]>([])
  const formEnabled = ref(true)
  const editingId = ref<number | null>(null)
  const savingForm = ref(false)

  // 537：只放内存的创建成功密钥；切页签或点“知道了”即清掉，刷新页面自然消失。
  const createdSecret = ref<string | null>(null)
  const createdSubLabel = ref('')
  const copying = ref(false)

  function resetForm(): void {
    formUrl.value = ''
    formTypes.value = []
    formEnabled.value = true
    editingId.value = null
  }

  function startEdit(row: WebhookSubscriptionRow): void {
    editingId.value = row.id
    formUrl.value = row.target_url
    formTypes.value = [...row.event_types]
    formEnabled.value = row.is_enabled
  }

  function cancelEdit(): void {
    resetForm()
  }

  function dismissSecret(): void {
    createdSecret.value = null
    createdSubLabel.value = ''
  }

  async function copySecret(): Promise<void> {
    if (!createdSecret.value) return
    copying.value = true
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(createdSecret.value)
      } else {
        const ta = document.createElement('textarea')
        ta.value = createdSecret.value
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      ElMessage.success('签名密钥已复制，请立即保存到安全的地方。')
    } catch {
      ElMessage.error('复制失败，请手动选中密钥复制。')
    } finally {
      copying.value = false
    }
  }

  async function submitForm(): Promise<void> {
    const url = formUrl.value.trim()
    if (!url.startsWith('https://')) {
      ElMessage.error('目标地址须以 https:// 开头。')
      return
    }
    if (url.length > 2000) {
      ElMessage.error('目标地址不能超过 2000 字。')
      return
    }
    if (formTypes.value.length === 0) {
      ElMessage.error('至少订阅一个事件类型。')
      return
    }
    savingForm.value = true
    if (editingId.value === null) {
      const res = await adminCreateWebhookSubscription([...formTypes.value], url, formEnabled.value)
      savingForm.value = false
      if (res.error || !res.data) {
        loadErr.value = `订阅创建失败：${res.error ?? '后端未返回订阅。'}`
        return
      }
      createdSubLabel.value = `${res.data.subscription.target_url}（订阅 #${res.data.subscription.id}）`
      createdSecret.value = res.data.secret
      if (!res.data.secret) {
        loadErr.value = '订阅已创建，但后端没有返回签名密钥（请检查后端创建响应是否含 secret）。'
      }
      ElMessage.success('订阅已创建。')
      resetForm()
      await loadSubscriptions()
    } else {
      const id = editingId.value
      const res = await adminUpdateWebhookSubscription(id, {
        event_types: [...formTypes.value],
        target_url: url,
        is_enabled: formEnabled.value
      })
      savingForm.value = false
      if (res.error) {
        loadErr.value = `订阅修改失败：${res.error}`
        return
      }
      ElMessage.success(`订阅 #${id}已保存。`)
      resetForm()
      await loadSubscriptions()
    }
  }

  // ---------- 535：测试推送 ----------
  const testingId = ref<number | null>(null)
  const testResults = ref<Record<number, TestPushResult>>({})

  function testResultText(r: TestPushResult): string {
    if (r.ok) return `通（响应码 ${r.statusCode ?? '—'}）`
    const why = r.error ?? r.message ?? '对方未返回成功'
    return `不通（${why}${r.statusCode !== null ? `，响应码 ${r.statusCode}` : ''}）`
  }

  async function testPush(row: WebhookSubscriptionRow): Promise<void> {
    testingId.value = row.id
    const created = await adminTestWebhookSubscription(row.id)
    if (created.error || !created.data || created.data.deliveryId === null) {
      testingId.value = null
      testResults.value = {
        ...testResults.value,
        [row.id]: { ok: false, statusCode: null, deliveryId: null, error: created.error ?? '测试推送失败。', message: null }
      }
      loadErr.value = `测试推送失败：${created.error ?? '后端未返回投递。'}`
      return
    }
    // 后端只建 pending 测试投递；随后调 emit-webhook 的 send 动作立即发出一次。
    const sent = await sendWebhookDeliveryNow(created.data.deliveryId)
    testingId.value = null
    if (sent.error || !sent.data) {
      testResults.value = {
        ...testResults.value,
        [row.id]: { ok: false, statusCode: null, deliveryId: created.data.deliveryId, error: sent.error ?? '发送失败。', message: null }
      }
      loadErr.value = `测试推送发送失败：${sent.error ?? '投递服务未返回结果。'}`
      return
    }
    const outcome: TestPushResult = {
      ok: sent.data.sent,
      statusCode: sent.data.httpStatus,
      deliveryId: created.data.deliveryId,
      error: sent.data.errorCode ?? sent.data.reason,
      message:
        !sent.data.sent && sent.data.status === 'pending'
          ? '对方未返回成功，将按退避自动重试'
          : null
    }
    testResults.value = { ...testResults.value, [row.id]: outcome }
    if (outcome.ok) {
      ElMessage.success(`测试推送已通（响应码 ${outcome.statusCode ?? '—'}）。`)
    } else {
      ElMessage.error(`测试推送不通：${outcome.error ?? outcome.message ?? '对方未返回成功'}。`)
    }
    await loadDeliveries(true)
  }

  // ---------- 536：投递记录 ----------
  const deliveries = ref<WebhookDeliveryRow[]>([])
  const deliveryTotal = ref(0)
  const deliveryOffset = ref(0)
  const pageSize = 50
  const deliveriesLoading = ref(false)
  const filterSub = ref(0)
  const filterStatus = ref('')
  const retryingId = ref<number | null>(null)

  async function loadDeliveries(reset = false): Promise<void> {
    if (!isAdmin.value) return
    if (reset) deliveryOffset.value = 0
    deliveriesLoading.value = true
    const res = await adminListWebhookDeliveries(
      filterSub.value === 0 ? null : filterSub.value,
      pageSize,
      deliveryOffset.value,
      filterStatus.value || null
    )
    deliveriesLoading.value = false
    if (res.error) {
      loadErr.value = `投递记录读取失败：${res.error}`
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

  async function retryRow(row: WebhookDeliveryRow): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `用原事件重新投递一次（${eventTypeNameZh(row.event_type)} → ${subUrlOf(row.subscription_id)}）？`,
        '确认重推',
        { confirmButtonText: '确认重推', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    retryingId.value = row.id
    const res = await adminRetryWebhookDelivery(row.id)
    if (res.error) {
      retryingId.value = null
      loadErr.value = `重推失败：${res.error}`
      return
    }
    if (!res.data?.retried) {
      retryingId.value = null
      ElMessage.info(res.data?.reason ? `未重推：${res.data.reason}` : '该行不是失败状态，未重推。')
      await loadDeliveries()
      return
    }
    // 重置回 pending 后立即发一次（emit-webhook 的 send 动作），不等每分钟排空。
    const sent = await sendWebhookDeliveryNow(row.id)
    retryingId.value = null
    if (sent.error || !sent.data) {
      loadErr.value = `重推已重置、但立即发送失败：${sent.error ?? '投递服务未返回结果。'}（每分钟排空会再发）`
    } else if (sent.data.sent) {
      ElMessage.success(`已重推并送达（响应码 ${sent.data.httpStatus ?? '—'}）。`)
    } else {
      ElMessage.warning(
        `已重推（状态：${webhookDeliveryStatusLabel(sent.data.status ?? '')}，${
          sent.data.errorCode ?? sent.data.reason ?? '对方未返回成功'
        }），将按退避自动重试。`
      )
    }
    await loadDeliveries()
  }

  // ---------- 汇总 ----------
  async function onTabChange(): Promise<void> {
    loadErr.value = ''
    dismissSecret()
    if (activeTab.value === 'subscriptions') await loadSubscriptions()
    else await loadDeliveries(true)
  }

  async function refreshAll(): Promise<void> {
    refreshing.value = true
    loadErr.value = ''
    await Promise.all([loadSubscriptions(), loadDeliveries(true)])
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
    padding: 12px 16px;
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

  .sub-form {
    margin-bottom: 20px;
    padding: 14px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
  }

  .secret-once {
    margin-bottom: 20px;
    padding: 16px;
    border-radius: 8px;
    background: #fff7ed;
    color: #9a3412;
    font-size: 13px;
    line-height: 1.6;
  }

  .secret-once-title {
    font-size: 14px;
    font-weight: 700;
  }
</style>
