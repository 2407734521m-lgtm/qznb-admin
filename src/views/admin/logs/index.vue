<template>
  <div class="admin-logs-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">操作日志</h3>
          <p class="text-xs text-g-500 mt-1">
            日志仅管理员可见，只追加、不可删除或修改；密码、密钥类字段已打码显示。
            筛选只作用于已加载的记录；点「加载更多」会继续向后取 {{ pageSize }} 条。
          </p>
        </div>
        <ElButton :loading="loading" @click="() => void reload()">刷新数据</ElButton>
      </div>
      <div class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ logs.length.toLocaleString('zh-CN') }}</div>
          <div class="stat-label">已加载日志</div>
          <div class="stat-hint">每次加载 {{ pageSize }} 条，向后翻页继续取</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ todayCount.toLocaleString('zh-CN') }}</div>
          <div class="stat-label">今日</div>
          <div class="stat-hint">今日已记录的操作</div>
          <Sparkline :values="daily14" color="#5b8def" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ last7Count.toLocaleString('zh-CN') }}</div>
          <div class="stat-label">近 7 天</div>
          <div class="stat-hint">近 7 天已加载记录中的操作</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ actionCounts.length }}</div>
          <div class="stat-label">操作种类</div>
          <div class="stat-hint">已加载记录里出现过的操作代码</div>
        </div>
      </div>
      <p v-if="loadErr" class="text-xs mt-4" style="color: #be123c">{{ loadErr }}</p>
    </div>

    <p v-if="loading && logs.length === 0 && !loadErr" class="text-sm text-g-500 mb-4">正在读取操作日志…</p>

    <div class="art-card deai-card p-4 mb-4">
      <!-- 筛选行：时间 / 操作人 / 只看我的操作 / 排序 / 每页量 / 导出 / 清除 -->
      <div class="toolbar">
        <ElButton
          v-for="[value, label] in timeOptions"
          :key="value"
          :type="timeFilter === value ? 'primary' : 'default'"
          size="small"
          @click="timeFilter = value"
        >
          {{ label }}
        </ElButton>
        <ElSelect
          v-model="actorFilter"
          placeholder="全部操作人"
          size="small"
          style="width: 170px"
          aria-label="按操作人筛选"
        >
          <ElOption
            v-for="opt in actorOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </ElSelect>
        <ElButton
          size="small"
          :type="actorFilter !== 'all' && myId !== null && actorFilter === myId ? 'primary' : 'default'"
          :disabled="!myId"
          :title="myId ? '只看当前登录管理员的操作' : '未取到当前登录用户，无法按本人筛选'"
          @click="toggleMine"
        >
          只看我的操作
        </ElButton>
        <ElButton
          v-for="[value, label] in sortOptions"
          :key="value"
          :type="sortOrder === value ? 'primary' : 'default'"
          size="small"
          @click="changeSort(value)"
        >
          {{ label }}
        </ElButton>
        <ElSelect
          v-model="pageSize"
          size="small"
          style="width: 130px"
          aria-label="每页加载量"
          @change="() => void reload()"
        >
          <ElOption v-for="n in [50, 100, 200]" :key="n" :label="`每页 ${n} 条`" :value="n" />
        </ElSelect>
        <ElButton size="small" @click="exportCsv">导出 CSV</ElButton>
        <ElButton size="small" @click="exportJson">导出 JSON</ElButton>
        <ElButton size="small" @click="clearAllFilters">清除全部筛选</ElButton>
      </div>

      <!-- 操作种类统计 chips：点某个种类即按该操作筛选，再点一次取消 -->
      <div v-if="actionCounts.length > 0" class="chips-row">
        <span class="text-xs text-g-500">操作种类：</span>
        <ElButton
          v-for="[action, count] in actionCounts"
          :key="action"
          :type="actionChip === action ? 'primary' : 'default'"
          size="small"
          @click="actionChip = actionChip === action ? null : action"
        >
          {{ actionLabel(action) }} {{ count }}
        </ElButton>
      </div>

      <!-- 表格内搜索 + 操作筛选 + 视图切换 -->
      <div class="toolbar mt-4">
        <ElInput
          v-model="searchText"
          placeholder="搜索内容、操作人、操作…"
          size="small"
          style="width: 260px; max-width: 100%"
          clearable
          aria-label="搜索日志"
        />
        <ElSelect
          v-model="tableActionFilter"
          placeholder="操作筛选"
          size="small"
          style="width: 200px"
          clearable
          aria-label="按操作筛选"
        >
          <ElOption
            v-for="[a, n] in actionCounts"
            :key="a"
            :label="`${actionLabel(a)} ${n}`"
            :value="a"
          />
        </ElSelect>
        <ElButton
          :type="viewMode === 'table' ? 'primary' : 'default'"
          size="small"
          @click="viewMode = 'table'"
        >
          表格
        </ElButton>
        <ElButton
          :type="viewMode === 'timeline' ? 'primary' : 'default'"
          size="small"
          @click="viewMode = 'timeline'"
        >
          时间线
        </ElButton>
        <span class="text-xs text-g-500">筛选后 {{ baseRows.length }} 条 / 已加载 {{ logs.length }} 条</span>
        <span v-if="viewMode === 'timeline'" class="text-xs text-g-500">时间线共 {{ timelineRows.length }} 条</span>
      </div>

      <!-- 时间线视图：复用 baseRows，不新增查询；点一条打开同一详情抽屉 -->
      <div v-if="viewMode === 'timeline'" class="mt-4">
        <div class="toolbar mb-4">
          <span class="text-xs text-g-500">种类：</span>
          <ElButton
            v-for="cat in TIMELINE_CATEGORIES"
            :key="cat.value"
            :type="timelineCategory === cat.value ? 'primary' : 'default'"
            size="small"
            @click="timelineCategory = cat.value"
          >
            {{ cat.label }}
          </ElButton>
        </div>
        <p v-if="timelineGroups.length === 0" class="text-sm text-g-500">
          {{ logs.length === 0 ? '暂无记录' : '这个筛选下没有日志。' }}
        </p>
        <div v-for="group in timelineGroups" :key="group.key" class="timeline-group">
          <div class="timeline-group-head">
            <strong>{{ group.label }}</strong>
            <span class="text-xs text-g-500">共 {{ group.rows.length }} 条</span>
          </div>
          <div
            v-for="l in group.rows"
            :key="l.id"
            class="timeline-row"
            :class="timelineRowClass(l.action)"
            role="button"
            tabindex="0"
            @click="selected = l"
            @keydown.enter="selected = l"
          >
            <span class="timeline-time">{{ (l.created_at || '').slice(11, 16) || '--:--' }}</span>
            <span class="timeline-main">
              <span class="timeline-title">
                <strong>{{ actionLabel(l.action) }}</strong>
                <ElTag
                  v-if="keyOpKindOf(l.action)"
                  type="danger"
                  size="small"
                  effect="plain"
                >
                  关键操作
                </ElTag>
              </span>
              <span class="timeline-sub">
                {{ l.actor ? personName(l.actor) : '—' }}{{ l.target ? ` · 对象：${personName(l.target)}` : '' }}
              </span>
              <span v-if="detailRows(l.detail)[0]" class="timeline-sub timeline-summary">
                {{ detailRows(l.detail)[0][0] }}：{{ detailRows(l.detail)[0][1] }}
              </span>
            </span>
          </div>
        </div>
      </div>

      <!-- 表格视图 -->
      <div v-show="viewMode === 'table'" class="mt-4">
        <ElTable :data="tableRows" style="width: 100%" :empty-text="logs.length === 0 ? '暂无记录' : '这个筛选下没有日志。'">
          <ElTableColumn label="时间" width="150">
            <template #default="{ row }">{{ fmtCellTime(row.created_at) }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="170">
            <template #default="{ row }">
              <strong>{{ actionLabel(row.action) }}</strong>
              <div v-if="actionLabel(row.action) !== row.action" class="cell-sub">{{ row.action }}</div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作人" width="120">
            <template #default="{ row }">{{ row.actor ? personName(row.actor) : '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="对象" width="120">
            <template #default="{ row }">{{ row.target ? personName(row.target) : '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="详情摘要" min-width="260">
            <template #default="{ row }">
              <div class="detail-list">
                <div
                  v-for="([k, v], i) in expandedRows.has(row.id) ? detailRows(row.detail) : detailRows(row.detail).slice(0, 2)"
                  :key="i"
                  class="detail-row"
                >
                  <span>{{ k }}</span><span>{{ v }}</span>
                </div>
                <ElButton
                  v-if="detailRows(row.detail).length > 2"
                  type="primary"
                  link
                  size="small"
                  @click="toggleExpandRow(row.id)"
                >
                  {{ expandedRows.has(row.id) ? '收起' : `展开全部字段（共 ${detailRows(row.detail).length} 行）` }}
                </ElButton>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="180">
            <template #default="{ row }">
              <ElButton size="small" @click="selected = row">查看详情</ElButton>
              <ElButton size="small" @click="() => void copyLogId(row.id)">
                {{ copiedId === row.id ? '已复制' : '复制编号' }}
              </ElButton>
            </template>
          </ElTableColumn>
        </ElTable>
        <div v-if="hasMore" class="load-more">
          <ElButton :loading="loadingMore" @click="() => void loadMore()">
            {{ loadingMore ? '加载中…' : `加载更多（已加载 ${logs.length} 条）` }}
          </ElButton>
        </div>
      </div>
    </div>

    <!-- 版本记录（工单 #55 第 6 批 wo55-458~463）：与操作日志并列，默认收起 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">版本记录</h3>
          <p class="text-xs text-g-500 mt-1">
            每次改动记改前 / 改后快照，可展开对照、一键还原（概念来源 PaperTrail，MIT；实现为本站自有代码）。
            目标表、操作人、时间走服务端筛选；还原只改本次改动的字段，身份类字段不会动。
          </p>
        </div>
        <ElButton size="small" @click="toggleVersions">
          {{ versionsCollapsed ? '展开版本记录' : '收起' }}
        </ElButton>
      </div>
      <div v-if="!versionsCollapsed" class="mt-4">
        <p v-if="!isSuper" class="text-sm text-g-500">版本记录仅超管可见。</p>
        <template v-else>
          <div class="toolbar">
            <ElButton
              v-for="[value, label] in timeOptions"
              :key="value"
              :type="versionTimeFilter === value ? 'primary' : 'default'"
              size="small"
              @click="changeVersionTimeFilter(value)"
            >
              {{ label }}
            </ElButton>
            <ElSelect
              v-model="versionTargetFilter"
              placeholder="全部目标表"
              size="small"
              style="width: 170px"
              aria-label="按目标表筛选"
              @change="() => void reloadVersions()"
            >
              <ElOption
                v-for="opt in versionTargetOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </ElSelect>
            <ElSelect
              v-model="versionActorFilter"
              placeholder="全部操作人"
              size="small"
              style="width: 170px"
              aria-label="按操作人筛选"
              @change="() => void reloadVersions()"
            >
              <ElOption
                v-for="opt in versionActorOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </ElSelect>
            <ElButton size="small" :loading="versionsLoading" @click="() => void reloadVersions()">刷新</ElButton>
            <span class="text-xs text-g-500">共 {{ versionsTotal.toLocaleString('zh-CN') }} 条</span>
          </div>
          <p v-if="versionsErr" class="text-xs mt-4" style="color: #be123c">{{ versionsErr }}</p>
          <p v-if="versionsLoading && versions.length === 0 && !versionsErr" class="text-sm text-g-500 mt-4">正在读取版本记录…</p>
          <ElTable
            v-if="versions.length > 0"
            :data="versions"
            style="width: 100%"
            class="mt-4"
            row-key="id"
          >
            <ElTableColumn type="expand">
              <template #default="{ row }">
                <RecordVersionCompare :version="row" />
                <div class="mt-4" style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center">
                  <span class="text-xs text-g-500">版本 #{{ row.id }} · {{ fmtCellTime(row.created_at) }}</span>
                  <ElButton
                    type="danger"
                    size="small"
                    :loading="restoringId === row.id"
                    @click="() => void onRestore(row)"
                  >
                    还原到这次改动之前
                  </ElButton>
                </div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="150">
              <template #default="{ row }">{{ fmtCellTime(row.created_at) }}</template>
            </ElTableColumn>
            <ElTableColumn label="目标表" width="130">
              <template #default="{ row }">{{ targetTableLabel(row.target_table) }}</template>
            </ElTableColumn>
            <ElTableColumn label="目标编号" width="130">
              <template #default="{ row }">{{ row.target_id }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="90">
              <template #default="{ row }">{{ operationLabel(row.operation) }}</template>
            </ElTableColumn>
            <ElTableColumn label="操作人" min-width="140">
              <template #default="{ row }">{{ row.actor_display_name || (row.actor ? personName(row.actor) : '—') }}</template>
            </ElTableColumn>
          </ElTable>
          <p v-if="!versionsLoading && versions.length === 0 && !versionsErr" class="text-sm text-g-500 mt-4">
            暂无版本记录——表里目前 0 行，等真实改动发生后才有。
          </p>
          <div v-if="versions.length < versionsTotal" class="load-more">
            <ElButton :loading="versionsLoadingMore" @click="() => void loadMoreVersions()">
              {{ versionsLoadingMore ? '加载中…' : `加载更多（已加载 ${versions.length} / 共 ${versionsTotal} 条）` }}
            </ElButton>
          </div>
        </template>
      </div>
    </div>

    <!-- 详情抽屉：只读，不可修改或删除 -->
    <ElDrawer
      v-model="drawerOpen"
      :title="selected ? actionLabel(selected.action) : '日志详情'"
      size="520px"
      direction="rtl"
      destroy-on-close
    >
      <template v-if="selected">
        <p class="text-xs text-g-500">{{ selected.action }} · #{{ selected.id }}</p>
        <div class="detail-list mt-4">
          <div class="detail-row"><span>时间</span><span>{{ fmtCellTime(selected.created_at) }}</span></div>
          <div v-if="selected.actor" class="detail-row"><span>操作人</span><span>{{ personName(selected.actor) }}</span></div>
          <div v-if="selected.target" class="detail-row"><span>对象</span><span>{{ personName(selected.target) }}</span></div>
        </div>
        <div class="detail-list mt-4">
          <div
            v-for="([k, v], i) in detailRows(selected.detail)"
            :key="i"
            class="detail-row"
          >
            <span>{{ k }}</span><span>{{ v }}</span>
          </div>
        </div>
        <p class="text-xs text-g-500 mt-4">这条日志只读，不可修改或删除；修改前 / 修改后字段在此对照显示。</p>
        <div class="mt-4" style="display: flex; gap: 8px; flex-wrap: wrap">
          <ElButton size="small" @click="() => void copyDetailJson()">
            {{ detailCopied ? '已复制' : '复制详情 JSON' }}
          </ElButton>
          <ElButton size="small" @click="drawerOpen = false">关闭</ElButton>
        </div>
      </template>
    </ElDrawer>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import Sparkline from '../analytics/Sparkline.vue'
  import RecordVersionCompare from './RecordVersionCompare.vue'
  import { logAdminAction } from '@/utils/overview'
  import {
    listRecordVersions,
    operationLabel,
    restoreRecordVersion,
    targetTableLabel,
    type RecordVersion
  } from '@/utils/recordVersions'

  /**
   * 操作日志：读 admin_audit_logs，只追加、只读，不提供改删入口。
   * 口径与旧站 src/pages/admin/Logs.tsx（live main 85c99c8）一致：
   * 表 admin_audit_logs；字段 id / actor / action / target / detail / created_at；
   * 操作人、对象名走 profiles（id / username / display_name）按 UUID 解析；
   * 敏感字段打码；筛选只作用于已加载记录，向后翻页继续取。
   * 注意：旧站 Logs.tsx 头注释写“只超管可读”，但 Admin.tsx 的 TABS_ALL 里
   * logs 第三列为 false（管理员与超管均可），以 TABS_ALL 为准，路由 roles
   * 应为 ['R_SUPER', 'R_ADMIN']。
   */

  interface LogRow {
    id: number
    actor: string | null
    action: string
    target: string | null
    detail: unknown
    created_at: string
  }

  // 已知操作代码的中文名（前端 alog 与后端函数写下的主要类型）；未收录的显示原代码。
  const ACTION_LABELS: Record<string, string> = {
    setting_change: '修改全站设置',
    report_handle: '处理举报',
    post_delete: '删除动态',
    notice_post: '发布公告',
    notice_popup_set: '设置公告弹窗',
    notice_audience_set: '设置公告受众',
    notice_hide: '隐藏公告',
    maintenance_schedule_saved: '设置定时维护',
    maintenance_schedule_cleared: '清除定时维护',
    maintenance_code_created: '生成临时通行码',
    maintenance_codes_revoked: '撤销临时通行码',
    invite_toggle: '启停邀请码',
    invite_delete: '删除邀请码',
    invite_batch: '批量生成邀请码',
    invite_add: '新增邀请码',
    health_check: '健康检查',
    game_revoke: '撤销段位认证',
    feedback_reply: '回复反馈',
    feedback_mark: '标记反馈',
    feedback_delete: '删除反馈',
    event_delete: '删除活动',
    event_add: '新增活动',
    backup: '导出备份',
    post_hide: '隐藏动态',
    post_restore: '恢复动态',
    comment_hide: '隐藏评论',
    comment_restore: '恢复评论',
    notice_restore: '恢复公告',
    notice_purge: '彻底删除公告',
    comment_purge: '彻底删除评论',
    set_role: '修改成员角色',
    set_joined: '设置入班状态',
    admin_update_profile: '管理员修改资料',
    member_ban: '封禁成员',
    member_unban: '解封成员',
    delete_storage_files: '删除附件文件',
    reassign_file_reference: '改引用到保留文件',
    broadcast_template_delete: '删除广播模板',
    member_qq_copy: '复制成员 QQ 号',
    member_info_copy: '复制成员信息',
    room_messages_view: '查看群消息',
    room_message_recalled: '撤回群消息'
  }

  // detail 里常见字段的中文名；未收录的显示原字段名。
  const KEY_LABELS: Record<string, string> = {
    id: '编号', code: '邀请码', len: '内容长度', popup_times: '弹窗次数', times: '次数',
    title: '标题', done: '已处理', pid: '成员编号', n: '数量', active: '启用',
    valid_minutes: '有效分钟', max_uses: '可用次数', result: '处理结果', note: '备注',
    key: '设置项', value: '新值', start_at: '开始时间', end_at: '结束时间', scope: '范围',
    approve: '是否通过', role: '角色', name: '名称', email: '邮箱', status: '状态',
    reason: '原因', count: '数量', minutes: '分钟', ip: 'IP', device: '设备',
    before: '修改前', after: '修改后', bucket: '存储桶', path: '路径',
    old_path: '原路径', new_path: '新路径', deleted: '已删除', rejected: '被拒绝',
    room_id: '群编号', group_name: '群名'
  }

  const actionLabel = (a: string): string => ACTION_LABELS[a] || a
  const keyLabel = (k: string): string => KEY_LABELS[k] || k

  type TimelineCategory = 'all' | 'delete' | 'role' | 'content' | 'setting'
  const TIMELINE_CATEGORIES: { value: TimelineCategory; label: string }[] = [
    { value: 'all', label: '全部' },
    { value: 'delete', label: '删除类' },
    { value: 'role', label: '角色权限类' },
    { value: 'content', label: '内容处理类' },
    { value: 'setting', label: '设置类' }
  ]
  const TIMELINE_CATEGORY_TOKENS: Record<Exclude<TimelineCategory, 'all'>, string[]> = {
    delete: ['delete', 'purge', 'hide'],
    role: ['role', 'ban', 'set_joined', 'set_role'],
    content: ['report', 'feedback', 'post', 'comment', 'notice'],
    setting: ['setting', 'maintenance', 'invite', 'health', 'backup']
  }
  function timelineCategoryOf(action: string): Exclude<TimelineCategory, 'all'> | null {
    const a = action.toLowerCase()
    for (const cat of ['delete', 'role', 'content', 'setting'] as const) {
      if (TIMELINE_CATEGORY_TOKENS[cat].some((t) => a.includes(t))) return cat
    }
    return null
  }

  type KeyOpKind = 'delete' | 'role' | 'security'
  function keyOpKindOf(action: string): KeyOpKind | null {
    const a = action.toLowerCase()
    if (a.includes('delete') || a.includes('purge')) return 'delete'
    if (a.includes('set_role') || a.includes('ban') || a.includes('set_joined')) return 'role'
    if (a.includes('password') || a.includes('security') || a.includes('maintenance') || a.includes('feature_flag')) return 'security'
    return null
  }
  function timelineRowClass(action: string): string {
    const kind = keyOpKindOf(action)
    if (kind === 'delete' || kind === 'security') return 'timeline-row-danger'
    if (kind === 'role') return 'timeline-row-role'
    return ''
  }

  function timelineDayLabel(dateKey: string): string {
    const todayKey = new Date().toISOString().slice(0, 10)
    const yesterdayKey = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
    if (dateKey === todayKey) return '今天'
    if (dateKey === yesterdayKey) return '昨天'
    const [y, m, d] = dateKey.split('-').map(Number)
    return y === new Date().getUTCFullYear() ? `${m}月${d}日` : `${y}年${m}月${d}日`
  }

  // 敏感字段：日志详情里一旦出现就打码，不在页面上显示原文。
  const SENSITIVE_KEY_RE = /passw|secret|token|totp|pin|api[-_ ]?key|private/i
  const MASKED = '••••••（已打码）'

  // 把 detail 递归摊平成「字段到值」的行：嵌套对象用 · 连接路径，数组合并成一行。
  function flatten(value: unknown, prefix: string, out: [string, string][], depth: number): void {
    if (value === null || value === undefined) { out.push([prefix || '内容', '—']); return }
    if (Array.isArray(value)) {
      if (value.length === 0) { out.push([prefix || '内容', '（空）']); return }
      if (value.every((v) => v === null || typeof v !== 'object')) {
        out.push([prefix || '内容', value.map((v) => String(v ?? '—')).join('、')])
        return
      }
      if (depth < 2) {
        value.forEach((v, i) => flatten(v, prefix ? `${prefix} ${i + 1}` : `第 ${i + 1} 项`, out, depth + 1))
        return
      }
      out.push([prefix || '内容', `共 ${value.length} 项`])
      return
    }
    if (typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>)
      if (entries.length === 0) { out.push([prefix || '内容', '（无）']); return }
      entries.forEach(([k, v]) => {
        if (SENSITIVE_KEY_RE.test(k)) {
          out.push([prefix ? `${prefix} · ${keyLabel(k)}` : keyLabel(k), MASKED])
          return
        }
        flatten(v, prefix ? `${prefix} · ${keyLabel(k)}` : keyLabel(k), out, depth)
      })
      return
    }
    out.push([prefix || '内容', String(value)])
  }

  function detailRows(detail: unknown): [string, string][] {
    let value: unknown = detail ?? {}
    if (typeof value === 'string') {
      try { value = JSON.parse(value) } catch { return [['内容', String(detail)]] }
    }
    const out: [string, string][] = []
    flatten(value, '', out, 0)
    return out.slice(0, 30)
  }

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const DEFAULT_PAGE_SIZE = 100

  const todayStamp = (): string => {
    const d = new Date()
    const pad = (n: number): string => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }

  // 剪贴板写失败时（部分 WebView 不放行）用隐藏 textarea 兜底。
  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        return ok
      } catch {
        return false
      }
    }
  }

  function downloadBlob(content: string, filename: string, mime: string): void {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function fmtCellTime(value: string | null | undefined): string {
    return (value || '').slice(0, 16).replace('T', ' ')
  }

  const logs = ref<LogRow[]>([])
  const names = ref<Record<string, string>>({})
  const myId = ref<string | null>(null)
  const loading = ref(true)
  const loadingMore = ref(false)
  const loadErr = ref('')
  const hasMore = ref(false)
  const actorFilter = ref('all')
  const timeFilter = ref<'all' | 'today' | '7d' | '30d'>('all')
  const sortOrder = ref<'desc' | 'asc'>('desc')
  const pageSize = ref(DEFAULT_PAGE_SIZE)
  const actionChip = ref<string | null>(null)
  const searchText = ref('')
  const tableActionFilter = ref('')
  const viewMode = ref<'table' | 'timeline'>('table')
  const timelineCategory = ref<TimelineCategory>('all')
  const selected = ref<LogRow | null>(null)
  const drawerOpen = ref(false)
  const expandedRows = ref<Set<number>>(new Set())
  const copiedId = ref<number | null>(null)
  const detailCopied = ref(false)

  // 版本记录（工单 #55 第 6 批 wo55-458~463）：默认收起，展开后首次加载。
  // 仅超管可见（前端只做隐藏，后端 RPC 再校验一次）；非超管不调列表 RPC。
  const isSuper = ref(false)
  const versionsCollapsed = ref(true)
  const versionsLoaded = ref(false)
  const versions = ref<RecordVersion[]>([])
  const versionsTotal = ref(0)
  const versionsLoading = ref(false)
  const versionsLoadingMore = ref(false)
  const versionsErr = ref('')
  const versionTargetFilter = ref('all')
  const versionActorFilter = ref('all')
  const versionTimeFilter = ref<'all' | 'today' | '7d' | '30d'>('all')
  const restoringId = ref<number | null>(null)
  const VERSION_PAGE_SIZE = 50

  // 目标表下拉选项从已加载版本记录派生（与 logs 页签 actorOptions 同款做法），不硬编码表名。
  const versionTargetOptions = computed(() => {
    const tables = [...new Set(versions.value.map((v) => v.target_table).filter((t): t is string => !!t))]
    return [
      { value: 'all', label: '全部目标表' },
      ...tables.map((t) => ({ value: t, label: targetTableLabel(t) }))
    ]
  })

  const versionActorOptions = computed(() => {
    const ids = [...new Set(versions.value.map((v) => v.actor).filter((x): x is string => !!x))]
    return [
      { value: 'all', label: '全部操作人' },
      ...ids.map((id) => ({
        value: id,
        label: versions.value.find((v) => v.actor === id)?.actor_display_name || names.value[id] || id.slice(0, 8)
      }))
    ]
  })

  // 版本时间筛选转服务端参数（与 logs 页签 baseRows 同口径；p_to 开区间上界，这里不设上界）。
  function versionTimeRange(): { from: string | null; to: string | null } {
    if (versionTimeFilter.value === 'all') return { from: null, to: null }
    const dayStart = new Date()
    dayStart.setHours(0, 0, 0, 0)
    const since = versionTimeFilter.value === 'today'
      ? dayStart.getTime()
      : versionTimeFilter.value === '7d'
        ? dayStart.getTime() - 6 * 864e5
        : dayStart.getTime() - 29 * 864e5
    return { from: new Date(since).toISOString(), to: null }
  }

  async function resolveVersionNames(rows: RecordVersion[]): Promise<void> {
    const ids = [...new Set(rows.map((v) => v.actor).filter((x): x is string => !!x && UUID_RE.test(x) && !names.value[x]))]
    if (!ids.length) return
    const { data: profs } = await supabase.from('profiles').select('id, username, display_name').in('id', ids)
    const map: Record<string, string> = {}
    ;(profs || []).forEach((p: { id: string; username?: string | null; display_name?: string | null }) => {
      map[p.id] = p.display_name || p.username || p.id
    })
    names.value = { ...names.value, ...map }
  }

  async function reloadVersions(): Promise<void> {
    if (!isSuper.value) return
    versionsLoading.value = true
    try {
      const { from, to } = versionTimeRange()
      const { result, error } = await listRecordVersions({
        targetTable: versionTargetFilter.value === 'all' ? null : versionTargetFilter.value,
        actor: versionActorFilter.value === 'all' ? null : versionActorFilter.value,
        from,
        to,
        limit: VERSION_PAGE_SIZE,
        offset: 0
      })
      if (error || !result) {
        versionsErr.value = error || '版本记录加载失败。'
        return
      }
      versionsErr.value = ''
      versions.value = result.rows
      versionsTotal.value = result.total
      versionsLoaded.value = true
      await resolveVersionNames(result.rows)
    } finally {
      versionsLoading.value = false
    }
  }

  async function loadMoreVersions(): Promise<void> {
    if (versionsLoadingMore.value || versions.value.length >= versionsTotal.value) return
    versionsLoadingMore.value = true
    try {
      const { from, to } = versionTimeRange()
      const { result, error } = await listRecordVersions({
        targetTable: versionTargetFilter.value === 'all' ? null : versionTargetFilter.value,
        actor: versionActorFilter.value === 'all' ? null : versionActorFilter.value,
        from,
        to,
        limit: VERSION_PAGE_SIZE,
        offset: versions.value.length
      })
      if (error || !result) {
        versionsErr.value = error || '加载更多版本记录失败。'
        return
      }
      versions.value = [...versions.value, ...result.rows]
      versionsTotal.value = result.total
      await resolveVersionNames(result.rows)
    } finally {
      versionsLoadingMore.value = false
    }
  }

  function toggleVersions(): void {
    versionsCollapsed.value = !versionsCollapsed.value
    if (!versionsCollapsed.value && !versionsLoaded.value) void reloadVersions()
  }

  function changeVersionTimeFilter(value: 'all' | 'today' | '7d' | '30d'): void {
    versionTimeFilter.value = value
    void reloadVersions()
  }

  // 460/462 还原：确认弹窗写清目标表 / 目标 id / 改动时间；成功后写审计 + 刷新列表；
  // 失败原样显示后端文案，不刷新列表、不清展开态。
  async function onRestore(v: RecordVersion): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `确定要把「${targetTableLabel(v.target_table)} #${v.target_id}」还原到 ${fmtCellTime(v.created_at)} 这次改动之前吗？还原只改本次改动的字段，身份类字段不会动；还原本身也会记一版，可反悔。`,
        '还原确认',
        { confirmButtonText: '确认还原', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    restoringId.value = v.id
    const { ok, result, error } = await restoreRecordVersion(v.id)
    restoringId.value = null
    if (!ok) {
      ElMessage.error(error || '还原失败。')
      return
    }
    ElMessage.success('已还原。')
    await logAdminAction('record_version_restore', {
      version_id: v.id,
      target_table: v.target_table,
      target_id: v.target_id,
      operation: v.operation,
      audit_id: result?.audit_id ?? null
    })
    await reloadVersions()
  }

  const timeOptions: ['all' | 'today' | '7d' | '30d', string][] = [
    ['all', '全部时间'], ['today', '今天'], ['7d', '近 7 天'], ['30d', '近 30 天']
  ]
  const sortOptions: ['desc' | 'asc', string][] = [
    ['desc', '最新在前'], ['asc', '最早在前']
  ]

  watch(selected, () => { detailCopied.value = false })
  watch(selected, (row) => { drawerOpen.value = row !== null })

  const personName = (id: string | null): string => (id ? names.value[id] || id : '')

  async function resolveNames(rows: LogRow[]): Promise<void> {
    const ids = [...new Set(rows.flatMap((l) => [l.actor, l.target]).filter((x): x is string => !!x && UUID_RE.test(x)))]
    if (!ids.length) return
    const { data: profs } = await supabase.from('profiles').select('id, username, display_name').in('id', ids)
    const map: Record<string, string> = {}
    ;(profs || []).forEach((p: { id: string; username?: string | null; display_name?: string | null }) => {
      map[p.id] = p.display_name || p.username || p.id
    })
    names.value = { ...names.value, ...map }
  }

  async function fetchPage(from: number): Promise<LogRow[]> {
    const { data, error } = await supabase
      .from('admin_audit_logs')
      .select('id, actor, action, target, detail, created_at')
      .order('created_at', { ascending: sortOrder.value === 'asc' })
      .range(from, from + pageSize.value - 1)
    if (error) throw new Error(error.message || '读取失败')
    return (data ?? []) as LogRow[]
  }

  async function reload(): Promise<void> {
    loading.value = true
    try {
      const rows = await fetchPage(0)
      loadErr.value = ''
      logs.value = rows
      hasMore.value = rows.length === pageSize.value
      await resolveNames(rows)
    } catch {
      // 查询失败不要显示「暂无记录」空态，那会误导管理员以为没有日志。
      loadErr.value = '日志读取失败：网络错误，请稍后重试。'
    } finally {
      loading.value = false
    }
  }

  async function loadMore(): Promise<void> {
    if (loadingMore.value || !hasMore.value) return
    loadingMore.value = true
    try {
      const rows = await fetchPage(logs.value.length)
      logs.value = [...logs.value, ...rows]
      hasMore.value = rows.length === pageSize.value
      await resolveNames(rows)
    } catch {
      loadErr.value = '加载更多日志失败，请稍后重试。'
    } finally {
      loadingMore.value = false
    }
  }

  function changeSort(value: 'desc' | 'asc'): void {
    sortOrder.value = value
    void reload()
  }

  function toggleMine(): void {
    if (!myId.value) return
    actorFilter.value = actorFilter.value === myId.value ? 'all' : myId.value
  }

  const actionCounts = computed(() => {
    const map = new Map<string, number>()
    logs.value.forEach((l) => map.set(l.action, (map.get(l.action) || 0) + 1))
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  })

  const actorOptions = computed(() => {
    const ids = [...new Set(logs.value.map((l) => l.actor).filter((x): x is string => !!x))]
    return [
      { value: 'all', label: '全部操作人' },
      ...ids.map((id) => ({ value: id, label: names.value[id] || id.slice(0, 8) }))
    ]
  })

  // 操作人 / 时间筛选先作用于已加载记录，再交给表格做搜索 + 操作筛选。
  const baseRows = computed(() => logs.value.filter((l) => {
    if (actorFilter.value !== 'all' && l.actor !== actorFilter.value) return false
    if (actionChip.value && l.action !== actionChip.value) return false
    if (timeFilter.value !== 'all') {
      const dayStart = new Date()
      dayStart.setHours(0, 0, 0, 0)
      const since = timeFilter.value === 'today'
        ? dayStart.getTime()
        : timeFilter.value === '7d'
          ? dayStart.getTime() - 6 * 864e5
          : dayStart.getTime() - 29 * 864e5
      if (new Date(l.created_at).getTime() < since) return false
    }
    return true
  }))

  const tableRows = computed(() => {
    const q = searchText.value.trim().toLowerCase()
    return baseRows.value.filter((l) => {
      if (tableActionFilter.value && l.action !== tableActionFilter.value) return false
      if (!q) return true
      const hay = [
        l.action, actionLabel(l.action), JSON.stringify(l.detail ?? ''),
        l.actor ? names.value[l.actor] ?? '' : '',
        l.target ? names.value[l.target] ?? '' : ''
      ].join(' ').toLowerCase()
      return hay.includes(q)
    })
  })

  const timelineRows = computed(() => {
    const rows = timelineCategory.value === 'all'
      ? [...baseRows.value]
      : baseRows.value.filter((l) => timelineCategoryOf(l.action) === timelineCategory.value)
    rows.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
    return rows
  })

  const timelineGroups = computed(() => {
    const groups: { key: string; label: string; rows: LogRow[] }[] = []
    timelineRows.value.forEach((l) => {
      const key = (l.created_at || '').slice(0, 10) || '未知日期'
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.rows.push(l)
      else groups.push({ key, label: key === '未知日期' ? '未知日期' : timelineDayLabel(key), rows: [l] })
    })
    return groups
  })

  const todayCount = computed(() => {
    const todayKey = new Date().toISOString().slice(0, 10)
    return logs.value.filter((l) => (l.created_at || '').slice(0, 10) === todayKey).length
  })
  const last7Count = computed(() => {
    const since = Date.now() - 6 * 864e5
    return logs.value.filter((l) => new Date(l.created_at).getTime() >= since).length
  })
  // 今日卡片小趋势：近 14 天每天的条数（旧站 bucket14 同口径）。
  const daily14 = computed(() => {
    const buckets = new Array<number>(14).fill(0)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    logs.value.forEach((l) => {
      const t = new Date(l.created_at).getTime()
      if (Number.isNaN(t)) return
      const day = Math.floor((t - today.getTime()) / 864e5) + 13
      if (day >= 0 && day < 14) buckets[day] += 1
    })
    return buckets
  })

  function exportCsv(): void {
    const csvCell = (v: string): string => `"${v.replace(/"/g, '""')}"`
    const lines = [
      ['时间', '操作', '操作人', '对象', '详情摘要'].map(csvCell).join(','),
      ...baseRows.value.map((l) => [
        (l.created_at || '').slice(0, 16).replace('T', ' '),
        actionLabel(l.action),
        l.actor ? personName(l.actor) : '',
        l.target ? personName(l.target) : '',
        detailRows(l.detail).map(([k, v]) => `${k}：${v}`).join('；')
      ].map(csvCell).join(','))
    ]
    downloadBlob(`\uFEFF${lines.join('\r\n')}`, `操作日志-${todayStamp()}.csv`, 'text/csv')
    ElMessage.success(`已导出 ${baseRows.value.length} 条日志（CSV）。`)
  }

  function exportJson(): void {
    const payload = baseRows.value.map((l) => ({
      id: l.id,
      created_at: l.created_at,
      action: l.action,
      action_label: actionLabel(l.action),
      actor: l.actor,
      actor_name: l.actor ? personName(l.actor) : null,
      target: l.target,
      target_name: l.target ? personName(l.target) : null,
      detail: l.detail
    }))
    downloadBlob(JSON.stringify(payload, null, 2), `操作日志-${todayStamp()}.json`, 'application/json')
    ElMessage.success(`已导出 ${baseRows.value.length} 条日志（JSON）。`)
  }

  function clearAllFilters(): void {
    timeFilter.value = 'all'
    actorFilter.value = 'all'
    actionChip.value = null
    timelineCategory.value = 'all'
    searchText.value = ''
    tableActionFilter.value = ''
    sortOrder.value = 'desc'
    pageSize.value = DEFAULT_PAGE_SIZE
    void reload()
  }

  async function copyLogId(id: number): Promise<void> {
    if (await copyText(String(id))) {
      copiedId.value = id
      setTimeout(() => { if (copiedId.value === id) copiedId.value = null }, 1500)
    } else {
      ElMessage.error('复制失败，请手动复制编号。')
    }
  }

  async function copyDetailJson(): Promise<void> {
    if (!selected.value) return
    if (await copyText(JSON.stringify(selected.value.detail ?? {}, null, 2))) {
      detailCopied.value = true
      setTimeout(() => { detailCopied.value = false }, 1500)
    } else {
      ElMessage.error('复制失败，请稍后重试。')
    }
  }

  function toggleExpandRow(id: number): void {
    const next = new Set(expandedRows.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    expandedRows.value = next
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    const { data: { user } } = await supabase.auth.getUser()
    myId.value = user?.id ?? null
    await reload()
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
    gap: 8px;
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

  .cell-sub {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .detail-list {
    display: flex;
    flex-direction: column;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) 0;
    font-size: 13px;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .detail-row span:first-child {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .detail-row span:last-child {
    text-align: right;
    overflow-wrap: anywhere;
  }

  .load-more {
    text-align: center;
    margin-top: var(--deai-space-2);
  }

  .timeline-group {
    margin-bottom: 16px;
  }

  .timeline-group-head {
    display: flex;
    gap: 8px;
    align-items: baseline;
    border-bottom: 1px solid var(--el-border-color-lighter);
    padding-bottom: var(--deai-space-1);
    margin-bottom: 4px;
  }

  .timeline-row {
    display: flex;
    gap: var(--deai-space-1);
    align-items: flex-start;
    cursor: pointer;
    padding: var(--deai-space-1) var(--deai-space-1) var(--deai-space-1) var(--deai-space-2);
    border-left: 4px solid transparent;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .timeline-row-danger {
    border-left-color: #b42336;
    background: rgba(180, 35, 54, 0.06);
  }

  .timeline-row-role {
    border-left-color: #e8a33d;
    background: rgba(217, 120, 49, 0.08);
  }

  .timeline-time {
    white-space: nowrap;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    padding-top: 1px;
  }

  .timeline-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .timeline-title {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    font-size: 13.5px;
  }

  .timeline-sub {
    display: block;
    font-size: 12.5px;
    color: var(--el-text-color-secondary);
    margin-top: 2px;
  }

  .timeline-summary {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
