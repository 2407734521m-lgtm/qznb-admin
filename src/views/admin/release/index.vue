<template>
  <div class="admin-release-page">
    <!-- 当前构建版本 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">版本发布中心</h3>
          <p class="text-xs text-g-500 mt-1">当前构建版本、GitHub Actions 部署历史与状态；App 发版去「应用管理」。</p>
        </div>
        <ElButton :loading="loading" @click="() => void load()">刷新状态</ElButton>
      </div>
      <div class="build-card">
        <div class="text-xs text-g-500">当前页面构建版本</div>
        <div class="build-sha">{{ shortSha(buildSha) }}</div>
        <p class="text-xs text-g-500">分支：{{ buildBranch }} · 部署运行编号：{{ buildRunNumber || '未注入' }}</p>
        <p v-if="buildRunId" class="text-xs text-g-500">GitHub Actions Run ID：{{ buildRunId }}</p>
        <a v-if="buildSha" :href="`${repoUrl}/commit/${buildSha}`" target="_blank" rel="noreferrer" class="link">
          查看当前构建提交 <ArtSvgIcon icon="ri:arrow-right-up-line" class="link-icon" />
        </a>
        <p v-else class="sha-warning">当前页面没有注入构建 SHA，无法自动比较版本。</p>
      </div>
    </div>

    <!-- 更新提醒横幅：当前页面构建与最新部署不一致时提醒刷新。 -->
    <div v-if="buildSha && latest && !sameVersion" class="art-card p-4 mb-4 callout">
      <div class="callout-title">有新版本已部署，当前页面还是旧构建</div>
      <div class="text-xs text-g-500 mt-1">
        最新部署提交 {{ shortSha(latest.head_sha) }}，当前页面构建 {{ shortSha(buildSha) }}。
        刷新页面即可用上新版；部署刚完成时可能仍命中缓存，可稍等再刷新。
      </div>
    </div>

    <!-- 最近一次部署 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">最近一次部署</h3>
      <p v-if="!latest" class="text-sm text-g-500">{{ loading ? '正在读取 GitHub 部署记录…' : '暂时没有读取到部署记录。' }}</p>
      <template v-else>
        <div class="flex-cb">
          <strong class="text-base">{{ statusLabel(latest) }}</strong>
          <span class="latest-verdict" :style="{ color: statusColor(latest) }">
            {{ latest.conclusion === 'success' ? '部署成功' : latest.status === 'completed' ? '需要检查' : '正在部署' }}
          </span>
        </div>
        <p class="text-xs text-g-500 mt-2">Run #{{ latest.run_number }} · {{ formatTime(latest.run_started_at || latest.updated_at) }}</p>
        <p class="text-xs text-g-500 mt-1">提交：{{ shortSha(latest.head_sha) }} · 分支：{{ latest.head_branch }}</p>
        <div v-if="latest.head_commit?.message" class="commit-first-line">
          {{ latest.head_commit.message.split('\n')[0] }}
        </div>
        <div class="version-match" :class="sameVersion ? 'is-match' : 'is-mismatch'">
          {{
            sameVersion
              ? '当前页面构建版本与最近部署提交一致。'
              : buildSha
                ? '当前页面构建版本与最新部署记录不一致，请核对部署是否完成。'
                : '当前页面没有注入构建 SHA，无法自动比较版本。'
          }}
        </div>
        <a :href="latest.html_url" target="_blank" rel="noreferrer" class="link">查看这次部署详情 <ArtSvgIcon icon="ri:arrow-right-up-line" class="link-icon" /></a>
      </template>
      <p v-if="error" class="text-xs mt-2" style="color: var(--deai-danger)">{{ error }}</p>
    </div>

    <!-- 发布历史 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <h3 class="text-base font-bold">发布历史</h3>
        <div class="toolbar">
          <ElButton size="small" :disabled="!runs.length" title="导出当前内存中的运行记录为 CSV" @click="exportRunsCsv">
            导出运行记录 CSV{{ runs.length ? `（${runs.length} 条）` : '' }}
          </ElButton>
          <ElButton
            size="small"
            :disabled="!filteredRuns.length"
            title="只导出当前筛选/搜索后的可见运行记录为 CSV"
            @click="exportFilteredRunsCsv"
          >
            导出当前筛选 CSV{{ filteredRuns.length ? `（${filteredRuns.length} 条）` : '' }}
          </ElButton>
          <ElButton size="small" @click="sortNewest = !sortNewest">{{ sortNewest ? '最新在前' : '最旧在前' }}</ElButton>
          <ElButton
            size="small"
            :title="'按运行耗时排序（开始时间到更新时间）；算不出耗时的运行排在最后'"
            @click="cycleDurationSort"
          >
            {{ durationSort === 'off' ? '按耗时排序' : durationSort === 'desc' ? '耗时最长在前' : '耗时最短在前' }} <ArtSvgIcon v-if="durationSort !== 'off'" :icon="durationSort === 'desc' ? 'ri:arrow-down-line' : 'ri:arrow-up-line'" class="sort-icon" />
          </ElButton>
        </div>
      </div>

      <div class="chip-row">
        <ElButton
          v-for="opt in workflowOptions"
          :key="opt.value"
          size="small"
          :type="workflowFilter === opt.value ? 'primary' : 'default'"
          @click="workflowFilter = opt.value"
        >
          {{ opt.label }}
        </ElButton>
      </div>
      <div class="chip-row">
        <ElButton
          v-for="opt in conclusionOptions"
          :key="opt.value"
          size="small"
          :type="conclusionFilter === opt.value ? 'primary' : 'default'"
          @click="conclusionFilter = opt.value"
        >
          {{ opt.label }}（{{ conclusionCounts[opt.value] }}）
        </ElButton>
      </div>

      <div class="search-row">
        <span aria-hidden="true" class="text-sm">搜</span>
        <ElInput
          v-model="runSearch"
          placeholder="搜索提交信息或分支名…"
          aria-label="按提交信息或分支名搜索运行记录"
          clearable
          class="search-input"
        />
      </div>

      <div class="chip-row branch-row" role="group" aria-label="按分支筛选">
        <span class="text-xs text-g-500">按分支筛选：</span>
        <ElButton size="small" :type="branchFilter === 'all' ? 'primary' : 'default'" @click="branchFilter = 'all'">
          全部（{{ runs.length }}）
        </ElButton>
        <ElButton
          v-for="[branch, count] in branchCounts"
          :key="branch"
          size="small"
          :type="branchFilter === branch ? 'primary' : 'default'"
          @click="branchFilter = branch"
        >
          {{ branch }}（{{ count }}）
        </ElButton>
      </div>

      <p v-if="exportNote" class="text-xs mt-2" style="color: #178a68">{{ exportNote }}</p>

      <p v-if="loading && runs.length === 0" class="text-sm text-g-500 mt-4">正在读取运行记录…</p>
      <p v-else-if="filteredRuns.length === 0" class="text-sm text-g-500 mt-4">
        {{ runSearch.trim() ? `没有匹配「${runSearch.trim()}」的运行记录，请换个关键词或清除搜索。` : '没有可显示的运行记录。' }}
      </p>
      <div v-else class="run-list">
        <div v-for="run in filteredRuns.slice(0, 8)" :key="run.id" class="run-card">
          <div class="flex-cb run-head">
            <div class="run-title-wrap">
              <div class="run-title">Run #{{ run.run_number }} · {{ shortSha(run.head_sha) }}</div>
              <div class="text-xs text-g-500">
                {{ formatTime(run.run_started_at || run.updated_at) }} · {{ run.head_branch }} · {{ run.name }}
              </div>
              <div v-if="runDurationMs(run) !== null" class="text-xs text-g-500">耗时：{{ formatDuration(runDurationMs(run)) }}</div>
            </div>
            <ElTag :type="run.status !== 'completed' ? 'warning' : run.conclusion === 'success' ? 'success' : run.conclusion === 'failure' ? 'danger' : 'info'">
              {{ statusLabel(run) }}
            </ElTag>
          </div>
          <div v-if="(run.head_commit?.message ?? '').split('\n')[0]" class="commit-first-line">
            {{ (run.head_commit?.message ?? '').split('\n')[0] }}
          </div>
          <template v-if="(run.head_commit?.message ?? '').split('\n').slice(1).join('\n').trim()">
            <ElButton size="small" class="mt-2" @click="toggleExpanded(run.id)">
              {{ expandedId === run.id ? '收起更新说明' : '展开更新说明' }}
            </ElButton>
            <pre v-if="expandedId === run.id" class="commit-rest">{{ (run.head_commit?.message ?? '').split('\n').slice(1).join('\n').trim() }}</pre>
          </template>
          <div v-if="run.html_url" class="run-links">
            <a :href="run.html_url" target="_blank" rel="noreferrer" class="link">查看这次运行详情 <ArtSvgIcon icon="ri:arrow-right-up-line" class="link-icon" /></a>
            <ElButton size="small" title="复制这次运行的详情链接" @click="() => void copyRunDetailUrl(run)">
              {{ copiedRunId === run.id ? '已复制' : '复制详情链接' }}
            </ElButton>
          </div>
        </div>
      </div>
      <p v-if="filteredRuns.length > 8" class="text-xs text-g-500 mt-4">
        仅显示前 8 条（与旧站一致）；要看更多请打开 GitHub Actions。
      </p>
    </div>

    <!-- 发布与回滚边界 -->
    <div class="art-card deai-card p-4">
      <h3 class="text-sm font-bold">发布与回滚边界</h3>
      <p class="text-xs text-g-500 mt-2">
        此页面读取公开 GitHub Actions 元数据，不使用 GitHub 写入令牌。它可以查看构建和部署状态，但不会直接回滚生产版本。
        回滚前应先检查数据库迁移是否兼容；代码回滚不能自动撤销数据库数据变更。
      </p>
      <a :href="actionsUrl" target="_blank" rel="noreferrer" class="link">打开 GitHub Actions <ArtSvgIcon icon="ri:arrow-right-up-line" class="link-icon" /></a>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 版本发布中心：口径与旧站 AdminReleaseCenter.tsx（live main 85c99c81）一致。
   * 数据源是公开 GitHub Actions API（qznb 仓最近 30 次运行），不走 Supabase、
   * 不用写入令牌，只读。App 发版不在本页，归「应用管理」（旧站 AdminAppCenter，
   * 走 admin_list_app_releases / admin_list_admin_app_releases RPC）。
   * 当前构建版本读构建期注入的 VITE_GIT_COMMIT_SHA 等变量；新后台构建目前
   * 未注入这些变量时显示「未注入」，不编造版本号（比较横幅只在有 SHA 时出现）。
   */
  interface WorkflowRun {
    id: number
    name: string
    path?: string
    status: string
    conclusion: string | null
    head_sha: string
    head_branch: string
    html_url: string
    run_number: number
    run_started_at?: string
    updated_at: string
    head_commit?: { message?: string }
  }
  interface WorkflowResponse {
    workflow_runs?: WorkflowRun[]
  }

  const repoUrl = 'https://github.com/2407734521m-lgtm/qznb'
  const actionsUrl = `${repoUrl}/actions`
  const RUNS_API = 'https://api.github.com/repos/2407734521m-lgtm/qznb/actions/runs?per_page=30'

  const buildSha = import.meta.env.VITE_GIT_COMMIT_SHA || ''
  const buildBranch = import.meta.env.VITE_BUILD_BRANCH || '—'
  const buildRunId = import.meta.env.VITE_GITHUB_RUN_ID || ''
  const buildRunNumber = import.meta.env.VITE_GITHUB_RUN_NUMBER || ''

  type WorkflowFilter = 'all' | 'deploy' | 'other'
  type ConclusionFilter = 'all' | 'success' | 'failure' | 'cancelled' | 'running'
  type DurationSort = 'off' | 'desc' | 'asc'

  const workflowOptions: Array<{ value: WorkflowFilter; label: string }> = [
    { value: 'all', label: '全部工作流' },
    { value: 'deploy', label: '仅部署' },
    { value: 'other', label: '其他工作流' }
  ]
  const conclusionOptions: Array<{ value: ConclusionFilter; label: string }> = [
    { value: 'all', label: '全部结论' },
    { value: 'success', label: '成功' },
    { value: 'failure', label: '失败' },
    { value: 'cancelled', label: '已取消' },
    { value: 'running', label: '进行中' }
  ]

  const runs = ref<WorkflowRun[]>([])
  const loading = ref(true)
  const error = ref('')
  const workflowFilter = ref<WorkflowFilter>('all')
  const conclusionFilter = ref<ConclusionFilter>('all')
  const sortNewest = ref(true)
  const durationSort = ref<DurationSort>('off')
  const runSearch = ref('')
  const branchFilter = ref('all')
  const expandedId = ref<number | null>(null)
  const copiedRunId = ref<number | null>(null)
  const exportNote = ref('')

  function shortSha(value?: string): string {
    return value ? value.slice(0, 7) : '未知'
  }

  function formatTime(value?: string): string {
    if (!value) return '时间未知'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return '时间未知'
    return date.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    })
  }

  // 运行耗时 = 更新时间（已完成运行的结束时间）− 开始时间；
  // 只有已完成且两端时间都有的运行才算得出，缺失留空、不编造。
  function runDurationMs(run: WorkflowRun): number | null {
    if (run.status !== 'completed' || !run.run_started_at || !run.updated_at) return null
    const start = new Date(run.run_started_at).getTime()
    const end = new Date(run.updated_at).getTime()
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null
    return end - start
  }

  function formatDuration(ms: number | null): string {
    if (ms === null) return '未记录'
    const totalSeconds = Math.round(ms / 1000)
    if (totalSeconds < 60) return `${totalSeconds} 秒`
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    if (minutes < 60) return `${minutes} 分 ${seconds} 秒`
    const hours = Math.floor(minutes / 60)
    return `${hours} 小时 ${minutes % 60} 分`
  }

  function statusLabel(run: WorkflowRun): string {
    if (run.status !== 'completed') return run.status === 'queued' ? '排队中' : '执行中'
    if (run.conclusion === 'success') return '成功'
    if (run.conclusion === 'failure') return '失败'
    if (run.conclusion === 'cancelled') return '已取消'
    return run.conclusion || '已结束'
  }

  function statusColor(run: WorkflowRun): string {
    if (run.status !== 'completed') return '#d97706'
    return run.conclusion === 'success' ? '#178a68' : run.conclusion === 'failure' ? 'var(--deai-danger)' : '#aab6cc'
  }

  function isDeployRun(run: WorkflowRun): boolean {
    return run.name === 'Deploy to GitHub Pages' || !!run.path?.endsWith('/deploy.yml')
  }

  async function load(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const response = await fetch(RUNS_API, { headers: { Accept: 'application/vnd.github+json' } })
      if (!response.ok) {
        throw new Error(
          response.status === 403
            ? 'GitHub API 请求受限，请稍后刷新或打开 Actions 页面核对。'
            : `GitHub API 返回 HTTP ${response.status}`
        )
      }
      const payload = (await response.json()) as WorkflowResponse
      runs.value = Array.isArray(payload.workflow_runs) ? payload.workflow_runs : []
    } catch (e) {
      error.value = e instanceof Error ? e.message : '读取部署历史失败'
    } finally {
      loading.value = false
    }
  }

  const deployments = computed(() => runs.value.filter(isDeployRun))
  const latest = computed<WorkflowRun | null>(() => deployments.value[0] ?? null)
  const sameVersion = computed(() => Boolean(buildSha && latest.value?.head_sha === buildSha))

  const conclusionCounts = computed<Record<ConclusionFilter, number>>(() => ({
    all: runs.value.length,
    success: runs.value.filter((run) => run.status === 'completed' && run.conclusion === 'success').length,
    failure: runs.value.filter((run) => run.status === 'completed' && run.conclusion === 'failure').length,
    cancelled: runs.value.filter((run) => run.status === 'completed' && run.conclusion === 'cancelled').length,
    running: runs.value.filter((run) => run.status !== 'completed').length
  }))

  const filteredRuns = computed<WorkflowRun[]>(() => {
    const list =
      workflowFilter.value === 'all'
        ? runs.value
        : workflowFilter.value === 'deploy'
          ? runs.value.filter(isDeployRun)
          : runs.value.filter((run) => !isDeployRun(run))
    const byConclusion = list.filter((run) => {
      if (conclusionFilter.value === 'all') return true
      if (conclusionFilter.value === 'running') return run.status !== 'completed'
      return run.status === 'completed' && run.conclusion === conclusionFilter.value
    })
    const q = runSearch.value.trim().toLocaleLowerCase()
    const bySearch = q
      ? byConclusion.filter((run) =>
          `${run.head_commit?.message ?? ''} ${run.head_branch ?? ''}`.toLocaleLowerCase().includes(q)
        )
      : byConclusion
    const byBranch =
      branchFilter.value === 'all'
        ? bySearch
        : bySearch.filter((run) => (run.head_branch?.trim() ? run.head_branch : '未知分支') === branchFilter.value)
    if (durationSort.value !== 'off') {
      return [...byBranch].sort((a, b) => {
        const da = runDurationMs(a)
        const db = runDurationMs(b)
        if (da === null && db === null) return 0
        if (da === null) return 1
        if (db === null) return -1
        return durationSort.value === 'desc' ? db - da : da - db
      })
    }
    return [...byBranch].sort((a, b) => {
      const ta = new Date(a.run_started_at || a.updated_at).getTime()
      const tb = new Date(b.run_started_at || b.updated_at).getTime()
      return sortNewest.value ? tb - ta : ta - tb
    })
  })

  const branchCounts = computed<Array<[string, number]>>(() => {
    const counts = new Map<string, number>()
    runs.value.forEach((run) => {
      const branch = run.head_branch?.trim() ? run.head_branch : '未知分支'
      counts.set(branch, (counts.get(branch) ?? 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  })

  function cycleDurationSort(): void {
    durationSort.value = durationSort.value === 'off' ? 'desc' : durationSort.value === 'desc' ? 'asc' : 'off'
  }

  function toggleExpanded(id: number): void {
    expandedId.value = expandedId.value === id ? null : id
  }

  function downloadCsv(filename: string, rows: WorkflowRun[]): void {
    const csvCell = (v: string): string => `"${v.replace(/"/g, '""')}"`
    const lines = [
      ['工作流', '运行编号', '结论', '状态', '开始时间', '更新时间', '耗时', '分支', '提交', '提交说明', '详情链接']
        .map(csvCell)
        .join(','),
      ...rows.map((run) =>
        [
          run.name,
          String(run.run_number),
          run.conclusion ?? '',
          run.status,
          run.run_started_at ? new Date(run.run_started_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '',
          run.updated_at ? new Date(run.updated_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '',
          runDurationMs(run) === null ? '' : formatDuration(runDurationMs(run)),
          run.head_branch,
          shortSha(run.head_sha),
          (run.head_commit?.message ?? '').split('\n')[0],
          run.html_url
        ]
          .map(csvCell)
          .join(',')
      )
    ]
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function noteExport(text: string): void {
    exportNote.value = text
    window.setTimeout(() => {
      exportNote.value = ''
    }, 5000)
  }

  function exportRunsCsv(): void {
    if (!runs.value.length) return
    const stamp = new Date().toISOString().slice(0, 10)
    downloadCsv(`运行记录-${stamp}.csv`, runs.value)
    noteExport(`已导出运行记录 ${runs.value.length} 条 CSV。`)
  }

  function exportFilteredRunsCsv(): void {
    if (!filteredRuns.value.length) return
    const stamp = new Date().toISOString().slice(0, 10)
    downloadCsv(`运行记录-当前筛选-${stamp}.csv`, filteredRuns.value)
    noteExport(`已导出当前筛选 ${filteredRuns.value.length} 条运行记录 CSV（原「导出运行记录 CSV」仍导全部，不受影响）。`)
  }

  async function copyRunDetailUrl(run: WorkflowRun): Promise<void> {
    if (!run.html_url) return
    const done = (): void => {
      copiedRunId.value = run.id
      window.setTimeout(() => {
        if (copiedRunId.value === run.id) copiedRunId.value = null
      }, 2000)
    }
    const failed = (): void => {
      noteExport('复制失败：当前浏览器不允许访问剪贴板，请点「查看这次运行详情」手动复制地址。')
    }
    try {
      await navigator.clipboard.writeText(run.html_url)
      done()
    } catch {
      const ta = document.createElement('textarea')
      ta.value = run.html_url
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        done()
      } catch {
        failed()
      }
      ta.remove()
    }
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .build-card {
    margin-top: var(--deai-space-2);
    padding: var(--deai-space-2);
    border-radius: var(--deai-radius-card);
    background: #ffffff;
    border: 1px solid var(--deai-border-subtle);
  }

  .build-sha {
    font-size: 21px;
    font-weight: 850;
    letter-spacing: 0.4px;
    margin: var(--deai-space-1) 0;
  }

  .link {
    display: inline-block;
    color: #1d4ed8;
    font-size: 11.5px;
    margin-top: var(--deai-space-1);
  }

  /* 未注入构建 SHA 是警告态：与本页 .version-match.is-mismatch 同款琥珀样式。
     根因：Pages 构建（deploy.yml）只注入 VITE_SUPABASE_*，从不注入 VITE_GIT_COMMIT_SHA，
     所以 buildSha 线上恒为空，琥珀 .callout 永不渲染；这行灰字是用户实际看到的提示。 */
  .sha-warning {
    margin-top: var(--deai-space-1);
    padding: var(--deai-space-1);
    border-radius: var(--deai-radius-card);
    font-size: 11.5px;
    background: rgba(240, 184, 90, 0.07);
    border: 1px solid rgba(240, 184, 90, 0.21);
    color: #d97706;
  }

  .callout {
    border-color: rgba(240, 184, 90, 0.4);
    background: #fffbeb;
  }

  .callout-title {
    font-size: 14px;
    font-weight: 800;
    color: #92400e;
  }

  .latest-verdict {
    font-size: 11.5px;
    font-weight: 800;
  }

  .commit-first-line {
    font-size: 12.5px;
    margin-top: var(--deai-space-1);
    overflow-wrap: anywhere;
  }

  .version-match {
    margin-top: var(--deai-space-1);
    padding: var(--deai-space-1);
    border-radius: var(--deai-radius-card);
    font-size: 11.5px;
  }

  .version-match.is-match {
    background: rgba(74, 222, 128, 0.07);
    border: 1px solid rgba(74, 222, 128, 0.19);
    color: #178a68;
  }

  .version-match.is-mismatch {
    background: rgba(240, 184, 90, 0.07);
    border: 1px solid rgba(240, 184, 90, 0.21);
    color: #d97706;
  }

  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-bottom: var(--deai-space-1);
    align-items: center;
  }

  .search-row {
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    margin-bottom: var(--deai-space-1);
  }

  .search-input {
    flex: 1;
    min-width: 0;
  }

  .run-list {
    display: grid;
    gap: var(--deai-space-1);
    margin-top: var(--deai-space-2);
  }

  .run-card {
    padding: var(--deai-space-2);
    border-radius: var(--deai-radius-card);
    border: 1px solid var(--deai-border-subtle);
    background: var(--el-fill-color-blank);
  }

  .run-head {
    align-items: flex-start;
  }

  .run-title-wrap {
    min-width: 0;
  }

  .run-title {
    font-size: 14px;
    font-weight: 800;
  }

  .commit-rest {
    margin: var(--deai-space-1) 0 0;
    padding: var(--deai-space-1);
    border-radius: var(--deai-radius-card);
    background: var(--el-fill-color-light);
    font-size: 12px;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-family: inherit;
  }

  .run-links {
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .link-icon,
  .sort-icon {
    vertical-align: -2px;
  }

  .run-links .link {
    margin-top: 0;
  }
</style>
