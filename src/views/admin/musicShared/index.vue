<template>
  <div class="admin-musicshared-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">音乐共享账号</h3>
          <p class="text-xs text-g-500 mt-1">
            共享账号默认供大家搜歌试听；每平台可单独开「允许他人下载」，开了别人不用绑自己账号也能下载完整版（仅非试听片段的歌），关了就只能试听。
            绑定时用你自己的平台账号扫码：点「生成二维码」，再用对应平台的 App 扫码确认。
            每个平台绑一个账号即可，停用或解绑后大家就用不了这个平台的共享搜歌试听。
          </p>
        </div>
        <ElButton :loading="loading" @click="() => void refresh()">刷新状态</ElButton>
      </div>
      <div v-if="!loading && providers.length > 0" class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ boundCount }} / {{ providers.length }}</div>
          <div class="stat-label">已绑定平台</div>
          <div class="stat-hint">五平台共享账号，按平台分组管理</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ enabledCount }} 个</div>
          <div class="stat-label">启用中</div>
          <div class="stat-hint">停用的平台不参与搜歌试听</div>
        </div>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <p v-if="loading && providers.length === 0" class="text-sm text-g-500">正在读取共享账号状态…</p>
    <div v-else-if="loadErr" class="art-card deai-card p-4 mb-4">
      <p class="text-sm" style="color: var(--deai-danger)">{{ loadErr }}</p>
      <ElButton type="primary" class="mt-4" @click="() => void load()">重新读取</ElButton>
    </div>
    <p v-else-if="providers.length === 0" class="art-card deai-card p-4 text-sm text-g-500">服务端还没有返回可绑定的平台，请稍后刷新再看。</p>

    <div v-else class="provider-grid">
      <section v-for="p in providers" :key="p.provider" class="art-card deai-card p-4 provider-card">
        <div class="provider-head">
          <h3 class="text-base font-bold provider-name">{{ labelOf(p) }}</h3>
          <ElTag :type="p.bound ? (p.enabled ? 'success' : 'warning') : 'danger'">
            {{ p.bound ? (p.enabled ? '已绑定 · 启用中' : '已绑定 · 已停用') : '未绑定' }}
          </ElTag>
        </div>

        <div v-if="p.bound" class="bound-info">
          <ElAvatar v-if="p.avatar" :src="p.avatar" :size="44" />
          <span v-else class="avatar-fallback" aria-hidden="true">{{ (p.nickname || labelOf(p)).slice(0, 1) }}</span>
          <div class="bound-text">
            <div class="bound-nick">{{ p.nickname || '（平台未返回昵称）' }}</div>
            <div class="text-xs text-g-500">绑定于 {{ fmtTime(p.boundAt) }}</div>
          </div>
        </div>
        <p v-if="p.bound" class="text-xs text-g-500 usage-line">
          用量：搜歌 {{ p.usageSearch ?? 0 }} 次 · 试听 {{ p.usagePreview ?? 0 }} 次 · 下载 {{ p.usageDownload ?? 0 }} 次
          <br />
          最近使用：{{ fmtTime(p.lastUsedAt) }}
        </p>
        <p v-else class="text-xs text-g-500 usage-line">还没绑定。生成二维码后，用你自己的{{ labelOf(p) }}账号扫码即可。</p>

        <div class="row-actions">
          <ElSwitch
            :model-value="p.enabled"
            :disabled="!p.bound || busy[p.provider] === 'toggle'"
            :active-text="p.enabled ? '已启用' : '已停用'"
            :aria-label="`${labelOf(p)}共享账号启用开关`"
            @change="() => void toggle(p)"
          />
          <ElButton
            v-if="!qrActiveFor(p.provider)"
            type="primary"
            size="small"
            :loading="busy[p.provider] === 'qr'"
            @click="() => void startQr(p)"
          >
            {{ p.bound ? '重新绑定' : '生成二维码' }}
          </ElButton>
          <ElButton
            v-if="p.bound && !qrActiveFor(p.provider)"
            type="danger"
            size="small"
            :loading="busy[p.provider] === 'unlink'"
            @click="() => void unlink(p)"
          >
            解绑
          </ElButton>
          <ElButton size="small" @click="toggleDrawer(p.provider)">
            {{ drawerProvider === p.provider ? '收起凭证详情' : '凭证详情' }}
          </ElButton>
        </div>

        <div class="row-actions perm-row">
          <ElSwitch
            :model-value="p.allowPreview ?? true"
            :disabled="!p.bound || !p.enabled || busy[p.provider] === 'perm'"
            :active-text="(p.allowPreview ?? true) ? '允许他人试听' : '不允许他人试听'"
            :aria-label="`${labelOf(p)}允许他人试听开关`"
            @change="() => void setPermission(p, 'allowPreview')"
          />
          <ElSwitch
            :model-value="p.allowDownload ?? false"
            :disabled="!p.bound || !p.enabled || busy[p.provider] === 'perm'"
            :active-text="(p.allowDownload ?? false) ? '允许他人下载' : '不允许他人下载'"
            :aria-label="`${labelOf(p)}允许他人下载开关`"
            @change="() => void setPermission(p, 'allowDownload')"
          />
        </div>

        <!-- 凭证详情：掩码显示，密码/Token 永不展示。 -->
        <dl v-if="drawerProvider === p.provider" class="detail-list">
          <div class="detail-row"><span>平台</span><span>{{ labelOf(p) }}</span></div>
          <div class="detail-row"><span>账号 ID（掩码）</span><span>{{ p.bound ? maskAccountId(p.accountId) : '未绑定' }}</span></div>
          <div class="detail-row"><span>账号昵称</span><span>{{ p.nickname || '（平台未返回昵称）' }}</span></div>
          <div class="detail-row"><span>绑定时间</span><span>{{ fmtTime(p.boundAt) }}</span></div>
          <div class="detail-row"><span>最近使用</span><span>{{ fmtTime(p.lastUsedAt) }}</span></div>
          <div class="detail-row"><span>用量</span><span>搜歌 {{ p.usageSearch ?? 0 }} 次 · 试听 {{ p.usagePreview ?? 0 }} 次 · 下载 {{ p.usageDownload ?? 0 }} 次</span></div>
          <div class="detail-row"><span>双重验证（2FA）</span><span>平台未返回 2FA 状态，这里不作推断；以各平台 App 内设置为准。</span></div>
          <div class="detail-row"><span>安全说明</span><span>共享账号凭证由服务端加密存储、经 Worker 代理使用；密码与 Token 永不明文展示，也不写入前端日志。</span></div>
        </dl>

        <!-- 扫码会话：同一时刻只保留一个平台的二维码。 -->
        <div v-if="qr && qr.provider === p.provider" class="qr-box">
          <img
            v-if="qr.img && qr.phase !== 'confirmed'"
            :src="qr.img"
            :alt="`${labelOf(p)}登录二维码`"
            class="qr-img"
            :class="{ 'qr-img-dim': qr.phase === 'expired' || qr.phase === 'error' }"
          />
          <p
            role="status"
            aria-live="polite"
            class="qr-msg"
            :class="{
              'qr-msg-ok': qr.phase === 'confirmed',
              'qr-msg-bad': qr.phase === 'expired' || qr.phase === 'error'
            }"
          >
            <span v-if="qr.phase === 'waiting'">等待扫码：</span>{{ qr.message }}
          </p>
          <div class="qr-actions">
            <ElButton
              v-if="qr.phase === 'expired' || qr.phase === 'error'"
              type="primary"
              size="small"
              :loading="busy[p.provider] === 'qr'"
              @click="() => void startQr(p)"
            >
              重新生成二维码
            </ElButton>
            <ElButton v-if="qr.phase !== 'confirmed'" size="small" @click="cancelQr">
              {{ qrActiveFor(p.provider) ? '取消扫码' : '关闭' }}
            </ElButton>
            <ElButton v-if="qr.phase === 'confirmed'" size="small" @click="cancelQr">知道了</ElButton>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 音乐共享账号：管理员扫码绑定自己的五平台账号，
   * 供未绑自己账号的用户搜歌、试听；每平台可单独开「允许他人下载」。
   * 接口在 radio worker（/api/shared/*），带本站 Supabase 登录令牌调用，
   * 管理员身份由服务端校验，前端不保存任何平台登录凭据。
   * 口径与旧站 AdminMusicShared.tsx 一致：不走 Supabase 表/RPC。
   */

  const API_BASE = 'https://radio.qianzhi.pw'
  const POLL_MS = 2000
  // 二维码最长等 5 分钟，超时按已过期处理，避免无限轮询。
  const QR_MAX_WAIT_MS = 5 * 60 * 1000
  // 轮询连续失败几次后停下报错（单次网络抖动不打断扫码）。
  const POLL_MAX_FAILURES = 5

  interface ProviderStatus {
    provider: string
    label?: string | null
    bound: boolean
    nickname?: string | null
    avatar?: string | null
    accountId?: string | number | null
    enabled: boolean
    allowPreview?: boolean
    allowDownload?: boolean
    usageSearch?: number | null
    usagePreview?: number | null
    usageDownload?: number | null
    boundAt?: string | null
    lastUsedAt?: string | null
  }

  type QrPhase = 'loading' | 'waiting' | 'scanned' | 'confirmed' | 'expired' | 'error'

  interface QrSession {
    provider: string
    img: string
    phase: QrPhase
    message: string
  }

  // 平台展示顺序与中文名兜底（优先用服务端返回的 label，id 以服务端为准）。
  const PROVIDER_ORDER: Record<string, number> = {
    netease: 0, kugou: 1, qq: 2, qqmusic: 2, qishui: 3, bodian: 4, kuwo: 4
  }
  const PROVIDER_LABELS: Record<string, string> = {
    netease: '网易云音乐',
    kugou: '酷狗音乐',
    qq: 'QQ 音乐',
    qqmusic: 'QQ 音乐',
    qishui: '汽水音乐',
    bodian: '波点音乐',
    kuwo: '波点音乐'
  }

  function labelOf(p: ProviderStatus): string {
    return p.label?.trim() || PROVIDER_LABELS[p.provider] || p.provider
  }

  function fmtTime(value?: string | null): string {
    if (!value) return '—'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    })
  }

  function qrImageSrc(img: string): string {
    const value = img.trim()
    if (value.startsWith('data:') || value.startsWith('http://') || value.startsWith('https://')) return value
    // 服务端若只回裸 base64，按 PNG 补上前缀。
    return `data:image/png;base64,${value}`
  }

  // 凭证详情只显示掩码后的账号 ID，密码/Token 永不明文展示、不进前端日志。
  function maskAccountId(value: string | number | null | undefined): string {
    if (value == null) return '未提供'
    const text = String(value).trim()
    if (!text) return '未提供'
    if (text.length <= 4) return '••••'
    return text.slice(0, 2) + '••••' + text.slice(-2)
  }

  async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token
    if (!token) throw new Error('登录已失效，请重新登录后台后再试。')
    let res: Response
    try {
      res = await fetch(`${API_BASE}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined
      })
    } catch {
      throw new Error('连不上音乐服务，请检查网络后重试。')
    }
    const data = (await res.json().catch(() => null)) as (T & { error?: string; message?: string }) | null
    if (!res.ok) {
      const serverText = data?.error || data?.message || ''
      // 服务端中文提示直接用；英文/代码类提示换成人话，不把原样甩给管理员。
      if (/[一-鿿]/.test(serverText)) throw new Error(serverText)
      if (res.status === 401) throw new Error('登录已失效，请重新登录后台后再试。')
      if (res.status === 403) throw new Error('没有权限操作共享账号，请确认当前是管理员账号。')
      if (res.status === 404) throw new Error('共享账号接口还没上线或地址不对，请稍后再试。')
      if (res.status >= 500) throw new Error('音乐服务暂时忙不过来，请稍后重试。')
      throw new Error('操作没成功，请稍后重试。')
    }
    if (!data) throw new Error('音乐服务返回的数据看不懂，请稍后重试。')
    return data
  }

  function errMsg(e: unknown): string {
    return e instanceof Error ? e.message : '操作没成功，请稍后重试。'
  }

  const providers = ref<ProviderStatus[]>([])
  const loading = ref(true)
  const loadErr = ref('')
  const msg = ref('')
  // 每个平台当前在跑的动作（toggle / unlink / qr / perm），防重复点击。
  const busy = ref<Record<string, string>>({})
  // 同一时刻只保留一个扫码会话：切到别的平台生成二维码时，旧的轮询先停掉。
  const qr = ref<QrSession | null>(null)
  // 凭证详情抽屉：同一时刻只展开一个平台的卡片。
  const drawerProvider = ref<string | null>(null)

  // 轮询代次：停轮询/切平台/卸载时递增，迟到的响应直接丢弃。
  let pollGen = 0
  let pollTimer: number | null = null

  const boundCount = computed(() => providers.value.filter((p) => p.bound).length)
  const enabledCount = computed(() => providers.value.filter((p) => p.bound && p.enabled).length)

  function qrActiveFor(provider: string): boolean {
    const q = qr.value
    return q !== null && q.provider === provider
      && (q.phase === 'loading' || q.phase === 'waiting' || q.phase === 'scanned')
  }

  function stopPolling(): void {
    pollGen += 1
    if (pollTimer !== null) {
      window.clearInterval(pollTimer)
      pollTimer = null
    }
  }

  function setBusyFor(provider: string, action: string | null): void {
    const next = { ...busy.value }
    if (action) next[provider] = action
    else delete next[provider]
    busy.value = next
  }

  function toggleDrawer(provider: string): void {
    drawerProvider.value = drawerProvider.value === provider ? null : provider
  }

  function cancelQr(): void {
    stopPolling()
    qr.value = null
  }

  async function load(): Promise<void> {
    loading.value = true
    try {
      const data = await api<{ providers: ProviderStatus[] }>('/api/shared/status')
      const list = Array.isArray(data.providers) ? data.providers : []
      providers.value = [...list].sort(
        (a, b) => (PROVIDER_ORDER[a.provider] ?? 99) - (PROVIDER_ORDER[b.provider] ?? 99)
      ).map((p) => ({
        ...p,
        allowPreview: p.allowPreview ?? true,
        allowDownload: p.allowDownload ?? false,
        usageDownload: p.usageDownload ?? 0
      }))
      loadErr.value = ''
    } catch (error) {
      loadErr.value = errMsg(error)
    } finally {
      loading.value = false
    }
  }

  async function refresh(): Promise<void> {
    msg.value = ''
    await load()
  }

  async function startQr(p: ProviderStatus): Promise<void> {
    stopPolling()
    const gen = pollGen
    setBusyFor(p.provider, 'qr')
    qr.value = { provider: p.provider, img: '', phase: 'loading', message: '正在生成二维码…' }
    try {
      const { key } = await api<{ provider: string; key: string }>('/api/shared/qr/key', { provider: p.provider })
      if (gen !== pollGen) return
      const { img } = await api<{ provider: string; img: string }>('/api/shared/qr/create', { provider: p.provider, key })
      if (gen !== pollGen) return
      if (!img) throw new Error('二维码没生成出来，请重新生成。')
      qr.value = {
        provider: p.provider, img: qrImageSrc(img), phase: 'waiting',
        message: `请用${labelOf(p)} App 扫码，并在手机上确认登录。`
      }
      const startedAt = Date.now()
      let failures = 0
      let checking = false
      pollTimer = window.setInterval(() => {
        if (checking || gen !== pollGen) return
        if (Date.now() - startedAt > QR_MAX_WAIT_MS) {
          stopPolling()
          if (qr.value?.provider === p.provider) {
            qr.value = { ...qr.value, phase: 'expired', message: '二维码已过期，请重新生成。' }
          }
          return
        }
        checking = true
        void (async () => {
          try {
            const result = await api<{
              provider: string
              state: 'waiting' | 'scanned' | 'confirmed' | 'expired' | 'error'
              message?: string
              nickname?: string
            }>('/api/shared/qr/check', { provider: p.provider, key })
            if (gen !== pollGen) return
            failures = 0
            if (result.state === 'waiting') {
              if (qr.value?.provider === p.provider && qr.value.phase !== 'waiting') {
                qr.value = { ...qr.value, phase: 'waiting', message: `请用${labelOf(p)} App 扫码，并在手机上确认登录。` }
              }
            } else if (result.state === 'scanned') {
              if (qr.value?.provider === p.provider) {
                qr.value = { ...qr.value, phase: 'scanned', message: '已扫码，请在手机上点确认登录。' }
              }
            } else if (result.state === 'confirmed') {
              stopPolling()
              if (qr.value?.provider === p.provider) {
                qr.value = {
                  ...qr.value, phase: 'confirmed',
                  message: result.nickname ? `已绑定：${result.nickname}` : '已绑定成功。'
                }
              }
              msg.value = `${labelOf(p)}共享账号已绑定${result.nickname ? `（${result.nickname}）` : ''}。`
              ElMessage.success(msg.value)
              await logAdminAction('music_shared_bind', { provider: p.provider, nickname: result.nickname ?? null })
              await load()
            } else if (result.state === 'expired') {
              stopPolling()
              if (qr.value?.provider === p.provider) {
                qr.value = { ...qr.value, phase: 'expired', message: '二维码已过期，请重新生成。' }
              }
            } else {
              stopPolling()
              const text = result.message && /[一-鿿]/.test(result.message)
                ? result.message
                : '扫码登录没成功，请重新生成二维码再试。'
              if (qr.value?.provider === p.provider) {
                qr.value = { ...qr.value, phase: 'error', message: text }
              }
            }
          } catch {
            failures += 1
            if (failures >= POLL_MAX_FAILURES && gen === pollGen) {
              stopPolling()
              if (qr.value?.provider === p.provider) {
                qr.value = { ...qr.value, phase: 'error', message: '扫码状态查不到了（网络或服务异常），请重新生成二维码。' }
              }
            }
          } finally {
            checking = false
          }
        })()
      }, POLL_MS)
    } catch (error) {
      if (gen !== pollGen) return
      const text = errMsg(error)
      qr.value = { provider: p.provider, img: '', phase: 'error', message: text }
      msg.value = text
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  async function toggle(p: ProviderStatus): Promise<void> {
    const next = !p.enabled
    setBusyFor(p.provider, 'toggle')
    try {
      const result = await api<{ ok: boolean; provider: string; enabled: boolean }>(
        '/api/shared/toggle', { provider: p.provider, enabled: next }
      )
      providers.value = providers.value.map((item) => (item.provider === p.provider
        ? { ...item, enabled: result.enabled }
        : item))
      msg.value = result.enabled
        ? `${labelOf(p)}共享账号已启用，大家搜歌试听时会用到它。`
        : `${labelOf(p)}共享账号已停用，大家将不能再用它搜歌试听。`
      ElMessage.success(msg.value)
      await logAdminAction('music_shared_toggle', { provider: p.provider, enabled: result.enabled })
    } catch (error) {
      msg.value = errMsg(error)
      ElMessage.error(msg.value)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  async function setPermission(p: ProviderStatus, key: 'allowPreview' | 'allowDownload'): Promise<void> {
    const next = key === 'allowPreview' ? !(p.allowPreview ?? true) : !(p.allowDownload ?? false)
    setBusyFor(p.provider, 'perm')
    try {
      const result = await api<{ ok: boolean; provider: string; allowPreview: boolean; allowDownload: boolean }>(
        '/api/shared/permissions', { provider: p.provider, [key]: next }
      )
      providers.value = providers.value.map((item) => (item.provider === p.provider
        ? { ...item, allowPreview: result.allowPreview, allowDownload: result.allowDownload }
        : item))
      if (key === 'allowPreview') {
        msg.value = result.allowPreview
          ? `${labelOf(p)}共享账号已允许他人试听，大家搜歌试听时会用到它。`
          : `${labelOf(p)}共享账号已禁止他人试听，大家将不能再用它搜歌试听。`
      } else {
        msg.value = result.allowDownload
          ? `${labelOf(p)}共享账号已允许他人下载，未绑自己账号的用户也能用它下载完整版（仅非试听片段的歌）。`
          : `${labelOf(p)}共享账号已禁止他人下载，未绑自己账号的用户只能试听，不能下载完整版。`
      }
      ElMessage.success(msg.value)
      await logAdminAction('music_shared_permissions', {
        provider: p.provider, allowPreview: result.allowPreview, allowDownload: result.allowDownload
      })
    } catch (error) {
      msg.value = errMsg(error)
      ElMessage.error(msg.value)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  async function unlink(p: ProviderStatus): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `解绑${labelOf(p)}共享账号${p.nickname ? `（${p.nickname}）` : ''}？解绑后，未绑自己账号的用户将不能再用它搜歌试听；试听与下载开关一并失效。之后可以重新扫码绑定。`,
        '确认解绑',
        { confirmButtonText: '确认解绑', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    setBusyFor(p.provider, 'unlink')
    try {
      await api<{ ok: boolean; provider: string }>('/api/shared/unlink', { provider: p.provider })
      if (qr.value?.provider === p.provider) cancelQr()
      msg.value = `${labelOf(p)}共享账号已解绑。`
      ElMessage.success(msg.value)
      await logAdminAction('music_shared_unlink', { provider: p.provider })
      await load()
    } catch (error) {
      msg.value = errMsg(error)
      ElMessage.error(msg.value)
    } finally {
      setBusyFor(p.provider, null)
    }
  }

  onMounted(() => {
    void load()
  })

  onBeforeUnmount(() => {
    stopPolling()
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

  .provider-grid {
    display: grid;
    gap: var(--deai-space-2);
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  }

  .provider-card {
    box-sizing: border-box;
    min-width: 0;
  }

  .provider-head {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
  }

  .provider-name {
    margin: 0;
    flex: 1 1 auto;
    min-width: 0;
  }

  .bound-info {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    min-width: 0;
    margin-top: var(--deai-space-2);
  }

  .avatar-fallback {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: #ec4899;
    color: #fff;
    font-size: 17px;
    font-weight: 700;
  }

  .bound-text {
    min-width: 0;
  }

  .bound-nick {
    font-size: 14.5px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .usage-line {
    margin: var(--deai-space-1) 0 0;
    line-height: 1.7;
  }

  .row-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .perm-row {
    margin-top: var(--deai-space-1);
  }

  .detail-list {
    margin: var(--deai-space-2) 0 0;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) 0;
    font-size: 13px;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .detail-row span:first-child {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .detail-row span:last-child {
    text-align: right;
    overflow-wrap: anywhere;
  }

  .qr-box {
    margin-top: var(--deai-space-2);
    padding: var(--deai-space-2);
    border-radius: 14px;
    text-align: center;
    border: 1px solid var(--deai-border-subtle);
    background: var(--el-fill-color-light);
    box-sizing: border-box;
    max-width: 100%;
  }

  .qr-img {
    width: min(220px, 100%);
    height: auto;
    aspect-ratio: 1;
    border-radius: 12px;
    background: #fff;
    padding: 8px;
    box-sizing: border-box;
  }

  .qr-img-dim {
    opacity: 0.35;
  }

  .qr-msg {
    margin: var(--deai-space-1) 0 0;
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--el-text-color-regular);
  }

  .qr-msg-ok {
    color: #2e7d32;
  }

  .qr-msg-bad {
    color: var(--deai-danger);
  }

  .qr-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
    margin-top: var(--deai-space-2);
  }
</style>
