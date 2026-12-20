<template>
  <div class="admin-contentmanager-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">内容管理</h3>
          <p class="text-xs text-g-500 mt-1">
            相册照片 / 时间线 / 心愿 / 时光胶囊统一审核。隐藏后只有作者本人与管理员能看到（作者会看到「已被管理员隐藏」提示）；删除是软删除，可撤销。时光胶囊只显示标题等元数据，内容不在后台展示。所有操作都会写入审计日志。
          </p>
        </div>
        <span class="text-sm text-g-500">共 {{ total }} 条</span>
      </div>

      <div class="toolbar">
        <ElButton
          v-for="[k, label] in KINDS"
          :key="k"
          :type="kind === k ? 'primary' : 'default'"
          size="small"
          @click="switchKind(k)"
        >
          {{ label }}
        </ElButton>
      </div>

      <ElInput
        v-model="query"
        :placeholder="searchPlaceholder"
        clearable
        class="mb-4"
        style="width: 100%"
      />

      <div class="toolbar">
        <ElButton
          v-for="[s, label] in STATUS_FILTERS"
          :key="s"
          :type="statusFilter === s ? 'primary' : 'default'"
          size="small"
          @click="switchStatus(s)"
        >
          {{ label }}
        </ElButton>
        <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
        <!-- wo55-339：导出当前页内容为 CSV（只导当前页已加载行）。 -->
        <ElButton size="small" :disabled="loading || !visibleRows.length" title="导出当前页内容为 CSV" @click="exportVisibleRowsCsv">
          导出当前页 CSV
        </ElButton>
        <!-- wo55-340：按发布时间排序切换（只重排当前页已加载行展示顺序）。 -->
        <ElButton size="small" :aria-pressed="contentSortNewest" title="切换内容列表按发布时间的排序" @click="contentSortNewest = !contentSortNewest">
          {{ contentSortNewest ? '发布时间最新在前' : '发布时间最早在前' }}
        </ElButton>
      </div>

      <!-- 按发布时间范围筛选（只筛当前页已加载行，不改服务端查询、不删内容） -->
      <div class="toolbar" role="group" aria-label="按发布时间范围筛选">
        <ElButton :type="dateOpen ? 'primary' : 'default'" size="small" @click="toggleDateFilter">
          按发布时间筛选
        </ElButton>
        <span v-if="dateOpen" class="text-xs text-g-500">
          发布时间在 {{ dateFrom || '未设起点' }} 至 {{ dateTo || '未设终点' }} 区间内
        </span>
        <ElButton v-if="dateOpen" size="small" @click="clearDateFilter">清除日期筛选</ElButton>
      </div>
      <div v-if="dateOpen" class="date-row">
        <span class="text-xs text-g-500">起始日期</span>
        <ElDatePicker
          v-model="dateFrom"
          type="date"
          placeholder="开始日期"
          value-format="YYYY-MM-DD"
          clearable
          size="small"
        />
        <span class="text-xs text-g-500">至</span>
        <ElDatePicker
          v-model="dateTo"
          type="date"
          placeholder="结束日期"
          value-format="YYYY-MM-DD"
          clearable
          size="small"
        />
        <span class="text-xs text-g-500">只筛选当前页已加载行的展示，不改服务端查询、不删除内容。</span>
      </div>

      <!-- 按作者筛选（从当前已加载行派生作者，附各作者条数） -->
      <div class="toolbar" role="group" aria-label="按作者筛选">
        <span class="text-xs text-g-500">按作者筛选：</span>
        <ElButton :type="authorFilter === 'all' ? 'primary' : 'default'" size="small" @click="authorFilter = 'all'">
          全部作者（{{ rows.length }}）
        </ElButton>
        <ElButton
          v-for="[authorId, count] in authorCounts"
          :key="authorId || '__unknown__'"
          :type="authorFilter === authorId ? 'primary' : 'default'"
          size="small"
          @click="authorFilter = authorId"
        >
          {{ authorLabel(authorId) }}（{{ count }}）
        </ElButton>
      </div>

      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <p v-if="loading && rows.length === 0" class="text-sm text-g-500">正在加载{{ kindLabel }}…</p>

    <div v-else class="art-card deai-card p-4">
      <div class="toolbar mb-4">
        <ElButton size="small" :disabled="!selected.length || batchBusy" @click="() => void batchModerate('hide')">
          批量隐藏
        </ElButton>
        <ElButton size="small" type="danger" :disabled="!selected.length || batchBusy" @click="() => void batchModerate('delete')">
          批量删除
        </ElButton>
        <ElButton size="small" :disabled="!selected.length || batchBusy" @click="() => void batchRestore()">
          批量恢复
        </ElButton>
        <span v-if="selected.length" class="text-xs text-g-500">已选 {{ selected.length }} 条（本页）</span>
      </div>

      <ElTable
        :key="`${kind}-${statusFilter}-${page}-${query}-${dateOpen ? dateFrom + '~' + dateTo : 'nodate'}-${authorFilter}`"
        :data="visibleRows"
        row-key="rowKey"
        stripe
        @selection-change="selected = $event"
      >
        <ElTableColumn type="selection" width="44" />
        <ElTableColumn label="内容" min-width="260">
          <template #default="{ row }">
            <div class="cell-content">
              <img
                v-if="kind === 'album_photo' && photoUrls[row.photoPath as string]"
                :src="photoUrls[row.photoPath as string]"
                alt=""
                class="thumb"
              />
              <div v-else-if="kind === 'album_photo'" class="thumb thumb-loading">加载中</div>
              <div class="cell-text-wrap">
                <div class="cell-text">
                  <strong>{{ row.title }}</strong>
                </div>
                <div v-if="row.summary && row.summary !== row.title" class="cell-text">{{ row.summary }}</div>
                <div class="cell-sub">{{ row.extra }}</div>
              </div>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="作者" width="110">
          <template #default="{ row }">
            <span class="cell-text">{{ authorLabel(row.authorId ?? '') }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="190">
          <template #default="{ row }">
            <ElTag :type="statusTag(statusOf(row))">{{ statusText(row) }}</ElTag>
            <div v-if="row.hidden_at" class="cell-sub">
              隐藏于 {{ timeAgo(row.hidden_at) }}<span v-if="row.hidden_reason"> · 原因：{{ row.hidden_reason }}</span>
            </div>
            <div v-if="row.deleted_at" class="cell-sub">删除于 {{ timeAgo(row.deleted_at) }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="时间" width="110">
          <template #default="{ row }">
            <span style="white-space: nowrap">{{ timeAgo(row.created_at) }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="190" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <template v-if="statusOf(row) === 'visible'">
                <ElButton size="small" :disabled="busyId === row.id" @click="() => void moderate(row, 'hide')">隐藏</ElButton>
                <ElButton size="small" type="danger" :disabled="busyId === row.id" @click="() => void moderate(row, 'delete')">删除</ElButton>
              </template>
              <template v-else-if="statusOf(row) === 'hidden'">
                <ElButton size="small" type="primary" :disabled="busyId === row.id" @click="() => void moderate(row, 'restore')">恢复</ElButton>
                <ElButton size="small" type="danger" :disabled="busyId === row.id" @click="() => void moderate(row, 'delete')">删除</ElButton>
              </template>
              <template v-else>
                <ElButton size="small" type="primary" :disabled="busyId === row.id" @click="() => void moderate(row, 'undelete')">撤销删除</ElButton>
              </template>
              <span v-if="busyId === row.id" class="text-xs text-g-500">处理中…</span>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>

      <p v-if="visibleRows.length === 0" class="text-sm text-g-500 mt-4">{{ emptyText }}</p>

      <div class="pager">
        <ElButton size="small" :disabled="page <= 0 || loading" @click="page = Math.max(0, page - 1)">上一页</ElButton>
        <span class="text-xs text-g-500">第 {{ page + 1 }} / {{ pageCount }} 页 · 共 {{ total }} 条</span>
        <ElButton size="small" :disabled="page + 1 >= pageCount || loading" @click="page = page + 1">下一页</ElButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction, timeAgo } from '@/utils/overview'
  import { getSignedUrls } from '@/utils/media'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 内容管理（口径与旧站 AdminContentManager.tsx 一致）：
   * 相册照片 / 时间线 / 心愿 / 时光胶囊统一审核。
   * 隐藏、恢复、删除（软删）、撤销删除全部走 admin_moderate_content RPC，
   * 权限与审计在后端完成；胶囊只显示元数据，永不显示内容。
   * 注意：admin_moderate_content 的 'restore' 只清 hidden_at，不清 deleted_at；
   * 已删除的行单调 'restore' 仍是已删除。因此已删除的行先调 'undelete' 再调
   * 'restore'（胶囊删除时同时置隐藏，undelete 后仍隐藏，必须再 restore 才完全可见）。
   * 单条操作栏也是同一口径：已删除行只给「撤销删除」，隐藏行只给「恢复」。
   */

  type Kind = 'album_photo' | 'timeline' | 'wish' | 'capsule'
  type StatusFilter = 'all' | 'visible' | 'hidden' | 'deleted'
  type ContentStatus = 'visible' | 'hidden' | 'deleted'
  type Action = 'hide' | 'restore' | 'delete' | 'undelete'

  interface ContentRow {
    id: number
    created_at: string
    hidden_at: string | null
    hidden_reason: string | null
    deleted_at: string | null
    authorId: string | null
    title: string
    summary: string
    extra: string
    photoPath: string | null
    rowKey: string
  }

  interface AlbumPhotoRaw {
    id: number
    album_id: number
    photo_url: string | null
    caption: string | null
    uploaded_by: string | null
    created_at: string
    hidden_at: string | null
    hidden_reason: string | null
    deleted_at: string | null
  }

  interface TimelineRaw {
    id: number
    profile_id: string | null
    happened_on: string | null
    title: string | null
    content: string | null
    media_url: string | null
    created_at: string
    hidden_at: string | null
    hidden_reason: string | null
    deleted_at: string | null
  }

  interface WishRaw {
    id: number
    author_id: string | null
    content: string | null
    likes: number | null
    created_at: string
    hidden_at: string | null
    hidden_reason: string | null
    deleted_at: string | null
  }

  interface CapsuleMetaRaw {
    id: number
    author_id: string | null
    title: string | null
    open_at: string | null
    is_public: boolean | null
    created_at: string
    hidden_at: string | null
    hidden_reason: string | null
    deleted_at: string | null
  }

  interface MemberDirectoryRow {
    id: string
    display_name: string | null
    username: string | null
  }

  const PAGE_SIZE = 20

  const KINDS: [Kind, string][] = [
    ['album_photo', '相册照片'],
    ['timeline', '时间线'],
    ['wish', '心愿'],
    ['capsule', '时光胶囊']
  ]
  const STATUS_FILTERS: [StatusFilter, string][] = [
    ['all', '全部'],
    ['visible', '正常'],
    ['hidden', '已隐藏'],
    ['deleted', '已删除']
  ]

  const kind = ref<Kind>('album_photo')
  const statusFilter = ref<StatusFilter>('all')
  const page = ref(0)
  const query = ref('')
  const dateOpen = ref(false)
  const dateFrom = ref('')
  const dateTo = ref('')
  const authorFilter = ref('all')
  // wo55-340：内容列表按发布时间排序切换（默认最新在前；只重排当前页已加载行的展示顺序，不改服务端查询；时间缺失排最后）。
  const contentSortNewest = ref(true)
  const rows = ref<ContentRow[]>([])
  const total = ref(0)
  const loading = ref(true)
  const busyId = ref<number | null>(null)
  const batchBusy = ref(false)
  const names = ref<Record<string, string>>({})
  const photoUrls = ref<Record<string, string>>({})
  const selected = ref<ContentRow[]>([])
  const msg = ref('')

  const kindLabel = computed(() => KINDS.find(([k]) => k === kind.value)?.[1] ?? '')
  const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
  const searchPlaceholder = computed(() =>
    kind.value === 'album_photo'
      ? '搜索相册照片说明文字…'
      : kind.value === 'timeline'
        ? '搜索时间线标题或内容…'
        : kind.value === 'wish'
          ? '搜索心愿内容…'
          : '搜索时光胶囊标题…'
  )

  /** 当前页已加载行按 created_at 落在起止区间内筛选（只筛当前页，不改服务端查询）。 */
  const dateFilteredRows = computed(() => {
    if (!dateOpen.value) return rows.value
    return rows.value.filter((row) => {
      const t = row.created_at ? new Date(row.created_at).getTime() : 0
      if (dateFrom.value && t < new Date(dateFrom.value + 'T00:00:00').getTime()) return false
      if (dateTo.value && t > new Date(dateTo.value + 'T23:59:59.999').getTime()) return false
      return true
    })
  })

  /** 再按作者点选筛选（只筛当前页已加载行；作者为空的归为「未知作者」）。 */
  // wo55-340：末尾再按发布时间重排展示顺序（默认最新在前；时间缺失排最后）。
  const visibleRows = computed(() => {
    const base = authorFilter.value === 'all'
      ? dateFilteredRows.value
      : dateFilteredRows.value.filter((row) => (row.authorId ?? '') === authorFilter.value)
    return [...base].sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : NaN
      const tb = b.created_at ? new Date(b.created_at).getTime() : NaN
      if (Number.isNaN(ta) && Number.isNaN(tb)) return 0
      if (Number.isNaN(ta)) return 1
      if (Number.isNaN(tb)) return -1
      return contentSortNewest.value ? tb - ta : ta - tb
    })
  })

  /** 各作者在当前已加载行的条数（按条数降序；键是 authorId）。 */
  const authorCounts = computed(() => {
    const counts = new Map<string, number>()
    rows.value.forEach((row) => {
      const key = row.authorId ?? ''
      counts.set(key, (counts.get(key) ?? 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  })

  const emptyText = computed(() => {
    if (visibleRows.value.length === 0 && authorFilter.value !== 'all')
      return '该作者在当前页暂无内容（只筛选当前页已加载的行）'
    if (dateOpen.value && visibleRows.value.length === 0)
      return '该日期范围内当前页暂无内容（只筛选当前页已加载的行）'
    return `没有符合条件的${kindLabel.value}`
  })

  function statusOf(row: ContentRow): ContentStatus {
    if (row.deleted_at) return 'deleted'
    if (row.hidden_at) return 'hidden'
    return 'visible'
  }

  function statusText(row: ContentRow): string {
    const status = statusOf(row)
    return status === 'deleted' ? '已删除' : status === 'hidden' ? '已隐藏' : '正常'
  }

  function statusTag(status: ContentStatus): 'success' | 'warning' | 'danger' {
    return status === 'deleted' ? 'danger' : status === 'hidden' ? 'warning' : 'success'
  }

  function authorLabel(authorId: string): string {
    return authorId ? (names.value[authorId] ?? '成员') : '未知作者'
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function confirmIt(message: string, danger = false, confirmText = '确认'): Promise<boolean> {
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

  async function loadNames(authorIds: (string | null)[]) {
    const ids = [...new Set(authorIds.filter((id): id is string => !!id))]
    if (!ids.length) return
    const { data } = await supabase.rpc('member_directory', { q: '', lim: 200, skip: 0 })
    const map: Record<string, string> = {}
    ;((data ?? []) as MemberDirectoryRow[]).forEach((x) => {
      map[x.id] = x.display_name ?? x.username ?? '成员'
    })
    names.value = { ...names.value, ...map }
  }

  /** ilike 通配符转义；or() 里含逗号/括号/引号的值加双引号，避免解析错位。 */
  function escapeLike(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
  }

  function ilikePattern(value: string): string {
    return `%${escapeLike(value)}%`
  }

  function orIlike(columns: string[], value: string): string {
    const pattern = ilikePattern(value)
    const rendered = /[(),"]/.test(pattern) ? `"${pattern.replace(/"/g, '\\"')}"` : pattern
    return columns.map((col) => `${col}.ilike.${rendered}`).join(',')
  }

  async function load() {
    loading.value = true
    msg.value = ''
    const from = page.value * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    const q = query.value.trim()
    let nextRows: ContentRow[] = []
    let nextTotal = 0

    if (kind.value === 'album_photo') {
      let qb = supabase
        .from('album_photos')
        .select('id, album_id, photo_url, caption, uploaded_by, created_at, hidden_at, hidden_reason, deleted_at', { count: 'exact' })
        .order('created_at', { ascending: false })
      if (statusFilter.value === 'visible') qb = qb.is('hidden_at', null).is('deleted_at', null)
      else if (statusFilter.value === 'hidden') qb = qb.not('hidden_at', 'is', null).is('deleted_at', null)
      else if (statusFilter.value === 'deleted') qb = qb.not('deleted_at', 'is', null)
      if (q) qb = qb.ilike('caption', ilikePattern(q))
      const { data, count, error } = await qb.range(from, to)
      if (error) {
        msg.value = '相册照片加载失败：' + errMsg(error)
        loading.value = false
        return
      }
      nextTotal = count ?? 0
      nextRows = ((data ?? []) as AlbumPhotoRaw[]).map((r) => ({
        id: r.id,
        created_at: r.created_at,
        hidden_at: r.hidden_at,
        hidden_reason: r.hidden_reason,
        deleted_at: r.deleted_at,
        authorId: r.uploaded_by,
        title: r.caption?.trim() ? r.caption : `相册 #${r.album_id} 的照片`,
        summary: r.caption?.trim() ? `相册 #${r.album_id}` : '无说明文字',
        extra: `照片 #${r.id}`,
        photoPath: r.photo_url,
        rowKey: `album_photo-${r.id}`
      }))
    } else if (kind.value === 'timeline') {
      let qb = supabase
        .from('timelines')
        .select('id, profile_id, happened_on, title, content, media_url, created_at, hidden_at, hidden_reason, deleted_at', { count: 'exact' })
        .order('created_at', { ascending: false })
      if (statusFilter.value === 'visible') qb = qb.is('hidden_at', null).is('deleted_at', null)
      else if (statusFilter.value === 'hidden') qb = qb.not('hidden_at', 'is', null).is('deleted_at', null)
      else if (statusFilter.value === 'deleted') qb = qb.not('deleted_at', 'is', null)
      if (q) qb = qb.or(orIlike(['title', 'content'], q))
      const { data, count, error } = await qb.range(from, to)
      if (error) {
        msg.value = '时间线加载失败：' + errMsg(error)
        loading.value = false
        return
      }
      nextTotal = count ?? 0
      nextRows = ((data ?? []) as TimelineRaw[]).map((r) => ({
        id: r.id,
        created_at: r.created_at,
        hidden_at: r.hidden_at,
        hidden_reason: r.hidden_reason,
        deleted_at: r.deleted_at,
        authorId: r.profile_id,
        title: r.title || '（无标题）',
        summary: (r.content ?? '').slice(0, 120) || '无文字内容',
        extra: `发生于 ${r.happened_on}${r.media_url ? ' · 带媒体' : ''}`,
        photoPath: null,
        rowKey: `timeline-${r.id}`
      }))
    } else if (kind.value === 'wish') {
      let qb = supabase
        .from('wishes')
        .select('id, author_id, content, likes, created_at, hidden_at, hidden_reason, deleted_at', { count: 'exact' })
        .order('created_at', { ascending: false })
      if (statusFilter.value === 'visible') qb = qb.is('hidden_at', null).is('deleted_at', null)
      else if (statusFilter.value === 'hidden') qb = qb.not('hidden_at', 'is', null).is('deleted_at', null)
      else if (statusFilter.value === 'deleted') qb = qb.not('deleted_at', 'is', null)
      if (q) qb = qb.ilike('content', ilikePattern(q))
      const { data, count, error } = await qb.range(from, to)
      if (error) {
        msg.value = '心愿加载失败：' + errMsg(error)
        loading.value = false
        return
      }
      nextTotal = count ?? 0
      nextRows = ((data ?? []) as WishRaw[]).map((r) => ({
        id: r.id,
        created_at: r.created_at,
        hidden_at: r.hidden_at,
        hidden_reason: r.hidden_reason,
        deleted_at: r.deleted_at,
        authorId: r.author_id,
        title: (r.content ?? '').slice(0, 60) || '（空心愿）',
        summary: (r.content ?? '').slice(0, 120),
        extra: `点赞 ${r.likes ?? 0}`,
        photoPath: null,
        rowKey: `wish-${r.id}`
      }))
    } else {
      const { data, error } = await supabase.rpc('admin_list_time_capsules_meta')
      if (error) {
        msg.value = '时光胶囊加载失败：' + errMsg(error)
        loading.value = false
        return
      }
      const all: ContentRow[] = ((data ?? []) as CapsuleMetaRaw[]).map((r) => ({
        id: r.id,
        created_at: r.created_at,
        hidden_at: r.hidden_at,
        hidden_reason: r.hidden_reason,
        deleted_at: r.deleted_at,
        authorId: r.author_id,
        title: r.title || '（无标题）',
        summary: '胶囊内容不在后台显示',
        extra: `开启于 ${r.open_at} · ${r.is_public ? '公开' : '私密'}`,
        photoPath: null,
        rowKey: `capsule-${r.id}`
      }))
      // 胶囊在 RPC 返回的全部元数据里本地过滤（标题/附加信息/作者/隐藏原因）。
      const searched = q
        ? all.filter((row) =>
            [row.title, row.extra, row.authorId ?? '', row.hidden_reason ?? '']
              .join(' ')
              .toLocaleLowerCase()
              .includes(q.toLocaleLowerCase())
          )
        : all
      const filtered = statusFilter.value === 'all' ? searched : searched.filter((row) => statusOf(row) === statusFilter.value)
      nextTotal = filtered.length
      nextRows = filtered.slice(from, to + 1)
    }

    rows.value = nextRows
    total.value = nextTotal
    loading.value = false
    if (kind.value === 'album_photo') {
      try {
        photoUrls.value = await getSignedUrls(
          'media',
          nextRows.map((row) => row.photoPath)
        )
      } catch {
        photoUrls.value = {}
      }
    } else {
      photoUrls.value = {}
    }
    void loadNames(nextRows.map((row) => row.authorId))
  }

  function switchKind(next: Kind) {
    kind.value = next
    page.value = 0
    authorFilter.value = 'all'
    void load()
  }

  function switchStatus(next: StatusFilter) {
    statusFilter.value = next
    page.value = 0
    authorFilter.value = 'all'
    void load()
  }

  function toggleDateFilter() {
    if (!dateOpen.value) {
      const today = new Date().toISOString().slice(0, 10)
      dateFrom.value = today
      dateTo.value = today
    }
    dateOpen.value = !dateOpen.value
  }

  function clearDateFilter() {
    dateOpen.value = false
    dateFrom.value = ''
    dateTo.value = ''
  }

  // wo55-339：导出当前页内容为 CSV（只导 visibleRows，即当前页已加载行；列：标题/作者/状态/时间）。
  function exportVisibleRowsCsv(): void {
    if (!visibleRows.value.length) {
      msg.value = '当前页没有可导出的内容。'
      return
    }
    const exportRows = [
      ['标题', '作者', '状态', '时间'],
      ...visibleRows.value.map((row) => [
        row.title,
        authorLabel(row.authorId ?? ''),
        statusText(row),
        row.created_at || ''
      ])
    ]
    const csv = '\uFEFF' + exportRows.map((r) => r.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `qznb-content-${kind.value}-` + new Date().toISOString().slice(0, 10) + '.csv'
    link.click()
    URL.revokeObjectURL(url)
    msg.value = `已导出当前页 ${visibleRows.value.length} 条${kindLabel.value}内容。`
    ElMessage.success(msg.value)
    void logAdminAction('content_export', { kind: kind.value, count: visibleRows.value.length })
  }

  async function moderate(row: ContentRow, action: Action) {
    let reason: string | null = null
    if (action === 'hide') {
      try {
        const { value } = await ElMessageBox.prompt(
          '隐藏这条内容？成员将看不到它（作者本人仍可见并会看到隐藏提示）。可填写隐藏原因：',
          '隐藏内容',
          {
            confirmButtonText: '确认隐藏',
            cancelButtonText: '取消',
            inputPlaceholder: '隐藏原因（可留空）'
          }
        )
        reason = value ?? ''
      } catch {
        return
      }
    } else if (action === 'delete') {
      const ok = await confirmIt(
        kind.value === 'capsule'
          ? '删除这封胶囊？删除后成员不可见；胶囊删除会同时隐藏，撤销删除后还需点「恢复」才完全可见。'
          : '删除这条内容？这是软删除，成员将看不到它，之后可撤销删除。',
        true,
        '确认删除'
      )
      if (!ok) return
    } else if (action === 'restore') {
      if (!(await confirmIt('恢复这条内容？恢复后成员可正常看到。', false, '确认恢复'))) return
    } else {
      if (!(await confirmIt('撤销删除？内容将回到删除前的状态。', false, '确认撤销'))) return
    }

    busyId.value = row.id
    const { data, error } = await supabase.rpc('admin_moderate_content', {
      p_kind: kind.value,
      p_id: String(row.id),
      p_action: action,
      p_reason: reason ?? undefined
    })
    busyId.value = null
    if (error) {
      msg.value = '操作失败：' + errMsg(error)
      return
    }
    const doneText: Record<Action, string> = {
      hide: '已隐藏。',
      restore: '已恢复。',
      delete: '已删除（软删，可撤销）。',
      undelete: '已撤销删除。'
    }
    await logAdminAction('content_moderate', {
      kind: kind.value,
      id: row.id,
      action,
      reason: reason ?? null,
      audit_id: (data as { audit_id?: number } | null)?.audit_id ?? null
    })
    ElMessage.success(doneText[action])
    await load()
  }

  async function batchModerate(action: 'hide' | 'delete') {
    const targets = selected.value
    if (!targets.length || batchBusy.value) return
    let reason: string | null = null
    if (action === 'hide') {
      try {
        const { value } = await ElMessageBox.prompt(
          `批量隐藏这 ${targets.length} 条内容？成员将看不到它们（作者本人仍可见并会看到隐藏提示）。可填写统一的隐藏原因：`,
          '批量隐藏',
          {
            confirmButtonText: '确认隐藏',
            cancelButtonText: '取消',
            inputPlaceholder: '隐藏原因（可留空）'
          }
        )
        reason = value ?? ''
      } catch {
        return
      }
    } else {
      const ok = await confirmIt(
        `批量删除这 ${targets.length} 条内容？这是软删除，成员将看不到它们，之后可逐条撤销删除。`,
        true,
        '确认删除'
      )
      if (!ok) return
    }
    batchBusy.value = true
    msg.value = ''
    let okCount = 0
    let failCount = 0
    for (const row of targets) {
      const { error } = await supabase.rpc('admin_moderate_content', {
        p_kind: kind.value,
        p_id: String(row.id),
        p_action: action,
        p_reason: reason ?? undefined
      })
      if (error) failCount++
      else okCount++
    }
    batchBusy.value = false
    await logAdminAction('content_batch_moderate', { kind: kind.value, action, ok: okCount, failed: failCount })
    ElMessage.success(`批量${action === 'hide' ? '隐藏' : '删除'}完成：成功 ${okCount} 条${failCount ? `，失败 ${failCount} 条` : ''}。`)
    await load()
  }

  async function batchRestore() {
    const selectedRows = selected.value
    if (!selectedRows.length || batchBusy.value) return
    const targets = selectedRows.filter((row) => statusOf(row) !== 'visible')
    const skipped = selectedRows.length - targets.length
    if (!targets.length) {
      ElMessage.info(`所选 ${selectedRows.length} 条内容都未隐藏，无需恢复。`)
      return
    }
    const hiddenCount = targets.filter((row) => statusOf(row) === 'hidden').length
    const deletedCount = targets.length - hiddenCount
    const ok = await confirmIt(
      `批量恢复这 ${targets.length} 条内容？其中已隐藏 ${hiddenCount} 条将恢复可见` +
        (deletedCount ? `，已删除 ${deletedCount} 条将先撤销删除再恢复` : '') +
        `；${skipped ? `未隐藏的 ${skipped} 条将跳过。` : '恢复后成员可正常看到。'}`,
      false,
      '确认恢复'
    )
    if (!ok) return
    batchBusy.value = true
    msg.value = ''
    let okCount = 0
    let failCount = 0
    for (const row of targets) {
      let failed = false
      if (statusOf(row) === 'deleted') {
        const { error: undeleteError } = await supabase.rpc('admin_moderate_content', {
          p_kind: kind.value,
          p_id: String(row.id),
          p_action: 'undelete'
        })
        if (undeleteError) failed = true
        else {
          const { error: restoreError } = await supabase.rpc('admin_moderate_content', {
            p_kind: kind.value,
            p_id: String(row.id),
            p_action: 'restore'
          })
          if (restoreError) failed = true
        }
      } else {
        const { error } = await supabase.rpc('admin_moderate_content', {
          p_kind: kind.value,
          p_id: String(row.id),
          p_action: 'restore'
        })
        if (error) failed = true
      }
      if (failed) failCount++
      else okCount++
    }
    batchBusy.value = false
    await logAdminAction('content_batch_restore', { kind: kind.value, ok: okCount, failed: failCount, skipped })
    ElMessage.success(
      `批量恢复完成：成功 ${okCount} 条${failCount ? `，失败 ${failCount} 条` : ''}${skipped ? `，跳过 ${skipped} 条未隐藏内容` : ''}。`
    )
    await load()
  }

  // 搜索框输入后 300ms 再查库（搜索时回到第 1 页）。
  let searchTimer: number | undefined
  watch(query, () => {
    page.value = 0
    window.clearTimeout(searchTimer)
    searchTimer = window.setTimeout(() => {
      void load()
    }, 300)
  })

  watch(page, () => {
    void load()
  })

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 8px;
  }

  .date-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 8px;
  }

  .cell-content {
    display: flex;
    gap: var(--deai-space-2);
    align-items: flex-start;
  }

  .thumb {
    width: 72px;
    height: 72px;
    object-fit: cover;
    border-radius: 12px;
    flex: 0 0 auto;
  }

  .thumb-loading {
    display: grid;
    place-items: center;
    background: var(--el-fill-color-light);
    color: var(--el-text-color-secondary);
    font-size: 12px;
  }

  .cell-text-wrap {
    min-width: 0;
  }

  .cell-text {
    overflow-wrap: anywhere;
  }

  .cell-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
    overflow-wrap: anywhere;
  }

  .row-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .pager {
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    justify-content: center;
    margin-top: var(--deai-space-2);
  }
</style>
