<template>
  <div class="admin-open-api-page">
    <AdminPageHeader
      title="开放 API"
      description="对外开放的只读 API：调用方拿 API Key 调公开动态列表与成员统计。Key 明文只在发放时显示一次，请立即复制保存；库里只存哈希，丢了只能重新发。超限按每分钟限额返回 429。"
    >
      <template #actions>
        <ElButton :loading="refreshing" @click="() => void refreshAll()">刷新数据</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="roleChecked && !isSuperAdmin" class="pin-tip">
      开放 API 只对超管开放（my_role() 返回 {{ role ?? 'member' }}）：消费者的新建、Key 的发放 /
      吊销、用量统计都只许超管。请先完成二级 PIN 验证再使用本页。
    </p>
    <p v-if="loadErr" class="text-sm mb-4" style="color: #be123c">{{ loadErr }}</p>
    <p v-if="apiBaseUrl" class="text-sm mb-4" style="color: #475569">
      公开接口地址：{{ apiBaseUrl }}（GET /posts、GET /members/stats、POST /verify；Key 放 X-API-Key 头或 apikey 查询参数）
    </p>

    <div class="art-card p-5 mb-4">
      <ElTabs v-model="activeTab" @tab-change="() => void onTabChange()">
        <!-- 消费者与 Key -->
        <ElTabPane label="消费者与 Key" name="keys">
          <!-- 542：发 Key 成功页——Key 明文只显示一次 -->
          <div v-if="createdSecret" class="secret-once">
            <div class="secret-once-title">Key 已发放，只显示一次，请立即复制保存</div>
            <p class="text-sm mt-1">
              这是消费者「{{ createdKeyLabel }}」的 API Key。离开本页签或刷新页面后不再显示，
              丢了只能吊销重发。库里只存哈希，任何人（包括超管）都查不到明文。
            </p>
            <div class="flex items-center gap-2 flex-wrap mt-3">
              <ElInput :model-value="createdSecret" readonly style="flex: 1; min-width: 240px" />
              <ElButton type="primary" :loading="copying" @click="() => void copySecret()">复制 Key</ElButton>
              <ElButton @click="dismissSecret">知道了</ElButton>
            </div>
          </div>

          <!-- 538：新建消费者（仅超管） -->
          <div class="sub-form">
            <div class="field-label">新建消费者</div>
            <div class="flex items-center gap-2 flex-wrap">
              <ElInput
                v-model="formName"
                placeholder="名称：如 第三方小程序"
                clearable
                style="flex: 1; min-width: 200px"
                :disabled="!isSuperAdmin || savingConsumer"
              />
              <ElInput
                v-model="formPurpose"
                placeholder="用途：如 在小程序里展示班级动态"
                clearable
                style="flex: 1; min-width: 280px"
                :disabled="!isSuperAdmin || savingConsumer"
              />
              <ElButton
                type="primary"
                :loading="savingConsumer"
                :disabled="!isSuperAdmin"
                @click="() => void submitConsumer()"
              >
                创建消费者
              </ElButton>
            </div>
          </div>

          <p v-if="consumersLoading && consumers.length === 0" class="text-sm text-g-500">正在读取消费者列表…</p>
          <ElTable
            v-else
            :data="consumers"
            style="width: 100%"
            empty-text="还没有消费者（新建一个，再给它发 Key）。">
            <ElTableColumn label="消费者" min-width="200">
              <template #default="{ row }">
                <div class="text-sm">{{ row.name }}</div>
                <div class="text-xs text-g-500 mt-1">{{ row.purpose || '未写用途' }} · 消费者 #{{ row.id }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="Key 数" width="80">
              <template #default="{ row }">{{ row.key_count }}</template>
            </ElTableColumn>
            <ElTableColumn label="创建时间" width="150">
              <template #default="{ row }">{{ formatShanghai(row.created_at) }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="120">
              <template #default="{ row }">
                <ElButton size="small" :disabled="!isSuperAdmin" @click="() => startIssue(row)">发 Key</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>

          <!-- 542 / 543：发 Key 表单（仅超管） -->
          <div v-if="issuingConsumer" class="sub-form mt-4">
            <div class="field-label">给「{{ issuingConsumer.name }}」发 Key</div>
            <div class="flex items-center gap-2 flex-wrap mt-3">
              <span class="text-sm text-g-500">权限范围：</span>
              <ElCheckboxGroup v-model="formScopes" :disabled="savingKey">
                <ElCheckbox v-for="s in API_KEY_SCOPES" :key="s" :label="s">
                  {{ apiScopeNameZh(s) }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </div>
            <div class="flex items-center gap-3 flex-wrap mt-3">
              <span class="text-sm text-g-500">每分钟限额：</span>
              <ElInputNumber v-model="formLimit" :min="1" :max="1000" :disabled="savingKey" />
              <span class="text-sm text-g-500">过期时间（留空不过期）：</span>
              <ElInput
                v-model="formExpires"
                placeholder="如 2027-06-30 23:59"
                clearable
                style="width: 200px"
                :disabled="savingKey"
              />
              <ElButton type="primary" :loading="savingKey" @click="() => void submitIssue()">发放 Key</ElButton>
              <ElButton :disabled="savingKey" @click="cancelIssue">取消</ElButton>
            </div>
            <p class="text-xs text-g-500 mt-2">
              只开放只读类两项（公开动态列表、成员统计），不开放写接口。超限按每分钟限额返回 429。
            </p>
          </div>

          <p class="text-xs text-g-500 mt-4 mb-2">全部 Key（只显示前缀与指纹，不含明文）</p>
          <p v-if="keysLoading && keys.length === 0" class="text-sm text-g-500">正在读取 Key 列表…</p>
          <ElTable
            v-else
            :data="keys"
            style="width: 100%"
            empty-text="还没有发放过 Key。">
            <ElTableColumn label="Key" min-width="200">
              <template #default="{ row }">
                <div class="text-sm">{{ row.key_prefix }}…</div>
                <div class="text-xs text-g-500 mt-1">指纹 {{ row.key_fingerprint }} · Key #{{ row.id }} · 消费者 #{{ row.consumer_id }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="权限范围" min-width="160">
              <template #default="{ row }">
                <ElTag v-for="s in row.scopes" :key="s" size="small" type="info" class="mr-1 mb-1">
                  {{ apiScopeNameZh(s) }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="每分钟限额" width="100">
              <template #default="{ row }">{{ row.per_minute_limit }}</template>
            </ElTableColumn>
            <ElTableColumn label="过期时间" width="150">
              <template #default="{ row }">{{ formatShanghai(row.expires_at) }}</template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag v-if="row.revoked_at" size="small" type="danger">已吊销</ElTag>
                <ElTag v-else-if="row.expires_at && new Date(row.expires_at).getTime() <= Date.now()" size="small" type="warning">已过期</ElTag>
                <ElTag v-else size="small" type="success">有效</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="100">
              <template #default="{ row }">
                <ElButton
                  v-if="!row.revoked_at"
                  size="small"
                  type="danger"
                  :disabled="!isSuperAdmin"
                  :loading="revokingId === row.id"
                  @click="() => void revokeRow(row)"
                >
                  吊销
                </ElButton>
                <span v-else class="text-xs text-g-500">—</span>
              </template>
            </ElTableColumn>
          </ElTable>
          <p class="text-xs text-g-500 mt-3">
            消费者与 Key 调 admin_list_api_consumers / admin_create_api_consumer /
            admin_list_api_keys / admin_issue_api_key / admin_revoke_api_key（只许超管）。
            吊销立即生效，验签时校验 revoked_at。
          </p>
        </ElTabPane>

        <!-- 用量统计 -->
        <ElTabPane label="用量统计" name="usage">
          <div class="flex items-center gap-2 flex-wrap mb-3">
            <ElSelect v-model="usageKeyFilter" placeholder="按 Key 筛选" clearable style="width: 280px" @change="() => void loadUsage()">
              <ElOption label="全部 Key" :value="0" />
              <ElOption v-for="k in keys" :key="k.id" :label="`${k.key_prefix}…（Key #${k.id}）`" :value="k.id" />
            </ElSelect>
            <ElSelect v-model="usageDays" placeholder="天数" style="width: 120px" @change="() => void loadUsage()">
              <ElOption label="近 7 天" :value="7" />
              <ElOption label="近 30 天" :value="30" />
              <ElOption label="近 90 天" :value="90" />
            </ElSelect>
            <ElButton size="small" :loading="usageLoading" @click="() => void loadUsage()">刷新用量</ElButton>
          </div>
          <p v-if="usageLoading && usage.length === 0" class="text-sm text-g-500">正在读取用量…</p>
          <ElTable
            v-else
            :data="usage"
            style="width: 100%"
            empty-text="最近没有调用记录（有调用后按 Key、按天汇总在这里）。">
            <ElTableColumn label="日期" width="120">
              <template #default="{ row }">{{ row.day }}</template>
            </ElTableColumn>
            <ElTableColumn label="Key" width="120">
              <template #default="{ row }">Key #{{ row.key_id }}</template>
            </ElTableColumn>
            <ElTableColumn label="接口" width="140">
              <template #default="{ row }">{{ row.endpoint === 'posts' ? '公开动态列表' : '成员统计' }}</template>
            </ElTableColumn>
            <ElTableColumn label="调用量" width="100">
              <template #default="{ row }">{{ row.calls }}</template>
            </ElTableColumn>
            <ElTableColumn label="成功" width="100">
              <template #default="{ row }">{{ row.ok }}</template>
            </ElTableColumn>
            <ElTableColumn label="超限 429" width="100">
              <template #default="{ row }">
                <span :style="row.rate_limited > 0 ? { color: '#be123c', fontWeight: 600 } : undefined">{{ row.rate_limited }}</span>
              </template>
            </ElTableColumn>
          </ElTable>
          <p class="text-xs text-g-500 mt-3">
            用量调 admin_list_api_key_usage（按 Key、按天汇总；429 次数单列）。超限的调用
            在用量区标红，超限的 Key 可考虑调高每分钟限额（重新发 Key）或吊销。
          </p>
        </ElTabPane>
      </ElTabs>
    </div>

    <p class="text-xs text-g-500">
      规则来源：Kong/kong（Apache-2.0，实查与清单一致），key-auth + rate-limiting
      插件模型（Consumer + Key + 每分钟限额、超限 429）照抄上游，已由后端移植成
      SQL + Edge Function public-api，本页只调契约 RPC，不自拟接口。
      详见 THIRD_PARTY_NOTICES.md 与 docs/open-api-admin.md。
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import {
    API_KEY_SCOPES,
    adminCreateApiConsumer,
    adminIssueApiKey,
    adminListApiConsumers,
    adminListApiKeyUsage,
    adminListApiKeys,
    adminRevokeApiKey,
    apiScopeNameZh,
    publicApiBaseUrl,
    type ApiConsumerRow,
    type ApiKeyRow,
    type ApiKeyUsageRow
  } from '@/utils/openApi'

  /**
   * 开放 API / API Key 管理（工单 #55 第 15 批，wo55-538~546）管理后台「开放 API」页，
   * 归「消息与通知」分组（与 Webhook 订阅同组，都是对外接口）。只调契约 RPC：
   * admin_list_api_consumers / admin_create_api_consumer / admin_list_api_keys /
   * admin_issue_api_key / admin_revoke_api_key / admin_list_api_key_usage。
   * 权限走 my_role()：全部操作只许超管（Key 能读全站公开数据，与改邮件发件域
   * 同级风险），未完成二级 PIN 的超管返回 member，入口置灰并说明原因
   * （后端再校验一次）。Key 明文（542）只在发放成功后本页内存里显示一次，
   * 切页签 / 点“知道了”即清掉，刷新页面自然消失；绝不写文件、不留存、不记日志。
   */

  const activeTab = ref<'keys' | 'usage'>('keys')
  const refreshing = ref(false)
  const loadErr = ref('')
  const apiBaseUrl = ref('')

  // ---------- 角色 ----------
  const role = ref<string | null>(null)
  const roleChecked = ref(false)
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

  // ---------- 消费者 ----------
  const consumers = ref<ApiConsumerRow[]>([])
  const consumersLoading = ref(false)
  const formName = ref('')
  const formPurpose = ref('')
  const savingConsumer = ref(false)

  async function loadConsumers(): Promise<void> {
    if (!isSuperAdmin.value) {
      consumers.value = []
      return
    }
    consumersLoading.value = true
    const res = await adminListApiConsumers()
    consumersLoading.value = false
    if (res.error) {
      loadErr.value = `消费者列表读取失败：${res.error}`
      consumers.value = []
      return
    }
    consumers.value = res.data ?? []
  }

  async function submitConsumer(): Promise<void> {
    const name = formName.value.trim()
    if (!name) {
      ElMessage.error('请填写消费者名称。')
      return
    }
    savingConsumer.value = true
    const res = await adminCreateApiConsumer(name, formPurpose.value.trim())
    savingConsumer.value = false
    if (res.error || !res.data) {
      loadErr.value = `消费者创建失败：${res.error ?? '后端未返回消费者。'}`
      return
    }
    ElMessage.success(`消费者「${res.data.name}」已创建。`)
    formName.value = ''
    formPurpose.value = ''
    await loadConsumers()
  }

  // ---------- Key ----------
  const keys = ref<ApiKeyRow[]>([])
  const keysLoading = ref(false)
  const issuingConsumer = ref<ApiConsumerRow | null>(null)
  const formScopes = ref<string[]>(['posts.read'])
  const formLimit = ref(60)
  const formExpires = ref('')
  const savingKey = ref(false)
  const revokingId = ref<number | null>(null)

  // 542：只放内存的发放成功 Key 明文；切页签或点“知道了”即清掉，刷新页面自然消失。
  const createdSecret = ref<string | null>(null)
  const createdKeyLabel = ref('')
  const copying = ref(false)

  function dismissSecret(): void {
    createdSecret.value = null
    createdKeyLabel.value = ''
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
      ElMessage.success('API Key 已复制，请立即保存到安全的地方。')
    } catch {
      ElMessage.error('复制失败，请手动选中 Key 复制。')
    } finally {
      copying.value = false
    }
  }

  async function loadKeys(): Promise<void> {
    if (!isSuperAdmin.value) {
      keys.value = []
      return
    }
    keysLoading.value = true
    const res = await adminListApiKeys()
    keysLoading.value = false
    if (res.error) {
      loadErr.value = `Key 列表读取失败：${res.error}`
      keys.value = []
      return
    }
    keys.value = res.data ?? []
  }

  function startIssue(row: ApiConsumerRow): void {
    issuingConsumer.value = row
    formScopes.value = ['posts.read']
    formLimit.value = 60
    formExpires.value = ''
  }

  function cancelIssue(): void {
    issuingConsumer.value = null
  }

  function parseExpires(input: string): string | null {
    const text = input.trim()
    if (!text) return null
    const parsed = new Date(text.replace(' ', 'T'))
    if (Number.isNaN(parsed.getTime())) return '__invalid__'
    return parsed.toISOString()
  }

  async function submitIssue(): Promise<void> {
    if (!issuingConsumer.value) return
    if (formScopes.value.length === 0) {
      ElMessage.error('至少选一个权限范围。')
      return
    }
    const expires = parseExpires(formExpires.value)
    if (expires === '__invalid__') {
      ElMessage.error('过期时间格式不对，如 2027-06-30 23:59。')
      return
    }
    savingKey.value = true
    const res = await adminIssueApiKey(
      issuingConsumer.value.id,
      [...formScopes.value],
      formLimit.value,
      expires
    )
    savingKey.value = false
    if (res.error || !res.data) {
      loadErr.value = `Key 发放失败：${res.error ?? '后端未返回 Key。'}`
      return
    }
    createdKeyLabel.value = `${issuingConsumer.value.name}（Key #${res.data.key.id}）`
    createdSecret.value = res.data.secret
    if (!res.data.secret) {
      loadErr.value = 'Key 已发放，但后端没有返回 Key 明文（请检查后端发放响应是否含 key）。'
    }
    ElMessage.success('Key 已发放。')
    issuingConsumer.value = null
    await Promise.all([loadConsumers(), loadKeys()])
  }

  async function revokeRow(row: ApiKeyRow): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `吊销 Key #${row.id}（${row.key_prefix}…，消费者 #${row.consumer_id}）？吊销立即生效，正在用这把 Key 的调用会立刻收到 401。`,
        '确认吊销 Key',
        { confirmButtonText: '确认吊销', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    revokingId.value = row.id
    const res = await adminRevokeApiKey(row.id)
    revokingId.value = null
    if (res.error) {
      loadErr.value = `Key 吊销失败：${res.error}`
      return
    }
    ElMessage.success(`Key #${row.id}已吊销。`)
    await loadKeys()
  }

  // ---------- 544：用量统计 ----------
  const usage = ref<ApiKeyUsageRow[]>([])
  const usageLoading = ref(false)
  const usageKeyFilter = ref(0)
  const usageDays = ref(7)

  async function loadUsage(): Promise<void> {
    if (!isSuperAdmin.value) {
      usage.value = []
      return
    }
    usageLoading.value = true
    const res = await adminListApiKeyUsage(usageKeyFilter.value === 0 ? null : usageKeyFilter.value, usageDays.value)
    usageLoading.value = false
    if (res.error) {
      loadErr.value = `用量读取失败：${res.error}`
      usage.value = []
      return
    }
    usage.value = res.data ?? []
  }

  // ---------- 汇总 ----------
  async function onTabChange(): Promise<void> {
    loadErr.value = ''
    dismissSecret()
    if (activeTab.value === 'keys') await Promise.all([loadConsumers(), loadKeys()])
    else await loadUsage()
  }

  async function refreshAll(): Promise<void> {
    refreshing.value = true
    loadErr.value = ''
    await Promise.all([loadConsumers(), loadKeys(), loadUsage()])
    refreshing.value = false
  }

  onMounted(async () => {
    apiBaseUrl.value = publicApiBaseUrl()
    const { data: roleData } = await supabase.rpc('my_role')
    role.value = typeof roleData === 'string' ? roleData : null
    roleChecked.value = true
    if (!isSuperAdmin.value) return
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
