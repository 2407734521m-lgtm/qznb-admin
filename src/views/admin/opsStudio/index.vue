<template>
  <div
    class="admin-opsstudio-page"
    :class="{
      'density-compact': viewPrefs.density === 'compact',
      'large-text': viewPrefs.largeText,
      'high-contrast': viewPrefs.highContrast,
      'reduce-motion': viewPrefs.reduceMotion,
      'focus-mode': viewPrefs.focusMode,
      'privacy-mask': viewPrefs.privacyMask
    }"
  >
    <!-- 头：健康分 + 4 个 KPI（口径与旧站 AdminOpsStudio.tsx 一致） -->
    <div class="art-card p-5 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">运营指挥台</h3>
          <p class="text-xs text-g-500 mt-1">
            把待办、成员、内容、健康与安全汇到一个工作面；150 个工具可搜索、收藏、执行和导出。
            所有导出都在浏览器本地生成；成员导出不包含邮箱和电话。
          </p>
        </div>
        <div class="head-actions">
          <ElButton type="primary" size="small" :loading="loading" @click="() => void loadSnapshot(true)">
            {{ loading ? '巡检中…' : '一键全量巡检' }}
          </ElButton>
          <ElButton size="small" @click="goTab('reviewCenter')">处理待办</ElButton>
          <ElButton size="small" @click="focusSearch">搜索 150 个工具</ElButton>
        </div>
      </div>
      <div class="hero-grid">
        <div class="score-wrap" :aria-label="`后台健康分 ${score}`">
          <svg viewBox="0 0 120 120" class="score-ring" role="img" :aria-label="`后台健康分 ${score}`">
            <circle cx="60" cy="60" r="52" class="score-track" />
            <circle
              cx="60" cy="60" r="52" class="score-arc"
              :stroke-dasharray="`${(score / 100) * 326.7} 326.7`"
            />
            <text x="60" y="58" text-anchor="middle" class="score-num">{{ loading && !snapshot ? '—' : score }}</text>
            <text x="60" y="78" text-anchor="middle" class="score-label">健康分</text>
          </svg>
          <p class="text-xs text-g-500 mt-1">扣分来自待办数量、超 24 小时积压、读取失败、内容活跃与隐藏动态；分数只用于运营排序，不代表服务器可用性。</p>
        </div>
        <div class="kpi-grid">
          <button type="button" class="art-card kpi-card" @click="goTab('accounts')">
            <span>注册成员</span><strong>{{ snapshot ? fmtNum(snapshot.metrics.members) : '—' }}</strong>
            <small>已加入 {{ snapshot ? fmtNum(snapshot.metrics.joined) : '—' }}</small>
          </button>
          <button type="button" class="art-card kpi-card" @click="goTab('reviewCenter')">
            <span>待办积压</span><strong>{{ snapshot ? totalPending : '—' }}</strong>
            <small>按风险排序处理</small>
          </button>
          <button type="button" class="art-card kpi-card" @click="goTab('analytics')">
            <span>今日动态</span><strong>{{ snapshot ? fmtNum(snapshot.metrics.postsToday) : '—' }}</strong>
            <small>近 7 天 {{ snapshot ? fmtNum(snapshot.metrics.posts7d) : '—' }}</small>
          </button>
          <button type="button" class="art-card kpi-card" @click="goTab('logs')">
            <span>近 24 小时操作</span><strong>{{ snapshot ? fmtNum(snapshot.metrics.audit24h) : '—' }}</strong>
            <small>审计日志计数</small>
          </button>
        </div>
      </div>
      <p class="text-xs text-g-500 mt-3">
        {{ snapshot ? `数据更新于 ${fmtDateTime(snapshot.loadedAt)}` : '正在读取运营数据…' }}
      </p>
      <p v-if="snapshot && snapshot.errors.length" class="text-xs mt-1" style="color: #b0404f">
        部分数据未读取：{{ snapshot.errors.join('、') }}
      </p>
    </div>

    <!-- 待办优先级（9 条队列，按风险分排序；工单/招聘的目标页签尚未搬入新后台时不给跳转） -->
    <div class="art-card p-5 mb-4">
      <div class="flex-cb mb-2">
        <div>
          <h3 class="text-base font-bold">待办优先级</h3>
          <p class="text-xs text-g-500 mt-1">风险分 = 待处理数 × 权重 + 最久等待折算（上限 40）；超过 24 小时未处理的队列优先。</p>
        </div>
        <ElButton size="small" :disabled="!snapshot" @click="() => void runToolById('ops-priority')">重新排序</ElButton>
      </div>
      <p v-if="loading && !snapshot" class="text-sm text-g-500">正在读取队列…</p>
      <ElTable v-else :data="queueRowsSorted" style="width: 100%" empty-text="当前没有待处理积压，队列是干净的。">
        <ElTableColumn label="队列" prop="label" />
        <ElTableColumn label="待处理" width="90">
          <template #default="{ row }">{{ row.count }}</template>
        </ElTableColumn>
        <ElTableColumn label="最久等待" width="130">
          <template #default="{ row }">{{ ageLabel(row.oldestAt) }}</template>
        </ElTableColumn>
        <ElTableColumn label="优先级分" width="100">
          <template #default="{ row }">{{ row.score.toFixed(1) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="150">
          <template #default="{ row }">
            <ElButton v-if="routeOf(row.tab)" size="small" @click="goTab(row.tab)">去处理{{ row.label }}</ElButton>
            <span v-else class="text-xs text-g-500">目标页签尚未搬入新后台</span>
          </template>
        </ElTableColumn>
      </ElTable>
    </div>

    <!-- 分类汇总（纯 SVG 横条，真实数字；举报/反馈/审计各取最近 200 条聚合） -->
    <div v-if="snapshot" class="art-card p-5 mb-4">
      <h3 class="text-base font-bold">分类汇总</h3>
      <p class="text-xs text-g-500 mt-1">举报按目标类型、反馈按类型、审计按操作聚合（各取最近 200 条）；只聚合计数，不展示正文与提交人。</p>
      <div class="agg-grid">
        <div v-for="agg in aggregates" :key="agg.title" class="agg-col">
          <h4 class="text-sm font-bold">{{ agg.title }}</h4>
          <svg
            v-if="agg.rows.length"
            :viewBox="`0 0 320 ${agg.rows.length * 26 + 8}`"
            :height="agg.rows.length * 26 + 8"
            class="agg-chart"
            role="img"
            :aria-label="agg.title"
          >
            <g v-for="(r, i) in agg.rows" :key="r.key">
              <text x="0" y="17" :transform="`translate(0 ${i * 26})`" class="agg-label">{{ r.key }}</text>
              <rect
                x="110" :y="4 + i * 26" :height="14" :width="Math.max(2, (r.value / agg.max) * 150)"
                rx="3" :fill="agg.color"
              />
              <text x="266" y="17" :transform="`translate(0 ${i * 26})`" class="agg-value">{{ r.value }}</text>
            </g>
          </svg>
          <p v-else class="text-xs text-g-500 mt-2">暂无记录。</p>
        </div>
      </div>
    </div>

    <!-- 常用实用功能：点一下就出结果 -->
    <div class="art-card p-5 mb-4">
      <div class="mb-2">
        <span class="text-xs text-g-500">常用实用功能</span>
        <h3 class="text-base font-bold">点一下就出结果</h3>
        <p class="text-xs text-g-500 mt-1">名单直接复制、文件直接下载、待办直接跳转，不用在 150 个工具里翻。</p>
      </div>
      <div class="practical-grid">
        <button
          v-for="p in practicalTools"
          :key="p.id"
          type="button"
          class="art-card practical-btn"
          :disabled="busyTool === p.id"
          @click="() => void runTool(p)"
        >
          <strong>{{ busyTool === p.id ? '处理中…' : p.title }}</strong>
          <small>{{ p.description }}</small>
        </button>
      </div>
    </div>

    <!-- 工具输入 -->
    <div class="art-card p-5 mb-4">
      <h3 class="text-base font-bold mb-3">工具输入</h3>
      <div class="inputs-grid">
        <div>
          <label class="input-label" for="ops-text">文案 / 文本输入</label>
          <ElInput
            id="ops-text"
            v-model="inputText"
            type="textarea"
            :rows="4"
            placeholder="粘贴公告、弹窗、邮件主题、链接或要检查的文本；模板工具也会把这里当主题。"
          />
        </div>
        <div>
          <label class="input-label" for="ops-names">名单输入</label>
          <ElInput
            id="ops-names"
            v-model="namesText"
            type="textarea"
            :rows="4"
            placeholder="每行一个姓名或投票选项，用于分组、点名、抽奖、去重和投票统计。"
          />
        </div>
        <div class="dates-col">
          <label class="input-label">开始日期<ElInput v-model="dateA" type="date" /></label>
          <label class="input-label">目标日期<ElInput v-model="dateB" type="date" /></label>
          <p class="text-xs text-g-500">输入只在当前浏览器处理，不会上传。密码强度工具也只在本地计算。</p>
        </div>
      </div>
    </div>

    <!-- 执行结果 -->
    <div ref="resultRef" class="art-card p-5 mb-4" aria-live="polite">
      <div class="flex-cb mb-2">
        <div>
          <span class="text-xs text-g-500">执行结果</span>
          <h3 class="text-base font-bold">{{ result.title }}</h3>
        </div>
        <div class="head-actions">
          <ElButton size="small" @click="() => void copyResult()">复制结果</ElButton>
          <ElButton size="small" @click="downloadResult">下载结果</ElButton>
          <ElButton v-if="result.go" type="primary" size="small" @click="goTab(result.go)">
            {{ result.goLabel || '打开相关页签' }}
          </ElButton>
        </div>
      </div>
      <pre class="result-pre">{{ displayResultBody }}</pre>
    </div>

    <!-- 个人待办与保存视图 + 当前偏好 -->
    <div class="art-card p-5 mb-4">
      <div class="two-col">
        <div>
          <h3 class="text-base font-bold">个人待办</h3>
          <form class="inline-form" @submit.prevent="addTodo">
            <ElInput v-model="todoText" placeholder="添加管理员个人待办" aria-label="添加管理员个人待办" />
            <ElButton type="primary" native-type="submit">添加</ElButton>
          </form>
          <div class="todos">
            <template v-if="todos.length">
              <label v-for="todo in todos" :key="todo.id" class="todo-row" :class="{ 'is-done': todo.done }">
                <ElCheckbox :model-value="todo.done" @change="() => toggleTodo(todo.id)" />
                <span>{{ todo.text }}</span>
                <ElButton size="small" link @click="removeTodo(todo.id)">删除</ElButton>
              </label>
            </template>
            <p v-else class="text-xs text-g-500">暂无个人待办。运行“今日值班清单”可自动生成。</p>
          </div>
        </div>
        <div>
          <h3 class="text-base font-bold">保存的工具视图</h3>
          <form class="inline-form" @submit.prevent="saveView">
            <ElInput v-model="viewName" placeholder="视图名称，如：审核工具" aria-label="保存视图名称" />
            <ElButton native-type="submit">保存当前筛选</ElButton>
          </form>
          <div class="views">
            <template v-if="savedViews.length">
              <span v-for="view in savedViews" :key="view.name" class="view-chip">
                <ElButton size="small" @click="applyView(view)">{{ view.name }}</ElButton>
                <ElButton size="small" link :aria-label="`删除视图：${view.name}`" @click="removeView(view.name)"><ArtSvgIcon icon="ri:close-line" /></ElButton>
              </span>
            </template>
            <p v-else class="text-xs text-g-500">保存常用分类和搜索词，下次一键恢复。</p>
          </div>
          <h3 class="text-base font-bold mt-4">当前偏好（仅本页生效）</h3>
          <p class="text-xs text-g-500" style="line-height: 1.8">
            密度 {{ viewPrefs.density === 'compact' ? '紧凑' : '舒适' }} · 大字号 {{ viewPrefs.largeText ? '开' : '关' }} ·
            高对比 {{ viewPrefs.highContrast ? '开' : '关' }} · 柔和动效 {{ viewPrefs.reduceMotion ? '开' : '关' }} ·
            专注 {{ viewPrefs.focusMode ? '开' : '关' }} · 隐私遮罩 {{ viewPrefs.privacyMask ? '开' : '关' }}
            <br />
            旧站的偏好工具改的是整个后台；新后台暂无全局偏好通道，这里只改本页显示。
          </p>
        </div>
      </div>
    </div>

    <!-- 工具筛选 -->
    <div class="art-card p-5 mb-4">
      <label class="search-row">
        <span class="text-sm font-bold">搜索工具</span>
        <ElInput
          ref="searchInput"
          v-model="query"
          placeholder="例如：导出、举报、健康、分组、密码"
          aria-label="搜索工具"
          clearable
        />
      </label>
      <div class="categories" role="tablist" aria-label="工具分类">
        <ElButton
          v-for="cat in categories"
          :key="cat.id"
          :type="category === cat.id ? 'primary' : 'default'"
          size="small"
          role="tab"
          :aria-selected="category === cat.id"
          @click="category = cat.id"
        >
          {{ cat.label }}{{ cat.id === 'all' ? ` ${TOOLS.length}` : '' }}
        </ElButton>
        <ElButton size="small" @click="openPalette">命令面板 Ctrl+K</ElButton>
      </div>
      <p class="text-xs text-g-500 mt-2">当前显示 {{ filteredTools.length }} 个工具。收藏和最近使用保存在当前浏览器。</p>
    </div>

    <!-- 工具列表：无搜索、无分类筛选时按分组出网格卡片，否则扁平列表 -->
    <template v-if="!query.trim() && category === 'all'">
      <div v-for="cat in toolCategories" :key="cat.id" class="mb-4">
        <div class="art-card p-5">
          <div class="flex-cb mb-3">
            <h3 class="text-base font-bold">{{ cat.label }}</h3>
            <span class="text-xs text-g-500">{{ toolsOf(cat.id).length }} 个工具</span>
          </div>
          <div class="tool-grid">
            <article v-for="(tool, index) in toolsOf(cat.id)" :key="tool.id" class="art-card tool-card" :style="{ '--ops-index': index }">
              <div class="tool-card-top">
                <span class="text-xs text-g-500">{{ cat.label }}</span>
                <ElButton
                  size="small"
                  link
                  :class="{ 'is-fav': favorites.includes(tool.id) }"
                  :aria-label="`${favorites.includes(tool.id) ? '取消收藏' : '收藏'}：${tool.title}`"
                  :aria-pressed="favorites.includes(tool.id)"
                  @click="toggleFavorite(tool.id)"
                >
                  <ArtSvgIcon icon="ri:star-line" />
                </ElButton>
              </div>
              <h3 class="text-sm font-bold">{{ tool.title }}</h3>
              <p class="text-xs text-g-500">{{ tool.description }}</p>
              <ElButton size="small" class="mt-2" :loading="busyTool === tool.id" @click="() => void runTool(tool)">
                {{ busyTool === tool.id ? '执行中…' : '运行' }}
              </ElButton>
            </article>
          </div>
        </div>
      </div>
    </template>
    <div v-else class="art-card p-5 mb-4">
      <div class="tool-grid">
        <article v-for="(tool, index) in filteredTools" :key="tool.id" class="art-card tool-card" :style="{ '--ops-index': index }">
          <div class="tool-card-top">
            <span class="text-xs text-g-500">{{ categoryLabel(tool.category) }}</span>
            <ElButton
              size="small"
              link
              :class="{ 'is-fav': favorites.includes(tool.id) }"
              :aria-label="`${favorites.includes(tool.id) ? '取消收藏' : '收藏'}：${tool.title}`"
              :aria-pressed="favorites.includes(tool.id)"
              @click="toggleFavorite(tool.id)"
            >
              <ArtSvgIcon icon="ri:star-line" />
            </ElButton>
          </div>
          <h3 class="text-sm font-bold">{{ tool.title }}</h3>
          <p class="text-xs text-g-500">{{ tool.description }}</p>
          <ElButton size="small" class="mt-2" :loading="busyTool === tool.id" @click="() => void runTool(tool)">
            {{ busyTool === tool.id ? '执行中…' : '运行' }}
          </ElButton>
        </article>
      </div>
      <p v-if="!filteredTools.length" class="text-sm text-g-500 mt-3">没有匹配的工具。换一个关键词，或清除分类筛选。</p>
    </div>

    <!-- 命令面板：自研轻量版（不引库），上下键选择、Enter 运行、Esc 关闭；仅支持中文子串与关键词匹配 -->
    <ElDialog
      v-model="paletteOpen"
      title="命令面板：搜索 150 个工具"
      width="min(560px, 92vw)"
      :close-on-click-modal="true"
      @close="closePalette"
    >
      <ElInput
        ref="paletteInput"
        v-model="paletteQuery"
        placeholder="搜工具：中文、关键词，例如 导出、举报、健康…（暂不支持拼音首字母）"
        aria-label="搜索工具"
        @keydown="handlePaletteKeyDown"
      />
      <div class="palette-list">
        <button
          v-for="(tool, index) in paletteTools"
          :key="tool.id"
          type="button"
          class="palette-item"
          :class="{ 'is-active': index === paletteIndex }"
          @mouseenter="paletteIndex = index"
          @click="runPaletteTool(tool)"
        >
          <span>{{ tool.title }}</span>
          <small>{{ categoryLabel(tool.category) }}</small>
        </button>
        <p v-if="paletteTools.length === 0" class="text-xs text-g-500 palette-empty">没有匹配的工具，换一个关键词试试。</p>
      </div>
      <p class="text-xs text-g-500 mt-2">上下键选择 · Enter 运行 · Esc 关闭</p>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage } from 'element-plus'
  import { useRouter } from 'vue-router'

  /**
   * 运营指挥台：旧站 src/components/AdminOpsStudio.tsx（live main 85c99c81）全量搬运。
   * 口径与旧站一致：
   * - 快照：37 个计数指标（profiles/posts/comments/album_photos/board_messages/reports/appeals/
   *   feedbacks/love_wall_posts/song_posts/game_profiles/moderation_hits/zhi_work_orders/
   *   recruit_applications/events/invite_codes/music_download_logs/notifications/admin_audit_logs，
   *   全部走 supabase 直接计数查询，无 RPC）+ 9 条队列最久等待 + 成员名单（前 500）+
   *   举报/反馈/审计最近 200 条聚合。单项失败只记一条错误，不中断其余项。
   * - 本页没有任何数据库写操作：全部 150 个工具只做本地计算、浏览器下载、剪贴板或跨站探活，
   *   因此没有要走的 RPC，也没有 log_admin_action 审计写入（与旧站行为一致）。
   * - 权限：旧站 TABS_ALL 第三列为 false——全体管理员可见，不是仅超管。
   *   分组：工作台（与总览、数据分析同组）。
   */

  const router = useRouter()

  type Member = {
    display_name: string | null
    username: string
    role: string
    joined: boolean
    created_at: string
    avatar_path: string | null
    bio: string | null
    real_name: string | null
  }
  interface Snapshot {
    loadedAt: string
    metrics: Record<string, number | null>
    oldest: Record<string, string | null>
    members: Member[]
    reportTargets: Record<string, number>
    feedbackKinds: Record<string, number>
    auditActions: Record<string, number>
    errors: string[]
  }
  interface Result { title: string; body: string; go?: string; goLabel?: string }
  interface SavedView { name: string; query: string; category: string }
  interface PersonalTodo { id: string; text: string; done: boolean }
  interface ViewPrefs {
    density: 'compact' | 'comfort'
    largeText: boolean
    highContrast: boolean
    reduceMotion: boolean
    focusMode: boolean
    privacyMask: boolean
  }
  type OpsCategory =
    | 'command' | 'members' | 'content' | 'review' | 'comms'
    | 'exports' | 'health' | 'security' | 'personal' | 'class'
  interface OpsTool {
    id: string
    title: string
    category: OpsCategory
    description: string
    action: string
    keywords: string
  }

  const METRIC_LABELS: Record<string, string> = {
    members: '注册成员', joined: '已加入成员', admins: '管理员总数', superAdmins: '超级管理员',
    newMembers7d: '近 7 天新成员', newMembers30d: '近 30 天新成员', noAvatar: '无头像成员',
    noBio: '无简介成员', noRealName: '未填真实姓名', posts: '班级动态', postsToday: '今日动态',
    posts7d: '近 7 天动态', dailyPosts: '日常帖子', dailyToday: '今日日常帖', comments: '评论',
    comments7d: '近 7 天评论', photos: '相册照片', photos7d: '近 7 天照片', boardMessages: '留言',
    featuredPosts: '精选动态', pinnedPosts: '置顶动态', hiddenPosts: '隐藏动态', deletedPosts: '已删除动态',
    noImagePosts: '无图动态', reportsPending: '待处理举报', appealsPending: '待处理申诉',
    feedbackOpen: '待处理反馈', lovePending: '表白墙待审', songPending: '歌声墙待审',
    gamePending: '段位待审', moderationHits: '敏感词命中未处理', workOrdersAwaiting: '待确认工单',
    workOrdersActive: '执行中工单', recruitPending: '待审应聘', eventsUpcoming: '未来活动',
    inviteActive: '启用中邀请码', musicDownloads7d: '近 7 天音乐下载', notificationsUnread: '未读通知',
    audit24h: '近 24 小时管理操作'
  }

  const QUEUES = [
    { key: 'reportsPending', oldest: 'reports', label: '举报', tab: 'reviewCenter', weight: 5 },
    { key: 'appealsPending', oldest: 'appeals', label: '申诉', tab: 'reviewCenter', weight: 5 },
    { key: 'moderationHits', oldest: 'hits', label: '敏感词命中', tab: 'security', weight: 4 },
    { key: 'feedbackOpen', oldest: 'feedback', label: '成员反馈', tab: 'feedback', weight: 3 },
    { key: 'lovePending', oldest: 'love', label: '表白墙', tab: 'loveWall', weight: 2 },
    { key: 'songPending', oldest: 'song', label: '歌声墙', tab: 'songWall', weight: 2 },
    { key: 'gamePending', oldest: 'game', label: '游戏段位', tab: 'game', weight: 1 },
    { key: 'workOrdersAwaiting', oldest: 'workOrders', label: '待确认工单', tab: 'zhiOrders', weight: 3 },
    { key: 'recruitPending', oldest: 'recruit', label: '招聘应聘', tab: 'recruit', weight: 2 }
  ] as const

  // 旧站 TABS_ALL（src/pages/Admin.tsx，live main 实查）：[id, 名称, 仅超管]。
  // 角色自检与超管/管理员功能清单工具用这张表，不向服务端多要数据。
  const TABS_ALL: Array<[string, string, boolean]> = [
    ['overview', '总览', false], ['opsStudio', '运营指挥台', false], ['analytics', '数据分析', true],
    ['backups', '备份与恢复', true], ['release', '版本发布', true], ['appCenter', '应用管理', false],
    ['nativeAppCenter', '原生版发布管理', false], ['appClickStats', '软件点击统计', false],
    ['recruit', '招聘管理', true], ['accounts', '账号管理', true], ['invite', '邀请码', false],
    ['moderate', '审核', false], ['reviewCenter', '审核中心', false], ['contentManager', '内容管理', false],
    ['loveWall', '表白墙', false], ['authorizedRequests', '开盒队列', false], ['songWall', '歌声墙', false],
    ['musicDownloads', '音乐下载记录', false], ['musicShared', '音乐共享账号', false],
    ['bulkEmail', '批量邮件', false], ['communication', '沟通中心', false], ['broadcast', '广播', false],
    ['notifications', '通知中心', false], ['feedback', '反馈', false], ['zhiOrders', '给栀的工单', true],
    ['coupleQuiz', '情侣问答', true], ['cardsAdmin', '圣诞贺卡后台', true], ['game', '段位', false],
    ['board', '公告', false], ['events', '活动', false], ['logs', '日志', false], ['storageFiles', '附件管理', true],
    ['surveys', '问卷调查', false], ['mySecurity', '账户安全', false], ['security', '安全防护', true], ['approvals', '审批中心', true],
    ['system', '安全与监控', true], ['guestAccess', '游客管理', false], ['settings', '设置', true],
    ['test', '测试', true]
  ]

  // 旧站页签 id 对应新后台路由名；尚未搬入新后台的页签映射为 null，跳转按钮不渲染、只提示。
  const TAB_ROUTES: Record<string, string | null> = {
    overview: null, opsStudio: 'OpsStudio', analytics: 'Analytics', backups: 'Backups', release: 'Release',
    appCenter: 'AppCenter', nativeAppCenter: 'NativeAppCenter', appClickStats: 'AppClickStats',
    recruit: 'Recruit', accounts: 'Accounts', invite: 'Invite', moderate: 'Moderate',
    reviewCenter: 'ReviewCenter', contentManager: 'ContentManager', loveWall: 'LoveWall',
    authorizedRequests: 'AuthorizedRequests', songWall: 'SongWall', musicDownloads: 'MusicDownloads',
    musicShared: 'MusicShared', bulkEmail: 'BulkEmail', communication: 'Communication',
    broadcast: 'Broadcast', notifications: 'Notifications', feedback: 'Feedback', zhiOrders: 'ZhiOrders',
    coupleQuiz: 'CoupleQuiz', cardsAdmin: 'CardsAdmin', game: 'Game', board: 'Board', events: 'Events', logs: 'Logs',
    storageFiles: 'StorageFiles', surveys: 'Surveys',
    mySecurity: 'MySecurity', security: 'Security', approvals: 'Approvals', system: 'System',
    guestAccess: 'GuestAccess', settings: 'Settings', test: 'AdminTest'
  }

  function routeOf(tab: string): string | null {
    return TAB_ROUTES[tab] ?? null
  }

  function goTab(tab: string): void {
    const name = routeOf(tab)
    if (!name) {
      ElMessage.info('目标页签尚未搬入新后台，待协调员接线后再跳转。')
      return
    }
    void router.push({ name })
  }

  // ---------- 本地小工具（照搬旧站 src/lib/adminOps.ts） ----------

  function shanghaiDayStart(offsetDays = 0): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date())
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
    return new Date(Date.UTC(get('year'), get('month') - 1, get('day') + offsetDays, -8)).toISOString()
  }

  function loadJson<T>(key: string, fallback: T): T {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null')
      return parsed ?? fallback
    } catch {
      return fallback
    }
  }

  function saveJson(key: string, value: unknown): void {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ }
  }

  function downloadText(filename: string, body: string, mime = 'text/plain;charset=utf-8'): void {
    const url = URL.createObjectURL(new Blob([body], { type: mime }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function parseLines(value: string): string[] {
    return value.split(/[\n,，、;；]+/).map((item) => item.trim()).filter(Boolean)
  }

  function dedupeLines(value: string): string[] {
    return [...new Set(parseLines(value))]
  }

  function seededShuffle<T>(items: T[], seedText: string): T[] {
    const result = [...items]
    let seed = 2166136261
    for (const char of seedText) {
      seed ^= char.charCodeAt(0)
      seed = Math.imul(seed, 16777619)
    }
    const random = () => {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      return (seed >>> 0) / 4294967296
    }
    for (let index = result.length - 1; index > 0; index -= 1) {
      const target = Math.floor(random() * (index + 1))
      ;[result[index], result[target]] = [result[target], result[index]]
    }
    return result
  }

  function groupNames(names: string[], groupSize = 4, seed = 'class'): string[][] {
    const shuffled = seededShuffle(names, seed)
    const groups: string[][] = []
    for (let index = 0; index < shuffled.length; index += Math.max(1, groupSize)) {
      groups.push(shuffled.slice(index, index + Math.max(1, groupSize)))
    }
    return groups
  }

  function voteStats(value: string): Array<{ name: string; count: number; percent: number }> {
    const counts = new Map<string, number>()
    for (const item of parseLines(value)) counts.set(item, (counts.get(item) ?? 0) + 1)
    const total = [...counts.values()].reduce((sum, count) => sum + count, 0)
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count, percent: total ? Math.round((count / total) * 1000) / 10 : 0 }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
  }

  function textStats(value: string) {
    const chars = [...value].length
    const chinese = (value.match(/[\u3400-\u9fff]/g) ?? []).length
    const words = value.trim() ? value.trim().split(/\s+/).length : 0
    const sentences = value.split(/[。！？!?]+/).filter((item) => item.trim()).length
    const links = value.match(/https?:\/\/[^\s，。；;]+/gi) ?? []
    const readingMinutes = Math.max(0.1, Math.round(((chinese / 350) + Math.max(0, words - chinese) / 180) * 10) / 10)
    return { chars, chinese, words, sentences, links, readingMinutes }
  }

  function scanTextRisk(value: string): string[] {
    const risks: string[] = []
    if (/1[3-9]\d{9}/.test(value)) risks.push('包含疑似手机号')
    if (/(qq|QQ|企鹅)\s*[:：]?\s*\d{5,12}/.test(value)) risks.push('包含疑似 QQ 号')
    if (/(微信|vx|VX|wechat)\s*[:：]?\s*[A-Za-z][-_A-Za-z0-9]{5,19}/.test(value)) risks.push('包含疑似微信号')
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(value)) risks.push('包含邮箱地址')
    if (/https?:\/\//i.test(value)) risks.push('包含外部链接，发布前请确认域名')
    if (/(加我|私聊我|转账|付款|扫码|免费领取|刷单|兼职赚钱)/.test(value)) risks.push('包含引流或交易类表达')
    if (/(傻逼|去死|滚蛋|废物|垃圾人)/.test(value)) risks.push('包含明显攻击性表达')
    if (value.length > 500) risks.push('文本较长，手机端阅读负担较高')
    return risks
  }

  function inspectUrl(value: string) {
    try {
      const url = new URL(value.trim())
      const risks: string[] = []
      if (url.protocol !== 'https:') risks.push('不是 HTTPS')
      if (url.username || url.password) risks.push('链接中带有账号信息')
      if (/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) risks.push('直接使用 IP 地址')
      if (url.hostname.includes('xn--')) risks.push('域名使用 punycode，可能混淆真实站点')
      if (/(bit\.ly|t\.cn|tinyurl\.com|shorturl|dwz\.cn)/i.test(url.hostname)) risks.push('短链接，真实去向不透明')
      if (!/(^|\.)qianzhi\.pw$/i.test(url.hostname)) risks.push('不是本站 qianzhi.pw 域名')
      return { ok: true as const, url, risks }
    } catch {
      return { ok: false as const, risks: ['不是有效的完整链接'] }
    }
  }

  function passwordStrength(value: string) {
    let score = 0
    if (value.length >= 8) score += 1
    if (value.length >= 12) score += 1
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1
    if (/\d/.test(value)) score += 1
    if (/[^A-Za-z0-9]/.test(value)) score += 1
    if (/(password|123456|qwerty|admin|qianzhi)/i.test(value)) score = Math.max(0, score - 2)
    const label = score <= 1 ? '很弱' : score === 2 ? '偏弱' : score === 3 ? '中等' : score === 4 ? '较强' : '很强'
    return { score, label }
  }

  function csvEscape(value: unknown): string {
    const text = String(value ?? '')
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }

  function toCsv(rows: unknown[][]): string {
    return rows.map((row) => row.map(csvEscape).join(',')).join('\n')
  }

  function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes < 0) return '未知'
    if (bytes < 1024) return `${bytes} B`
    const units = ['KB', 'MB', 'GB', 'TB']
    let value = bytes / 1024
    let index = 0
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024
      index += 1
    }
    return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[index]}`
  }

  function ageLabel(iso: string | null | undefined, now = Date.now()): string {
    if (!iso) return '暂无记录'
    const time = new Date(iso).getTime()
    if (!Number.isFinite(time)) return '时间未知'
    const minutes = Math.max(0, Math.floor((now - time) / 60000))
    if (minutes < 60) return `${minutes} 分钟`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours} 小时`
    const days = Math.floor(hours / 24)
    return `${days} 天 ${hours % 24} 小时`
  }

  function daysBetween(start: string, end: string): number | null {
    const a = new Date(start).getTime()
    const b = new Date(end).getTime()
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null
    return Math.round((b - a) / 86400000)
  }

  function aggregate(rows: Array<Record<string, unknown>>, field: string) {
    const result: Record<string, number> = {}
    for (const row of rows) {
      const key = String(row[field] ?? '未分类')
      result[key] = (result[key] ?? 0) + 1
    }
    return result
  }

  function sortedEntries(record: Record<string, number>) {
    return Object.entries(record).sort((a, b) => b[1] - a[1])
  }

  function fmtNum(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : value.toLocaleString('zh-CN')
  }

  function fmtDateTime(iso: string): string {
    return new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  }

  function errMsg(e: unknown): string {
    return e instanceof Error ? e.message : String(e)
  }

  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard?.writeText(text)
      return true
    } catch {
      return false
    }
  }

  // ---------- 工具目录（照搬旧站 src/lib/adminOps.ts 的 ADMIN_OPS_TOOLS，150 个） ----------

  const CATEGORIES: Array<{ id: OpsCategory | 'all' | 'favorites' | 'recent'; label: string }> = [
    { id: 'all', label: '全部' },
    { id: 'favorites', label: '收藏' },
    { id: 'recent', label: '最近使用' },
    { id: 'command', label: '今日指挥' },
    { id: 'members', label: '成员运营' },
    { id: 'content', label: '内容运营' },
    { id: 'review', label: '审核治理' },
    { id: 'comms', label: '沟通触达' },
    { id: 'exports', label: '报表导出' },
    { id: 'health', label: '系统健康' },
    { id: 'security', label: '安全权限' },
    { id: 'personal', label: '个人效率' },
    { id: 'class', label: '班级活动' }
  ]
  const categories = CATEGORIES
  const toolCategories = CATEGORIES.filter(
    (c): c is { id: OpsCategory; label: string } =>
      !['all', 'favorites', 'recent'].includes(c.id)
  )

  function categoryLabel(id: string): string {
    return CATEGORIES.find((item) => item.id === id)?.label ?? id
  }

  const t = (
    id: string, title: string, category: OpsCategory, description: string,
    action = id, keywords = ''
  ): OpsTool => ({ id, title, category, description, action, keywords })

  const TOOLS: OpsTool[] = [
    t('ops-refresh', '一键全量巡检', 'command', '重新读取成员、内容、审核、反馈、工单与系统计数。', 'refresh', '巡检 刷新 健康'),
    t('ops-priority', '待办优先级排序', 'command', '按数量、等待时间和风险把待办排成处理顺序。', 'priority', '待办 排序 紧急'),
    t('ops-overdue', '超时待办识别', 'command', '找出等待最久的举报、反馈、表白、歌声与申诉。', 'overdue', '超时 SLA 积压'),
    t('ops-daily-brief', '今日运营简报', 'command', '生成可直接复制的今日运营摘要。', 'dailyBrief', '日报 简报 汇总'),
    t('ops-handover', '管理员交接摘要', 'command', '生成交接说明，包含待办、风险和下一步。', 'handover', '交接 值班'),
    t('ops-checklist', '今日值班清单', 'command', '按当前积压生成可勾选的值班清单。', 'checklist', '清单 值班 todo'),
    t('ops-risk-list', '运营风险清单', 'command', '列出积压、异常增长、备份与安全风险。', 'riskList', '风险 异常'),
    t('ops-focus-three', '今日重点三件事', 'command', '从全部队列里挑出最值得先处理的三件事。', 'focusThree', '重点 优先'),
    t('ops-health-score', '后台健康分', 'command', '按待办、超时、内容活跃和系统状态计算健康分。', 'healthScore', '健康分 评分'),
    t('ops-anomaly', '异常突增检测', 'command', '比较今日与近 7 天平均，提示突增或骤降。', 'anomaly', '异常 突增 趋势'),
    t('ops-quiet-hours', '触达时段建议', 'command', '按当前时间给出公告、弹窗和邮件发送建议。', 'quietHours', '静默时段 发送时间'),
    t('ops-copy-daily', '复制日报文本', 'command', '生成适合发到聊天里的纯文本日报。', 'copyDaily', '复制 日报 分享'),
    t('member-join-rate', '成员加入率', 'members', '计算已加入成员占注册成员的比例。', 'metric:joinRate', '加入率 转化'),
    t('member-new-7d', '近 7 天新成员', 'members', '统计近 7 天注册人数。', 'metric:newMembers7d', '新成员 注册'),
    t('member-new-30d', '近 30 天新成员', 'members', '统计近 30 天注册人数。', 'metric:newMembers30d', '新成员 注册'),
    t('member-not-joined', '未加入成员名单', 'members', '列出尚未加入班级的成员显示名。', 'memberList:notJoined', '未加入 名单'),
    t('member-no-avatar', '无头像成员', 'members', '统计并列出没有头像的成员。', 'memberList:noAvatar', '头像 资料完整'),
    t('member-no-bio', '无简介成员', 'members', '统计并列出没有个人简介的成员。', 'memberList:noBio', '简介 资料完整'),
    t('member-no-real-name', '未填真实姓名', 'members', '统计并列出未填写真实姓名的成员。', 'memberList:noRealName', '真实姓名 资料'),
    t('member-profile-score', '资料完整度审计', 'members', '按头像、简介、真实姓名和加入状态计算完整度。', 'profileScore', '完整度 审计'),
    t('member-role-distribution', '角色分布', 'members', '统计普通成员、管理员与超级管理员数量。', 'roleDistribution', '角色 权限'),
    t('member-growth-rate', '成员增长速度', 'members', '比较近 7 天与近 30 天日均新增。', 'growthRate', '增长 趋势'),
    t('member-welcome-copy', '新成员欢迎文案', 'members', '生成可复制的新成员欢迎私信。', 'template:welcome', '欢迎 私信'),
    t('member-profile-reminder', '资料完善提醒文案', 'members', '生成提醒补头像和简介的文案。', 'template:profileReminder', '提醒 资料'),
    t('member-join-reminder', '未加入提醒文案', 'members', '生成提醒完成加入班级的文案。', 'template:joinReminder', '提醒 加入'),
    t('member-roster-csv', '成员汇总 CSV', 'members', '导出显示名、用户名、角色、加入状态和注册时间。', 'export:memberCsv', '导出 csv 名单'),
    t('member-roster-md', '成员汇总 Markdown', 'members', '导出适合存档的成员 Markdown 表格。', 'export:memberMd', '导出 markdown 名单'),
    t('member-random-pick', '随机抽一位成员', 'members', '从成员名单中随机抽取一位，适合活动点名。', 'randomMember', '随机 点名 抽奖'),
    t('content-posts-today', '今日动态', 'content', '统计今天新增的班级动态。', 'metric:postsToday', '动态 今日'),
    t('content-posts-7d', '近 7 天动态', 'content', '统计近 7 天新增动态。', 'metric:posts7d', '动态 趋势'),
    t('content-daily-today', '今日日常帖', 'content', '统计今天新增的日常帖子。', 'metric:dailyToday', '日常 今日'),
    t('content-comments-7d', '近 7 天评论', 'content', '统计近 7 天新增评论。', 'metric:comments7d', '评论 互动'),
    t('content-photos-7d', '近 7 天照片', 'content', '统计近 7 天新增相册照片。', 'metric:photos7d', '照片 相册'),
    t('content-featured', '精选动态数量', 'content', '统计当前精选动态数量。', 'metric:featuredPosts', '精选 推荐'),
    t('content-pinned', '置顶动态数量', 'content', '统计当前置顶动态数量。', 'metric:pinnedPosts', '置顶'),
    t('content-hidden', '隐藏动态数量', 'content', '统计被审核隐藏的动态数量。', 'metric:hiddenPosts', '隐藏 审核'),
    t('content-deleted', '已删除动态数量', 'content', '统计软删除动态数量，便于回收站治理。', 'metric:deletedPosts', '删除 回收站'),
    t('content-no-image-rate', '无图动态占比', 'content', '计算没有图片的动态占比。', 'noImageRate', '图片 占比'),
    t('content-activity-score', '内容活跃度评分', 'content', '综合动态、评论、照片和留言计算活跃度。', 'contentScore', '活跃度 评分'),
    t('content-gap', '内容缺口建议', 'content', '根据近 7 天结构指出最缺的内容类型。', 'contentGap', '缺口 建议'),
    t('content-topic-ideas', '班级选题灵感', 'content', '按星期和当前内容结构生成选题。', 'topicIdeas', '选题 灵感'),
    t('content-board-title', '公告标题生成', 'content', '根据输入主题生成多个公告标题。', 'boardTitles', '公告 标题'),
    t('content-event-copy', '活动文案生成', 'content', '根据输入主题生成活动介绍文案。', 'eventCopy', '活动 文案'),
    t('content-weekly-plan', '一周内容排期', 'content', '生成一周班级内容发布排期。', 'weeklyPlan', '排期 计划'),
    t('review-reports', '待处理举报', 'review', '统计待处理举报并给出处理入口。', 'metric:reportsPending', '举报 待处理'),
    t('review-appeals', '待处理申诉', 'review', '统计待处理申诉。', 'metric:appealsPending', '申诉 待处理'),
    t('review-feedback', '待处理反馈', 'review', '统计开放状态的成员反馈。', 'metric:feedbackOpen', '反馈 待处理'),
    t('review-hits', '敏感词命中未处理', 'review', '统计尚未处理的敏感词命中。', 'metric:moderationHits', '敏感词 命中'),
    t('review-love-age', '表白墙最久等待', 'review', '查看表白墙待审内容等待了多久。', 'oldest:love', '表白 等待'),
    t('review-song-age', '歌声墙最久等待', 'review', '查看歌声墙待审内容等待了多久。', 'oldest:song', '歌声 等待'),
    t('review-sla', '审核 SLA 估算', 'review', '按积压和等待时间估算审核健康程度。', 'reviewSla', 'SLA 时效'),
    t('review-report-reasons', '举报原因分类', 'review', '聚合最近举报的目标类型与原因关键词。', 'reportReasons', '举报 分类'),
    t('review-feedback-kinds', '反馈类型分类', 'review', '聚合反馈类型分布。', 'feedbackKinds', '反馈 分类'),
    t('review-approve-template', '审核通过回复模板', 'review', '生成温和的审核通过回复。', 'template:approve', '模板 通过'),
    t('review-reject-template', '审核驳回回复模板', 'review', '生成说明原因的审核驳回回复。', 'template:reject', '模板 驳回'),
    t('review-appeal-template', '申诉回复模板', 'review', '生成申诉处理回复模板。', 'template:appeal', '模板 申诉'),
    t('review-text-risk', '文本风险预检', 'review', '检查输入文本中的链接、联系方式和敏感表达。', 'textRisk', '文本 风险 敏感词'),
    t('review-contact-scan', '联系方式扫描', 'review', '识别输入文本中的手机号、QQ、微信和邮箱。', 'contactScan', '联系方式 隐私'),
    t('review-duplicate-lines', '重复文本检测', 'review', '找出输入文本中的重复行。', 'duplicateLines', '重复 检测'),
    t('review-oldest-queue', '最老待审定位', 'review', '找出全部队列里等待最久的一项。', 'oldestQueue', '最老 待审'),
    t('comms-announcement-check', '公告文案检查', 'comms', '检查公告长度、链接、行动指令和可读性。', 'copyCheck:announcement', '公告 检查'),
    t('comms-popup-check', '弹窗文案检查', 'comms', '检查弹窗是否过长、是否适合手机阅读。', 'copyCheck:popup', '弹窗 检查'),
    t('comms-email-subject', '邮件主题检查', 'comms', '检查邮件主题长度和吸引力。', 'copyCheck:email', '邮件 主题'),
    t('comms-notification-copy', '站内通知文案', 'comms', '根据输入主题生成站内通知。', 'template:notification', '通知 文案'),
    t('comms-maintenance-copy', '维护通知文案', 'comms', '生成维护开始与恢复通知。', 'template:maintenance', '维护 通知'),
    t('comms-update-copy', '更新通知文案', 'comms', '生成网站或 App 更新通知。', 'template:update', '更新 通知'),
    t('comms-event-reminder', '活动提醒文案', 'comms', '生成活动开始前提醒。', 'template:eventReminder', '活动 提醒'),
    t('comms-review-result', '审核结果通知', 'comms', '生成审核结果通知文案。', 'template:reviewResult', '审核 通知'),
    t('comms-reading-time', '文案阅读时长', 'comms', '估算输入文案的阅读时间。', 'readingTime', '阅读时长 字数'),
    t('comms-variable-preview', '模板变量预览', 'comms', '把 {name}、{date} 等变量替换成示例值。', 'variablePreview', '变量 模板 预览'),
    t('comms-link-extract', '链接提取与检查', 'comms', '提取文案中的链接并提示风险域名。', 'linkExtract', '链接 检查'),
    t('comms-channel-convert', '多渠道文案转换', 'comms', '把同一主题转换成公告、私信和邮件版本。', 'channelConvert', '多渠道 转换'),
    t('export-snapshot-json', '运营快照 JSON', 'exports', '导出完整运营快照 JSON。', 'export:snapshotJson', '导出 json 快照'),
    t('export-snapshot-csv', '运营快照 CSV', 'exports', '导出指标名称与数值 CSV。', 'export:snapshotCsv', '导出 csv 快照'),
    t('export-snapshot-md', '运营快照 Markdown', 'exports', '导出运营快照 Markdown 报告。', 'export:snapshotMd', '导出 markdown 报告'),
    t('export-todo-csv', '待办清单 CSV', 'exports', '导出各队列待办数量和优先级。', 'export:todoCsv', '导出 待办 csv'),
    t('export-content-csv', '内容统计 CSV', 'exports', '导出内容总量与近 7 天增量。', 'export:contentCsv', '导出 内容 csv'),
    t('export-member-summary-csv', '成员汇总指标 CSV', 'exports', '导出成员结构与完整度指标。', 'export:memberSummaryCsv', '导出 成员 csv'),
    t('export-review-csv', '审核汇总 CSV', 'exports', '导出审核队列与等待时间。', 'export:reviewCsv', '导出 审核 csv'),
    t('export-diagnostic-json', '系统诊断 JSON', 'exports', '导出浏览器、网络、时区和后台状态诊断。', 'export:diagnosticJson', '导出 诊断 json'),
    t('export-handover-md', '交接报告 Markdown', 'exports', '导出管理员交接报告。', 'export:handoverMd', '导出 交接 markdown'),
    t('export-daily-md', '日报 Markdown', 'exports', '导出今日运营日报。', 'export:dailyMd', '导出 日报 markdown'),
    t('export-weekly-template', '周报生成', 'exports', '按当前数据生成周报草稿。', 'weeklyReport', '周报 报告'),
    t('export-monthly-template', '月报生成', 'exports', '按当前数据生成月报草稿。', 'monthlyReport', '月报 报告'),
    t('health-main', '主站可达性', 'health', '检测 qianzhi.pw 在当前浏览器中的可达性与耗时。', 'probe:main', '主站 探活'),
    t('health-admin', '后台可达性', 'health', '检测 admin.qianzhi.pw 可达性与耗时。', 'probe:admin', '后台 探活'),
    t('health-music', '音乐站可达性', 'health', '检测 music.qianzhi.pw 可达性与耗时。', 'probe:music', '音乐站 探活'),
    t('health-cards', '贺卡站可达性', 'health', '检测 cards.qianzhi.pw 可达性与耗时。', 'probe:cards', '贺卡站 探活'),
    t('health-love', '情侣问答站可达性', 'health', '检测 love.qianzhi.pw 可达性与耗时。', 'probe:love', '问答站 探活'),
    t('health-db-latency', '数据库延迟', 'health', '用一次轻量查询测量数据库响应时间。', 'dbLatency', '数据库 延迟'),
    t('health-session', '当前会话状态', 'health', '查看登录会话是否存在及过期时间。', 'sessionStatus', '会话 登录'),
    t('health-role', '角色权限自检', 'health', '确认当前管理员角色与可见功能范围。', 'roleCheck', '角色 权限'),
    t('health-browser', '浏览器兼容检查', 'health', '检查触控、剪贴板、全屏和存储能力。', 'browserCheck', '浏览器 兼容'),
    t('health-network', '网络状态检查', 'health', '查看在线状态、网络类型和估算速度。', 'networkCheck', '网络 状态'),
    t('health-storage', '本地缓存用量', 'health', '估算后台本地偏好与缓存占用。', 'storageUsage', '缓存 存储'),
    t('health-sw', 'Service Worker 状态', 'health', '查看离线缓存控制状态。', 'serviceWorker', 'sw 离线 缓存'),
    t('health-timezone', '时区与时钟校准', 'health', '核对设备时区与 Asia/Shanghai 时间。', 'timezoneCheck', '时区 时间'),
    t('health-viewport', '屏幕与触控适配', 'health', '查看视口、像素比和触控点数量。', 'viewportCheck', '屏幕 触控 手机'),
    t('security-super-list', '超级管理员功能清单', 'security', '列出仅超级管理员可见的后台功能。', 'superFeatureList', '超管 权限 清单'),
    t('security-admin-list', '内容管理员功能清单', 'security', '列出普通内容管理员可见的后台功能。', 'adminFeatureList', '管理员 权限 清单'),
    t('security-sensitive-actions', '敏感操作清单', 'security', '列出删号、改角色、导出等高风险操作。', 'sensitiveActions', '敏感操作 风险'),
    t('security-password-strength', '密码强度检查', 'security', '在本地检查输入密码强度，不保存、不发送。', 'passwordStrength', '密码 强度'),
    t('security-phishing-link', '钓鱼链接检查', 'security', '检查输入链接的域名、协议和混淆字符。', 'phishingCheck', '钓鱼 链接 安全'),
    t('security-url-parse', 'URL 解析器', 'security', '拆解链接的协议、域名、路径和参数。', 'urlParse', 'url 解析'),
    t('security-login-checklist', '登录安全清单', 'security', '生成管理员登录安全自查清单。', 'loginChecklist', '登录 安全 清单'),
    t('security-release-checklist', '发布前安全清单', 'security', '生成上线前权限、备份和回滚检查清单。', 'releaseChecklist', '发布 安全 清单'),
    t('security-backup-checklist', '备份恢复清单', 'security', '生成备份核验与恢复演练清单。', 'backupChecklist', '备份 恢复 清单'),
    t('security-audit-summary', '最近审计摘要', 'security', '聚合最近管理员操作类型。', 'auditSummary', '审计 日志'),
    t('security-high-risk-count', '高风险操作统计', 'security', '统计最近审计中的高风险动作。', 'highRiskAudit', '高风险 审计'),
    t('security-privacy-mask', '隐私遮罩模式', 'security', '一键模糊后台中的邮箱、电话和联系方式。', 'privacyMask', '隐私 遮罩 截图'),
    t('personal-density-compact', '紧凑密度', 'personal', '让后台列表和卡片更紧凑。', 'pref:density-compact', '密度 紧凑'),
    t('personal-density-comfort', '舒适密度', 'personal', '恢复更宽松的后台间距。', 'pref:density-comfort', '密度 舒适'),
    t('personal-large-text', '大字号模式', 'personal', '放大后台主要文字。', 'pref:large-text', '字号 大字'),
    t('personal-high-contrast', '高对比模式', 'personal', '提高后台文字和边框对比度。', 'pref:high-contrast', '对比度 无障碍'),
    t('personal-reduce-motion', '柔和动效', 'personal', '减少后台动画幅度，保留操作反馈。', 'pref:reduce-motion', '动效 减少动画'),
    t('personal-full-motion', '完整动效', 'personal', '恢复后台完整动效。', 'pref:full-motion', '动效 动画'),
    t('personal-focus-mode', '专注处理模式', 'personal', '弱化导航和无关区域，专注当前页面。', 'pref:focus-mode', '专注 模式'),
    t('personal-reset-prefs', '重置后台偏好', 'personal', '清除密度、字号、对比度和动效偏好。', 'pref:reset', '重置 偏好'),
    t('personal-shortcuts', '快捷键清单', 'personal', '查看后台键盘快捷键。', 'shortcuts', '快捷键 键盘'),
    t('personal-fullscreen', '全屏后台', 'personal', '进入或退出浏览器全屏。', 'fullscreen', '全屏'),
    t('personal-back-top', '回到页面顶部', 'personal', '快速滚动回当前后台页顶部。', 'backTop', '回到顶部 滚动'),
    t('personal-print-report', '打印当前报告', 'personal', '打开浏览器打印，适合保存 PDF。', 'printReport', '打印 pdf'),
    t('class-random-groups', '随机分组', 'class', '把名单输入框中的姓名随机分成小组。', 'randomGroups', '分组 随机'),
    t('class-random-call', '随机点名', 'class', '从名单中随机抽取一位同学。', 'randomCall', '点名 随机'),
    t('class-lottery', '抽奖器', 'class', '从名单中随机抽取中奖者。', 'lottery', '抽奖 随机'),
    t('class-countdown', '倒计时计算', 'class', '计算到输入日期还有多少天。', 'countdown', '日期差 计算'),
    t('class-date-diff', '日期差计算', 'class', '计算两个日期之间相隔天数。', 'dateDiff', '日期差 计算'),
    t('class-checkin-code', '活动签到码生成', 'class', '生成适合活动现场公布的签到码。', 'checkinCode', '签到码 活动'),
    t('class-vote-stats', '投票结果统计', 'class', '统计每行一个选项的票数和占比。', 'voteStats', '投票 统计'),
    t('class-dedupe-names', '报名名单去重', 'class', '去除名单中的重复姓名并保留顺序。', 'dedupeNames', '名单 去重'),
    t('class-sort-names', '名单排序', 'class', '按中文拼音顺序整理名单。', 'sortNames', '名单 排序'),
    t('class-seat-plan', '座位随机排布', 'class', '把名单随机排成座位表。', 'seatPlan', '座位 随机'),
    t('class-anniversary', '纪念日计算', 'class', '计算班级纪念日已经过去多少天。', 'anniversary', '纪念日 日期'),
    t('class-slogan', '班级口号生成', 'class', '根据输入关键词生成班级口号。', 'slogan', '口号 班级'),
    t('practical-urgent', '处理最紧急待办', 'command', '按风险分找出最该先处理的队列并一键直达。', 'practical:urgent', '紧急 直达 待办'),
    t('practical-today-plan', '今日处理计划', 'command', '按待办和活跃数据生成今天的处理顺序。', 'practical:todayPlan', '计划 今日 顺序'),
    t('practical-incomplete', '复制未完善资料名单', 'members', '列出缺头像、简介或真实姓名的成员并复制名单。', 'practical:incomplete', '未完善 名单 复制'),
    t('practical-not-joined', '复制未加入名单', 'members', '列出尚未加入班级的成员并复制名单。', 'practical:notJoined', '未加入 名单 复制'),
    t('practical-usernames', '复制全部用户名', 'members', '一键复制全部成员用户名，每行一个。', 'practical:usernames', '用户名 复制 名单'),
    t('practical-invite-check', '邀请码库存检查', 'members', '看启用中邀请码和新成员增速，提示是否要补码。', 'practical:inviteCheck', '邀请码 库存'),
    t('practical-announcement', '生成今日公告草稿', 'comms', '结合今日数据和输入主题生成可复制公告。', 'practical:announcement', '公告 草稿 文案'),
    t('practical-nudge', '生成催办文案', 'comms', '按未完善人数生成礼貌的催完善资料文案。', 'practical:nudge', '催办 提醒 文案'),
    t('practical-links', '复制入口链接包', 'comms', '一键复制主站、后台、音乐、贺卡等入口纯文本链接。', 'practical:links', '链接 复制 入口'),
    t('practical-export-members', '下载成员名单 CSV', 'exports', '直接下载成员名单，不含邮箱和电话。', 'practical:exportMembers', '下载 csv 成员'),
    t('practical-export-queues', '下载待办清单', 'exports', '把各队列数量和等待时间下载成 Markdown。', 'practical:exportQueues', '下载 待办 markdown'),
    t('practical-site-check', '站点入口巡检', 'health', '逐个探测主站、后台、音乐、贺卡、问答入口是否可达。', 'practical:siteCheck', '巡检 入口 可达'),
    t('practical-content-advice', '内容活跃建议', 'content', '按近 7 天动态、评论、照片给出补内容建议。', 'practical:contentAdvice', '活跃 建议 内容'),
    t('practical-config-export', '备份后台个人配置', 'personal', '下载收藏、最近、视图、待办和显示偏好 JSON。', 'practical:configExport', '备份 配置 导出'),
    t('practical-config-import', '恢复后台个人配置', 'personal', '把备份 JSON 粘贴到文案输入框后运行即可恢复。', 'practical:configImport', '恢复 配置 导入'),
    t('practical-clear-local', '清理指挥台本地记录', 'personal', '清收藏、最近、视图和个人待办，需输入确认词。', 'practical:clearLocal', '清理 本地 记录')
  ]

  const PRACTICAL_IDS = [
    'practical-urgent', 'practical-incomplete', 'practical-not-joined', 'practical-export-members',
    'practical-export-queues', 'practical-site-check', 'practical-announcement', 'practical-links',
    'practical-config-export', 'practical-invite-check'
  ]
  const practicalTools = PRACTICAL_IDS
    .map((id) => TOOLS.find((item) => item.id === id))
    .filter((item): item is OpsTool => Boolean(item))

  // ---------- 状态 ----------

  const snapshot = ref<Snapshot | null>(null)
  const loading = ref(true)
  const busyTool = ref('')
  const query = ref('')
  const category = ref<string>('all')
  const paletteOpen = ref(false)
  const paletteQuery = ref('')
  const paletteIndex = ref(0)
  const result = ref<Result>({
    title: '运营指挥台已就绪',
    body: '这里把分散在 38 个后台页签里的状态汇成一个工作面。先看健康分和待办优先级，再从下方 150 个工具里搜索、收藏和执行。所有导出都在浏览器本地生成；成员导出不包含邮箱和电话。'
  })
  const inputText = ref('')
  const namesText = ref('')
  const dateA = ref(new Date().toISOString().slice(0, 10))
  const dateB = ref(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10))
  const favorites = ref<string[]>(loadJson('qznb-admin-ops-favorites', []))
  const recent = ref<string[]>(loadJson('qznb-admin-ops-recent', []))
  const savedViews = ref<SavedView[]>(loadJson('qznb-admin-ops-views', []))
  const viewName = ref('')
  const todos = ref<PersonalTodo[]>(loadJson('qznb-admin-personal-todos', []))
  const todoText = ref('')
  const viewPrefs = ref<ViewPrefs>(loadJson('qznb-admin-ops-view-prefs', {
    density: 'comfort', largeText: false, highContrast: false,
    reduceMotion: false, focusMode: false, privacyMask: false
  }))
  const myRole = ref<string | null>(null)
  const searchInput = ref<{ focus?: () => void } | null>(null)
  const paletteInput = ref<{ focus?: () => void } | null>(null)
  const resultRef = ref<HTMLElement | null>(null)

  watch(favorites, (v) => saveJson('qznb-admin-ops-favorites', v), { deep: true })
  watch(recent, (v) => saveJson('qznb-admin-ops-recent', v), { deep: true })
  watch(savedViews, (v) => saveJson('qznb-admin-ops-views', v), { deep: true })
  watch(todos, (v) => saveJson('qznb-admin-personal-todos', v), { deep: true })
  watch(viewPrefs, (v) => saveJson('qznb-admin-ops-view-prefs', v), { deep: true })
  watch(paletteQuery, () => { paletteIndex.value = 0 })

  // 隐私遮罩开启时，把结果文本里的邮箱、手机号、QQ 号模糊成 ••••（旧站是 CSS 模糊同类文字）。
  const displayResultBody = computed(() => {
    const body = result.value.body
    if (!viewPrefs.value.privacyMask) return body
    return body
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '••••@••••')
      .replace(/1[3-9]\d{9}/g, '•••••••••••')
      .replace(/(QQ|qq|企鹅)\s*[:：]?\s*\d{5,12}/g, '$1 ••••')
  })

  // ---------- 快照：37 个计数 + 9 条最久等待 + 成员/举报/反馈/审计聚合 ----------

  async function loadSnapshot(announce = false): Promise<Snapshot | null> {
    loading.value = true
    const today = shanghaiDayStart()
    const since7 = new Date(Date.now() - 7 * 86400000).toISOString()
    const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
    const since24 = new Date(Date.now() - 24 * 3600000).toISOString()
    const now = new Date().toISOString()

    const count = async (table: string, build?: (q: any) => any): Promise<number> => {
      let request: any = (supabase as any).from(table).select('id', { count: 'exact', head: true })
      if (build) request = build(request)
      const { count: value, error } = await request
      if (error) throw error
      return value ?? 0
    }
    const definitions: Array<[string, () => Promise<number>]> = [
      ['members', () => count('profiles')],
      ['joined', () => count('profiles', (q) => q.eq('joined', true))],
      ['admins', () => count('profiles', (q) => q.in('role', ['admin', 'super_admin']))],
      ['superAdmins', () => count('profiles', (q) => q.eq('role', 'super_admin'))],
      ['newMembers7d', () => count('profiles', (q) => q.gte('created_at', since7))],
      ['newMembers30d', () => count('profiles', (q) => q.gte('created_at', since30))],
      ['noAvatar', () => count('profiles', (q) => q.is('avatar_path', null))],
      ['noBio', () => count('profiles', (q) => q.or('bio.is.null,bio.eq.'))],
      ['noRealName', () => count('profiles', (q) => q.or('real_name.is.null,real_name.eq.'))],
      ['posts', () => count('posts', (q) => q.eq('section', 'feed').is('deleted_at', null))],
      ['postsToday', () => count('posts', (q) => q.eq('section', 'feed').is('deleted_at', null).gte('created_at', today))],
      ['posts7d', () => count('posts', (q) => q.eq('section', 'feed').is('deleted_at', null).gte('created_at', since7))],
      ['dailyPosts', () => count('posts', (q) => q.eq('section', 'daily').is('deleted_at', null))],
      ['dailyToday', () => count('posts', (q) => q.eq('section', 'daily').is('deleted_at', null).gte('created_at', today))],
      ['comments', () => count('comments', (q) => q.is('deleted_at', null))],
      ['comments7d', () => count('comments', (q) => q.is('deleted_at', null).gte('created_at', since7))],
      ['photos', () => count('album_photos', (q) => q.is('deleted_at', null))],
      ['photos7d', () => count('album_photos', (q) => q.is('deleted_at', null).gte('created_at', since7))],
      ['boardMessages', () => count('board_messages', (q) => q.is('deleted_at', null))],
      ['featuredPosts', () => count('posts', (q) => q.eq('is_featured', true).is('deleted_at', null))],
      ['pinnedPosts', () => count('posts', (q) => q.not('pinned_at', 'is', null).is('deleted_at', null))],
      ['hiddenPosts', () => count('posts', (q) => q.eq('moderation_status', 'hidden'))],
      ['deletedPosts', () => count('posts', (q) => q.not('deleted_at', 'is', null))],
      ['noImagePosts', () => count('posts', (q) => q.eq('section', 'feed').is('deleted_at', null).is('image_url', null))],
      ['reportsPending', () => count('reports', (q) => q.eq('status', 'pending'))],
      ['appealsPending', () => count('appeals', (q) => q.eq('status', 'pending'))],
      ['feedbackOpen', () => count('feedbacks', (q) => q.in('status', ['open', 'in_progress']))],
      ['lovePending', () => count('love_wall_posts', (q) => q.eq('status', 'pending'))],
      ['songPending', () => count('song_posts', (q) => q.eq('status', 'pending'))],
      ['gamePending', () => count('game_profiles', (q) => q.eq('status', 'pending'))],
      ['moderationHits', () => count('moderation_hits', (q) => q.is('resolved_at', null))],
      ['workOrdersAwaiting', () => count('zhi_work_orders', (q) => q.eq('status', 'awaiting_confirm'))],
      ['workOrdersActive', () => count('zhi_work_orders', (q) => q.in('status', ['confirmed', 'in_progress']))],
      ['recruitPending', () => count('recruit_applications', (q) => q.eq('status', 'pending'))],
      ['eventsUpcoming', () => count('events', (q) => q.gte('event_at', now))],
      ['inviteActive', () => count('invite_codes', (q) => q.eq('active', true))],
      ['musicDownloads7d', () => count('music_download_logs', (q) => q.gte('created_at', since7))],
      ['notificationsUnread', () => count('notifications', (q) => q.eq('is_read', false))],
      ['audit24h', () => count('admin_audit_logs', (q) => q.gte('created_at', since24))]
    ]
    const oldest = async (table: string, build: (q: any) => any): Promise<string | null> => {
      let request: any = (supabase as any).from(table).select('created_at').order('created_at', { ascending: true }).limit(1)
      request = build(request)
      const { data, error } = await request.maybeSingle()
      if (error) throw error
      return (data as { created_at?: string } | null)?.created_at ?? null
    }
    const oldestDefinitions: Array<[string, () => Promise<string | null>]> = [
      ['reports', () => oldest('reports', (q) => q.eq('status', 'pending'))],
      ['appeals', () => oldest('appeals', (q) => q.eq('status', 'pending'))],
      ['feedback', () => oldest('feedbacks', (q) => q.in('status', ['open', 'in_progress']))],
      ['love', () => oldest('love_wall_posts', (q) => q.eq('status', 'pending'))],
      ['song', () => oldest('song_posts', (q) => q.eq('status', 'pending'))],
      ['game', () => oldest('game_profiles', (q) => q.eq('status', 'pending'))],
      ['hits', () => oldest('moderation_hits', (q) => q.is('resolved_at', null))],
      ['workOrders', () => oldest('zhi_work_orders', (q) => q.eq('status', 'awaiting_confirm'))],
      ['recruit', () => oldest('recruit_applications', (q) => q.eq('status', 'pending'))]
    ]
    const settleQuery = async (request: PromiseLike<any>) => {
      try { return await request } catch (error) { return { data: null, error } }
    }
    const [metricResults, oldestResults, membersResult, reportsResult, feedbackResult, auditResult] =
      await Promise.all([
        Promise.allSettled(definitions.map(([, run]) => run())),
        Promise.allSettled(oldestDefinitions.map(([, run]) => run())),
        settleQuery(supabase.from('profiles')
          .select('display_name, username, role, joined, created_at, avatar_path, bio, real_name')
          .order('created_at', { ascending: true }).limit(500)),
        settleQuery(supabase.from('reports').select('target_type, status, created_at').order('created_at', { ascending: false }).limit(200)),
        settleQuery(supabase.from('feedbacks').select('kind, status, created_at').order('created_at', { ascending: false }).limit(200)),
        settleQuery(supabase.from('admin_audit_logs').select('action, created_at').order('created_at', { ascending: false }).limit(200))
      ])

    const errors: string[] = []
    const metrics: Record<string, number | null> = {}
    definitions.forEach(([key], index) => {
      const item = metricResults[index]
      if (item.status === 'fulfilled') metrics[key] = item.value
      else {
        metrics[key] = null
        errors.push(`${METRIC_LABELS[key] ?? key}读取失败`)
      }
    })
    const oldestMap: Record<string, string | null> = {}
    oldestDefinitions.forEach(([key], index) => {
      const item = oldestResults[index]
      oldestMap[key] = item.status === 'fulfilled' ? item.value : null
    })
    if (membersResult.error) errors.push('成员名单读取失败')
    if (reportsResult.error) errors.push('举报分类读取失败')
    if (feedbackResult.error) errors.push('反馈分类读取失败')
    if (auditResult.error) errors.push('审计摘要读取失败')

    const next: Snapshot = {
      loadedAt: new Date().toISOString(),
      metrics,
      oldest: oldestMap,
      members: ((membersResult.data ?? []) as Member[]),
      reportTargets: aggregate((reportsResult.data ?? []) as Array<Record<string, unknown>>, 'target_type'),
      feedbackKinds: aggregate((feedbackResult.data ?? []) as Array<Record<string, unknown>>, 'kind'),
      auditActions: aggregate((auditResult.data ?? []) as Array<Record<string, unknown>>, 'action'),
      errors
    }
    snapshot.value = next
    loading.value = false
    if (announce) {
      ElMessage[errors.length ? 'warning' : 'success'](
        errors.length ? `巡检完成，${errors.length} 项未能读取，已在指挥台标明。` : '全量巡检完成，运营数据已刷新。'
      )
    }
    return next
  }

  // ---------- 健康分 / 队列 / 简报 ----------

  function metric(data: Snapshot | null, key: string): number | null {
    return data?.metrics[key] ?? null
  }

  interface QueueRow {
    key: string
    oldest: string
    label: string
    tab: string
    weight: number
    count: number
    oldestAt: string | null
    ageHours: number
    score: number
  }

  function queueRows(data: Snapshot): QueueRow[] {
    return QUEUES.map((queue) => {
      const count = metric(data, queue.key) ?? 0
      const oldestAt = data.oldest[queue.oldest]
      const ageHours = oldestAt ? Math.max(0, (Date.now() - new Date(oldestAt).getTime()) / 3600000) : 0
      return {
        ...queue,
        count,
        oldestAt,
        ageHours,
        score: count * queue.weight + Math.min(40, ageHours / 6)
      }
    }).sort((a, b) => b.score - a.score)
  }

  function healthScore(data: Snapshot): number {
    const queues = queueRows(data)
    const totalPending = queues.reduce((sum, row) => sum + row.count, 0)
    const overdue = queues.filter((row) => row.count > 0 && row.ageHours >= 24).length
    const activity = (metric(data, 'posts7d') ?? 0) + (metric(data, 'comments7d') ?? 0) + (metric(data, 'photos7d') ?? 0)
    let score = 100 - Math.min(35, totalPending * 2) - overdue * 7 - data.errors.length * 3
    if (activity === 0) score -= 8
    if ((metric(data, 'hiddenPosts') ?? 0) > 10) score -= 5
    return Math.max(0, Math.min(100, Math.round(score)))
  }

  function brief(data: Snapshot, mode: 'daily' | 'handover' | 'weekly' | 'monthly' = 'daily'): string {
    const queues = queueRows(data).filter((row) => row.count > 0)
    const title = mode === 'handover' ? '管理员交接摘要' : mode === 'weekly' ? 'Class Memory 周报' : mode === 'monthly' ? 'Class Memory 月报' : 'Class Memory 今日运营简报'
    return [
      `# ${title}`,
      `生成时间：${fmtDateTime(data.loadedAt)}`,
      `后台健康分：${healthScore(data)} / 100`,
      '',
      '## 核心数据',
      `- 注册成员：${metric(data, 'members') ?? '未读取'}，已加入：${metric(data, 'joined') ?? '未读取'}`,
      `- 近 7 天新成员：${metric(data, 'newMembers7d') ?? '未读取'}，近 30 天：${metric(data, 'newMembers30d') ?? '未读取'}`,
      `- 今日动态：${metric(data, 'postsToday') ?? '未读取'}，近 7 天动态：${metric(data, 'posts7d') ?? '未读取'}`,
      `- 近 7 天评论：${metric(data, 'comments7d') ?? '未读取'}，近 7 天照片：${metric(data, 'photos7d') ?? '未读取'}`,
      '',
      '## 待处理',
      ...(queues.length ? queues.map((row) => `- ${row.label}：${row.count} 项，最久等待 ${ageLabel(row.oldestAt)}`) : ['- 当前没有积压队列']),
      '',
      '## 下一步',
      ...(queues.length ? queues.slice(0, 3).map((row, index) => `${index + 1}. 先处理${row.label}（${row.count} 项）`) : ['1. 保持巡检，关注新成员和内容活跃']),
      data.errors.length ? `\n注意：${data.errors.join('、')}。` : ''
    ].filter(Boolean).join('\n')
  }

  const score = computed(() => (snapshot.value ? healthScore(snapshot.value) : 0))
  const queueRowsSorted = computed(() => (snapshot.value ? queueRows(snapshot.value) : []))
  const totalPending = computed(() =>
    queueRowsSorted.value.reduce((sum, row) => sum + row.count, 0))

  const aggregates = computed(() => {
    if (!snapshot.value) return []
    const build = (title: string, record: Record<string, number>, color: string) => {
      const rows = sortedEntries(record).slice(0, 8).map(([key, value]) => ({ key, value }))
      return { title, rows, max: Math.max(1, ...rows.map((r) => r.value)), color }
    }
    return [
      build('举报目标类型', snapshot.value.reportTargets, '#5b8def'),
      build('反馈类型', snapshot.value.feedbackKinds, '#e8a33d'),
      build('最近审计操作', snapshot.value.auditActions, '#67c23a')
    ]
  })

  // ---------- 工具筛选 / 收藏 / 视图 / 待办 ----------

  const filteredTools = computed(() => {
    const text = query.value.trim().toLocaleLowerCase()
    return TOOLS.filter((tool) => {
      if (category.value === 'favorites' && !favorites.value.includes(tool.id)) return false
      if (category.value === 'recent' && !recent.value.includes(tool.id)) return false
      if (!['all', 'favorites', 'recent'].includes(category.value) && tool.category !== category.value) return false
      if (!text) return true
      return `${tool.title} ${tool.description} ${tool.keywords} ${tool.category}`.toLocaleLowerCase().includes(text)
    }).sort((a, b) => {
      if (category.value !== 'recent') return 0
      return recent.value.indexOf(a.id) - recent.value.indexOf(b.id)
    })
  })

  function toolsOf(catId: OpsCategory): OpsTool[] {
    return TOOLS.filter((tool) => tool.category === catId)
  }

  function toggleFavorite(id: string): void {
    favorites.value = favorites.value.includes(id)
      ? favorites.value.filter((item) => item !== id)
      : [id, ...favorites.value]
  }

  function focusSearch(): void {
    searchInput.value?.focus?.()
  }

  function addTodo(): void {
    const text = todoText.value.trim()
    if (!text) return
    todos.value = [{ id: `${Date.now()}`, text, done: false }, ...todos.value]
    todoText.value = ''
  }

  function toggleTodo(id: string): void {
    todos.value = todos.value.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
  }

  function removeTodo(id: string): void {
    todos.value = todos.value.filter((item) => item.id !== id)
  }

  function saveView(): void {
    const name = viewName.value.trim()
    if (!name) return
    savedViews.value = [
      { name, query: query.value, category: category.value },
      ...savedViews.value.filter((view) => view.name !== name)
    ].slice(0, 12)
    viewName.value = ''
    ElMessage.success('工具视图已保存到当前浏览器。')
  }

  function applyView(view: SavedView): void {
    query.value = view.query
    category.value = view.category
  }

  function removeView(name: string): void {
    savedViews.value = savedViews.value.filter((view) => view.name !== name)
  }

  function showResult(next: Result): void {
    result.value = next
    window.setTimeout(() => resultRef.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30)
  }

  async function copyResult(): Promise<void> {
    const ok = await copyText(`${result.value.title}\n\n${displayResultBody.value}`)
    ElMessage[ok ? 'success' : 'error'](ok ? '结果已复制。' : '复制失败，请长按结果文本手动复制。')
  }

  function downloadResult(): void {
    downloadText(
      `admin-ops-result-${new Date().toISOString().slice(0, 10)}.md`,
      `# ${result.value.title}\n\n${result.value.body}`,
      'text/markdown;charset=utf-8'
    )
  }

  // ---------- 命令面板（子串匹配；旧站的拼音首字母模糊匹配无现成库，见回报降级项） ----------

  const paletteTools = computed(() => {
    const text = paletteQuery.value.trim().toLocaleLowerCase()
    if (!text) return TOOLS.slice(0, 8)
    return TOOLS.filter((tool) =>
      `${tool.title} ${tool.description} ${tool.keywords} ${categoryLabel(tool.category)}`
        .toLocaleLowerCase().includes(text)
    ).slice(0, 8)
  })

  function openPalette(): void {
    paletteQuery.value = ''
    paletteIndex.value = 0
    paletteOpen.value = true
    window.setTimeout(() => paletteInput.value?.focus?.(), 50)
  }

  function closePalette(): void {
    paletteOpen.value = false
  }

  function runPaletteTool(tool: OpsTool): void {
    paletteOpen.value = false
    paletteQuery.value = ''
    recent.value = [tool.id, ...recent.value.filter((id) => id !== tool.id)].slice(0, 20)
    void runTool(tool)
  }

  function handlePaletteKeyDown(event: Event | KeyboardEvent): void {
    if (!(event instanceof KeyboardEvent)) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      paletteIndex.value = Math.min(paletteIndex.value + 1, Math.max(0, paletteTools.value.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      paletteIndex.value = Math.max(paletteIndex.value - 1, 0)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const tool = paletteTools.value[paletteIndex.value]
      if (tool) runPaletteTool(tool)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closePalette()
    }
  }

  function onGlobalKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      openPalette()
    } else if (event.key === '/' && !paletteOpen.value) {
      event.preventDefault()
      openPalette()
    }
  }

// ---------- 工具执行器（分支口径与旧站 runTool 一一对应） ----------

function goIfRouted(tab: string | undefined): string | undefined {
return tab && routeOf(tab)? tab: undefined
}

async function runToolById(id: string): Promise<void> {
const tool = TOOLS.find((item) => item.id === id)
if (tool) await runTool(tool)
}

async function runTool(tool: OpsTool): Promise<void> {
busyTool.value = tool.id
recent.value = [tool.id,...recent.value.filter((id) => id!== tool.id)].slice(0, 20)
try {
const action = tool.action
const topic = inputText.value.trim() || '班级活动'
const names = dedupeLines(namesText.value)

if (action === 'refresh') {
const data = await loadSnapshot(true)
if (data) showResult({ title: tool.title, body: brief(data)})
return
}
if (action.startsWith('pref:')) {
const key = action.slice(5)
const next = {...viewPrefs.value}
if (key === 'density-compact') next.density = 'compact'
if (key === 'density-comfort') next.density = 'comfort'
if (key === 'large-text') next.largeText =!next.largeText
if (key === 'high-contrast') next.highContrast =!next.highContrast
if (key === 'reduce-motion') next.reduceMotion = true
if (key === 'full-motion') next.reduceMotion = false
if (key === 'focus-mode') next.focusMode =!next.focusMode
if (key === 'reset') {
next.density = 'comfort'
next.largeText = false
next.highContrast = false
next.reduceMotion = false
next.focusMode = false
next.privacyMask = false
}
viewPrefs.value = next
showResult({
title: tool.title,
body: `已应用到本页显示（新后台暂无全局偏好通道，旧站是改整个后台，这里只改运营指挥台这一页），并保存在当前浏览器。\n\n密度：${next.density === 'compact'? '紧凑': '舒适'}\n大字号：${next.largeText? '开': '关'}\n高对比：${next.highContrast? '开': '关'}\n柔和动效：${next.reduceMotion? '开': '关'}\n专注模式：${next.focusMode? '开': '关'}`
})
return
}
if (action === 'privacyMask') {
viewPrefs.value = {...viewPrefs.value, privacyMask:!viewPrefs.value.privacyMask}
const on = viewPrefs.value.privacyMask
showResult({
title: tool.title,
body: on
? '隐私遮罩已开启：本页执行结果里的邮箱、手机号、QQ 号会被模糊，适合截图和旁人围观时使用。再次运行此工具可关闭。\n注意：旧站是改整个后台的遮罩，新后台暂无全局通道，这里只遮本页结果文本。'
: '隐私遮罩已关闭。'
})
return
}
if (action === 'fullscreen') {
if (document.fullscreenElement) await document.exitFullscreen()
else await document.documentElement.requestFullscreen()
showResult({ title: tool.title, body: document.fullscreenElement? '已进入全屏后台。': '已退出全屏。'})
return
}
if (action === 'backTop') {
window.scrollTo({ top: 0, behavior: 'smooth'})
showResult({ title: tool.title, body: '已回到当前后台页顶部。'})
return
}
if (action === 'printReport') {
showResult({ title: tool.title, body: '已打开浏览器打印窗口，可选择保存为 PDF。打印前建议先运行“今日运营简报”或导出 Markdown。'})
window.setTimeout(() => window.print(), 150)
return
}
if (action === 'shortcuts') {
showResult({
title: tool.title,
body: 'Ctrl / Command + K 或 /：打开命令面板，可搜功能、关键词和具体记录\n上下键：在命令面板里选择 · Enter：运行 · Esc：关闭命令面板\n在指挥台搜索框输入关键词：筛选 150 个工具\n\n注意：旧站的 g 后接字母快速跳页、Alt + 1–8 打开常用功能是旧后台外壳的全局快捷键，新后台外壳暂无这套快捷键，本页不提供。'
})
return
}

const localOnly = action.startsWith('template:') || action.startsWith('copyCheck:') ||
['practical:links', 'practical:configExport', 'practical:configImport', 'practical:clearLocal'].includes(action) ||
[
'quietHours', 'topicIdeas', 'boardTitles', 'eventCopy', 'weeklyPlan',
'textRisk', 'contactScan', 'duplicateLines', 'readingTime', 'variablePreview',
'linkExtract', 'channelConvert', 'browserCheck', 'networkCheck', 'storageUsage',
'serviceWorker', 'timezoneCheck', 'viewportCheck', 'superFeatureList',
'adminFeatureList', 'sensitiveActions', 'passwordStrength', 'phishingCheck',
'urlParse', 'loginChecklist', 'releaseChecklist', 'backupChecklist',
'randomGroups', 'randomCall', 'lottery', 'countdown', 'dateDiff',
'checkinCode', 'voteStats', 'dedupeNames', 'sortNames', 'seatPlan',
'anniversary', 'slogan', 'roleCheck'
].includes(action)
const data = localOnly &&!snapshot.value
? {
loadedAt: new Date().toISOString(), metrics: {}, oldest: {}, members: [],
reportTargets: {}, feedbackKinds: {}, auditActions: {}, errors: []
} satisfies Snapshot
: (snapshot.value?? await loadSnapshot(false)?? {
loadedAt: new Date().toISOString(), metrics: {}, oldest: {}, members: [],
reportTargets: {}, feedbackKinds: {}, auditActions: {}, errors: []
} satisfies Snapshot)
const m = (key: string) => metric(data, key)
const queues = queueRows(data)

if (action.startsWith('practical:')) {
const kind = action.slice('practical:'.length)
const memberName = (member: Member) => member.display_name || member.real_name || member.username
if (kind === 'urgent') {
const top = queues.find((row) => row.count > 0)
showResult({
title: tool.title,
body: top
? `最紧急队列：${top.label}\n待处理：${top.count} 项\n最久等待：${ageLabel(top.oldestAt)}\n风险分：${top.score.toFixed(1)}\n\n点下方按钮直接去处理，处理完回指挥台再巡检一次。`
: '当前没有待处理积压，队列是干净的。',
go: goIfRouted(top?.tab),
goLabel: top? `去处理${top.label}`: undefined
})
return
}
if (kind === 'todayPlan') {
const pending = queues.filter((row) => row.count > 0)
const lines = [
`今日处理计划（${new Date().toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai'})}）`,
`健康分 ${healthScore(data)}，待办共 ${pending.reduce((sum, row) => sum + row.count, 0)} 项`,
'',
...pending.map((row, index) => `${index + 1}. 处理${row.label} ${row.count} 项（最久等待 ${ageLabel(row.oldestAt)}）`),
pending.length? '': '1. 队列干净，重点跟进新成员和内容活跃',
`${pending.length + 1}. 跟进未完善资料成员，复制名单逐个提醒`,
`${pending.length + 2}. 发一条公告或活动预告，保持班级活跃`,
`${pending.length + 3}. 巡检站点入口，确认主站和后台都可达`
]
showResult({ title: tool.title, body: lines.join('\n'), go: goIfRouted(pending[0]?.tab), goLabel: pending[0]? `先处理${pending[0].label}`: undefined})
return
}
if (kind === 'incomplete' || kind === 'notJoined' || kind === 'usernames') {
let rows: string[] = []
let heading = ''
if (kind === 'incomplete') {
heading = '未完善资料成员'
rows = data.members.filter((member) =>!member.avatar_path ||!member.bio ||!member.real_name)
.map((member) => `${memberName(member)}（@${member.username}）：缺${[!member.avatar_path && '头像',!member.bio && '简介',!member.real_name && '真实姓名'].filter(Boolean).join('、')}`)
} else if (kind === 'notJoined') {
heading = '未加入班级成员'
rows = data.members.filter((member) =>!member.joined).map((member) => `${memberName(member)}（@${member.username}）`)
} else {
heading = '全部成员用户名'
rows = data.members.map((member) => member.username)
}
const copied = rows.length? await copyText(rows.join('\n')): false
showResult({
title: tool.title,
body: rows.length? `${heading}共 ${rows.length} 人${copied? '，名单已复制到剪贴板': '（自动复制失败，可点复制结果）'}：\n\n${rows.join('\n')}`: `${heading}：没有符合条件的成员。`,
go: 'accounts', goLabel: '去账号管理'
})
return
}
if (kind === 'inviteCheck') {
const active = m('inviteActive')
const fresh = m('newMembers7d')?? 0
showResult({
title: tool.title,
body: `启用中邀请码：${active?? '未读取'} 个\n近 7 天新成员：${fresh} 人\n\n${active === 0? '现在没有启用中的邀请码，新同学进不来，建议马上补一个。': active!== null && active <= 2? '邀请码偏少，建议再生成几个备用。': '邀请码库存正常。'}`,
go: 'invite', goLabel: '去邀请码管理'
})
return
}
if (kind === 'announcement') {
const body = `\n\n同学们好，今天班级站有 ${m('postsToday')?? 0} 条新动态，近 7 天共有 ${m('posts7d')?? 0} 条动态、${m('comments7d')?? 0} 条评论。\n还没完善头像和简介的同学，记得补一下，方便大家认人。\n有活动、照片和想说的话，都可以直接发到班级站。\n\n入口：https://qianzhi.pw/`
const copied = await copyText(body)
showResult({ title: tool.title, body: `${body}\n\n${copied? '公告已复制，可直接粘贴到公告或沟通中心。': '自动复制失败，可点复制结果。'}`, go: 'board', goLabel: '去发公告'})
return
}
if (kind === 'nudge') {
const incomplete = data.members.filter((member) =>!member.avatar_path ||!member.bio ||!member.real_name)
const notJoined = data.members.filter((member) =>!member.joined)
const body = `提醒一下：还有 ${incomplete.length} 位同学资料没完善（头像/简介/真实姓名），${notJoined.length} 位同学还没完成加入班级。\n麻烦大家花一分钟补一下，方便同学之间认人，也方便后面活动报名统计。\n入口：https://qianzhi.pw/`
const copied = await copyText(body)
showResult({ title: tool.title, body: `${body}\n\n${copied? '催办文案已复制。': '自动复制失败，可点复制结果。'}`, go: 'communication', goLabel: '去沟通中心发送'})
return
}
if (kind === 'links') {
const body = [
'Class Memory 入口链接包',
'主站：https://qianzhi.pw/',
'管理员后台：https://admin.qianzhi.pw/',
'运营指挥台：https://admin.qianzhi.pw/?tab=opsStudio',
'音乐站：https://music.qianzhi.pw/',
'圣诞贺卡：https://cards.qianzhi.pw/',
'情侣问答：https://love.qianzhi.pw/',
'招聘页：https://qianzhi.pw/#/jobs'
].join('\n')
const copied = await copyText(body)
showResult({ title: tool.title, body: `${body}\n\n${copied? '链接包已复制，都是纯文本，手机长按可复制单条。': '自动复制失败，可点复制结果。'}`})
return
}
if (kind === 'exportMembers') {
const csv = toCsv([
['显示名', '用户名', '真实姓名', '角色', '已加入', '注册时间'],
...data.members.map((member) => [member.display_name?? '', member.username, member.real_name?? '', member.role, member.joined? '是': '否', member.created_at])
])
downloadText(`class-members-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8')
showResult({ title: tool.title, body: `已下载成员名单 CSV，共 ${data.members.length} 人。\n不包含邮箱和电话。`, go: 'accounts', goLabel: '去账号管理'})
return
}
if (kind === 'exportQueues') {
const body = [
'# 待办清单',
`生成时间：${fmtDateTime(new Date().toISOString())}`,
'',
...queues.map((row) => `- ${row.label}：${row.count} 项，最久等待 ${ageLabel(row.oldestAt)}`)
].join('\n')
downloadText(`admin-queues-${new Date().toISOString().slice(0, 10)}.md`, body, 'text/markdown;charset=utf-8')
showResult({ title: tool.title, body: `已下载待办清单。\n\n${body}`, go: 'reviewCenter', goLabel: '去处理待办'})
return
}
if (kind === 'siteCheck') {
const sites: Array<[string, string]> = [
['主站', 'https://qianzhi.pw/'],
['管理员后台', 'https://admin.qianzhi.pw/'],
['音乐站', 'https://music.qianzhi.pw/'],
['圣诞贺卡', 'https://cards.qianzhi.pw/'],
['情侣问答', 'https://love.qianzhi.pw/'],
['招聘页', 'https://qianzhi.pw/#/jobs']
]
const rows: string[] = []
for (const [name, url] of sites) {
const started = performance.now()
try {
await fetch(url, { mode: 'no-cors', cache: 'no-store'})
rows.push(`${name}：可达（${Math.round(performance.now() - started)}ms）${url}`)
} catch {
rows.push(`${name}：当前浏览器无法到达 ${url}`)
}
}
showResult({ title: tool.title, body: `${rows.join('\n')}\n\n说明：跨站探测只能证明当前浏览器能连通，不能证明对方返回了正确页面；打不开时先换网络再判断。`})
return
}
if (kind === 'contentAdvice') {
const posts = m('posts7d')?? 0
const comments = m('comments7d')?? 0
const photos = m('photos7d')?? 0
const advice: string[] = []
if (posts === 0) advice.push('近 7 天没有新动态：先发一条班级公告或活动预告带头。')
else if (posts < 5) advice.push(`近 7 天动态只有 ${posts} 条：可以发起一个话题征集或照片分享。`)
else advice.push(`近 7 天动态 ${posts} 条，节奏不错，挑一条置顶或精选。`)
if (comments < posts) advice.push(`评论 ${comments} 条少于动态：管理员先去每条动态下留言互动。`)
if (photos === 0) advice.push('近 7 天没有新照片：提醒同学上传活动照片到相册。')
if ((m('noImagePosts')?? 0) > 0) advice.push(`有 ${m('noImagePosts')} 条无图动态：鼓励发动态时带图，更容易被点开。`)
showResult({ title: tool.title, body: advice.map((item, index) => `${index + 1}. ${item}`).join('\n'), go: 'board', goLabel: '去发公告带头'})
return
}
if (kind === 'configExport') {
const keys = [
'qznb-admin-favorites', 'qznb-admin-recent', 'qznb-admin-collapsed-groups',
'qznb-admin-sidebar-collapsed', 'qznb-admin-ops-favorites', 'qznb-admin-ops-recent',
'qznb-admin-ops-views', 'qznb-admin-personal-todos', 'qznb-admin-preferences-v1',
'qznb-admin-ops-view-prefs'
]
const payload: Record<string, unknown> = { version: 1, exportedAt: new Date().toISOString()}
for (const key of keys) payload[key] = loadJson(key, null)
downloadText(`admin-config-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8')
showResult({ title: tool.title, body: '已下载后台个人配置 JSON：收藏、最近访问、分组折叠、侧栏状态、指挥台收藏/视图、个人待办和显示偏好。\n不包含账号、密码和任何成员数据。换手机或清缓存前先备份一份。'})
return
}
if (kind === 'configImport') {
let payload: Record<string, unknown>
try { payload = JSON.parse(inputText.value)} catch {
showResult({ title: tool.title, body: '没读到有效配置：先运行“备份后台个人配置”下载 JSON，把文件内容粘贴到上方“文案 / 文本输入”框，再运行本工具。'})
return
}
const allowed = new Set([
'qznb-admin-favorites', 'qznb-admin-recent', 'qznb-admin-collapsed-groups',
'qznb-admin-sidebar-collapsed', 'qznb-admin-ops-favorites', 'qznb-admin-ops-recent',
'qznb-admin-ops-views', 'qznb-admin-personal-todos', 'qznb-admin-preferences-v1',
'qznb-admin-ops-view-prefs'
])
let applied = 0
for (const [key, value] of Object.entries(payload)) {
if (!allowed.has(key) || value === null) continue
saveJson(key, value)
applied += 1
}
const restoredPrefs = loadJson<ViewPrefs | null>('qznb-admin-ops-view-prefs', null)
if (restoredPrefs) viewPrefs.value = restoredPrefs
favorites.value = loadJson('qznb-admin-ops-favorites', [])
recent.value = loadJson('qznb-admin-ops-recent', [])
savedViews.value = loadJson('qznb-admin-ops-views', [])
todos.value = loadJson('qznb-admin-personal-todos', [])
showResult({ title: tool.title, body: applied? `已恢复 ${applied} 项后台个人配置。指挥台收藏、视图、待办和显示偏好立即生效；侧栏收藏和分组折叠刷新后台后生效。`: '这份 JSON 里没有可恢复的后台配置项，请确认粘贴的是备份文件内容。'})
return
}
if (kind === 'clearLocal') {
if (inputText.value.trim()!== '清理确认') {
showResult({ title: tool.title, body: '这是清理动作，不会直接执行。\n确认要清指挥台收藏、最近使用、保存视图和个人待办时，在上方“文案 / 文本输入”框输入：清理确认\n然后再运行本工具。后台收藏、成员数据和站点数据都不受影响。'})
return
}
favorites.value = []
recent.value = []
savedViews.value = []
todos.value = []
showResult({ title: tool.title, body: '已清理指挥台本地记录：收藏、最近使用、保存视图、个人待办。后台导航收藏和站点数据未动。'})
return
}
}

      if (action === 'priority' || action === 'focusThree') {
        const rows = queues.filter((row) => row.count > 0).slice(0, action === 'focusThree' ? 3 : 9)
        showResult({
          title: tool.title,
          body: rows.length ? rows.map((row, index) => `${index + 1}. ${row.label}：${row.count} 项，最久等待 ${ageLabel(row.oldestAt)}，优先级分 ${row.score.toFixed(1)}`).join('\n') : '当前没有待处理积压。可以把时间用在新成员跟进和内容运营上。',
          go: goIfRouted(rows[0]?.tab),
          goLabel: rows[0] ? `去处理${rows[0].label}` : undefined
        })
        return
      }
      if (action === 'overdue' || action === 'oldestQueue') {
        const rows = queues.filter((row) => row.count > 0).sort((a, b) => b.ageHours - a.ageHours)
        showResult({
          title: tool.title,
          body: rows.length ? rows.map((row) => `${row.label}：${row.count} 项，最久等待 ${ageLabel(row.oldestAt)}${row.ageHours >= 24 ? '（已超过 24 小时）' : ''}`).join('\n') : '没有等待中的队列。',
          go: goIfRouted(rows[0]?.tab),
          goLabel: rows[0] ? `去处理${rows[0].label}` : undefined
        })
        return
      }
      if (action === 'dailyBrief' || action === 'copyDaily') {
        showResult({ title: tool.title, body: brief(data) })
        return
      }
      if (action === 'handover') {
        showResult({ title: tool.title, body: brief(data, 'handover') })
        return
      }
      if (action === 'weeklyReport') {
        showResult({ title: tool.title, body: brief(data, 'weekly') })
        return
      }
      if (action === 'monthlyReport') {
        showResult({ title: tool.title, body: brief(data, 'monthly') })
        return
      }
      if (action === 'checklist') {
        const pending = queues.filter((row) => row.count > 0)
        const items = [
          '查看后台健康分和异常提醒',
          ...pending.map((row) => `处理${row.label} ${row.count} 项`),
          '检查新成员是否完成加入和资料完善',
          '确认公告、活动和维护计划没有过期',
          '查看最近审计中的高风险操作',
          '确认备份状态正常'
        ]
        todos.value = [
          ...items.filter((text) => !todos.value.some((item) => item.text === text))
            .map((text) => ({ id: `${Date.now()}-${text}`, text, done: false })),
          ...todos.value
        ]
        showResult({ title: tool.title, body: items.map((item, index) => `${index + 1}. ${item}`).join('\n') + '\n\n已同步到下方“个人待办”，可以逐项勾选。' })
        return
      }
      if (action === 'riskList') {
        const risks: string[] = []
        queues.filter((row) => row.count > 0 && row.ageHours >= 24).forEach((row) => risks.push(`${row.label}已积压超过 24 小时（${row.count} 项）`))
        if ((m('reportsPending') ?? 0) >= 5) risks.push('待处理举报达到 5 项以上')
        if ((m('moderationHits') ?? 0) >= 5) risks.push('敏感词命中积压较多')
        if ((m('hiddenPosts') ?? 0) >= 10) risks.push('隐藏动态较多，建议复核误伤')
        if ((m('posts7d') ?? 0) === 0) risks.push('近 7 天没有新动态，内容活跃偏低')
        if (data.errors.length) risks.push(`数据读取异常：${data.errors.join('、')}`)
        showResult({ title: tool.title, body: risks.length ? risks.map((risk, index) => `${index + 1}. ${risk}`).join('\n') : '当前没有明显运营风险。保持日常巡检即可。' })
        return
      }
      if (action === 'healthScore') {
        const scoreValue = healthScore(data)
        showResult({ title: tool.title, body: `后台健康分：${scoreValue} / 100\n\n扣分因素来自待办数量、超过 24 小时的积压、数据读取失败、内容活跃和隐藏动态数量。分数只用于运营排序，不代表服务器可用性。` })
        return
      }
      if (action === 'anomaly') {
        const postsToday = m('postsToday') ?? 0
        const posts7 = m('posts7d') ?? 0
        const avg = posts7 / 7
        const memberTodayApprox = (m('newMembers7d') ?? 0) / 7
        showResult({ title: tool.title, body: `今日动态 ${postsToday} 条，近 7 天日均 ${avg.toFixed(1)} 条。\n${avg > 0 && postsToday > avg * 2 ? '提示：今日动态明显高于日均，留意活动或刷屏。' : avg > 0 && postsToday === 0 ? '提示：今日暂无动态，内容活跃偏低。' : '动态节奏在正常范围内。'}\n近 7 天日均新成员 ${memberTodayApprox.toFixed(1)} 人。` })
        return
      }
      if (action === 'quietHours') {
        const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hour12: false }).format(new Date()))
        const advice = hour < 7 || hour >= 22 ? '现在是夜间，不建议发送非紧急弹窗和邮件；公告可以定时到明早。'
          : hour < 9 ? '适合发送今日提醒，但弹窗不要连续轰炸。'
          : hour < 12 ? '适合发布公告和活动提醒。'
          : hour < 14 ? '午休时段，适合轻量通知，不适合长公告。'
          : hour < 18 ? '适合处理审核和发布运营内容。'
          : '晚间活跃时段，适合活动提醒和内容精选。'
        showResult({ title: tool.title, body: `当前上海时间约 ${hour}:00。\n${advice}\n\n建议：同一成员一天内弹窗不超过 2 次，邮件只用于重要事项。` })
        return
      }
      if (action.startsWith('metric:')) {
        const key = action.slice(7)
        if (key === 'joinRate') {
          const total = m('members')
          const joined = m('joined')
          showResult({
            title: tool.title,
            body: total && joined !== null
              ? `成员加入率：${Math.round((joined / total) * 100)}%（已加入 ${joined} / 注册 ${total}）。`
              : '成员数据未读取成功，暂时无法计算加入率。'
          })
          return
        }
        const value = m(key)
        showResult({ title: tool.title, body: `${METRIC_LABELS[key] ?? tool.title}：${value === null ? '未读取成功' : value.toLocaleString('zh-CN')}\n数据更新于 ${fmtDateTime(data.loadedAt)}。` })
        return
      }
      if (action.startsWith('memberList:')) {
        const kind = action.slice(11)
        const rows = data.members.filter((member) => {
          if (kind === 'notJoined') return !member.joined
          if (kind === 'noAvatar') return !member.avatar_path
          if (kind === 'noBio') return !member.bio?.trim()
          if (kind === 'noRealName') return !member.real_name?.trim()
          return false
        })
        showResult({
          title: tool.title,
          body: rows.length ? `共 ${rows.length} 人：\n${rows.map((member) => `- ${member.display_name || member.username}（@${member.username}）`).join('\n')}` : '没有符合条件的成员。',
          go: 'accounts', goLabel: '去账号管理'
        })
        return
      }
      if (action === 'profileScore') {
        const total = Math.max(1, m('members') ?? data.members.length)
        const scoreValue = Math.round((1 - (((m('noAvatar') ?? 0) + (m('noBio') ?? 0) + (m('noRealName') ?? 0) + (total - (m('joined') ?? 0))) / (total * 4))) * 100)
        showResult({ title: tool.title, body: `资料完整度约 ${Math.max(0, Math.min(100, scoreValue))}%。\n无头像 ${m('noAvatar') ?? '—'} 人，无简介 ${m('noBio') ?? '—'} 人，未填真实姓名 ${m('noRealName') ?? '—'} 人，未加入 ${total - (m('joined') ?? 0)} 人。` })
        return
      }
      if (action === 'roleDistribution') {
        showResult({ title: tool.title, body: `注册成员 ${m('members') ?? '—'} 人\n已加入 ${m('joined') ?? '—'} 人\n管理员 ${m('admins') ?? '—'} 人，其中超级管理员 ${m('superAdmins') ?? '—'} 人\n普通成员约 ${Math.max(0, (m('members') ?? 0) - (m('admins') ?? 0))} 人。` })
        return
      }
      if (action === 'growthRate') {
        showResult({ title: tool.title, body: `近 7 天日均新增 ${((m('newMembers7d') ?? 0) / 7).toFixed(1)} 人。\n近 30 天日均新增 ${((m('newMembers30d') ?? 0) / 30).toFixed(1)} 人。\n${(m('newMembers7d') ?? 0) / 7 > (m('newMembers30d') ?? 0) / 30 ? '最近一周增长快于月均。' : '最近一周增长不高于月均。'}` })
        return
      }
      if (action === 'randomMember') {
        const pool = data.members.filter((member) => member.joined)
        const picked = pool[Math.floor(Math.random() * pool.length)]
        showResult({ title: tool.title, body: picked ? `抽中：${picked.display_name || picked.username}（@${picked.username}）` : '暂无已加入成员可抽取。' })
        return
      }
      if (action === 'noImageRate') {
        const total = Math.max(1, m('posts') ?? 0)
        showResult({ title: tool.title, body: `无图动态 ${m('noImagePosts') ?? '—'} 条，占全部班级动态约 ${Math.round(((m('noImagePosts') ?? 0) / total) * 100)}%。` })
        return
      }
      if (action === 'contentScore') {
        const scoreValue = Math.min(100, Math.round(((m('posts7d') ?? 0) * 4 + (m('comments7d') ?? 0) * 2 + (m('photos7d') ?? 0) * 3 + (m('dailyToday') ?? 0) * 5)))
        showResult({ title: tool.title, body: `内容活跃度评分：${scoreValue} / 100\n近 7 天动态 ${m('posts7d') ?? '—'}，评论 ${m('comments7d') ?? '—'}，照片 ${m('photos7d') ?? '—'}。` })
        return
      }
      if (action === 'contentGap') {
        const gaps = [
          ['动态', m('posts7d') ?? 0], ['评论', m('comments7d') ?? 0], ['照片', m('photos7d') ?? 0], ['今日日常', m('dailyToday') ?? 0]
        ].sort((a, b) => Number(a[1]) - Number(b[1]))
        showResult({ title: tool.title, body: `当前最缺的是「${gaps[0][0]}」（${gaps[0][1]}）。\n建议今天补一个轻量话题或活动，优先让成员能一句话参与。` })
        return
      }
      if (action === 'topicIdeas') {
        const weekday = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'long' }).format(new Date())
        showResult({ title: tool.title, body: `${weekday}选题：\n1. 今天最开心的一件小事\n2. 用一张照片形容现在的班级\n3. 最近学会的一个新技能\n4. 想对同桌说的一句话\n5. 本周班级之最提名\n6. 一首适合放学听的歌` })
        return
      }
      if (action === 'boardTitles') {
        showResult({ title: tool.title, body: [`${topic}｜重要通知`, `关于${topic}的安排`, `${topic}来了，请大家留意`, `班级提醒：${topic}`, `${topic}参与指南`].join('\n') })
        return
      }
      if (action === 'eventCopy') {
        showResult({ title: tool.title, body: `\n同学们，${topic}即将开始。欢迎大家积极参与，一起留下属于我们班的回忆。\n\n参与方式：在活动页报名后按时到场。\n温馨提示：请提前确认时间地点，带好需要的物品。` })
        return
      }
      if (action === 'weeklyPlan') {
        showResult({ title: tool.title, body: '周一：本周目标与公告\n周二：学习方法分享\n周三：照片征集\n周四：表白墙/歌声墙精选\n周五：周末活动提醒\n周六：日常照片精选\n周日：下周预告与班级之最' })
        return
      }
      if (action.startsWith('oldest:')) {
        const key = action.slice(7)
        const queue = queues.find((row) => row.oldest === key)
        showResult({
          title: tool.title,
          body: queue && queue.count ? `${queue.label}待处理 ${queue.count} 项，最久等待 ${ageLabel(queue.oldestAt)}。` : '当前没有待处理内容。',
          go: goIfRouted(queue?.tab),
          goLabel: queue ? `去处理${queue.label}` : undefined
        })
        return
      }
      if (action === 'reviewSla') {
        const pending = queues.reduce((sum, row) => sum + row.count, 0)
        const overdueCount = queues.filter((row) => row.count > 0 && row.ageHours >= 24).length
        showResult({ title: tool.title, body: `审核队列共 ${pending} 项，${overdueCount} 个队列已超过 24 小时。\n${overdueCount ? '建议先处理超时队列，再处理新进入的普通内容。' : '当前没有超过 24 小时的审核积压。'}` })
        return
      }
      if (action === 'reportReasons') {
        const entries = sortedEntries(data.reportTargets)
        showResult({ title: tool.title, body: entries.length ? entries.map(([key, value]) => `${key}：${value} 条`).join('\n') + '\n\n只聚合目标类型，不展示举报正文。' : '最近没有举报记录。' })
        return
      }
      if (action === 'feedbackKinds') {
        const entries = sortedEntries(data.feedbackKinds)
        showResult({ title: tool.title, body: entries.length ? entries.map(([key, value]) => `${key}：${value} 条`).join('\n') : '最近没有反馈记录。' })
        return
      }
      if (action.startsWith('template:')) {
        const kind = action.slice(9)
        const templates: Record<string, string> = {
          welcome: '欢迎来到 Class Memory！我是管理员。先完善头像和简介，再发一条动态和大家打个招呼吧。遇到问题可以在反馈里告诉我们。',
          profileReminder: '你好，你的班级档案还差一点就完整啦。补上头像和简介后，同学们更容易认出你。',
          joinReminder: '你好，你已经注册 Class Memory，但还没有完成加入班级。完成加入后就能参与班级动态和活动。',
          approve: '你好，你提交的内容已审核通过，感谢你为班级留下这份记录。',
          reject: `你好，你提交的内容暂时没有通过审核。原因：${topic}。修改后欢迎重新提交。`,
          appeal: `你好，我们已经复核你的申诉。处理结果：${topic}。如仍有疑问，可以补充说明后再次反馈。`,
          notification: `${topic}\n请大家及时查看，如有疑问可以在反馈中联系管理员。`,
          maintenance: `${topic}\n维护期间部分功能可能暂时不可用，恢复后会第一时间通知大家。感谢理解。`,
          update: `${topic}\n新版已经上线，刷新页面或在 App 内检查更新即可体验。`,
          eventReminder: `${topic}即将开始，请已报名的同学提前确认时间和地点，不要迟到哦。`,
          reviewResult: `${topic}\n感谢你的参与，如对结果有疑问可以提交申诉或反馈。`
        }
        showResult({ title: tool.title, body: templates[kind] ?? topic })
        return
      }
      if (action === 'textRisk' || action === 'contactScan') {
        const risks = scanTextRisk(inputText.value)
        showResult({ title: tool.title, body: inputText.value.trim() ? (risks.length ? risks.map((risk, index) => `${index + 1}. ${risk}`).join('\n') : '未发现明显风险。仍建议发布前人工确认语气和隐私。') : '请先在上方“文案 / 文本输入”里粘贴要检查的内容。' })
        return
      }
      if (action === 'duplicateLines') {
        const lines = parseLines(inputText.value)
        const counts = new Map<string, number>()
        lines.forEach((line) => counts.set(line, (counts.get(line) ?? 0) + 1))
        const duplicates = [...counts.entries()].filter(([, count]) => count > 1)
        showResult({ title: tool.title, body: duplicates.length ? duplicates.map(([line, count]) => `${line}：重复 ${count} 次`).join('\n') : '没有发现重复行。' })
        return
      }
      if (action.startsWith('copyCheck:')) {
        const kind = action.slice(10)
        const stats = textStats(inputText.value)
        const limit = kind === 'popup' ? 90 : kind === 'email' ? 32 : 220
        const risks = scanTextRisk(inputText.value)
        showResult({ title: tool.title, body: inputText.value.trim() ? `字数：${stats.chars}，建议上限约 ${limit}。\n阅读时长约 ${stats.readingMinutes} 分钟。\n链接：${stats.links.length} 个。\n${stats.chars > limit ? '提示：文案偏长，手机端可能显得拥挤。\n' : '长度适合当前渠道。\n'}${risks.length ? `风险：${risks.join('；')}` : '未发现明显风险。'}` : '请先在上方输入要检查的文案。' })
        return
      }
      if (action === 'readingTime') {
        const stats = textStats(inputText.value)
        showResult({ title: tool.title, body: `总字符 ${stats.chars}，中文 ${stats.chinese}，句子 ${stats.sentences}，预计阅读 ${stats.readingMinutes} 分钟。` })
        return
      }
      if (action === 'variablePreview') {
        const preview = (inputText.value || '你好 {name}，{event} 将在 {date} 开始。')
          .split('{name}').join('小明').split('{event}').join('班级活动').split('{date}').join('本周五 15:00')
          .split('{class}').join('13班').split('{site}').join('Class Memory')
        showResult({ title: tool.title, body: preview })
        return
      }
      if (action === 'linkExtract') {
        const links = textStats(inputText.value).links
        showResult({ title: tool.title, body: links.length ? links.map((link) => `${link}\n ${inspectUrl(link).risks.join('；') || '未发现明显风险'}`).join('\n') : '输入文本中没有链接。' })
        return
      }
      if (action === 'channelConvert') {
        showResult({ title: tool.title, body: `公告版：${topic}，请大家及时查看。\n\n私信版：你好，提醒一下：${topic}。有问题可以回复管理员。\n\n邮件版：主题：${topic}\n正文：同学们好，${topic}。请留意后续安排，感谢配合。` })
        return
      }
      if (action.startsWith('export:')) {
        const kind = action.slice(7)
        const stamp = new Date().toISOString().slice(0, 10)
        let filename = `class-memory-${kind}-${stamp}.txt`
        let body = ''
        let mime = 'text/plain;charset=utf-8'
        if (kind === 'snapshotJson') {
          filename = `class-memory-ops-${stamp}.json`; mime = 'application/json;charset=utf-8'
          body = JSON.stringify({ loadedAt: data.loadedAt, metrics: data.metrics, oldest: data.oldest, errors: data.errors }, null, 2)
        } else if (kind === 'snapshotCsv') {
          filename = `class-memory-ops-${stamp}.csv`; mime = 'text/csv;charset=utf-8'
          body = toCsv([['指标', '数值'], ...Object.entries(data.metrics).map(([key, value]) => [METRIC_LABELS[key] ?? key, value ?? ''])])
        } else if (kind === 'snapshotMd' || kind === 'dailyMd') {
          filename = `class-memory-daily-${stamp}.md`; mime = 'text/markdown;charset=utf-8'; body = brief(data)
        } else if (kind === 'handoverMd') {
          filename = `class-memory-handover-${stamp}.md`; mime = 'text/markdown;charset=utf-8'; body = brief(data, 'handover')
        } else if (kind === 'todoCsv') {
          filename = `class-memory-todo-${stamp}.csv`; mime = 'text/csv;charset=utf-8'
          body = toCsv([['队列', '数量', '最久等待', '优先级分'], ...queues.map((row) => [row.label, row.count, ageLabel(row.oldestAt), row.score.toFixed(1)])])
        } else if (kind === 'contentCsv') {
          filename = `class-memory-content-${stamp}.csv`; mime = 'text/csv;charset=utf-8'
          body = toCsv([['内容', '总量', '近7天'], ['动态', m('posts'), m('posts7d')], ['日常', m('dailyPosts'), m('dailyToday')], ['评论', m('comments'), m('comments7d')], ['照片', m('photos'), m('photos7d')]])
        } else if (kind === 'memberSummaryCsv') {
          filename = `class-memory-members-summary-${stamp}.csv`; mime = 'text/csv;charset=utf-8'
          body = toCsv([['指标', '数值'], ['注册成员', m('members')], ['已加入', m('joined')], ['无头像', m('noAvatar')], ['无简介', m('noBio')], ['未填真实姓名', m('noRealName')]])
        } else if (kind === 'reviewCsv') {
          filename = `class-memory-review-${stamp}.csv`; mime = 'text/csv;charset=utf-8'
          body = toCsv([['队列', '数量', '最久等待'], ...queues.map((row) => [row.label, row.count, ageLabel(row.oldestAt)])])
        } else if (kind === 'diagnosticJson') {
          filename = `class-memory-diagnostic-${stamp}.json`; mime = 'application/json;charset=utf-8'
          body = JSON.stringify({ generatedAt: new Date().toISOString(), userAgent: navigator.userAgent, language: navigator.language, online: navigator.onLine, viewport: [window.innerWidth, window.innerHeight], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, metrics: data.metrics, errors: data.errors }, null, 2)
        } else if (kind === 'memberCsv') {
          filename = `class-memory-members-${stamp}.csv`; mime = 'text/csv;charset=utf-8'
          body = toCsv([['显示名', '用户名', '角色', '已加入', '注册时间'], ...data.members.map((member) => [member.display_name || '', member.username, member.role, member.joined ? '是' : '否', member.created_at])])
        } else if (kind === 'memberMd') {
          filename = `class-memory-members-${stamp}.md`; mime = 'text/markdown;charset=utf-8'
          body = ['# 成员汇总', '', '| 显示名 | 用户名 | 角色 | 已加入 | 注册时间 |', '|---|---|---|---|---|', ...data.members.map((member) => `| ${member.display_name || ''} | ${member.username} | ${member.role} | ${member.joined ? '是' : '否'} | ${member.created_at.slice(0, 10)} |`)].join('\n')
        }
        downloadText(filename, body, mime)
        showResult({ title: tool.title, body: `已生成并下载 ${filename}。\n导出只包含运营汇总和最小成员资料，不包含邮箱、电话或聊天正文。` })
        return
      }
      if (action.startsWith('probe:')) {
        const sites: Record<string, [string, string]> = {
          main: ['主站', 'https://qianzhi.pw/'], admin: ['后台', 'https://admin.qianzhi.pw/'],
          music: ['音乐站', 'https://music.qianzhi.pw/'], cards: ['贺卡站', 'https://cards.qianzhi.pw/'],
          love: ['情侣问答站', 'https://love.qianzhi.pw/']
        }
        const [label, url] = sites[action.slice(6)] ?? sites.main
        const started = performance.now()
        try {
          const response = await fetch(url, { mode: 'no-cors', cache: 'no-store' })
          const ms = Math.round(performance.now() - started)
          showResult({ title: tool.title, body: `${label}在当前浏览器中可达，耗时约 ${ms} ms。\n跨域响应类型：${response.type}。浏览器不允许读取外部站点的真实状态码，因此这里只证明网络可达，不伪报 HTTP 200。` })
        } catch (error) {
          showResult({ title: tool.title, body: `${label}探活失败：${error instanceof Error ? error.message : '网络不可达'}。请换网络或稍后重试。` })
        }
        return
      }
      if (action === 'dbLatency') {
        const started = performance.now()
        const { error } = await supabase.from('profiles').select('id', { count: 'exact', head: true })
        showResult({ title: tool.title, body: error ? `数据库查询失败：${errMsg(error)}` : `数据库轻量查询耗时约 ${Math.round(performance.now() - started)} ms。` })
        return
      }
      if (action === 'sessionStatus') {
        const { data: sessionData, error } = await supabase.auth.getSession()
        const session = sessionData.session
        showResult({ title: tool.title, body: error ? `会话读取失败：${errMsg(error)}` : session ? `登录会话存在。\n过期时间：${session.expires_at ? new Date(session.expires_at * 1000).toLocaleString('zh-CN') : '未提供'}\n不会在这里展示令牌。` : '当前没有登录会话。' })
        return
      }
      if (action === 'roleCheck') {
        const isSuper = myRole.value === 'super_admin'
        showResult({
          title: tool.title,
          body: `当前角色：${myRole.value === 'super_admin' ? '超级管理员' : myRole.value === 'admin' ? '内容管理员' : myRole.value ? `其他（${myRole.value}）` : '未读取到角色'}。\n可见后台功能：${TABS_ALL.filter(([, , superOnly]) => !superOnly || isSuper).length} 个。\n超级管理员专属功能：${TABS_ALL.filter(([, , superOnly]) => superOnly).length} 个。`
        })
        return
      }
      if (action === 'browserCheck') {
        showResult({ title: tool.title, body: `触控：${'ontouchstart' in window ? '支持' : '未检测到'}\n剪贴板：${navigator.clipboard ? '支持' : '不支持'}\n全屏：${document.fullscreenEnabled ? '支持' : '不支持'}\n本地存储：${(() => { try { localStorage.setItem('__qz_test', '1'); localStorage.removeItem('__qz_test'); return '支持' } catch { return '不可用' } })()}\n语言：${navigator.language}` })
        return
      }
      if (action === 'networkCheck') {
        const connection = (navigator as unknown as { connection?: { effectiveType?: string; downlink?: number; rtt?: number } }).connection
        showResult({ title: tool.title, body: `在线状态：${navigator.onLine ? '在线' : '离线'}\n网络类型：${connection?.effectiveType ?? '浏览器未提供'}\n估算下行：${connection?.downlink ? `${connection.downlink} Mbps` : '浏览器未提供'}\n估算延迟：${connection?.rtt ? `${connection.rtt} ms` : '浏览器未提供'}` })
        return
      }
      if (action === 'storageUsage') {
        let localBytes = 0
        for (let index = 0; index < localStorage.length; index += 1) {
          const key = localStorage.key(index) ?? ''
          localBytes += (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2
        }
        const estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null
        showResult({ title: tool.title, body: `localStorage 约 ${formatBytes(localBytes)}。\n浏览器站点存储用量：${estimate?.usage ? formatBytes(estimate.usage) : '未提供'}。\n配额：${estimate?.quota ? formatBytes(estimate.quota) : '未提供'}。` })
        return
      }
      if (action === 'serviceWorker') {
        const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null
        showResult({ title: tool.title, body: registration ? `Service Worker 已注册，作用域 ${registration.scope}。\n当前页面${navigator.serviceWorker.controller ? '受其控制' : '暂未受其控制'}。` : '当前页面没有检测到 Service Worker 注册。' })
        return
      }
      if (action === 'timezoneCheck') {
        showResult({ title: tool.title, body: `设备时区：${Intl.DateTimeFormat().resolvedOptions().timeZone}\n设备时间：${new Date().toLocaleString('zh-CN')}\n上海时间：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}` })
        return
      }
      if (action === 'viewportCheck') {
        showResult({ title: tool.title, body: `视口：${window.innerWidth} × ${window.innerHeight}\n像素比：${window.devicePixelRatio}\n最大触控点：${navigator.maxTouchPoints}\n方向：${window.innerWidth >= window.innerHeight ? '横屏' : '竖屏'}` })
        return
      }
      if (action === 'superFeatureList' || action === 'adminFeatureList') {
        const rows = TABS_ALL.filter(([, , superOnly]) => action === 'superFeatureList' ? superOnly : !superOnly)
        showResult({ title: tool.title, body: rows.map(([, label], index) => `${index + 1}. ${label}`).join('\n') })
        return
      }
      if (action === 'sensitiveActions') {
        showResult({ title: tool.title, body: '高风险操作包括：永久删号、删除成员全部帖子、修改角色、封禁成员、批量邮件、导出业务数据、撤销维护通行码、修改全站设置、发布强制更新、删除邀请码。\n执行前应确认对象、影响范围和可恢复性。' })
        return
      }
      if (action === 'passwordStrength') {
        const value = inputText.value.trim()
        const strength = passwordStrength(value)
        showResult({ title: tool.title, body: value ? `强度：${strength.label}（${strength.score} / 5）\n长度：${value.length}\n检查只在本地完成，没有保存或发送。` : '请先在上方输入要检查的密码。不要输入正在使用的真实密码也可以用相似结构测试。' })
        return
      }
      if (action === 'phishingCheck' || action === 'urlParse') {
        const inspected = inspectUrl(inputText.value)
        showResult({ title: tool.title, body: inspected.ok ? `协议：${inspected.url.protocol}\n域名：${inspected.url.hostname}\n路径：${inspected.url.pathname}\n参数：${inspected.url.search || '无'}\n风险：${inspected.risks.length ? inspected.risks.join('；') : '未发现明显风险'}` : '请在上方输入完整链接，例如 https://qianzhi.pw/' })
        return
      }
      if (action === 'loginChecklist') {
        showResult({ title: tool.title, body: '1. 后台独立密码已设置\n2. 二级密码已设置\n3. 身份验证器已绑定\n4. 不在公共设备保持登录\n5. 定期查看当前管理员会话\n6. 密码不与主站、邮箱共用' })
        return
      }
      if (action === 'releaseChecklist') {
        showResult({ title: tool.title, body: '1. 类型检查和构建通过\n2. 手机宽度实查无横向溢出\n3. 权限在后端校验，不只靠前端隐藏\n4. 数据库迁移可回滚或已备份\n5. 部署完成后实查线上版本\n6. 真机未验项如实标注' })
        return
      }
      if (action === 'backupChecklist') {
        showResult({ title: tool.title, body: '1. 查看最近自动备份时间\n2. 确认数据库与 Storage 都在备份范围\n3. 记录恢复点和负责人\n4. 定期做恢复演练，不只看备份成功\n5. 恢复后核对成员、动态、照片和设置' })
        return
      }
      if (action === 'auditSummary' || action === 'highRiskAudit') {
        const highRisk = ['setting_change', 'member_ban', 'member_unban', 'set_role', 'database_export', 'invite_delete', 'maintenance_codes_revoked']
        const entries = sortedEntries(data.auditActions).filter(([key]) => action === 'auditSummary' || highRisk.includes(key))
        showResult({ title: tool.title, body: entries.length ? entries.map(([key, value]) => `${key}：${value} 次`).join('\n') : '最近审计中没有符合条件的操作。', go: 'logs', goLabel: '去日志页' })
        return
      }
      if (action === 'randomGroups') {
        const groups = groupNames(names, 4, `${Date.now()}`)
        showResult({ title: tool.title, body: names.length ? groups.map((group, index) => `第 ${index + 1} 组：${group.join('、')}`).join('\n') : '请先在“名单输入”里粘贴姓名，每行一个。' })
        return
      }
      if (action === 'randomCall' || action === 'lottery') {
        const picked = names[Math.floor(Math.random() * names.length)]
        showResult({ title: tool.title, body: picked ? `${action === 'lottery' ? '中奖者' : '抽中'}：${picked}` : '请先在“名单输入”里粘贴姓名。' })
        return
      }
      if (action === 'countdown') {
        const days = daysBetween(new Date().toISOString().slice(0, 10), dateB.value)
        showResult({ title: tool.title, body: days === null ? '日期无效。' : days >= 0 ? `距离 ${dateB.value} 还有 ${days} 天。` : `${dateB.value} 已经过去 ${Math.abs(days)} 天。` })
        return
      }
      if (action === 'dateDiff') {
        const days = daysBetween(dateA.value, dateB.value)
        showResult({ title: tool.title, body: days === null ? '日期无效。' : `${dateA.value} 到 ${dateB.value} 相隔 ${Math.abs(days)} 天。` })
        return
      }
      if (action === 'checkinCode') {
        const code = Math.random().toString(36).slice(2, 8).toUpperCase()
        showResult({ title: tool.title, body: `活动签到码：${code}\n建议只在活动现场公布，活动结束后不要重复使用。` })
        return
      }
      if (action === 'voteStats') {
        const rows = voteStats(namesText.value || inputText.value)
        showResult({ title: tool.title, body: rows.length ? rows.map((row) => `${row.name}：${row.count} 票（${row.percent}%）`).join('\n') : '请在名单输入框中每行填写一个投票选项。' })
        return
      }
      if (action === 'dedupeNames') {
        showResult({ title: tool.title, body: names.length ? `去重后共 ${names.length} 人：\n${names.join('\n')}` : '请先粘贴名单。' })
        return
      }
      if (action === 'sortNames') {
        const sorted = [...names].sort((a, b) => a.localeCompare(b, 'zh-CN'))
        showResult({ title: tool.title, body: sorted.length ? sorted.join('\n') : '请先粘贴名单。' })
        return
      }
      if (action === 'seatPlan') {
        const shuffled = seededShuffle(names, `${Date.now()}`)
        const rows: string[] = []
        for (let index = 0; index < shuffled.length; index += 6) rows.push(shuffled.slice(index, index + 6).join('　'))
        showResult({ title: tool.title, body: rows.length ? rows.join('\n') : '请先粘贴名单。' })
        return
      }
      if (action === 'anniversary') {
        const days = daysBetween(dateA.value, new Date().toISOString().slice(0, 10))
        showResult({ title: tool.title, body: days === null ? '日期无效。' : `从 ${dateA.value} 到今天已经 ${days} 天。` })
        return
      }
      if (action === 'slogan') {
        showResult({ title: tool.title, body: [`${topic}，一起向前`, `青春有我，${topic}有光`, `同心同行，${topic}必胜`, `把${topic}写进我们的青春`, `13班因${topic}更闪亮`].join('\n') })
        return
      }

      showResult({ title: tool.title, body: '这个工具已登记，但当前版本还没有接上执行逻辑。' })
    } catch (error) {
      showResult({ title: `${tool.title}未完成`, body: errMsg(error) })
      ElMessage.error(`${tool.title}未完成：${errMsg(error)}`)
    } finally {
      busyTool.value = ''
    }
  }

  // ---------- 生命周期 ----------

  async function loadMyRole(): Promise<void> {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user.id) return
      const { data } = await supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle()
      myRole.value = (data as { role?: string } | null)?.role ?? null
    } catch {
      myRole.value = null
    }
  }

  onMounted(() => {
    void loadSnapshot(false)
    void loadMyRole()
    window.addEventListener('keydown', onGlobalKeyDown)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onGlobalKeyDown)
  })
</script>

<style scoped>
  .head-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .hero-grid {
    display: grid;
    grid-template-columns: 200px 1fr;
    gap: 16px;
    align-items: start;
  }

  @media (max-width: 700px) {
    .hero-grid {
      grid-template-columns: 1fr;
    }
  }

  .score-wrap {
    text-align: center;
  }

  .score-ring {
    width: 150px;
    height: 150px;
    max-width: 100%;
  }

  .score-track {
    fill: none;
    stroke: var(--el-border-color-light);
    stroke-width: 10;
  }

  .score-arc {
    fill: none;
    stroke: #67c23a;
    stroke-width: 10;
    stroke-linecap: round;
    transform: rotate(-90deg);
    transform-origin: 60px 60px;
  }

  .score-num {
    font-size: 28px;
    font-weight: 800;
    fill: var(--el-text-color-primary);
  }

  .score-label {
    font-size: 12px;
    fill: var(--el-text-color-secondary);
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  @media (max-width: 700px) {
    .kpi-grid {
      grid-template-columns: 1fr 1fr;
    }
  }

  .kpi-card {
    padding: 14px;
    text-align: left;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 2px;
    background: var(--el-fill-color-light);
  }

  .kpi-card span {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .kpi-card strong {
    font-size: 24px;
    line-height: 1.2;
  }

  .kpi-card small {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  .agg-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
    gap: 16px;
    margin-top: 12px;
  }

  .agg-chart {
    width: 100%;
    margin-top: 8px;
  }

  .agg-label {
    font-size: 11px;
    fill: var(--el-text-color-regular);
  }

  .agg-value {
    font-size: 11px;
    font-weight: 700;
    fill: var(--el-text-color-primary);
  }

  .practical-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    gap: 10px;
    margin-top: 8px;
  }

  .practical-btn {
    padding: 12px;
    text-align: left;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 4px;
    background: var(--el-fill-color-light);
  }

  .practical-btn strong {
    font-size: 13.5px;
  }

  .practical-btn small {
    font-size: 11.5px;
    color: var(--el-text-color-secondary);
  }

  .practical-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .inputs-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  @media (max-width: 700px) {
    .inputs-grid {
      grid-template-columns: 1fr;
    }
  }

  .input-label {
    display: block;
    font-size: 13px;
    font-weight: 700;
    margin-bottom: 6px;
  }

  .dates-col {
    grid-column: 1 / -1;
    display: flex;
    gap: 16px;
    flex-wrap: wrap;
    align-items: end;
  }

  .dates-col .input-label {
    min-width: 200px;
    flex: 1;
  }

  .result-pre {
    white-space: pre-wrap;
    word-break: break-word;
    font-size: 13.5px;
    line-height: 1.7;
    margin: 0;
    font-family: inherit;
  }

  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }

  @media (max-width: 700px) {
    .two-col {
      grid-template-columns: 1fr;
    }
  }

  .inline-form {
    display: flex;
    gap: 8px;
    margin: 10px 0;
  }

  .todos {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .todo-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .todo-row span {
    flex: 1;
    font-size: 13.5px;
  }

  .todo-row.is-done span {
    text-decoration: line-through;
    color: var(--el-text-color-secondary);
  }

  .views {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 10px;
  }

  .view-chip {
    display: inline-flex;
    align-items: center;
  }

  .search-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .search-row span {
    flex-shrink: 0;
  }

  .categories {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 12px;
  }

  .tool-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
    gap: 12px;
  }

  .tool-card {
    padding: 14px;
    box-sizing: border-box;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .tool-card h3 {
    margin: 6px 0 4px;
  }

  .tool-card p {
    margin: 0 0 8px;
    flex: 1;
    line-height: 1.6;
  }

  .tool-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  /* 收藏星标只用线性描边图标，用颜色区分状态：已收藏粉紫主色，未收藏次要文字色。 */
  .tool-card-top :deep(.el-button:not(.is-fav)) {
    color: var(--el-text-color-secondary);
  }

  .tool-card-top :deep(.el-button.is-fav) {
    color: var(--el-color-primary);
  }

  .palette-list {
    display: flex;
    flex-direction: column;
    margin-top: 10px;
    max-height: 320px;
    overflow-y: auto;
  }

  .palette-item {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border: none;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    text-align: left;
    font-size: 14px;
    color: var(--el-text-color-primary);
  }

  .palette-item.is-active {
    background: var(--el-fill-color-light);
  }

  .palette-item small {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .palette-empty {
    padding: 12px;
  }

  /* 本页偏好（旧站是全局偏好，新后台暂无全局通道，这里只改本页） */
  .density-compact .tool-card,
  .density-compact .practical-btn,
  .density-compact .kpi-card {
    padding: 8px;
  }

  .density-compact .tool-card p {
    margin-bottom: 4px;
  }

  .large-text {
    font-size: 16px;
  }

  .large-text .result-pre,
  .large-text .tool-card p {
    font-size: 15px;
  }

  .high-contrast {
    --el-text-color-secondary: #333;
  }

  .high-contrast .tool-card,
  .high-contrast .practical-btn,
  .high-contrast .kpi-card {
    border-color: #999;
  }

  .reduce-motion * {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }

  .focus-mode .agg-grid,
  .focus-mode .practical-grid {
    opacity: 0.55;
  }
</style>
