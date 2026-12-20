<template>
  <div class="admin-musicdl-page">
    <!-- 状态统计卡：点卡切换筛选（口径与旧站 AdminMusicDownloads.tsx 一致：服务端 exact 计数） -->
    <div class="stat-grid">
      <div
        v-for="opt in statusOptions"
        :key="opt.value"
        class="art-card deai-card stat-card"
        :class="{ 'is-active': filter === opt.value }"
        @click="changeFilter(opt.value)"
      >
        <div class="stat-value">{{ counts[opt.value] ?? 0 }}</div>
        <div class="stat-label">{{ opt.label }}</div>
        <div class="stat-hint">点卡切换到{{ opt.label }}</div>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">音乐下载记录</h3>
          <p class="text-xs text-g-500 mt-1">
            只读。记录来自「千栀音乐下载」下载页与 App：每次下载成功、失败、下不了都会记一条。服务端筛选分页，每页
            {{ PAGE_SIZE }} 条，共 {{ total }} 条。
          </p>
        </div>
        <ElButton size="small" :disabled="exporting" @click="() => void exportCsv()">
          {{ exporting ? '导出中…' : '导出 CSV' }}
        </ElButton>
      </div>

      <!-- 设备筛选 chips（wo55-274：device_label 分组，附条数；空或缺失归为「未知设备」） -->
      <div class="toolbar" role="group" aria-label="按设备筛选下载记录">
        <ElButton
          size="small"
          :type="deviceFilter === 'all' ? 'primary' : 'default'"
          @click="changeDevice('all')"
        >
          全部设备（{{ deviceAllCount }}）
        </ElButton>
        <ElButton
          v-for="key in deviceOptions"
          :key="key"
          size="small"
          :type="deviceFilter === key ? 'primary' : 'default'"
          @click="changeDevice(key)"
        >
          {{ key === UNKNOWN_DEVICE ? '未知设备' : key }}（{{ deviceCounts[key] ?? 0 }}）
        </ElButton>
      </div>

      <!-- 文件大小分档筛选 chips（wo55-279：file_size 单位字节；空值不进任何一档） -->
      <div class="toolbar" role="group" aria-label="按文件大小筛选下载记录">
        <ElButton
          v-for="opt in sizeOptions"
          :key="opt.value"
          size="small"
          :type="sizeFilter === opt.value ? 'primary' : 'default'"
          @click="changeSize(opt.value)"
        >
          {{ opt.label }}（{{ sizeCounts[opt.value] }}）
        </ElButton>
      </div>

      <p v-if="total > 1000" class="text-xs text-g-500">
        设备与文件大小分档条数均按当前筛选的前 1000 条统计；总数超过 1000 条时可能不完整。
      </p>

      <div class="filter-grid">
        <div>
          <div class="field-label">开始日期</div>
          <ElDatePicker
            v-model="dateFrom"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="开始日期"
            clearable
            style="width: 100%"
            @change="onDateChange"
          />
        </div>
        <div>
          <div class="field-label">结束日期</div>
          <ElDatePicker
            v-model="dateTo"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="结束日期"
            clearable
            style="width: 100%"
            @change="onDateChange"
          />
        </div>
        <div>
          <div class="field-label">成员名</div>
          <ElInput
            v-model="memberQuery"
            placeholder="输入成员名后点搜索"
            clearable
            @keyup.enter="applyMemberSearch"
          />
        </div>
        <div>
          <div class="field-label">歌名</div>
          <ElInput v-model="songQuery" placeholder="输入歌名后点搜索" clearable @keyup.enter="applySongSearch" />
        </div>
      </div>

      <div class="toolbar mt-4">
        <ElButton size="small" @click="applyMemberSearch">搜索成员</ElButton>
        <ElButton size="small" @click="applySongSearch">搜索歌名</ElButton>
        <ElButton size="small" plain @click="clearFilters">清除筛选</ElButton>
        <ElButton size="small" plain @click="() => void load()">刷新</ElButton>
        <ElButton size="small" plain :type="autoRefresh ? 'primary' : 'default'" @click="toggleAutoRefresh">
          {{ autoRefresh ? '自动刷新：开（30 秒）' : '自动刷新：关' }}
        </ElButton>
        <ElButton size="small" plain :title="'下载时间排序：切换下载记录按下载时间的排序（只改当前页展示顺序）'" @click="timeSortNewest = !timeSortNewest">
          下载时间 <ArtSvgIcon :icon="timeSortNewest ? 'ri:arrow-down-line' : 'ri:arrow-up-line'" class="deai-inline-icon" /> {{ timeSortNewest ? '最新在前' : '最早在前' }}
        </ElButton>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <p v-if="loading && rows.length === 0" class="text-sm text-g-500">正在读取…</p>
    <div v-else-if="rows.length === 0" class="art-card deai-card p-4 text-sm text-g-500">
      暂无符合条件的记录。有人在下载页点过下载后，这里会出现记录。
    </div>

    <div v-else class="art-card deai-card p-4">
      <ElTable :data="sortedRows" row-key="id" style="width: 100%">
        <ElTableColumn type="expand">
          <template #default="{ row }">
            <div class="detail-list">
              <div class="detail-row"><span>歌 ID</span><span>{{ row.song_id }}</span></div>
              <div class="detail-row"><span>大小</span><span>{{ fmtSize(row.file_size) }}</span></div>
              <div class="detail-row"><span>设备</span><span>{{ row.device_label || '—' }}</span></div>
              <div v-if="row.error" class="detail-row"><span>失败原因</span><span>{{ row.error }}</span></div>
            </div>
            <div class="text-xs text-g-500 mt-4 mb-1">原始记录（只读 JSON）</div>
            <pre class="raw-json">{{ JSON.stringify(row, null, 2) }}</pre>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="song_name" label="歌曲" min-width="180">
          <template #default="{ row }">
            <b>{{ row.song_name || '（未知歌名）' }}</b>
            <span v-if="row.artist" class="text-xs text-g-500"> — {{ row.artist }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="site_username" label="成员" width="120">
          <template #default="{ row }">{{ row.site_username || '—' }}</template>
        </ElTableColumn>
        <ElTableColumn prop="created_at" label="下载时间" width="180">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </ElTableColumn>
        <ElTableColumn prop="status" label="状态" width="110">
          <template #default="{ row }">
            <ElTag :type="statusTag(row.status)">{{ STATUS_LABEL[row.status] || row.status }}</ElTag>
          </template>
        </ElTableColumn>
        <!-- wo55-352 行复制歌曲信息：只抄歌名/歌手/歌 ID，不含下载链接与失败原因。 -->
        <ElTableColumn label="操作" width="130">
          <template #default="{ row }">
            <ElButton size="small" data-wo="wo55-352" @click="() => void copySongInfo(row)">复制歌曲信息</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <div class="mt-4 flex justify-end">
        <ElPagination
          v-model:current-page="page"
          :page-size="PAGE_SIZE"
          :total="total"
          layout="prev, pager, next, total"
          small
          background
          @current-change="onPageChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage } from 'element-plus'

  interface DownloadRow {
    id: number
    created_at: string
    song_id: string
    song_name: string
    artist: string
    status: string
    file_size: number | null
    error: string | null
    device_label: string
    site_user_id: string | null
    site_username: string | null
  }

  const STATUS_LABEL: Record<string, string> = {
    success: '下载成功',
    failed: '下载失败',
    unavailable: '下不了'
  }
  const STATUS_OPTIONS = [
    { value: 'all', label: '全部' },
    { value: 'success', label: '下载成功' },
    { value: 'failed', label: '下载失败' },
    { value: 'unavailable', label: '下不了' },
    { value: 'other', label: '其他' }
  ] as const
  type StatusFilter = (typeof STATUS_OPTIONS)[number]['value']
  type SizeFilter = 'all' | 'small' | 'medium' | 'large'

  const SIZE_OPTIONS: { value: SizeFilter; label: string }[] = [
    { value: 'all', label: '全部大小' },
    { value: 'small', label: '小于 10MB' },
    { value: 'medium', label: '10–50MB' },
    { value: 'large', label: '大于 50MB' }
  ]

  const PAGE_SIZE = 20
  const COLUMNS =
    'id, created_at, song_id, song_name, artist, status, file_size, error, device_label, site_user_id, site_username'
  const UNKNOWN_DEVICE = '__unknown__'
  const MB = 1024 * 1024

  const rows = ref<DownloadRow[]>([])
  const filter = ref<StatusFilter>('all')
  const dateFrom = ref('')
  const dateTo = ref('')
  const memberQuery = ref('')
  const memberApplied = ref('')
  const songQuery = ref('')
  const songApplied = ref('')
  const deviceFilter = ref('all')
  const deviceCounts = ref<Record<string, number>>({})
  const sizeFilter = ref<SizeFilter>('all')
  const sizeCounts = ref<Record<SizeFilter, number>>({ all: 0, small: 0, medium: 0, large: 0 })
  const page = ref(1)
  const total = ref(0)
  const counts = ref<Record<string, number>>({ all: 0, success: 0, failed: 0, unavailable: 0, other: 0 })
  const loading = ref(true)
  const msg = ref('')
  const autoRefresh = ref(false)
  const timeSortNewest = ref(true)
  const exporting = ref(false)
  let refreshTimer: number | undefined

  const statusOptions = computed(() =>
    STATUS_OPTIONS.map((opt) => ({ value: opt.value, label: `${opt.label}（${counts.value[opt.value] ?? 0}）` }))
  )

  // wo55-316：当前页下载记录按下载时间重排（只改展示顺序；时间缺失或非法时排最后）。
  const sortedRows = computed(() => {
    return [...rows.value].sort((a, b) => {
      const ta = new Date(a.created_at).getTime()
      const tb = new Date(b.created_at).getTime()
      const na = Number.isNaN(ta)
      const nb = Number.isNaN(tb)
      if (na && nb) return 0
      if (na) return 1
      if (nb) return -1
      return timeSortNewest.value ? tb - ta : ta - tb
    })
  })

  // wo55-274：设备 chips 选项（按条数降序）；当前选中的设备即使在其他筛选下暂无记录也保留在选项里。
  const deviceOptions = computed(() => {
    const keys = Object.keys(deviceCounts.value)
    if (deviceFilter.value !== 'all' && !keys.includes(deviceFilter.value)) keys.push(deviceFilter.value)
    return keys.sort((a, b) => (deviceCounts.value[b] ?? 0) - (deviceCounts.value[a] ?? 0))
  })
  const deviceAllCount = computed(() => Object.values(deviceCounts.value).reduce((sum, n) => sum + n, 0))

  const sizeOptions = computed(() =>
    SIZE_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label }))
  )

  function fmtSize(n: number | null): string {
    if (n == null) return '—'
    if (n < 1024) return n + ' B'
    if (n < MB) return (n / 1024).toFixed(1) + ' KB'
    return (n / MB).toFixed(1) + ' MB'
  }

  function formatTime(s: string): string {
    const t = new Date(s)
    return Number.isNaN(t.getTime()) ? s : t.toLocaleString()
  }

  function statusTag(status: string): 'success' | 'warning' | 'info' | 'danger' {
    return status === 'success' ? 'success' : status === 'failed' ? 'danger' : status === 'unavailable' ? 'warning' : 'info'
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function csvCell(value: string): string {
    return '"' + value.replace(/"/g, '""') + '"'
  }

  function sanitizeLike(input: string): string {
    return input.trim().replace(/[%_]/g, '')
  }

  // 服务端筛选：状态 / 日期范围 / 成员名（site_username 模糊匹配）/ 歌名（song_name 模糊匹配）
  // / 设备（device_label 精确匹配；未知设备 = 为空或缺失）/ 文件大小分档。
  // head=true 只取 exact 计数；skipDevice/skipSize 供分组统计复用同一筛选口径时排除自身。
  function buildQuery(status: string, head = false, cols?: string, skipDevice = false, skipSize = false) {
    let query = supabase.from('music_download_logs').select(cols ?? (head ? 'id' : COLUMNS), { count: 'exact', head })
    // wo55-323：「其他」排除 success / failed / unavailable 三档，不枚举其他状态值。
    if (status === 'other') {
      query = query.not('status', 'eq', 'success').not('status', 'eq', 'failed').not('status', 'eq', 'unavailable')
    } else if (status !== 'all') {
      query = query.eq('status', status)
    }
    if (dateFrom.value) query = query.gte('created_at', new Date(dateFrom.value + 'T00:00:00').toISOString())
    if (dateTo.value) query = query.lte('created_at', new Date(dateTo.value + 'T23:59:59').toISOString())
    const member = sanitizeLike(memberApplied.value)
    if (member) query = query.ilike('site_username', '%' + member + '%')
    const song = sanitizeLike(songApplied.value)
    if (song) query = query.ilike('song_name', '%' + song + '%')
    if (!skipDevice && deviceFilter.value !== 'all') {
      if (deviceFilter.value === UNKNOWN_DEVICE) query = query.or('device_label.is.null,device_label.eq.')
      else query = query.eq('device_label', deviceFilter.value)
    }
    if (!skipSize && sizeFilter.value !== 'all') {
      if (sizeFilter.value === 'small') query = query.lt('file_size', 10 * MB)
      else if (sizeFilter.value === 'medium') query = query.gte('file_size', 10 * MB).lt('file_size', 50 * MB)
      else query = query.gte('file_size', 50 * MB)
    }
    return query
  }

  async function load() {
    loading.value = true
    msg.value = ''
    const { data, error, count } = await buildQuery(filter.value)
      .order('created_at', { ascending: false })
      .range((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE - 1)
    if (error) {
      msg.value = '读取失败：' + errMsg(error)
      rows.value = []
      total.value = 0
      loading.value = false
      return
    }
    rows.value = ((data ?? []) as unknown) as DownloadRow[]
    total.value = count ?? 0
    // 各状态计数（同一日期/成员/歌名/设备/大小筛选口径下），供筛选卡显示。
    const countResults = await Promise.all(STATUS_OPTIONS.map((opt) => buildQuery(opt.value, true)))
    const nextCounts: Record<string, number> = {}
    STATUS_OPTIONS.forEach((opt, index) => {
      nextCounts[opt.value] = countResults[index].count ?? 0
    })
    counts.value = nextCounts
    // wo55-274：设备分组条数（同一筛选口径下，不含设备筛选本身；只取前 1000 条统计）。
    const { data: devData } = await buildQuery(filter.value, false, 'device_label', true).limit(1000)
    const nextDeviceCounts: Record<string, number> = {}
    ;((devData ?? []) as { device_label?: string | null }[]).forEach((r) => {
      const key = r.device_label && r.device_label.trim() ? r.device_label : UNKNOWN_DEVICE
      nextDeviceCounts[key] = (nextDeviceCounts[key] ?? 0) + 1
    })
    deviceCounts.value = nextDeviceCounts
    // wo55-279：文件大小分档条数（同一筛选口径下，不含大小筛选本身；只取前 1000 条统计；
    // file_size 为空的记录只计入「全部大小」，不进三档）。
    const { data: sizeData } = await buildQuery(filter.value, false, 'file_size', false, true).limit(1000)
    const nextSizeCounts: Record<SizeFilter, number> = { all: 0, small: 0, medium: 0, large: 0 }
    ;((sizeData ?? []) as { file_size?: number | null }[]).forEach((r) => {
      nextSizeCounts.all++
      if (r.file_size == null) return
      if (r.file_size < 10 * MB) nextSizeCounts.small++
      else if (r.file_size < 50 * MB) nextSizeCounts.medium++
      else nextSizeCounts.large++
    })
    sizeCounts.value = nextSizeCounts
    loading.value = false
  }

  async function exportCsv() {
    exporting.value = true
    try {
      const { data, error } = await buildQuery(filter.value).order('created_at', { ascending: false }).limit(1000)
      if (error) throw error
      const list = ((data ?? []) as unknown) as DownloadRow[]
      const header = ['时间', '成员', '歌曲', '歌手', '歌 ID', '状态', '大小', '设备', '失败原因']
      const lines = [header.map(csvCell).join(',')]
      list.forEach((r) => {
        lines.push(
          [
            formatTime(r.created_at),
            r.site_username ?? '',
            r.song_name ?? '',
            r.artist ?? '',
            r.song_id ?? '',
            STATUS_LABEL[r.status] || r.status,
            fmtSize(r.file_size),
            r.device_label ?? '',
            r.error ?? ''
          ]
            .map(csvCell)
            .join(',')
        )
      })
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = '音乐下载记录_' + new Date().toISOString().slice(0, 10) + '.csv'
      a.click()
      URL.revokeObjectURL(url)
      ElMessage.success('已导出 ' + list.length + ' 条下载记录（CSV，最多 1000 条）。')
    } catch (e) {
      ElMessage.error('导出失败：' + errMsg(e))
    } finally {
      exporting.value = false
    }
  }

  // wo55-352 行复制歌曲信息：只抄当前行已加载的歌名/歌手/歌 ID（exportCsv
  // 列口径旁的字段：'歌曲' / '歌手' / '歌 ID'），歌手或歌 ID 缺失留空，
  // 不含下载链接与失败原因；剪贴板写法照本页 exportCsv 的 ElMessage 提示
  // + 临时文本域兜底。
  async function copySongInfo(row: DownloadRow): Promise<void> {
    const text = [
      '歌名：' + (row.song_name ?? ''),
      '歌手：' + (row.artist ?? ''),
      '歌 ID：' + (row.song_id ?? '')
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success('已复制歌曲信息')
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        ElMessage.success('已复制歌曲信息')
      } catch {
        ElMessage.error('复制失败：当前浏览器不允许访问剪贴板，请手动复制。')
      }
      ta.remove()
    }
  }

  function changeFilter(next: StatusFilter) {
    filter.value = next
    page.value = 1
    void load()
  }

  function changeDevice(next: string) {
    deviceFilter.value = next
    page.value = 1
    void load()
  }

  function changeSize(next: SizeFilter) {
    sizeFilter.value = next
    page.value = 1
    void load()
  }

  function onDateChange() {
    page.value = 1
    void load()
  }

  function applyMemberSearch() {
    page.value = 1
    memberApplied.value = memberQuery.value
    void load()
  }

  function applySongSearch() {
    page.value = 1
    songApplied.value = songQuery.value
    void load()
  }

  function clearFilters() {
    memberQuery.value = ''
    memberApplied.value = ''
    songQuery.value = ''
    songApplied.value = ''
    dateFrom.value = ''
    dateTo.value = ''
    deviceFilter.value = 'all'
    sizeFilter.value = 'all'
    page.value = 1
    void load()
  }

  function onPageChange(next: number) {
    page.value = next
    void load()
  }

  function toggleAutoRefresh() {
    autoRefresh.value = !autoRefresh.value
    if (refreshTimer !== undefined) {
      window.clearInterval(refreshTimer)
      refreshTimer = undefined
    }
    if (autoRefresh.value) {
      refreshTimer = window.setInterval(() => {
        void load()
      }, 30000)
    }
  }

  onMounted(() => {
    void load()
  })

  onUnmounted(() => {
    if (refreshTimer !== undefined) window.clearInterval(refreshTimer)
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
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

  .stat-card.is-active {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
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

  .filter-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  @media (max-width: 900px) {
    .filter-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .field-label {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-bottom: 4px;
  }

  .detail-list {
    display: grid;
    gap: var(--deai-space-1);
    font-size: 13px;
  }

  .detail-row {
    display: flex;
    gap: var(--deai-space-2);
  }

  .detail-row > span:first-child {
    flex: 0 0 72px;
    color: var(--el-text-color-secondary);
  }

  .detail-row > span:last-child {
    overflow-wrap: anywhere;
  }

  .raw-json {
    margin: 0;
    padding: var(--deai-space-1) 11px;
    background: #f8fafc;
    border: 1px solid var(--deai-border-subtle);
    border-radius: 10px;
    white-space: pre-wrap;
    font-size: 12px;
    overflow-wrap: anywhere;
  }
  .deai-inline-icon {
    vertical-align: -2px;
  }
</style>
