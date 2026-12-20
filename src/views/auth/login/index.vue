<!-- 管理后台登录页（真实登录，不再用演示账号/拖拽验证）
  流程与主站 src/pages/AdminLogin.tsx 一致：
  账号可填 QQ 邮箱或用户名 —— 邮箱直接 signInWithPassword；用户名走
  username-login Edge Function（服务端验密后返回会话，前端 setSession，
  不再直调 resolve_login_email——该 RPC 自 2026-10-31 起只授 service_role，
  浏览器调会被拒）。随后依次过 admin_login_is_admin、二级 PIN、my_role，
  成功后记 log_admin_action('admin_login_success')。
  失败提示不区分“账号不存在还是密码错”（防枚举，照旧后台口径）。 -->
<template>
  <div class="flex w-full h-screen">
    <LoginLeftView />

    <div class="relative flex-1">
      <AuthTopBar />

      <div class="auth-right-wrap">
        <div class="form">
          <h3 class="title">管理后台</h3>
          <p class="sub-title">{{ stepTitle }}</p>
          <ElForm
            ref="formRef"
            :model="formData"
            :rules="rules"
            @keyup.enter="handleSubmit"
            style="margin-top: 25px"
          >
            <template v-if="step === 'credentials'">
              <ElFormItem prop="account">
                <ElInput
                  class="custom-height"
                  placeholder="QQ 邮箱 / 用户名"
                  v-model.trim="formData.account"
                  autocomplete="username"
                />
              </ElFormItem>
              <ElFormItem prop="password">
                <ElInput
                  class="custom-height"
                  placeholder="主站登录密码"
                  v-model.trim="formData.password"
                  type="password"
                  autocomplete="current-password"
                  show-password
                />
              </ElFormItem>
              <p class="priv-note">与 qianzhi.pw 登录用的密码相同；不是后台独立密码，也不是 6 位二级密码。</p>
            </template>

            <template v-else-if="step === 'pin_setup'">
              <p class="priv-note">
                首次登录需要为当前管理员账号设置个人专属的 6 位数字二级密码。以后每次进入后台都需要验证。
              </p>
              <ElFormItem prop="pin">
                <ElInput
                  class="custom-height"
                  placeholder="设置 6 位二级密码"
                  v-model.trim="formData.pin"
                  type="password"
                  maxlength="6"
                  inputmode="numeric"
                  autocomplete="new-password"
                />
              </ElFormItem>
              <ElFormItem prop="pinConfirm">
                <ElInput
                  class="custom-height"
                  placeholder="再次输入二级密码"
                  v-model.trim="formData.pinConfirm"
                  type="password"
                  maxlength="6"
                  inputmode="numeric"
                  autocomplete="new-password"
                />
              </ElFormItem>
              <p class="priv-note">请勿使用生日、连续数字或 6 位相同数字。二级密码按账号分别保存，不会在前端或数据库明文存储。</p>
            </template>

            <template v-else-if="step === 'pin_verify'">
              <p class="priv-note">请输入当前管理员账号的 6 位数字二级密码。</p>
              <ElFormItem prop="pin">
                <ElInput
                  class="custom-height"
                  placeholder="6 位数字二级密码"
                  v-model.trim="formData.pin"
                  type="password"
                  maxlength="6"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                />
              </ElFormItem>
            </template>

            <p v-if="success" class="priv-note" role="status">验证成功，正在进入后台…</p>
            <p v-if="err" class="err" role="alert">{{ err }}</p>

            <div v-if="step !== 'success'" style="margin-top: 30px">
              <ElButton
                class="w-full custom-height"
                type="primary"
                @click="handleSubmit"
                :loading="loading"
                v-ripple
              >
                {{ submitText }}
              </ElButton>
            </div>
          </ElForm>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { reportLoginDevice } from '@/utils/deviceFingerprint'
  import { useUserStore } from '@/store/modules/user'
  import { fetchGetUserInfo } from '@/api/auth'
  import { resetRouteInitState } from '@/router/guards/beforeEach'
  import { ElNotification, type FormInstance, type FormRules } from 'element-plus'

  defineOptions({ name: 'Login' })

  const userStore = useUserStore()
  const router = useRouter()
  const route = useRoute()

  type Step = 'credentials' | 'pin_setup' | 'pin_verify' | 'success'

  const step = ref<Step>('credentials')
  const loading = ref(false)
  const err = ref('')
  const success = ref(false)
  // 六格输满自动提交与回车/按钮提交可能同一次触发，用 ref 挡住重复验证。
  const pinVerifyLock = ref(false)

  const formRef = ref<FormInstance>()
  const formData = reactive({
    account: '',
    password: '',
    pin: '',
    pinConfirm: ''
  })

  const rules = computed<FormRules>(() => ({
    account: [{ required: true, message: '请输入管理员账号', trigger: 'blur' }],
    password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
    pin: [{ required: true, message: '请输入 6 位数字二级密码', trigger: 'blur' }],
    pinConfirm: [{ required: true, message: '请再次输入二级密码', trigger: 'blur' }]
  }))

  const stepTitle = computed(() =>
    step.value === 'credentials'
      ? '管理员登录'
      : step.value === 'pin_setup'
        ? '设置二级密码'
        : step.value === 'pin_verify'
          ? '二级密码验证'
          : '验证成功'
  )

  const submitText = computed(() =>
    loading.value
      ? '验证中…'
      : step.value === 'credentials'
        ? '验证账号密码并继续'
        : step.value === 'pin_setup'
          ? '设置二级密码并进入后台'
          : '验证二级密码并进入后台'
  )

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

  // p_method 只接受 'email' | 'username'（服务端白名单，其它值会被静默丢弃）。
  // 按账号是否含 @ 区分，管理后台的登录失败才能进监控统计。
  async function recordFailure(failureClass: 'invalid_credentials' | 'rate_limited' | 'network' | 'other') {
    const method = formData.account.trim().includes('@') ? 'email' : 'username'
    const { error } = await supabase.rpc('record_auth_login_failure', {
      p_method: method,
      p_failure_class: failureClass
    })
    if (error) console.warn('管理员登录失败统计暂不可用：', error.message)
  }

  async function finishAdminLogin() {
    const { data: role, error: roleError } = await supabase.rpc('my_role')
    if (roleError) throw roleError
    if (role !== 'admin' && role !== 'super_admin') {
      throw new Error('admin_secondary_password_gate_failed')
    }

    await logAdminAction('admin_login_success', { method: 'password_and_secondary_pin' })

    // wo55-417：管理后台登录成功后上报设备指纹（fire-and-forget，失败不影响登录）。
    reportLoginDevice()

    // 同步登录态到 store，供路由守卫使用
    const userInfo = await fetchGetUserInfo()
    userStore.setUserInfo(userInfo)
    userStore.setLoginStatus(true)
    userStore.checkAndClearWorktabs()
    // 之前若因会话过期锁死过路由初始化（routeInitFailed），重新登录必须清掉，
    // 否则守卫仍会把本次导航拦到 500 / 404。
    resetRouteInitState()

    formData.pin = ''
    formData.pinConfirm = ''
    success.value = true
    err.value = ''
    step.value = 'success'

    ElNotification({
      title: '登录成功',
      type: 'success',
      duration: 2500,
      zIndex: 10000,
      message: '欢迎回来，管理员'
    })

    const redirect = route.query.redirect as string
    router.push(redirect || '/')
  }

  async function beginSecondaryPasswordFlow() {
    const { data: isAdmin, error: identityError } = await supabase.rpc('admin_login_is_admin')
    if (identityError) throw identityError
    if (isAdmin !== true) {
      await recordFailure('other')
      await supabase.auth.signOut({ scope: 'local' })
      throw new Error('admin_identity_required')
    }

    const { data: configured, error: statusError } = await supabase.rpc('admin_secondary_password_status')
    if (statusError) throw statusError

    formData.pin = ''
    formData.pinConfirm = ''
    step.value = configured === true ? 'pin_verify' : 'pin_setup'
  }

  async function verifyPin(pinValue: string = formData.pin) {
    if (pinVerifyLock.value) return
    if (!isValidPin(pinValue)) {
      err.value = '请输入 6 位数字二级密码。'
      return
    }

    pinVerifyLock.value = true
    loading.value = true
    err.value = ''
    try {
      const { data: verified, error: verifyError } = await supabase.rpc('admin_verify_secondary_password', {
        p_pin: pinValue
      })
      if (verifyError) throw verifyError
      if (verified !== true) throw new Error('secondary_pin_invalid_or_locked')
      await finishAdminLogin()
    } catch (error) {
      console.error('管理员二级密码验证失败', error)
      formData.pin = ''
      err.value = '二级密码错误，或验证次数过多已暂时锁定。请检查后重试。'
    } finally {
      pinVerifyLock.value = false
      loading.value = false
    }
  }

  async function setupPin() {
    if (!isValidPin(formData.pin) || !isValidPin(formData.pinConfirm)) {
      err.value = '请设置并确认 6 位数字二级密码。'
      return
    }
    if (formData.pin !== formData.pinConfirm) {
      err.value = '两次输入的二级密码不一致。'
      return
    }
    if (isWeakPin(formData.pin)) {
      err.value = '请勿使用连续数字或 6 位相同数字。'
      return
    }

    loading.value = true
    err.value = ''
    try {
      const { data: created, error: setError } = await supabase.rpc('admin_set_secondary_password', {
        p_pin: formData.pin
      })
      if (setError) throw setError

      if (created !== true) {
        const { data: configured } = await supabase.rpc('admin_secondary_password_status')
        if (configured === true) {
          step.value = 'pin_verify'
          formData.pin = ''
          formData.pinConfirm = ''
          err.value = '此账号的二级密码已设置，请输入现有二级密码。'
          return
        }
        throw new Error('secondary_pin_setup_failed')
      }

      const { data: verified, error: verifyError } = await supabase.rpc('admin_verify_secondary_password', {
        p_pin: formData.pin
      })
      if (verifyError || verified !== true) {
        throw verifyError ?? new Error('secondary_pin_verify_failed')
      }
      await finishAdminLogin()
    } catch (error) {
      console.error('管理员二级密码初始化失败', error)
      formData.pin = ''
      formData.pinConfirm = ''
      err.value = '二级密码设置失败。请换一个 6 位数字组合后重试。'
    } finally {
      loading.value = false
    }
  }

  async function doLogin() {
    const id = formData.account.trim()
    if (!id) {
      err.value = '请输入管理员账号'
      return
    }
    if (!formData.password) {
      err.value = '请输入密码'
      return
    }

    err.value = ''
    loading.value = true
    let signedIn = false

    try {
      if (id.includes('@')) {
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email: id,
          password: formData.password
        })
        if (loginError) {
          // 只有真正的“账号或密码不对”才算密码错；限流/服务端故障/其它 Auth
          // 报错（如邮箱未确认）都不应显示成密码错。
          const status = (loginError as { status?: unknown })?.status
          const loginMessage = String(loginError.message ?? '').toLowerCase()
          if (status === 429 || /rate.?limit|too many/.test(loginMessage)) {
            throw new Error('login_rate_limited')
          }
          if (typeof status === 'number' && status >= 500) throw new Error('login_unavailable')
          if (/invalid login credentials/.test(loginMessage)) throw new Error('invalid_login')
          throw new Error('login_unavailable')
        }
      } else {
        // 用户名登录：Edge Function 服务端验密后直接返回会话，前端 setSession。
        // 不直调 resolve_login_email（自 2026-10-31 起只授 service_role）。
        const { data, error } = await supabase.functions.invoke('username-login', {
          body: { username: id, password: formData.password, remember_device: false }
        })
        if (error) {
          // 非 2xx 时 supabase-js 抛 FunctionsHttpError（函数 503/400 等）；
          // 网络不通时抛 FunctionsFetchError/FunctionsRelayError。
          const errorName = (error as { name?: unknown })?.name
          if (errorName === 'FunctionsFetchError' || errorName === 'FunctionsRelayError') {
            throw new Error('login_network')
          }
          throw new Error('login_unavailable')
        }
        const session = (data as { session?: { access_token?: string; refresh_token?: string } } | null)?.session
        const accessToken = session?.access_token
        const refreshToken = session?.refresh_token
        if (!data || (data as { ok?: boolean } | null)?.ok !== true || !accessToken || !refreshToken) {
          const code = (data as { code?: string } | null)?.code
          if (code === 'rate_limited') throw new Error('login_rate_limited')
          if (code === 'unavailable') throw new Error('login_unavailable')
          throw new Error('invalid_login')
        }
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken
        })
        if (sessionError) throw sessionError
      }
      signedIn = true
      formData.password = ''

      try {
        await beginSecondaryPasswordFlow()
      } catch (error) {
        await supabase.auth.signOut({ scope: 'local' })
        signedIn = false
        throw error
      }
    } catch (error) {
      if (signedIn) await supabase.auth.signOut({ scope: 'local' })
      // 报错分流：只有真正的 invalid_credentials 才显示密码错；限流、网络、
      // 服务不可用（函数非 2xx / code 'unavailable' / 第二阶段 RPC 报错）各有
      // 自己的文案，不再全部吞成同一句“密码错”。
      const rawMessage = String((error as { message?: unknown })?.message ?? error)
      const message = rawMessage.toLowerCase()
      const failureKind =
        rawMessage === 'login_rate_limited' || /429|rate.?limit|too many/.test(message)
          ? 'rate_limited'
          : rawMessage === 'login_network' || /network|fetch|timeout|failed to fetch/.test(message)
            ? 'network'
            : rawMessage === 'login_unavailable' ||
                /non-2xx|functionshttperror|edge function returned|unavailable/.test(message) ||
                / 50[023]/.test(message)
              ? 'unavailable'
              : rawMessage === 'invalid_login' || /invalid login credentials/.test(message)
                ? 'invalid_credentials'
                : 'other'
      const failureClass =
        failureKind === 'unavailable' || failureKind === 'other' ? 'other' : failureKind
      if (!/admin_identity_required/.test(message)) await recordFailure(failureClass)
      err.value = message.includes('admin_identity_required')
        ? '账号或密码错误，或该账号没有管理权限'
        : failureKind === 'rate_limited'
          ? '尝试过于频繁，请稍后再试'
          : failureKind === 'network'
            ? '网络异常，请检查网络后重试'
            : failureKind === 'unavailable' || failureKind === 'other'
              ? '服务暂时不可用，请稍后重试'
              : '账号或密码错误，或暂时无法登录，请检查后重试'
      step.value = 'credentials'
    } finally {
      loading.value = false
    }
  }

  // PIN 输满 6 位自动提交（state 尚未更新时用回调带回的完整值，避免读到旧的 5 位）。
  watch(
    () => formData.pin,
    (value) => {
      if (step.value === 'pin_verify' && isValidPin(value)) void verifyPin(value)
    }
  )

  async function handleSubmit() {
    if (!formRef.value) return
    try {
      const valid = await formRef.value.validate()
      if (!valid) return
    } catch {
      return
    }
    if (step.value === 'credentials') void doLogin()
    else if (step.value === 'pin_setup') void setupPin()
    else if (step.value === 'pin_verify') void verifyPin()
  }
</script>

<style scoped>
  @import './style.css';

  .priv-note {
    font-size: 13px;
    line-height: 1.6;
    color: var(--art-gray-600);
    margin: 0 0 12px;
  }

  .err {
    font-size: 13px;
    line-height: 1.6;
    color: #d03050;
    margin: 12px 0 0;
  }
</style>
