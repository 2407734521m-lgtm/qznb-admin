<template>
  <div class="admin-moderate-page">
    <!-- 统计卡：点卡切换队列（口径与旧站 Moderate.tsx 一致） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="sub = 'reports'">
        <div class="stat-value">{{ pendingReports }}</div>
        <div class="stat-label">待处理举报</div>
        <div class="stat-hint">点卡切换到举报队列</div>
      </div>
      <div class="art-card deai-card stat-card" @click="sub = 'posts'">
        <div class="stat-value">{{ posts.length }}</div>
        <div class="stat-label">帖子</div>
        <div class="stat-hint">已隐藏 {{ hiddenPosts }} 条</div>
      </div>
      <div class="art-card deai-card stat-card" @click="sub = 'comments'">
        <div class="stat-value">{{ cmts.length }}</div>
        <div class="stat-label">评论</div>
        <div class="stat-hint">已隐藏 {{ hiddenComments }} 条</div>
      </div>
      <div class="art-card deai-card stat-card" @click="sub = 'trash'">
        <div class="stat-value">{{ trashCount }}</div>
        <div class="stat-label">回收站</div>
        <div class="stat-hint">公告、帖子、评论合计</div>
      </div>
      <div class="art-card deai-card stat-card" @click="sub = 'questions'">
        <div class="stat-value">{{ anonymousQuestions.length }}</div>
        <div class="stat-label">匿名提问</div>
        <div class="stat-hint">点卡切换到匿名提问队列</div>
      </div>
    </div>

    <div class="art-card deai-card p-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">{{ SUB_TITLES[sub].title }}</h3>
          <p class="text-xs text-g-500 mt-1">{{ SUB_TITLES[sub].sub }}</p>
        </div>
        <ElButton size="small" :loading="refreshing" @click="refresh">刷新</ElButton>
      </div>

      <p v-if="sub === 'posts'" class="text-xs text-g-500 mb-4">
        置顶 {{ pinnedCount }}/3{{ pinnedCount >= 3 ? '（已满，请先取消一条再置顶）' : '' }}。批量操作：勾选本页行后点表头批量隐藏 / 恢复。
      </p>

      <ElTabs v-model="sub" type="border-card" @tab-change="resetPage">
        <!-- 举报队列 -->
        <ElTabPane label="举报处理" name="reports">
          <div class="toolbar">
            <ElInput v-model="search.reports" placeholder="搜索举报原因、对象类型、编号…" clearable class="search-input" />
            <ElButtonGroup>
              <ElButton
                v-for="opt in reportStatusOptions"
                :key="opt.value"
                :type="reportFilter === opt.value ? 'primary' : 'default'"
                size="small"
                @click="reportFilter = opt.value"
              >
                {{ opt.label }}
              </ElButton>
            </ElButtonGroup>
          </div>
          <ElTable :data="pagedReports" row-key="id" stripe>
            <ElTableColumn label="举报对象" width="140">
              <template #default="{ row }">
                <strong>{{ row.target_type }} #{{ row.target_id }}</strong>
              </template>
            </ElTableColumn>
            <ElTableColumn label="原因" min-width="200">
              <template #default="{ row }">
                <span class="cell-text">{{ row.reason }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag :type="row.status === 'pending' ? 'warning' : row.status === 'done' ? 'success' : 'info'">
                  {{ row.status === 'pending' ? '待处理' : row.status === 'done' ? '已处理' : '已驳回' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="110">
              <template #default="{ row }">
                <span style="white-space: nowrap">{{ timeAgo(row.created_at) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="处理备注" min-width="140">
              <template #default="{ row }">
                <span class="text-xs text-g-500">{{ row.handle_note || '—' }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="170">
              <template #default="{ row }">
                <template v-if="row.status === 'pending'">
                  <ElButton size="small" type="primary" @click="handleReport(row, true)">已处理</ElButton>
                  <ElButton size="small" @click="handleReport(row, false)">驳回</ElButton>
                </template>
                <span v-else class="text-xs text-g-500">—</span>
              </template>
            </ElTableColumn>
          </ElTable>
          <EmptyOrPager :total="filteredReports.length" :page="page" :page-size="pageSize" @change="page = $event" />
        </ElTabPane>

        <!-- 帖子队列 -->
        <ElTabPane label="帖子审核" name="posts">
          <div class="toolbar">
            <ElInput v-model="search.posts" placeholder="搜索内容、发布者、帖子编号…" clearable class="search-input" />
            <ElButtonGroup>
              <ElButton
                v-for="opt in postVisibilityOptions"
                :key="opt.value"
                :type="postFilter === opt.value ? 'primary' : 'default'"
                size="small"
                @click="postFilter = opt.value"
              >
                {{ opt.label }}
              </ElButton>
            </ElButtonGroup>
            <ElButton size="small" :disabled="!selectedPosts.length || batchBusy" @click="batchSetPostsHidden(selectedPosts, true)">
              批量隐藏
            </ElButton>
            <ElButton size="small" :disabled="!selectedPosts.length || batchBusy" @click="batchSetPostsHidden(selectedPosts, false)">
              批量恢复
            </ElButton>
          </div>
          <ElTable :data="pagedPosts" row-key="id" stripe @selection-change="selectedPosts = $event">
            <ElTableColumn type="selection" width="45" />
            <ElTableColumn label="内容" min-width="260">
              <template #default="{ row }">
                <span class="cell-text">{{ (row.content || '').slice(0, 120) }}</span>
                <span class="cell-sub">
                  {{ sectionLabel(row.section) }} · #{{ row.id
                  }}{{ row.moderation_status === 'hidden' ? ` · 已被隐藏${row.hidden_reason ? ` · ${row.hidden_reason}` : ''}` : ''
                  }}{{ row.deleted_at ? ' · 已隐藏（回收站）' : '' }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="作者" width="110">
              <template #default="{ row }">{{ names[row.author_id] || '…' }}</template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="150">
              <template #default="{ row }">
                <ElTag :type="isModerationHidden(row) ? 'warning' : 'success'">
                  {{ isModerationHidden(row) ? '已隐藏' : '正常' }}
                </ElTag>
                <ElTag v-if="row.pinned_at" type="info" class="ml-1">置顶</ElTag>
                <ElTag v-if="row.is_featured" class="ml-1">精选</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="110">
              <template #default="{ row }">
                <span style="white-space: nowrap">{{ timeAgo(row.created_at) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="300" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <ElButton
                    v-if="row.moderation_status === 'hidden'"
                    size="small"
                    type="primary"
                    @click="restoreModerated('post', row.id)"
                  >
                    恢复显示
                  </ElButton>
                  <template v-if="!row.deleted_at">
                    <ElButton
                      v-if="row.pinned_at"
                      size="small"
                      :disabled="pinBusyId === row.id"
                      @click="setPin(row, false, row.is_featured)"
                    >
                      取消置顶
                    </ElButton>
                    <ElButton
                      v-else
                      size="small"
                      :disabled="pinBusyId === row.id || pinnedCount >= 3 || row.moderation_status === 'hidden'"
                      :title="row.moderation_status === 'hidden' ? '已隐藏的帖子不能置顶，请先恢复显示' : pinnedCount >= 3 ? '置顶已满 3 条，请先取消一条' : undefined"
                      @click="setPin(row, true, row.is_featured)"
                    >
                      置顶
                    </ElButton>
                    <ElButton size="small" :disabled="pinBusyId === row.id" @click="setPin(row, !!row.pinned_at, !row.is_featured)">
                      {{ row.is_featured ? '取消精选' : '精选' }}
                    </ElButton>
                  </template>
                  <ElButton v-if="row.deleted_at" size="small" type="primary" @click="hidePost(row, false)">恢复</ElButton>
                  <ElButton v-else size="small" @click="hidePost(row, true)">隐藏</ElButton>
                  <ElButton size="small" type="danger" @click="delPost(row)">彻底删除</ElButton>
                </div>
              </template>
            </ElTableColumn>
          </ElTable>
          <EmptyOrPager :total="filteredPosts.length" :page="page" :page-size="pageSize" @change="page = $event" />
        </ElTabPane>

        <!-- 评论队列 -->
        <ElTabPane label="评论审核" name="comments">
          <div class="toolbar">
            <ElInput v-model="search.comments" placeholder="搜索内容、发布者、帖子编号…" clearable class="search-input" />
            <ElButtonGroup>
              <ElButton
                v-for="opt in commentVisibilityOptions"
                :key="opt.value"
                :type="commentFilter === opt.value ? 'primary' : 'default'"
                size="small"
                @click="commentFilter = opt.value"
              >
                {{ opt.label }}
              </ElButton>
            </ElButtonGroup>
            <ElButton size="small" :disabled="!selectedComments.length || batchBusy" @click="batchSetCommentsHidden(selectedComments, true)">
              批量隐藏
            </ElButton>
            <ElButton size="small" :disabled="!selectedComments.length || batchBusy" @click="batchSetCommentsHidden(selectedComments, false)">
              批量恢复
            </ElButton>
          </div>
          <ElTable :data="pagedComments" row-key="id" stripe @selection-change="selectedComments = $event">
            <ElTableColumn type="selection" width="45" />
            <ElTableColumn label="内容" min-width="260">
              <template #default="{ row }">
                <span class="cell-text">{{ (row.content || '').slice(0, 120) }}</span>
                <span v-if="row.moderation_status === 'hidden'" class="cell-sub">
                  已被隐藏{{ row.hidden_reason ? ` · ${row.hidden_reason}` : '' }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="作者" width="110">
              <template #default="{ row }">{{ names[row.author_id] || '…' }}</template>
            </ElTableColumn>
            <ElTableColumn label="所属帖子" width="110">
              <template #default="{ row }">{{ postSectionLabel(row.post_id) }} #{{ row.post_id }}</template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag :type="isModerationHidden(row) ? 'warning' : 'success'">
                  {{ isModerationHidden(row) ? '已隐藏' : '正常' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="130">
              <template #default="{ row }">
                <span style="white-space: nowrap">{{ timeAgo(row.created_at) }}{{ row.deleted_at ? ' · 已隐藏（回收站）' : '' }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="220" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <ElButton
                    v-if="row.moderation_status === 'hidden'"
                    size="small"
                    type="primary"
                    @click="restoreModerated('comment', row.id)"
                  >
                    恢复显示
                  </ElButton>
                  <ElButton v-if="row.deleted_at" size="small" type="primary" @click="hideCmt(row, false)">恢复</ElButton>
                  <ElButton v-else size="small" @click="hideCmt(row, true)">隐藏</ElButton>
                </div>
              </template>
            </ElTableColumn>
          </ElTable>
          <EmptyOrPager :total="filteredComments.length" :page="page" :page-size="pageSize" @change="page = $event" />
        </ElTabPane>

        <!-- 回收站 -->
        <ElTabPane label="回收站" name="trash">
          <div class="toolbar">
            <ElInput v-model="search.trash" placeholder="搜索内容、作者…" clearable class="search-input" />
            <ElButtonGroup>
              <ElButton
                v-for="opt in trashKindOptions"
                :key="opt.value"
                :type="trashFilter === opt.value ? 'primary' : 'default'"
                size="small"
                @click="trashFilter = opt.value"
              >
                {{ opt.label }}
              </ElButton>
            </ElButtonGroup>
          </div>
          <ElTable :data="pagedTrash" row-key="key" stripe>
            <ElTableColumn label="类型" width="80">
              <template #default="{ row }">
                <strong>{{ KIND_LABEL[row.kind] }}</strong>
              </template>
            </ElTableColumn>
            <ElTableColumn label="内容" min-width="260">
              <template #default="{ row }">
                <span class="cell-text">{{ row.title }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="作者" width="110">
              <template #default="{ row }">{{ row.author }}</template>
            </ElTableColumn>
            <ElTableColumn label="删除于" width="110">
              <template #default="{ row }">
                <span style="white-space: nowrap">{{ timeAgo(row.deletedAt) }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="200" fixed="right">
              <template #default="{ row }">
                <div class="row-actions">
                  <template v-if="row.kind === 'board'">
                    <ElButton size="small" type="primary" @click="restoreBoard(row.ref)">恢复</ElButton>
                    <ElButton size="small" type="danger" @click="purgeBoard(row.ref)">彻底删除</ElButton>
                  </template>
                  <template v-else-if="row.kind === 'post'">
                    <ElButton size="small" type="primary" @click="hidePost(row.ref, false)">恢复</ElButton>
                    <ElButton size="small" type="danger" @click="delPost(row.ref)">彻底删除</ElButton>
                  </template>
                  <template v-else>
                    <ElButton size="small" type="primary" @click="hideCmt(row.ref, false)">恢复</ElButton>
                    <ElButton size="small" type="danger" @click="purgeCmt(row.ref)">彻底删除</ElButton>
                  </template>
                </div>
              </template>
            </ElTableColumn>
          </ElTable>
          <EmptyOrPager
            :total="filteredTrash.length"
            :page="page"
            :page-size="pageSize"
            :empty-text="trashCount === 0 ? '回收站是空的。撤下的公告、隐藏的帖子和评论会先来到这里，可以恢复。' : '这个筛选下没有内容。'"
            @change="page = $event"
          />
        </ElTabPane>

        <!-- 匿名提问 -->
        <ElTabPane label="匿名提问审核" name="questions">
          <div class="toolbar">
            <ElInput v-model="search.questions" placeholder="搜索提问、回答、提问人…" clearable class="search-input" />
            <ElButtonGroup>
              <ElButton
                v-for="opt in questionStateOptions"
                :key="opt.value"
                :type="questionFilter === opt.value ? 'primary' : 'default'"
                size="small"
                @click="questionFilter = opt.value"
              >
                {{ opt.label }}
              </ElButton>
            </ElButtonGroup>
          </div>
          <ElTable :data="pagedQuestions" row-key="id" stripe>
            <ElTableColumn label="提问" min-width="260">
              <template #default="{ row }">
                <span class="cell-text">{{ row.question }}</span>
                <span v-if="row.answer" class="cell-sub">回答：{{ row.answer }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="提问人 / 收件人" width="180">
              <template #default="{ row }">{{ row.asker_name || '匿名提问' }} <ArtSvgIcon icon="ri:arrow-right-line" class="deai-inline-icon" /> {{ row.recipient_name || '…' }}</template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="90">
              <template #default="{ row }">
                <ElTag :type="row.qstate === 'hidden' ? 'danger' : row.qstate === 'answered' ? 'success' : 'warning'">
                  {{ row.qstate === 'hidden' ? '已隐藏' : row.qstate === 'answered' ? '已回答' : '待回答' }}
                </ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="140">
              <template #default="{ row }">
                <span style="white-space: nowrap">{{ timeAgo(row.created_at) }}{{ row.is_public ? ' · 公开' : ' · 不公开' }}</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="110" fixed="right">
              <template #default="{ row }">
                <ElButton v-if="row.moderation_hidden" size="small" type="primary" @click="setAnonymousQuestionHidden(row, false)">
                  恢复
                </ElButton>
                <ElButton v-else size="small" @click="setAnonymousQuestionHidden(row, true)">隐藏</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
          <EmptyOrPager :total="filteredQuestions.length" :page="page" :page-size="pageSize" @change="page = $event" />
        </ElTabPane>
      </ElTabs>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { timeAgo, logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import EmptyOrPager from './EmptyOrPager.vue'

  type Sub = 'posts' | 'comments' | 'reports' | 'trash' | 'questions'

  interface PostRow {
    id: number
    author_id: string
    content: string | null
    image_url: string | null
    created_at: string
    deleted_at: string | null
    section: string | null
    moderation_status: string
    hidden_reason: string | null
    hidden_at: string | null
    pinned_at: string | null
    is_featured: boolean
  }
  interface CommentRow {
    id: number
    post_id: number
    author_id: string
    content: string | null
    created_at: string
    deleted_at: string | null
    moderation_status: string
    hidden_reason: string | null
    hidden_at: string | null
  }
  interface ReportRow {
    id: number
    target_type: string
    target_id: string | number
    reason: string
    status: string
    created_at: string
    handle_note: string | null
    handled_at: string | null
  }
  interface BoardRow {
    id: number
    author_id: string | null
    title: string | null
    content: string | null
    created_at: string
    deleted_at: string | null
  }
  interface QuestionRow {
    id: string
    question: string
    answer: string | null
    status: string
    is_public: boolean
    moderation_hidden: boolean
    created_at: string
    asker_id: string
    recipient_id: string
    asker_name: string | null
    recipient_name: string | null
    qstate: 'pending' | 'answered' | 'hidden'
  }
  interface TrashRow {
    key: string
    kind: 'board' | 'post' | 'comment'
    title: string
    author: string
    deletedAt: string
    ref: BoardRow | PostRow | CommentRow
  }

  const KIND_LABEL: Record<string, string> = { board: '公告', post: '帖子', comment: '评论' }
  const SUB_TITLES: Record<Sub, { title: string; sub: string }> = {
    reports: { title: '举报处理', sub: '待处理举报先处理；驳回可留原因，处理结果写入审计日志。' },
    posts: { title: '帖子审核', sub: '每类最多载入最近 50 条；置顶帖排在动态流最前，最多 3 条；精选只加徽标，不改变排序。' },
    comments: { title: '评论审核', sub: '每类最多载入最近 50 条；隐藏与永久删除仍保留二次确认。' },
    trash: { title: '回收站', sub: '撤下的公告、隐藏的帖子和评论会先来到这里，可以恢复；彻底删除不可恢复。' },
    questions: { title: '匿名提问审核', sub: '隐藏后成员将无法继续查看；恢复后重新可见。' }
  }

  const sub = ref<Sub>('reports')
  const posts = ref<PostRow[]>([])
  const cmts = ref<CommentRow[]>([])
  const reports = ref<ReportRow[]>([])
  const trashP = ref<PostRow[]>([])
  const trashC = ref<CommentRow[]>([])
  const trashB = ref<BoardRow[]>([])
  const anonymousQuestions = ref<QuestionRow[]>([])
  const names = ref<Record<string, string>>({})
  const postSections = ref<Record<number, string>>({})
  const refreshing = ref(false)
  const batchBusy = ref(false)
  const pinnedCount = ref(0)
  const pinBusyId = ref<number | null>(null)
  const page = ref(1)
  const pageSize = 10

  const search = reactive({ reports: '', posts: '', comments: '', trash: '', questions: '' })
  const reportFilter = ref('all')
  const postFilter = ref('all')
  const commentFilter = ref('all')
  const trashFilter = ref('all')
  const questionFilter = ref('all')
  const selectedPosts = ref<PostRow[]>([])
  const selectedComments = ref<CommentRow[]>([])

  function resetPage() {
    page.value = 1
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

  async function load() {
    const [p, c, r, tp, tc, tb, pinCnt] = await Promise.all([
      supabase
        .from('posts')
        .select('id, author_id, content, image_url, created_at, deleted_at, section, moderation_status, hidden_reason, hidden_at, pinned_at, is_featured')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('comments')
        .select('id, post_id, author_id, content, created_at, deleted_at, moderation_status, hidden_reason, hidden_at')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(50),
      supabase
        .from('posts')
        .select('id, author_id, content, image_url, created_at, deleted_at, section, moderation_status, hidden_reason, hidden_at, pinned_at, is_featured')
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(50),
      supabase
        .from('comments')
        .select('id, post_id, author_id, content, created_at, deleted_at, moderation_status, hidden_reason, hidden_at')
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(50),
      supabase.from('board_messages').select('*').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }).limit(50),
      supabase
        .from('posts')
        .select('id', { count: 'exact', head: true })
        .not('pinned_at', 'is', null)
        .is('deleted_at', null)
        .eq('moderation_status', 'visible')
    ])
    pinnedCount.value = pinCnt.count ?? 0
    const aq = await supabase.rpc('admin_list_anonymous_questions')
    anonymousQuestions.value = ((aq.data ?? []) as Omit<QuestionRow, 'qstate'>[]).map((q) => ({
      ...q,
      qstate: q.moderation_hidden ? 'hidden' : q.status === 'answered' ? 'answered' : 'pending'
    }))
    posts.value = (p.data ?? []) as PostRow[]
    cmts.value = (c.data ?? []) as CommentRow[]
    reports.value = (r.data ?? []) as ReportRow[]
    trashP.value = (tp.data ?? []) as PostRow[]
    trashC.value = (tc.data ?? []) as CommentRow[]
    trashB.value = (tb.data ?? []) as BoardRow[]
    const commentPostIds = [...new Set([...(c.data ?? []), ...(tc.data ?? [])].map((comment: CommentRow) => comment.post_id))]
    const sectionMap: Record<number, string> = {}
    if (commentPostIds.length) {
      const { data: commentPosts } = await supabase.from('posts').select('id, section').in('id', commentPostIds)
      ;((commentPosts ?? []) as { id: number; section: string | null }[]).forEach((post) => {
        sectionMap[post.id] = post.section ?? 'feed'
      })
    }
    postSections.value = sectionMap
    const ids = new Set<string>()
    ;(p.data ?? []).forEach((x: PostRow) => ids.add(x.author_id))
    ;(c.data ?? []).forEach((x: CommentRow) => ids.add(x.author_id))
    ;(tp.data ?? []).forEach((x: PostRow) => ids.add(x.author_id))
    ;(tc.data ?? []).forEach((x: CommentRow) => ids.add(x.author_id))
    ;(tb.data ?? []).forEach((x: BoardRow) => x.author_id && ids.add(x.author_id))
    if (ids.size) {
      const { data: dir } = await supabase.rpc('member_directory', { q: '', lim: 200, skip: 0 })
      const mp: Record<string, string> = {}
      ;((dir ?? []) as { id: string; display_name: string | null; username: string }[]).forEach((x) => {
        mp[x.id] = x.display_name ?? x.username
      })
      names.value = mp
    }
  }

  async function refresh() {
    refreshing.value = true
    try {
      await load()
    } catch (e) {
      ElMessage.error('读取失败：' + errMsg(e))
    } finally {
      refreshing.value = false
    }
  }

  onMounted(() => {
    void refresh()
  })

  const isModerationHidden = (row: { deleted_at: string | null; moderation_status: string }) =>
    !!row.deleted_at || row.moderation_status === 'hidden'

  async function hidePost(p: PostRow, hide: boolean) {
    if (!(await confirmIt(hide ? '隐藏这条帖子？（进回收站，可恢复）' : '恢复这条帖子？'))) return
    const { error } = await supabase.rpc('admin_set_post_hidden', { p_id: p.id, p_hidden: hide })
    if (!error) {
      await logAdminAction(hide ? 'post_hide' : 'post_restore', { id: p.id })
      await load()
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function setPin(p: PostRow, pinned: boolean, featured: boolean) {
    pinBusyId.value = p.id
    const { data, error } = await supabase.rpc('admin_set_post_pin', { p_id: p.id, p_pinned: pinned, p_featured: featured })
    pinBusyId.value = null
    if (error) {
      ElMessage.error('失败：' + errMsg(error))
      return
    }
    // 置顶审计由 RPC 本身写入（含操作前状态，可撤销），前端不再重复写一条。
    const cnt = (data as { pinned_count?: number } | null)?.pinned_count
    const pinMsg = pinned
      ? `已置顶（置顶 ${cnt ?? ''}/3）`
      : featured !== p.is_featured
        ? featured
          ? '已设为精选'
          : '已取消精选'
        : '已取消置顶'
    ElMessage.success(pinMsg)
    await load()
  }

  async function delPost(p: PostRow) {
    if (!(await confirmIt('彻底删除这条帖子？不可恢复！', true, '确认彻底删除'))) return
    if (!(await confirmIt('再次确认：真的彻底删除吗？', true, '确认彻底删除'))) return
    const { error } = await supabase.from('posts').delete().eq('id', p.id)
    if (!error) {
      await logAdminAction('post_delete', { id: p.id })
      await load()
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function restoreModerated(kind: 'post' | 'comment', id: number) {
    if (!(await confirmIt('恢复显示这条内容？恢复后其他同学可以重新看到，相关命中记录会标记为已解决。', false, '确认恢复'))) return
    const { error } = await supabase.rpc('admin_moderate_content', { p_kind: kind, p_id: String(id), p_action: 'restore' })
    if (!error) {
      await load()
      ElMessage.success('已恢复显示。')
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function hideCmt(c: CommentRow, hide: boolean) {
    if (!(await confirmIt(hide ? '隐藏这条评论？' : '恢复这条评论？'))) return
    const { error } = await supabase.rpc('admin_set_comment_hidden', { p_id: c.id, p_hidden: hide })
    if (!error) {
      await logAdminAction(hide ? 'comment_hide' : 'comment_restore', { id: c.id })
      await load()
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function setAnonymousQuestionHidden(question: QuestionRow, hidden: boolean) {
    if (!(await confirmIt(hidden ? '隐藏这条匿名提问？成员将无法继续查看。' : '恢复这条匿名提问？'))) return
    const { error } = await supabase.rpc('admin_set_anonymous_question_hidden', {
      p_question_id: question.id,
      p_hidden: hidden
    })
    if (error) {
      ElMessage.error('操作失败：' + errMsg(error))
      return
    }
    await logAdminAction(hidden ? 'anonymous_question_hide' : 'anonymous_question_restore', { id: question.id })
    await load()
    ElMessage.success(hidden ? '匿名提问已隐藏。' : '匿名提问已恢复。')
  }

  async function restoreBoard(b: BoardRow) {
    if (!(await confirmIt('恢复这条公告？恢复后立即公开显示。', false, '确认恢复'))) return
    const { error } = await supabase.from('board_messages').update({ deleted_at: null }).eq('id', b.id)
    if (!error) {
      await logAdminAction('notice_restore', { id: b.id })
      await load()
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function purgeBoard(b: BoardRow) {
    if (!(await confirmIt('彻底删除这条公告？不可恢复！', true, '确认彻底删除'))) return
    if (!(await confirmIt('再次确认：真的彻底删除吗？', true, '确认彻底删除'))) return
    const { error } = await supabase.from('board_messages').delete().eq('id', b.id)
    if (!error) {
      await logAdminAction('notice_purge', { id: b.id })
      await load()
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function purgeCmt(c: CommentRow) {
    if (!(await confirmIt('彻底删除这条评论？不可恢复！', true, '确认彻底删除'))) return
    if (!(await confirmIt('再次确认：真的彻底删除吗？', true, '确认彻底删除'))) return
    const { error } = await supabase.from('comments').delete().eq('id', c.id)
    if (!error) {
      await logAdminAction('comment_purge', { id: c.id })
      await load()
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function handleReport(r: ReportRow, ok: boolean) {
    let note = ''
    if (!ok) {
      try {
        const { value } = await ElMessageBox.prompt('驳回原因（可选）：', '驳回举报', {
          confirmButtonText: '确认驳回',
          cancelButtonText: '取消',
          inputPlaceholder: '驳回原因（可选）'
        })
        note = value ?? ''
      } catch {
        return
      }
    }
    const { error } = await supabase
      .from('reports')
      .update({ status: ok ? 'done' : 'rejected', handle_note: note || null, handled_at: new Date().toISOString() })
      .eq('id', r.id)
    if (!error) {
      await logAdminAction('report_handle', { id: r.id, result: ok ? 'done' : 'rejected', note })
      await load()
      ElMessage.success('已处理')
    } else ElMessage.error('失败：' + errMsg(error))
  }

  async function batchSetPostsHidden(targets: PostRow[], hide: boolean) {
    const applicable = targets.filter((post) => (hide ? !post.deleted_at : !!post.deleted_at))
    if (!applicable.length) {
      ElMessage.info('当前选择中没有可' + (hide ? '隐藏' : '恢复') + '的帖子。')
      return
    }
    const verb = hide ? '隐藏' : '恢复'
    if (!(await confirmIt('确认' + verb + '选中的 ' + applicable.length + ' 条帖子？', false, '确认' + verb))) return
    batchBusy.value = true
    let success = 0
    let failed = 0
    for (const post of applicable) {
      const { error } = await supabase.rpc('admin_set_post_hidden', { p_id: post.id, p_hidden: hide })
      if (error) {
        failed++
        continue
      }
      success++
      await logAdminAction(hide ? 'post_hide' : 'post_restore', { id: post.id, batch: true })
    }
    batchBusy.value = false
    await load()
    ElMessage.success(verb + '帖子完成：成功 ' + success + ' 条，失败 ' + failed + ' 条。')
  }

  async function batchSetCommentsHidden(targets: CommentRow[], hide: boolean) {
    const applicable = targets.filter((comment) => (hide ? !comment.deleted_at : !!comment.deleted_at))
    if (!applicable.length) {
      ElMessage.info('当前选择中没有可' + (hide ? '隐藏' : '恢复') + '的评论。')
      return
    }
    const verb = hide ? '隐藏' : '恢复'
    if (!(await confirmIt('确认' + verb + '选中的 ' + applicable.length + ' 条评论？', false, '确认' + verb))) return
    batchBusy.value = true
    let success = 0
    let failed = 0
    for (const comment of applicable) {
      const { error } = await supabase.rpc('admin_set_comment_hidden', { p_id: comment.id, p_hidden: hide })
      if (error) {
        failed++
        continue
      }
      success++
      await logAdminAction(hide ? 'comment_hide' : 'comment_restore', { id: comment.id, batch: true })
    }
    batchBusy.value = false
    await load()
    ElMessage.success(verb + '评论完成：成功 ' + success + ' 条，失败 ' + failed + ' 条。')
  }

  const pendingReports = computed(() => reports.value.filter((r) => r.status === 'pending').length)
  const trashCount = computed(() => trashP.value.length + trashC.value.length + trashB.value.length)
  const hiddenPosts = computed(() => posts.value.filter((p) => isModerationHidden(p)).length)
  const hiddenComments = computed(() => cmts.value.filter((c) => isModerationHidden(c)).length)

  const sectionLabel = (section?: string | null) => (section === 'daily' ? '日常' : '动态')
  const postSectionLabel = (postId: number) =>
    postSections.value[postId] === 'daily' ? '日常' : postSections.value[postId] === 'feed' ? '动态' : '帖子'

  function matchSearch(hay: string, q: string) {
    return !q.trim() || hay.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())
  }
  function paginate<T>(rows: T[]): T[] {
    return rows.slice((page.value - 1) * pageSize, page.value * pageSize)
  }

  const reportStatusOptions = computed(() => [
    { value: 'all', label: `全部 ${reports.value.length}` },
    { value: 'pending', label: `待处理 ${reports.value.filter((r) => r.status === 'pending').length}` },
    { value: 'done', label: `已处理 ${reports.value.filter((r) => r.status === 'done').length}` },
    { value: 'rejected', label: `已驳回 ${reports.value.filter((r) => r.status === 'rejected').length}` }
  ])
  const filteredReports = computed(() =>
    reports.value.filter(
      (r) =>
        (reportFilter.value === 'all' || r.status === reportFilter.value) &&
        matchSearch(`${r.reason} ${r.target_type} ${r.target_id} ${r.status}`, search.reports)
    )
  )
  const pagedReports = computed(() => paginate(filteredReports.value))

  const postVisibilityOptions = computed(() => [
    { value: 'all', label: `全部 ${posts.value.length}` },
    { value: 'visible', label: `正常 ${posts.value.length - hiddenPosts.value}` },
    { value: 'hidden', label: `已隐藏 ${hiddenPosts.value}` }
  ])
  const filteredPosts = computed(() =>
    posts.value.filter(
      (p) =>
        (postFilter.value === 'all' || (postFilter.value === 'visible' ? !isModerationHidden(p) : isModerationHidden(p))) &&
        matchSearch(`${p.content ?? ''} ${names.value[p.author_id] ?? ''} ${p.id} ${p.hidden_reason ?? ''}`, search.posts)
    )
  )
  const pagedPosts = computed(() => paginate(filteredPosts.value))

  const commentVisibilityOptions = computed(() => [
    { value: 'all', label: `全部 ${cmts.value.length}` },
    { value: 'visible', label: `正常 ${cmts.value.length - hiddenComments.value}` },
    { value: 'hidden', label: `已隐藏 ${hiddenComments.value}` }
  ])
  const filteredComments = computed(() =>
    cmts.value.filter(
      (c) =>
        (commentFilter.value === 'all' || (commentFilter.value === 'visible' ? !isModerationHidden(c) : isModerationHidden(c))) &&
        matchSearch(`${c.content ?? ''} ${names.value[c.author_id] ?? ''} ${c.post_id} ${c.hidden_reason ?? ''}`, search.comments)
    )
  )
  const pagedComments = computed(() => paginate(filteredComments.value))

  const trashRows = computed<TrashRow[]>(() => [
    ...trashB.value.map((b) => ({
      key: 'b' + b.id,
      kind: 'board' as const,
      title: (b.title ? b.title + ' ' : '') + (b.content || '').slice(0, 120),
      author: names.value[b.author_id || ''] || '…',
      deletedAt: b.deleted_at || b.created_at,
      ref: b
    })),
    ...trashP.value.map((p) => ({
      key: 'p' + p.id,
      kind: 'post' as const,
      title: (p.content || '').slice(0, 120),
      author: names.value[p.author_id] || '…',
      deletedAt: p.deleted_at || p.created_at,
      ref: p
    })),
    ...trashC.value.map((c) => ({
      key: 'c' + c.id,
      kind: 'comment' as const,
      title: (c.content || '').slice(0, 120),
      author: names.value[c.author_id] || '…',
      deletedAt: c.deleted_at || c.created_at,
      ref: c
    }))
  ])
  const trashKindOptions = computed(() => [
    { value: 'all', label: `全部 ${trashCount.value}` },
    { value: 'board', label: `公告 ${trashB.value.length}` },
    { value: 'post', label: `帖子 ${trashP.value.length}` },
    { value: 'comment', label: `评论 ${trashC.value.length}` }
  ])
  const filteredTrash = computed(() =>
    trashRows.value.filter(
      (r) => (trashFilter.value === 'all' || r.kind === trashFilter.value) && matchSearch(`${r.title} ${r.author} ${KIND_LABEL[r.kind]}`, search.trash)
    )
  )
  const pagedTrash = computed(() => paginate(filteredTrash.value))

  const questionStateOptions = computed(() => [
    { value: 'all', label: `全部 ${anonymousQuestions.value.length}` },
    { value: 'pending', label: `待回答 ${anonymousQuestions.value.filter((q) => q.qstate === 'pending').length}` },
    { value: 'answered', label: `已回答 ${anonymousQuestions.value.filter((q) => q.qstate === 'answered').length}` },
    { value: 'hidden', label: `已隐藏 ${anonymousQuestions.value.filter((q) => q.qstate === 'hidden').length}` }
  ])
  const filteredQuestions = computed(() =>
    anonymousQuestions.value.filter(
      (q) =>
        (questionFilter.value === 'all' || q.qstate === questionFilter.value) &&
        matchSearch(`${q.question} ${q.answer ?? ''} ${q.asker_name ?? ''} ${q.recipient_name ?? ''}`, search.questions)
    )
  )
  const pagedQuestions = computed(() => paginate(filteredQuestions.value))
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
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--deai-space-2);
  }

  .search-input {
    width: 260px;
    max-width: 100%;
  }

  .cell-text {
    display: block;
    overflow-wrap: anywhere;
  }

  .cell-sub {
    display: block;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin-top: 4px;
  }

  .row-actions {
    display: inline-flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
  }
  .deai-inline-icon {
    vertical-align: -2px;
  }
</style>
