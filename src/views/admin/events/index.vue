<template>
  <div class="admin-events-page">
    <!-- 统计卡（口径与旧站 EventTab.tsx 一致） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ list.length }}</div>
        <div class="stat-label">活动</div>
        <div class="stat-hint">最近 30 个活动，按开始时间排序</div>
      </div>
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ upcomingCount }}</div>
        <div class="stat-label">即将开始</div>
        <div class="stat-hint">未到结束时间的活动</div>
      </div>
      <div class="art-card deai-card stat-card">
        <div class="stat-value">{{ pastCount }}</div>
        <div class="stat-label">已结束</div>
        <div class="stat-hint">已过结束时间的活动</div>
      </div>
    </div>

    <!-- 新建活动 -->
    <section class="art-card deai-card p-4 mb-4" aria-label="新建活动">
      <h3 class="text-base font-bold">新建活动</h3>
      <p class="text-xs text-g-500 mt-1 mb-4">发布后成员即可报名；名额与结束时间不填表示不限 / 待定。</p>
      <div class="form-field">
        <label for="event-new-title">活动标题</label>
        <ElInput id="event-new-title" v-model="title" placeholder="活动标题，如：毕业聚餐" maxlength="60" />
      </div>
      <div class="form-field">
        <label for="event-new-desc">活动介绍</label>
        <ElInput
          id="event-new-desc"
          v-model="desc"
          type="textarea"
          :rows="2"
          placeholder="活动介绍…"
          maxlength="500"
        />
      </div>
      <div class="form-row">
        <el-date-picker
          v-model="startAt"
          type="datetime"
          placeholder="开始时间（可选）"
          style="flex: 1 1 160px"
        />
        <el-date-picker
          v-if="endsReady"
          v-model="endAt"
          type="datetime"
          placeholder="结束时间（可选）"
          style="flex: 1 1 160px"
        />
        <ElInput v-model="loc" placeholder="地点" style="flex: 1 1 160px" />
        <ElInput
          v-model="cap"
          placeholder="名额（可选）"
          inputmode="numeric"
          aria-label="名额（可选，不填不限）"
          style="flex: 1 1 160px"
        />
      </div>
      <ElButton type="primary" :loading="adding" @click="() => void add()">发布活动</ElButton>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </section>

    <!-- 活动列表 -->
    <section class="art-card deai-card p-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">活动列表</h3>
          <p class="text-xs text-g-500 mt-1">点“报名名单”展开签到与名额 / 结束时间编辑；删除会连报名数据一起删，需二次确认。</p>
        </div>
        <span class="text-xs text-g-500" style="white-space: nowrap; flex-shrink: 0">共 {{ list.length }} 个</span>
      </div>

      <div class="toolbar">
        <ElButton :type="onlyUpcoming ? 'primary' : 'default'" size="small" @click="onlyUpcoming = !onlyUpcoming">
          <ArtSvgIcon v-if="onlyUpcoming" icon="ri:check-line" />只看未开始
        </ElButton>
        <span class="text-xs text-g-500">未开始 {{ notStartedCount }} 个</span>
      </div>

      <ElInput v-model="query" placeholder="搜索活动标题、地点…" clearable class="mb-4" style="width: 100%" />
      <div class="toolbar">
        <ElButton
          v-for="opt in statusFilterOptions"
          :key="opt.value"
          :type="statusFilter === opt.value ? 'primary' : 'default'"
          size="small"
          @click="statusFilter = opt.value"
        >
          {{ opt.label }}
        </ElButton>
        <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
        <ElButton size="small" :disabled="!rows.length" @click="exportEventList">导出 CSV</ElButton>
      </div>
      <p class="text-xs text-g-500">当前显示 {{ rows.length }} 条 · 最多读取最近 30 个</p>

      <p v-if="loading && list.length === 0" class="text-sm text-g-500">正在加载活动…</p>
      <p v-else-if="rows.length === 0" class="text-sm text-g-500">
        {{ list.length === 0 ? '暂无活动' : '这个筛选下没有活动' }}
      </p>

      <ElTable v-else :data="rows" row-key="id" stripe>
        <ElTableColumn label="活动" min-width="160">
          <template #default="{ row }">
            <strong>{{ row.title }}</strong>
            <div v-if="row.description" class="cell-sub">{{ String(row.description).slice(0, 80) }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="时间" min-width="150">
          <template #default="{ row }">
            <span style="white-space: nowrap">
              {{ row.event_at ? formatTime(row.event_at) : '时间待定' }}{{ row.ends_at ? ` ～ ${formatTime(row.ends_at)}` : '' }}
            </span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="地点" width="80">
          <template #default="{ row }">
            <span>{{ row.location || '—' }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="已报名" width="64" align="right">
          <template #default="{ row }">
            <span>{{ (counts[row.id] || { registered: 0 }).registered }} 人</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="已签到" width="64" align="right">
          <template #default="{ row }">
            <span>{{ (counts[row.id] || { checked_in: 0 }).checked_in }} 人</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="名额" width="72">
          <template #default="{ row }">
            <span>{{ row.capacity != null ? `${row.capacity} 人` : '不限名额' }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="72">
          <template #default="{ row }">
            <ElTag :type="eventStatus(row).cls === 'is-info' ? 'primary' : 'info'">{{ eventStatus(row).label }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <span style="display: inline-flex; gap: var(--deai-space-1); flex-wrap: wrap">
              <ElButton size="small" @click="() => void toggleOpen(row.id)">
                {{ openId === row.id ? '收起名单' : '报名名单' }}
              </ElButton>
              <ElButton
                size="small"
                :disabled="!canExcelImport"
                :title="canExcelImport ? '从 Excel 导入报名' : '需管理员权限（未完成二级 PIN 验证时同样不可用）'"
                @click="() => openEventImport(row)"
              >
                导入报名
              </ElButton>
              <ElButton size="small" :loading="busyKey === 'csv-' + row.id" @click="() => void exportCsv(row)">
                {{ busyKey === 'csv-' + row.id ? '导出中…' : '导出 CSV' }}
              </ElButton>
              <ElButton size="small" type="danger" @click="() => void del(row.id)">删除</ElButton>
            </span>
          </template>
        </ElTableColumn>
      </ElTable>

      <!-- 报名名单展开区 -->
      <div v-if="openEvent" style="margin-top: var(--deai-space-2); padding-top: var(--deai-space-2); border-top: 1px solid var(--el-border-color-lighter)">
        <div class="flex-cb">
          <strong style="font-size: 14px">{{ openEvent.title }} · 报名名单</strong>
          <ElButton size="small" @click="openId = null">收起</ElButton>
        </div>
        <p v-if="busyKey === 'load-' + openEvent.id" class="text-sm text-g-500">正在读取名单…</p>
        <template v-if="openData">
          <p class="text-xs text-g-500" style="margin: 8px 0 0">
            报名 {{ openData.stats.registered }} 人 · 已签到 {{ openData.stats.checked_in }} 人 · 已取消
            {{ openData.stats.cancelled }} 人
          </p>
          <!-- 报名名单状态筛选 -->
          <div class="toolbar mt-4" role="group" aria-label="按报名状态筛选">
            <ElButton
              v-for="[key, label] in signupFilterOptions"
              :key="key"
              :type="signupFilter === key ? 'primary' : 'default'"
              size="small"
              @click="signupFilter = key"
            >
              {{ label }}
            </ElButton>
          </div>
          <!-- 报名时间排序 -->
          <div class="toolbar" role="group" aria-label="按报名时间排序">
            <ElButton
              v-for="[key, label] in signupOrderOptions"
              :key="key"
              :type="signupOrder === key ? 'primary' : 'default'"
              size="small"
              @click="signupOrder = key"
            >
              {{ label }}
            </ElButton>
          </div>
          <!-- 批量操作栏 -->
          <div v-if="(openData.signups ?? []).length > 0" class="batch-bar">
            <ElButton size="small" @click="toggleSignupAll">全选当前筛选</ElButton>
            <span>已选 {{ selectedSignups.length }} 人</span>
            <template v-if="selectedSignups.length > 0">
              <ElButton size="small" :disabled="signupBatchBusy" @click="() => void batchCheckin(openId ?? 0, true)">
                批量签到
              </ElButton>
              <ElButton size="small" :disabled="signupBatchBusy" @click="() => void batchCheckin(openId ?? 0, false)">
                批量取消签到
              </ElButton>
              <ElButton size="small" @click="selectedSignups = []">取消选择</ElButton>
            </template>
          </div>
          <!-- 批量结果汇总 -->
          <div v-if="signupBatchResult" class="result-block">
            <strong style="font-size: 13px">
              {{ signupBatchResult.title }}结果：成功 {{ signupBatchResult.ok }} 人
              <template v-if="signupBatchResult.failed.length > 0"> · 失败 {{ signupBatchResult.failed.length }} 人</template>
              <template v-if="signupBatchResult.skipped.length > 0"> · 跳过 {{ signupBatchResult.skipped.length }} 人</template>
            </strong>
            <p v-for="(f, i) in signupBatchResult.failed" :key="'fail-' + i" class="text-xs text-g-500" style="margin: 4px 0 0">
              失败：{{ f.name }} —— {{ f.reason }}
            </p>
            <p v-for="(s, i) in signupBatchResult.skipped" :key="'skip-' + i" class="text-xs text-g-500" style="margin: 4px 0 0">
              跳过：{{ s.name }} —— {{ s.reason }}
            </p>
            <div style="margin-top: var(--deai-space-1)">
              <ElButton size="small" @click="signupBatchResult = null">关闭</ElButton>
            </div>
          </div>
          <!-- 名额 / 结束时间编辑 -->
          <div class="inline-editor">
            <ElInput
              v-model="capEdit"
              placeholder="名额（可选）"
              inputmode="numeric"
              :aria-label="`${openEvent.title} 名额（可选，清空不限）`"
              style="width: 130px"
            />
            <ElButton size="small" :loading="busyKey === 'cap-' + openEvent.id" @click="() => void saveCapacity(openEvent)">
              {{ busyKey === 'cap-' + openEvent.id ? '保存中…' : '保存名额' }}
            </ElButton>
          </div>
          <div v-if="endsReady" class="inline-editor">
            <el-date-picker
              v-model="endEdit"
              type="datetime"
              placeholder="结束时间（可选）"
              style="flex: 1 1 160px"
            />
            <ElButton size="small" :loading="busyKey === 'end-' + openEvent.id" @click="() => void saveEnd(openEvent)">
              {{ busyKey === 'end-' + openEvent.id ? '保存中…' : '保存结束时间' }}
            </ElButton>
          </div>
          <!-- 报名名单表 -->
          <div style="margin-top: var(--deai-space-1)">
            <ElTable
              ref="signupTableRef"
              :data="filteredSignups"
              row-key="profile_id"
              stripe
              @selection-change="onSignupSelectionChange"
            >
              <ElTableColumn type="selection" width="45" />
              <ElTableColumn label="姓名" min-width="90">
                <template #default="{ row }">
                  <strong>{{ row.display_name || row.username || '成员' }}</strong>
                </template>
              </ElTableColumn>
              <ElTableColumn label="用户名" width="100">
                <template #default="{ row }">
                  <span>{{ row.username ? `@${row.username}` : '—' }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="状态" width="72">
                <template #default="{ row }">
                  <ElTag :type="row.status === 'cancelled' ? 'info' : row.checked_in_at ? 'success' : 'primary'">
                    {{ statusLabel(row) }}
                  </ElTag>
                </template>
              </ElTableColumn>
              <ElTableColumn label="报名时间" width="150">
                <template #default="{ row }">
                  <span style="white-space: nowrap">{{ formatTime(row.created_at) }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="签到时间" width="150">
                <template #default="{ row }">
                  <span style="white-space: nowrap">{{ row.checked_in_at ? formatTime(row.checked_in_at) : '—' }}</span>
                </template>
              </ElTableColumn>
              <ElTableColumn label="操作" width="90" fixed="right">
                <template #default="{ row }">
                  <ElButton
                    v-if="row.status === 'registered'"
                    size="small"
                    :type="row.checked_in_at ? 'default' : 'primary'"
                    :loading="busyKey === 'checkin-' + (openId ?? 0) + '-' + row.profile_id"
                    @click="() => void toggleCheckin(openId ?? 0, row)"
                  >
                    {{ busyKey === 'checkin-' + (openId ?? 0) + '-' + row.profile_id ? '处理中…' : row.checked_in_at ? '取消签到' : '签到' }}
                  </ElButton>
                  <span v-else class="text-xs text-g-500">—</span>
                </template>
              </ElTableColumn>
            </ElTable>
            <p v-if="filteredSignups.length === 0" class="text-sm text-g-500">
              {{ signupFilter === 'all' ? '还没有人报名' : '这个状态下没有报名人' }}
            </p>
          </div>
          <div class="toolbar mt-4">
            <ElButton size="small" :loading="busyKey === 'csv-' + openEvent.id" @click="() => void exportCsv(openEvent)">
              {{ busyKey === 'csv-' + openEvent.id ? '导出中…' : '导出 CSV' }}
            </ElButton>
            <ElButton
              size="small"
              :loading="busyKey === 'wo55-128-' + openEvent.id"
              @click="() => void exportSignupCheckinCsv(openEvent)"
            >
              {{ busyKey === 'wo55-128-' + openEvent.id ? '导出中…' : '导出签到名单 CSV' }}
            </ElButton>
            <!-- 工单 #55 第 8 批（477）：活动报名 Excel 导入入口 -->
            <ElButton
              size="small"
              :disabled="!canExcelImport"
              :loading="templateBusy"
              :title="canExcelImport ? '下载活动报名导入模板（.xlsx）' : '需管理员权限（未完成二级 PIN 验证时同样不可用）'"
              @click="() => void downloadEventTemplate()"
            >
              {{ templateBusy ? '生成中…' : '下载模板' }}
            </ElButton>
            <ElButton
              size="small"
              type="primary"
              :disabled="!canExcelImport"
              :title="canExcelImport ? '从 Excel 导入报名' : '需管理员权限（未完成二级 PIN 验证时同样不可用）'"
              @click="() => openEventImport(openEvent)"
            >
              导入报名
            </ElButton>
          </div>
        </template>
      </div>
    </section>

    <!-- 工单 #55 第 8 批（473~480）：活动报名 Excel 导入弹窗 -->
    <ExcelImportDialog
      v-model="importOpen"
      kind="event_registration"
      :event-id="importEvent?.id ?? null"
      :event-title="importEvent?.title ?? ''"
      @imported="() => void onExcelImported()"
    />
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { buildExcelImportTemplate, getExcelImportSpec } from '@/utils/excelImport'
  import ExcelImportDialog from '../ExcelImportDialog.vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import type { ElTable } from 'element-plus'

  interface EventRow {
    id: number
    title: string | null
    description: string | null
    event_at: string | null
    ends_at: string | null
    location: string | null
    capacity: number | null
    created_by?: string | null
  }
  interface SignupRow {
    profile_id: string
    display_name: string | null
    username: string | null
    status: string
    created_at: string
    checked_in_at: string | null
  }
  interface SignupData {
    event_id: number
    stats: { registered: number; checked_in: number; cancelled: number }
    signups: SignupRow[]
  }
  interface BatchResult {
    title: string
    ok: number
    failed: { name: string; reason: string }[]
    skipped: { name: string; reason: string }[]
  }

  type EventStatusKey = 'upcoming' | 'past' | 'unscheduled'
  type SignupFilterKey = 'all' | 'registered' | 'checked_in' | 'cancelled'

  const list = ref<EventRow[]>([])
  const counts = ref<Record<number, { registered: number; checked_in: number }>>({})
  const endsReady = ref(false)
  const loading = ref(true)
  const adding = ref(false)
  const msg = ref('')
  const query = ref('')
  const statusFilter = ref<EventStatusKey | 'all'>('all')
  const onlyUpcoming = ref(false)
  const openId = ref<number | null>(null)
  const signupData = ref<Record<number, SignupData>>({})
  const busyKey = ref('')
  const selectedSignups = ref<string[]>([])
  const signupFilter = ref<SignupFilterKey>('all')
  const signupOrder = ref<'asc' | 'desc'>('asc')
  const signupBatchBusy = ref(false)
  const signupBatchResult = ref<BatchResult | null>(null)
  const signupTableRef = ref<InstanceType<typeof ElTable> | null>(null)
  // 工单 #55 第 8 批（477/480）：活动报名 Excel 导入；入口仅管理员可见，
  // my_role() 对未完成二级 PIN 的管理员返回 member，同样置灰（后端再校验一次）。
  const canExcelImport = ref(false)
  const importOpen = ref(false)
  const importEvent = ref<EventRow | null>(null)
  const templateBusy = ref(false)

  // 新建表单
  const title = ref('')
  const desc = ref('')
  const startAt = ref<Date | null>(null)
  const endAt = ref<Date | null>(null)
  const loc = ref('')
  const cap = ref('')
  // 展开区编辑态（随 openId 切换时重置）
  const capEdit = ref('')
  const endEdit = ref<Date | null>(null)

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }
  function formatTime(s: string): string {
    return new Date(s).toLocaleString()
  }
  function toDate(iso: string | null | undefined): Date | null {
    if (!iso) return null
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? null : d
  }
  // 名额输入解析（旧站 fx5ProHelpers.parseCapacityInput 的等价实现）：
  // 空表示不限名额（null），正整数返回数字，其余返回 undefined（非法）。
  function parseCapacityInput(raw: string): number | null | undefined {
    const t = raw.trim()
    if (!t) return null
    if (!/^\d+$/.test(t)) return undefined
    const n = Number(t)
    return n > 0 ? n : undefined
  }

  function statusLabel(r: SignupRow): string {
    if (r.status === 'cancelled') return '已取消'
    return r.checked_in_at ? '已签到' : '已报名'
  }
  function signupStatusKey(r: SignupRow): Exclude<SignupFilterKey, 'all'> {
    if (r.status === 'cancelled') return 'cancelled'
    return r.checked_in_at ? 'checked_in' : 'registered'
  }
  // 活动状态：已结束按有效结束时间判定（ends_at 为空回落到 event_at）；未到
  // 结束时间视为即将开始，开始与结束时间都为空视为时间待定。
  function eventEnd(e: EventRow): string | null {
    return e.ends_at ?? e.event_at ?? null
  }
  function eventStatus(e: EventRow): { label: string; cls: string } {
    const end = eventEnd(e)
    if (!end) return { label: '时间待定', cls: 'is-muted' }
    return new Date(end).getTime() > Date.now() ? { label: '即将开始', cls: 'is-info' } : { label: '已结束', cls: 'is-muted' }
  }
  function eventStatusKey(e: EventRow): EventStatusKey {
    if (!e.event_at && !e.ends_at) return 'unscheduled'
    const end = eventEnd(e)
    if (!end) return 'unscheduled'
    return new Date(end).getTime() > Date.now() ? 'upcoming' : 'past'
  }
  // 签到用时（小时）：已签到行填（签到时间 − 报名时间）/ 3600000，保留 1 位小数；
  // 未签到 / 已取消 / 时间缺失或无效时留空。
  function checkinHours(r: SignupRow): string {
    if (r.status === 'cancelled' || !r.checked_in_at || !r.created_at) return ''
    const ms = new Date(r.checked_in_at).getTime() - new Date(r.created_at).getTime()
    return Number.isFinite(ms) && ms >= 0 ? (ms / 3600000).toFixed(1) : ''
  }

  const upcomingCount = computed<number>(() =>
    list.value.filter((e) => {
      const end = eventEnd(e)
      return end && new Date(end).getTime() > Date.now()
    }).length
  )
  const pastCount = computed<number>(() =>
    list.value.filter((e) => {
      const end = eventEnd(e)
      return end && new Date(end).getTime() <= Date.now()
    }).length
  )
  const notStartedCount = computed<number>(() =>
    list.value.filter((e) => e.event_at && new Date(e.event_at).getTime() > Date.now()).length
  )
  const unscheduledCount = computed<number>(() => list.value.filter((e) => eventStatusKey(e) === 'unscheduled').length)
  const statusFilterOptions = computed<Array<{ value: EventStatusKey | 'all'; label: string }>>(() => [
    { value: 'all', label: `全部 ${list.value.length}` },
    { value: 'upcoming', label: `即将开始 ${upcomingCount.value}` },
    { value: 'past', label: `已结束 ${pastCount.value}` },
    { value: 'unscheduled', label: `时间待定 ${unscheduledCount.value}` }
  ])
  const rows = computed<Array<EventRow & { statusKey: EventStatusKey }>>(() => {
    const q = query.value.trim().toLocaleLowerCase()
    return list.value
      .filter((e) => {
        if (onlyUpcoming.value && !(e.event_at && new Date(e.event_at).getTime() > Date.now())) return false
        if (statusFilter.value !== 'all' && eventStatusKey(e) !== statusFilter.value) return false
        if (!q) return true
        return `${e.title ?? ''} ${e.location ?? ''} ${e.description ?? ''}`.toLocaleLowerCase().includes(q)
      })
      .map((e) => ({ ...e, statusKey: eventStatusKey(e) }))
  })
  const openEvent = computed<EventRow | null>(() =>
    openId.value != null ? list.value.find((e) => e.id === openId.value) ?? null : null
  )
  const openData = computed<SignupData | undefined>(() => (openId.value != null ? signupData.value[openId.value] : undefined))
  const signupFilterOptions = computed<Array<[SignupFilterKey, string]>>(() => {
    const signups = openData.value?.signups ?? []
    return [
      ['all', `全部 ${signups.length}`],
      ['registered', `已报名 ${signups.filter((r) => signupStatusKey(r) === 'registered').length}`],
      ['checked_in', `已签到 ${signups.filter((r) => signupStatusKey(r) === 'checked_in').length}`],
      ['cancelled', `已取消 ${signups.filter((r) => signupStatusKey(r) === 'cancelled').length}`]
    ]
  })
  const signupOrderOptions: Array<['asc' | 'desc', string]> = [
    ['asc', '最早报名在前'],
    ['desc', '最新报名在前']
  ]
  const filteredSignups = computed<SignupRow[]>(() =>
    (openData.value?.signups ?? [])
      .filter((r) => signupFilter.value === 'all' || signupStatusKey(r) === signupFilter.value)
      .sort((a, b) => {
        const ta = Date.parse(a.created_at) || 0
        const tb = Date.parse(b.created_at) || 0
        return signupOrder.value === 'asc' ? ta - tb : tb - ta
      })
  )

  function say(s: string) {
    msg.value = s
  }

  async function loadCounts() {
    const { data } = await supabase.from('event_regs').select('event_id,status,checked_in_at')
    const mp: Record<number, { registered: number; checked_in: number }> = {}
    ;((data ?? []) as { event_id: number; status: string; checked_in_at: string | null }[]).forEach((r) => {
      if (r.status !== 'registered') return
      const c = mp[r.event_id] || (mp[r.event_id] = { registered: 0, checked_in: 0 })
      c.registered++
      if (r.checked_in_at) c.checked_in++
    })
    counts.value = mp
  }
  async function load(quiet = false) {
    if (!quiet) loading.value = true
    const { data, error } = await supabase.from('events').select('*').order('event_at', { ascending: true }).limit(30)
    if (error) {
      say('读取活动失败：' + errMsg(error))
      if (!quiet) loading.value = false
      return
    }
    list.value = (data ?? []) as EventRow[]
    if (!quiet) loading.value = false
    void loadCounts()
  }
  // 结束时间字段随迁移上线：迁移前列不存在，结束时间入口先隐藏（探测到列才显示）。
  async function detectEndsColumn() {
    const { error } = await supabase.from('events').select('ends_at').limit(1)
    endsReady.value = !error
  }

  // 工单 #55 第 8 批（480）：导入入口权限走 my_role()，与后端导入 RPC 同一口径。
  async function detectExcelImportRole() {
    const { data: role } = await supabase.rpc('my_role')
    canExcelImport.value = role === 'admin' || role === 'super_admin'
  }

  function openEventImport(e: EventRow | null) {
    if (!e || !canExcelImport.value) return
    importEvent.value = e
    importOpen.value = true
  }

  async function downloadEventTemplate() {
    if (!canExcelImport.value || templateBusy.value) return
    templateBusy.value = true
    try {
      await buildExcelImportTemplate(await getExcelImportSpec('event_registration'))
      ElMessage.success('模板已下载：黄色表头为必填列，数据从第 2 行开始填。')
    } catch (err) {
      say('模板下载失败：' + errMsg(err))
    } finally {
      templateBusy.value = false
    }
  }

  async function onExcelImported() {
    if (openId.value != null) await fetchSignups(openId.value)
    void loadCounts()
    await load(true)
  }

  async function fetchSignups(eventId: number): Promise<SignupData | null> {
    const { data, error } = await supabase.rpc('admin_event_signups', { p_event_id: eventId })
    if (error) {
      say('读取报名名单失败：' + errMsg(error))
      return null
    }
    const parsed = data as unknown as SignupData
    signupData.value = { ...signupData.value, [eventId]: parsed }
    return parsed
  }

  async function toggleOpen(eventId: number) {
    if (openId.value === eventId) {
      openId.value = null
      return
    }
    openId.value = eventId
    selectedSignups.value = []
    signupFilter.value = 'all'
    signupBatchResult.value = null
    const ev = list.value.find((e) => e.id === eventId)
    capEdit.value = ev?.capacity != null ? String(ev.capacity) : ''
    endEdit.value = toDate(ev?.ends_at)
    signupTableRef.value?.clearSelection()
    if (!signupData.value[eventId]) {
      busyKey.value = 'load-' + eventId
      await fetchSignups(eventId)
      busyKey.value = ''
    }
  }

  async function toggleCheckin(eventId: number, row: SignupRow) {
    const key = 'checkin-' + eventId + '-' + row.profile_id
    busyKey.value = key
    const { error } = await supabase.rpc('admin_event_checkin', {
      p_event_id: eventId,
      p_profile_id: row.profile_id,
      p_checked: !row.checked_in_at
    })
    busyKey.value = ''
    if (error) return say('签到操作失败：' + errMsg(error))
    await fetchSignups(eventId)
    void loadCounts()
    say(row.checked_in_at ? '已取消签到' : '已签到')
  }

  function onSignupSelectionChange(rows: SignupRow[]) {
    selectedSignups.value = rows.map((r) => r.profile_id)
  }
  function toggleSignupAll() {
    const table = signupTableRef.value
    if (!table) return
    const filtered = filteredSignups.value
    if (filtered.length > 0 && filtered.every((r) => selectedSignups.value.includes(r.profile_id))) {
      filtered.forEach((r) => table.toggleRowSelection(r, false))
    } else {
      filtered.forEach((r) => table.toggleRowSelection(r, true))
    }
  }

  async function batchCheckin(eventId: number, checked: boolean) {
    const data = signupData.value[eventId]
    if (!data) return
    const selected = data.signups ?? []
    const rows = selected.filter((r) => selectedSignups.value.includes(r.profile_id))
    if (!rows.length) {
      say('先勾选要操作的报名人')
      return
    }
    const action = checked ? '批量签到' : '批量取消签到'
    try {
      await ElMessageBox.confirm(
        `${action}已选的 ${rows.length} 人？${checked ? '已经签到的人会跳过' : '还没签到的人会跳过'}，已取消报名的人不参与。`,
        action,
        { confirmButtonText: action, cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    signupBatchBusy.value = true
    signupBatchResult.value = null
    let done = 0
    const failed: { name: string; reason: string }[] = []
    const skipped: { name: string; reason: string }[] = []
    for (const row of rows) {
      const name = row.display_name || row.username || '成员'
      if (row.status === 'cancelled') {
        skipped.push({ name, reason: '已取消报名' })
        continue
      }
      if (checked && row.checked_in_at) {
        skipped.push({ name, reason: '已签到' })
        continue
      }
      if (!checked && !row.checked_in_at) {
        skipped.push({ name, reason: '未签到' })
        continue
      }
      const { error } = await supabase.rpc('admin_event_checkin', {
        p_event_id: eventId,
        p_profile_id: row.profile_id,
        p_checked: checked
      })
      if (error) {
        failed.push({ name, reason: errMsg(error) })
        continue
      }
      done += 1
    }
    signupBatchBusy.value = false
    selectedSignups.value = []
    signupTableRef.value?.clearSelection()
    signupBatchResult.value = { title: action, ok: done, failed, skipped }
    say(`${action}完成：成功 ${done} 人，失败 ${failed.length} 人，跳过 ${skipped.length} 人`)
    await fetchSignups(eventId)
    void loadCounts()
  }

  function downloadCsv(filename: string, header: string[], bodyRows: string[][]) {
    const exportRows = [header, ...bodyRows]
    const csv =
      '\uFEFF' +
      exportRows.map((row) => row.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
  }
  function safeTitle(e: EventRow): string {
    return String(e.title || '活动').replace(/[\\/:*?"<>|]/g, '').slice(0, 30) || '活动'
  }

  function exportEventList(): void {
    if (!rows.value.length) return say('当前筛选下没有活动可导出')
    downloadCsv(
      '活动列表-' + new Date().toISOString().slice(0, 10) + '.csv',
      ['活动', '开始时间', '结束时间', '地点', '名额', '已报名', '已签到', '状态'],
      rows.value.map((e) => [
        e.title || '',
        e.event_at ? formatTime(e.event_at) : '时间待定',
        e.ends_at ? formatTime(e.ends_at) : '',
        e.location || '',
        e.capacity != null ? String(e.capacity) : '不限名额',
        String((counts.value[e.id] || { registered: 0 }).registered),
        String((counts.value[e.id] || { checked_in: 0 }).checked_in),
        eventStatus(e).label
      ])
    )
    say('已导出活动列表 ' + rows.value.length + ' 条')
    void logAdminAction('event_list_export', { count: rows.value.length }).catch(() => undefined)
  }

  async function exportCsv(e: EventRow | null) {
    if (!e) return
    busyKey.value = 'csv-' + e.id
    const data = signupData.value[e.id] ?? (await fetchSignups(e.id))
    busyKey.value = ''
    if (!data) return
    const rows = data.signups ?? []
    if (!rows.length) return say('这个活动还没有报名记录')
    downloadCsv(
      '活动报名-' + safeTitle(e) + '-' + new Date().toISOString().slice(0, 10) + '.csv',
      ['姓名', '用户名', '状态', '报名时间', '签到时间', '签到用时（小时）'],
      rows.map((r) => [
        r.display_name || r.username || '',
        r.username || '',
        statusLabel(r),
        r.created_at ? formatTime(r.created_at) : '',
        r.checked_in_at ? formatTime(r.checked_in_at) : '',
        checkinHours(r)
      ])
    )
    say('已导出 ' + rows.length + ' 条报名记录（含签到用时（小时）列）')
    await logAdminAction('event_signups_export', { event_id: e.id, count: rows.length }).catch(() => undefined)
  }

  async function exportSignupCheckinCsv(e: EventRow | null) {
    if (!e) return
    busyKey.value = 'wo55-128-' + e.id
    const data = signupData.value[e.id] ?? (await fetchSignups(e.id))
    busyKey.value = ''
    if (!data) return
    const rows = data.signups ?? []
    if (!rows.length) return say('这个活动还没有报名记录')
    const signupStatus = (r: SignupRow) => (r.status === 'cancelled' ? '已取消' : '已报名')
    const checkinStatus = (r: SignupRow) => (r.status === 'cancelled' ? '—' : r.checked_in_at ? '已签到' : '未签到')
    downloadCsv(
      '签到名单-' + safeTitle(e) + '-' + new Date().toISOString().slice(0, 10) + '.csv',
      ['姓名', '报名状态', '签到状态'],
      rows.map((r) => [r.display_name || r.username || '', signupStatus(r), checkinStatus(r)])
    )
    say('已导出签到名单 ' + rows.length + ' 条（姓名、报名状态、签到状态）')
    await logAdminAction('event_signup_checkin_export', { event_id: e.id, count: rows.length }).catch(() => undefined)
  }

  async function add() {
    if (!title.value.trim()) return say('先写活动标题')
    const capacity = parseCapacityInput(cap.value)
    if (capacity === undefined) return say('名额要填正整数，不填表示不限名额')
    const startIso = startAt.value ? startAt.value.toISOString() : null
    const endIso = endsReady.value && endAt.value ? endAt.value.toISOString() : null
    if (startIso && endIso && new Date(endIso).getTime() < new Date(startIso).getTime()) return say('结束时间不能早于开始时间')
    const {
      data: { user }
    } = await supabase.auth.getUser()
    if (!user) return say('未登录，请重新登录后再发布')
    adding.value = true
    const { error } = await supabase.from('events').insert({
      title: title.value.trim().slice(0, 60),
      description: desc.value.trim().slice(0, 500) || null,
      event_at: startIso,
      ...(endsReady.value && endIso ? { ends_at: endIso } : {}),
      location: loc.value.trim() || null,
      created_by: user.id,
      capacity
    })
    adding.value = false
    if (error) return say('发布失败：' + errMsg(error))
    await logAdminAction('event_add', { title: title.value.trim(), capacity }).catch(() => undefined)
    title.value = ''
    desc.value = ''
    startAt.value = null
    endAt.value = null
    loc.value = ''
    cap.value = ''
    await load(true)
    say('活动已发布')
    ElMessage.success('活动已发布')
  }

  async function saveEnd(e: EventRow | null) {
    if (!e) return
    const endIso = endEdit.value ? endEdit.value.toISOString() : null
    if (endIso && e.event_at && new Date(endIso).getTime() < new Date(e.event_at).getTime())
      return say('结束时间不能早于开始时间')
    busyKey.value = 'end-' + e.id
    const { error } = await supabase.from('events').update({ ends_at: endIso }).eq('id', e.id)
    busyKey.value = ''
    if (error) return say('结束时间保存失败：' + errMsg(error))
    await logAdminAction('event_end_update', { event_id: e.id, ends_at: endIso }).catch(() => undefined)
    endEdit.value = toDate(endIso)
    await load(true)
    say(endIso == null ? '已清除结束时间（按开始时间判定是否结束）' : '结束时间已保存')
  }

  async function saveCapacity(e: EventRow | null) {
    if (!e) return
    const capacity = parseCapacityInput(capEdit.value)
    if (capacity === undefined) return say('名额要填正整数，清空表示不限名额')
    busyKey.value = 'cap-' + e.id
    const { error } = await supabase.from('events').update({ capacity }).eq('id', e.id)
    busyKey.value = ''
    if (error) return say('名额保存失败：' + errMsg(error))
    await logAdminAction('event_capacity_update', { event_id: e.id, capacity }).catch(() => undefined)
    capEdit.value = capacity != null ? String(capacity) : ''
    await load(true)
    say(capacity == null ? '已改为不限名额' : `名额已设为 ${capacity} 人`)
  }

  async function del(id: number) {
    try {
      await ElMessageBox.confirm('删除这个活动？报名数据一起删除。', '确认删除', {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    const { error } = await supabase.from('events').delete().eq('id', id)
    if (error) return say('删除失败：' + errMsg(error))
    await logAdminAction('event_delete', { id }).catch(() => undefined)
    if (openId.value === id) openId.value = null
    await load(true)
    ElMessage.success('活动已删除')
  }

  onMounted(() => {
    void load()
    void detectEndsColumn()
    void detectExcelImportRole()
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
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

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: var(--deai-space-1);
    font-size: 13px;
  }

  .form-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: var(--deai-space-2);
  }

  .cell-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
    overflow-wrap: anywhere;
  }

  .batch-bar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    padding: var(--deai-space-1) var(--deai-space-2);
    margin-top: var(--deai-space-1);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
    font-size: 13px;
  }

  .result-block {
    border: 1px solid var(--deai-border-subtle);
    border-radius: 10px;
    padding: var(--deai-space-1);
    margin-top: var(--deai-space-1);
    background: var(--el-bg-color);
  }

  .inline-editor {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-1);
  }
</style>
