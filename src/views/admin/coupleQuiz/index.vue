<template>
  <div class="admin-couplequiz-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">情侣问答（小陈想问）</h3>
          <p class="text-xs text-g-500 mt-1">
            对方在 love.qianzhi.pw 答的每一道题和每题停留时间都在这里，没答完的也会实时出现。
            点开任意一条记录，就能在它下面看到她填的答案。只读查看，不会改动对方的答案。
          </p>
        </div>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>
      <div v-if="!loading && list.length > 0" class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ list.length }} 条</div>
          <div class="stat-label">答题记录</div>
          <div class="stat-hint">每 30 秒自动刷新</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ completedCount }} 条</div>
          <div class="stat-label">已答完</div>
          <div class="stat-hint">18 题全部答完的会话</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ inProgressCount }} 条</div>
          <div class="stat-label">答题中</div>
          <div class="stat-hint">还没答完的会话也在实时更新</div>
        </div>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <p v-if="loading && list.length === 0" class="text-sm text-g-500">正在读取答题记录…</p>
    <div v-else-if="loadErr" class="art-card deai-card p-4 mb-4">
      <p class="text-sm" style="color: var(--deai-danger)">读取失败：{{ loadErr }}</p>
      <ElButton type="primary" class="mt-4" @click="() => void load()">重新读取</ElButton>
    </div>
    <p v-else-if="list.length === 0" class="art-card deai-card p-4 text-sm text-g-500">
      还没有人答过。把 love.qianzhi.pw 的链接发给对方后，答题记录会出现在这里。
    </p>

    <div v-else class="session-list">
      <section
        v-for="s in list"
        :key="s.id"
        class="art-card deai-card p-4 session-card"
        :class="{ 'session-card-expanded': s.id === selectedId }"
      >
        <div class="progress-row">
          <div class="progress-track">
            <div
              class="progress-fill"
              :class="{ 'progress-fill-done': s.status === 'completed' }"
              :style="{ width: `${progressOf(s).pct}%` }"
            />
          </div>
          <span class="text-xs text-g-500 progress-text">{{ progressOf(s).answered }}/{{ progressOf(s).total }} 题</span>
        </div>
        <div class="session-head" @click="toggle(s.id)">
          <span class="text-xs text-g-500">开始 {{ fmtTime(s.started_at ?? s.created_at) }}</span>
          <span
            class="status-label"
            :class="{ 'status-label-done': s.status === 'completed' }"
          >
            {{ statusLabel(s) }}
          </span>
          <span class="text-xs text-g-500">总用时 {{ fmtDur(Number(s.total_seconds) || 0) }}</span>
          <span class="text-xs text-g-500">喜欢值 {{ likeScore(s) }}</span>
          <span v-if="s.to_name || s.from_name" class="text-xs text-g-500">
            {{ s.from_name || '小陈' }} 问 {{ s.to_name || '对方' }}
          </span>
          <span class="toggle-label">{{ s.id === selectedId ? '收起 ▴' : '点开看答案 ▾' }}</span>
        </div>

        <div v-if="s.id === selectedId" class="detail">
          <div class="detail-title">
            {{ s.status === 'completed' ? '她填的答案（已答完）' : `她填的答案（还没答完，已答 ${answersOf(s).length} 题）` }}
          </div>
          <div class="progress-row">
            <div class="progress-track">
              <div
                class="progress-fill"
                :style="{ width: `${progressOf(s).pct}%` }"
              />
            </div>
            <span class="text-xs text-g-500 progress-text">
              已答 {{ progressOf(s).answered }}/{{ progressOf(s).total }} 题 · {{ progressOf(s).pct }}%
            </span>
          </div>
          <p class="text-xs text-g-500 detail-meta">
            开始 {{ fmtTime(s.started_at ?? s.created_at) }}
            <span v-if="s.finished_at"> · 完成 {{ fmtTime(s.finished_at) }}</span>
            · 总用时 {{ fmtDur(Number(s.total_seconds) || 0) }} · 喜欢值 {{ likeScore(s) }}
            <span v-if="answersOf(s).length > 0"> · 平均每题停留 {{ fmtDur(dwellSummary(s).avg) }}</span>
            <span v-if="dwellSummary(s).longestIndex >= 0 && dwellSummary(s).longestSeconds >= 20">
              · 停留最久：第 {{ dwellSummary(s).longestIndex + 1 }} 题（{{ fmtDur(dwellSummary(s).longestSeconds) }}）
            </span>
          </p>
          <p v-if="answersOf(s).length === 0" class="text-xs text-g-500">对方刚打开，还没答第一题。</p>
          <div
            v-for="(a, i) in answersOf(s)"
            :key="a.id || i"
            class="answer-row"
          >
            <div class="answer-q">{{ i + 1 }}. {{ a.question }}</div>
            <div class="answer-a">{{ a.answer || '（未答）' }}</div>
            <div class="progress-track dwell-track">
              <div
                class="dwell-fill"
                :class="{ 'dwell-fill-max': isLongest(s, a) }"
                :style="{ width: `${dwellWidth(s, a)}%` }"
              />
            </div>
            <div class="text-xs text-g-500 dwell-text">
              本题停留
              <strong :class="{ 'dwell-max-text': isLongest(s, a) }">{{ fmtDur(Number(a.dwellSeconds) || 0) }}</strong>
              <span v-if="isLongest(s, a)">（停留最久，可能想了很久）</span>
            </div>
          </div>
          <ElButton size="small" class="mt-4" @click="showReadOnlyNote">只读记录</ElButton>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage } from 'element-plus'

  /**
   * 情侣问答（小陈想问）：只读查看答题记录。
   * 口径与旧站 src/pages/admin/CoupleQuizTab.tsx（live main
   * 85c99c813719ff9499abe109ed041d01b9aae45b）一致：
   * 唯一数据接口是 couple_quiz_admin_list(p_limit: 50)，返回
   * public.couple_quiz_sessions 的行（按 updated_at 倒序）。
   * 表本身 RLS 开启且无策略、权限已收回，直连表一律被拒；函数内校验
   * super_admin，非超管调用会报 super administrator required。
   * 本页签没有任何写操作：旧站的「只读记录」按钮也只是提示文案，
   * 因此不调任何写 RPC、不写 log_admin_action。
   * 30 秒静默自动刷新、首次加载默认展开第一条，均与旧站一致。
   */

  const TOTAL_QUESTIONS = 18
  const POLL_MS = 30 * 1000

  interface QuizAnswer {
    id: string
    question: string
    answer: string
    dwellSeconds: number
  }

  interface QuizSession {
    id: string
    to_name: string
    from_name: string
    status: string
    started_at: string | null
    finished_at: string | null
    total_seconds: number | string | null
    current_index: number
    answers: QuizAnswer[]
    created_at: string
    updated_at: string
  }

  function fmtTime(value: string | null | undefined): string {
    if (!value) return '—'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return value.slice(0, 16).replace('T', ' ')
    const parts = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(d)
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`
  }

  function fmtDur(sec: number): string {
    const s = Math.round(sec)
    if (s < 60) return `${s} 秒`
    return `${Math.floor(s / 60)} 分 ${s % 60} 秒`
  }

  function answersOf(s: QuizSession): QuizAnswer[] {
    return Array.isArray(s.answers) ? s.answers : []
  }

  function progressOf(s: QuizSession): { answered: number; total: number; pct: number } {
    const answered = answersOf(s).filter((a) => (a.answer ?? '').trim().length > 0).length
    return { answered, total: TOTAL_QUESTIONS, pct: Math.round((answered / TOTAL_QUESTIONS) * 100) }
  }

  function dwellSummary(s: QuizSession): { avg: number; longestIndex: number; longestSeconds: number } {
    const answers = answersOf(s)
    if (!answers.length) return { avg: 0, longestIndex: -1, longestSeconds: 0 }
    const dwells = answers.map((a) => Number(a.dwellSeconds) || 0)
    const avg = dwells.reduce((a, b) => a + b, 0) / dwells.length
    let longestIndex = 0
    dwells.forEach((d, i) => { if (d > dwells[longestIndex]) longestIndex = i })
    return { avg, longestIndex, longestSeconds: dwells[longestIndex] }
  }

  function maxDwell(s: QuizSession): number {
    return Math.max(1, ...answersOf(s).map((a) => Number(a.dwellSeconds) || 0))
  }

  function isLongest(s: QuizSession, a: QuizAnswer): boolean {
    const dwell = Number(a.dwellSeconds) || 0
    return dwell === maxDwell(s) && dwell >= 20
  }

  function dwellWidth(s: QuizSession, a: QuizAnswer): number {
    const dwell = Number(a.dwellSeconds) || 0
    return Math.max(3, (dwell / maxDwell(s)) * 100)
  }

  function likeScore(s: QuizSession): string {
    const q1 = answersOf(s).find((a) => a.id === 'q1')
    return q1 ? `${q1.answer} 分` : '—'
  }

  function statusLabel(s: QuizSession): string {
    if (s.status === 'completed') return '已答完'
    const n = Math.min((s.current_index ?? 0) + 1, TOTAL_QUESTIONS)
    return `答题中 · 第 ${n} 题`
  }

  const list = ref<QuizSession[]>([])
  const loading = ref(true)
  const loadErr = ref('')
  const msg = ref('')
  const selectedId = ref<string | null>(null)
  // 首次加载前用户没点过时，默认展开第一条；用户点过后不再自动改选中。
  const interacted = ref(false)

  const completedCount = computed(() => list.value.filter((s) => s.status === 'completed').length)
  const inProgressCount = computed(() => list.value.filter((s) => s.status !== 'completed').length)

  let pollTimer: number | null = null

  async function load(silent = false): Promise<void> {
    if (!silent) loading.value = true
    const { data, error } = await supabase.rpc('couple_quiz_admin_list', { p_limit: 50 })
    if (!silent) loading.value = false
    if (error) {
      if (!silent) loadErr.value = error.message || '读取失败，请稍后重试。'
      return
    }
    loadErr.value = ''
    const rows = (Array.isArray(data) ? data : []) as unknown as QuizSession[]
    list.value = rows
    if (selectedId.value && rows.some((r) => r.id === selectedId.value)) return
    if (interacted.value) return
    selectedId.value = rows[0]?.id ?? null
  }

  function toggle(id: string): void {
    interacted.value = true
    selectedId.value = selectedId.value === id ? null : id
  }

  function showReadOnlyNote(): void {
    msg.value = '这是只读记录，对方的答案不会被改动。'
    ElMessage.info(msg.value)
  }

  onMounted(() => {
    void load()
    pollTimer = window.setInterval(() => { void load(true) }, POLL_MS)
  })

  onBeforeUnmount(() => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer)
      pollTimer = null
    }
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  @media (max-width: 700px) {
    .stat-grid {
      grid-template-columns: 1fr;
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

  .session-list {
    display: grid;
    gap: var(--deai-space-2);
  }

  .session-card {
    box-sizing: border-box;
    min-width: 0;
  }

  .session-card-expanded {
    border-color: #ec4899;
    background: #fdf2f8;
  }

  .progress-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: var(--deai-space-1);
  }

  .progress-track {
    flex: 1;
    height: 6px;
    border-radius: 99px;
    background: #fdf2f8;
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    border-radius: 99px;
    background: #ec4899;
  }

  .progress-fill-done {
    background: #2dbe96;
  }

  .progress-text {
    white-space: nowrap;
  }

  .session-head {
    cursor: pointer;
    font-size: 12px;
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .status-label {
    font-size: 11px;
    font-weight: 700;
    color: #ec4899;
  }

  .status-label-done {
    color: #2dbe96;
  }

  .toggle-label {
    margin-left: auto;
    font-size: 11px;
    font-weight: 700;
    color: #ec4899;
    white-space: nowrap;
  }

  .detail {
    margin-top: var(--deai-space-1);
    padding-top: var(--deai-space-1);
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .detail-title {
    font-size: 13px;
    font-weight: 700;
    margin-bottom: 4px;
  }

  .detail-meta {
    margin: 0 0 var(--deai-space-1);
    line-height: 1.7;
  }

  .answer-row {
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .answer-q {
    font-size: 13.5px;
    font-weight: 700;
  }

  .answer-a {
    font-size: 14px;
    margin: 4px 0 var(--deai-space-1);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .dwell-track {
    height: 6px;
  }

  .dwell-fill {
    height: 100%;
    border-radius: 99px;
    background: #f9a8d4;
  }

  .dwell-fill-max {
    background: #ec4899;
  }

  .dwell-text {
    margin-top: 4px;
  }

  .dwell-max-text {
    color: #ec4899;
  }
</style>
