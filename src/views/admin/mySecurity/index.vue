<!-- 账户安全（mySecurity，非仅超管页签：管理员和超管都能改自己的安全设置）
  从旧站 AdminSecondaryPassword.tsx 原样搬运：登录账号名、主站登录密码、
  后台独立密码与二级密码都在这里改。主站密码修改走双重验证：当前密码 +
  身份验证器动态码，由 admin-account Edge Function 在服务器端校验后才真正
  改密码。后台独立密码与主站密码分开：设置后后台只认后台密码；未设置时
  后台暂时用主站密码登录。身份验证器只用于改密码；管理员登录仍是密码 +
  二级密码。只能改本人，绝不能改别人。
  密码类操作失败提示不区分细节（防枚举口径与登录页一致）。
  旧站没有「其他设备会话管理」独立功能（改密码时服务端直接吊销其他设备
  会话），本页不编造；备用码服务端未启用，本页不生成假备用码。 -->
<template>
  <div class="admin-mysecurity-page">
    <!-- 安全总览 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">安全总览</h3>
      <div class="overview-rows">
        <div v-for="row in overviewRows" :key="row.label" class="overview-row">
          <span class="text-sm">{{ row.label }}</span>
          <span class="overview-value" :class="row.ok ? 'ok' : 'warn'">{{ row.value }}</span>
        </div>
      </div>
      <p class="note-text">TOTP 密钥由服务端加密存储；绑定与解绑须先验当前二级密码或动态码，改密码须当前密码加动态码双重验证，改后吊销其他设备会话。</p>
    </div>

    <!-- 登录账号 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">登录账号</h3>
      <p v-if="accountLoading" class="note-text">正在读取账号信息…</p>
      <div v-if="account" class="account-info">
        <p class="note-text">当前登录账号名</p>
        <p class="account-name">{{ account.username }}</p>
        <p class="note-text">
          {{ account.display_name ? account.display_name + ' · ' : '' }}{{ roleLabel(account.role) }} · 登录邮箱 {{ account.email }}
        </p>
        <p class="note-text">邮箱用于找回密码和接收通知，不在这里修改。用账号名或邮箱都能登录。</p>
      </div>
      <div class="form-col">
        <label class="field-label">新账号名</label>
        <ElInput v-model.trim="newUsername" placeholder="2-20 个字符，不能有空格或 @" autocomplete="off" :disabled="accountBusy || accountLoading" />
        <label class="field-label">二级密码（确认本次修改）</label>
        <ElInput
          v-model.trim="usernamePin"
          type="password"
          placeholder="6 位数字二级密码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="current-password"
          :disabled="accountBusy || accountLoading"
        />
        <div>
          <ElButton type="primary" :loading="accountBusy" :disabled="accountLoading" @click="changeUsername">
            {{ accountBusy ? '正在修改…' : '修改账号名' }}
          </ElButton>
        </div>
      </div>
      <p v-if="accountError" class="err-text" role="alert">{{ accountError }}</p>
      <p v-if="accountNotice" class="ok-text" role="status">{{ accountNotice }}</p>
    </div>

    <!-- 主站登录密码 + 身份验证器 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">主站登录密码</h3>
      <p class="note-text">
        这里改的是主站登录密码，需要双重验证：当前密码加身份验证器动态码，两样都在服务器校验通过才会修改。
        未设置独立后台密码时，后台也用这个密码登录；设置后后台只认后台密码。身份验证器只用于改密码。
      </p>
      <p v-if="factorsLoading" class="note-text">正在读取身份验证器状态…</p>

      <!-- 未绑定：入口 -->
      <div v-if="!factorsLoading && !totpFactor && enrollStep === 'idle'" class="form-col">
        <p class="note-text">尚未绑定身份验证器。绑定后才能修改主站密码；绑定时请用验证器 App（如 2FAS）扫码。</p>
        <div>
          <ElButton
            type="primary"
            :disabled="enrollBusy"
            @click="pwError = ''; enrollStep = 'pin'"
          >
            绑定身份验证器
          </ElButton>
        </div>
      </div>

      <!-- 未绑定：先验二级密码 -->
      <div v-if="!factorsLoading && !totpFactor && enrollStep === 'pin'" class="form-col">
        <label class="field-label">二级密码（确认绑定）</label>
        <ElInput
          v-model.trim="enrollPin"
          type="password"
          placeholder="6 位数字二级密码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="current-password"
          :disabled="enrollBusy"
        />
        <div class="actions-row">
          <ElButton type="primary" :loading="enrollBusy" @click="startEnroll">
            {{ enrollBusy ? '正在生成二维码…' : '下一步：生成绑定二维码' }}
          </ElButton>
          <ElButton :disabled="enrollBusy" @click="cancelEnroll">取消</ElButton>
        </div>
      </div>

      <!-- 未绑定：扫码确认 -->
      <div v-if="!factorsLoading && !totpFactor && enrollStep === 'scan'" class="form-col">
        <p class="note-text">用验证器 App 扫下面的二维码，然后输入 App 里的 6 位动态码完成绑定。二维码和密钥只显示这一次，不要发给任何人。</p>
        <div v-if="qrSrc" class="qr-box">
          <img :src="qrSrc" alt="身份验证器绑定二维码" width="200" height="200" />
        </div>
        <p class="note-text">扫不了时可手动输入密钥：</p>
        <code class="secret-code">{{ enrollSecret }}</code>
        <TotpCountdown />
        <label class="field-label">身份验证器动态码</label>
        <ElInput
          v-model.trim="enrollCode"
          type="password"
          placeholder="6 位动态码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="one-time-code"
          :disabled="enrollBusy"
        />
        <div class="actions-row">
          <ElButton type="primary" :loading="enrollBusy" @click="confirmEnroll">
            {{ enrollBusy ? '正在绑定…' : '确认绑定' }}
          </ElButton>
          <ElButton :disabled="enrollBusy" @click="cancelEnroll">取消绑定</ElButton>
        </div>
      </div>

      <!-- 已绑定：改主站密码 + 解绑 -->
      <div v-if="!factorsLoading && totpFactor" class="form-col">
        <p class="note-text">身份验证器已绑定（{{ totpFactor.friendlyName }}）。验证器丢了改不了主站密码时找栀处理；登录后台不受影响。</p>
        <TotpCountdown />
        <label class="field-label">当前主站密码</label>
        <ElInput
          v-model="curPw"
          type="password"
          placeholder="当前密码"
          autocomplete="current-password"
          show-password
          :disabled="pwBusy"
        />
        <label class="field-label">新主站密码</label>
        <ElInput
          v-model="newPw"
          type="password"
          placeholder="新密码（至少 8 位）"
          autocomplete="new-password"
          show-password
          :disabled="pwBusy"
        />
        <label class="field-label">确认新主站密码</label>
        <ElInput
          v-model="newPw2"
          type="password"
          placeholder="再输入一次新密码"
          autocomplete="new-password"
          show-password
          :disabled="pwBusy"
        />
        <label class="field-label">身份验证器动态码</label>
        <ElInput
          v-model.trim="pwTotp"
          type="password"
          placeholder="6 位动态码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="one-time-code"
          :disabled="pwBusy"
        />
        <div>
          <ElButton type="primary" :loading="pwBusy" @click="changeLoginPassword">
            {{ pwBusy ? '正在验证并修改…' : '修改主站密码' }}
          </ElButton>
        </div>
        <div class="divider">
          <p class="note-text">解除绑定需要二级密码加动态码。解绑后改主站密码停用，直到重新绑定。</p>
          <label class="field-label">二级密码（确认解绑）</label>
          <ElInput
            v-model.trim="unenrollPin"
            type="password"
            placeholder="6 位数字二级密码"
            maxlength="6"
            inputmode="numeric"
            autocomplete="current-password"
            :disabled="unenrollBusy"
          />
          <label class="field-label">身份验证器动态码</label>
          <ElInput
            v-model.trim="unenrollCode"
            type="password"
            placeholder="6 位动态码"
            maxlength="6"
            inputmode="numeric"
            autocomplete="one-time-code"
            :disabled="unenrollBusy"
          />
          <div>
            <ElButton type="danger" :loading="unenrollBusy" @click="unenrollTotp">
              {{ unenrollBusy ? '正在解绑…' : '解除绑定' }}
            </ElButton>
          </div>
        </div>
      </div>
      <p v-if="pwError" class="err-text" role="alert">{{ pwError }}</p>
      <p v-if="pwNotice" class="ok-text" role="status">{{ pwNotice }}</p>
    </div>

    <!-- 备用码：服务端未启用，不生成假码 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">备用码</h3>
      <p class="note-text">
        备用码用于验证器丢失时恢复改密码能力，目前未启用：服务端还没有备用码的生成与核销能力，本页不生成假备用码。
        验证器丢失时请联系另一位超级管理员或找栀处理，按后台密码恢复流程核验身份后重绑验证器。
      </p>
      <p class="note-text">状态：未启用（需后端支持，权限审计线出方案后接）。</p>
    </div>

    <!-- 后台独立密码 -->
    <div class="art-card deai-card p-4 mb-4" :class="{ 'warn-card': separateSet === false }">
      <h3 class="text-base font-bold">后台独立密码</h3>
      <p class="note-text">
        后台独立密码与主站密码分开：设置后登录后台只认后台密码，主站密码不能登录后台；主站登录仍用主站密码。
        忘记后台密码时，可在后台登录页用主站密码加二级密码恢复。
      </p>
      <p v-if="separateLoading" class="note-text">正在读取后台独立密码状态…</p>
      <p v-if="!separateLoading && separateSet === null" class="note-text">暂时无法读取后台独立密码状态，请刷新后重试。</p>
      <p v-if="!separateLoading && separateSet === true" class="note-text">
        <strong class="ok-text">已设置。</strong>登录后台请用后台密码；主站密码只能登录主站。
      </p>
      <p v-if="!separateLoading && separateSet === false" class="note-text">
        <strong class="warn-text">未设置。</strong>现在后台和主站共用一个密码，建议设置独立后台密码把两个密码分开。
      </p>
      <div v-if="!separateLoading && separateSet !== null" class="form-col">
        <label class="field-label">{{ separateSet ? '当前后台密码' : '当前主站密码（确认本人）' }}</label>
        <ElInput
          v-model="sepCur"
          type="password"
          :placeholder="separateSet ? '当前后台密码' : '当前主站密码'"
          autocomplete="current-password"
          show-password
          :disabled="sepBusy"
        />
        <label class="field-label">二级密码（确认本次修改）</label>
        <ElInput
          v-model.trim="sepPin"
          type="password"
          placeholder="6 位数字二级密码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="current-password"
          :disabled="sepBusy"
        />
        <template v-if="totpFactor">
          <label class="field-label">身份验证器动态码</label>
          <ElInput
            v-model.trim="sepTotp"
            type="password"
            placeholder="6 位动态码"
            maxlength="6"
            inputmode="numeric"
            autocomplete="one-time-code"
            :disabled="sepBusy"
          />
        </template>
        <label class="field-label">新后台密码</label>
        <ElInput
          v-model="sepNew"
          type="password"
          placeholder="新后台密码（至少 8 位，不能与主站密码相同）"
          autocomplete="new-password"
          show-password
          :disabled="sepBusy"
        />
        <label class="field-label">确认新后台密码</label>
        <ElInput
          v-model="sepNew2"
          type="password"
          placeholder="再输入一次新后台密码"
          autocomplete="new-password"
          show-password
          :disabled="sepBusy"
        />
        <div>
          <ElButton type="primary" :loading="sepBusy" @click="setSeparatePassword">
            {{ sepBusy ? '正在验证并保存…' : separateSet ? '修改后台独立密码' : '设置后台独立密码' }}
          </ElButton>
        </div>
      </div>
      <p v-if="sepError" class="err-text" role="alert">{{ sepError }}</p>
      <p v-if="sepNotice" class="ok-text" role="status">{{ sepNotice }}</p>
    </div>

    <!-- 管理员二级密码 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">管理员二级密码</h3>
      <p class="note-text">每个管理员账号分别设置 6 位数字二级密码。密码仅以慢速哈希保存；连续验证失败会暂时锁定验证。</p>
      <p v-if="loading" class="note-text">正在读取状态…</p>
      <p v-if="configured === false" class="err-text" role="alert">
        当前账号尚未完成二级密码设置。请退出后台后重新登录，按照登录页提示完成首次设置。
      </p>
      <div v-if="configured === true" class="form-col form-narrow">
        <label class="field-label">当前二级密码</label>
        <ElInput
          v-model.trim="currentPin"
          type="password"
          placeholder="6 位数字二级密码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="current-password"
          :disabled="busy || loading"
        />
        <label class="field-label">新二级密码</label>
        <ElInput
          v-model.trim="newPin"
          type="password"
          placeholder="6 位数字二级密码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="new-password"
          :disabled="busy || loading"
        />
        <label class="field-label">确认新二级密码</label>
        <ElInput
          v-model.trim="confirmPin"
          type="password"
          placeholder="6 位数字二级密码"
          maxlength="6"
          inputmode="numeric"
          autocomplete="new-password"
          :disabled="busy || loading"
        />
        <div>
          <ElButton type="primary" :loading="busy" :disabled="loading" @click="changeSecondaryPassword">
            {{ busy ? '正在更新…' : '更新二级密码' }}
          </ElButton>
        </div>
      </div>
      <p v-if="error" class="err-text" role="alert">{{ error }}</p>
      <p v-if="notice" class="ok-text" role="status">{{ notice }}</p>
      <div class="mt-4">
        <ElButton :loading="loading" :disabled="busy" @click="loadStatus">
          {{ loading ? '读取中…' : '刷新状态' }}
        </ElButton>
      </div>
    </div>
    <p class="note-text">6 位二级密码的强度低于身份验证器。请使用不重复、不连续的数字组合，并避免与主站密码或后台密码相同。</p>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessageBox } from 'element-plus'

  defineOptions({ name: 'MySecurity' })

  interface OwnAccount {
    username: string
    display_name: string | null
    role: string
    email: string
  }

  interface TotpFactorInfo {
    id: string
    friendlyName: string
    createdAt: string
  }

  // TOTP 30 秒倒计时（借 brutalharsh/TwoFactorAuth-Web 的绑定流程思路：二维码、
  // 手动密钥、30 秒倒计时、首次验证码校验）。只展示当前码剩余有效时间，不做校验。
  const TotpCountdown = defineComponent({
    setup() {
      const secondsLeft = ref(30 - (Math.floor(Date.now() / 1000) % 30))
      let timer: ReturnType<typeof setInterval> | null = null
      onMounted(() => {
        timer = setInterval(() => {
          secondsLeft.value = 30 - (Math.floor(Date.now() / 1000) % 30)
        }, 1000)
      })
      onUnmounted(() => {
        if (timer) clearInterval(timer)
      })
      return () =>
        h('div', { class: 'totp-countdown' }, [
          h('span', { class: 'note-text' }, `当前动态码剩余 ${secondsLeft.value} 秒（每 30 秒更换一次）`),
          h('div', { class: 'totp-bar' }, [
            h('div', {
              class: 'totp-bar-fill',
              style: {
                width: (secondsLeft.value / 30) * 100 + '%',
                background: secondsLeft.value <= 5 ? '#f43f5e' : '#ec4899'
              }
            })
          ])
        ])
    }
  })

  function roleLabel(role: string) {
    return role === 'super_admin' ? '超级管理员' : role === 'admin' ? '管理员' : role
  }

  function isValidPin(value: string) {
    return /^\d{6}$/.test(value)
  }

  function isWeakPin(value: string) {
    return (
      /^(\d)\1{5}$/.test(value) ||
      ['012345', '123456', '234567', '345678', '456789', '987654', '876543', '765432', '654321', '543210'].includes(
        value
      )
    )
  }

  async function invokeErrorBody(error: unknown): Promise<{ code?: string; error?: string }> {
    const context = (error as { context?: unknown } | null)?.context
    if (context instanceof Response) {
      try {
        const body = (await context.clone().json()) as { code?: unknown; error?: unknown }
        return {
          code: typeof body.code === 'string' ? body.code : undefined,
          error: typeof body.error === 'string' ? body.error : undefined
        }
      } catch {
        return {}
      }
    }
    return {}
  }

  async function confirmAction(message: string, confirmText: string, danger = false): Promise<boolean> {
    try {
      await ElMessageBox.confirm(message, '确认操作', {
        confirmButtonText: confirmText,
        cancelButtonText: '取消',
        type: danger ? 'warning' : 'info'
      })
      return true
    } catch {
      return false
    }
  }

  // 二级密码（原有区块，状态名保持不变）
  const configured = ref<boolean | null>(null)
  const currentPin = ref('')
  const newPin = ref('')
  const confirmPin = ref('')
  const busy = ref(false)
  const loading = ref(false)
  const error = ref('')
  const notice = ref('')

  // 登录账号
  const account = ref<OwnAccount | null>(null)
  const accountLoading = ref(false)
  const newUsername = ref('')
  const usernamePin = ref('')
  const accountBusy = ref(false)
  const accountError = ref('')
  const accountNotice = ref('')

  // 身份验证器与登录密码
  const totpFactor = ref<TotpFactorInfo | null>(null)
  const factorsLoading = ref(false)
  const enrollStep = ref<'idle' | 'pin' | 'scan'>('idle')
  const enrollPin = ref('')
  const enrollFactorId = ref('')
  const enrollQr = ref('')
  const enrollSecret = ref('')
  const enrollCode = ref('')
  const enrollBusy = ref(false)
  const curPw = ref('')
  const newPw = ref('')
  const newPw2 = ref('')
  const pwTotp = ref('')
  const pwBusy = ref(false)
  const unenrollPin = ref('')
  const unenrollCode = ref('')
  const unenrollBusy = ref(false)
  const pwError = ref('')
  const pwNotice = ref('')

  // 后台独立密码
  const separateSet = ref<boolean | null>(null)
  const separateLoading = ref(false)
  const sepCur = ref('')
  const sepPin = ref('')
  const sepTotp = ref('')
  const sepNew = ref('')
  const sepNew2 = ref('')
  const sepBusy = ref(false)
  const sepError = ref('')
  const sepNotice = ref('')

  async function loadStatus() {
    loading.value = true
    error.value = ''
    try {
      const { data, error: statusError } = await supabase.rpc('admin_secondary_password_status')
      if (statusError) throw statusError
      configured.value = data === true
    } catch {
      configured.value = null
      error.value = '暂时无法读取二级密码状态，请稍后重试。'
    } finally {
      loading.value = false
    }
  }

  async function loadAccount() {
    accountLoading.value = true
    try {
      const { data, error: accountError2 } = await supabase.rpc('admin_own_account')
      if (accountError2) throw accountError2
      const rows = (data ?? []) as OwnAccount[]
      account.value = rows[0] ?? null
      if (!rows[0]) accountError.value = '暂时无法读取账号信息，请刷新后重试。'
    } catch {
      account.value = null
      accountError.value = '暂时无法读取账号信息，请刷新后重试。'
    } finally {
      accountLoading.value = false
    }
  }

  async function loadFactors() {
    factorsLoading.value = true
    try {
      const { data, error: factorsError } = await supabase.auth.mfa.listFactors()
      if (factorsError) throw factorsError
      const verified = (data?.totp ?? []).find((factor) => factor.status === 'verified')
      totpFactor.value = verified
        ? {
            id: verified.id,
            friendlyName: verified.friendly_name || '身份验证器',
            createdAt: verified.created_at
          }
        : null
    } catch {
      totpFactor.value = null
    } finally {
      factorsLoading.value = false
    }
  }

  async function loadSeparate() {
    separateLoading.value = true
    try {
      const { data, error: separateError } = await supabase.rpc('admin_login_password_status')
      if (separateError) throw separateError
      separateSet.value = data === true
    } catch {
      separateSet.value = null
    } finally {
      separateLoading.value = false
    }
  }

  onMounted(() => {
    void loadStatus()
    void loadAccount()
    void loadFactors()
    void loadSeparate()
  })

  async function verifyPinFresh(pin: string): Promise<boolean> {
    const { data, error: verifyError } = await supabase.rpc('admin_verify_secondary_password', { p_pin: pin })
    return !verifyError && data === true
  }

  async function changeUsername() {
    const name = newUsername.value.trim()
    if (name.length < 2 || name.length > 20 || /\s/.test(name) || name.includes('@')) {
      accountError.value = '账号名需 2-20 个字符，不能有空格或 @。'
      return
    }
    if (account.value && name.toLowerCase() === account.value.username.toLowerCase()) {
      accountError.value = '新账号名与当前相同。'
      return
    }
    if (!isValidPin(usernamePin.value)) {
      accountError.value = '请输入 6 位二级密码确认本次修改。'
      return
    }
    const confirmed = await confirmAction(
      `把登录账号名改成「${name}」？改后用新账号名登录，旧账号名立即失效；QQ 邮箱登录不受影响。改后会发一封提醒邮件到你的 QQ 邮箱。`,
      '确认修改'
    )
    if (!confirmed) return

    accountBusy.value = true
    accountError.value = ''
    accountNotice.value = ''
    try {
      // 走 admin-account 服务器函数：改名后由服务器发提醒邮件到账号邮箱，
      // 并写审计日志；二级密码复验与重名校验仍在数据库函数里完成。
      const { data, error: invokeError } = await supabase.functions.invoke('admin-account', {
        body: { action: 'change_username', new_username: name, current_pin: usernamePin.value }
      })
      if (invokeError) {
        const body = await invokeErrorBody(invokeError)
        usernamePin.value = ''
        accountError.value =
          body.code === 'username_taken'
            ? '这个账号名已被占用，换一个试试。'
            : body.code === 'pin_failed'
              ? '二级密码不正确，或验证次数过多已暂时锁定。'
              : body.code === 'invalid_username'
                ? '账号名需 2-20 个字符，不能有空格或 @。'
                : body.code === 'same_username'
                  ? '新账号名与当前相同。'
                  : body.code === 'not_admin' || body.code === 'unauthorized'
                    ? '当前会话没有管理员权限，请重新登录后台。'
                    : body.error || '修改失败，请稍后重试。'
        return
      }
      const result = data as { ok?: boolean; username?: string; email_sent?: boolean } | null
      if (!result?.ok) throw new Error('修改失败，请稍后重试。')
      try {
        localStorage.setItem('qz_admin_last_ident', name)
      } catch {
        /* 忽略存储失败 */
      }
      newUsername.value = ''
      usernamePin.value = ''
      accountNotice.value =
        `登录账号名已改成「${name}」，下次登录请用新账号名。` +
        (result.email_sent ? '提醒邮件已发送到你的 QQ 邮箱。' : '提醒邮件没发出去，修改本身已生效。')
      await loadAccount()
    } catch {
      usernamePin.value = ''
      accountError.value = '修改失败，请稍后重试。'
    } finally {
      accountBusy.value = false
    }
  }

  async function startEnroll() {
    if (!isValidPin(enrollPin.value)) {
      pwError.value = '请输入 6 位二级密码确认绑定。'
      return
    }
    enrollBusy.value = true
    pwError.value = ''
    pwNotice.value = ''
    try {
      if (!(await verifyPinFresh(enrollPin.value))) {
        enrollPin.value = ''
        pwError.value = '二级密码不正确，或验证次数过多已暂时锁定。'
        return
      }
      // 清理上次未完成的绑定，避免残留未验证的验证器。
      const { data: existing } = await supabase.auth.mfa.listFactors()
      for (const factor of existing?.totp ?? []) {
        if (factor.status !== 'verified') {
          await supabase.auth.mfa.unenroll({ factorId: factor.id }).catch(() => undefined)
        }
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'Class Memory',
        friendlyName: '管理员身份验证器'
      })
      if (enrollError || !data?.id) throw enrollError ?? new Error('enroll_failed')
      enrollFactorId.value = data.id
      enrollQr.value = data.totp.qr_code
      enrollSecret.value = data.totp.secret
      enrollCode.value = ''
      enrollPin.value = ''
      enrollStep.value = 'scan'
    } catch {
      pwError.value = '绑定启动失败，请稍后重试。'
    } finally {
      enrollBusy.value = false
    }
  }

  async function confirmEnroll() {
    if (!isValidPin(enrollCode.value)) {
      pwError.value = '请输入身份验证器上的 6 位动态码。'
      return
    }
    enrollBusy.value = true
    pwError.value = ''
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: enrollFactorId.value
      })
      if (challengeError || !challenge?.id) throw challengeError ?? new Error('challenge_failed')
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: enrollFactorId.value,
        challengeId: challenge.id,
        code: enrollCode.value
      })
      if (verifyError) throw verifyError
      await logAdminAction('admin_totp_enrolled', { method: 'totp' })
      enrollStep.value = 'idle'
      enrollFactorId.value = ''
      enrollQr.value = ''
      enrollSecret.value = ''
      enrollCode.value = ''
      pwNotice.value = '身份验证器已绑定。以后改主站密码和后台密码时需要输入动态码；登录后台仍用密码加二级密码。'
      await loadFactors()
    } catch {
      enrollCode.value = ''
      pwError.value = '动态码不正确或已过期，请用最新动态码重试。'
    } finally {
      enrollBusy.value = false
    }
  }

  async function cancelEnroll() {
    if (enrollFactorId.value) {
      await supabase.auth.mfa.unenroll({ factorId: enrollFactorId.value }).catch(() => undefined)
    }
    enrollStep.value = 'idle'
    enrollFactorId.value = ''
    enrollQr.value = ''
    enrollSecret.value = ''
    enrollCode.value = ''
    enrollPin.value = ''
    pwError.value = ''
  }

  async function changeLoginPassword() {
    if (!curPw.value) {
      pwError.value = '请输入当前主站密码。'
      return
    }
    if (newPw.value.length < 8) {
      pwError.value = '新密码至少 8 位。'
      return
    }
    if (newPw.value !== newPw2.value) {
      pwError.value = '两次输入的新密码不一致。'
      return
    }
    if (newPw.value === curPw.value) {
      pwError.value = '新密码不能与当前密码相同。'
      return
    }
    if (!isValidPin(pwTotp.value)) {
      pwError.value = '请输入身份验证器上的 6 位动态码。'
      return
    }
    const confirmed = await confirmAction(
      '修改主站密码后，其他设备会退出登录，本机保持登录，并会发一封提醒邮件到你的 QQ 邮箱。后台独立密码不受影响。确定修改吗？',
      '确认修改'
    )
    if (!confirmed) return

    pwBusy.value = true
    pwError.value = ''
    pwNotice.value = ''
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('admin-account', {
        body: {
          action: 'change_password',
          current_password: curPw.value,
          totp_code: pwTotp.value,
          new_password: newPw.value
        }
      })
      if (invokeError) throw new Error('修改失败，请稍后重试。')
      const result = data as { ok?: boolean; sessions_revoked?: boolean; email_sent?: boolean; error?: string } | null
      if (!result?.ok) throw new Error('修改失败，请稍后重试。')
      curPw.value = ''
      newPw.value = ''
      newPw2.value = ''
      pwTotp.value = ''
      pwNotice.value =
        (result.sessions_revoked === false
          ? '主站密码已修改。其他设备退出未完成，请到安全中心手动退出其他设备。'
          : '主站密码已修改。其他设备已退出登录，本机保持登录；下次登录主站请用新密码。') +
        (result.email_sent ? '提醒邮件已发送到你的 QQ 邮箱。' : '提醒邮件没发出去，修改本身已生效。')
    } catch {
      pwTotp.value = ''
      pwError.value = '修改失败，请稍后重试。'
    } finally {
      pwBusy.value = false
    }
  }

  async function setSeparatePassword() {
    if (!sepCur.value) {
      sepError.value = separateSet.value ? '请输入当前后台密码。' : '请输入当前主站密码。'
      return
    }
    if (!isValidPin(sepPin.value)) {
      sepError.value = '请输入 6 位二级密码确认本次修改。'
      return
    }
    if (totpFactor.value && !isValidPin(sepTotp.value)) {
      sepError.value = '请输入身份验证器上的 6 位动态码。'
      return
    }
    if (sepNew.value.length < 8) {
      sepError.value = '新后台密码至少 8 位。'
      return
    }
    if (sepNew.value !== sepNew2.value) {
      sepError.value = '两次输入的新后台密码不一致。'
      return
    }
    if (separateSet.value && sepNew.value === sepCur.value) {
      sepError.value = '新后台密码不能与当前后台密码相同。'
      return
    }
    const confirmed = await confirmAction(
      separateSet.value
        ? '修改后台独立密码后，其他设备会退出登录，本机保持登录，并会发一封提醒邮件到你的 QQ 邮箱。主站密码不变。确定修改吗？'
        : '设置后台独立密码后，登录后台将只认后台密码，主站密码不能再登录后台；其他设备会退出登录，本机保持登录，并会发一封提醒邮件到你的 QQ 邮箱。确定设置吗？',
      separateSet.value ? '确认修改' : '确认设置'
    )
    if (!confirmed) return

    sepBusy.value = true
    sepError.value = ''
    sepNotice.value = ''
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('admin-account', {
        body: {
          action: 'set_admin_password',
          current_password: sepCur.value,
          current_pin: sepPin.value,
          totp_code: sepTotp.value.trim(),
          new_password: sepNew.value
        }
      })
      if (invokeError) throw new Error('保存失败，请稍后重试。')
      const result = data as { ok?: boolean; sessions_revoked?: boolean; email_sent?: boolean; error?: string } | null
      if (!result?.ok) throw new Error('保存失败，请稍后重试。')
      sepCur.value = ''
      sepPin.value = ''
      sepTotp.value = ''
      sepNew.value = ''
      sepNew2.value = ''
      try {
        sessionStorage.removeItem('qz_admin_separate_pw_hint')
      } catch {
        /* 忽略存储失败 */
      }
      sepNotice.value =
        (separateSet.value ? '后台独立密码已修改。' : '后台独立密码已设置，下次登录后台请用后台密码。') +
        (result.sessions_revoked === false
          ? '其他设备退出未完成，请到安全中心手动退出其他设备。'
          : '其他设备已退出登录，本机保持登录。') +
        (result.email_sent ? '提醒邮件已发送到你的 QQ 邮箱。' : '提醒邮件没发出去，修改本身已生效。')
      await loadSeparate()
    } catch {
      sepPin.value = ''
      sepTotp.value = ''
      sepError.value = '保存失败，请稍后重试。'
    } finally {
      sepBusy.value = false
    }
  }

  async function unenrollTotp() {
    if (!totpFactor.value) return
    if (!isValidPin(unenrollPin.value)) {
      pwError.value = '请输入 6 位二级密码确认解绑。'
      return
    }
    if (!isValidPin(unenrollCode.value)) {
      pwError.value = '请输入身份验证器上的 6 位动态码。'
      return
    }
    const confirmed = await confirmAction(
      '解除绑定后，改主站密码将停用，直到重新绑定身份验证器；后台独立密码的设置与修改不再需要动态码。登录后台不受影响。确定解绑吗？',
      '确认解绑',
      true
    )
    if (!confirmed) return

    unenrollBusy.value = true
    pwError.value = ''
    pwNotice.value = ''
    try {
      if (!(await verifyPinFresh(unenrollPin.value))) {
        unenrollPin.value = ''
        pwError.value = '二级密码不正确，或验证次数过多已暂时锁定。'
        return
      }
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: totpFactor.value.id
      })
      if (challengeError || !challenge?.id) throw challengeError ?? new Error('challenge_failed')
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: totpFactor.value.id,
        challengeId: challenge.id,
        code: unenrollCode.value
      })
      if (verifyError) throw verifyError
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: totpFactor.value.id })
      if (unenrollError) throw unenrollError
      await logAdminAction('admin_totp_unenrolled', { method: 'totp' })
      unenrollPin.value = ''
      unenrollCode.value = ''
      pwNotice.value = '身份验证器已解除绑定。需要改主站密码时，请重新绑定。'
      await loadFactors()
    } catch {
      unenrollCode.value = ''
      pwError.value = '解绑失败：动态码不正确或已过期，请用最新动态码重试。'
    } finally {
      unenrollBusy.value = false
    }
  }

  async function changeSecondaryPassword() {
    if (!isValidPin(currentPin.value)) {
      error.value = '请输入当前 6 位二级密码。'
      return
    }
    if (!isValidPin(newPin.value) || !isValidPin(confirmPin.value)) {
      error.value = '新二级密码必须为 6 位数字。'
      return
    }
    if (newPin.value !== confirmPin.value) {
      error.value = '两次输入的新二级密码不一致。'
      return
    }
    if (isWeakPin(newPin.value)) {
      error.value = '请勿使用连续数字或 6 位相同数字。'
      return
    }

    busy.value = true
    error.value = ''
    notice.value = ''
    try {
      const { data, error: changeError } = await supabase.rpc('admin_change_secondary_password', {
        p_current_pin: currentPin.value,
        p_new_pin: newPin.value
      })
      if (changeError) throw changeError
      if (data !== true) throw new Error('secondary_pin_change_failed')

      currentPin.value = ''
      newPin.value = ''
      confirmPin.value = ''
      notice.value = '二级密码已更新。本设备保持后台授权，其他登录设备的后台授权已撤销。'
      await logAdminAction('admin_secondary_password_changed', { method: 'current_pin' })
      await loadStatus()
    } catch {
      currentPin.value = ''
      error.value = '修改失败：当前二级密码错误、验证已锁定，或新密码格式无效。'
    } finally {
      busy.value = false
    }
  }

  const qrSrc = computed(() =>
    enrollQr.value
      ? enrollQr.value.startsWith('data:')
        ? enrollQr.value
        : `data:image/svg+xml;utf8,${encodeURIComponent(enrollQr.value)}`
      : ''
  )

  const overviewRows = computed(() => [
    {
      label: '二级密码',
      value: configured.value === true ? '已设置' : configured.value === false ? '未设置' : '读取中…',
      ok: configured.value === true
    },
    {
      label: '身份验证器（TOTP）',
      value: totpFactor.value ? '已绑定' : '未绑定',
      ok: Boolean(totpFactor.value)
    },
    {
      label: '后台独立密码',
      value: separateSet.value === true ? '已设置' : separateSet.value === false ? '未设置' : '读取中…',
      ok: separateSet.value === true
    },
    {
      label: '改主站密码双重验证',
      value: totpFactor.value ? '已启用（当前密码 + 动态码）' : '未启用（先绑定身份验证器）',
      ok: Boolean(totpFactor.value)
    }
  ])
</script>

<style scoped>
  .form-col {
    display: grid;
    gap: 8px;
    max-width: 520px;
    margin-top: var(--deai-space-1);
  }

  .form-narrow {
    max-width: 420px;
  }

  .field-label {
    font-size: 13px;
    font-weight: 700;
    margin-top: 4px;
  }

  .note-text {
    font-size: 13px;
    line-height: 1.6;
    color: var(--el-text-color-secondary);
    margin: 0 0 8px;
  }

  .err-text {
    color: var(--el-color-danger);
    font-size: 13px;
    margin: var(--deai-space-1) 0 0;
  }

  .ok-text {
    color: var(--el-color-success);
    font-size: 13px;
    margin: var(--deai-space-1) 0 0;
  }

  .warn-text {
    color: var(--el-color-warning);
  }

  .actions-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .overview-rows {
    display: grid;
    gap: 8px;
    margin-top: 8px;
  }

  .overview-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-1);
    align-items: center;
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .overview-value {
    font-size: 12.5px;
    font-weight: 700;
    text-align: right;
  }

  .overview-value.ok {
    color: var(--el-color-success);
  }

  .overview-value.warn {
    color: var(--el-color-warning);
  }

  .account-info {
    display: grid;
    gap: 4px;
    margin-bottom: 4px;
  }

  .account-name {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
  }

  .qr-box {
    background: #ffffff;
    border: 1px solid var(--deai-border-subtle);
    border-radius: 12px;
    padding: var(--deai-space-2);
    width: fit-content;
  }

  .qr-box img {
    display: block;
  }

  .secret-code {
    font-size: 12.5px;
    word-break: break-all;
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 8px;
    padding: var(--deai-space-1) var(--deai-space-1);
  }

  .totp-countdown {
    display: grid;
    gap: var(--deai-space-1);
  }

  .totp-bar {
    height: 6px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.08);
    overflow: hidden;
  }

  .totp-bar-fill {
    height: 100%;
    border-radius: 999px;
  }

  .divider {
    border-top: 1px solid var(--el-border-color-lighter);
    padding-top: var(--deai-space-2);
    display: grid;
    gap: 8px;
  }

  .warn-card {
    border: 1px solid var(--el-color-warning-light-5);
    background: var(--el-color-warning-light-9);
  }
</style>
