<template>
  <div class="admin-invite-page">
    <div v-if="isSuper">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">邀请码管理</h3>
          <p class="text-xs text-g-500 mt-1">
            邀请周期：创建 <ArtSvgIcon icon="ri:arrow-right-line" class="invite-flow-icon" /> 可使用 <ArtSvgIcon icon="ri:arrow-right-line" class="invite-flow-icon" /> 已过期 / 已停用（作废）{{ inviteV2 ? ' / 已用完（次数耗尽）' : '' }}。停用即作废，重新启用可恢复；过期后需重新生成，注册时由服务端校验有效性。
          </p>
          <p class="text-xs text-g-500 mt-1">
            共 {{ list.length }} 个 · 可使用 {{ statusCounts.usable }} · 已过期 {{ statusCounts.expired }} · 已停用 {{ statusCounts.disabled }} · 已用完 {{ statusCounts.used_up }}
          </p>
        </div>
        <ElButton size="small" :loading="loading" @click="refresh">刷新</ElButton>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">状态：</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in statusOptions"
            :key="opt.value"
            :type="statusFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="statusFilter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">使用状态：</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in usageOptions"
            :key="opt.value"
            :type="usageFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="usageFilter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <ElInput
          v-model="keyword"
          size="small"
          clearable
          placeholder="搜索邀请码、昵称"
          style="max-width: 260px"
        />
        <ElButton size="small" @click="toggleSort">
          创建时间 <ArtSvgIcon :icon="createdSort === 'asc' ? 'ri:arrow-up-line' : 'ri:arrow-down-line'" class="invite-flow-icon" /> {{ createdSort === 'asc' ? '最早在前' : '最新在前' }}
        </ElButton>
      </div>
      <p v-if="loadError" class="err-text">读取失败：{{ loadError }}</p>
    </div>

    <div v-if="justCreated.length > 0" class="art-card p-4 mb-4 just-created">
      <div class="text-sm font-bold">刚创建的邀请码（只显示一次，请复制保存，关掉后无法找回）</div>
      <div v-for="code in justCreated" :key="code" class="just-created-row">
        <span class="just-created-code">{{ code }}</span>
        <ElButton size="small" @click="copyCode(code)">复制</ElButton>
      </div>
      <div class="mt-2">
        <ElButton size="small" @click="justCreated = []">我已保存，关掉</ElButton>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <h4 class="text-sm font-bold mb-4">批量生成邀请码</h4>
      <p class="text-xs text-g-500 mb-4">
        一次生成 1–20 个 8 位随机邀请码（大小写字母+数字），昵称按「批量-序号」自动编号；生成后当场复制保存，关掉后无法找回。
      </p>
      <div class="batch-form">
        <div class="batch-field">
          <label class="field-label">数量（1–20）</label>
          <ElInputNumber v-model="batchCount" :min="1" :max="20" size="small" controls-position="right" />
        </div>
        <div class="batch-field">
          <label class="field-label">统一角色（用这个码入班后得到的角色）</label>
          <ElSelect v-model="batchRole" size="small">
            <ElOption v-for="o in roleOptions" :key="o.value" :label="o.label" :value="o.value" />
          </ElSelect>
        </div>
        <div class="batch-field">
          <label class="field-label">有效天数（留空=不过期）</label>
          <ElInput v-model="batchExpDays" size="small" placeholder="留空=不过期" maxlength="4" />
        </div>
        <div class="batch-field">
          <label class="field-label">每码使用次数上限</label>
          <ElInput v-model="batchUses" size="small" maxlength="3" />
        </div>
      </div>
      <div class="actions-row">
        <ElButton type="primary" size="small" :loading="batchBusy" @click="runBatch">批量生成</ElButton>
        <ElButton size="small" :loading="batchBusy" @click="quickBatch(10)">快速生成 10 个</ElButton>
        <ElButton size="small" :loading="batchBusy" @click="quickBatch(20)">快速生成 20 个</ElButton>
      </div>
      <div v-if="batchResults.length > 0" class="batch-results">
        <p class="text-xs text-g-500">
          本次生成 {{ batchResults.length }} 个，成功 {{ batchResults.filter((r) => r.ok).length }} 个，失败
          {{ batchResults.filter((r) => !r.ok).length }} 个。成功的码只显示一次，请当场复制保存。
        </p>
        <div v-for="r in batchResults" :key="r.nick" class="batch-result-row">
          <span class="text-xs">{{ r.nick }}：</span>
          <template v-if="r.ok">
            <span class="just-created-code">{{ r.code }}</span>
            <ElButton size="small" @click="copyCode(r.code)">复制</ElButton>
          </template>
          <span v-else class="text-xs" style="color: var(--deai-danger)">生成失败：{{ r.reason ?? '未知原因' }}</span>
        </div>
      </div>
      <div class="cleanup-block">
        <p class="text-xs text-g-500">只清理已过期且一次都没用过的邀请码，已使用过的和未过期的不受影响。</p>
        <ElButton
          type="danger"
          size="small"
          :loading="cleanupBusy"
          :disabled="expiredUnusedCount === 0"
          @click="cleanupExpiredUnused"
        >
          {{ cleanupBusy ? '清理中…' : `清理过期未用邀请码${expiredUnusedCount > 0 ? `（${expiredUnusedCount} 个）` : ''}` }}
        </ElButton>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <h4 class="text-sm font-bold mb-4">新建邀请码</h4>
      <p class="text-xs text-g-500 mb-4">新码创建成功后只展示一次，请当场复制保存。</p>
      <div class="batch-form">
        <div class="batch-field">
          <label class="field-label">新邀请码</label>
          <ElInput v-model="newCode" size="small" placeholder="如：zhangsan" maxlength="40" />
        </div>
        <div class="batch-field">
          <label class="field-label">欢迎昵称（这个码专属）</label>
          <ElInput v-model="newNick" size="small" placeholder="如：张三" maxlength="30" />
        </div>
        <div class="batch-field">
          <label class="field-label">有效期</label>
          <ElSelect v-model="newExp" size="small">
            <ElOption v-for="o in expOptions" :key="o.value" :label="o.label" :value="o.value" />
          </ElSelect>
        </div>
        <template v-if="inviteV2">
          <div class="batch-field">
            <label class="field-label">使用次数</label>
            <ElSelect v-model="newUses" size="small">
              <ElOption v-for="o in usesOptions" :key="o.value" :label="o.label" :value="o.value" />
            </ElSelect>
          </div>
          <div class="batch-field">
            <label class="field-label">绑定角色（用这个码入班后得到的角色）</label>
            <ElSelect v-model="newRole" size="small">
              <ElOption v-for="o in roleOptions" :key="o.value" :label="o.label" :value="o.value" />
            </ElSelect>
          </div>
        </template>
      </div>
      <div class="actions-row">
        <ElButton type="primary" size="small" :loading="addBusy" @click="addOne">添加邀请码</ElButton>
      </div>
    </div>

    <div class="art-card deai-card p-4">
      <p v-if="!loading && shown.length === 0 && !loadError" class="empty-text">
        {{ list.length === 0 ? '还没有邀请码，添加一个吧' : '这个状态下没有邀请码。' }}
      </p>
      <p v-if="loading" class="empty-text">正在读取邀请码…</p>
      <ElTable v-if="shown.length > 0" :data="shown" size="small" style="width: 100%">
        <ElTableColumn label="邀请码" min-width="130">
          <template #default="{ row }">
            <strong>{{ inviteV2 ? `邀请码 #${row.id}` : row.code }}</strong>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90">
          <template #default="{ row }">
            <ElTag :type="statusTagType[row.status as InviteStatus]">{{ statusLabel[row.status as InviteStatus] }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="欢迎昵称" min-width="140">
          <template #default="{ row }">
            <span class="text-xs text-g-500">「{{ row.nickname || 'xxx' }} — Welcome to Class 13!」</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="有效期" min-width="170">
          <template #default="{ row }">
            <span v-if="!row.expires_at">永不过期</span>
            <span v-else class="expire-cell">
              <span>{{ remainingDays(row) }} · {{ (row.expires_at || '').slice(0, 16).replace('T', ' ') }}</span>
              <ElTag v-if="isExpired(row)" type="danger" size="small">已过期</ElTag>
              <ElTag v-else-if="isExpiringSoon(row)" type="warning" size="small">即将过期</ElTag>
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="使用" min-width="150">
          <template #default="{ row }">
            <span v-if="inviteV2">
              {{ roleLabel[row.role ?? 'member'] ?? '成员' }} · 已用 {{ row.use_count ?? 0 }} 次{{
                row.max_uses != null ? ` / 限 ${row.max_uses} 次` : ' / 不限次'
              }}
            </span>
            <span v-else class="text-xs text-g-500">未统计</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="创建" width="100">
          <template #default="{ row }">{{ (row.created_at || '').slice(0, 10) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="190" fixed="right">
          <template #default="{ row }">
            <ElButton v-if="!inviteV2 && row.code" size="small" @click="copyCode(row.code)">复制邀请码</ElButton>
            <ElButton size="small" @click="toggleInvite(row)">{{ row.active ? '停用' : '启用' }}</ElButton>
            <ElButton size="small" type="danger" @click="deleteInvite(row)">删除</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <p v-if="inviteV2" class="panel-note">
        已接通：邀请码只存 sha256 哈希，后台列表不再展示明文；新建的码只在创建成功后展示一次，请当场复制保存。使用次数、绑定角色与核销校验走服务端函数
        create_invite_code / join_with_code（核销扣次、已入班者重复核销不扣次、管理员码只给成员升管理员）。全局码同样只存哈希。
      </p>
      <p v-else class="panel-note">
        未接通项（需后端迁移，本页不伪装）：当前 invite_codes 表没有使用次数、剩余次数与绑定角色字段，邀请码以明文存 code
        列；单次 / 限次使用、哈希存储与按角色发码需权限审计线出迁移后才能启用。生成与核销现走服务端函数 create_invite_code / 注册校验。
      </p>
    </div>
    </div>
    <p v-else-if="roleChecked" class="panel-note">
      邀请码仅超级管理员可管理。若你是超级管理员却看到这句提示，可能是二级 PIN 未验证或已过期，请重新登录并验证 6 位二级 PIN 后再试。
    </p>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  // 邀请码页签对管理员可见，但旧站 InviteTab 实查：列表/批量/新建区全部被 isSuper 包着，非超管只看到「邀请码仅超级管理员可管理」；本页按旧站实查口径做门控（TABS_ALL 第三列 false 只是页签可见）。
  interface InviteRow {
    id: number
    code?: string
    code_hash?: string | null
    nickname: string | null
    active: boolean
    created_at: string
    expires_at: string | null
    max_uses?: number | null
    use_count?: number | null
    role?: string | null
  }

  type InviteStatus = 'usable' | 'expired' | 'disabled' | 'used_up'
  type InviteUsageKey = 'unused' | 'used' | 'expired'

  const expOptions = [
    { value: '0', label: '不过期' },
    { value: '1', label: '1 天（一次性）' },
    { value: '3', label: '3 天' },
    { value: '7', label: '7 天' }
  ]
  const usesOptions = [
    { value: '0', label: '不限次' },
    { value: '1', label: '1 次' },
    { value: '5', label: '5 次' },
    { value: '10', label: '10 次' }
  ]
  const roleOptions = [
    { value: 'member', label: '成员' },
    { value: 'admin', label: '管理员' }
  ]
  const roleLabel: Record<string, string> = { member: '成员', admin: '管理员' }
  const statusLabel: Record<InviteStatus, string> = {
    usable: '可使用',
    expired: '已过期',
    disabled: '已停用',
    used_up: '已用完'
  }
  const statusTagType: Record<InviteStatus, 'success' | 'warning' | 'info' | 'danger'> = {
    usable: 'success',
    expired: 'warning',
    disabled: 'info',
    used_up: 'danger'
  }

  // 邀请状态机（只用现有字段派生，不新增后端字段）：创建到可使用，再到已过期 / 已停用（作废）/ 已用完（次数耗尽）。
  function inviteStatus(ic: InviteRow): InviteStatus {
    if (!ic.active) return 'disabled'
    if (ic.expires_at && new Date(ic.expires_at).getTime() < Date.now()) return 'expired'
    if (ic.max_uses != null && (ic.use_count ?? 0) >= ic.max_uses) return 'used_up'
    return 'usable'
  }
  // 使用状态三档（只看用没用过、过没过期，不看停用与次数上限；已过期优先）。
  function inviteUsage(ic: InviteRow): InviteUsageKey {
    if (ic.expires_at && new Date(ic.expires_at).getTime() < Date.now()) return 'expired'
    return (ic.use_count ?? 0) > 0 ? 'used' : 'unused'
  }
  function remainingDays(ic: InviteRow): string {
    if (!ic.expires_at) return '不过期'
    const diff = Math.ceil((new Date(ic.expires_at).getTime() - Date.now()) / 864e5)
    if (diff < 0) return '已过期 ' + Math.abs(diff) + ' 天'
    if (diff === 0) return '今天过期'
    return '剩余 ' + diff + ' 天'
  }
  function isExpired(ic: InviteRow): boolean {
    return !!ic.expires_at && new Date(ic.expires_at).getTime() < Date.now()
  }
  function isExpiringSoon(ic: InviteRow): boolean {
    if (!ic.expires_at) return false
    const msLeft = new Date(ic.expires_at).getTime() - Date.now()
    return msLeft >= 0 && msLeft <= 7 * 864e5
  }

  const list = ref<InviteRow[]>([])
  const loading = ref(false)
  const loadError = ref('')
  const statusFilter = ref('all')
  const usageFilter = ref('all')
  const keyword = ref('')
  const createdSort = ref<'asc' | 'desc'>('asc')
  // 哈希存储随迁移上线：迁移前按旧模式（列表展示明文码、无次数/角色），
  // 迁移后按新模式（列表不展示明文码，新码只在创建成功后展示一次）。
  const inviteV2 = ref(false)
  const isSuper = ref(false)
  const roleChecked = ref(false)
  const justCreated = ref<string[]>([])

  const newCode = ref('')
  const newNick = ref('')
  const newExp = ref('0')
  const newUses = ref('0')
  const newRole = ref('member')
  const addBusy = ref(false)

  const batchCount = ref(5)
  const batchRole = ref('member')
  const batchExpDays = ref('')
  const batchUses = ref('1')
  const batchBusy = ref(false)
  const batchResults = ref<Array<{ code: string; nick: string; ok: boolean; reason?: string }>>([])
  const cleanupBusy = ref(false)

  const statusOptions = computed(() => [
    { value: 'all', label: `全部 ${list.value.length}` },
    { value: 'usable', label: `可使用 ${statusCounts.value.usable}` },
    { value: 'expired', label: `已过期 ${statusCounts.value.expired}` },
    { value: 'disabled', label: `已停用 ${statusCounts.value.disabled}` },
    { value: 'used_up', label: `已用完 ${statusCounts.value.used_up}` }
  ])
  const usageOptions = computed(() => [
    { value: 'all', label: `全部 ${list.value.length}` },
    { value: 'unused', label: `未用 ${usageCounts.value.unused}` },
    { value: 'used', label: `已用 ${usageCounts.value.used}` },
    { value: 'expired', label: `已过期 ${usageCounts.value.expired}` }
  ])

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }
  function isMissingFunctionError(e: unknown): boolean {
    if (!e || typeof e !== 'object') return false
    const code = (e as { code?: unknown }).code
    const msg = (e as { message?: unknown }).message
    return code === 'PGRST202' || (typeof msg === 'string' && msg.includes('Could not find the function'))
  }

  async function load() {
    loading.value = true
    // select('*')：新列随迁移上线，迁移前行里没有这些字段也能正常读。
    const { data, error } = await supabase.from('invite_codes').select('*').order('created_at')
    loading.value = false
    if (error) {
      loadError.value = errMsg(error)
      return
    }
    loadError.value = ''
    list.value = (data ?? []) as InviteRow[]
  }

  async function detectV2() {
    // 探一次 code_hash 列是否存在：42703（列不存在）即为旧模式。
    const { error } = await supabase.from('invite_codes').select('code_hash').limit(1)
    inviteV2.value = !error
  }

  async function refresh() {
    await load()
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    roleChecked.value = true
    if (!isSuper.value) return
    await detectV2()
    await load()
  })

  function toggleSort() {
    createdSort.value = createdSort.value === 'asc' ? 'desc' : 'asc'
  }

  function expiryIso(days: number): string | null {
    return days > 0 ? new Date(Date.now() + days * 864e5).toISOString() : null
  }

  // 建一个码：新签名写哈希 + 次数 + 角色 + 过期时间；迁移未执行时新签名
  // 不存在（PGRST202），退回旧签名建码（不带次数/角色），调用方如实提示。
  async function createOne(
    code: string,
    nick: string,
    uses: number,
    role: string,
    expDays: number
  ): Promise<{ code: string; legacy: boolean } | null> {
    const maxUses = uses > 0 ? uses : null
    let legacy = false
    let result = await supabase.rpc('create_invite_code', {
      new_code: code,
      nick,
      p_max_uses: maxUses,
      p_role: role,
      p_expires_at: expiryIso(expDays)
    })
    if (result.error && isMissingFunctionError(result.error)) {
      legacy = true
      result = await supabase.rpc('create_invite_code', { new_code: code, nick })
      if (!result.error && expDays > 0) {
        // 旧表仍有明文 code 列，按码补过期时间（新表无此列，走 RPC 参数）。
        await supabase.from('invite_codes').update({ expires_at: expiryIso(expDays) }).eq('code', code)
      }
    }
    if (result.error) {
      ElMessage.error('添加失败：' + errMsg(result.error))
      return null
    }
    // 新签名返回明文码供展示一次；旧签名返回 void，用本地生成的码。
    return { code: typeof result.data === 'string' && result.data ? result.data : code, legacy }
  }

  // 与 createOne 同一套 RPC 调用（新签名优先、缺函数退回旧签名），但失败时返回原因而不弹全局提示，供批量逐个收集。
  async function createOneQuiet(
    code: string,
    nick: string,
    uses: number,
    role: string,
    expDays: number
  ): Promise<{ code: string; legacy: boolean } | { error: string }> {
    const maxUses = uses > 0 ? uses : null
    let legacy = false
    let result = await supabase.rpc('create_invite_code', {
      new_code: code,
      nick,
      p_max_uses: maxUses,
      p_role: role,
      p_expires_at: expiryIso(expDays)
    })
    if (result.error && isMissingFunctionError(result.error)) {
      legacy = true
      result = await supabase.rpc('create_invite_code', { new_code: code, nick })
      if (!result.error && expDays > 0) {
        await supabase.from('invite_codes').update({ expires_at: expiryIso(expDays) }).eq('code', code)
      }
    }
    if (result.error) return { error: errMsg(result.error) }
    return { code: typeof result.data === 'string' && result.data ? result.data : code, legacy }
  }

  async function addOne() {
    const c = newCode.value.trim()
    if (!c) {
      ElMessage.warning('请填写邀请码')
      return
    }
    addBusy.value = true
    const made = await createOne(c, newNick.value.trim(), parseInt(newUses.value, 10), newRole.value, parseInt(newExp.value, 10))
    addBusy.value = false
    if (!made) return
    await logAdminAction('invite_add', { max_uses: parseInt(newUses.value, 10) || null, role: newRole.value })
    justCreated.value = [made.code]
    ElMessage.success(made.legacy ? '邀请码已添加（次数/角色待数据库迁移执行后才生效）' : '邀请码已添加，请复制保存上方只显示一次的邀请码')
    newCode.value = ''
    newNick.value = ''
    newExp.value = '0'
    newUses.value = '0'
    newRole.value = 'member'
    await load()
  }

  const QUICK_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  function randomQuickCode(): string {
    let code = ''
    for (let i = 0; i < 6; i++) code += QUICK_CODE_CHARS[Math.floor(Math.random() * QUICK_CODE_CHARS.length)]
    return code
  }

  // 快速批量：6 位随机码，不限次、成员角色、不过期（旧站 batchCodes 原样）。
  async function quickBatch(n: number) {
    try {
      await ElMessageBox.confirm(`一次生成 ${n} 个随机邀请码？`, '确认操作', {
        confirmButtonText: '确认生成',
        cancelButtonText: '取消'
      })
    } catch {
      return
    }
    batchBusy.value = true
    let ok = 0
    let legacy = false
    const created: string[] = []
    for (let i = 0; i < n; i++) {
      const made = await createOne(randomQuickCode(), '', 0, 'member', 0)
      if (made) {
        ok++
        created.push(made.code)
        if (made.legacy) legacy = true
      }
    }
    batchBusy.value = false
    if (created.length) justCreated.value = created
    ElMessage.success(`已生成 ${ok} 个邀请码${legacy ? '（次数/角色待数据库迁移执行后才生效）' : ''}`)
    await load()
    await logAdminAction('invite_batch', { n: ok })
  }

  // 批量生成（带参数版）：8 位大小写字母+数字，批内去重；单码失败记原因并继续生成其余码。
  const BATCH_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  function randomBatchCode(seen: Set<string>): string {
    let code = ''
    do {
      code = ''
      for (let i = 0; i < 8; i++) code += BATCH_CODE_CHARS[Math.floor(Math.random() * BATCH_CODE_CHARS.length)]
    } while (seen.has(code))
    seen.add(code)
    return code
  }

  async function runBatch() {
    const n = batchCount.value
    if (!Number.isInteger(n) || n < 1 || n > 20) {
      ElMessage.warning('批量数量请填写 1–20 的整数。')
      return
    }
    const uses = Math.max(1, parseInt(batchUses.value, 10) || 1)
    const expDays = batchExpDays.value.trim() === '' ? 0 : Math.max(0, parseInt(batchExpDays.value, 10) || 0)
    batchBusy.value = true
    const seen = new Set<string>()
    const results: Array<{ code: string; nick: string; ok: boolean; reason?: string }> = []
    let okCount = 0
    let legacy = false
    for (let i = 1; i <= n; i++) {
      const code = randomBatchCode(seen)
      const nick = `批量-${i}`
      const made = await createOneQuiet(code, nick, uses, batchRole.value, expDays)
      if ('error' in made) results.push({ code, nick, ok: false, reason: made.error })
      else {
        okCount++
        if (made.legacy) legacy = true
        results.push({ code: made.code, nick, ok: true })
      }
    }
    batchBusy.value = false
    batchResults.value = results
    ElMessage.success(
      `批量生成完成：成功 ${okCount} 个，失败 ${n - okCount} 个${legacy ? '（次数/角色待数据库迁移执行后才生效）' : ''}。`
    )
    await load()
    await logAdminAction('invite_batch_params', { n, ok: okCount, role: batchRole.value, expDays, uses })
  }

  // 清理过期未用邀请码：只删已过期且 use_count=0 的码，执行前站内确认写明数量。
  async function cleanupExpiredUnused() {
    const targets = list.value.filter((ic) => isExpired(ic) && (ic.use_count ?? 0) === 0)
    if (targets.length === 0) {
      ElMessage.info('没有已过期且未使用的邀请码需要清理。')
      return
    }
    try {
      await ElMessageBox.confirm(
        `将删除 ${targets.length} 个已过期且未使用的邀请码，已使用过的和未过期的不受影响。删除后无法恢复。`,
        '确认操作',
        { confirmButtonText: '确认清理', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    cleanupBusy.value = true
    let deleted = 0
    for (const ic of targets) {
      const { error } = await supabase.rpc('delete_invite_code', { cid: ic.id })
      if (!error) deleted++
    }
    cleanupBusy.value = false
    await logAdminAction('invite_cleanup_expired', { requested: targets.length, deleted })
    ElMessage.success(
      deleted === targets.length
        ? `已清理 ${deleted} 个过期未用邀请码。`
        : `已清理 ${deleted} 个过期未用邀请码，${targets.length - deleted} 个删除失败。`
    )
    await load()
  }

  async function toggleInvite(ic: InviteRow) {
    const { error } = await supabase.rpc('set_invite_code_active', { cid: ic.id, active: !ic.active })
    if (!error) {
      await logAdminAction('invite_toggle', { id: ic.id, active: !ic.active })
      await load()
    } else ElMessage.error('操作失败：' + errMsg(error))
  }

  async function deleteInvite(ic: InviteRow) {
    try {
      await ElMessageBox.confirm('删除这个邀请码？', '确认操作', {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    const { error } = await supabase.rpc('delete_invite_code', { cid: ic.id })
    if (!error) {
      await logAdminAction('invite_delete', { id: ic.id })
      await load()
    } else ElMessage.error('删除失败：' + errMsg(error))
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      ElMessage.success('邀请码已复制。')
    } catch {
      ElMessage.warning('复制失败，请长按邀请码手动复制。')
    }
  }

  const expiredUnusedCount = computed(
    () => list.value.filter((ic) => isExpired(ic) && (ic.use_count ?? 0) === 0).length
  )
  const statusCounts = computed(() => {
    const acc: Record<InviteStatus, number> = { usable: 0, expired: 0, disabled: 0, used_up: 0 }
    list.value.forEach((ic) => {
      acc[inviteStatus(ic)]++
    })
    return acc
  })
  const usageCounts = computed(() => {
    const acc: Record<InviteUsageKey, number> = { unused: 0, used: 0, expired: 0 }
    list.value.forEach((ic) => {
      acc[inviteUsage(ic)]++
    })
    return acc
  })
  const shown = computed(() => {
    const kw = keyword.value.trim().toLowerCase()
    return list.value
      .map((ic) => ({ ...ic, status: inviteStatus(ic), usage: inviteUsage(ic) }))
      .filter(
        (ic) =>
          (statusFilter.value === 'all' ? true : ic.status === statusFilter.value) &&
          (usageFilter.value === 'all' ? true : ic.usage === usageFilter.value) &&
          (kw === '' || `${ic.code ?? ''} ${ic.nickname ?? ''} #${ic.id}`.toLowerCase().includes(kw))
      )
      .sort((a, b) =>
        createdSort.value === 'asc' ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at)
      )
  })
</script>

<style scoped>
  .filter-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-2);
  }

  .err-text {
    color: var(--deai-danger);
    font-size: 13px;
    margin-top: var(--deai-space-1);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .just-created {
    border-color: var(--el-color-warning-light-5);
  }

  .just-created-row {
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    margin-top: var(--deai-space-1);
  }

  .just-created-code {
    font-family: ui-monospace, monospace;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 1px;
    overflow-wrap: anywhere;
  }

  .batch-form {
    display: grid;
    gap: var(--deai-space-2);
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  }

  .batch-field {
    display: grid;
    gap: var(--deai-space-1);
  }

  .field-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .actions-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .batch-results {
    display: grid;
    gap: var(--deai-space-1);
    margin-top: var(--deai-space-2);
  }

  .batch-result-row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
    border-top: 1px solid var(--deai-border-subtle);
    padding-top: var(--deai-space-1);
  }

  .cleanup-block {
    margin-top: var(--deai-space-2);
    border-top: 1px solid var(--deai-border-subtle);
    padding-top: var(--deai-space-2);
    display: grid;
    gap: 8px;
  }

  .expire-cell {
    display: inline-flex;
    gap: var(--deai-space-1);
    align-items: center;
    flex-wrap: wrap;
  }

  .invite-flow-icon {
    vertical-align: -2px;
  }

  .panel-note {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: var(--deai-space-2);
    line-height: 1.6;
  }
</style>
