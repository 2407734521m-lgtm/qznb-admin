<template>
  <div class="admin-storage-files-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">附件管理</h3>
          <p class="text-xs text-g-500 mt-1">
            8 个存储桶的文件浏览、孤儿清理与重复清理。文件列表、孤儿判定、重复分组与用量全部走后端 RPC；
            删除先由后端复核（被引用的拒绝），再清 S3 实体；删除记录在日志页签筛
            delete_storage_files / reassign_file_reference 可见。
          </p>
          <p class="text-xs text-g-500 mt-1">来源：FileBrowser Quantum 文件管理界面思路（Apache-2.0），只借思路，本页全部自写，详见仓库根目录 THIRD_PARTY_NOTICES.md。</p>
        </div>
        <ElButton :loading="usageLoading" @click="() => void reloadAll()">刷新数据</ElButton>
      </div>
      <p v-if="!isSuper && roleChecked" class="text-sm mt-2" style="color: var(--deai-danger)">附件管理仅超管可用，当前账号不是超管。</p>
      <p v-if="pinBlocked" class="text-sm mt-2" style="color: var(--deai-danger)">
        当前会话未完成二级验证（42501），请先完成二级验证再使用附件管理。全部接口只许超管。
      </p>
      <p v-if="usageErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ usageErr }}</p>
      <div class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ usage.total_files.toLocaleString('zh-CN') }}</div>
          <div class="stat-label">总文件数</div>
          <div class="stat-hint">8 个桶合计（生产库约 274 个对象可作对照）</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ formatBytes(usage.total_bytes) }}</div>
          <div class="stat-label">总大小</div>
          <div class="stat-hint">8 个桶合计（生产库约 281 MB 可作对照）</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ orphanTotal.toLocaleString('zh-CN') }}</div>
          <div class="stat-label">孤儿文件（当前桶）</div>
          <div class="stat-hint">无任何引用的文件，可批量删除</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ duplicateGroups.length }}</div>
          <div class="stat-label">重复分组</div>
          <div class="stat-hint">同桶同内容 / 疑似重复的分组数</div>
        </div>
      </div>
      <div class="chips-row">
        <span class="text-xs text-g-500">各桶用量：</span>
        <ElTag
          v-for="b in usage.buckets"
          :key="b.bucket"
          size="small"
          effect="plain"
          :type="b.file_count === 0 ? 'info' : undefined"
        >
          {{ bucketLabel(b.bucket) }} · {{ b.file_count.toLocaleString() }} 个 · {{ formatBytes(b.total_bytes) }}
        </ElTag>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <ElTabs v-model="activeTab">
        <!-- 464 文件列表 + 465 引用标识 + 471 目录树浏览 + 预览 -->
        <ElTabPane label="文件浏览" name="browse">
          <div class="toolbar">
            <ElSelect v-model="browseBucket" size="small" style="width: 170px" aria-label="选择存储桶" @change="onBrowseBucketChange">
              <ElOption v-for="b in STORAGE_BUCKETS" :key="b" :label="`${bucketLabel(b)}（${b}）`" :value="b" />
            </ElSelect>
            <ElButton size="small" :disabled="!browsePrefix" @click="goParentFolder">上级目录</ElButton>
            <ElInput
              v-model="prefixInput"
              placeholder="输入目录前缀，如 2026/12/"
              size="small"
              style="width: 200px"
              clearable
              aria-label="按目录前缀跳转"
              @keyup.enter="jumpToPrefix"
            />
            <ElButton size="small" @click="jumpToPrefix">跳转</ElButton>
            <ElInput
              v-model="browseSearch"
              placeholder="按文件名过滤当前页"
              size="small"
              style="width: 200px"
              clearable
              aria-label="按文件名过滤"
            />
            <ElSelect v-model="browseKind" size="small" style="width: 130px" aria-label="按类型筛选">
              <ElOption v-for="o in FILE_KIND_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
            </ElSelect>
            <ElSelect v-model="browseSort" size="small" style="width: 140px" aria-label="排序">
              <ElOption label="时间倒序" value="time-desc" />
              <ElOption label="时间正序" value="time-asc" />
              <ElOption label="大小倒序" value="size-desc" />
              <ElOption label="大小正序" value="size-asc" />
            </ElSelect>
            <ElButton size="small" :loading="refChecking" @click="() => void batchCheckCurrentPage()">批量查引用（当前页）</ElButton>
          </div>
          <div class="breadcrumb mt-4">
            <span class="text-xs text-g-500">当前目录：</span>
            <ElButton size="small" link type="primary" @click="goToPrefix('')">根目录</ElButton>
            <template v-for="(seg, i) in prefixSegments" :key="i">
              <span class="text-xs text-g-500">/</span>
              <ElButton size="small" link type="primary" @click="goToPrefix(prefixSegments.slice(0, i + 1).join('/') + '/')">{{ seg }}</ElButton>
            </template>
            <span v-if="browsePrefix" class="text-xs text-g-500">（{{ browseBucket }}）</span>
          </div>
          <div v-if="subfolders.length > 0" class="chips-row">
            <span class="text-xs text-g-500">子目录：</span>
            <ElButton v-for="f in subfolders" :key="f" size="small" @click="goToPrefix(browsePrefix + f + '/')">
              {{ f }} /
            </ElButton>
          </div>
          <p v-if="browseErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ browseErr }}</p>
          <p v-if="browseLoading && browseRows.length === 0 && !browseErr" class="text-sm text-g-500 mt-4">正在读取文件…</p>
          <ElTable
            v-if="browseRows.length > 0 || !browseLoading"
            :data="browseVisibleRows"
            style="width: 100%"
            class="mt-4"
            :empty-text="browseRows.length === 0 ? '这个目录下没有文件。' : '当前筛选下没有文件。'"
          >
            <ElTableColumn label="文件" min-width="260">
              <template #default="{ row }">
                <strong>{{ row.name }}</strong>
                <div class="cell-sub">{{ row.path }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="大小" width="100">
              <template #default="{ row }">{{ formatBytes(row.size) }}</template>
            </ElTableColumn>
            <ElTableColumn label="类型" width="90">
              <template #default="{ row }">{{ kindLabel(fileKindOf(row)) }}</template>
            </ElTableColumn>
            <ElTableColumn label="上传人" width="120">
              <template #default="{ row }">{{ personName(row.uploader || row.owner) }}</template>
            </ElTableColumn>
            <ElTableColumn label="上传时间" width="150">
              <template #default="{ row }">{{ (row.created_at || '').slice(0, 16).replace('T', ' ') || '—' }}</template>
            </ElTableColumn>
            <ElTableColumn label="引用状态" width="130">
              <template #default="{ row }">
                <ElTag v-if="refState(row.path).state === 'checking'" size="small" effect="plain">检查中…</ElTag>
                <ElTag v-else-if="refState(row.path).state === 'referenced'" size="small" type="success" effect="plain">
                  被引用 {{ refState(row.path).count }} 处
                </ElTag>
                <ElTag v-else-if="refState(row.path).state === 'orphan'" size="small" type="warning" effect="plain">孤儿</ElTag>
                <ElTag v-else-if="refState(row.path).state === 'error'" size="small" type="danger" effect="plain">检查失败</ElTag>
                <ElTag v-else size="small" type="info" effect="plain">未检查</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="170">
              <template #default="{ row }">
                <ElButton size="small" @click="() => void openPreview(row)">预览</ElButton>
                <ElButton size="small" :loading="refState(row.path).state === 'checking'" @click="() => void checkOne(row)">查引用</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
          <div class="load-more">
            <ElPagination
              :current-page="browsePage"
              :page-size="PAGE_SIZE"
              :total="browseTotal"
              layout="total, prev, pager, next"
              @current-change="onBrowsePageChange"
            />
          </div>
          <p class="text-xs text-g-500 mt-2">本页只显示当前目录的直接子项；深层文件请进子目录查看。引用状态只对当前页批量查，不对整桶循环。</p>
        </ElTabPane>

        <!-- 467 孤儿文件 + 468 批量删除 -->
        <ElTabPane label="孤儿文件" name="orphans">
          <div class="toolbar">
            <ElSelect v-model="orphanBucket" size="small" style="width: 170px" aria-label="选择存储桶" @change="onOrphanBucketChange">
              <ElOption v-for="b in STORAGE_BUCKETS" :key="b" :label="`${bucketLabel(b)}（${b}）`" :value="b" />
            </ElSelect>
            <ElSelect v-model="orphanKind" size="small" style="width: 130px" aria-label="按类型筛选">
              <ElOption v-for="o in FILE_KIND_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
            </ElSelect>
            <ElSelect v-model="orphanSort" size="small" style="width: 140px" aria-label="排序">
              <ElOption label="时间倒序" value="time-desc" />
              <ElOption label="时间正序" value="time-asc" />
              <ElOption label="大小倒序" value="size-desc" />
              <ElOption label="大小正序" value="size-asc" />
            </ElSelect>
            <ElButton
              type="danger"
              size="small"
              :disabled="orphanSelection.length === 0"
              :loading="deleting"
              @click="() => void deleteSelectedOrphans()"
            >
              批量删除（{{ orphanSelection.length }}）
            </ElButton>
            <ElButton size="small" :loading="orphanLoading" @click="() => void loadOrphans()">刷新</ElButton>
            <span class="text-xs text-g-500">共 {{ orphanTotal.toLocaleString('zh-CN') }} 个孤儿文件</span>
          </div>
          <div v-if="lastDeleteResult" class="delete-result mt-4">
            <div class="flex-cb">
              <strong class="text-sm">上次删除结果</strong>
              <ElButton size="small" link @click="lastDeleteResult = null">关闭</ElButton>
            </div>
            <p class="text-xs mt-1">已删 {{ lastDeleteResult.deleted.length }} 个；被拒绝 {{ lastDeleteResult.rejected.length }} 个；审计 #{{ lastDeleteResult.audit_id ?? '—' }}。</p>
            <p v-if="lastDeleteResult.storageError" class="text-xs mt-1" style="color: var(--deai-danger)">
              注意：数据库记录已删，但 S3 实体清理失败：{{ lastDeleteResult.storageError }}。请稍后在存储桶里手动清理，不要当作已删干净。
            </p>
            <p v-else-if="lastDeleteResult.deleted.length > 0" class="text-xs mt-1">S3 实体已随记录一起清理。</p>
            <div v-for="r in lastDeleteResult.rejected" :key="r.path" class="text-xs mt-1">
              {{ r.path }} —— {{ rejectReasonLabel(r) }}
            </div>
          </div>
          <p v-if="orphanErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ orphanErr }}</p>
          <p v-if="orphanLoading && orphanRows.length === 0 && !orphanErr" class="text-sm text-g-500 mt-4">正在读取孤儿文件…</p>
          <ElTable
            v-if="orphanRows.length > 0 || !orphanLoading"
            :data="orphanVisibleRows"
            style="width: 100%"
            class="mt-4"
            :empty-text="orphanRows.length === 0 ? '这个桶没有孤儿文件。' : '当前筛选下没有孤儿文件。'"
            @selection-change="onOrphanSelect"
          >
            <ElTableColumn type="selection" width="45" />
            <ElTableColumn label="文件" min-width="260">
              <template #default="{ row }">
                <strong>{{ row.name }}</strong>
                <div class="cell-sub">{{ row.path }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="大小" width="100">
              <template #default="{ row }">{{ formatBytes(row.size) }}</template>
            </ElTableColumn>
            <ElTableColumn label="类型" width="90">
              <template #default="{ row }">{{ kindLabel(fileKindOf(row)) }}</template>
            </ElTableColumn>
            <ElTableColumn label="上传人" width="120">
              <template #default="{ row }">{{ personName(row.uploader || row.owner) }}</template>
            </ElTableColumn>
            <ElTableColumn label="上传时间" width="150">
              <template #default="{ row }">{{ (row.created_at || '').slice(0, 16).replace('T', ' ') || '—' }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="170">
              <template #default="{ row }">
                <ElButton size="small" @click="() => void openPreview(row)">预览</ElButton>
                <ElButton size="small" type="danger" :loading="deleting" @click="() => void deleteOneOrphan(row)">删除</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
          <div class="load-more">
            <ElPagination
              :current-page="orphanPage"
              :page-size="PAGE_SIZE"
              :total="orphanTotal"
              layout="total, prev, pager, next"
              @current-change="onOrphanPageChange"
            />
          </div>
          <p class="text-xs text-g-500 mt-2">删除前会先把待删清单下载成 JSON 备份文件给你存着；确认后后端先复核，被引用的会拒绝并逐个返回原因；删完再清 S3 实体。</p>
        </ElTabPane>

        <!-- 466 重复文件 + 469 保留这份 -->
        <ElTabPane label="重复文件" name="duplicates">
          <div class="toolbar">
            <ElSelect v-model="dupBucket" size="small" style="width: 170px" aria-label="选择存储桶" @change="() => void loadDuplicates()">
              <ElOption label="全部桶" value="" />
              <ElOption v-for="b in STORAGE_BUCKETS" :key="b" :label="`${bucketLabel(b)}（${b}）`" :value="b" />
            </ElSelect>
            <ElButton size="small" :loading="dupLoading" @click="() => void loadDuplicates()">刷新</ElButton>
            <span class="text-xs text-g-500">共 {{ duplicateGroups.length }} 组</span>
          </div>
          <div v-if="lastDupResult" class="delete-result mt-4">
            <div class="flex-cb">
              <strong class="text-sm">上次保留操作结果</strong>
              <ElButton size="small" link @click="lastDupResult = null">关闭</ElButton>
            </div>
            <div v-for="(line, i) in lastDupResult.lines" :key="i" class="text-xs mt-1">{{ line }}</div>
          </div>
          <p v-if="dupErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ dupErr }}</p>
          <p v-if="dupLoading && duplicateGroups.length === 0 && !dupErr" class="text-sm text-g-500 mt-4">正在读取重复文件…</p>
          <p v-if="!dupLoading && duplicateGroups.length === 0 && !dupErr" class="text-sm text-g-500 mt-4">没有发现重复文件。</p>
          <div v-for="g in duplicateGroups" :key="`${g.bucket}:${g.etag ?? g.size}:${g.files[0]?.path ?? ''}`" class="art-card deai-card dup-group mt-4">
            <div class="flex-cb">
              <div>
                <strong>{{ bucketLabel(g.bucket) }} · {{ g.kind === 'duplicate' ? '重复' : '疑似重复' }} · {{ g.file_count }} 份</strong>
                <span class="text-xs text-g-500">　共 {{ formatBytes(g.size) }} / 份</span>
                <span v-if="g.etag" class="text-xs text-g-500">　eTag {{ g.etag.slice(0, 12) }}…</span>
              </div>
              <ElTag size="small" :type="g.kind === 'duplicate' ? 'warning' : 'info'" effect="plain">
                {{ g.kind === 'duplicate' ? '同桶同 eTag' : 'eTag 为空，按桶 + 大小 + 后缀判定' }}
              </ElTag>
            </div>
            <div v-for="f in g.files" :key="f.path" class="dup-file">
              <div class="dup-file-main">
                <strong>{{ baseName(f.path) }}</strong>
                <span class="cell-sub">{{ f.path }}</span>
                <span class="text-xs text-g-500">{{ formatBytes(f.size) }} · {{ (f.created_at || '').slice(0, 16).replace('T', ' ') || '—' }}</span>
              </div>
              <div class="dup-file-tags">
                <ElTag v-if="f.is_derived" size="small" type="info" effect="plain">派生小图（_128 / _480）</ElTag>
                <ElTag v-if="f.referenced" size="small" type="success" effect="plain">被引用</ElTag>
                <ElTag v-else size="small" type="warning" effect="plain">未被引用</ElTag>
                <ElButton
                  size="small"
                  :disabled="g.files.length < 2 || keepingPath === f.path"
                  :loading="keepingPath === f.path"
                  @click="() => void keepDuplicateFile(g, f.path)"
                >
                  保留这份
                </ElButton>
              </div>
            </div>
            <p class="text-xs text-g-500 mt-2">“保留这份”会先把其他份的引用改到这份，再删除其余份（数据库记录 + S3 实体）。改引用失败的那份不会被删。</p>
          </div>
        </ElTabPane>
      </ElTabs>
    </div>

    <!-- 预览：图片直接看，视频 / 音频给播放控件，其他类型只显示文件信息 -->
    <ElDialog v-model="previewOpen" :title="previewRow ? previewRow.name : '预览'" width="640px" destroy-on-close>
      <template v-if="previewRow">
        <p class="text-xs text-g-500">{{ previewRow.bucket }} / {{ previewRow.path }}</p>
        <p class="text-xs text-g-500 mt-1">{{ kindLabel(previewKind) }} · {{ formatBytes(previewRow.size) }} · {{ previewRow.mimetype || '未知类型' }}</p>
        <div v-if="previewLoading" class="text-sm text-g-500 mt-4">正在取预览地址…</div>
        <p v-else-if="previewErr" class="text-sm mt-4" style="color: var(--deai-danger)">{{ previewErr }}</p>
        <template v-else-if="previewKind === 'image' && previewSrc">
          <img :src="previewSrc" :alt="previewRow.name" class="preview-media mt-4" />
        </template>
        <video v-else-if="previewKind === 'video' && previewSrc" :src="previewSrc" controls class="preview-media mt-4" />
        <audio v-else-if="previewKind === 'audio' && previewSrc" :src="previewSrc" controls class="mt-4" style="width: 100%" />
        <p v-else-if="previewKind === 'other'" class="text-sm text-g-500 mt-4">
          这个类型没有在线预览，只显示文件信息：上传人 {{ personName(previewRow.uploader || previewRow.owner) }}，上传时间
          {{ (previewRow.created_at || '').slice(0, 16).replace('T', ' ') || '—' }}。
        </p>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    STORAGE_BUCKETS,
    FILE_KIND_OPTIONS,
    baseName,
    bucketLabel,
    checkFileReferences,
    checkFileReferencesPage,
    deleteStorageFiles,
    downloadJsonFile,
    findDuplicateFiles,
    formatBytes,
    fileKindOf,
    getStorageUsage,
    kindLabel,
    listOrphanFiles,
    listStorageFiles,
    previewUrl,
    reassignFileReference,
    removeStorageObjects,
    rpcErrMsg,
    type BucketUsage,
    type DeleteRejected,
    type DuplicateGroup,
    type FileKind,
    type FileReference,
    type StorageFileRow
  } from '@/utils/storageFiles'

  /**
   * 附件管理（工单 #55 第 7 批 wo55-464~472）：文件浏览 + 孤儿清理 + 重复清理。
   * 全部只许超管，未完成二级 PIN 的会话会报 42501，前端只提示去完成二级验证，
   * 不伪造会话、不绕门验证。删除审计由后端 RPC 内写（log_admin_action_id），
   * 前端不再重复记一条，日志页签筛 delete_storage_files / reassign_file_reference 可见。
   * 目录树说明：后端没有“列子目录” RPC，子目录从当前页文件路径的第一段派生；
   * 面包屑 + 子目录 chips 即本页的目录树浏览（FileBrowser Quantum 三段式导航的思路，
   * 按本站后端适配）。
   */

  const PAGE_SIZE = 50
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

  const isSuper = ref(false)
  const roleChecked = ref(false)
  const pinBlocked = ref(false)
  const names = ref<Record<string, string>>({})

  const activeTab = ref<'browse' | 'orphans' | 'duplicates'>('browse')

  // 470 用量
  const usage = ref<{ buckets: BucketUsage[]; total_files: number; total_bytes: number }>({
    buckets: [],
    total_files: 0,
    total_bytes: 0
  })
  const usageLoading = ref(false)
  const usageErr = ref('')

  // 464/465/471 文件浏览
  const browseBucket = ref('media')
  const browsePrefix = ref('')
  const prefixInput = ref('')
  const browsePage = ref(1)
  const browseTotal = ref(0)
  const browseRows = ref<StorageFileRow[]>([])
  const browseLoading = ref(false)
  const browseErr = ref('')
  const browseSearch = ref('')
  const browseKind = ref<FileKind | 'all'>('all')
  const browseSort = ref<'time-desc' | 'time-asc' | 'size-desc' | 'size-asc'>('time-desc')
  const refChecking = ref(false)
  type RefState = {
    state: 'unknown' | 'checking' | 'referenced' | 'orphan' | 'error'
    count: number
    refs: FileReference[]
    error: string | null
  }
  const refMap = ref<Record<string, RefState>>({})

  // 467/468 孤儿文件
  const orphanBucket = ref('media')
  const orphanPage = ref(1)
  const orphanTotal = ref(0)
  const orphanRows = ref<StorageFileRow[]>([])
  const orphanLoading = ref(false)
  const orphanErr = ref('')
  const orphanKind = ref<FileKind | 'all'>('all')
  const orphanSort = ref<'time-desc' | 'time-asc' | 'size-desc' | 'size-asc'>('time-desc')
  const orphanSelection = ref<StorageFileRow[]>([])
  const deleting = ref(false)
  const lastDeleteResult = ref<{
    deleted: string[]
    rejected: DeleteRejected[]
    audit_id: number | string | null
    storageError: string | null
  } | null>(null)

  // 466/469 重复文件
  const dupBucket = ref('')
  const duplicateGroups = ref<DuplicateGroup[]>([])
  const dupLoading = ref(false)
  const dupErr = ref('')
  const keepingPath = ref<string | null>(null)
  const lastDupResult = ref<{ lines: string[] } | null>(null)

  // 预览
  const previewOpen = ref(false)
  const previewRow = ref<StorageFileRow | null>(null)
  const previewKind = ref<FileKind>('other')
  const previewSrc = ref<string | null>(null)
  const previewLoading = ref(false)
  const previewErr = ref('')

  const personName = (id: string | null | undefined): string => {
    if (!id) return '—'
    return names.value[id] || id
  }

  const refState = (path: string): RefState =>
    refMap.value[path] ?? { state: 'unknown', count: 0, refs: [], error: null }

  const prefixSegments = computed(() => browsePrefix.value.replace(/\/$/, '').split('/').filter(Boolean))

  /** 当前页行里相对前缀还有深度的第一段 = 子目录（后端无列目录 RPC，从路径派生）。 */
  const subfolders = computed(() => {
    const set = new Set<string>()
    browseRows.value.forEach((r) => {
      const rel = browsePrefix.value ? r.path.slice(browsePrefix.value.length) : r.path
      const i = rel.indexOf('/')
      if (i > 0) set.add(rel.slice(0, i))
    })
    return [...set].sort()
  })

  /** 只显示当前目录的直接子项（相对路径不含 '/' 的行）；深层文件在子目录里。 */
  const browseVisibleRows = computed(() => {
    const q = browseSearch.value.trim().toLowerCase()
    const rows = browseRows.value.filter((r) => {
      const rel = browsePrefix.value ? r.path.slice(browsePrefix.value.length) : r.path
      if (rel.includes('/')) return false
      if (q && !(r.name || '').toLowerCase().includes(q) && !r.path.toLowerCase().includes(q)) return false
      if (browseKind.value !== 'all' && fileKindOf(r) !== browseKind.value) return false
      return true
    })
    return [...rows].sort((a, b) => {
      if (browseSort.value === 'size-desc') return (b.size ?? 0) - (a.size ?? 0)
      if (browseSort.value === 'size-asc') return (a.size ?? 0) - (b.size ?? 0)
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0
      return browseSort.value === 'time-asc' ? ta - tb : tb - ta
    })
  })

  const orphanVisibleRows = computed(() => {
    const filtered = orphanRows.value.filter((r) => orphanKind.value === 'all' || fileKindOf(r) === orphanKind.value)
    return [...filtered].sort((a, b) => {
      if (orphanSort.value === 'size-desc') return (b.size ?? 0) - (a.size ?? 0)
      if (orphanSort.value === 'size-asc') return (a.size ?? 0) - (b.size ?? 0)
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0
      return orphanSort.value === 'time-asc' ? ta - tb : tb - ta
    })
  })

  function notePinBlocked(code: string | null): void {
    if (code === '42501') pinBlocked.value = true
  }

  async function resolveNames(rows: StorageFileRow[]): Promise<void> {
    const ids = [...new Set(rows.flatMap((r) => [r.owner, r.uploader]).filter((x): x is string => !!x && UUID_RE.test(x) && !names.value[x]))]
    if (!ids.length) return
    const { data: profs } = await supabase.from('profiles').select('id, username, display_name').in('id', ids)
    const map: Record<string, string> = {}
    ;(profs || []).forEach((p: { id: string; username?: string | null; display_name?: string | null }) => {
      map[p.id] = p.display_name || p.username || p.id
    })
    names.value = { ...names.value, ...map }
  }

  async function loadUsage(): Promise<void> {
    usageLoading.value = true
    const res = await getStorageUsage()
    if (res.error) {
      usageErr.value = '用量加载失败：' + res.error
      notePinBlocked(res.errorCode)
    } else {
      usageErr.value = ''
      usage.value = { buckets: res.buckets, total_files: res.total_files, total_bytes: res.total_bytes }
    }
    usageLoading.value = false
  }

  async function loadBrowse(): Promise<void> {
    browseLoading.value = true
    const res = await listStorageFiles({
      bucket: browseBucket.value,
      prefix: browsePrefix.value || null,
      limit: PAGE_SIZE,
      offset: (browsePage.value - 1) * PAGE_SIZE
    })
    if (res.error) {
      browseErr.value = '文件列表加载失败：' + res.error
      notePinBlocked(res.errorCode)
      browseRows.value = []
      browseTotal.value = 0
    } else {
      browseErr.value = ''
      browseRows.value = res.rows
      browseTotal.value = res.total
      await resolveNames(res.rows)
    }
    browseLoading.value = false
  }

  async function loadOrphans(): Promise<void> {
    orphanLoading.value = true
    const res = await listOrphanFiles({
      bucket: orphanBucket.value,
      limit: PAGE_SIZE,
      offset: (orphanPage.value - 1) * PAGE_SIZE
    })
    if (res.error) {
      orphanErr.value = '孤儿文件加载失败：' + res.error
      notePinBlocked(res.errorCode)
      orphanRows.value = []
      orphanTotal.value = 0
    } else {
      orphanErr.value = ''
      orphanRows.value = res.rows
      orphanTotal.value = res.total
      await resolveNames(res.rows)
    }
    orphanLoading.value = false
  }

  async function loadDuplicates(): Promise<void> {
    dupLoading.value = true
    const res = await findDuplicateFiles(dupBucket.value || null)
    if (res.error) {
      dupErr.value = '重复文件加载失败：' + res.error
      notePinBlocked(res.errorCode)
      duplicateGroups.value = []
    } else {
      dupErr.value = ''
      duplicateGroups.value = res.groups
    }
    dupLoading.value = false
  }

  async function reloadAll(): Promise<void> {
    await loadUsage()
    await loadBrowse()
    await loadOrphans()
    await loadDuplicates()
  }

  function onBrowseBucketChange(): void {
    browsePrefix.value = ''
    prefixInput.value = ''
    browsePage.value = 1
    refMap.value = {}
    void loadBrowse()
  }

  function onOrphanBucketChange(): void {
    orphanPage.value = 1
    orphanSelection.value = []
    void loadOrphans()
  }

  function goToPrefix(prefix: string): void {
    browsePrefix.value = prefix
    prefixInput.value = prefix
    browsePage.value = 1
    refMap.value = {}
    void loadBrowse()
  }

  function goParentFolder(): void {
    const segs = prefixSegments.value
    if (segs.length === 0) return
    goToPrefix(segs.slice(0, -1).join('/') + (segs.length > 1 ? '/' : ''))
  }

  function jumpToPrefix(): void {
    let p = prefixInput.value.trim()
    if (p && !p.endsWith('/')) p += '/'
    goToPrefix(p)
  }

  function onBrowsePageChange(page: number): void {
    browsePage.value = page
    refMap.value = {}
    void loadBrowse()
  }

  function onOrphanPageChange(page: number): void {
    orphanPage.value = page
    orphanSelection.value = []
    void loadOrphans()
  }

  function onOrphanSelect(selection: StorageFileRow[]): void {
    orphanSelection.value = selection
  }

  async function checkOne(row: StorageFileRow): Promise<void> {
    refMap.value = {
      ...refMap.value,
      [row.path]: { state: 'checking', count: 0, refs: [], error: null }
    }
    const res = await checkFileReferences({ bucket: row.bucket, path: row.path })
    if (res.error) {
      notePinBlocked(res.errorCode)
      refMap.value = {
        ...refMap.value,
        [row.path]: { state: 'error', count: 0, refs: [], error: res.error }
      }
      ElMessage.error('引用检查失败：' + res.error)
      return
    }
    refMap.value = {
      ...refMap.value,
      [row.path]: {
        state: res.referenced ? 'referenced' : 'orphan',
        count: res.references.length,
        refs: res.references,
        error: null
      }
    }
  }

  /** 465（列表页批量查）：只对当前页的直接子项并行查，不对整桶循环。 */
  async function batchCheckCurrentPage(): Promise<void> {
    if (browseVisibleRows.value.length === 0) {
      ElMessage.warning('当前页没有可检查的文件。')
      return
    }
    refChecking.value = true
    const rows = browseVisibleRows.value
    rows.forEach((r) => {
      refMap.value = { ...refMap.value, [r.path]: { state: 'checking', count: 0, refs: [], error: null } }
    })
    const results = await checkFileReferencesPage(browseBucket.value, rows)
    const next = { ...refMap.value }
    let failed = 0
    results.forEach((v, path) => {
      if (v.error) {
        failed += 1
        next[path] = { state: 'error', count: 0, refs: [], error: v.error }
      } else {
        next[path] = {
          state: v.referenced ? 'referenced' : 'orphan',
          count: v.references.length,
          refs: v.references,
          error: null
        }
      }
    })
    refMap.value = next
    refChecking.value = false
    const orphans = [...results.values()].filter((v) => !v.error && !v.referenced).length
    ElMessage.success(failed > 0 ? `已检查 ${results.size} 个文件，其中 ${orphans} 个孤儿，${failed} 个检查失败。` : `已检查 ${results.size} 个文件，其中 ${orphans} 个孤儿。`)
  }

  function rejectReasonLabel(r: DeleteRejected): string {
    if (r.reason === 'referenced') {
      const by = r.referenced_by && r.referenced_by.length > 0 ? `（被引用：${r.referenced_by.join('、')}）` : ''
      return `被引用，已拒绝${by}`
    }
    if (r.reason === 'not_found') return '文件不存在，已拒绝'
    if (r.reason === 'not_a_storage_path_for_bucket') return '不是该桶的存储路径，已拒绝'
    return r.reason || '已拒绝'
  }

  /**
   * 468 删除：先下载备份清单 JSON，再确认弹窗；确认后调 delete_storage_files
   * （后端复核，被引用的拒绝），再对已删的调 Storage API remove 清 S3 实体。
   * 失败原样显示后端文案；S3 清理失败如实说，不谎称删干净了。
   */
  async function deleteFiles(bucket: string, rows: StorageFileRow[]): Promise<void> {
    if (rows.length === 0) return
    const paths = rows.map((r) => r.path)
    const today = new Date()
    const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`
    downloadJsonFile(`storage-delete-backup-${bucket}-${stamp}.json`, {
      bucket,
      created_at: new Date().toISOString(),
      note: '删除前备份清单：删错可凭此清单找运维从备份恢复。',
      files: rows.map((r) => ({ path: r.path, name: r.name, size: r.size, mimetype: r.mimetype, created_at: r.created_at }))
    })
    ElMessage.success('备份清单 JSON 已下载，请先存好再确认删除。')
    try {
      await ElMessageBox.confirm(
        `确定删除 ${bucket} 桶里的 ${paths.length} 个文件吗？\n删除前会由后端复核，被引用的文件会被拒绝；确认删除的会先删数据库记录、再清 S3 实体。删完审计记在日志页签。`,
        '删除确认',
        { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    deleting.value = true
    try {
      const res = await deleteStorageFiles({ bucket, paths })
      if (res.error) {
        notePinBlocked(res.errorCode)
        ElMessage.error(res.error)
        return
      }
      let storageError: string | null = null
      if (res.deleted.length > 0) {
        const rm = await removeStorageObjects({ bucket, paths: res.deleted })
        if (rm.error) storageError = rm.error
      }
      lastDeleteResult.value = {
        deleted: res.deleted,
        rejected: res.rejected,
        audit_id: res.audit_id,
        storageError
      }
      if (res.deleted.length > 0 && res.rejected.length === 0 && !storageError) {
        ElMessage.success(`已删除 ${res.deleted.length} 个文件（含 S3 实体），审计 #${res.audit_id ?? '—'}。`)
      } else if (res.deleted.length === 0) {
        ElMessage.warning(`没有文件被删除：${res.rejected.length} 个被拒绝，见下方结果。`)
      } else {
        ElMessage.warning(
          `已删 ${res.deleted.length} 个，${res.rejected.length} 个被拒绝${storageError ? '，S3 实体清理失败（见下方结果）' : ''}。`
        )
      }
      orphanSelection.value = []
      await loadOrphans()
      await loadUsage()
    } catch (e) {
      ElMessage.error(rpcErrMsg(e, '删除失败。'))
    } finally {
      deleting.value = false
    }
  }

  async function deleteSelectedOrphans(): Promise<void> {
    await deleteFiles(orphanBucket.value, orphanSelection.value)
  }

  async function deleteOneOrphan(row: StorageFileRow): Promise<void> {
    await deleteFiles(row.bucket, [row])
  }

  /**
   * 469 保留这份：先把其他份的引用逐个改到保留的这份（reassign_file_reference），
   * 改引用失败的那份不删；再对改引用成功的其余份调 468 删除（数据库记录 + S3 实体）。
   */
  async function keepDuplicateFile(group: DuplicateGroup, keptPath: string): Promise<void> {
    const others = group.files.filter((f) => f.path !== keptPath)
    if (others.length === 0) return
    try {
      await ElMessageBox.confirm(
        `确定保留「${baseName(keptPath)}」，删除同组其余 ${others.length} 份吗？\n会先把其他份的引用改到保留的这份，再删除其余份（数据库记录 + S3 实体）。改引用失败的那份不会被删。`,
        '保留这份',
        { confirmButtonText: '确认保留', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    keepingPath.value = keptPath
    const lines: string[] = []
    const deletable: string[] = []
    for (const other of others) {
      const res = await reassignFileReference({ bucket: group.bucket, oldPath: other.path, newPath: keptPath })
      if (res.error) {
        notePinBlocked(res.errorCode)
        lines.push(`${other.path}：改引用失败（${res.error}），未删除。`)
        continue
      }
      lines.push(`${other.path}：已改 ${res.updated.length} 处引用到保留的这份。`)
      deletable.push(other.path)
    }
    if (deletable.length > 0) {
      const del = await deleteStorageFiles({ bucket: group.bucket, paths: deletable })
      if (del.error) {
        notePinBlocked(del.errorCode)
        lines.push(`删除失败：${del.error}。`)
      } else {
        let storageError: string | null = null
        if (del.deleted.length > 0) {
          const rm = await removeStorageObjects({ bucket: group.bucket, paths: del.deleted })
          if (rm.error) storageError = rm.error
        }
        lines.push(`已删除 ${del.deleted.length} 份${storageError ? `，但 S3 实体清理失败：${storageError}（数据库记录已删，请手动清理实体）` : '（含 S3 实体）'}，审计 #${del.audit_id ?? '—'}。`)
        del.rejected.forEach((r) => lines.push(`${r.path}：${rejectReasonLabel(r)}。`))
      }
    }
    lastDupResult.value = { lines }
    keepingPath.value = null
    ElMessage.success('保留操作已执行，见上方结果。')
    await loadDuplicates()
    await loadUsage()
  }

  async function openPreview(row: StorageFileRow): Promise<void> {
    previewRow.value = row
    previewKind.value = fileKindOf(row)
    previewSrc.value = null
    previewErr.value = ''
    previewOpen.value = true
    if (previewKind.value === 'other') return
    previewLoading.value = true
    const url = await previewUrl(row.bucket, row.path)
    previewLoading.value = false
    if (!url) {
      previewErr.value = '拿不到预览地址，请稍后重试。'
      return
    }
    previewSrc.value = url
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    roleChecked.value = true
    if (!isSuper.value) return
    await reloadAll()
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  @media (max-width: 900px) {
    .stat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 520px) {
    .stat-grid {
      grid-template-columns: 1fr;
    }
  }

  .stat-card {
    padding: var(--deai-space-2);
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
  }

  .chips-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-2);
  }

  .breadcrumb {
    display: flex;
    gap: 2px;
    flex-wrap: wrap;
    align-items: center;
  }

  .cell-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .load-more {
    text-align: center;
    margin-top: var(--deai-space-2);
  }

  .delete-result {
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    padding: var(--deai-space-2);
    background: var(--el-fill-color-lighter);
  }

  .dup-group {
    padding: var(--deai-space-2);
  }

  .dup-file {
    display: flex;
    gap: var(--deai-space-2);
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .dup-file-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }

  .dup-file-tags {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .preview-media {
    width: 100%;
    max-height: 420px;
    object-fit: contain;
    border-radius: 8px;
    background: #000;
  }
</style>
