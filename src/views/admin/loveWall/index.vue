<template>
  <div class="admin-lovewall-page">
    <!-- 统计卡：点卡切换筛选（口径与旧站 AdminLoveWall.tsx 一致） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="filter = 'pending'">
        <div class="stat-value">{{ counts.pending }}</div>
        <div class="stat-label">待审核</div>
        <div class="stat-hint">点卡切换到待审核</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'published'">
        <div class="stat-value">{{ counts.published }}</div>
        <div class="stat-label">已发布</div>
        <div class="stat-hint">点卡切换到已发布</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'hidden'">
        <div class="stat-value">{{ counts.hidden }}</div>
        <div class="stat-label">已隐藏</div>
        <div class="stat-hint">点卡切换到已隐藏</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'rejected'">
        <div class="stat-value">{{ counts.rejected }}</div>
        <div class="stat-label">未通过</div>
        <div class="stat-hint">点卡切换到未通过</div>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">表白墙管理</h3>
          <p class="text-xs text-g-500 mt-1">
            匿名只对普通用户隐藏身份。管理员可按授权查看投稿账号，用于审核和处理举报；请勿向无关人员泄露身份信息。
          </p>
        </div>
        <div style="display: flex; gap: var(--deai-space-1); flex-wrap: wrap">
          <!-- wo55-336：导出当前筛选/搜索后的可见记录 -->
          <ElButton size="small" :disabled="loading || shown.length === 0" @click="exportLoveCsv">
            导出 CSV（{{ shown.length }} 条）
          </ElButton>
          <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
        </div>
      </div>
      <ElInput
        v-model="query"
        placeholder="搜索内容、收件人、用户名或账号 ID"
        clearable
        class="mb-4"
        style="width: 100%"
      />
      <div class="toolbar">
        <ElButton
          v-for="opt in filterOptions"
          :key="opt.value"
          :type="filter === opt.value ? 'primary' : 'default'"
          size="small"
          @click="filter = opt.value"
        >
          {{ opt.label }}
        </ElButton>
        <!-- wo55-337：只看匿名投稿开关，与状态筛选/关键词搜索叠加 -->
        <ElCheckbox v-model="onlyAnonymous">只看匿名投稿</ElCheckbox>
      </div>
      <p class="text-xs text-g-500">当前显示 {{ shown.length }} 条 · 最多读取最近 500 条</p>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <p v-if="loading && rows.length === 0" class="text-sm text-g-500">正在加载表白投稿…</p>
    <p v-else-if="shown.length === 0" class="art-card deai-card p-4 text-sm text-g-500">没有符合条件的投稿。</p>

    <div v-else class="art-card deai-card p-4">
      <div v-if="pendingShown.length > 0" class="batch-bar">
        <span>已选 {{ selectedPending.length }} / {{ pendingShown.length }} 条待审核</span>
        <ElButton size="small" :disabled="selectedPending.length === 0 || batchBusy || !!busy" @click="() => void batchSetStatus('published')">
          批量通过
        </ElButton>
        <ElButton size="small" :disabled="selectedPending.length === 0 || batchBusy || !!busy" @click="() => void batchSetStatus('hidden')">
          批量隐藏
        </ElButton>
        <ElButton
          size="small"
          :disabled="batchBusy || selectedPending.length === pendingShown.length"
          @click="selectedIds = new Set(pendingShown.map((p) => p.id))"
        >
          全选待审核
        </ElButton>
        <ElButton v-if="selectedPending.length > 0" size="small" @click="selectedIds = new Set()">取消选择</ElButton>
      </div>

      <article v-for="p in shown" :key="p.id" class="post-item">
        <div class="post-meta">
          <ElTag>{{ p.category || '未分类' }}</ElTag>
          <ElTag :type="statusTag(p.status)">{{ statusLabel[p.status] || p.status || '未知状态' }}</ElTag>
          <ElTag type="info">{{ p.is_anonymous ? '匿名投稿' : '署名投稿' }}</ElTag>
          <span class="post-time">{{ formatTime(p.created_at) }}</span>
        </div>
        <div class="post-body">{{ p.content }}</div>
        <div class="post-meta">
          <ElTag :type="checkPost(p).tooLong ? 'danger' : 'info'">
            正文 {{ checkPost(p).len }} 字{{ checkPost(p).tooLong ? '（超长）' : '' }}
          </ElTag>
          <ElTag :type="checkPost(p).hasLink ? 'warning' : 'info'">
            {{ checkPost(p).hasLink ? '含链接，请核对' : '无链接' }}
          </ElTag>
          <ElTag type="info">状态：{{ statusLabel[p.status] || p.status || '未知状态' }}</ElTag>
        </div>
        <div v-if="(mediaByPost[p.id] || []).length > 0" class="media-grid">
          <template v-for="m in mediaByPost[p.id] || []" :key="m.id">
            <a v-if="m.kind === 'image' && m.url" :href="m.url" target="_blank" rel="noreferrer">
              <img :src="m.url" alt="" loading="lazy" />
            </a>
            <video v-else-if="m.url" :src="m.url" controls playsinline preload="metadata" />
          </template>
        </div>
        <el-collapse class="mt-2">
          <el-collapse-item title="查看投稿者身份与记录">
            <div class="detail-list">
              <div class="detail-row"><span>投稿者</span><span>{{ authorLabel(p) }}</span></div>
              <div class="detail-row"><span>用户名</span><span>{{ profiles[p.author_id]?.username || '未设置' }}</span></div>
              <div class="detail-row"><span>账号 ID</span><span>{{ p.author_id || '未知' }}</span></div>
              <div class="detail-row"><span>接收对象</span><span>{{ p.recipient_name || '未填写' }}</span></div>
              <div class="detail-row"><span>投稿编号</span><span>{{ p.id }}</span></div>
            </div>
          </el-collapse-item>
        </el-collapse>
        <div class="row-actions mt-4">
          <label v-if="p.status === 'pending'" class="select-label">
            <input type="checkbox" :checked="selectedIds.has(p.id)" :disabled="!!busy || batchBusy" @change="toggleSelect(p.id)" />
            选择
          </label>
          <ElButton v-if="p.status !== 'published'" size="small" type="primary" :disabled="busy === p.id || !!busy" @click="() => void setStatus(p, 'published')">
            审核通过并发布
          </ElButton>
          <ElButton v-if="p.status !== 'hidden'" size="small" :disabled="busy === p.id || !!busy" @click="() => void setStatus(p, 'hidden')">
            隐藏内容
          </ElButton>
          <ElButton v-if="p.status !== 'rejected'" size="small" type="danger" :disabled="busy === p.id || !!busy" @click="() => void setStatus(p, 'rejected')">
            拒绝投稿
          </ElButton>
          <ElButton v-if="p.status !== 'pending'" size="small" :disabled="busy === p.id || !!busy" @click="() => void setStatus(p, 'pending')">
            退回待审核
          </ElButton>
        </div>
        <p v-if="busy === p.id" class="text-xs text-g-500 mt-2">正在保存更改…</p>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { getSignedUrls } from '@/utils/media'
  import { ElMessage } from 'element-plus'

  interface LoveWallPost {
    id: string
    author_id: string
    content: string | null
    recipient_name: string | null
    category: string | null
    status: string
    is_anonymous: boolean
    created_at: string
    updated_at?: string | null
  }
  interface ProfileLite {
    id: string
    username: string | null
    display_name: string | null
    real_name: string | null
  }
  interface LoveMedia {
    id: string
    path: string
    kind: string
    url?: string
  }

  const FILTERS = [
    ['pending', '待审核'],
    ['published', '已发布'],
    ['hidden', '已隐藏'],
    ['rejected', '未通过'],
    ['all', '全部']
  ] as const
  const statusLabel: Record<string, string> = { pending: '待审核', published: '已发布', hidden: '已隐藏', rejected: '未通过' }

  const rows = ref<LoveWallPost[]>([])
  const profiles = ref<Record<string, ProfileLite>>({})
  const filter = ref<string>('pending')
  const query = ref('')
  // wo55-337：只看匿名投稿开关，与状态筛选/关键词搜索叠加
  const onlyAnonymous = ref(false)
  const busy = ref<string | null>(null)
  const selectedIds = ref<Set<string>>(new Set())
  const batchBusy = ref(false)
  const mediaByPost = ref<Record<string, LoveMedia[]>>({})
  const loading = ref(true)
  const msg = ref('')

  const filterOptions = computed(() =>
    FILTERS.map(([value, label]) => ({ value, label: `${label} ${counts.value[value as keyof typeof counts.value]}` }))
  )

  const counts = computed(() => ({
    pending: rows.value.filter((p) => p.status === 'pending').length,
    published: rows.value.filter((p) => p.status === 'published').length,
    hidden: rows.value.filter((p) => p.status === 'hidden').length,
    rejected: rows.value.filter((p) => p.status === 'rejected').length,
    all: rows.value.length
  }))

  const shown = computed(() => {
    const q = query.value.trim().toLocaleLowerCase()
    return rows.value.filter((p) => {
      if (filter.value !== 'all' && p.status !== filter.value) return false
      // wo55-337：只看匿名投稿时再按 is_anonymous 筛一层
      if (onlyAnonymous.value && !p.is_anonymous) return false
      if (!q) return true
      const profile = profiles.value[p.author_id]
      const haystack = [p.content, p.recipient_name, p.category, p.author_id, profile?.display_name, profile?.real_name, profile?.username]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase()
      return haystack.includes(q)
    })
  })
  const pendingShown = computed(() => shown.value.filter((p) => p.status === 'pending'))
  const selectedPending = computed(() => pendingShown.value.filter((p) => selectedIds.value.has(p.id)))

  watch(filter, () => {
    selectedIds.value = new Set()
  })

  function statusTag(status: string): 'warning' | 'success' | 'info' | 'danger' {
    return status === 'pending' ? 'warning' : status === 'published' ? 'success' : status === 'rejected' ? 'danger' : 'info'
  }
  function formatTime(s: string) {
    return new Date(s).toLocaleString()
  }
  function authorLabel(p: LoveWallPost) {
    const profile = profiles.value[p.author_id]
    return profile?.display_name || profile?.real_name || profile?.username || '未找到对应资料'
  }
  function checkPost(p: LoveWallPost) {
    const len = (p.content || '').length
    const hasLink = /https?:\/\/|www\./i.test(p.content || '')
    return { len, hasLink, tooLong: len > 500 }
  }
  function toggleSelect(id: string) {
    const next = new Set(selectedIds.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    selectedIds.value = next
  }
  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load(quiet = false) {
    if (!quiet) loading.value = true
    const { data, error } = await supabase
      .from('love_wall_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500)
    if (error) {
      msg.value = '表白墙管理暂不可用：请检查管理员数据库权限。'
      if (!quiet) loading.value = false
      return
    }
    const nextRows = (data ?? []) as LoveWallPost[]
    rows.value = nextRows
    if (nextRows.length) {
      const { data: mrows } = await supabase.rpc('love_wall_media_for_posts', { p_post_ids: nextRows.map((x) => x.id) })
      const mlist = ((mrows ?? []) as { id: string; post_id: string; path: string | null; kind: string }[]).filter(
        (row): row is { id: string; post_id: string; path: string; kind: string } =>
          typeof row.path === 'string' && row.path.length > 0
      )
      if (mlist.length) {
        const signed = await getSignedUrls('media', mlist.map((m) => m.path)).catch(() => ({} as Record<string, string>))
        const grouped: Record<string, LoveMedia[]> = {}
        mlist.forEach((m) => {
          ;(grouped[m.post_id] = grouped[m.post_id] || []).push({ id: m.id, path: m.path, kind: m.kind, url: signed[m.path] })
        })
        mediaByPost.value = grouped
      } else mediaByPost.value = {}
    } else mediaByPost.value = {}
    const ids = [...new Set(nextRows.map((p) => p.author_id).filter(Boolean))]
    if (ids.length) {
      const { data: people, error: peopleError } = await supabase
        .from('profiles')
        .select('id,username,display_name,real_name')
        .in('id', ids)
      if (!peopleError) {
        profiles.value = Object.fromEntries(((people || []) as ProfileLite[]).map((p) => [p.id, p]))
      }
    } else profiles.value = {}
    if (!quiet) loading.value = false
  }

  // wo55-336：导出当前筛选/搜索后的可见记录（最多 500 条）。列：内容、
  // 收件人、分类、作者、状态、时间；匿名作者留空。转义与下载写法复用
  // 通知中心 exportNoticesCsv 的 csvCell + BOM + Blob 惯例。
  function exportLoveCsv() {
    if (!shown.value.length) {
      ElMessage.info('当前筛选下没有可导出的表白记录。')
      return
    }
    const csvCell = (v: string) => '"' + v.replace(/"/g, '""') + '"'
    const lines = [
      ['内容', '收件人', '分类', '作者', '状态', '时间'].map(csvCell).join(','),
      ...shown.value.map((p) =>
        [
          p.content ?? '',
          p.recipient_name ?? '',
          p.category ?? '',
          p.is_anonymous ? '' : authorLabel(p),
          statusLabel[p.status] || p.status || '',
          p.created_at ? formatTime(p.created_at) : ''
        ]
          .map(csvCell)
          .join(',')
      )
    ]
    const stamp = new Date().toISOString().slice(0, 10)
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '表白墙记录-' + stamp + '.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success('已导出当前筛选的 ' + shown.value.length + ' 条表白记录为 CSV。')
  }

  async function updatePostStatus(p: LoveWallPost, status: string): Promise<boolean> {
    const { error } = await supabase
      .from('love_wall_posts')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', p.id)
    return !error
  }

  async function setStatus(p: LoveWallPost, status: string) {
    if (busy.value) return
    busy.value = p.id
    msg.value = ''
    const ok = await updatePostStatus(p, status)
    busy.value = null
    if (!ok) {
      msg.value = '处理失败：请检查管理员权限、数据库策略后重试。'
      return
    }
    await logAdminAction('love_wall_status', { id: p.id, status })
    ElMessage.success(`已将表白投稿设为「${statusLabel[status] || status}」。`)
    await load(true)
  }

  async function batchSetStatus(status: string) {
    if (batchBusy.value || selectedPending.value.length === 0) return
    batchBusy.value = true
    msg.value = ''
    let okCount = 0
    let failCount = 0
    for (const p of selectedPending.value) {
      if (await updatePostStatus(p, status)) {
        okCount++
        await logAdminAction('love_wall_status', { id: p.id, status, batch: true })
      } else failCount++
    }
    batchBusy.value = false
    selectedIds.value = new Set()
    ElMessage.success(`批量${statusLabel[status] || status}完成：成功 ${okCount} 条${failCount ? `，失败 ${failCount} 条` : ''}。`)
    await load(true)
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-bottom: 16px;
  }

  @media (max-width: 900px) {
    .stat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .stat-card {
    padding: 16px;
    cursor: pointer;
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

  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 8px;
  }

  .batch-bar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    padding: var(--deai-space-1) var(--deai-space-2);
    margin-bottom: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
    font-size: 13px;
  }

  .post-item {
    padding: 16px 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .post-item:first-child {
    border-top: none;
    padding-top: 4px;
  }

  .post-meta {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .post-time {
    margin-left: auto;
    color: var(--el-text-color-secondary);
    font-size: 11px;
  }

  .post-body {
    margin-top: 8px;
    font-size: 14px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .media-grid {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: 8px;
  }

  .media-grid img {
    width: 74px;
    height: 74px;
    object-fit: cover;
    border-radius: 10px;
  }

  .media-grid video {
    max-width: 100%;
    border-radius: 10px;
  }

  .detail-list {
    display: flex;
    flex-direction: column;
    gap: var(--deai-space-1);
    font-size: 13px;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
  }

  .detail-row span:first-child {
    color: var(--el-text-color-secondary);
  }

  .row-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .select-label {
    display: inline-flex;
    align-items: center;
    gap: var(--deai-space-1);
    font-size: 12px;
    color: var(--el-text-color-secondary);
    cursor: pointer;
  }
</style>
