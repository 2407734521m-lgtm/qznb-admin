<template>
  <div class="admin-appclickstats-page">
    <!-- 页头：区间切换 + 刷新（口径与旧站 AdminAppClickStats.tsx 一致） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">软件点击统计</h3>
          <p class="text-xs text-g-500 mt-1">
            谁点了哪个单独软件、点了多少次。只读。入口点一次记一次；二维码扫码本身无法统计，只记管理员点开二维码那一下；电台与真实世界目前站内没有入口，计数为
            0。
          </p>
        </div>
        <ElButton size="small" :loading="loading" @click="() => void load(range, appFilter)">刷新数据</ElButton>
      </div>
      <div class="toolbar">
        <ElButton
          v-for="[days, label] in ranges"
          :key="days"
          :type="range === days ? 'primary' : 'default'"
          size="small"
          @click="changeRange(days)"
        >
          {{ label }}
        </ElButton>
      </div>
      <p v-if="error" class="text-xs mt-2" style="color: var(--deai-danger)">读取失败：{{ error }}</p>
    </div>

    <p v-if="loading && !stats" class="text-sm text-g-500 mb-4">正在读取…</p>

    <template v-if="stats">
      <!-- 核心指标卡 -->
      <div class="stat-grid mb-4">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ total.toLocaleString('zh-CN') }}</div>
          <div class="stat-label">总点击（{{ range }} 天）</div>
          <div class="stat-hint">{{ totalDeltaHint }}</div>
          <Sparkline :values="dailyValues" color="#b48df3" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ dailyAvg.toFixed(1) }}</div>
          <div class="stat-label">日均点击</div>
          <div class="stat-hint">{{ totalDelta === null ? '与上期日均对比读取中' : `与上期日均相比 ${fmtDelta(totalDelta)}` }}</div>
          <Sparkline :values="dailyValues" color="#e8a33d" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ (peakDay?.total ?? 0).toLocaleString('zh-CN') }}</div>
          <div class="stat-label">最高单日</div>
          <div class="stat-hint">{{ peakDay ? `出现在 ${peakDay.day}` : '这段时间还没有点击记录' }}</div>
          <Sparkline :values="dailyValues" color="#67c23a" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activeApps }}</div>
          <div class="stat-label">有点击的软件</div>
          <div class="stat-hint">{{ total === 0 ? '这段时间还没有点击记录' : `共 ${APPS.length} 个 · 点下方榜单可下钻看明细` }}</div>
          <Sparkline :values="dailyValues" color="#e6a23c" />
        </div>
      </div>

      <!-- 每日点击趋势（纯 SVG 折线面积图，复用 analytics 的 LineChart，不引入新图表库） -->
      <div class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">每日点击趋势</h3>
        <p class="text-xs text-g-500 mt-1">点击量时间序列（{{ range }} 天）。</p>
        <LineChart
          :labels="dailySorted.map((d) => d.day.slice(5))"
          :series="[{ key: 'clicks', label: '点击', color: '#b48df3', values: dailyValues }]"
          aria-label="每日点击量趋势"
        />
        <p v-if="total === 0 && !loading" class="text-xs text-g-500 mt-2">
          这段时间还没有点击记录。有人点过入口、更新框或复制链接后，这里会出现计数。
        </p>
      </div>

      <div class="two-col mb-4">
        <!-- 按软件汇总 -->
        <div class="art-card deai-card p-4">
          <h3 class="text-base font-bold">按软件汇总（{{ range }} 天，共 {{ total.toLocaleString('zh-CN') }} 次）</h3>
          <p class="text-xs text-g-500 mt-1">点一行下钻看该软件的最近明细。</p>
          <div class="hbar-list" role="list" aria-label="按软件点击榜单">
            <button
              v-for="item in appBars"
              :key="item.key"
              type="button"
              class="hbar-row"
              role="listitem"
              @click="drillToApp(item.key)"
            >
              <span class="hbar-label">{{ item.label }}</span>
              <span class="hbar-track"><span class="hbar-fill" :style="{ width: `${barPct(item.value, appMax)}%`, background: '#b48df3' }" /></span>
              <span class="hbar-value">{{ item.value.toLocaleString('zh-CN') }}</span>
            </button>
            <p v-if="appBars.length === 0" class="text-xs text-g-500">暂无软件点击记录。</p>
          </div>
        </div>

        <!-- 按动作汇总 -->
        <div class="art-card deai-card p-4">
          <h3 class="text-base font-bold">按动作汇总</h3>
          <div class="toolbar mt-2">
            <ElButton
              v-for="k in ['all', ...APPS]"
              :key="k"
              :type="appFilter === k ? 'primary' : 'default'"
              size="small"
              @click="changeAppFilter(k)"
            >
              {{ k === 'all' ? '全部软件' : appLabel(k) }}
            </ElButton>
          </div>
          <div class="hbar-list" role="list" aria-label="按动作点击榜单">
            <button
              v-for="item in eventBars"
              :key="item.key"
              type="button"
              class="hbar-row"
              role="listitem"
              @click="drillToEvent(item.app, item.event)"
            >
              <span class="hbar-label">{{ item.label }}</span>
              <span class="hbar-track"><span class="hbar-fill" :style="{ width: `${barPct(item.value, eventMax)}%`, background: '#e8a33d' }" /></span>
              <span class="hbar-value">{{ item.value.toLocaleString('zh-CN') }}</span>
            </button>
            <p v-if="eventBars.length === 0 && !loading" class="text-xs text-g-500">暂无动作记录。</p>
          </div>
        </div>
      </div>

      <!-- 按入口 / 设备 / 来源（最近 100 条明细中的分布，样本，不是全量统计） -->
      <div class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">按入口 / 设备 / 来源</h3>
        <p class="text-xs text-g-500 mt-1">最近 100 条明细中的分布（样本），不是全量统计。</p>
        <div class="sample-grid">
          <div>
            <h4 class="sample-title">入口</h4>
            <div class="hbar-list" role="list" aria-label="按入口分布（样本）">
              <div v-for="item in sampleTop(rows, 'source')" :key="item.key" class="hbar-row-static" role="listitem">
                <span class="hbar-label">{{ item.label }}</span>
                <span class="hbar-track"><span class="hbar-fill" :style="{ width: `${barPct(item.value, sampleMax('source'))}%`, background: '#67c23a' }" /></span>
                <span class="hbar-value">{{ item.value.toLocaleString('zh-CN') }}</span>
              </div>
              <p v-if="sampleTop(rows, 'source').length === 0" class="text-xs text-g-500">暂无明细。</p>
            </div>
          </div>
          <div>
            <h4 class="sample-title">设备</h4>
            <div class="hbar-list" role="list" aria-label="按设备分布（样本）">
              <div v-for="item in sampleTop(rows, 'device_label')" :key="item.key" class="hbar-row-static" role="listitem">
                <span class="hbar-label">{{ item.label }}</span>
                <span class="hbar-track"><span class="hbar-fill" :style="{ width: `${barPct(item.value, sampleMax('device_label'))}%`, background: '#67c23a' }" /></span>
                <span class="hbar-value">{{ item.value.toLocaleString('zh-CN') }}</span>
              </div>
              <p v-if="sampleTop(rows, 'device_label').length === 0" class="text-xs text-g-500">暂无明细。</p>
            </div>
          </div>
          <div>
            <h4 class="sample-title">来源平台</h4>
            <div class="hbar-list" role="list" aria-label="按来源平台分布（样本）">
              <div v-for="item in sampleTop(rows, 'client_platform')" :key="item.key" class="hbar-row-static" role="listitem">
                <span class="hbar-label">{{ item.label }}</span>
                <span class="hbar-track"><span class="hbar-fill" :style="{ width: `${barPct(item.value, sampleMax('client_platform'))}%`, background: '#67c23a' }" /></span>
                <span class="hbar-value">{{ item.value.toLocaleString('zh-CN') }}</span>
              </div>
              <p v-if="sampleTop(rows, 'client_platform').length === 0" class="text-xs text-g-500">暂无明细。</p>
            </div>
          </div>
        </div>
      </div>

      <!-- 明细 -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="flex-cb mb-2">
          <div>
            <h3 class="text-base font-bold">{{ drillTitle ?? '最近 100 条明细' }}</h3>
            <p class="text-xs text-g-500 mt-1">
              {{ drill ? '已按下钻条件过滤，可用搜索或上方软件筛选继续缩小范围。' : '点上方榜单任意一行可下钻到对应软件或动作。' }}
            </p>
          </div>
          <div class="head-actions">
            <ElButton v-if="drill" size="small" @click="clearDrill">清除下钻</ElButton>
            <ElButton size="small" :disabled="detailRows.length === 0" @click="exportDetailCsv">
              导出当前明细 CSV（{{ detailRows.length }} 条）
            </ElButton>
          </div>
        </div>
        <ElInput v-model="search" placeholder="搜成员、软件、动作或入口" clearable class="mb-4" style="max-width: 320px" />
        <ElTable :data="pageRows" style="width: 100%" empty-text="暂无明细记录。">
          <ElTableColumn label="时间" width="170">
            <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
          </ElTableColumn>
          <ElTableColumn label="软件"><template #default="{ row }">{{ appLabel(row.app) }}</template></ElTableColumn>
          <ElTableColumn label="动作"><template #default="{ row }">{{ eventLabel(row.event) }}</template></ElTableColumn>
          <ElTableColumn label="成员"><template #default="{ row }">{{ row.display_name || '游客' }}</template></ElTableColumn>
          <ElTableColumn label="入口"><template #default="{ row }">{{ row.source || '—' }}</template></ElTableColumn>
          <ElTableColumn label="版本"><template #default="{ row }">{{ versionText(row) }}</template></ElTableColumn>
          <ElTableColumn label="平台"><template #default="{ row }">{{ row.client_platform || '—' }}</template></ElTableColumn>
          <ElTableColumn label="设备"><template #default="{ row }">{{ row.device_label || '—' }}</template></ElTableColumn>
        </ElTable>
        <ElPagination
          v-if="filteredDetailRows.length > 10"
          v-model:current-page="page"
          :page-size="10"
          layout="prev, pager, next"
          :total="filteredDetailRows.length"
          class="mt-4"
        />
      </div>
    </template>

    <div class="art-card deai-card p-4">
      <h3 class="text-sm font-bold">统计口径</h3>
      <p class="text-xs text-g-500 mt-1" style="line-height: 1.7">
        总点击与按软件/按动作汇总取自 admin_app_click_stats（p_days）；明细取自 admin_list_app_click_events（p_days、p_app、p_limit=100）。
        上期对比：同一统计 RPC 再取双倍窗口，用每日序列拆出上期合计，不做减法估算全量口径。
        入口/设备/来源分布只对最近 100 条明细计数，是样本，不当全量。电台与真实世界目前站内没有入口，计数为 0。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage } from 'element-plus'
  import LineChart from '../analytics/LineChart.vue'
  import Sparkline from '../analytics/Sparkline.vue'

  /**
   * 软件点击统计（只读），口径与旧站 AdminAppClickStats.tsx 一致。
   * 数据源：本站自有点击统计 RPC admin_app_click_stats /
   * admin_list_app_click_events，不接第三方统计，不新增服务。
   * 图表复用 analytics 的纯 SVG LineChart / Sparkline，不引入新图表库。
   */

  interface ClickRow {
    id: number
    created_at: string
    profile_id: string | null
    display_name: string | null
    app: string
    event: string
    source: string
    app_version_name: string | null
    app_version_code: number | null
    client_platform: string
    device_label: string
  }

  interface ClickStats {
    by_app: { app: string; total: number }[]
    by_event: { app: string; event: string; total: number }[]
    daily: { day: string; total: number }[]
  }

  const APP_LABEL: Record<string, string> = {
    main: '主站 App',
    admin: '管理版 App',
    musicdl: '音乐下载 App',
    radio: '电台 App',
    realworld: '真实世界 App',
    music: '音乐站',
    signature: '动态签名'
  }

  const EVENT_LABEL: Record<string, string> = {
    entry_click: '进入',
    download_click: '下载安装包',
    update_prompt_shown: '弹出更新框',
    update_click: '点更新',
    update_ignored: '忽略更新',
    copy_link: '复制下载链接',
    qr_view: '查看二维码'
  }

  const APPS = ['main', 'admin', 'musicdl', 'radio', 'realworld', 'music', 'signature']
  const ranges: [number, string][] = [
    [7, '近 7 天'],
    [30, '近 30 天']
  ]

  function appLabel(app: string): string {
    return APP_LABEL[app] || app
  }

  function eventLabel(event: string): string {
    return EVENT_LABEL[event] || event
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

  function versionText(row: ClickRow): string {
    if (!row.app_version_name) return '—'
    return row.app_version_code ? `${row.app_version_name}（${row.app_version_code}）` : row.app_version_name
  }

  function asStats(value: unknown): ClickStats | null {
    const first = Array.isArray(value) ? value[0] : value
    if (!first || typeof first !== 'object') return null
    return first as ClickStats
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  const rows = ref<ClickRow[]>([])
  const stats = ref<ClickStats | null>(null)
  const priorTotal = ref<number | null>(null)
  const range = ref(7)
  const appFilter = ref('all')
  const loading = ref(true)
  const error = ref('')
  const drill = ref<{ app: string; event: string } | null>(null)
  const search = ref('')
  const page = ref(1)

  async function load(days: number, app: string): Promise<void> {
    loading.value = true
    const [{ data: statData, error: statError }, { data: priorData }] = await Promise.all([
      supabase.rpc('admin_app_click_stats', { p_days: days }),
      supabase.rpc('admin_app_click_stats', { p_days: days * 2 })
    ])
    const { data, error: listError } = await supabase.rpc('admin_list_app_click_events', {
      p_days: days,
      p_app: app === 'all' ? null : app,
      p_limit: 100
    })
    if (statError || listError) {
      error.value = errMsg(statError || listError)
      rows.value = []
      stats.value = null
      priorTotal.value = null
      ElMessage.error('软件点击统计读取失败：' + error.value)
    } else {
      error.value = ''
      stats.value = asStats(statData)
      rows.value = ((data ?? []) as ClickRow[])
      const priorStats = asStats(priorData)
      const daily = [...(priorStats?.daily ?? [])].sort((a, b) => a.day.localeCompare(b.day))
      const priorDays = daily.slice(0, Math.max(0, daily.length - days))
      priorTotal.value = priorDays.length ? priorDays.reduce((sum, d) => sum + Number(d.total || 0), 0) : null
    }
    loading.value = false
  }

  function changeRange(days: number): void {
    drill.value = null
    page.value = 1
    range.value = days
    void load(days, appFilter.value)
  }

  function changeAppFilter(app: string): void {
    drill.value = null
    page.value = 1
    appFilter.value = app
    void load(range.value, app)
  }

  function drillToApp(app: string): void {
    appFilter.value = app
    drill.value = { app, event: '' }
    page.value = 1
    void load(range.value, app)
  }

  function drillToEvent(app: string, event: string): void {
    appFilter.value = app
    drill.value = { app, event }
    page.value = 1
    void load(range.value, app)
  }

  function clearDrill(): void {
    drill.value = null
    appFilter.value = 'all'
    page.value = 1
    void load(range.value, 'all')
  }

  onMounted(() => {
    void load(range.value, appFilter.value)
  })

  const total = computed(() => (stats.value?.by_app ?? []).reduce((sum, x) => sum + Number(x.total || 0), 0))
  const totalDelta = computed(() => {
    if (priorTotal.value === null || priorTotal.value === 0) return null
    return ((total.value - priorTotal.value) / priorTotal.value) * 100
  })
  const totalDeltaHint = computed(() => {
    if (totalDelta.value === null) {
      return priorTotal.value === 0 ? '上期无点击' : '上期对比读取中'
    }
    return `较上期 ${fmtDelta(totalDelta.value)} · 上期 ${priorTotal.value?.toLocaleString('zh-CN')} 次`
  })
  function fmtDelta(pct: number): string {
    return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`
  }
  const dailySorted = computed(() =>
    [...(stats.value?.daily ?? [])].sort((a, b) => a.day.localeCompare(b.day))
  )
  const dailyValues = computed(() => dailySorted.value.map((d) => Number(d.total || 0)))
  const dailyAvg = computed(() => (range.value > 0 ? total.value / range.value : 0))
  const peakDay = computed(() =>
    dailySorted.value.reduce<{ day: string; total: number } | null>(
      (best, d) => (!best || Number(d.total || 0) > best.total ? { day: d.day, total: Number(d.total || 0) } : best),
      null
    )
  )
  const activeApps = computed(() => (stats.value?.by_app ?? []).filter((x) => Number(x.total || 0) > 0).length)
  const appBars = computed(() =>
    [...(stats.value?.by_app ?? [])]
      .sort((a, b) => Number(b.total || 0) - Number(a.total || 0))
      .map((x) => ({ key: x.app, label: appLabel(x.app), value: Number(x.total || 0) }))
  )
  const appMax = computed(() => Math.max(1, ...appBars.value.map((b) => b.value)))
  const eventRows = computed(() => {
    const list = (stats.value?.by_event ?? []).filter((x) => appFilter.value === 'all' || x.app === appFilter.value)
    return list.sort((a, b) => Number(b.total) - Number(a.total)).slice(0, 12)
  })
  const eventBars = computed(() =>
    eventRows.value.map((x) => ({
      key: `${x.app}-${x.event}`,
      app: x.app,
      event: x.event,
      label: `${appLabel(x.app)} · ${eventLabel(x.event)}`,
      value: Number(x.total || 0)
    }))
  )
  const eventMax = computed(() => Math.max(1, ...eventBars.value.map((b) => b.value)))

  /** 样本分布：只对最近 100 条明细计数，标题会写明是样本，不当全量。 */
  function sampleTop(list: ClickRow[], field: 'source' | 'device_label' | 'client_platform', limit = 6) {
    const counts = new Map<string, number>()
    for (const row of list) {
      const key = (row[field] || '—').trim() || '—'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([label, value]) => ({ key: label, label, value }))
  }
  function sampleMax(field: 'source' | 'device_label' | 'client_platform'): number {
    return Math.max(1, ...sampleTop(rows.value, field).map((i) => i.value))
  }
  function barPct(value: number, max: number): number {
    return max > 0 ? Math.max(2, (value / max) * 100) : 0
  }

  const detailRows = computed(() => {
    let list = rows.value
    if (appFilter.value !== 'all') list = list.filter((row) => row.app === appFilter.value)
    if (drill.value?.event) list = list.filter((row) => row.event === drill.value?.event)
    return list
  })
  const filteredDetailRows = computed(() => {
    const q = search.value.trim()
    if (!q) return detailRows.value
    return detailRows.value.filter((row) =>
      `${row.display_name ?? ''} ${appLabel(row.app)} ${eventLabel(row.event)} ${row.source ?? ''}`.includes(q)
    )
  })
  const pageRows = computed(() => filteredDetailRows.value.slice((page.value - 1) * 10, page.value * 10))

  const drillTitle = computed(() =>
    drill.value
      ? `下钻：${appLabel(drill.value.app)}${drill.value.event ? ` · ${eventLabel(drill.value.event)}` : ''}`
      : null
  )

  watch(search, () => {
    page.value = 1
  })

  /** wo55-218 导出当前明细 CSV：只导下钻/筛选后的 detailRows（最近 100 条明细的子集）。 */
  function exportDetailCsv(): void {
    if (!detailRows.value.length) {
      ElMessage.info('当前筛选下没有明细可导出。')
      return
    }
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`
    const lines = [
      ['时间', '软件', '动作', '成员', '入口', '版本', '平台', '设备'].map(escapeCell).join(',')
    ]
    detailRows.value.forEach((row) => {
      lines.push(
        [
          row.created_at ? new Date(row.created_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : '时间未知',
          appLabel(row.app),
          eventLabel(row.event),
          row.display_name || '游客',
          row.source || '—',
          versionText(row),
          row.client_platform || '—',
          row.device_label || '—'
        ]
          .map(escapeCell)
          .join(',')
      )
    })
    const today = new Date()
    const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `软件点击明细-${stamp}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success(`已导出当前明细 ${detailRows.value.length} 条为 CSV。`)
  }
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--deai-space-2);
  }

  @media (max-width: 1100px) {
    .stat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 700px) {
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

  .two-col {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--deai-space-2);
  }

  @media (max-width: 900px) {
    .two-col {
      grid-template-columns: 1fr;
    }
  }

  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .head-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
  }

  .hbar-list {
    display: grid;
    gap: var(--deai-space-1);
    margin-top: var(--deai-space-2);
  }

  .hbar-row,
  .hbar-row-static {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    min-width: 0;
  }

  button.hbar-row {
    width: 100%;
    padding: var(--deai-space-1);
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    text-align: left;
    font: inherit;
    color: inherit;
  }

  button.hbar-row:hover {
    background: var(--el-fill-color-light);
    border-color: var(--el-border-color-lighter);
  }

  .hbar-label {
    flex: 0 0 150px;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 700px) {
    .hbar-label {
      flex-basis: 110px;
    }
  }

  .hbar-track {
    flex: 1 1 auto;
    height: 10px;
    border-radius: 5px;
    background: var(--el-fill-color);
    overflow: hidden;
    min-width: 40px;
  }

  .hbar-fill {
    display: block;
    height: 100%;
    border-radius: 5px;
  }

  .hbar-value {
    flex: 0 0 auto;
    font-size: 13px;
    font-weight: 700;
    text-align: right;
    min-width: 36px;
  }

  .sample-grid {
    display: grid;
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  .sample-title {
    margin: 0 0 4px;
    font-size: 13px;
  }
</style>
