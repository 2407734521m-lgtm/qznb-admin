<template>
  <div class="admin-nativeapp-page">
    <!-- 线上状态：读 site_settings 里的 8 个 native_app_* 镜像键 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">原生版 · 线上状态</h3>
          <p class="text-xs text-g-500 mt-1">
            Android 原生版（Compose）的更新检查口径：原生 App 打开时拿自己的序号和这里比，
            这里更大就弹更新框；安装前还会用 SHA-256 与文件大小校验下载到的安装包。
          </p>
        </div>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>

      <p v-if="loading && !loadedOnce" class="text-sm text-g-500">正在读取原生版线上状态…</p>
      <div v-else-if="loadErr" class="art-card deai-card p-4 mb-4">
        <p class="text-sm" style="color: var(--deai-danger)">{{ loadErr }}</p>
        <ElButton type="primary" class="mt-4" @click="() => void load()">重新读取</ElButton>
      </div>
      <template v-else>
        <dl class="detail-list">
          <div class="detail-row">
            <span>线上最新版本</span>
            <span>
              <b>{{ saved.native_app_version_name || '（未设置）' }}</b>
              （序号 {{ savedCode || '0' }}）
            </span>
          </div>
          <div class="detail-row">
            <span>强制更新</span>
            <span>{{ saved.native_app_force_update === 'true' ? '开（所有旧版必须更新）' : '关' }}</span>
          </div>
          <div class="detail-row">
            <span>最低可用序号</span>
            <span>
              {{
                saved.native_app_min_code && saved.native_app_min_code !== '0'
                  ? `${saved.native_app_min_code}（低于它的版本打开就必须更新）`
                  : '不限'
              }}
            </span>
          </div>
          <div class="detail-row"><span>下载地址</span><span>{{ savedUrl || '（未设置）' }}</span></div>
          <div class="detail-row"><span>SHA-256</span><span>{{ savedSha || '（未设置）' }}</span></div>
          <div class="detail-row">
            <span>文件大小</span>
            <span>{{ savedSize > 0 ? `${formatFileSize(savedSize)}（${savedSize.toLocaleString('zh-CN')} 字节）` : '（未设置）' }}</span>
          </div>
        </dl>
        <p v-if="savedCode === 0" class="empty-note">
          当前暂无已发布的原生版本，原生 App 不会收到更新提示。
          客户端更新检查（public_native_app_update）目前返回 code '0' 占位是预期，不是故障。
          第一次发布请用正式签名 APK 的真实 SHA-256 与文件大小，不要发测试版本。
        </p>
        <p v-if="historyErr" class="text-xs mt-2" style="color: var(--deai-danger)">{{ historyErr }}</p>
      </template>
    </div>

    <!-- 方案 A 口径：通道 / 展示名 / 正常发版不降版 / 签名未决，如实呈现，不替用户定方案 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">方案 A 口径</h3>
      <dl class="detail-list">
        <div class="detail-row"><span>更新通道</span><span>android-native</span></div>
        <div class="detail-row"><span>展示名</span><span>Android 原生版</span></div>
        <div class="detail-row"><span>下个待发版本</span><span>序号 19 · 版本名 2.0-batch3（从 19 续编，正常发版序号只升不降；回滚会把线上序号降回旧版）</span></div>
        <div class="detail-row"><span>安装包地址</span><span>https://qianzhi.pw/app/releases/19/qianzhi-native-2.0-batch3.apk</span></div>
        <div class="detail-row"><span>正式签名</span><span>未决：独立长期固定签名（只生成一次）与「沿用现有正式签名、不生成新密钥」冲突，需用户明确确认后才执行；签名方案定下、拿到正式签名 APK 后再发首次版本。</span></div>
      </dl>
      <p class="empty-note">
        不要在这里发测试发布——一次发布就会写 native_app_releases 表与 8 个 native_app_* 镜像键。
        真实发布等正式签名 APK 就绪后再做。
      </p>
    </div>

    <!-- 发布表单：字段与校验口径与旧站 AdminNativeAppCenter.tsx 一致 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">版本推送 · 原生版</h3>
      <p class="text-xs text-g-500 mt-1">
        填写完成后点击下方「确认发布原生版」，系统会保存并生成版本记录。
        版本号、序号、安装包地址、更新说明、强制更新配置、SHA-256 与文件大小会作为一次完整发布保存，并写入版本历史。
      </p>
      <div class="field">
        <label>最新版本号（如 2.0-batch3）</label>
        <ElInput v-model="vals.native_app_version_name" placeholder="2.0-batch3" />
      </div>
      <div class="field">
        <label>版本序号（整数，必须比上一版大，推送只认序号）</label>
        <ElInput
          v-model="vals.native_app_version_code"
          placeholder="19"
          inputmode="numeric"
          @input="vals.native_app_version_code = (vals.native_app_version_code ?? '').replace(/[^0-9]/g, '')"
        />
        <p class="text-xs text-g-500 mt-1">
          打开表单时自动填入下一个可用序号（历史最高 + 1），可手动改；改序号会自动同步下载地址里的 /releases/&lt;序号&gt;/，其余部分不动。
        </p>
      </div>
      <div class="field">
        <label>安装包下载地址（HTTPS）</label>
        <ElInput
          v-model="vals.native_app_apk_url"
          placeholder="https://qianzhi.pw/app/releases/19/qianzhi-native-2.0-batch3.apk"
        />
      </div>
      <div class="field">
        <label>更新说明（显示在更新框里，可多行）</label>
        <ElInput
          v-model="vals.native_app_update_notes"
          type="textarea"
          :rows="5"
          placeholder="比如：&#10;新增了……&#10;修复了……"
        />
      </div>
      <div class="field">
        <label>最低可用序号（低于它的应用打开就必须更新，填 0 表示不限）</label>
        <ElInput
          v-model="vals.native_app_min_code"
          placeholder="0"
          inputmode="numeric"
          @input="vals.native_app_min_code = (vals.native_app_min_code ?? '').replace(/[^0-9]/g, '')"
        />
      </div>
      <div class="field">
        <label>SHA-256（可空：不填就按下载地址实测自动填）</label>
        <ElInput
          v-model="vals.native_app_sha256"
          placeholder="可空；不填发布时按实测文件自动填入，填了会与实测值比对"
          style="font-family: monospace"
          @change="vals.native_app_sha256 = (vals.native_app_sha256 ?? '').trim()"
        />
      </div>
      <div class="field">
        <label>文件大小（字节，可空：不填就按实测自动填）</label>
        <ElInput
          v-model="vals.native_app_file_size"
          placeholder="可空；如 17825792，不填发布时按实测字节数自动填入"
          inputmode="numeric"
          @input="vals.native_app_file_size = (vals.native_app_file_size ?? '').replace(/[^0-9]/g, '')"
        />
      </div>
      <div class="row-actions">
        <span class="text-sm">强制更新（所有旧版都不能忽略）</span>
        <ElSwitch
          :model-value="draftForce"
          :active-text="draftForce ? '开' : '关'"
          aria-label="原生版强制更新开关"
          @change="() => void toggleForce()"
        />
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <!-- 发布 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">发布此版本</h3>
      <p class="text-xs text-g-500 mt-1">
        发布后只向原生版 App 成员推送；发布后立即生效并写入版本历史，序号必须比历史最高序号还大。需要回到旧版时用下面的回滚，线上序号会直接降回旧版的号。
      </p>
      <ElButton type="primary" :loading="busy" class="mt-4" @click="() => void publishRelease()">
        {{ busy ? '发布中…' : '确认发布原生版' }}
      </ElButton>
    </div>

    <!-- 发布历史：admin_list_native_app_releases()，只取前 10 条 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">原生版发布历史</h3>
      <p v-if="releases.length === 0" class="text-sm text-g-500 mt-2">
        暂无原生版发布记录。首次发布后会自动显示在这里。
      </p>
      <div v-else>
        <div
          v-for="item in releases.slice(0, 10)"
          :key="item.id"
          class="history-row"
        >
          <div class="history-head">
            <strong>{{ item.version_name }} · #{{ item.version_code }}</strong>
            <ElTag :type="item.force_update ? 'danger' : 'info'">
              {{ item.force_update ? '强制更新' : '普通更新' }}
            </ElTag>
          </div>
          <div class="text-xs text-g-500">
            {{ fmtTime(item.published_at) }} · 最低序号 {{ item.min_code }} · {{ formatFileSize(item.file_size_bytes) }}
          </div>
          <div class="text-xs text-g-500 history-url">{{ item.apk_url }}</div>
          <div class="text-xs text-g-500 history-sha">SHA-256：{{ item.apk_sha256 }}</div>
          <div v-if="item.update_notes" class="text-xs text-g-500 history-notes">{{ item.update_notes }}</div>
        </div>
      </div>
    </div>

    <!-- 回滚：直接调 admin_rollback_native_app_release()，线上序号降回该版本的号，不再抬高序号发旧包。历史记录本身不删除。 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">回滚</h3>
      <p class="text-xs text-g-500 mt-1">
        点“回滚到此版本”，确认后线上序号直接降回该版本的号（版本号、安装包地址、更新说明、强制策略、SHA-256、文件大小都回到该版本），
        不会删除任何历史记录，历史里会多一行记录这次回滚。
        已升到坏版的设备会留在那一版，等下次发版（序号比历史最高还大）再升上来。
        列表里只列序号比当前线上序号低的版本，序号比当前高的回滚不到。
      </p>
      <p v-if="rollbackCandidates.length === 0" class="text-sm text-g-500 mt-2">
        暂无可回滚的原生版旧版（至少发布两版后这里才有上一版）。
      </p>
      <div v-else>
        <div
          v-for="item in rollbackCandidates.slice(0, 5)"
          :key="item.id"
          class="rollback-row"
        >
          <div class="rollback-text">
            <div class="text-sm font-bold">{{ item.version_name }} · #{{ item.version_code }}</div>
            <div class="text-xs text-g-500">{{ fmtTime(item.published_at) }}</div>
          </div>
          <ElButton size="small" @click="() => void rollbackTo(item)">回滚到此版本</ElButton>
        </div>
      </div>
    </div>

    <!-- 发新版的步骤：与旧站一致 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">发新版的步骤</h3>
      <div class="steps">
        <div>1. 先拿到正式签名 APK 并放好下载地址（替换网站里的安装包文件，或拿到新的直链）。</div>
        <div>2. SHA-256 与文件大小可以不填：发布时会拉取安装包实测，自动填入真实值；填了就会和实测值比对，对不上拦住不发。</div>
        <div>3. 版本号手动改大；序号打开表单时已自动填好下一个可用序号（历史最高 + 1），改序号会自动同步下载地址里的数字，序号必须比历史最高序号还大。</div>
        <div>4. 发布后立即生效并写入版本历史。需要回到旧版时用上面的回滚，线上序号会直接降回旧版的号。</div>
        <div>5. 重要版本可以打开强制更新，或把最低可用序号设成新版序号，老版本就必须更了。</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 原生版发布管理（方案 A）：Android 原生版（Compose）发布管理。
   * 口径与旧站 src/components/AdminNativeAppCenter.tsx + src/lib/nativeAppRelease.ts
   * （live main 85c99c813719ff9499abe109ed041d01b9aae45b）一致：
   * 后端是 native_app_releases 表 + 8 个 native_app_* 镜像键；
   * 发布走 admin_publish_native_app_release()、回滚走
   * admin_rollback_native_app_release()、历史走 admin_list_native_app_releases()，
   * 权限由函数内的 my_role() 检查，前端只做展示与调用，不写死管理员名单。
   * 客户端不直读 native_app_releases 表（RLS 零策略），镜像键只对管理员会话可读。
   * 注意：迁移 20261219132407_native_app_releases.sql 不在 live main 树里（PR #1123 未合并留档），
   * 上线前须由协调员核实 admin_* 两个 RPC 在生产库真实存在；若 RPC 不存在，页面会如实报错，不编造数据。
   */

  const NATIVE_APP_SETTINGS_KEYS = [
    'native_app_version_name',
    'native_app_version_code',
    'native_app_apk_url',
    'native_app_update_notes',
    'native_app_force_update',
    'native_app_min_code',
    'native_app_sha256',
    'native_app_file_size'
  ] as const

  interface NativeAppRelease {
    id: number
    version_name: string
    version_code: number
    apk_url: string
    update_notes: string
    force_update: boolean
    min_code: number
    apk_sha256: string
    file_size_bytes: number
    published_at: string
  }

  /** SHA-256 统一成小写去空格后的形式，与后端校验口径一致。 */
  function normalizeSha256(raw: string): string {
    return (raw ?? '').trim().toLowerCase()
  }

  function isValidSha256(raw: string): boolean {
    return /^[0-9a-f]{64}$/.test(normalizeSha256(raw))
  }

  /** 文件大小展示：B / KB / MB 两档，保留一位小数去尾零。 */
  function formatFileSize(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '—'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`
  }

  /** 从下载地址里取 /releases/<数字>/ 的数字，取不到返回 null。 */
  function releaseCodeInApkUrl(url: string): number | null {
    const m = /\/releases\/(\d+)\//.exec(url)
    if (!m) return null
    const n = Number(m[1])
    return Number.isSafeInteger(n) ? n : null
  }

  /**
   * 前端校验，与 admin_publish_native_app_release() 的后端校验逐项对齐：
   * 名字 1–40 字；序号为大于历史最高序号的正整数；APK 地址 HTTPS 且 ≤1000 字；
   * 最低序号在 0 到新序号之间；说明 ≤4000 字。
   * SHA-256 与文件大小可空：空着由发布前实测自动填（见 publishRelease），
   * 填了才验格式——SHA 须为 64 位十六进制，大小须为大于 0 的整数。
   * 序号-地址核对（回滚感知，2026-12-19 晚事故后加）：只有当这个下载地址从未在
   * 发布历史里出现过（全新发布）时，才要求地址里的 /releases/<数字>/ 等于填的
   * 序号；地址已在历史里出现过的属于重发，跳过这一条。历史读不到时
   * knownApkUrls 为空，地址按全新处理（fail closed）。
   * maxCode 是历史最高序号（线上镜像值与发布历史最大值取大者）：回滚会把
   * 线上序号降回去，只比当前值会在回滚后放行一个后端会拦住的序号。
   * 返回第一条错误文案，通过返回 null。
   */
  function validateNativeReleaseForm(
    input: {
      versionName: string
      versionCodeText: string
      apkUrl: string
      updateNotes: string
      forceUpdate: boolean
      minCodeText: string
      apkSha256: string
      fileSizeText: string
    },
    maxCode: number,
    knownApkUrls: string[]
  ): string | null {
    const name = (input.versionName ?? '').trim()
    if (!name || name.length > 40) return '请填写 1～40 个字符的版本名称。'
    if (!/^\d+$/.test((input.versionCodeText ?? '').trim())) return '新版本序号必须是大于历史最高序号（当前 ' + maxCode + '）的正整数。'
    const code = Number(input.versionCodeText.trim())
    if (!Number.isSafeInteger(code) || code <= maxCode) return '新版本序号必须是大于历史最高序号的正整数：历史最高是 ' + maxCode + '，当前填的是 ' + code + '。'
    const url = (input.apkUrl ?? '').trim()
    if (!/^https:\/\//i.test(url) || url.length > 1000) return '安装包地址必须使用 HTTPS。'
    if (!knownApkUrls.includes(url)) {
      const urlCode = releaseCodeInApkUrl(url)
      if (urlCode === null) return '下载地址里没有 /releases/<序号>/ 这一段，对不上序号。发布已拦住：请把安装包放到形如 …/releases/' + code + '/… 的地址再发。'
      if (urlCode !== code) return '序号与下载地址对不上：地址里是 /releases/' + urlCode + '/，填的序号是 ' + code + '，发布已拦住。请改对序号或地址再发。'
    }
    const minCodeText = (input.minCodeText ?? '').trim()
    if (!/^\d+$/.test(minCodeText)) return '最低可用序号必须是 0 到新版本序号之间的整数。'
    const minCode = Number(minCodeText)
    if (!Number.isSafeInteger(minCode) || minCode < 0 || minCode > code) return '最低可用序号必须是 0 到新版本序号之间的整数。'
    if ((input.updateNotes ?? '').length > 4000) return '更新说明不能超过 4000 个字符。'
    const shaText = normalizeSha256(input.apkSha256 ?? '')
    if (shaText && !isValidSha256(shaText)) return 'SHA-256 必须是 64 位十六进制字符（0–9、a–f），不填会在发布时按实测文件自动填入。'
    const sizeText = (input.fileSizeText ?? '').trim()
    if (sizeText) {
      if (!/^\d+$/.test(sizeText)) return '文件大小必须是大于 0 的整数（字节），不填会在发布时按实测自动填入。'
      const fileSize = Number(sizeText)
      if (!Number.isSafeInteger(fileSize) || fileSize <= 0) return '文件大小必须是大于 0 的整数（字节），不填会在发布时按实测自动填入。'
    }
    return null
  }

  /**
   * 拉取安装包并算出真实字节数与 SHA-256（小写十六进制）。
   * 拉不到、状态码不是 2xx、算不出摘要都抛错，调用方按“拦住不发”处理（fail closed）。
   */
  async function measureApkFile(url: string): Promise<{ size: number; sha256: string }> {
    const res = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' })
    if (!res.ok) throw new Error('下载地址返回 HTTP ' + res.status)
    const buf = await res.arrayBuffer()
    const digest = await crypto.subtle.digest('SHA-256', buf)
    const sha256 = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    return { size: buf.byteLength, sha256 }
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  /**
   * RPC 错误原文：PostgREST 返回的 message 就是数据库函数 raise 的原文
   * （如 new version code must be greater than the highest version ever
   * published (31)），连同错误码一起原样显示，不再统一映射成一句前端文案。
   */
  function rpcErrorText(e: unknown): string {
    if (e && typeof e === 'object') {
      const o = e as { message?: unknown; code?: unknown }
      const message = o.message ? String(o.message) : ''
      const code = o.code ? String(o.code) : ''
      if (message) return code ? message + '（错误码 ' + code + '）' : message
    }
    return errMsg(e)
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

  const vals = ref<Record<string, string>>({})
  const saved = ref<Record<string, string>>({})
  const releases = ref<NativeAppRelease[]>([])
  const loading = ref(true)
  const loadedOnce = ref(false)
  const loadErr = ref('')
  const historyErr = ref('')
  const msg = ref('')
  const busy = ref(false)

  const draftForce = computed(() => vals.value.native_app_force_update === 'true')
  const savedCode = computed(() => Number(saved.value.native_app_version_code || 0) || 0)
  /** 历史最高序号：线上镜像值与发布历史最大值取大者（回滚降回去后，下次发版仍须比它大）。 */
  const maxPublishedCode = computed(() => {
    const fromHistory = releases.value.reduce((m, r) => Math.max(m, r.version_code || 0), 0)
    return Math.max(savedCode.value, fromHistory)
  })

  /** 可回滚的目标：只列序号比当前线上序号低的历史版本，高的点它等于把坏版请回来，后端也会拦。 */
  const rollbackCandidates = computed(() => releases.value.filter((r) => r.version_code < savedCode.value))
  const savedUrl = computed(() => (saved.value.native_app_apk_url ?? '').trim())
  const savedSha = computed(() => (saved.value.native_app_sha256 ?? '').trim())
  const savedSize = computed(() => Number(saved.value.native_app_file_size || 0) || 0)

  /** 把下载地址里的 /releases/<数字>/ 换成指定序号；没有这一段或已是该序号就不动。 */
  function syncApkUrlCode(code: number): void {
    const url = (vals.value.native_app_apk_url ?? '').trim()
    if (!/\/releases\/\d+\//.test(url)) return
    const next = url.replace(/\/releases\/\d+\//, '/releases/' + code + '/')
    if (next === url) return
    vals.value = { ...vals.value, native_app_apk_url: next }
  }

  /**
   * 序号自动补齐（2026-12-20）：下一个可用序号 = 历史最高 + 1，历史最高与后端
   * 同一口径（线上镜像值与发布历史最大值取大者）；下载地址里的数字跟着走。
   * 只在发布历史成功读到时调用——历史读不到时不知道真正的历史最高，不瞎猜。
   */
  function autofillNextRelease(): void {
    const next = maxPublishedCode.value + 1
    vals.value = { ...vals.value, native_app_version_code: String(next) }
    syncApkUrlCode(next)
  }

  // 改序号就同步改下载地址里的 /releases/<数字>/，其余部分不动；地址里没有这一段就不动。
  // （watch 是自动导入的 vue API，与本页 ref/computed/onMounted 同款。）
  watch(
    () => vals.value.native_app_version_code,
    (codeText) => {
      const code = Number((codeText ?? '').trim())
      if (!Number.isSafeInteger(code) || code <= 0) return
      syncApkUrlCode(code)
    }
  )

  async function load(): Promise<void> {
    loading.value = true
    loadErr.value = ''
    historyErr.value = ''
    try {
      const { data, error } = await supabase
        .from('site_settings')
        .select('key, value')
        .in('key', [...NATIVE_APP_SETTINGS_KEYS])
      if (error) throw error
      const o: Record<string, string> = {}
      ;((data ?? []) as Array<{ key: string; value: string }>).forEach((x) => {
        o[x.key] = x.value
      })
      // 2026-12-20 根因修：vals 与 saved 必须是两个独立对象。之前两处指向同一个
      // 对象 o，用户在表单里改序号会同步改掉 saved，导致 savedCode / maxPublishedCode
      // 被草稿值抬高，校验拿填的序号跟它自己比——填 32，历史最高就变成 32，
      // 32 <= 32，任何序号都被拦住（复现见 NATIVE_APP_PUBLISH_AUTOFILL_CHANGELOG）。
      vals.value = { ...o }
      saved.value = o
      const { data: history, error: historyError } = await (supabase as any).rpc(
        'admin_list_native_app_releases'
      )
      if (historyError) {
        // 旧站是静默忽略历史错误；这里如实提示一行，不编造历史。
        historyErr.value = '发布历史读取失败：' + errMsg(historyError)
        releases.value = []
        // 历史读不到就不知道真正的历史最高，不瞎猜下一个序号：序号留空，
        // 等用户手动填，校验与后端都会按真实值拦住（fail closed）。
        vals.value = { ...vals.value, native_app_version_code: '' }
        msg.value = '发布历史读取失败，无法算出下一个可用序号，请点“刷新”重试，或手动填写比历史最高更大的序号。'
      } else {
        releases.value = Array.isArray(history) ? (history as NativeAppRelease[]) : []
        // 序号自动补齐：下一个可用序号 = 历史最高 + 1，并同步下载地址里的数字。
        autofillNextRelease()
      }
    } catch (error) {
      loadErr.value = '原生版状态读取失败：' + errMsg(error)
    } finally {
      loading.value = false
      loadedOnce.value = true
    }
  }

  // 回滚：直接调 admin_rollback_native_app_release()，线上序号降回该版本的
  // 号，不再抬高序号发旧包。历史记录本身不删除，历史里会多一行记录这次回滚。
  async function rollbackTo(release: NativeAppRelease): Promise<void> {
    const currentCode = savedCode.value
    try {
      await ElMessageBox.confirm(
        '回滚后线上序号会从 #' + currentCode + ' 直接降回 #' + release.version_code +
        '（' + release.version_name + '），版本号、安装包地址、更新说明、强制策略、SHA-256、文件大小都回到该版本。' +
        '已升到坏版的设备会留在那一版，等下次发版（序号比历史最高还大）再升上来。确定回滚？',
        '确认回滚到 #' + release.version_code,
        { confirmButtonText: '确认回滚', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    busy.value = true
    try {
      const { error } = await (supabase as any).rpc('admin_rollback_native_app_release', {
        p_release_id: release.id
      })
      if (error) throw error
      await logAdminAction('native_app_rollback', {
        version_name: release.version_name,
        version_code: release.version_code,
        rolled_back_from: currentCode
      }).catch(() => undefined)
      msg.value =
        '已回滚：线上序号从 #' + currentCode + ' 降回 #' + release.version_code +
        '（' + release.version_name + '）。已升到坏版的设备会留在那一版，等下次发版（序号比历史最高还大）再升上来。'
      ElMessage.success(msg.value)
      await load()
    } catch (error) {
      msg.value = '回滚失败：' + errMsg(error)
      ElMessage.error(msg.value)
    } finally {
      busy.value = false
    }
  }

  async function toggleForce(): Promise<void> {
    const next = draftForce.value ? 'false' : 'true'
    if (next === 'true') {
      try {
        await ElMessageBox.confirm(
          '开启强制更新后，所有旧版原生 App 一打开就被更新框挡住，只能更新、不能忽略。确定开启？',
          '确认开启强制更新',
          { confirmButtonText: '确认开启', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    }
    vals.value = { ...vals.value, native_app_force_update: next }
  }

  async function publishRelease(): Promise<void> {
    const maxCode = maxPublishedCode.value
    const formError = validateNativeReleaseForm(
      {
        versionName: vals.value.native_app_version_name ?? '',
        versionCodeText: vals.value.native_app_version_code ?? '',
        apkUrl: vals.value.native_app_apk_url ?? '',
        updateNotes: vals.value.native_app_update_notes ?? '',
        forceUpdate: vals.value.native_app_force_update === 'true',
        minCodeText: vals.value.native_app_min_code ?? '',
        apkSha256: vals.value.native_app_sha256 ?? '',
        fileSizeText: vals.value.native_app_file_size ?? ''
      },
      maxCode,
      releases.value.map((r) => r.apk_url)
    )
    if (formError) {
      msg.value = formError
      ElMessage.error(formError)
      return
    }
    const name = (vals.value.native_app_version_name ?? '').trim()
    const code = Number((vals.value.native_app_version_code ?? '').trim())
    const url = (vals.value.native_app_apk_url ?? '').trim()
    const notes = vals.value.native_app_update_notes ?? ''
    const minCode = Number((vals.value.native_app_min_code ?? '').trim())
    const typedSha = normalizeSha256(vals.value.native_app_sha256 ?? '')
    const typedSizeText = (vals.value.native_app_file_size ?? '').trim()

    // 发布前核对（2026-12-19 晚事故后加，任一项不对就拦住、不调发布接口）：
    // (a) 序号-地址核对已在 validateNativeReleaseForm 里做过（回滚感知：全新地址才
    //     要求地址里的 /releases/<数字>/ 等于序号，历史里出现过的旧地址放行）；
    // (b) 拉取该地址的安装包实测：SHA-256 与大小填了就逐项比对，填错拦住；
    //     没填就用实测值自动填上再发，保证发出去的永远是真实值；文件拉不到也拦住。
    let measured: { size: number; sha256: string }
    try {
      measured = await measureApkFile(url)
    } catch (error) {
      const e = '发布已拦住：下载地址拉不到安装包（' + errMsg(error) + '），没法核对大小与 SHA-256。请确认地址与文件已放好再发。'
      msg.value = e
      ElMessage.error(e)
      return
    }
    let sha256 = typedSha
    let fileSize = typedSizeText ? Number(typedSizeText) : 0
    const autoFilled: string[] = []
    if (typedSha) {
      if (typedSha !== measured.sha256) {
        const e = '发布已拦住：SHA-256 对不上——填的是 ' + typedSha + '，实测文件是 ' + measured.sha256 + '。请按实测值改对再发。'
        msg.value = e
        ElMessage.error(e)
        return
      }
    } else {
      sha256 = measured.sha256
      autoFilled.push('SHA-256')
    }
    if (typedSizeText) {
      if (fileSize !== measured.size) {
        const e = '发布已拦住：文件大小对不上——填的是 ' + fileSize + ' 字节，实测文件是 ' + measured.size + ' 字节。请按实测值改对再发。'
        msg.value = e
        ElMessage.error(e)
        return
      }
    } else {
      fileSize = measured.size
      autoFilled.push('文件大小')
    }
    // 把自动填入的值写回表单，让用户看到这次实际发出去的是什么。
    if (autoFilled.length > 0) {
      vals.value = { ...vals.value, native_app_sha256: sha256, native_app_file_size: String(fileSize) }
    }
    busy.value = true
    try {
      const { error } = await (supabase as any).rpc('admin_publish_native_app_release', {
        p_version_name: name,
        p_version_code: code,
        p_apk_url: url,
        p_update_notes: notes,
        p_force_update: vals.value.native_app_force_update === 'true',
        p_min_code: minCode,
        p_apk_sha256: sha256,
        p_file_size_bytes: fileSize
      })
      if (error) throw error
      await logAdminAction('native_app_publish', {
        version_name: name,
        version_code: code,
        apk_url: url,
        force_update: vals.value.native_app_force_update === 'true',
        min_code: minCode
      }).catch(() => undefined)
      msg.value =
        '已发布原生版 ' + name + '，原生 App 下次启动或切回前台时会检查更新。' +
        (autoFilled.length > 0 ? '（' + autoFilled.join('、') + '未填，已按实测文件自动填入。）' : '')
      ElMessage.success(msg.value)
      await load()
    } catch (error) {
      // 后端拒绝时把后端返回的真实原因原样显示（PostgREST 的 message 就是函数里
      // raise 的原文），不要再统一映射成“必须大于历史最高序号”那一句。
      msg.value = '原生版发布失败：' + rpcErrorText(error)
      ElMessage.error(msg.value)
    } finally {
      busy.value = false
    }
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .detail-list {
    margin: 0;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) 0;
    font-size: 13px;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .detail-row span:first-child {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .detail-row span:last-child {
    text-align: right;
    overflow-wrap: anywhere;
  }

  .empty-note {
    margin: var(--deai-space-1) 0 0;
    font-size: 12.5px;
    line-height: 1.7;
    color: var(--el-text-color-secondary);
  }

  .field {
    margin-top: var(--deai-space-2);
  }

  .field label {
    display: block;
    font-size: 13px;
    font-weight: 700;
    margin-bottom: var(--deai-space-1);
  }

  .row-actions {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .history-row {
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .history-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--deai-space-1);
  }

  .history-url,
  .history-sha {
    overflow-wrap: anywhere;
    margin-top: 2px;
  }

  .history-sha {
    font-family: monospace;
    font-size: 11.5px;
  }

  .history-notes {
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    margin-top: 2px;
  }

  .rollback-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .rollback-text {
    min-width: 0;
  }

  .steps {
    font-size: 13.5px;
    line-height: 1.9;
    margin-top: var(--deai-space-1);
  }
</style>
