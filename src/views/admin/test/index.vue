<template>
  <div class="admin-test-page">
    <!-- 测试工具：测试账号快切 -->
    <div class="art-card p-5 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">测试工具</h3>
          <p class="text-xs text-g-500 mt-1">
            测试账号列表只保存备注名和邮箱；每次切换时临时输入密码，不会把密码写入浏览器存储。
            切出去后右下角有“结束测试”入口。
          </p>
        </div>
      </div>

      <div v-if="tas.length === 0" class="text-sm text-g-500">
        还没有保存测试账号。在下面填 QQ 邮箱保存一个，再点「切换登录」。
      </div>
      <div v-for="a in tas" :key="a.id" class="ta-row">
        <div class="ta-info">
          <div class="ta-label">{{ a.label || a.email }}</div>
          <div class="text-xs text-g-500">{{ a.email }}</div>
        </div>
        <template v-if="switchingId === a.id">
          <ElInput
            v-model="switchPassword"
            type="password"
            placeholder="输入密码"
            autocomplete="current-password"
            class="ta-pw"
            @keyup.enter="() => void switchTo(a)"
          />
          <ElButton type="primary" size="small" :loading="switching" @click="() => void switchTo(a)">
            确认
          </ElButton>
          <ElButton size="small" @click="cancelSwitch">取消</ElButton>
        </template>
        <ElButton v-else size="small" @click="startSwitch(a)">切换登录</ElButton>
        <ElButton type="danger" size="small" plain @click="removeTa(a)">删除</ElButton>
      </div>

      <div class="ta-add">
        <ElInput v-model="label" placeholder="备注名（选填）" class="ta-add-input" />
        <ElInput v-model="email" placeholder="QQ 邮箱" input-mode="email" class="ta-add-input" />
        <ElButton type="primary" size="small" @click="saveTa">保存账号</ElButton>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: #b0404f">{{ msg }}</p>
    </div>

    <!-- 回归检查清单 -->
    <div class="art-card p-5 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">回归检查清单</h3>
          <p class="text-xs text-g-500 mt-1">
            按页面分组的检查项：脚本类在仓库里跑对应 check-* 脚本，手工类在真机/桌面上逐项核对；
            点“通过/失败”即记一次检查，状态与失败说明只存在当前浏览器，不进数据库。
          </p>
        </div>
      </div>

      <div class="stat-grid">
        <div class="art-card stat-card">
          <div class="stat-value">{{ passRate }}</div>
          <div class="stat-label">通过率（已判定的项）</div>
          <div class="stat-hint">通过 {{ passedCount }} · 失败 {{ failedCount }} · 未测 {{ totalItems - decidedCount }}</div>
        </div>
        <div class="art-card stat-card">
          <div class="stat-value">{{ totalItems }}</div>
          <div class="stat-label">检查项总数</div>
          <div class="stat-hint">共 {{ CHECK_GROUPS.length }} 组 · 已检查 {{ decidedCount }} 项</div>
        </div>
      </div>

      <div v-for="group in CHECK_GROUPS" :key="group.group" class="check-group">
        <h4 class="check-group-title">{{ group.group }}</h4>
        <div v-for="item in group.items" :key="item.id" class="check-item">
          <div class="check-item-head">
            <div class="check-item-info">
              <div class="check-item-label">{{ item.label }}</div>
              <div v-if="item.script" class="check-item-script">{{ item.script }}</div>
              <div class="text-xs text-g-500 mt-1">已检查 {{ checkState(item.id).attempts }} 次</div>
            </div>
            <ElTag :type="checkState(item.id).status === 'pass' ? 'success' : checkState(item.id).status === 'fail' ? 'danger' : 'info'">
              {{ checkState(item.id).status === 'pass' ? '通过' : checkState(item.id).status === 'fail' ? '失败' : '未测' }}
            </ElTag>
          </div>
          <div class="check-item-actions">
            <ElButton type="primary" size="small" @click="markCheck(item.id, 'pass')">标记通过</ElButton>
            <ElButton size="small" @click="markCheck(item.id, 'fail')">标记失败</ElButton>
            <ElButton v-if="checkState(item.id).status === 'fail'" size="small" @click="toggleFailDetail(item.id)">
              {{ expandedFail === item.id ? '收起失败详情' : '查看失败详情' }}
            </ElButton>
          </div>
          <div v-if="checkState(item.id).status === 'fail' && expandedFail === item.id" class="fail-detail">
            <label class="text-xs text-g-500 fail-detail-label">断言信息 / 失败原因（只存本机）</label>
            <ElInput
              :model-value="checkState(item.id).note"
              type="textarea"
              :rows="2"
              maxlength="1000"
              placeholder="例如：check:admin-styles 第 3 项不通过，报错……"
              @update:model-value="(v: string) => setCheckNote(item.id, v)"
            />
            <div class="text-xs text-g-500 mt-1">
              重试 {{ checkState(item.id).attempts }} 次 · 改完后重新跑脚本再点“标记通过”。
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 测试页签：口径与旧站 src/pages/admin/TestTab.tsx 一致。
   * - 测试账号快切：账号只存备注名 + 邮箱（sessionStorage，旧数据从 localStorage 迁移时
   *   只保留 id/label/email，历史版本保存在浏览器里的明文密码一律丢弃）；密码每次切换时
   *   临时输入，绝不写入任何存储；切换前二次确认，成功后整页重载。
   * - 回归检查清单：检查项分组 + 通过率汇总 + 失败详情（只借 overtrue/dashboard 的版式，
   *   用例仍走本站现有 check-* 脚本与手工回归清单）；勾选状态只存本机 localStorage，不进数据库。
   * 本页不读任何业务表、不调任何 RPC；唯一后端调用是切换登录时的
   * supabase.auth.signInWithPassword。
   * 权限：仅超管（旧站 Admin.tsx TABS_ALL：['test', '测试', true]），由路由层门控。
   */

  interface TA {
    id: string
    label: string
    email: string
  }

  type CheckStatus = 'untested' | 'pass' | 'fail'
  interface CheckState {
    status: CheckStatus
    attempts: number
    note: string
  }

  interface CheckItem {
    id: string
    label: string
    script?: string
  }

  // 与旧站 CHECK_GROUPS 一字不差（脚本命令是仓库里的 check-* 脚本，不在后台里跑）。
  const CHECK_GROUPS: { group: string; items: CheckItem[] }[] = [
    {
      group: '后台页签',
      items: [
        { id: 'admin-tabs', label: '后台页签注册五处一致', script: 'node scripts/check-admin-tabs.mjs' },
        { id: 'admin-styles', label: '后台样式契约', script: 'npm run check:admin-styles' },
        { id: 'admin-security', label: '后台安全检查', script: 'npm run check:admin-security' }
      ]
    },
    {
      group: '类型与构建',
      items: [
        { id: 'typecheck', label: '类型检查', script: 'npm run typecheck' },
        { id: 'build', label: '生产构建', script: 'npm run build' },
        { id: 'unit', label: '单元测试', script: 'npm run test:unit' }
      ]
    },
    {
      group: '登录与账号',
      items: [
        { id: 'login-sql', label: '用户名登录 SQL', script: 'npm run test:login-sql' },
        { id: 'secondary-pin', label: '后台二级 PIN', script: 'npm run test:admin-secondary-pin-sql' },
        { id: 'admin-account', label: '后台账号 SQL', script: 'npm run test:admin-account-sql' },
        { id: 'recruit-security', label: '招聘安全 SQL', script: 'npm run test:recruit-security-sql' }
      ]
    },
    {
      group: '手工回归',
      items: [
        { id: 'manual-mobile', label: '390px 手机端：各页签无横向滚动' },
        { id: 'manual-dialog', label: '站内弹窗：无原生 alert / confirm / select' },
        { id: 'manual-recruit', label: '招聘看板：通过 / 驳回与录用邮件' }
      ]
    }
  ]

  const CHECK_STORAGE_KEY = 'ca_admin_regression_checks'
  const TA_STORAGE_KEY = 'ca_test_accounts'

  // QQ 邮箱口径与旧站 src/lib/validate.ts isQQEmail 一致：数字 QQ 号 + @qq.com。
  function isQQEmail(email: string): boolean {
    return /^[1-9]\d{4,10}@qq\.com$/i.test(email.trim())
  }

  // ---- 测试切换标记：旧站 src/lib/testSwitch.ts 原样搬 ----
  // 管理后台在 admin.qianzhi.pw、主站在 qianzhi.pw，两个域名的 sessionStorage /
  // localStorage 互不相通，标记只存 sessionStorage 时主站永远读不到、「结束测试」
  // 按钮就永远不出现。qianzhi 域名下把标记放进父域 Cookie，两边都能读到；
  // 其他域名（本地、预览）退回 sessionStorage。
  const TESTING_KEY = 'ca_testing_as'
  const TESTING_FROM_KEY = 'ca_testing_from'

  function onQianzhi(): boolean {
    try {
      return /(^|\.)qianzhi\.pw$/i.test(window.location.hostname)
    } catch {
      return false
    }
  }

  function setTestingMark(label: string, fromEmail?: string): void {
    try {
      if (onQianzhi()) {
        const secure = window.location.protocol === 'https:' ? '; Secure' : ''
        document.cookie = `${TESTING_KEY}=${encodeURIComponent(label)}; Domain=.qianzhi.pw; Path=/; Max-Age=43200; SameSite=Lax${secure}`
      }
      sessionStorage.setItem(TESTING_KEY, label)
      if (fromEmail) sessionStorage.setItem(TESTING_FROM_KEY, fromEmail)
    } catch {
      // 存储不可用时静默，调用方用 getTestingMark 复核
    }
  }

  function getTestingMark(): string | null {
    try {
      if (onQianzhi()) {
        const m = document.cookie.match(new RegExp(`(?:^|; )${TESTING_KEY}=([^;]*)`))
        if (m) {
          try {
            return decodeURIComponent(m[1])
          } catch {
            return m[1]
          }
        }
      }
      return sessionStorage.getItem(TESTING_KEY)
    } catch {
      return null
    }
  }

  function clearTestingMark(): void {
    try {
      if (onQianzhi()) {
        document.cookie = `${TESTING_KEY}=; Domain=.qianzhi.pw; Path=/; Max-Age=0; SameSite=Lax`
      }
      sessionStorage.removeItem(TESTING_KEY)
      sessionStorage.removeItem(TESTING_FROM_KEY)
    } catch {
      // 忽略
    }
  }

  // ---- 本机存储：测试账号 / 检查状态 ----
  function loadTAs(): TA[] {
    try {
      const stored = sessionStorage.getItem(TA_STORAGE_KEY) || localStorage.getItem(TA_STORAGE_KEY)
      const parsed: unknown = stored ? JSON.parse(stored) : []
      const safe: TA[] = Array.isArray(parsed)
        ? parsed
            .filter(
              (item): item is { id: string; label?: string; email: string } =>
                !!item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { email?: unknown }).email === 'string'
            )
            .map((item) => ({
              id: item.id,
              label: typeof item.label === 'string' ? item.label : '',
              email: item.email.trim()
            }))
        : []
      // 立即覆盖旧数据，移除历史版本保存在浏览器里的明文密码。
      sessionStorage.setItem(TA_STORAGE_KEY, JSON.stringify(safe))
      localStorage.removeItem(TA_STORAGE_KEY)
      return safe
    } catch {
      try {
        sessionStorage.removeItem(TA_STORAGE_KEY)
        localStorage.removeItem(TA_STORAGE_KEY)
      } catch {
        // 忽略
      }
      return []
    }
  }

  function loadChecks(): Record<string, CheckState> {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(CHECK_STORAGE_KEY) || '{}')
      if (!parsed || typeof parsed !== 'object') return {}
      const out: Record<string, CheckState> = {}
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (!value || typeof value !== 'object') continue
        const v = value as Partial<CheckState>
        out[key] = {
          status: v.status === 'pass' || v.status === 'fail' ? v.status : 'untested',
          attempts: typeof v.attempts === 'number' ? v.attempts : 0,
          note: typeof v.note === 'string' ? v.note : ''
        }
      }
      return out
    } catch {
      return {}
    }
  }

  const tas = ref<TA[]>(loadTAs())
  const label = ref('')
  const email = ref('')
  const switchingId = ref<string | null>(null)
  const switchPassword = ref('')
  const switching = ref(false)
  const checks = ref<Record<string, CheckState>>(loadChecks())
  const expandedFail = ref<string | null>(null)
  const msg = ref('')

  const checkItems = computed(() => CHECK_GROUPS.flatMap((g) => g.items))
  const totalItems = computed(() => checkItems.value.length)
  const passedCount = computed(
    () => checkItems.value.filter((item) => checks.value[item.id]?.status === 'pass').length
  )
  const failedCount = computed(
    () => checkItems.value.filter((item) => checks.value[item.id]?.status === 'fail').length
  )
  const decidedCount = computed(() => passedCount.value + failedCount.value)
  const passRate = computed(() =>
    decidedCount.value === 0
      ? '—'
      : `${Math.round((passedCount.value / decidedCount.value) * 100)}%`
  )

  function checkState(id: string): CheckState {
    return checks.value[id] ?? { status: 'untested', attempts: 0, note: '' }
  }

  function saveChecks(next: Record<string, CheckState>): void {
    checks.value = next
    try {
      localStorage.setItem(CHECK_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // 本机存不下也不影响检查本身。
    }
  }

  function markCheck(id: string, status: CheckStatus): void {
    const prev = checks.value[id] ?? { status: 'untested', attempts: 0, note: '' }
    saveChecks({
      ...checks.value,
      [id]: { ...prev, status, attempts: prev.attempts + 1 }
    })
    if (status === 'fail') expandedFail.value = id
  }

  function setCheckNote(id: string, note: string): void {
    const prev = checks.value[id] ?? { status: 'untested', attempts: 0, note: '' }
    saveChecks({ ...checks.value, [id]: { ...prev, note } })
  }

  function toggleFailDetail(id: string): void {
    expandedFail.value = expandedFail.value === id ? null : id
  }

  // ---- 测试账号 ----
  function saveTas(list: TA[]): void {
    tas.value = list
    try {
      sessionStorage.setItem(TA_STORAGE_KEY, JSON.stringify(list))
      localStorage.removeItem(TA_STORAGE_KEY)
    } catch {
      // 忽略
    }
  }

  function saveTa(): void {
    if (!email.value.trim()) {
      msg.value = '请填写测试账号邮箱'
      ElMessage.warning(msg.value)
      return
    }
    // 邮箱只校验格式（站内 QQ 邮箱口径），无效邮箱存下来切换时才报错（审计 FIX-4-6）。
    if (!isQQEmail(email.value)) {
      msg.value = '测试账号邮箱格式不正确，请填写 QQ 邮箱（如 123456@qq.com）。'
      ElMessage.warning(msg.value)
      return
    }
    saveTas([...tas.value, { id: String(Date.now()), label: label.value.trim(), email: email.value.trim() }])
    label.value = ''
    email.value = ''
    msg.value = '已保存测试账号资料；密码会在切换时临时输入。'
    ElMessage.success(msg.value)
  }

  function startSwitch(a: TA): void {
    switchingId.value = a.id
    switchPassword.value = ''
    msg.value = ''
  }

  function cancelSwitch(): void {
    switchPassword.value = ''
    switchingId.value = null
  }

  function removeTa(a: TA): void {
    saveTas(tas.value.filter((x) => x.id !== a.id))
    if (switchingId.value === a.id) {
      switchPassword.value = ''
      switchingId.value = null
    }
  }

  async function switchTo(a: TA): Promise<void> {
    const password = switchPassword.value
    if (!password) {
      msg.value = '请输入测试账号密码。'
      ElMessage.warning(msg.value)
      return
    }
    try {
      await ElMessageBox.confirm(`切换登录到 ${a.label || a.email}？`, '确认切换登录', {
        confirmButtonText: '确认切换',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      switchPassword.value = ''
      switchingId.value = null
      return
    }
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user.email) {
      switchPassword.value = ''
      msg.value = '无法读取当前账号邮箱，请先重新登录。'
      ElMessage.error(msg.value)
      return
    }
    setTestingMark(a.label || a.email, session.user.email)
    if (!getTestingMark()) {
      switchPassword.value = ''
      msg.value = '浏览器无法保存本次切换状态，请检查存储权限。'
      ElMessage.error(msg.value)
      return
    }
    switchPassword.value = ''
    switchingId.value = null
    switching.value = true
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: a.email, password })
      if (error) {
        clearTestingMark()
        msg.value = '切换失败，请检查测试账号和密码。'
        ElMessage.error(msg.value)
      } else {
        location.reload()
      }
    } finally {
      switching.value = false
    }
  }
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }

  @media (max-width: 700px) {
    .stat-grid {
      grid-template-columns: 1fr;
    }
  }

  .stat-card {
    padding: 16px;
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

  .ta-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding: 7px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .ta-info {
    flex: 1 1 auto;
    min-width: 0;
  }

  .ta-label {
    font-size: 14px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .ta-pw {
    width: 130px;
  }

  .ta-add {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 10px;
    align-items: center;
  }

  .ta-add-input {
    flex: 1 1 140px;
    min-width: 0;
  }

  .check-group {
    margin-bottom: 12px;
  }

  .check-group-title {
    font-size: 13.5px;
    margin: 0 0 6px;
  }

  .check-item {
    padding: 9px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .check-item-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: flex-start;
  }

  .check-item-info {
    min-width: 0;
  }

  .check-item-label {
    font-size: 13px;
    font-weight: 700;
  }

  .check-item-script {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    color: #64748b;
    margin-top: 2px;
    overflow-wrap: anywhere;
  }

  .check-item-actions {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
    margin-top: 8px;
  }

  .fail-detail {
    margin-top: 8px;
  }

  .fail-detail-label {
    display: block;
    margin-bottom: 4px;
  }
</style>
