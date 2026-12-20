<template>
  <div class="admin-surveys-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">问卷调查</h3>
          <p class="text-xs text-g-500 mt-1">
            问卷与投票统一管理：新建、发布、截止与结果公示。列表、详情与统计全部走后端 RPC；
            统计只返聚合，绝不显示提交人（匿名与非匿名一律如此）。
          </p>
          <p class="text-xs text-g-500 mt-1">
            来源：Formbricks 问卷模型思路（AGPL-3.0），只借问题列表 + 跳转规则 + 匿名限答 + 聚合统计的模型，
            本页全部自写，未抄 Formbricks 代码，详见仓库根目录 THIRD_PARTY_NOTICES.md。
          </p>
        </div>
        <div class="flex gap-2">
          <ElButton @click="() => void load()">刷新数据</ElButton>
          <ElButton type="primary" :disabled="!canManage" @click="openCreate('survey')">新建问卷</ElButton>
          <ElButton :disabled="!canManage" @click="openCreate('vote')">新建投票</ElButton>
        </div>
      </div>
      <p v-if="!canManage && roleChecked" class="text-sm mt-2" style="color: var(--deai-danger)">
        问卷调查仅管理员可用，当前账号不是管理员。
      </p>
      <p v-if="pinBlocked" class="text-sm mt-2" style="color: var(--deai-danger)">
        当前会话未完成二级验证（42501），请先完成二级验证再使用问卷调查。全部接口只许管理员。
      </p>
      <p v-if="loadErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ loadErr }}</p>
      <div class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ surveys.length }}</div>
          <div class="stat-label">全部问卷 / 投票</div>
          <div class="stat-hint">含草稿（仅管理员可见）</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ countBy('draft') }}</div>
          <div class="stat-label">草稿</div>
          <div class="stat-hint">待发布</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ countBy('open') }}</div>
          <div class="stat-label">进行中</div>
          <div class="stat-hint">成员可答题</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ countBy('closed') }}</div>
          <div class="stat-label">已截止</div>
          <div class="stat-hint">结果已公示</div>
        </div>
      </div>
      <div class="toolbar">
        <ElSelect v-model="statusFilter" size="small" style="width: 130px" aria-label="按状态筛选">
          <ElOption label="全部状态" value="all" />
          <ElOption label="草稿" value="draft" />
          <ElOption label="进行中" value="open" />
          <ElOption label="已截止" value="closed" />
        </ElSelect>
        <ElSelect v-model="kindFilter" size="small" style="width: 130px" aria-label="按类型筛选">
          <ElOption label="问卷 + 投票" value="all" />
          <ElOption label="问卷" value="survey" />
          <ElOption label="投票" value="vote" />
        </ElSelect>
        <ElInput v-model="searchText" placeholder="按标题搜索" size="small" style="width: 200px" clearable aria-label="按标题搜索" />
      </div>
    </div>

    <div class="art-card deai-card p-4">
      <p v-if="loading && surveys.length === 0" class="text-sm text-g-500">正在读取问卷…</p>
      <ElTable v-else :data="visibleSurveys" style="width: 100%" :empty-text="surveys.length === 0 ? '还没有问卷，先新建一个。' : '当前筛选下没有问卷。'">
        <ElTableColumn label="标题" min-width="220">
          <template #default="{ row }">
            <div class="font-bold text-sm">{{ row.title }}</div>
            <div v-if="row.description" class="text-xs text-g-500 mt-1 line-clamp-2">{{ row.description }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="类型" width="80">
          <template #default="{ row }">
            <ElTag size="small" :type="row.kind === 'vote' ? 'warning' : undefined">{{ kindLabel(row.kind) }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="90">
          <template #default="{ row }">
            <ElTag size="small" :type="row.status === 'open' ? 'success' : row.status === 'draft' ? 'info' : undefined">
              {{ statusLabel(row.status) }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="匿名" width="70">
          <template #default="{ row }">{{ row.is_anonymous ? '是' : '否' }}</template>
        </ElTableColumn>
        <ElTableColumn label="已提交" width="80">
          <template #default="{ row }">{{ row.response_count }}</template>
        </ElTableColumn>
        <ElTableColumn label="截止时间" width="170">
          <template #default="{ row }">{{ row.ends_at ? formatShanghai(row.ends_at) : '不限期' }}</template>
        </ElTableColumn>
        <ElTableColumn label="创建时间" width="170">
          <template #default="{ row }">{{ formatShanghai(row.created_at) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <ElButton size="small" @click="() => void openResults(row)">统计</ElButton>
            <ElButton size="small" :disabled="!canManage" @click="() => void openEdit(row)">编辑</ElButton>
            <ElButton
              v-if="row.status === 'draft'"
              size="small"
              type="primary"
              :disabled="!canManage"
              @click="() => void changeStatus(row, 'open')"
            >
              发布
            </ElButton>
            <ElButton
              v-if="row.status === 'open'"
              size="small"
              type="warning"
              :disabled="!canManage"
              @click="() => void changeStatus(row, 'closed')"
            >
              截止
            </ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </div>

    <!-- 新建 / 编辑问卷 -->
    <ElDialog v-model="editorVisible" :title="editorTitle" width="860px" :close-on-click-modal="false" @closed="resetEditor">
      <div v-if="editorLocked" class="mb-4 text-sm" style="color: #b45309">
        已有 {{ editingRow?.response_count ?? 0 }} 人提交，问题、类型与匿名开关已锁定（后端会拒绝修改），只能改标题、说明与截止时间。
      </div>
      <ElForm label-width="96px" label-position="left">
        <ElFormItem label="标题" required>
          <ElInput v-model="form.title" placeholder="1~200 字" maxlength="200" show-word-limit />
        </ElFormItem>
        <ElFormItem label="说明">
          <ElInput v-model="form.description" type="textarea" :rows="2" placeholder="不超过 2000 字" maxlength="2000" show-word-limit />
        </ElFormItem>
        <ElFormItem label="类型">
          <ElSelect v-model="form.kind" :disabled="editorLocked" style="width: 160px" aria-label="问卷类型">
            <ElOption label="问卷" value="survey" />
            <ElOption label="投票" value="vote" />
          </ElSelect>
          <span class="text-xs text-g-500 ml-4">投票与问卷同一套题目与统计，只换文案与展示。</span>
        </ElFormItem>
        <ElFormItem label="匿名">
          <ElSwitch v-model="form.is_anonymous" :disabled="editorLocked" />
          <span class="text-xs text-g-500 ml-4">匿名问卷不存提交人，但每人仍限答一次（后端去重键判定）。</span>
        </ElFormItem>
        <ElFormItem label="截止时间">
          <ElDatePicker v-model="form.endsAt" type="datetime" placeholder="不限期" style="width: 260px" :disabled-date="disablePastDate" />
          <ElButton v-if="form.endsAt" size="small" class="ml-2" @click="form.endsAt = null">清除（不限期）</ElButton>
        </ElFormItem>
        <ElFormItem v-if="isCreating" label="新建状态">
          <ElSelect v-model="form.createStatus" style="width: 160px" aria-label="新建状态">
            <ElOption label="存为草稿" value="draft" />
            <ElOption label="直接发布" value="open" />
          </ElSelect>
        </ElFormItem>
      </ElForm>

      <div class="mt-4">
        <div class="flex-cb mb-2">
          <h4 class="text-sm font-bold">题目（{{ form.questions.length }} 题）</h4>
          <ElButton size="small" :disabled="editorLocked" @click="addQuestion">+ 加一题</ElButton>
        </div>
        <p v-if="editorLocked" class="text-xs text-g-500 mb-2">问题编辑区已锁定：已有提交后改问题后端会报 22023。</p>
        <div v-for="(q, qi) in form.questions" :key="q.id" class="art-card deai-card question-card">
          <div class="flex-cb mb-2">
            <span class="text-xs font-bold">{{ qi + 1 }} · {{ q.id }}</span>
            <div class="flex gap-1">
              <ElButton size="small" :disabled="editorLocked || qi === 0" @click="moveQuestion(qi, -1)">上移</ElButton>
              <ElButton size="small" :disabled="editorLocked || qi === form.questions.length - 1" @click="moveQuestion(qi, 1)">下移</ElButton>
              <ElButton size="small" type="danger" plain :disabled="editorLocked" @click="removeQuestion(qi)">删除</ElButton>
            </div>
          </div>
          <ElForm label-width="64px" label-position="left">
            <ElFormItem label="题型">
              <ElSelect v-model="q.type" :disabled="editorLocked" style="width: 130px" aria-label="题型" @change="() => onQuestionTypeChange(q)">
                <ElOption label="单选" value="single" />
                <ElOption label="多选" value="multiple" />
                <ElOption label="填空" value="text" />
                <ElOption label="评分" value="rating" />
                <ElOption label="排序" value="ranking" />
              </ElSelect>
              <template v-if="q.type === 'rating'">
                <span class="text-xs text-g-500 ml-4">满分</span>
                <ElInputNumber v-model="q.max" :min="3" :max="10" :disabled="editorLocked" size="small" class="ml-1" style="width: 90px" />
              </template>
              <template v-if="q.type === 'text'">
                <span class="text-xs text-g-500 ml-4">字数上限</span>
                <ElInputNumber v-model="q.max_length" :min="1" :max="2000" :disabled="editorLocked" size="small" class="ml-1" style="width: 110px" />
              </template>
            </ElFormItem>
            <ElFormItem label="题干" required>
              <ElInput v-model="q.prompt" placeholder="1~500 字" maxlength="500" :disabled="editorLocked" />
            </ElFormItem>
            <ElFormItem v-if="q.type === 'single' || q.type === 'multiple' || q.type === 'ranking'" label="选项" required>
              <div class="w-full">
                <div v-for="(opt, oi) in q.options" :key="oi" class="flex gap-2 mb-2">
                  <ElInput v-model="q.options[oi]" placeholder="选项文字，1~100 字" maxlength="100" :disabled="editorLocked" />
                  <ElButton size="small" :disabled="editorLocked || (q.options?.length ?? 0) <= 2" @click="removeOption(q, oi)">删除</ElButton>
                </div>
                <ElButton size="small" :disabled="editorLocked || (q.options?.length ?? 0) >= 20" @click="addOption(q)">+ 加选项</ElButton>
              </div>
            </ElFormItem>
            <ElFormItem v-if="q.type === 'single'" label="跳转">
              <div class="w-full">
                <div v-for="(jump, ji) in q.jumps" :key="ji" class="flex gap-2 mb-2">
                  <ElSelect v-model="jump.answer" placeholder="选此答案时" :disabled="editorLocked" style="width: 170px" aria-label="跳转答案">
                    <ElOption v-for="o in q.options" :key="o" :label="o" :value="o" />
                  </ElSelect>
                  <span class="text-xs text-g-500 self-center">跳到</span>
                  <ElSelect v-model="jump.target" placeholder="目标问题" :disabled="editorLocked" style="width: 170px" aria-label="跳转目标">
                    <ElOption label="结束（跳到提交）" value="end" />
                    <ElOption v-for="t in form.questions.filter((x) => x.id !== q.id)" :key="t.id" :label="`${t.id} · ${t.prompt || '（未填题干）'}`" :value="t.id" />
                  </ElSelect>
                  <ElButton size="small" :disabled="editorLocked" @click="removeJump(q, ji)">删除</ElButton>
                </div>
                <ElButton size="small" :disabled="editorLocked" @click="addJump(q)">+ 加跳转规则</ElButton>
                <span class="text-xs text-g-500 ml-2">跳转只在答题端就地执行；提交时仍按全部题目校验。</span>
              </div>
            </ElFormItem>
          </ElForm>
        </div>
      </div>
      <p v-if="editorErr" class="text-xs mt-4" style="color: var(--deai-danger)">{{ editorErr }}</p>
      <template #footer>
        <ElButton @click="editorVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="() => void saveEditor()">{{ isCreating ? '创建' : '保存' }}</ElButton>
      </template>
    </ElDialog>

    <!-- 统计 -->
    <ElDialog v-model="resultsVisible" :title="resultsTitle" width="760px" @closed="results = null">
      <p v-if="resultsErr" class="text-sm" style="color: var(--deai-danger)">{{ resultsErr }}</p>
      <p v-else-if="resultsLoading" class="text-sm text-g-500">正在读取统计…</p>
      <div v-else-if="results">
        <p class="text-sm mb-4">
          共 {{ results.total_responses }} 人提交 · {{ statusLabel(results.status) }} ·
          {{ results.kind === 'vote' ? '投票' : '问卷' }}。统计只含聚合，不显示任何提交人。
        </p>
        <div v-for="rq in results.questions" :key="rq.id" class="art-card deai-card result-card">
          <div class="font-bold text-sm mb-1">{{ rq.prompt }}</div>
          <div class="text-xs text-g-500 mb-4">{{ questionTypeLabel(rq.type) }} · 共 {{ rq.total }} 人作答</div>
          <template v-if="rq.type === 'text'">
            <p class="text-sm">共 {{ rq.answered_count ?? 0 }} 人填写（填空原文不公示）。</p>
          </template>
          <template v-else-if="rq.type === 'rating'">
            <p class="text-sm mb-2">均分：<strong>{{ rq.average ?? '—' }}</strong></p>
            <div v-for="d in rq.distribution ?? []" :key="d.value" class="dist-row">
              <span class="dist-label">{{ d.value }} 分</span>
              <div class="dist-bar"><div class="dist-fill" :style="{ width: barWidth(d.count ?? 0, rq.total) }" /></div>
              <span class="dist-count">{{ d.count ?? 0 }}</span>
            </div>
          </template>
          <template v-else-if="rq.type === 'ranking'">
            <div v-for="d in rq.distribution ?? []" :key="d.option" class="dist-row">
              <span class="dist-label">{{ d.option }}</span>
              <div class="dist-bar"><div class="dist-fill" :style="{ width: barWidth(d.first_place_count ?? 0, rq.total) }" /></div>
              <span class="dist-count">平均名次 {{ d.average_rank ?? '—' }} · 第一名 {{ d.first_place_count ?? 0 }} 次</span>
            </div>
          </template>
          <template v-else>
            <div v-for="d in rq.distribution ?? []" :key="d.option" class="dist-row">
              <span class="dist-label">{{ d.option }}</span>
              <div class="dist-bar"><div class="dist-fill" :style="{ width: barWidth(d.count ?? 0, rq.total) }" /></div>
              <span class="dist-count">{{ d.count ?? 0 }}</span>
            </div>
          </template>
        </div>
      </div>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    adminListSurveys,
    createSurvey,
    getSurvey,
    kindLabel,
    questionTypeLabel,
    rpcErrCode,
    statusLabel,
    surveyResults,
    updateSurvey,
    validateQuestions,
    type SurveyJump,
    type SurveyKind,
    type SurveyQuestion,
    type SurveyResults,
    type SurveyRow,
    type SurveyStatus
  } from '@/utils/surveys'

  /**
   * 问卷调查（工单 #55 第 9 批，wo55-481~490）管理后台页签。
   * 只调契约 RPC：admin_list_surveys / create_survey / update_survey /
   * get_survey / survey_results；不直读 surveys / survey_responses 表。
   * 统计只返聚合，绝不显示提交人；进行中问卷对非管理员报 42501
   * results not published 时显示“结果将于截止后公示”，不按登录失效处理。
   */

  const canManage = ref(false)
  const roleChecked = ref(false)
  const pinBlocked = ref(false)
  const loading = ref(false)
  const loadErr = ref('')
  const surveys = ref<SurveyRow[]>([])
  const statusFilter = ref<'all' | SurveyStatus>('all')
  const kindFilter = ref<'all' | SurveyKind>('all')
  const searchText = ref('')

  const visibleSurveys = computed(() =>
    surveys.value.filter((s) => {
      if (statusFilter.value !== 'all' && s.status !== statusFilter.value) return false
      if (kindFilter.value !== 'all' && s.kind !== kindFilter.value) return false
      if (searchText.value && !s.title.includes(searchText.value.trim())) return false
      return true
    })
  )

  function countBy(status: SurveyStatus): number {
    return surveys.value.filter((s) => s.status === status).length
  }

  function formatShanghai(iso: string): string {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  }

  async function load(): Promise<void> {
    loading.value = true
    loadErr.value = ''
    pinBlocked.value = false
    const { data: role } = await supabase.rpc('my_role')
    canManage.value = role === 'admin' || role === 'super_admin'
    roleChecked.value = true
    const res = await adminListSurveys()
    if (res.error) {
      loadErr.value = res.error
      if (res.errorCode === '42501') pinBlocked.value = true
      surveys.value = []
    } else {
      surveys.value = res.surveys
    }
    loading.value = false
  }

  // ---------- 编辑器 ----------
  interface EditorQuestion extends SurveyQuestion {
    jumps: SurveyJump[]
    options: string[]
  }

  const editorVisible = ref(false)
  const isCreating = ref(false)
  const editingRow = ref<SurveyRow | null>(null)
  const editorLocked = ref(false)
  const editorErr = ref('')
  const saving = ref(false)

  const form = ref<{
    title: string
    description: string
    kind: SurveyKind
    is_anonymous: boolean
    endsAt: Date | null
    createStatus: 'draft' | 'open'
    questions: EditorQuestion[]
  }>({
    title: '',
    description: '',
    kind: 'survey',
    is_anonymous: false,
    endsAt: null,
    createStatus: 'draft',
    questions: []
  })

  const editorTitle = computed(() => {
    if (isCreating.value) return form.value.kind === 'vote' ? '新建投票' : '新建问卷'
    return `编辑：${editingRow.value?.title ?? ''}`
  })

  function disablePastDate(date: Date): boolean {
    return date.getTime() < Date.now() - 86400000
  }

  function nextQuestionId(): string {
    let n = form.value.questions.length + 1
    while (form.value.questions.some((q) => q.id === `q${n}`)) n += 1
    return `q${n}`
  }

  function blankQuestion(): EditorQuestion {
    return {
      id: nextQuestionId(),
      type: 'single',
      prompt: '',
      options: ['选项一', '选项二'],
      max: 5,
      max_length: 2000,
      jumps: []
    }
  }

  function addQuestion(): void {
    form.value.questions.push(blankQuestion())
  }

  function removeQuestion(index: number): void {
    form.value.questions.splice(index, 1)
  }

  function moveQuestion(index: number, delta: number): void {
    const target = index + delta
    if (target < 0 || target >= form.value.questions.length) return
    const [q] = form.value.questions.splice(index, 1)
    form.value.questions.splice(target, 0, q)
  }

  function addOption(q: EditorQuestion): void {
    q.options = [...(q.options ?? []), `选项${(q.options?.length ?? 0) + 1}`]
  }

  function removeOption(q: EditorQuestion, index: number): void {
    q.options = (q.options ?? []).filter((_, i) => i !== index)
  }

  function onQuestionTypeChange(q: EditorQuestion): void {
    if (q.type === 'single' || q.type === 'multiple' || q.type === 'ranking') {
      if (!q.options || q.options.length < 2) q.options = ['选项一', '选项二']
    }
    if (q.type === 'rating' && !q.max) q.max = 5
    if (q.type === 'text' && !q.max_length) q.max_length = 2000
    if (q.type !== 'single') q.jumps = []
  }

  function addJump(q: EditorQuestion): void {
    q.jumps = [...(q.jumps ?? []), { answer: q.options?.[0] ?? '', target: 'end' }]
  }

  function removeJump(q: EditorQuestion, index: number): void {
    q.jumps = (q.jumps ?? []).filter((_, i) => i !== index)
  }

  function resetEditor(): void {
    editorErr.value = ''
    saving.value = false
    editingRow.value = null
    editorLocked.value = false
    form.value = {
      title: '',
      description: '',
      kind: 'survey',
      is_anonymous: false,
      endsAt: null,
      createStatus: 'draft',
      questions: []
    }
  }

  function openCreate(kind: SurveyKind): void {
    isCreating.value = true
    editingRow.value = null
    editorLocked.value = false
    form.value = {
      title: '',
      description: '',
      kind,
      is_anonymous: false,
      endsAt: null,
      createStatus: 'draft',
      questions: [blankQuestion()]
    }
    editorVisible.value = true
  }

  async function openEdit(row: SurveyRow): Promise<void> {
    isCreating.value = false
    editingRow.value = row
    editorLocked.value = row.response_count > 0
    const detail = await getSurvey(row.id)
    const questions: SurveyQuestion[] = detail.survey?.questions ?? []
    form.value = {
      title: row.title,
      description: row.description,
      kind: row.kind,
      is_anonymous: row.is_anonymous,
      endsAt: row.ends_at ? new Date(row.ends_at) : null,
      createStatus: 'draft',
      questions:
        questions.length > 0
          ? questions.map((q) => ({
              id: q.id,
              type: q.type,
              prompt: q.prompt,
              options: q.options ? [...q.options] : [],
              max: q.max ?? 5,
              max_length: q.max_length ?? 2000,
              jumps: (q.jumps ?? []).map((j) => ({ ...j }))
            }))
          : [blankQuestion()]
    }
    if (detail.error) {
      ElMessage.warning(`详情加载失败（${detail.error}），先按列表信息编辑。`)
    }
    editorVisible.value = true
  }

  function cleanQuestions(): SurveyQuestion[] {
    return form.value.questions.map((q) => {
      const out: SurveyQuestion = { id: q.id, type: q.type, prompt: q.prompt.trim() }
      if (q.type === 'single' || q.type === 'multiple' || q.type === 'ranking') {
        out.options = (q.options ?? []).map((o) => o.trim())
      }
      if (q.type === 'rating') out.max = q.max ?? 5
      if (q.type === 'text') out.max_length = q.max_length ?? 2000
      if (q.type === 'single' && (q.jumps ?? []).length > 0) {
        out.jumps = q.jumps.filter((j) => j.answer && j.target)
      }
      return out
    })
  }

  async function saveEditor(): Promise<void> {
    editorErr.value = ''
    const title = form.value.title.trim()
    if (!title || title.length > 200) {
      editorErr.value = '标题须为 1~200 字。'
      return
    }
    const questions = editorLocked.value ? null : cleanQuestions()
    if (questions) {
      const err = validateQuestions(questions)
      if (err) {
        editorErr.value = err
        return
      }
    }
    const endsAt = form.value.endsAt ? form.value.endsAt.toISOString() : null
    saving.value = true
    if (isCreating.value) {
      const res = await createSurvey({
        title,
        description: form.value.description.trim(),
        questions: questions ?? [],
        kind: form.value.kind,
        is_anonymous: form.value.is_anonymous,
        ends_at: endsAt,
        status: form.value.createStatus
      })
      saving.value = false
      if (res.error) {
        editorErr.value = res.error
        return
      }
      ElMessage.success(form.value.createStatus === 'open' ? '已创建并发布。' : '草稿已创建。')
      editorVisible.value = false
      await load()
      return
    }
    const row = editingRow.value
    if (!row) {
      saving.value = false
      return
    }
    const endsChanged =
      (row.ends_at ? new Date(row.ends_at).getTime() : null) !== (form.value.endsAt ? form.value.endsAt.getTime() : null)
    const res = await updateSurvey({
      survey_id: row.id,
      title: title === row.title ? null : title,
      description: form.value.description.trim() === row.description ? null : form.value.description.trim(),
      questions: editorLocked.value ? null : questions,
      kind: editorLocked.value || form.value.kind === row.kind ? null : form.value.kind,
      is_anonymous: editorLocked.value || form.value.is_anonymous === row.is_anonymous ? null : form.value.is_anonymous,
      ends_at: endsChanged && form.value.endsAt ? endsAt : null,
      clear_ends_at: endsChanged && !form.value.endsAt,
      status: null
    })
    saving.value = false
    if (res.error) {
      editorErr.value = res.error
      return
    }
    ElMessage.success('已保存。')
    editorVisible.value = false
    await load()
  }

  async function changeStatus(row: SurveyRow, status: 'open' | 'closed'): Promise<void> {
    const label = status === 'open' ? '发布' : '截止'
    try {
      await ElMessageBox.confirm(
        status === 'open'
          ? `发布「${row.title}」？发布后成员即可答题；已有提交后问题不可再改。`
          : `截止「${row.title}」？截止后成员不可再答题，结果随即公示，不可重开。`,
        `确认${label}`,
        { type: 'warning', confirmButtonText: `确认${label}`, cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    const res = await updateSurvey({ survey_id: row.id, status })
    if (res.error) {
      ElMessage.error(`${label}失败：${res.error}`)
      return
    }
    ElMessage.success(`已${label}。`)
    await load()
  }

  // ---------- 统计 ----------
  const resultsVisible = ref(false)
  const resultsTitle = ref('统计')
  const results = ref<SurveyResults | null>(null)
  const resultsLoading = ref(false)
  const resultsErr = ref('')

  function barWidth(count: number, total: number): string {
    if (total <= 0) return '0%'
    return `${Math.min(100, Math.round((count / total) * 100))}%`
  }

  async function openResults(row: SurveyRow): Promise<void> {
    resultsVisible.value = true
    resultsTitle.value = `统计：${row.title}`
    resultsLoading.value = true
    resultsErr.value = ''
    results.value = null
    const res = await surveyResults(row.id)
    resultsLoading.value = false
    if (res.error) {
      if (res.errorCode === '42501' && res.error.includes('results not published')) {
        resultsErr.value = '结果将于截止后公示。'
      } else {
        resultsErr.value = res.error
      }
      return
    }
    results.value = res.results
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
  }

  .stat-value {
    font-size: 28px;
    font-weight: 800;
    line-height: 1.1;
  }

  .stat-label {
    font-size: 13px;
    font-weight: 600;
    margin-top: 4px;
  }

  .stat-hint {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .question-card {
    padding: var(--deai-space-2);
    margin-bottom: var(--deai-space-2);
  }

  .result-card {
    padding: var(--deai-space-2);
    margin-bottom: var(--deai-space-2);
  }

  .dist-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: var(--deai-space-1);
  }

  .dist-label {
    min-width: 90px;
    max-width: 220px;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dist-bar {
    flex: 1;
    height: 10px;
    border-radius: 5px;
    background: var(--el-fill-color-light);
    overflow: hidden;
  }

  .dist-fill {
    height: 100%;
    border-radius: 5px;
    background: linear-gradient(135deg, #de8f3e, #bf671f);
  }

  .dist-count {
    min-width: 30px;
    font-size: 13px;
    text-align: right;
  }

  .line-clamp-2 {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
</style>
