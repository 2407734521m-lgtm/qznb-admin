<template>
  <div class="admin-backups-page">
    <!-- 页头：标题 + 刷新 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">备份与灾备中心</h3>
          <p class="text-xs text-g-500 mt-1">数据库自动备份、Storage 对象与人工备份记录</p>
        </div>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>
      <div class="callout">
        <div class="callout-title">当前组织为 Supabase Free 套餐</div>
        <div class="text-xs text-g-500 mt-1">
          Free 套餐不包含每日自动数据库备份，本站已自建每晚自动备份（导出后做恢复对账，文件存私有桶，保留 14 天）。
          自动备份只含数据库与 Storage 对象计数清单，照片、音频等文件本体仍需单独备份。升级套餐后应重新核对备份能力。
        </div>
      </div>
      <p v-if="error" class="text-xs mt-2" style="color: var(--deai-danger)">读取失败：{{ error }}</p>
      <p v-if="data" class="text-xs text-g-500 mt-2">数据采样时间：{{ fmtTime(data.generated_at) }}</p>
    </div>

    <p v-if="loading && !data" class="text-sm text-g-500">正在检查数据库与存储…</p>

    <template v-if="data">
      <!-- 备份任务 -->
      <section class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold mb-4">备份任务</h3>
        <div class="task-row">
          <div class="task-main">
            <div class="task-title">每晚自动备份 · 03:30</div>
            <div class="text-xs text-g-500">数据库导出 + 恢复对账，文件存私有桶 db-backups</div>
          </div>
          <ElTag :type="latestTagType">{{ latestStatusLabel }}</ElTag>
        </div>
        <div class="task-row">
          <div class="task-main">
            <div class="task-title">人工备份登记</div>
            <div class="text-xs text-g-500">
              已登记 {{ data.manual_backup_count.toLocaleString() }} 条 · 最近
              {{ data.latest_manual_backup_at ? fmtDate(data.latest_manual_backup_at) : '无记录' }}
            </div>
          </div>
          <ElTag type="info">人工核验</ElTag>
        </div>
        <div v-if="auto?.latest?.status === 'running'" class="mt-4">
          <div class="text-xs text-g-500 mb-2">正在执行备份…（执行进度由服务端推进，这里只显示运行状态）</div>
          <ElProgress :percentage="100" :indeterminate="true" :show-text="false" />
        </div>
        <p class="text-xs text-g-500 mt-4">
          保留策略：自动备份文件保留 14 天，过期由服务端清理；人工登记不设过期，只记核验凭证。
          每次自动备份记录 sha256 校验值与恢复对账结果，见下方恢复点。
        </p>
      </section>

      <!-- 规模统计 -->
      <div class="stat-grid mb-4">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ formatBytes(data.database_size_bytes) }}</div>
          <div class="stat-label">数据库大小</div>
          <div class="stat-hint">Supabase 数据库导出规模</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ data.public_table_count.toLocaleString() }}</div>
          <div class="stat-label">公开 Schema 表数</div>
          <div class="stat-hint">public 下的表数量</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ objectCount.toLocaleString() }}</div>
          <div class="stat-label">Storage 对象数</div>
          <div class="stat-hint">各分桶对象合计</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ formatBytes(totalBytes) }}</div>
          <div class="stat-label">Storage 对象元数据总大小</div>
          <div class="stat-hint">只计元数据，不含文件本体备份</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ data.manual_backup_count.toLocaleString() }}</div>
          <div class="stat-label">人工备份登记数</div>
          <div class="stat-hint">人工核验登记条数</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ data.latest_manual_backup_at ? fmtDate(data.latest_manual_backup_at) : '无记录' }}</div>
          <div class="stat-label">最近人工备份</div>
          <div class="stat-hint">最近一次人工登记日期</div>
        </div>
      </div>

      <!-- 自动备份 -->
      <section class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold mb-4">自动备份（每晚 03:30）</h3>
        <p v-if="autoError" class="text-xs" style="color: var(--deai-danger)">自动备份状态读取失败：{{ autoError }}</p>
        <p v-else-if="!auto" class="text-sm text-g-500">正在读取自动备份状态…</p>
        <p v-else-if="!auto.latest" class="text-sm text-g-500">
          暂无自动备份记录。首次运行在今晚 03:30，或在 GitHub Actions 里手动触发 Nightly DB backup。
        </p>
        <template v-else>
          <ElAlert
            v-if="auto.stale"
            type="error"
            :closable="false"
            title="已超过 48 小时没有成功的自动备份，请检查 GitHub Actions 的 Nightly DB backup 运行记录。"
            class="mb-4"
          />
          <div class="task-row">
            <div class="task-main">
              <div class="task-title">最近一次：{{ statusName(auto.latest.status) }}</div>
              <div class="text-xs text-g-500">
                {{ fmtTime(auto.latest.started_at) }}
                <span v-if="auto.latest.file_size != null"> · {{ formatBytes(auto.latest.file_size) }}</span>
                <span v-if="auto.latest.total_rows != null"> · {{ auto.latest.total_rows.toLocaleString() }} 行</span>
                <span v-if="auto.latest.reconcile_ok != null"> · 恢复对账{{ auto.latest.reconcile_ok ? '通过' : '未通过' }}</span>
              </div>
              <div v-if="auto.latest.detail" class="text-xs mt-1 break-anywhere">{{ auto.latest.detail }}</div>
            </div>
            <span class="text-xs font-bold shrink-0" :style="{ color: auto.latest.status === 'success' ? '#178a68' : 'var(--deai-danger)' }">
              {{ auto.latest.status === 'success' ? '已验证可恢复' : '需关注' }}
            </span>
          </div>
          <p class="text-xs text-g-500 mt-2">
            最近成功：{{ auto.last_success_at ? fmtTime(auto.last_success_at) : '尚无成功记录' }}。
            备份文件存私有桶 db-backups，保留 14 天；恢复前先在临时库验证，不要直接覆盖生产。
          </p>
          <div v-if="auto.recent.length > 1" class="mt-2">
            <div v-for="run in auto.recent.slice(1)" :key="run.id" class="task-row task-row-slim">
              <span class="text-xs">{{ fmtTime(run.started_at) }}</span>
              <span class="text-xs" :style="{ color: run.status === 'success' ? '#178a68' : 'var(--deai-danger)' }">
                {{ statusName(run.status) }}
                <span v-if="run.reconcile_ok != null"> · 对账{{ run.reconcile_ok ? '通过' : '未通过' }}</span>
              </span>
            </div>
          </div>
        </template>
      </section>

      <!-- 恢复点浏览 -->
      <section class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">恢复点浏览</h3>
        <p class="text-xs text-g-500 mt-1 mb-4">
          每条成功的自动备份就是一个恢复点。恢复演练先在临时库验证，不直接覆盖生产；演练前会两次确认。
        </p>

        <!-- 按备份范围筛选（全部 / 数据库导出 / Storage 对象导出，附各范围条数；只影响展示） -->
        <div class="chip-row" role="group" aria-label="按备份范围筛选恢复点">
          <ElButton
            v-for="opt in scopeOptions"
            :key="opt.value"
            size="small"
            :type="restoreScopeFilter === opt.value ? 'primary' : 'default'"
            :plain="restoreScopeFilter !== opt.value"
            @click="restoreScopeFilter = opt.value"
          >
            {{ opt.label }}（{{ restoreScopeCounts[opt.value] }}）
          </ElButton>
          <ElButton
            size="small"
            :disabled="!visibleRestoreRuns.length"
            :title="visibleRestoreRuns.length ? `导出当前范围内的 ${visibleRestoreRuns.length} 个恢复点为 CSV` : '当前范围内暂无恢复点可导出'"
            @click="exportRestoreRunsCsv"
          >
            导出恢复点 CSV{{ visibleRestoreRuns.length ? `（${visibleRestoreRuns.length} 条）` : '' }}
          </ElButton>
        </div>

        <!-- 按状态筛选（只列实际存在的状态值，附条数；与范围/日期筛选叠加，只影响展示） -->
        <div class="chip-row" role="group" aria-label="按备份状态筛选恢复点">
          <ElButton
            size="small"
            :type="restoreStatusFilter === 'all' ? 'primary' : 'default'"
            :plain="restoreStatusFilter !== 'all'"
            @click="restoreStatusFilter = 'all'"
          >
            全部（{{ restoreRuns.length }}）
          </ElButton>
          <ElButton
            v-for="key in restoreStatusOptions"
            :key="key"
            size="small"
            :type="restoreStatusFilter === key ? 'primary' : 'default'"
            :plain="restoreStatusFilter !== key"
            @click="restoreStatusFilter = key"
          >
            {{ statusName(key) }}（{{ restoreStatusCounts[key] ?? 0 }}）
          </ElButton>
        </div>

        <!-- 按备份日期筛选（只筛选展示、不删恢复点；时间取恢复点 started_at） -->
        <div class="chip-row" role="group" aria-label="按备份日期筛选恢复点">
          <ElButton
            size="small"
            :type="dateFilterOpen ? 'primary' : 'default'"
            :plain="!dateFilterOpen"
            @click="toggleDateFilter"
          >
            按备份日期筛选
          </ElButton>
          <span v-if="dateFilterOpen" class="text-xs text-g-500">
            备份时间在区间内：{{ restoreFrom ? fmtTime(restoreFrom) : '未设起点' }} 至 {{ restoreTo ? fmtTime(restoreTo) : '未设终点' }}
          </span>
          <ElButton v-if="dateFilterOpen" size="small" @click="clearDateFilter">清除日期筛选</ElButton>
        </div>
        <div v-if="dateFilterOpen" class="date-filter">
          <ElDatePicker
            v-model="dateRange"
            type="datetimerange"
            range-separator="至"
            start-placeholder="起始日期"
            end-placeholder="结束日期"
            style="width: 100%; max-width: 420px"
            @change="onDateRangeChange"
          />
          <p class="text-xs text-g-500 m-0">只筛选展示，不会删除任何恢复点。</p>
        </div>

        <ElEmpty v-if="!restoreRuns.length" description="暂无恢复点。" :image-size="60" />
        <p v-else-if="visibleRestoreRuns.length === 0" class="text-sm text-g-500">
          {{ dateFilterOpen ? '该日期范围内暂无恢复点，试试放宽日期或点「清除日期筛选」。' : '该范围内暂无恢复点。自动备份只做数据库导出；Storage 对象需另外导出，见下方人工备份登记。' }}
        </p>
        <div v-else>
          <div v-for="run in visibleRestoreRuns" :key="run.id" class="task-row">
            <div class="task-main">
              <div class="task-title">{{ fmtTime(run.started_at) }}</div>
              <div class="text-xs text-g-500">
                {{ statusName(run.status) }}
                <span v-if="run.file_size != null"> · {{ formatBytes(run.file_size) }}</span>
                <span v-if="run.total_rows != null"> · {{ run.total_rows.toLocaleString() }} 行</span>
                <span v-if="run.reconcile_ok != null"> · 恢复对账{{ run.reconcile_ok ? '通过' : '未通过' }}</span>
              </div>
              <div v-if="run.sha256" class="mono text-xs mt-1 text-g-500">sha256：{{ run.sha256.slice(0, 32) }}…</div>
              <div v-if="run.file_path" class="mono text-xs text-g-500">{{ run.file_path }}</div>
            </div>
            <div class="row-actions">
              <ElButton
                size="small"
                :disabled="!run.sha256 && !run.file_path"
                :title="!run.sha256 && !run.file_path ? '该恢复点没有记录校验信息' : undefined"
                @click="() => void copyVerifyInfo(run)"
              >
                复制校验信息
              </ElButton>
              <ElButton
                size="small"
                :disabled="run.status !== 'success' || busy !== null"
                :title="run.status !== 'success' ? '只有成功的备份才能演练恢复' : undefined"
                @click="() => void rehearseRestore(run)"
              >
                恢复演练
              </ElButton>
            </div>
          </div>
        </div>
      </section>

      <!-- Storage 分桶清单 -->
      <section class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold mb-4">Storage 分桶清单</h3>
        <ElEmpty v-if="buckets.length === 0" description="暂无分桶数据。" :image-size="60" />
        <div v-else>
          <div v-for="bucket in buckets" :key="bucket.bucket_id" class="task-row">
            <div class="task-main">
              <div class="task-title">{{ bucket.bucket_id }}</div>
              <div class="text-xs text-g-500">{{ bucket.is_public ? '公开桶' : '私有桶' }}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs">{{ bucket.object_count.toLocaleString() }} 个对象</div>
              <div class="text-xs text-g-500">{{ formatBytes(bucket.total_bytes) }}</div>
            </div>
          </div>
        </div>
        <p class="text-xs text-g-500 mt-2">这里只统计对象元数据，不读取文件内容。数据库备份不包含 Storage 对象本身。</p>
      </section>

      <!-- 人工备份登记 -->
      <section class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">人工备份登记</h3>
        <p class="text-xs text-g-500 mt-1 mb-4">
          登记前请先在 Supabase 或其他安全环境完成导出，并确认文件存在、大小合理且可读取。登记功能只记录人工确认，不会创建备份。
        </p>
        <div class="chip-row">
          <ElButton
            v-for="scope in (['database', 'storage', 'full'] as const)"
            :key="scope"
            :loading="busy === scope"
            :disabled="busy !== null"
            @click="() => void recordBackup(scope)"
          >
            {{ busy === scope ? '登记中…' : '登记' + scopeNames[scope] }}
          </ElButton>
        </div>
      </section>

      <!-- 最近备份记录 -->
      <section class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold mb-4">最近备份记录</h3>
        <p v-if="data.manual_backup_logs.length === 0" class="text-sm text-g-500">
          目前没有人工备份登记记录。不能据此推断没有外部备份，但本系统没有可验证的备份凭证。
        </p>
        <div v-else>
          <div v-for="item in data.manual_backup_logs" :key="item.id" class="log-row">
            <div class="flex-cb">
              <strong class="text-xs">{{ scopeNames[item.scope] || item.scope }}</strong>
              <span class="text-xs" style="color: #178a68">人工登记</span>
            </div>
            <div class="text-xs text-g-500 mt-1">{{ fmtTime(item.created_at) }} · {{ item.created_by_name }}</div>
            <div v-if="item.note" class="text-xs mt-1 break-anywhere">{{ item.note }}</div>
          </div>
        </div>
      </section>
    </template>

    <!-- 备份入口与恢复边界 -->
    <section class="art-card deai-card p-4">
      <h3 class="text-sm font-bold">备份入口与恢复边界</h3>
      <div class="text-xs text-g-500 mt-2">
        自动备份文件在私有桶 db-backups（.dump 格式，恢复用 pg_restore，先恢复到临时库核对再决定是否动生产）。
        Supabase 官方备份入口：Dashboard / Database / Backups。Storage 文件需要另外导出，不能只备份数据库元数据。
        生产恢复可能覆盖新数据并造成停机；当前中心不会提供未经确认的一键恢复。
      </div>
      <div class="mt-4 flex gap-4 flex-wrap">
        <a href="https://supabase.com/dashboard/project/ldypnxxxgscibopgiaso/database/backups/scheduled" target="_blank" rel="noreferrer" class="text-xs link">打开数据库备份页 <ArtSvgIcon icon="ri:arrow-right-up-line" class="ext-link-icon" /></a>
        <a href="https://supabase.com/dashboard/project/ldypnxxxgscibopgiaso/storage/buckets" target="_blank" rel="noreferrer" class="text-xs link">打开 Storage 分桶页 <ArtSvgIcon icon="ri:arrow-right-up-line" class="ext-link-icon" /></a>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 备份与灾备中心：旧站 AdminBackupCenter.tsx 全量搬运（live main 85c99c8）。
   * 数据口径与旧站一致：
   * - admin_backup_overview：数据库规模、公开表数、Storage 分桶清单、人工备份登记数与最近记录；
   * - admin_backup_latest：每晚 03:30 自动备份的最近一次 / 最近成功 / 是否超过 48 小时无成功 / 恢复点列表；
   * - admin_record_manual_backup(p_scope, p_note)：人工备份登记（只登记核验记录，不创建备份文件）。
   * 本站没有一键恢复接口：恢复演练 = 两次站内确认后给出恢复手册，由管理员在临时库用 pg_restore 验证，
   * 绝不直接覆盖生产。不要在本页真的执行任何备份或恢复。
   */

  interface BucketSummary {
    bucket_id: string
    is_public: boolean
    object_count: number
    total_bytes: number
  }

  interface BackupLog {
    id: number
    scope: 'database' | 'storage' | 'full' | string
    status: string
    note: string | null
    created_at: string
    created_by_name: string
  }

  interface BackupOverview {
    generated_at: string
    database_size_bytes: number
    public_table_count: number
    storage_buckets: BucketSummary[]
    manual_backup_count: number
    latest_manual_backup_at: string | null
    manual_backup_logs: BackupLog[]
  }

  interface AutoBackupRun {
    id: number
    started_at: string
    finished_at: string | null
    status: string
    file_path?: string | null
    file_size: number | null
    sha256?: string | null
    table_count?: number | null
    total_rows: number | null
    reconcile_ok: boolean | null
    detail?: string
  }

  interface AutoBackupStatus {
    latest: AutoBackupRun | null
    last_success_at: string | null
    stale: boolean
    recent: AutoBackupRun[]
  }

  type BackupScope = 'database' | 'storage' | 'full'
  type RestoreScopeFilter = 'all' | 'database' | 'storage'

  const scopeNames: Record<string, string> = {
    database: '数据库导出',
    storage: 'Storage 对象导出',
    full: '数据库 + Storage 完整备份'
  }

  const autoStatusNames: Record<string, string> = {
    success: '成功',
    failed: '失败',
    running: '运行中'
  }

  function statusName(status: string): string {
    return autoStatusNames[status] ?? status
  }

  function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes < 0) return '—'
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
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

  function fmtDate(value?: string | null): string {
    if (!value) return '—'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleDateString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit'
    })
  }

  function errMsg(e: unknown): string {
    if (e instanceof Error) return e.message
    if (typeof e === 'object' && e !== null && 'message' in e) return String((e as { message: unknown }).message)
    return '操作没成功，请稍后重试。'
  }

  const data = ref<BackupOverview | null>(null)
  const auto = ref<AutoBackupStatus | null>(null)
  const autoError = ref('')
  const loading = ref(true)
  const busy = ref<string | null>(null)
  const error = ref('')

  // 恢复点按备份范围筛选（只影响展示）。自动备份只做数据库导出，
  // 全部恢复点都属数据库导出，Storage 对象导出暂无自动恢复点，条数为 0，不编造。
  const restoreScopeFilter = ref<RestoreScopeFilter>('all')
  // 恢复点按状态筛选 chips（只影响展示、不删恢复点）。
  const restoreStatusFilter = ref('all')
  // 恢复点按备份日期范围筛选（只影响展示、不删恢复点；时间取 started_at）。
  const dateFilterOpen = ref(false)
  const dateRange = ref<[Date, Date] | null>(null)
  const restoreFrom = ref('')
  const restoreTo = ref('')

  const buckets = computed(() => data.value?.storage_buckets ?? [])
  const objectCount = computed(() => buckets.value.reduce((sum, item) => sum + item.object_count, 0))
  const totalBytes = computed(() => buckets.value.reduce((sum, item) => sum + item.total_bytes, 0))
  const restoreRuns = computed(() => auto.value?.recent ?? [])

  const scopeOptions: { value: RestoreScopeFilter; label: string }[] = [
    { value: 'all', label: '全部' },
    { value: 'database', label: scopeNames.database },
    { value: 'storage', label: scopeNames.storage }
  ]

  const restoreScopeCounts = computed<Record<RestoreScopeFilter, number>>(() => ({
    all: restoreRuns.value.length,
    database: restoreRuns.value.length,
    storage: 0
  }))

  // 各状态的恢复点条数（按 recent 全部恢复点统计）；选项只列实际出现过的状态值，
  // 先按 autoStatusNames 的键顺序（成功/失败/运行中），其余未知状态值排在后面；
  // 当前选中的状态即使刷新后暂无记录也保留在选项里。
  const restoreStatusCounts = computed<Record<string, number>>(() => {
    const counts: Record<string, number> = {}
    restoreRuns.value.forEach((run) => {
      counts[run.status] = (counts[run.status] ?? 0) + 1
    })
    return counts
  })
  const restoreStatusOptions = computed(() => {
    const counts = restoreStatusCounts.value
    const options = [
      ...Object.keys(autoStatusNames).filter((key) => (counts[key] ?? 0) > 0),
      ...Object.keys(counts).filter((key) => !(key in autoStatusNames))
    ]
    if (restoreStatusFilter.value !== 'all' && !options.includes(restoreStatusFilter.value)) {
      options.push(restoreStatusFilter.value)
    }
    return options
  })

  // 范围 / 状态 / 日期三层筛选叠加，只影响展示。
  const visibleRestoreRuns = computed(() => {
    if (restoreScopeFilter.value === 'storage') return []
    return restoreRuns.value.filter((run) => {
      if (restoreStatusFilter.value !== 'all' && run.status !== restoreStatusFilter.value) return false
      if (!dateFilterOpen.value) return true
      const t = run.started_at ? new Date(run.started_at).getTime() : 0
      if (restoreFrom.value && t < new Date(restoreFrom.value).getTime()) return false
      if (restoreTo.value && t > new Date(restoreTo.value).getTime()) return false
      return true
    })
  })

  const latestStatusLabel = computed(() => {
    if (!auto.value?.latest) return '暂无记录'
    return statusName(auto.value.latest.status)
  })
  const latestTagType = computed(() => {
    const s = auto.value?.latest?.status
    if (s === 'success') return 'success'
    if (s === 'running') return 'warning'
    if (s) return 'danger'
    return 'info'
  })

  async function load(): Promise<void> {
    loading.value = true
    error.value = ''
    const { data: result, error: rpcError } = await supabase.rpc('admin_backup_overview')
    if (rpcError) {
      error.value = errMsg(rpcError)
      data.value = null
    } else {
      data.value = result as BackupOverview
    }
    const { data: autoResult, error: autoRpcError } = await supabase.rpc('admin_backup_latest')
    if (autoRpcError) {
      autoError.value = errMsg(autoRpcError)
      auto.value = null
    } else {
      autoError.value = ''
      auto.value = autoResult as AutoBackupStatus
    }
    loading.value = false
  }

  // 人工备份登记：只登记人工核验记录，不会自动生成、下载或验证备份文件。
  // 先确认已实际完成导出并核验，再填 8–500 字的保存位置与核验说明（不填密码、密钥或验证码）。
  async function recordBackup(scope: BackupScope): Promise<void> {
    const scopeName = scopeNames[scope]
    try {
      await ElMessageBox.confirm(
        `请确认你已经实际完成「${scopeName}」，并检查导出文件存在且可以打开。这里只登记人工核验记录，不会自动生成、下载或验证备份文件。`,
        '登记人工备份',
        { confirmButtonText: '我已完成并核验', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    let note = ''
    try {
      const { value } = await ElMessageBox.prompt(
        '记录导出文件保存位置及核验方式（8–500 字）。不要填写密码、密钥或验证码。',
        '备份位置与核验说明',
        {
          confirmButtonText: '确认登记',
          cancelButtonText: '取消',
          inputPlaceholder: '例如：文件保存在个人离线备份目录，已检查文件大小与可读取性。',
          inputValidator: (v: string) => {
            const t = (v ?? '').trim()
            if (t.length < 8) return '请填写至少 8 个字的备份位置与核验说明。'
            if (t.length > 500) return '说明不要超过 500 字。'
            return true
          }
        }
      )
      note = (value ?? '').trim()
    } catch {
      return
    }
    if (note.length < 8) {
      ElMessage.warning('未登记：请填写至少 8 个字的备份位置与核验说明。')
      return
    }
    busy.value = scope
    const { data: id, error: rpcError } = await supabase.rpc('admin_record_manual_backup', {
      p_scope: scope,
      p_note: note
    })
    busy.value = null
    if (rpcError) {
      ElMessage.error('备份记录登记失败：' + errMsg(rpcError))
      return
    }
    await logAdminAction('manual_backup_record', { scope, id })
    ElMessage.success(`已登记人工备份核验记录 #${id}。这不是系统自动备份。`)
    await load()
  }

  // 复制校验信息：把该恢复点完整的 sha256 与文件路径复制进剪贴板
  //（页面只截断显示前 32 位）；剪贴板不可用时用临时文本域兜底。
  async function copyVerifyInfo(run: AutoBackupRun): Promise<void> {
    const text = 'sha256：' + (run.sha256 ?? '未记录') + '\n文件路径：' + (run.file_path ?? '未记录')
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success('已复制该恢复点的校验信息（sha256 与文件路径）。')
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        ElMessage.success('已复制该恢复点的校验信息（sha256 与文件路径）。')
      } catch {
        ElMessage.error('复制失败：当前浏览器不允许访问剪贴板，请手动复制。')
      }
      ta.remove()
    }
  }

  // 恢复点列表一键导出 CSV。列：备份时间、范围、大小、sha256 前 12 位、文件路径；
  // 取当前范围筛选后的可见恢复点，缺失字段留空、不编造。
  function exportRestoreRunsCsv(): void {
    if (!visibleRestoreRuns.value.length) {
      ElMessage.warning('当前范围内没有恢复点可导出。')
      return
    }
    const csvCell = (v: string) => '"' + v.replace(/"/g, '""') + '"'
    const lines = [
      ['备份时间', '范围', '大小', 'sha256（前 12 位）', '文件路径'].map(csvCell).join(','),
      ...visibleRestoreRuns.value.map((run) =>
        [
          run.started_at ? new Date(run.started_at).toLocaleString() : '',
          scopeNames.database,
          run.file_size != null ? formatBytes(run.file_size) : '',
          run.sha256 ? run.sha256.slice(0, 12) : '',
          run.file_path ?? ''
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
    a.download = '恢复点列表-' + stamp + '.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success(`已导出当前范围内的 ${visibleRestoreRuns.value.length} 个恢复点为 CSV。`)
  }

  // 恢复演练：本站没有一键恢复接口，演练 = 两次站内确认后，给出该恢复点的恢复手册
  //（文件路径、sha256、行数与对账结果），由管理员在临时库用 pg_restore 验证，绝不直接覆盖生产。
  async function rehearseRestore(run: AutoBackupRun): Promise<void> {
    const when = fmtTime(run.started_at)
    try {
      await ElMessageBox.confirm(
        `对恢复点 ${when} 做恢复演练？\n演练只在临时库验证该备份能不能恢复，不会动生产数据。` +
          (run.sha256 ? `\n校验值 sha256：${run.sha256.slice(0, 16)}…` : ''),
        '恢复演练',
        { confirmButtonText: '确认演练恢复点', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    try {
      await ElMessageBox.confirm(
        `再次确认：演练恢复点 ${when}。\n恢复前请先确认临时库已就绪；生产恢复可能覆盖新数据并造成停机。`,
        '再次确认',
        { confirmButtonText: '确认，开始演练', cancelButtonText: '取消', type: 'error' }
      )
    } catch {
      return
    }
    const manual =
      `恢复演练手册（恢复点 ${when}）：` +
      `文件 ${run.file_path ?? '私有桶 db-backups 内'}，大小 ${formatBytes(run.file_size ?? 0)}` +
      `，行数 ${run.total_rows == null ? '未知' : run.total_rows.toLocaleString()}` +
      `，sha256 ${run.sha256 ?? '未记录'}，恢复对账` +
      (run.reconcile_ok == null ? '未记录' : run.reconcile_ok ? '通过' : '未通过') +
      '。请先在临时库 pg_restore 验证，通过后再决定是否动生产。'
    await logAdminAction('backup_restore_rehearse', { run_id: run.id, started_at: run.started_at })
    await ElMessageBox.alert(manual, '恢复演练手册', { confirmButtonText: '知道了' })
  }

  function toggleDateFilter(): void {
    if (!dateFilterOpen.value) {
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      const end = new Date()
      dateRange.value = [start, end]
      restoreFrom.value = start.toISOString()
      restoreTo.value = end.toISOString()
    }
    dateFilterOpen.value = !dateFilterOpen.value
  }

  function onDateRangeChange(value: [Date, Date] | null): void {
    if (!value) {
      restoreFrom.value = ''
      restoreTo.value = ''
      return
    }
    restoreFrom.value = value[0].toISOString()
    restoreTo.value = value[1].toISOString()
  }

  function clearDateFilter(): void {
    dateFilterOpen.value = false
    dateRange.value = null
    restoreFrom.value = ''
    restoreTo.value = ''
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .callout {
    padding: var(--deai-space-2);
    border-radius: 12px;
    border: 1px solid var(--deai-border-subtle);
    background: var(--el-fill-color-light);
  }

  .callout-title {
    font-size: 13px;
    font-weight: 700;
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--deai-space-2);
  }

  @media (max-width: 900px) {
    .stat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 560px) {
    .stat-grid {
      grid-template-columns: 1fr;
    }
  }

  .stat-card {
    padding: var(--deai-space-2);
  }

  .stat-value {
    font-size: 22px;
    font-weight: 800;
    line-height: 1.2;
    overflow-wrap: anywhere;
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

  .task-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-1);
    align-items: flex-start;
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .task-row:last-child {
    border-bottom: none;
  }

  .task-row-slim {
    padding: var(--deai-space-1) 0;
  }

  .task-main {
    min-width: 0;
    flex: 1 1 auto;
  }

  .task-title {
    font-size: 13px;
    font-weight: 700;
  }

  .log-row {
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .log-row:last-child {
    border-bottom: none;
  }

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--deai-space-1);
  }

  .date-filter {
    display: grid;
    gap: var(--deai-space-1);
    margin-bottom: var(--deai-space-1);
  }

  .row-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-shrink: 0;
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    overflow-wrap: anywhere;
  }

  .break-anywhere {
    overflow-wrap: anywhere;
  }

  .link {
    color: #1d4ed8;
  }

  .ext-link-icon {
    vertical-align: -2px;
  }
</style>
