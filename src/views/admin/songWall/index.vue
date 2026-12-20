<template>
  <div class="admin-songwall-page">
    <!-- 统计卡：点卡切换筛选（口径与旧站 AdminSongWall.tsx 一致） -->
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
          <h3 class="text-base font-bold">歌声墙审核</h3>
          <p class="text-xs text-g-500 mt-1">投稿默认匿名并立即公开；管理员可在这里试听、隐藏或拒绝不合规作品。</p>
        </div>
        <span class="text-sm text-g-500">共 {{ rows.length }} 条</span>
      </div>
      <ElInput v-model="query" placeholder="搜索标题、描述或投稿账号 ID" clearable class="mb-4" style="width: 100%" />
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
      </div>
      <p class="text-xs text-g-500">当前显示 {{ shown.length }} 条 · 已加载最近 200 条</p>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <!-- wo55-335：批量栏，只对当前筛选下的待审核行生效 -->
    <div v-if="pendingShown.length > 0" class="batch-bar">
      <span>已选 {{ selectedPending.length }} / {{ pendingShown.length }} 条待审核</span>
      <ElButton size="small" type="primary" :disabled="selectedPending.length === 0 || batchBusy || !!busy" @click="() => void batchSetStatus('published')">
        批量通过选中歌声
      </ElButton>
      <ElButton size="small" :disabled="selectedPending.length === 0 || batchBusy || !!busy" @click="() => void batchSetStatus('hidden')">
        批量隐藏选中歌声
      </ElButton>
      <ElButton
        size="small"
        :disabled="batchBusy || selectedPending.length === pendingShown.length"
        @click="selectedIds = new Set(pendingShown.map((s) => s.id))"
      >
        全选待审核
      </ElButton>
      <ElButton v-if="selectedPending.length > 0" size="small" @click="selectedIds = new Set()">取消选择</ElButton>
    </div>

    <p v-if="loading && rows.length === 0" class="text-sm text-g-500">正在加载歌声投稿…</p>
    <p v-else-if="shown.length === 0" class="art-card deai-card p-4 text-sm text-g-500">这个分类暂时没有投稿。</p>

    <div v-else class="song-list">
      <article v-for="song in shown" :key="song.id" class="art-card deai-card p-4 song-card">
        <div class="song-media">
          <div class="song-title-row">
            <b class="song-title">{{ song.title || '（无标题）' }}</b>
            <ElTag :type="statusTag(song.status)">{{ statusLabel[song.status] || song.status }}</ElTag>
          </div>
          <div class="song-wave">
            <audio v-if="audioUrls[song.id]" controls preload="none" :src="audioUrls[song.id]" style="width: 100%" />
            <p v-else class="text-xs text-g-500">音频加载中或暂无音频文件。</p>
          </div>
          <p class="text-xs text-g-500">投稿于 {{ formatTime(song.created_at) }}</p>
        </div>
        <div class="song-meta">
          <p v-if="song.description" class="song-desc">{{ song.description }}</p>
          <p class="text-xs text-g-500">投稿账号：{{ song.author_id }}</p>
          <div class="row-actions">
            <!-- wo55-335：仅待审核行可勾选进批量 -->
            <ElCheckbox
              v-if="song.status === 'pending'"
              :model-value="selectedIds.has(song.id)"
              :disabled="!!busy || batchBusy"
              @change="() => toggleSelect(song.id)"
            >
              选择
            </ElCheckbox>
            <ElButton v-if="song.status !== 'published'" size="small" type="primary" :disabled="busy === song.id" @click="() => void setStatus(song, 'published')">
              审核通过
            </ElButton>
            <ElButton v-if="song.status !== 'hidden'" size="small" :disabled="busy === song.id" @click="() => void setStatus(song, 'hidden')">
              隐藏
            </ElButton>
            <ElButton v-if="song.status !== 'rejected'" size="small" type="danger" :disabled="busy === song.id" @click="() => void setStatus(song, 'rejected')">
              拒绝
            </ElButton>
            <ElButton v-if="song.status !== 'pending'" size="small" :disabled="busy === song.id" @click="() => void setStatus(song, 'pending')">
              退回待审核
            </ElButton>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { getSignedUrl } from '@/utils/media'
  import { ElMessage } from 'element-plus'

  interface SongRow {
    id: string
    author_id: string
    title: string | null
    description: string | null
    audio_path: string | null
    status: string
    created_at: string
  }

  const statusLabel: Record<string, string> = { published: '已发布', pending: '待审核', hidden: '已隐藏', rejected: '未通过' }
  const FILTER_DEFS = [
    { value: 'pending', label: '待审核' },
    { value: 'published', label: '已发布' },
    { value: 'hidden', label: '已隐藏' },
    { value: 'rejected', label: '未通过' },
    { value: 'all', label: '全部' }
  ] as const
  const filterOptions = computed(() =>
    FILTER_DEFS.map(({ value, label }) => ({
      value,
      label: `${label} ${value === 'all' ? rows.value.length : counts.value[value as keyof typeof counts.value]}`
    }))
  )

  const rows = ref<SongRow[]>([])
  const filter = ref('published')
  const busy = ref<string | null>(null)
  // wo55-335：批量审核勾选（只对当前筛选下的待审核行生效），照表白墙批量逻辑
  const selectedIds = ref<Set<string>>(new Set())
  const batchBusy = ref(false)
  const query = ref('')
  const audioUrls = ref<Record<string, string>>({})
  const loading = ref(true)
  const msg = ref('')

  const counts = computed(() => ({
    pending: rows.value.filter((r) => r.status === 'pending').length,
    published: rows.value.filter((r) => r.status === 'published').length,
    hidden: rows.value.filter((r) => r.status === 'hidden').length,
    rejected: rows.value.filter((r) => r.status === 'rejected').length
  }))

  const shown = computed(() => {
    const byStatus = filter.value === 'all' ? rows.value : rows.value.filter((r) => r.status === filter.value)
    const q = query.value.trim().toLocaleLowerCase()
    if (!q) return byStatus
    return byStatus.filter((r) =>
      [r.title, r.description, r.author_id].filter(Boolean).join(' ').toLocaleLowerCase().includes(q)
    )
  })

  // wo55-335：当前筛选下的待审核行及其勾选，只筛已加载最近 200 条
  const pendingShown = computed(() => shown.value.filter((r) => r.status === 'pending'))
  const selectedPending = computed(() => pendingShown.value.filter((r) => selectedIds.value.has(r.id)))

  watch(filter, () => {
    selectedIds.value = new Set()
  })

  function statusTag(status: string): 'success' | 'warning' | 'info' | 'danger' {
    return status === 'published' ? 'success' : status === 'pending' ? 'warning' : status === 'rejected' ? 'danger' : 'info'
  }
  function formatTime(s: string) {
    return new Date(s).toLocaleString()
  }
  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load() {
    loading.value = true
    const { data, error } = await supabase
      .from('song_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    loading.value = false
    if (error) {
      msg.value = '歌声墙管理不可用：请检查管理员数据库权限。'
      return
    }
    rows.value = (data ?? []) as SongRow[]
    // 音频在私有 bucket song-audio 里，逐条取签名 URL（旧站 useSignedUrl 同口径）。
    const urls: Record<string, string> = {}
    await Promise.all(
      rows.value.map(async (song) => {
        const url = await getSignedUrl('song-audio', song.audio_path)
        if (url) urls[song.id] = url
      })
    )
    audioUrls.value = urls
  }

  // wo55-335：单条与批量共用同一条 song_posts update 逻辑
  async function updateSongStatus(song: SongRow, status: string): Promise<boolean> {
    const { error } = await supabase
      .from('song_posts')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', song.id)
    return !error
  }

  async function setStatus(song: SongRow, status: string) {
    busy.value = song.id
    msg.value = ''
    const ok = await updateSongStatus(song, status)
    busy.value = null
    if (!ok) {
      msg.value = '更新失败，请检查管理员权限与数据库迁移。'
      return
    }
    await logAdminAction('song_wall_status', { id: song.id, status })
    ElMessage.success('歌声投稿状态已更新。')
    await load()
  }

  function toggleSelect(id: string) {
    const next = new Set(selectedIds.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    selectedIds.value = next
  }

  // wo55-335：逐条调 update 逻辑，汇总成功/失败数；只改状态、不删数据
  async function batchSetStatus(status: string) {
    if (batchBusy.value || selectedPending.value.length === 0) return
    batchBusy.value = true
    msg.value = ''
    let okCount = 0
    let failCount = 0
    for (const song of selectedPending.value) {
      if (await updateSongStatus(song, status)) {
        okCount++
        await logAdminAction('song_wall_status', { id: song.id, status, batch: true })
      } else failCount++
    }
    batchBusy.value = false
    selectedIds.value = new Set()
    ElMessage.success(`批量${statusLabel[status] || status}完成：成功 ${okCount} 条${failCount ? `，失败 ${failCount} 条` : ''}。`)
    await load()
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

  .song-list {
    display: grid;
    gap: var(--deai-space-1);
  }

  .song-card {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  @media (max-width: 700px) {
    .song-card {
      grid-template-columns: 1fr;
    }
  }

  .song-title-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: baseline;
    font-size: 13px;
  }

  .song-title {
    overflow-wrap: anywhere;
  }

  .song-wave {
    margin-top: 8px;
  }

  .song-desc {
    margin: 0;
    font-size: 13px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .row-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: 8px;
  }
</style>
