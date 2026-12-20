<template>
  <div class="admin-board-page">
    <!-- 统计卡：点卡切换筛选（口径与旧站 BoardMgr.tsx 一致） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="statusFilter = 'draft'">
        <div class="stat-value">{{ counts.draft }}</div>
        <div class="stat-label">草稿</div>
        <div class="stat-hint">只有管理员能看到</div>
      </div>
      <div class="art-card deai-card stat-card" @click="statusFilter = 'scheduled'">
        <div class="stat-value">{{ counts.scheduled }}</div>
        <div class="stat-label">定时中</div>
        <div class="stat-hint">到时自动发布</div>
      </div>
      <div class="art-card deai-card stat-card" @click="statusFilter = 'published'">
        <div class="stat-value">{{ counts.published }}</div>
        <div class="stat-label">已发布</div>
        <div class="stat-hint">成员正在看到</div>
      </div>
      <div class="art-card deai-card stat-card" @click="statusFilter = 'expired'">
        <div class="stat-value">{{ counts.expired }}</div>
        <div class="stat-label">已过期</div>
        <div class="stat-hint">过期后不再展示</div>
      </div>
    </div>

    <!-- 首页横幅 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div class="min-w-0">
          <h3 class="text-base font-bold">首页 16:9 横幅</h3>
          <p class="text-xs text-g-500 mt-1">
            设置首页横幅文字和图片；可以直接上传一张图片（建议横向 16:9、不超过 5MB），也可以粘贴图片的 HTTPS 地址。
          </p>
        </div>
        <span class="text-xs text-g-500" style="white-space: nowrap; flex-shrink: 0">{{ isSuper ? '仅超级管理员可修改' : '仅超级管理员可修改，你可以查看当前设置' }}</span>
      </div>
      <template v-if="isSuper">
        <div class="field">
          <label>横幅标题文字</label>
          <ElInput v-model="bannerText" :maxlength="100" placeholder="横幅标题文字" />
        </div>
        <div class="field">
          <label>图片 HTTPS 地址（可留空）</label>
          <ElInput v-model="bannerUrl" placeholder="图片 HTTPS 地址（可留空）" />
        </div>
        <input
          ref="bannerFileRef"
          type="file"
          accept="image/*"
          style="display: none"
          @change="onBannerFileChange"
        />
        <div class="toolbar">
          <ElButton type="primary" :loading="bannerBusy" @click="() => void saveBanner()">
            {{ bannerBusy ? '保存中…' : '保存横幅' }}
          </ElButton>
          <ElButton :loading="bannerUploading" :disabled="bannerBusy" @click="bannerFileRef?.click()">
            {{ bannerUploading ? '上传中…' : '上传图片' }}
          </ElButton>
          <ElButton :disabled="bannerBusy" @click="() => void removeBannerImage()">移除图片</ElButton>
        </div>
      </template>
      <template v-else>
        <div class="detail-list">
          <div class="detail-row"><span>横幅标题文字</span><span class="detail-value">{{ bannerText }}</span></div>
          <div class="detail-row"><span>图片地址</span><span class="detail-value">{{ bannerUrl || '未设置' }}</span></div>
        </div>
      </template>
    </div>

    <!-- 发布公告 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div class="min-w-0">
          <h3 class="text-base font-bold">公告管理</h3>
          <p class="text-xs text-g-500 mt-1">发布后成员可见；草稿只有管理员能看到，定时到点自动发布。</p>
        </div>
        <span class="text-xs text-g-500" style="white-space: nowrap; flex-shrink: 0">共 {{ list.length }} 条</span>
      </div>
      <div class="field">
        <label>公告标题（可选）</label>
        <ElInput v-model="title" :maxlength="60" placeholder="公告标题（可选）" />
      </div>
      <div class="field">
        <label>公告内容</label>
        <ElInput v-model="text" type="textarea" :rows="3" :maxlength="500" placeholder="写公告…" />
      </div>
      <div class="toolbar">
        <ElButton type="primary" @click="() => void post(false)">发布公告</ElButton>
        <ElButton v-if="draftReady" @click="() => void post(true)">存草稿</ElButton>
        <span v-if="draftReady" class="text-xs text-g-500">草稿只有管理员能看到，发布后成员才看得到。</span>
        <span class="text-xs text-g-500">过期：</span>
        <ElSelect v-model="exp" size="small" style="width: 110px">
          <ElOption v-for="o in EXP_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <span class="text-xs text-g-500">登录弹窗：</span>
        <ElSelect v-model="popupTimes" size="small" style="width: 110px">
          <ElOption v-for="o in POPUP_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <span class="text-xs text-g-500">可见：</span>
        <ElButton size="small" :type="audience === 'all' ? 'primary' : 'default'" @click="audience = 'all'">全部</ElButton>
        <ElButton size="small" :type="audience === 'app' ? 'primary' : 'default'" @click="audience = 'app'">仅软件版</ElButton>
        <span class="text-xs text-g-500">发布时间：</span>
        <ElButton size="small" :type="scheduleMode === 'now' ? 'primary' : 'default'" @click="scheduleMode = 'now'">立即发布</ElButton>
        <ElButton size="small" :type="scheduleMode === 'later' ? 'primary' : 'default'" @click="scheduleMode = 'later'">定时发布</ElButton>
      </div>
      <div v-if="scheduleMode === 'later'" class="mt-4">
        <ElDatePicker v-model="scheduleDate" type="datetime" placeholder="选择发布时间" style="width: 260px" />
      </div>
    </div>

    <!-- 公告列表 -->
    <div class="art-card deai-card p-4">
      <div class="flex-cb mb-4">
        <div class="min-w-0">
          <h3 class="text-base font-bold">公告列表</h3>
          <p class="text-xs text-g-500 mt-1">最近 20 条管理员公告；撤下是软删除，进回收站。</p>
        </div>
        <div style="display: flex; gap: var(--deai-space-1); flex-shrink: 0">
          <ElButton size="small" :disabled="!filteredRows.length" @click="exportBoardCsv">导出 CSV</ElButton>
          <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
        </div>
      </div>
      <ElInput v-model="query" placeholder="搜索公告标题或内容" clearable class="mb-4" style="width: 100%" />
      <div class="toolbar filter-toolbar">
        <ElButton
          v-for="opt in statusFilterOptions"
          :key="opt.value"
          :type="statusFilter === opt.value ? 'primary' : 'default'"
          size="small"
          @click="statusFilter = opt.value"
        >
          {{ opt.label }}
        </ElButton>
      </div>
      <p class="text-xs text-g-500">当前显示 {{ pagedRows.length }} 条 · 共 {{ filteredRows.length }} 条</p>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>

      <p v-if="loading && list.length === 0" class="text-sm text-g-500 mt-4">正在加载公告…</p>
      <p v-else-if="filteredRows.length === 0" class="text-sm text-g-500 mt-4">暂无公告</p>
      <ElTable v-else :data="pagedRows" class="mt-4" style="width: 100%">
        <ElTableColumn label="公告" min-width="200">
          <template #default="{ row }: { row: BoardRow }">
            <div class="cell-text">
              <b v-if="row.title">{{ row.title }} </b>{{ (row.content || '').slice(0, 80) }}
            </div>
            <div class="cell-sub">
              {{ (row.created_at || '').slice(0, 16).replace('T', ' ') }}
              {{ row.expires_at ? ` · 过期 ${row.expires_at.slice(0, 16).replace('T', ' ')}` : ' · 不过期' }}
              {{ row.popup_on_login || (row.popup_times ?? 0) > 0 ? ` · 弹窗${popLabel(row.popup_times)}` : '' }}
              {{ row.audience === 'app' ? ' · 仅软件版' : '' }}
              {{ isScheduled(row) ? ' · 到时前成员看不到' : '' }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="110">
          <template #default="{ row }: { row: BoardRow }">
            <ElTag :type="statusTag(row.status)">{{ statusLabel[row.status] }}</ElTag>
            <div v-if="isScheduled(row) && row.publish_at" class="cell-sub">定时 · {{ formatShanghai(row.publish_at) }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" min-width="200" fixed="right">
          <template #default="{ row }: { row: BoardRow }">
            <div class="row-actions">
              <ElButton v-if="row.status === 'draft'" size="small" @click="() => void publishDraft(row)">发布</ElButton>
              <ElButton size="small" @click="() => void togglePin(row)">{{ row.is_pinned ? '取消置顶' : '置顶' }}</ElButton>
              <ElButton size="small" @click="() => void cyclePopup(row)">弹窗：{{ popLabel(row.popup_times ?? (row.popup_on_login ? 1 : 0)) }}</ElButton>
              <ElButton size="small" @click="() => void cycleAudience(row)">受众：{{ row.audience === 'app' ? '仅软件版' : '全部' }}</ElButton>
              <ElButton v-if="isScheduled(row)" size="small" @click="() => void setSchedule(row, null)">取消定时，立即发布</ElButton>
              <ElButton v-else size="small" @click="openEditSchedule(row, false)">改定时（下线待发）</ElButton>
              <ElButton v-if="isScheduled(row)" size="small" @click="openEditSchedule(row, true)">改时间</ElButton>
              <ElButton size="small" type="danger" @click="() => void del(row.id)">撤下</ElButton>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
      <div v-if="filteredRows.length > 10" class="mt-4 flex justify-end">
        <ElPagination
          v-model:current-page="page"
          :page-size="10"
          layout="prev, pager, next"
          :total="filteredRows.length"
        />
      </div>
    </div>

    <!-- 修改发布时间 -->
    <ElDialog v-model="editDialogOpen" title="修改发布时间" width="min(420px, 92vw)" @closed="editingId = null">
      <div v-if="editingRow" class="mb-4 text-sm">
        <b v-if="editingRow.title">{{ editingRow.title }}<br /></b>{{ (editingRow.content || '').slice(0, 80) }}
      </div>
      <ElDatePicker v-model="editDate" type="datetime" placeholder="选择发布时间" style="width: 100%" />
      <p v-if="!editingScheduled" class="text-xs mt-4" style="color: var(--deai-danger)">确认后这条公告会先下线，到所选时间再自动发布。</p>
      <template #footer>
        <ElButton @click="editDialogOpen = false">取消</ElButton>
        <ElButton type="primary" @click="() => void confirmEditSchedule()">确认定时</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface BoardMessage {
    id: number
    author_id: string | null
    title: string | null
    content: string | null
    is_admin_msg: boolean | null
    is_draft?: boolean | null
    is_pinned: boolean | null
    publish_at: string | null
    expires_at: string | null
    popup_on_login: boolean | null
    popup_times: number | null
    audience: string | null
    created_at: string | null
    deleted_at?: string | null
  }
  type BoardStatus = 'draft' | 'scheduled' | 'published' | 'expired'
  type BoardRow = BoardMessage & { status: BoardStatus }

  const EXP_OPTIONS = [
    { value: '0', label: '不过期' },
    { value: '1', label: '1 天' },
    { value: '3', label: '3 天' },
    { value: '7', label: '7 天' },
    { value: '30', label: '30 天' }
  ]
  const POPUP_OPTIONS = [
    { value: '0', label: '不弹窗' },
    { value: '1', label: '弹1次' },
    { value: '2', label: '弹2次' },
    { value: '3', label: '弹3次' },
    { value: '999', label: '每次都弹' }
  ]
  const POP_CYCLE = ['0', '1', '2', '3', '999']
  const POP_LABELS: Record<string, string> = { '0': '关', '1': '1次', '2': '2次', '3': '3次', '999': '每次' }
  const statusLabel: Record<BoardStatus, string> = { draft: '草稿', scheduled: '定时中', published: '已发布', expired: '已过期' }

  const me = ref('')
  const isSuper = ref(false)
  const loading = ref(true)
  const msg = ref('')

  const bannerText = ref('把我们的青春，留在这里')
  const bannerUrl = ref('')
  const bannerBusy = ref(false)
  const bannerUploading = ref(false)
  const bannerFileRef = ref<HTMLInputElement | null>(null)

  const title = ref('')
  const text = ref('')
  const exp = ref('0')
  const popupTimes = ref('1')
  const audience = ref('all')
  const scheduleMode = ref<'now' | 'later'>('now')
  const scheduleDate = ref<Date>(defaultScheduleDate())
  const list = ref<BoardMessage[]>([])
  // 草稿字段随迁移上线：迁移前列不存在，草稿入口先隐藏（探测到列才显示），
  // 避免按不存在的列写库；后端 bm_sel 与触发器是真正的强制点。
  const draftReady = ref(false)

  const query = ref('')
  const statusFilter = ref<'all' | BoardStatus>('all')
  const page = ref(1)

  const editingId = ref<number | null>(null)
  const editDate = ref<Date>(defaultScheduleDate())
  const editDialogOpen = ref(false)

  function defaultScheduleDate(): Date {
    const d = new Date()
    d.setHours(d.getHours() + 1, 0, 0, 0)
    return d
  }
  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }
  function formatShanghai(iso: string): string {
    try {
      return new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    } catch {
      return iso
    }
  }
  function popLabel(v: number | null | undefined): string {
    return POP_LABELS[String(v ?? 0)] ?? '关'
  }
  function boardStatus(n: BoardMessage): BoardStatus {
    if (n.is_draft) return 'draft'
    if (n.publish_at && new Date(n.publish_at).getTime() > Date.now()) return 'scheduled'
    if (n.expires_at && new Date(n.expires_at).getTime() <= Date.now()) return 'expired'
    return 'published'
  }
  function isScheduled(n: BoardMessage): boolean {
    return !n.is_draft && !!n.publish_at && new Date(n.publish_at).getTime() > Date.now()
  }
  function statusTag(status: BoardStatus): 'info' | 'success' | 'warning' | 'danger' {
    return status === 'draft' ? 'info' : status === 'scheduled' ? 'warning' : status === 'published' ? 'success' : 'danger'
  }

  // 旧站 lib/media 的 downscaleImage 内联最小实现：上传前压到最宽 1600，避免原图拖慢首页。
  async function downscaleImage(file: File, maxWidth: number, quality: number): Promise<File> {
    const bitmap = await createImageBitmap(file)
    if (bitmap.width <= maxWidth) {
      bitmap.close()
      return file
    }
    const scale = maxWidth / bitmap.width
    const canvas = document.createElement('canvas')
    canvas.width = maxWidth
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close()
      return file
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, file.type || 'image/jpeg', quality))
    if (!blob) return file
    return new File([blob], file.name, { type: blob.type })
  }

  // 旧站 lib/dbColumns 的 tableHasColumn 内联最小实现：直接按列探测，
  // 只有「列不存在」(42703) 才判为未就绪，其他错误按就绪处理（主查询会另行报错）。
  async function detectDraftColumn(): Promise<boolean> {
    const { error } = await supabase.from('board_messages').select('is_draft').limit(1)
    if (!error) return true
    return (error as { code?: string }).code !== '42703'
  }

  const counts = computed(() => ({
    draft: list.value.filter((n) => boardStatus(n) === 'draft').length,
    scheduled: list.value.filter((n) => boardStatus(n) === 'scheduled').length,
    published: list.value.filter((n) => boardStatus(n) === 'published').length,
    expired: list.value.filter((n) => boardStatus(n) === 'expired').length
  }))

  const statusFilterOptions = computed<Array<{ value: 'all' | BoardStatus; label: string }>>(() => {
    const base: Array<{ value: 'all' | BoardStatus; label: string }> = [
      { value: 'all', label: `全部 ${list.value.length}` },
      { value: 'scheduled', label: `定时中 ${counts.value.scheduled}` },
      { value: 'published', label: `已发布 ${counts.value.published}` },
      { value: 'expired', label: `已过期 ${counts.value.expired}` }
    ]
    if (draftReady.value) base.splice(1, 0, { value: 'draft', label: `草稿 ${counts.value.draft}` })
    return base
  })

  const rows = computed<BoardRow[]>(() => list.value.map((n) => ({ ...n, status: boardStatus(n) })))
  const filteredRows = computed<BoardRow[]>(() => {
    const q = query.value.trim().toLocaleLowerCase()
    return rows.value.filter((n) => {
      if (statusFilter.value !== 'all' && n.status !== statusFilter.value) return false
      if (!q) return true
      return `${n.title ?? ''} ${n.content ?? ''}`.toLocaleLowerCase().includes(q)
    })
  })
  const pagedRows = computed<BoardRow[]>(() => filteredRows.value.slice((page.value - 1) * 10, page.value * 10))
  const editingRow = computed<BoardRow | null>(() => {
    if (editingId.value === null) return null
    return rows.value.find((n) => n.id === editingId.value) ?? null
  })
  const editingScheduled = computed<boolean>(() => !!editingRow.value && isScheduled(editingRow.value))

  watch(statusFilter, () => {
    page.value = 1
  })
  watch(query, () => {
    page.value = 1
  })

  async function load() {
    loading.value = true
    const { data, error } = await supabase
      .from('board_messages')
      .select('*')
      .eq('is_admin_msg', true)
      .is('deleted_at', null)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(20)
    loading.value = false
    if (error) {
      msg.value = '公告加载失败：' + errMsg(error)
      return
    }
    list.value = (data ?? []) as BoardMessage[]
  }

  function exportBoardCsv(): void {
    if (!filteredRows.value.length) return
    const header = ['标题', '内容', '状态', '置顶', '受众', '创建时间', '发布时间', '过期时间']
    const lines = filteredRows.value.map((r) => [
      r.title || '',
      r.content || '',
      statusLabel[r.status],
      r.is_pinned ? '是' : '否',
      r.audience === 'app' ? '仅软件版' : '全部',
      r.created_at || '',
      r.publish_at || '',
      r.expires_at || ''
    ])
    const csv =
      '\uFEFF' +
      [header, ...lines].map((row) => row.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = '公告列表-' + new Date().toISOString().slice(0, 10) + '.csv'
    link.click()
    URL.revokeObjectURL(url)
    void logAdminAction('board_list_export', { count: filteredRows.value.length }).catch(() => undefined)
  }

  async function loadBanner() {
    const { data } = await supabase
      .from('site_settings')
      .select('key,value')
      .in('key', ['home_banner_text', 'home_banner_url'])
    ;(data ?? []).forEach((x: { key: string; value: string | null }) => {
      if (x.key === 'home_banner_text') bannerText.value = x.value || '把我们的青春，留在这里'
      if (x.key === 'home_banner_url') bannerUrl.value = x.value || ''
    })
  }

  async function saveBanner(urlOverride?: string) {
    bannerBusy.value = true
    let failure = ''
    for (const item of [
      { key: 'home_banner_text', value: bannerText.value.trim().slice(0, 100) || '把我们的青春，留在这里' },
      { key: 'home_banner_url', value: (urlOverride ?? bannerUrl.value).trim() }
    ]) {
      const { data: found, error: readError } = await supabase
        .from('site_settings')
        .select('key')
        .eq('key', item.key)
        .maybeSingle()
      if (readError) {
        failure = errMsg(readError)
        break
      }
      const result = found
        ? await supabase.from('site_settings').update({ value: item.value }).eq('key', item.key)
        : await supabase.from('site_settings').insert(item)
      if (result.error) {
        failure = errMsg(result.error)
        break
      }
    }
    bannerBusy.value = false
    if (failure) ElMessage.error('横幅保存失败：' + failure)
    else ElMessage.success('首页横幅设置已保存')
  }

  async function removeBannerImage() {
    bannerUrl.value = ''
    await saveBanner('')
  }

  // 直接上传图片做横幅：传到公开桶 site-assets（仅管理员可写），拿到
  // 公开地址后自动填入并保存，不用再去别处找图床链接。
  async function uploadBanner(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      ElMessage.warning('请选择图片文件。')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      ElMessage.warning('图片不能超过 5MB，请压缩后再传。')
      return
    }
    bannerUploading.value = true
    const uploadFile = await downscaleImage(file, 1600, 0.85)
    const ext = (uploadFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
    const path = `banner/${Date.now()}.${ext}`
    const { error } = await supabase.storage
      .from('site-assets')
      .upload(path, uploadFile, { contentType: uploadFile.type, upsert: false })
    if (error) {
      bannerUploading.value = false
      ElMessage.error('图片上传失败：' + errMsg(error))
      return
    }
    const { data } = supabase.storage.from('site-assets').getPublicUrl(path)
    bannerUploading.value = false
    bannerUrl.value = data.publicUrl
    await saveBanner(data.publicUrl)
  }

  function onBannerFileChange(e: Event) {
    const input = e.target as HTMLInputElement
    void uploadBanner(input.files?.[0])
    input.value = ''
  }

  async function post(asDraft = false) {
    const c = text.value.trim()
    if (!c) {
      ElMessage.warning('先写点公告内容')
      return
    }
    const days = parseInt(exp.value, 10)
    const pt = parseInt(popupTimes.value, 10)
    // 草稿不带发布时间：publish_at 留空，发布时再按所选时间发布。
    const publishAt = asDraft ? null : scheduleMode.value === 'later' ? scheduleDate.value.toISOString() : null
    const { error } = await supabase.from('board_messages').insert({
      author_id: me.value,
      title: title.value.trim().slice(0, 60) || null,
      content: c.slice(0, 500),
      is_admin_msg: true,
      expires_at: days > 0 ? new Date(Date.now() + days * 864e5).toISOString() : null,
      publish_at: publishAt,
      popup_on_login: pt > 0,
      popup_times: pt,
      audience: audience.value,
      ...(asDraft ? { is_draft: true } : {})
    })
    if (!error) {
      await logAdminAction(asDraft ? 'notice_draft_save' : 'notice_post', {
        len: c.length,
        popup_times: pt,
        audience: audience.value,
        publish_at: publishAt
      }).catch(() => undefined)
      title.value = ''
      text.value = ''
      exp.value = '0'
      popupTimes.value = '1'
      audience.value = 'all'
      scheduleMode.value = 'now'
      scheduleDate.value = defaultScheduleDate()
      await load()
      ElMessage.success(
        asDraft
          ? '草稿已保存（只有管理员能看到，发布后成员才看得到）'
          : publishAt && new Date(publishAt).getTime() > Date.now()
            ? `公告已定时，将于 ${formatShanghai(publishAt)} 自动发布`
            : '公告已发布'
      )
    } else {
      ElMessage.error('发布失败：' + errMsg(error))
    }
  }

  async function publishDraft(n: BoardMessage) {
    // 草稿改发布：只清 is_draft；若之前设了定时时间，保留它（到时自动发布）。
    const { error } = await supabase.from('board_messages').update({ is_draft: false }).eq('id', n.id)
    if (!error) {
      await logAdminAction('notice_draft_publish', { id: n.id }).catch(() => undefined)
      await load()
      ElMessage.success(
        n.publish_at && new Date(n.publish_at).getTime() > Date.now()
          ? `已发布（定时，将于 ${formatShanghai(n.publish_at)} 公开）`
          : '草稿已发布'
      )
    } else {
      ElMessage.error('失败：' + errMsg(error))
    }
  }

  async function setSchedule(n: BoardMessage, iso: string | null) {
    const { error } = await supabase.from('board_messages').update({ publish_at: iso }).eq('id', n.id)
    if (!error) {
      await logAdminAction('notice_schedule_set', { id: n.id, publish_at: iso }).catch(() => undefined)
      editingId.value = null
      editDialogOpen.value = false
      await load()
      ElMessage.success(
        iso && new Date(iso).getTime() > Date.now()
          ? `已定时，将于 ${formatShanghai(iso)} 发布（到时前成员看不到）`
          : '已立即发布'
      )
    } else {
      ElMessage.error('失败：' + errMsg(error))
    }
  }

  function openEditSchedule(n: BoardMessage, useCurrent: boolean) {
    editingId.value = n.id
    editDate.value = useCurrent && n.publish_at ? new Date(n.publish_at) : defaultScheduleDate()
    editDialogOpen.value = true
  }

  async function confirmEditSchedule() {
    if (!editingRow.value) return
    await setSchedule(editingRow.value, editDate.value.toISOString())
  }

  async function togglePin(n: BoardMessage) {
    const { error } = await supabase
      .from('board_messages')
      .update({ is_pinned: !n.is_pinned })
      .eq('id', n.id)
    if (!error) {
      await logAdminAction(n.is_pinned ? 'notice_unpin' : 'notice_pin', { id: n.id }).catch(() => undefined)
      await load()
    } else {
      ElMessage.error('失败：' + errMsg(error))
    }
  }

  async function cyclePopup(n: BoardMessage) {
    const cur = String(n.popup_times ?? (n.popup_on_login ? 1 : 0))
    const next = POP_CYCLE[(POP_CYCLE.indexOf(cur) + 1) % POP_CYCLE.length] as string
    const pt = parseInt(next, 10)
    const { error } = await supabase
      .from('board_messages')
      .update({ popup_on_login: pt > 0, popup_times: pt })
      .eq('id', n.id)
    if (!error) {
      await logAdminAction('notice_popup_set', { id: n.id, times: pt }).catch(() => undefined)
      await load()
    } else {
      ElMessage.error('失败：' + errMsg(error))
    }
  }

  async function cycleAudience(n: BoardMessage) {
    const next = n.audience === 'app' ? 'all' : 'app'
    const { error } = await supabase.from('board_messages').update({ audience: next }).eq('id', n.id)
    if (!error) {
      await logAdminAction('notice_audience_set', { id: n.id, audience: next }).catch(() => undefined)
      await load()
    } else {
      ElMessage.error('失败：' + errMsg(error))
    }
  }

  async function del(id: number) {
    try {
      await ElMessageBox.confirm('删除这条公告？', '确认删除', { type: 'warning', confirmButtonText: '确认删除' })
    } catch {
      return
    }
    // 软删除进回收站
    const { error } = await supabase
      .from('board_messages')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
    if (!error) {
      await logAdminAction('notice_hide', { id }).catch(() => undefined)
      await load()
    } else {
      ElMessage.error('失败：' + errMsg(error))
    }
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    const {
      data: { user }
    } = await supabase.auth.getUser()
    me.value = user?.id ?? ''
    await load()
    draftReady.value = await detectDraftColumn()
    await loadBanner()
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

  .field {
    margin-bottom: var(--deai-space-2);
  }

  .field label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    margin-bottom: var(--deai-space-1);
  }

  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 8px;
  }

  /* 状态筛选按钮等宽排布：窄屏下按列对齐换行，不再参差 */
  .filter-toolbar {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  }

  .filter-toolbar .el-button {
    width: 100%;
    margin-left: 0;
  }

  .cell-text {
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .cell-sub {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    margin-top: 4px;
  }

  .row-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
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
    flex-shrink: 0;
  }

  .detail-row .detail-value {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: right;
  }
</style>
