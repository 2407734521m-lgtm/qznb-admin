<template>
  <div class="admin-notifications-page">
    <!-- 发送站内通知 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">发送站内通知</h3>
          <p class="text-xs text-g-500 mt-1">通知会出现在成员的通知中心，不代表系统推送或邮件送达。</p>
        </div>
        <ElButton size="small" @click="composeOpen = !composeOpen">{{ composeOpen ? '收起' : '新建通知' }}</ElButton>
        <RouterLink to="/admin/messaging/notificationChannels">
          <ElButton size="small">渠道与路由</ElButton>
        </RouterLink>
      </div>
      <div v-if="composeOpen" class="compose-form">
        <div>
          <div class="field-label">模板快捷回复（管理员群发的通用提醒，点选填入后仍可手动改）</div>
          <div class="chip-row">
            <ElButton
              v-for="t in noticeTemplates"
              :key="t.key"
              size="small"
              round
              @click="noticeTitle = t.title; noticeBody = t.body"
            >
              {{ t.label }}
            </ElButton>
          </div>
        </div>
        <!-- wo55-430 收件人模式：全部成员 / 手动勾选 / 选分群，三者互斥，切模式时清空另两种的选择 -->
        <div>
          <div class="field-label">收件人模式</div>
          <div class="chip-row" role="group" aria-label="收件人模式">
            <ElButton size="small" round :type="recipientMode === 'all' ? 'primary' : 'default'" @click="setRecipientMode('all')">
              全部成员
            </ElButton>
            <ElButton size="small" round :type="recipientMode === 'manual' ? 'primary' : 'default'" @click="setRecipientMode('manual')">
              手动勾选
            </ElButton>
            <ElButton size="small" round :type="recipientMode === 'segment' ? 'primary' : 'default'" @click="setRecipientMode('segment')">
              选分群
            </ElButton>
            <span class="text-xs text-g-500">{{ recipientModeHint }}</span>
          </div>
        </div>
        <template v-if="recipientMode === 'manual'">
          <ElInput v-model="recipientQuery" placeholder="搜索昵称、用户名…" clearable />
          <div class="chip-row">
            <ElButton size="small" @click="selectAllRecipients">全选</ElButton>
            <ElButton size="small" @click="selectedRecipients = []">清空已选</ElButton>
            <!-- wo55-385 只选管理员 / 只选超管：角色取自 admin_member_accounts 的 role 字段 -->
            <ElButton
              size="small"
              :disabled="!rolesLoaded || adminRoleCount === 0"
              :title="adminRoleButtonTitle"
              @click="selectByRole('admin')"
            >
              只选管理员（{{ adminRoleCount }}）
            </ElButton>
            <ElButton
              size="small"
              :disabled="!isSuperAdmin || !rolesLoaded || superAdminRoleCount === 0"
              :title="superAdminRoleButtonTitle"
              @click="selectByRole('super_admin')"
            >
              只选超管（{{ superAdminRoleCount }}）
            </ElButton>
            <span v-if="!isSuperAdmin" class="text-xs text-g-500">角色名单仅超管可读，当前账号不是超管，按角色快选不可用</span>
            <span class="text-xs text-g-500">已选 {{ selectedRecipients.length }}/100 人</span>
          </div>
          <div v-if="selectedRecipients.length > 0" class="chip-row">
            <ElTag v-for="id in selectedRecipients" :key="id" closable @close="selectedRecipients = selectedRecipients.filter((v) => v !== id)">
              {{ personName(id) }}
            </ElTag>
          </div>
          <div class="recipient-list">
            <label v-for="person in filteredPeople" :key="person.id" class="recipient-row">
              <ElCheckbox :model-value="selectedRecipients.includes(person.id)" @change="toggleRecipient(person.id)">
                <strong>{{ person.display_name || person.real_name || person.username || '未命名成员' }}</strong>
                <span class="text-xs text-g-500">@{{ person.username || person.id.slice(0, 8) }}</span>
              </ElCheckbox>
            </label>
            <p v-if="!filteredPeople.length" class="empty-text">没有匹配成员。</p>
          </div>
        </template>
        <!-- wo55-430 选分群：只列已启用的分群，选中后实时算人数 -->
        <template v-if="recipientMode === 'segment'">
          <div>
            <div class="field-label">选择分群</div>
            <ElSelect
              v-model="selectedSegmentId"
              placeholder="选择分群"
              clearable
              style="width: 100%"
              :loading="segmentsLoading"
              @change="onSegmentChange"
            >
              <ElOption v-if="!segments.length" label="暂无可用分群" value="" disabled />
              <ElOption
                v-for="seg in segments"
                :key="seg.id"
                :label="`${seg.name}（${seg.member_count} 人）`"
                :value="seg.id"
              />
            </ElSelect>
            <p class="mt-1">
              <RouterLink to="/admin/members/segments" class="segment-create-link">去成员分群页新建</RouterLink>
            </p>
            <p v-if="segmentsLoadFailed" class="text-xs text-g-500 mt-1">分群列表加载失败，请刷新页面重试。</p>
          </div>
          <p v-if="segmentMatchLoading" class="text-xs text-g-500">正在计算分群人数…</p>
          <p v-else-if="segmentMatch" class="text-xs text-g-500">
            该分群当前命中 {{ segmentMatch.count }} 人<template v-if="segmentMatch.members.length"
              >（前 {{ segmentMatch.members.length }} 名：{{ segmentMatchMembersText }}）</template
            >
          </p>
        </template>
        <div>
          <div class="field-label">通知标题 · 最多 120 字 <span class="text-g-500">{{ noticeTitle.length }}/120</span></div>
          <ElInput v-model="noticeTitle" :maxlength="120" placeholder="通知标题（最多 120 字）" />
        </div>
        <div>
          <div class="field-label">通知正文 · 最多 2000 字 <span class="text-g-500">{{ noticeBody.length }}/2000</span></div>
          <ElInput v-model="noticeBody" type="textarea" :rows="4" :maxlength="2000" show-word-limit placeholder="通知正文（最多 2000 字）" />
        </div>
        <div>
          <div class="field-label">站内跳转路径</div>
          <ElInput v-model="noticeLink" :maxlength="300" placeholder="站内跳转路径，例如 /me/notifications" />
          <div class="chip-row">
            <ElButton
              v-for="preset in linkPresets"
              :key="preset"
              size="small"
              round
              :type="noticeLink === preset ? 'primary' : 'default'"
              @click="noticeLink = preset"
            >
              {{ preset }}
            </ElButton>
          </div>
        </div>
        <div>
          <ElButton type="primary" :loading="sending" @click="sendNotification">
            {{ sending ? '发送中…' : '确认发送站内通知' }}
          </ElButton>
        </div>
      </div>
    </div>

    <!-- 发送失败重试 -->
    <div v-if="failedSend" class="art-card p-4 mb-4 retry-panel">
      <div class="text-sm font-bold">上次发送失败，可重试发送</div>
      <p class="text-xs text-g-500 mt-2">
        {{ new Date(failedSend.at).toLocaleString() }} 发送失败：标题「{{ failedSend.title }}」，收件人{{
          failedSend.mode === 'all'
            ? '全部已加入成员'
            : failedSend.mode === 'segment'
              ? `分群「${failedSend.segmentName || ''}」（重试时重新计算人数）`
              : `${failedSend.recipientIds.length} 位指定成员`
        }}。{{
          failedSend.mode === 'segment'
            ? '点「重试发送」按原内容重发一次，收件人按分群实时重新计算。'
            : '点「重试发送」按原内容与原收件人重发一次。'
        }}
      </p>
      <div class="chip-row">
        <ElButton size="small" type="primary" :loading="sending" @click="retryFailedSend">
          {{ sending ? '重试发送中…' : '重试发送' }}
        </ElButton>
        <ElButton size="small" @click="failedSend = null">不再重试</ElButton>
      </div>
    </div>

    <!-- 统计卡 -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="filter = 'all'">
        <div class="stat-value">{{ counts.all }}</div>
        <div class="stat-label">最近记录</div>
        <div class="stat-hint">最近最多 200 条</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'unread'">
        <div class="stat-value">{{ counts.unread }}</div>
        <div class="stat-label">未读</div>
        <div class="stat-hint">点卡只看未读</div>
      </div>
      <div class="art-card deai-card stat-card" @click="filter = 'read'">
        <div class="stat-value">{{ counts.read }}</div>
        <div class="stat-label">已读</div>
        <div class="stat-hint">点卡只看已读</div>
      </div>
      <div
        class="art-card deai-card stat-card"
        @click="dateFilter = 'today'; customRangeOpen = false; customFrom = ''; customTo = ''; page = 1"
      >
        <div class="stat-value">{{ todayCount }}</div>
        <div class="stat-label">今日新增</div>
        <div class="stat-hint">点卡只看今天</div>
      </div>
    </div>

    <!-- 类型分布 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="text-sm font-bold">类型分布（当前筛选）</div>
      <p v-if="typeDistribution.total === 0" class="text-xs text-g-500 mt-2">当前筛选下暂无通知。</p>
      <div v-else class="dist-list">
        <button
          v-for="item in typeDistribution.rows"
          :key="item.key"
          type="button"
          class="dist-row"
          :title="`点按只看「${item.label}」类型的通知`"
          @click="typeFilter = item.key"
        >
          <span class="dist-label">{{ item.label }}</span>
          <span class="dist-bar"><span class="dist-fill" :style="{ width: `${(item.count / typeDistribution.total) * 100}%` }" /></span>
          <span class="dist-count">{{ item.count }} 条 · {{ ((item.count / typeDistribution.total) * 100).toFixed(1) }}%</span>
        </button>
      </div>
      <p class="text-xs text-g-500 mt-2">共 {{ typeDistribution.total }} 条（当前筛选结果）；点某一行按该类型筛选。</p>
    </div>

    <!-- 列表与筛选 -->
    <div class="art-card deai-card p-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">站内通知中心</h3>
          <p class="text-xs text-g-500 mt-1">查看现有通知的创建与已读状态。此处的“已创建”不代表手机推送或邮件一定送达。</p>
        </div>
        <ElButton size="small" :loading="loading" @click="load">刷新</ElButton>
      </div>

      <div v-if="unreadTypeCounts.total > 0" class="chip-row mt-4">
        <span class="text-xs text-g-500">未读按类型：</span>
        <ElButton size="small" round :type="unreadTypeFilter === 'all' ? 'primary' : 'default'" @click="unreadTypeFilter = 'all'">
          全部未读 {{ unreadTypeCounts.total }}
        </ElButton>
        <template v-for="[key, label] in Object.entries(typeLabels)" :key="key">
          <ElButton
            v-if="unreadTypeCounts.byType[key] > 0"
            size="small"
            round
            :type="unreadTypeFilter === key ? 'primary' : 'default'"
            @click="unreadTypeFilter = unreadTypeFilter === key ? 'all' : key"
          >
            {{ label }} {{ unreadTypeCounts.byType[key] }}
          </ElButton>
        </template>
        <ElButton
          v-if="unreadTypeCounts.unknown > 0"
          size="small"
          round
          :type="unreadTypeFilter === '__unknown__' ? 'primary' : 'default'"
          @click="unreadTypeFilter = unreadTypeFilter === '__unknown__' ? 'all' : '__unknown__'"
        >
          未分类 {{ unreadTypeCounts.unknown }}
        </ElButton>
      </div>

      <div class="filter-block">
        <ElInput v-model="query" placeholder="搜索通知标题、内容、成员或账号 ID" clearable class="search-input" />
        <ElInput v-model="bodyQuery" placeholder="正文搜索：只按通知正文关键词过滤" clearable class="search-input" />
        <ElInput v-model="titleQuery" placeholder="标题搜索：只按通知标题关键词过滤" clearable class="search-input" />
        <ElButtonGroup>
          <ElButton
            v-for="opt in readOptions"
            :key="opt.value"
            :type="filter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="filter = opt.value"
          >
            {{ opt.label }} {{ opt.count }}
          </ElButton>
        </ElButtonGroup>
        <ElButton size="small" round :type="adminOnly ? 'primary' : 'default'" @click="adminOnly = !adminOnly">
          仅管理员发送 {{ counts.adminSent }}
        </ElButton>
        <label class="switch-label">
          <ElCheckbox
            :model-value="unreadOnly"
            @change="(v) => { const on = v === true; unreadOnly = on; if (on) filter = 'all' }"
          >
            只看未读
          </ElCheckbox>
          <ElTag type="warning">{{ counts.unread }} 条未读</ElTag>
        </label>
        <label class="switch-label">
          <ElCheckbox v-model="onlyWithLink">只看有链接的通知</ElCheckbox>
          <ElTag type="warning">{{ linkedCount }} 条有链接</ElTag>
        </label>
        <label class="switch-label" title="只列最近 200 条里已置顶的通知">
          <ElCheckbox v-model="pinnedOnly">只看置顶</ElCheckbox>
          <ElTag type="warning">{{ pinnedCount }} 条已置顶</ElTag>
        </label>
        <!-- wo55-384 只看已归档：只显示本次查看已归档的通知（archivedIds 里的条目） -->
        <label class="switch-label" title="只显示本次查看已归档的通知；归档仅本次查看隐藏，刷新后恢复">
          <ElCheckbox v-model="archivedOnly">只看已归档</ElCheckbox>
          <ElTag type="warning">{{ archivedIds.length }} 条已归档</ElTag>
        </label>
        <span class="text-xs text-g-500">归档仅本次查看隐藏，刷新后恢复</span>
      </div>

      <div class="chip-row mt-4">
        <ElButton size="small" round :type="typeFilter === 'all' ? 'primary' : 'default'" @click="typeFilter = 'all'">
          全部类型 {{ counts.all }}
        </ElButton>
        <ElButton
          v-for="[key, label] in Object.entries(typeLabels)"
          :key="key"
          size="small"
          round
          :type="typeFilter === key ? 'primary' : 'default'"
          @click="typeFilter = key"
        >
          {{ label }} {{ typeCounts.byType[key] || 0 }}
        </ElButton>
        <ElButton
          v-if="typeCounts.unknown > 0"
          size="small"
          round
          :type="typeFilter === '__unknown__' ? 'primary' : 'default'"
          @click="typeFilter = '__unknown__'"
        >
          未分类 {{ typeCounts.unknown }}
        </ElButton>
      </div>

      <div class="chip-row mt-2">
        <ElButton
          v-for="opt in dateOptions"
          :key="opt.value"
          size="small"
          round
          :type="dateFilter === opt.value ? 'primary' : 'default'"
          @click="dateFilter = opt.value; customRangeOpen = false; customFrom = ''; customTo = ''"
        >
          {{ opt.label }}
        </ElButton>
        <ElButton
          size="small"
          round
          :type="sortOrder === 'desc' ? 'primary' : 'default'"
          :title="'点击切换排序'"
          @click="sortOrder = sortOrder === 'desc' ? 'asc' : 'desc'"
        >
          <ArtSvgIcon :icon="sortOrder === 'desc' ? 'ri:arrow-down-line' : 'ri:arrow-up-line'" class="sort-icon" /> {{ sortOrder === 'desc' ? '最新在前' : '最早在前' }}
        </ElButton>
      </div>

      <div class="chip-row mt-2">
        <ElButton
          size="small"
          round
          :type="customRangeOpen ? 'primary' : 'default'"
          @click="toggleCustomRange"
        >
          自定义日期范围
        </ElButton>
        <span v-if="customRangeOpen" class="text-xs text-g-500">
          创建时间在区间内：{{ customFrom ? formatShanghai(customFrom) : '未设起点' }} 至 {{ customTo ? formatShanghai(customTo) : '未设终点' }}
        </span>
      </div>
      <div v-if="customRangeOpen" class="custom-range">
        <div>
          <div class="field-label">起始日期</div>
          <ElDatePicker v-model="customFrom" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择起始时间" />
        </div>
        <div>
          <div class="field-label">结束日期</div>
          <ElDatePicker v-model="customTo" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择结束时间" />
        </div>
        <div>
          <ElButton size="small" @click="customRangeOpen = false; customFrom = ''; customTo = ''">清除自定义日期范围</ElButton>
        </div>
      </div>

      <div class="chip-row mt-2">
        <ElSelect v-model="recipientFilter" placeholder="按收件人筛选" clearable style="width: 220px" @clear="recipientFilter = 'all'">
          <ElOption label="全部收件人" value="all" />
          <ElOption v-for="person in recipientOptions" :key="person.id" :label="person.name" :value="person.id" />
        </ElSelect>
        <span class="text-xs text-g-500">发送人：</span>
        <ElButton size="small" round :type="senderFilter === 'all' ? 'primary' : 'default'" @click="senderFilter = 'all'">
          全部发送人 {{ rows.length }}
        </ElButton>
        <ElButton
          v-for="opt in senderOptions"
          :key="opt.key"
          size="small"
          round
          :type="senderFilter === opt.key ? 'primary' : 'default'"
          @click="senderFilter = senderFilter === opt.key ? 'all' : opt.key"
        >
          {{ opt.label }} {{ opt.count }}
        </ElButton>
      </div>

      <div class="chip-row mt-2">
        <span class="text-xs text-g-500">每页</span>
        <ElButton
          v-for="opt in pageSizeOptions"
          :key="String(opt.value)"
          size="small"
          round
          :type="pageSize === opt.value ? 'primary' : 'default'"
          @click="pageSize = opt.value"
        >
          {{ opt.label }}
        </ElButton>
        <ElButton size="small" :disabled="!shown.length" @click="exportCsv">导出 CSV（{{ shown.length }} 条）</ElButton>
        <ElButton size="small" :disabled="unreadShownCount === 0" @click="exportUnreadCsv">导出未读 CSV（{{ unreadShownCount }} 条）</ElButton>
        <ElButton size="small" :disabled="!pagedBodyIds.length" @click="toggleExpandAll">
          {{ allBodyExpanded ? '收起全部' : '展开全部正文' }}
        </ElButton>
        <ElButton size="small" :disabled="!hasActiveFilters" @click="clearAllFilters">清除全部筛选</ElButton>
        <ElButton size="small" :disabled="!shown.some((n) => n.is_read)" @click="archiveAllRead">批量归档已读</ElButton>
        <ElButton size="small" :disabled="markAllReadBusy || !shown.some((n) => !n.is_read)" :loading="markAllReadBusy" @click="markAllRead">
          全部标记已读{{ shown.some((n) => !n.is_read) ? `（${shown.filter((n) => !n.is_read).length} 条未读）` : '' }}
        </ElButton>
      </div>
      <p class="text-xs text-g-500 mt-4">最近最多 200 条记录；发送操作只新增站内通知，不修改或删除历史通知。</p>

      <div v-if="topRecipients.length > 0" class="top-recipients">
        <div class="text-sm font-bold">通知最多的收件人</div>
        <div class="chip-row">
          <ElButton
            v-for="item in topRecipients"
            :key="item.id"
            size="small"
            round
            :type="recipientFilter === item.id ? 'primary' : 'default'"
            :title="`只看 ${item.name} 的通知`"
            @click="recipientFilter = item.id"
          >
            {{ item.name }} {{ item.count }} 条
          </ElButton>
        </div>
      </div>

      <p v-if="loading" class="empty-text">正在读取通知记录…</p>
      <p v-else-if="loaded && shown.length === 0" class="empty-text">
        {{
          archivedOnly
            ? archivedIds.length === 0
              ? '本次查看暂无已归档通知：先点某条通知旁的「归档」，再打开「只看已归档」开关。'
              : '当前筛选下没有已归档通知，试试放宽其他筛选。'
            : pinnedOnly
              ? pinnedCount === 0
                ? '暂无置顶通知：先点某条通知旁的「置顶」，再打开「只看置顶」开关。'
                : '当前筛选下没有置顶通知，试试放宽其他筛选。'
              : rows.length
                ? '没有符合条件的通知。'
                : '没有可读取的通知记录，或当前账号没有读取权限。'
        }}
      </p>
      <p v-if="archivedIds.length > 0" class="text-xs text-g-500 mt-4">
        已归档 {{ archivedIds.length }} 条（仅本次查看隐藏，不删数据、不改已读状态）
        <ElButton size="small" class="ml-2" @click="archivedIds = []">恢复全部</ElButton>
      </p>

      <div v-for="g in grouped" :key="g.label" class="date-group">
        <div class="group-label">
          {{ g.label }} · {{ g.items.length }} 条
          <template v-if="g.items.some((n) => !n.is_read)"> · 未读 {{ g.items.filter((n) => !n.is_read).length }}</template>
        </div>
        <div class="notice-list">
          <article v-for="n in g.items" :key="String(n.id)" class="art-card deai-card notice-card" :style="{ opacity: n.is_read ? 0.82 : 1 }">
            <div class="notice-head">
              <div class="notice-title-wrap">
                <div class="notice-title">{{ n.title || '（无标题）' }}</div>
                <div class="chip-row mt-2">
                  <ElTag>{{ typeLabels[n.type || ''] || n.type || '未分类' }}</ElTag>
                  <ElTag :type="n.is_read ? 'success' : 'warning'">{{ n.is_read ? '已读' : '未读' }}</ElTag>
                  <ElTag v-if="pinnedIds.includes(String(n.id))" type="success">已置顶</ElTag>
                </div>
              </div>
              <div class="notice-side">
                <time class="notice-time">{{ n.created_at ? new Date(n.created_at).toLocaleString() : '时间未知' }}</time>
                <ElButton size="small" @click="archivedIds = [...archivedIds, String(n.id)]">归档</ElButton>
                <ElButton size="small" @click="togglePin(String(n.id))">
                  {{ pinnedIds.includes(String(n.id)) ? '取消置顶' : '置顶' }}
                </ElButton>
              </div>
            </div>
            <div class="chip-row mt-4">
              <ElButton size="small" @click="copyNotice(n)">复制</ElButton>
              <ElButton v-if="n.link" size="small" @click="openLink(n.link)">打开链接</ElButton>
              <!-- wo55-383 复制通知链接：只有有链接的通知才显示 -->
              <ElButton v-if="n.link" size="small" @click="copyNoticeLink(n)">复制链接</ElButton>
            </div>
            <!-- wo55-382 链接行：卡片布局无表头，链接常显（不在详情展开里） -->
            <div class="notice-link-row">
              <span class="notice-link-label">链接：</span>
              <button v-if="n.link" type="button" class="notice-link-text" :title="n.link" @click="openLink(n.link)">{{ n.link }}</button>
              <span v-else class="notice-link-none">无链接</span>
            </div>
            <details
              v-if="n.body"
              class="notice-body"
              :open="bodyExpanded[String(n.id)] ?? false"
              @toggle="(e: Event) => { bodyExpanded[String(n.id)] = (e.target as HTMLDetailsElement).open }"
            >
              <summary class="notice-summary">展开通知内容</summary>
              <p class="notice-body-text">{{ n.body }}</p>
            </details>
            <details class="notice-detail">
              <summary class="notice-detail-summary">查看接收对象</summary>
              <div class="detail-list">
                <div class="detail-row"><span>成员</span><span>{{ profiles[n.profile_id]?.display_name || profiles[n.profile_id]?.real_name || profiles[n.profile_id]?.username || '未找到对应资料' }}</span></div>
                <div class="detail-row"><span>用户名</span><span>{{ profiles[n.profile_id]?.username || '未设置' }}</span></div>
                <div class="detail-row"><span>接收者 ID</span><span>{{ n.profile_id || '未知' }}</span></div>
                <div class="detail-row"><span>通知 ID</span><span>{{ String(n.id) }}</span></div>
                <div v-if="n.link" class="detail-row"><span>站内跳转</span><span>{{ n.link }}</span></div>
              </div>
            </details>
          </article>
        </div>
      </div>

      <div v-if="loaded && shown.length > 0" class="pager">
        <ElButton size="small" :disabled="currentPage <= 1" @click="page = Math.max(1, page - 1)">上一页</ElButton>
        <span class="text-xs text-g-500">第 {{ currentPage }} 页 / 共 {{ totalPages }} 页（共 {{ shown.length }} 条）</span>
        <ElButton size="small" :disabled="currentPage >= totalPages" @click="page = Math.min(totalPages, page + 1)">下一页</ElButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface Notice {
    id: string | number
    profile_id: string
    type: string | null
    title: string | null
    body: string | null
    link: string | null
    is_read: boolean
    created_at: string
  }
  interface ProfileLite {
    id: string
    username: string | null
    display_name: string | null
    real_name: string | null
  }
  interface FailedSend {
    title: string
    body: string
    link: string
    mode: 'all' | 'manual' | 'segment'
    recipientIds: string[]
    // wo55-430/433 分群模式失败只记 segment_id，不存静态名单；重试时重新算人数。
    segmentId: string | null
    segmentName: string | null
    at: string
  }
  // wo55-430 分群行：与 admin_list_member_segments 返回一致（本文件内自用，不新建共享文件）。
  interface MemberSegment {
    id: string
    name: string
    rules: Record<string, unknown>
    is_preset: boolean
    is_enabled: boolean
    created_by: string | null
    created_at: string
    updated_at: string
    member_count: number
  }
  interface SegmentMember {
    id: string
    username: string | null
    display_name: string | null
  }
  // wo55-430 match_member_segment_by_id 返回：{count, members:[{id, username, display_name}]}（前 5 名）。
  interface SegmentMatch {
    count: number
    members: SegmentMember[]
  }

  const typeLabels: Record<string, string> = {
    comment: '评论',
    like: '点赞',
    greeting: '留言',
    notice: '公告',
    admin_message: '管理员消息',
    moderation: '纪律处理',
    love: '表白',
    love_wall: '表白墙',
    system: '系统',
    feedback: '反馈进度',
    // 工单 SLA（#55，wo55-581）：超时升级与快超时提醒的通知类型（后端写通知时用，
    // 类型名以后端契约为准，见 docs/work-order-sla-admin.md 待对齐项）。
    sla_escalation: '工单 SLA 升级',
    sla_reminder: '工单 SLA 提醒'
  }
  // 跳转路径常用预设（站内相对路径，点选填入，仍可手动改）。
  // '/discover' 已在 PR #1120 换成真实路由 /explore（发现页）。
  const linkPresets = ['/me/notifications', '/explore', '/board', '/events', '/chat']
  const noticeTemplates = [
    { key: 'announcement', label: '公告提醒', title: '公告提醒', body: '管理员群发提醒：站内发布了新的公告，请大家留意查看最新公告内容。' },
    { key: 'event', label: '活动提醒', title: '活动提醒', body: '管理员群发提醒：近期有新的社区活动，欢迎大家查看活动详情并参与。' },
    { key: 'discipline', label: '纪律提醒', title: '纪律提醒', body: '管理员群发提醒：请大家遵守社区规范，文明发言，共同维护良好的社区氛围。' },
    { key: 'welcome', label: '欢迎新人', title: '欢迎新人', body: '管理员群发提醒：欢迎新成员加入社区，请查看站内公告与活动，尽快熟悉社区。' }
  ]
  const PINNED_NOTIFICATIONS_KEY = 'qznb-admin-pinned-notifications'

  function loadPinnedNotificationIds(): string[] {
    try {
      const raw = localStorage.getItem(PINNED_NOTIFICATIONS_KEY)
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed.filter((id): id is string => typeof id === 'string')
    } catch {
      return []
    }
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function formatShanghai(iso: string): string {
    try {
      return new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    } catch {
      return iso
    }
  }

  const rows = ref<Notice[]>([])
  const profiles = ref<Record<string, ProfileLite>>({})
  const filter = ref<'all' | 'unread' | 'read'>('all')
  const query = ref('')
  const loading = ref(false)
  const loaded = ref(false)
  const people = ref<ProfileLite[]>([])
  const composeOpen = ref(false)
  // wo55-430 收件人模式：全部成员 / 手动勾选 / 选分群，三者互斥。
  const recipientMode = ref<'all' | 'manual' | 'segment'>('all')
  const selectedRecipients = ref<string[]>([])
  // wo55-430 分群下拉与实时命中人数（本文件内自己调 list/match RPC，不新建共享文件）。
  const segments = ref<MemberSegment[]>([])
  const segmentsLoading = ref(false)
  const segmentsLoadFailed = ref(false)
  const selectedSegmentId = ref('')
  const segmentMatch = ref<SegmentMatch | null>(null)
  const segmentMatchLoading = ref(false)
  const recipientQuery = ref('')
  const noticeTitle = ref('')
  const noticeBody = ref('')
  const noticeLink = ref('/me/notifications')
  const sending = ref(false)
  const archivedIds = ref<string[]>([])
  const pinnedIds = ref<string[]>(loadPinnedNotificationIds())
  const unreadTypeFilter = ref('all')
  const typeFilter = ref('all')
  const dateFilter = ref<'all' | 'today' | 'yesterday' | 'last7'>('all')
  const sortOrder = ref<'desc' | 'asc'>('desc')
  const page = ref(1)
  const pageSize = ref<20 | 50 | 'all'>(20)
  const bodyExpanded = ref<Record<string, boolean>>({})
  const adminOnly = ref(false)
  const unreadOnly = ref(false)
  const markAllReadBusy = ref(false)
  const recipientFilter = ref('all')
  const senderFilter = ref('all')
  const failedSend = ref<FailedSend | null>(null)
  const customRangeOpen = ref(false)
  const customFrom = ref('')
  const customTo = ref('')
  const bodyQuery = ref('')
  const titleQuery = ref('')
  const onlyWithLink = ref(false)
  const pinnedOnly = ref(false)
  // wo55-384 只看已归档开关
  const archivedOnly = ref(false)
  // wo55-385 角色快选：成员 id 对应角色（admin / super_admin / member），取自 admin_member_accounts
  const roleById = ref<Record<string, string>>({})
  const rolesLoaded = ref(false)
  const isSuperAdmin = ref(false)

  const readOptions = computed(() => [
    { value: 'all' as const, label: '全部', count: counts.value.all },
    { value: 'unread' as const, label: '未读', count: counts.value.unread },
    { value: 'read' as const, label: '已读', count: counts.value.read }
  ])
  const dateOptions = [
    { value: 'all' as const, label: '全部日期' },
    { value: 'today' as const, label: '今天' },
    { value: 'yesterday' as const, label: '昨天' },
    { value: 'last7' as const, label: '近 7 天' }
  ]
  const pageSizeOptions = [
    { value: 20 as const, label: '20' },
    { value: 50 as const, label: '50' },
    { value: 'all' as const, label: '全部' }
  ]

  async function load() {
    loading.value = true
    ElMessage.closeAll()
    const { data, error } = await supabase
      .from('notifications')
      .select('id,profile_id,type,title,body,link,is_read,created_at')
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) {
      ElMessage.error('通知中心读取失败：当前管理员可能没有 notifications 表的读取权限。为保护用户隐私，本页不会尝试绕过数据库权限。')
      loading.value = false
      loaded.value = true
      return
    }
    const next = (data || []) as Notice[]
    rows.value = next
    const { data: joinedPeople, error: peopleListError } = await supabase
      .from('profiles')
      .select('id,username,display_name,real_name')
      .eq('joined', true)
      .order('created_at', { ascending: false })
      .limit(1000)
    if (!peopleListError) people.value = (joinedPeople || []) as ProfileLite[]
    // wo55-385 角色名单取自 admin_member_accounts（返回含 id / role）；该 RPC 仅超管可调，
    // 非超管会报 forbidden，这里静默失败、按钮置灰并写清原因，不打断列表展示、不改权限口径。
    const { data: accounts } = await supabase.rpc('admin_member_accounts')
    if (Array.isArray(accounts)) {
      const map: Record<string, string> = {}
      ;(accounts as Array<{ id?: unknown; role?: unknown }>).forEach((r) => {
        if (typeof r?.id === 'string' && typeof r?.role === 'string') map[r.id] = r.role
      })
      roleById.value = map
      rolesLoaded.value = true
    }
    const { data: myRole } = await supabase.rpc('my_role')
    isSuperAdmin.value = myRole === 'super_admin'
    // 成员管理页「给已选成员发通知」的 handoff：读到即预填收件人并打开发送表单；只认已加入成员 id，用后清除该键。
    try {
      const raw = localStorage.getItem('qznb-admin-notify-recipients')
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed)) {
          const joinedIds = new Set(((joinedPeople || []) as ProfileLite[]).map((p) => p.id))
          const ids = parsed.filter((id): id is string => typeof id === 'string' && joinedIds.has(id)).slice(0, 100)
          if (ids.length) {
            selectedRecipients.value = ids
            recipientMode.value = 'manual'
            composeOpen.value = true
            ElMessage.info(`已从成员管理带入 ${ids.length} 位收件人，请填写标题与正文后发送。`)
          }
        }
        localStorage.removeItem('qznb-admin-notify-recipients')
      }
    } catch {
      /* handoff 读失败不打断列表展示 */
    }
    const ids = [...new Set(next.map((n) => n.profile_id).filter(Boolean))]
    if (ids.length) {
      const { data: ps, error: peopleError } = await supabase.from('profiles').select('id,username,display_name,real_name').in('id', ids)
      if (!peopleError) {
        profiles.value = Object.fromEntries(((ps || []) as ProfileLite[]).map((p) => [p.id, p]))
      }
    } else profiles.value = {}
    loading.value = false
    loaded.value = true
  }

  onMounted(() => {
    void load()
    void loadSegments()
  })

  const recipientModeHint = computed(() =>
    recipientMode.value === 'all'
      ? '当前模式：全部成员（最多 1000 人）'
      : recipientMode.value === 'manual'
        ? '当前模式：手动勾选（最多 100 人）'
        : '当前模式：选分群（按分群实时计算收件人）'
  )

  const selectedSegmentName = computed(() => segments.value.find((s) => s.id === selectedSegmentId.value)?.name ?? '')

  const segmentMatchMembersText = computed(() =>
    (segmentMatch.value?.members ?? []).map((m) => m.display_name || m.username || m.id.slice(0, 8)).join('、')
  )

  /** wo55-430 切收件模式时清空另两种的选择。 */
  function setRecipientMode(mode: 'all' | 'manual' | 'segment'): void {
    recipientMode.value = mode
    if (mode === 'all') {
      selectedRecipients.value = []
      selectedSegmentId.value = ''
      segmentMatch.value = null
    } else if (mode === 'manual') {
      selectedSegmentId.value = ''
      segmentMatch.value = null
    } else {
      selectedRecipients.value = []
    }
  }

  /** wo55-430 分群 RPC 未就绪（函数不存在）时给明确提示，不静默失败；其余错误展示后端原文。 */
  function segmentRpcErr(e: unknown): string {
    const code = (e as { code?: unknown } | null)?.code
    const msg = errMsg(e)
    if (code === 'PGRST202' || msg.includes('Could not find the function')) return '分群功能后端未就绪：' + msg
    return msg
  }

  /** wo55-430 分群下拉：只列 is_enabled=true 的分群（超管与普通管理员都能调）。 */
  async function loadSegments(): Promise<void> {
    segmentsLoading.value = true
    segmentsLoadFailed.value = false
    const { data, error } = await supabase.rpc('admin_list_member_segments')
    segmentsLoading.value = false
    if (error) {
      segmentsLoadFailed.value = true
      ElMessage.error('分群列表加载失败：' + segmentRpcErr(error))
      return
    }
    // 契约返回数组行；另兼容 {rows:[...]} 包一层写法（字段以契约的 is_enabled/member_count 为准）。
    const raw = Array.isArray(data) ? data : ((data as { rows?: unknown } | null)?.rows ?? [])
    if (!Array.isArray(raw)) {
      segmentsLoadFailed.value = true
      ElMessage.error('分群列表加载失败：返回格式异常。')
      return
    }
    segments.value = (raw as Array<Record<string, unknown>>)
      .map((r) => ({
        id: typeof r.id === 'string' ? r.id : '',
        name: typeof r.name === 'string' ? r.name : '',
        rules: (r.rules as Record<string, unknown>) || {},
        is_preset: r.is_preset === true,
        is_enabled: (r.is_enabled as boolean | undefined) ?? (r.enabled as boolean | undefined) ?? false,
        created_by: typeof r.created_by === 'string' ? r.created_by : null,
        created_at: typeof r.created_at === 'string' ? r.created_at : '',
        updated_at: typeof r.updated_at === 'string' ? r.updated_at : '',
        member_count:
          typeof r.member_count === 'number' ? r.member_count : typeof r.match_count === 'number' ? r.match_count : 0
      }))
      .filter((s) => s.id && s.is_enabled)
  }

  /** wo55-430/433 调 match_member_segment_by_id 实时算人数与前 5 名（不存静态名单）；失败返回 null。 */
  async function matchSegmentById(segmentId: string): Promise<SegmentMatch | null> {
    const { data, error } = await supabase.rpc('match_member_segment_by_id', { p_segment_id: segmentId })
    if (error) {
      ElMessage.error('分群人数计算失败：' + segmentRpcErr(error))
      return null
    }
    const payload = data as { count?: unknown; members?: unknown } | null
    if (!payload || typeof payload.count !== 'number' || !Array.isArray(payload.members)) {
      ElMessage.error('分群人数计算失败：返回格式异常。')
      return null
    }
    return {
      count: payload.count,
      members: (payload.members as Array<Record<string, unknown>>).slice(0, 5).map((m) => ({
        id: typeof m.id === 'string' ? m.id : '',
        username: typeof m.username === 'string' ? m.username : null,
        display_name: typeof m.display_name === 'string' ? m.display_name : null
      }))
    }
  }

  /** wo55-430 选分群后实时算人数。 */
  async function onSegmentChange(): Promise<void> {
    if (!selectedSegmentId.value) {
      segmentMatch.value = null
      return
    }
    segmentMatchLoading.value = true
    segmentMatch.value = await matchSegmentById(selectedSegmentId.value)
    segmentMatchLoading.value = false
  }

  watch(
    [filter, typeFilter, dateFilter, sortOrder, query, pageSize, adminOnly, unreadOnly, recipientFilter, senderFilter, customRangeOpen, customFrom, customTo, bodyQuery, titleQuery, onlyWithLink, unreadTypeFilter, pinnedOnly, archivedOnly],
    () => {
      page.value = 1
    }
  )

  const counts = computed(() => ({
    all: rows.value.length,
    unread: rows.value.filter((n) => !n.is_read).length,
    read: rows.value.filter((n) => n.is_read).length,
    adminSent: rows.value.filter((n) => n.type === 'notice' || n.type === 'admin_message').length
  }))

  const typeCounts = computed(() => {
    const next: Record<string, number> = Object.fromEntries(Object.keys(typeLabels).map((k) => [k, 0]))
    let unknown = 0
    rows.value.forEach((n) => {
      const key = n.type || ''
      if (key && key in next) next[key] += 1
      else unknown += 1
    })
    return { byType: next, unknown }
  })

  const linkedCount = computed(() => rows.value.filter((n) => (n.link || '').trim()).length)
  const pinnedCount = computed(() => rows.value.filter((n) => pinnedIds.value.includes(String(n.id))).length)

  const unreadTypeCounts = computed(() => {
    const byType: Record<string, number> = Object.fromEntries(Object.keys(typeLabels).map((k) => [k, 0]))
    let unknown = 0
    let total = 0
    rows.value.forEach((n) => {
      if (n.is_read) return
      total += 1
      const key = n.type || ''
      if (key && key in byType) byType[key] += 1
      else unknown += 1
    })
    return { byType, unknown, total }
  })

  const todayCount = computed(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    return rows.value.filter((n) => n.created_at && new Date(n.created_at).getTime() >= start.getTime()).length
  })

  function recipientDisplayName(id: string): string {
    const p = profiles.value[id]
    if (p) return p.display_name || p.real_name || p.username || id.slice(0, 8)
    const person = people.value.find((item) => item.id === id)
    return person?.display_name || person?.real_name || person?.username || id.slice(0, 8)
  }

  function personName(id: string): string {
    const person = people.value.find((p) => p.id === id)
    return person?.display_name || person?.real_name || person?.username || id.slice(0, 8)
  }

  const filteredPeople = computed(() => {
    const q = recipientQuery.value.trim().toLocaleLowerCase()
    return people.value.filter(
      (p) => !q || [p.username, p.display_name, p.real_name, p.id].filter(Boolean).join(' ').toLocaleLowerCase().includes(q)
    )
  })

  function toggleRecipient(id: string) {
    if (selectedRecipients.value.includes(id)) {
      selectedRecipients.value = selectedRecipients.value.filter((value) => value !== id)
      return
    }
    if (selectedRecipients.value.length >= 100) {
      ElMessage.warning('指定收件人最多 100 个。')
      return
    }
    selectedRecipients.value = [...selectedRecipients.value, id]
  }

  function selectAllRecipients() {
    if (!people.value.length) return ElMessage.warning('成员名单尚未成功加载，或目前没有已加入成员，暂不能发送。')
    if (people.value.length > 100) {
      selectedRecipients.value = people.value.slice(0, 100).map((p) => p.id)
      ElMessage.info('指定收件人最多 100 个，已选前 100 位成员。')
      return
    }
    selectedRecipients.value = people.value.map((p) => p.id)
  }

  async function confirmSend(message: string, confirmText: string): Promise<boolean> {
    try {
      await ElMessageBox.confirm(message, '确认操作', { confirmButtonText: confirmText, cancelButtonText: '取消', type: 'warning' })
      return true
    } catch {
      return false
    }
  }

  async function sendNotification() {
    if (!noticeTitle.value.trim() || noticeTitle.value.trim().length > 120) return ElMessage.warning('通知标题需填写，且不超过 120 字。')
    if (!noticeBody.value.trim() || noticeBody.value.trim().length > 2000) return ElMessage.warning('通知正文需填写，且不超过 2000 字。')
    const link = noticeLink.value.trim() || '/me/notifications'
    if (!link.startsWith('/') || link.startsWith('//') || link.length > 300) return ElMessage.warning('跳转地址必须是站内相对路径。')
    // wo55-430/433 分群模式：发送前再调一次 match 刷新人数（433），再调分群发送 RPC；0 人不许发送。
    if (recipientMode.value === 'segment') {
      const seg = segments.value.find((s) => s.id === selectedSegmentId.value)
      if (!seg) return ElMessage.warning('请先选择一个分群。')
      const match = await matchSegmentById(seg.id)
      if (!match) return
      if (match.count === 0) return ElMessage.warning('该分群当前没有成员，无法发送。')
      if (
        !(await confirmSend(`确认发送站内通知：本次将发给 ${match.count} 人（分群「${seg.name}」）。发送后无法撤回。`, '确认发送'))
      )
        return
      sending.value = true
      const { data: sent, error } = await supabase.rpc('admin_send_notification_to_segment', {
        p_segment_id: seg.id,
        p_title: noticeTitle.value.trim(),
        p_body: noticeBody.value.trim(),
        p_link: link
      })
      sending.value = false
      if (error) {
        // 分群模式失败只记 segment_id，重试时重新算人数。
        failedSend.value = {
          title: noticeTitle.value.trim(),
          body: noticeBody.value.trim(),
          link,
          mode: 'segment',
          recipientIds: [],
          segmentId: seg.id,
          segmentName: seg.name,
          at: new Date().toISOString()
        }
        ElMessage.error('发送站内通知失败：' + segmentRpcErr(error))
        return
      }
      failedSend.value = null
      ElMessage.success('站内通知已创建，成功写入 ' + sent + ' 位成员的通知列表。手机推送或邮件送达不在本功能范围内。')
      noticeTitle.value = ''
      noticeBody.value = ''
      noticeLink.value = '/me/notifications'
      selectedRecipients.value = []
      selectedSegmentId.value = ''
      segmentMatch.value = null
      composeOpen.value = false
      await load()
      return
    }
    if (!people.value.length) return ElMessage.warning('成员名单尚未成功加载，或目前没有已加入成员，暂不能发送。')
    if (recipientMode.value === 'manual' && !selectedRecipients.value.length) return ElMessage.warning('请先选择收件成员。')
    const isAll = recipientMode.value === 'all'
    const recipientCount = isAll ? people.value.length : selectedRecipients.value.length
    if (isAll && recipientCount > 1000) return ElMessage.warning('全体发送人数超过 1000，请改为分批指定成员。')
    if (
      !(await confirmSend(
        '确认向' + (isAll ? '全部已加入成员' : '选中的 ' + recipientCount + ' 位成员') + '发送站内通知？发送后无法撤回。',
        '确认发送'
      ))
    )
      return
    sending.value = true
    const { data: sent, error } = await supabase.rpc('admin_send_notification_campaign', {
      p_title: noticeTitle.value.trim(),
      p_body: noticeBody.value.trim(),
      p_link: link,
      p_recipient_ids: isAll ? undefined : selectedRecipients.value
    })
    sending.value = false
    if (error) {
      // 发送失败时把本次内容与收件人留下来，供重试面板重发（不写库、不丢内容）。
      failedSend.value = {
        title: noticeTitle.value.trim(),
        body: noticeBody.value.trim(),
        link,
        mode: recipientMode.value,
        recipientIds: [...selectedRecipients.value],
        segmentId: null,
        segmentName: null,
        at: new Date().toISOString()
      }
      ElMessage.error('发送站内通知失败：' + errMsg(error))
      return
    }
    failedSend.value = null
    ElMessage.success('站内通知已创建，成功写入 ' + sent + ' 位成员的通知列表。手机推送或邮件送达不在本功能范围内。')
    noticeTitle.value = ''
    noticeBody.value = ''
    noticeLink.value = '/me/notifications'
    selectedRecipients.value = []
    selectedSegmentId.value = ''
    segmentMatch.value = null
    composeOpen.value = false
    await load()
  }

  async function retryFailedSend() {
    if (!failedSend.value) return
    const failed = failedSend.value
    // wo55-430/433 分群模式重试：按 segment_id 重新算人数，不用存下的静态名单。
    if (failed.mode === 'segment' && failed.segmentId) {
      const seg = segments.value.find((s) => s.id === failed.segmentId)
      if (!seg) return ElMessage.warning('该分群已不存在或分群列表未加载，无法重试发送。')
      const match = await matchSegmentById(seg.id)
      if (!match) return
      if (match.count === 0) return ElMessage.warning('该分群当前没有成员，无法重试发送。')
      if (
        !(await confirmSend(`确认重试发送站内通知：本次将发给 ${match.count} 人（分群「${seg.name}」）。发送后无法撤回。`, '重试发送'))
      )
        return
      sending.value = true
      const { data: sent, error } = await supabase.rpc('admin_send_notification_to_segment', {
        p_segment_id: seg.id,
        p_title: failed.title,
        p_body: failed.body,
        p_link: failed.link
      })
      sending.value = false
      if (error) {
        failedSend.value = { ...failed, at: new Date().toISOString() }
        ElMessage.error('重试发送失败：' + segmentRpcErr(error))
        return
      }
      failedSend.value = null
      ElMessage.success('重试发送成功，成功写入 ' + sent + ' 位成员的通知列表。')
      await load()
      return
    }
    if (
      !(await confirmSend('确认按上次失败的内容重新发送站内通知？收件人与上次相同，发送后无法撤回。', '重试发送'))
    )
      return
    sending.value = true
    const { data: sent, error } = await supabase.rpc('admin_send_notification_campaign', {
      p_title: failed.title,
      p_body: failed.body,
      p_link: failed.link,
      p_recipient_ids: failed.mode === 'all' ? undefined : failed.recipientIds
    })
    sending.value = false
    if (error) {
      failedSend.value = { ...failed, at: new Date().toISOString() }
      ElMessage.error('重试发送失败：' + errMsg(error))
      return
    }
    failedSend.value = null
    ElMessage.success('重试发送成功，成功写入 ' + sent + ' 位成员的通知列表。')
    await load()
  }

  function senderOf(n: Notice): string {
    if (n.type === 'notice' || n.type === 'admin_message' || n.type === 'moderation') return 'admin'
    if (n.type === 'system' || n.type === 'feedback') return 'system'
    if (n.type === 'comment' || n.type === 'like' || n.type === 'greeting' || n.type === 'love' || n.type === 'love_wall') return 'member'
    return '__other__'
  }
  const senderLabels: Record<string, string> = { admin: '管理员', system: '系统', member: '成员触发', __other__: '其他' }
  const senderOptions = computed(() => {
    const countsMap = new Map<string, number>()
    rows.value.forEach((n) => {
      const key = senderOf(n)
      countsMap.set(key, (countsMap.get(key) ?? 0) + 1)
    })
    return (['admin', 'system', 'member', '__other__'] as const)
      .filter((key) => (countsMap.get(key) ?? 0) > 0)
      .map((key) => ({ key, label: senderLabels[key], count: countsMap.get(key) ?? 0 }))
  })

  const recipientOptions = computed(() => {
    const byId = new Map<string, string>()
    people.value.forEach((person) => byId.set(person.id, person.display_name || person.real_name || person.username || person.id.slice(0, 8)))
    rows.value.forEach((n) => {
      if (n.profile_id && !byId.has(n.profile_id)) byId.set(n.profile_id, recipientDisplayName(n.profile_id))
    })
    return [...byId.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  })

  const topRecipients = computed(() => {
    const countsMap = new Map<string, number>()
    shown.value.forEach((n) => {
      if (n.profile_id) countsMap.set(n.profile_id, (countsMap.get(n.profile_id) ?? 0) + 1)
    })
    return [...countsMap.entries()]
      .map(([id, count]) => ({ id, count, name: recipientDisplayName(id) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
  })

  const shown = computed(() => {
    const q = query.value.trim().toLocaleLowerCase()
    const bq = bodyQuery.value.trim().toLocaleLowerCase()
    const tq = titleQuery.value.trim().toLocaleLowerCase()
    const startOf = (d: Date) => {
      const c = new Date(d)
      c.setHours(0, 0, 0, 0)
      return c.getTime()
    }
    const today = startOf(new Date())
    const list = rows.value.filter((n) => {
      // wo55-384 只看已归档：开启后只显示本次查看已归档的条目；关闭恢复原有“归档即隐藏”逻辑
      if (archivedOnly.value) {
        if (!archivedIds.value.includes(String(n.id))) return false
      } else if (archivedIds.value.includes(String(n.id))) return false
      if (recipientFilter.value !== 'all' && n.profile_id !== recipientFilter.value) return false
      if (senderFilter.value !== 'all' && senderOf(n) !== senderFilter.value) return false
      if (filter.value === 'unread' && n.is_read) return false
      if (filter.value === 'read' && !n.is_read) return false
      if (unreadOnly.value && n.is_read) return false
      if (unreadTypeFilter.value !== 'all') {
        if (n.is_read) return false
        if (unreadTypeFilter.value === '__unknown__') {
          if (n.type && n.type in typeLabels) return false
        } else if (n.type !== unreadTypeFilter.value) return false
      }
      if (adminOnly.value && n.type !== 'notice' && n.type !== 'admin_message') return false
      if (onlyWithLink.value && !(n.link || '').trim()) return false
      if (pinnedOnly.value && !pinnedIds.value.includes(String(n.id))) return false
      if (typeFilter.value !== 'all') {
        if (typeFilter.value === '__unknown__') {
          if (n.type && n.type in typeLabels) return false
        } else if (n.type !== typeFilter.value) return false
      }
      if (customRangeOpen.value) {
        const t = n.created_at ? new Date(n.created_at).getTime() : 0
        if (customFrom.value && t < new Date(customFrom.value).getTime()) return false
        if (customTo.value && t > new Date(customTo.value).getTime()) return false
      } else if (dateFilter.value !== 'all') {
        const t = n.created_at ? startOf(new Date(n.created_at)) : 0
        if (dateFilter.value === 'today' && t < today) return false
        if (dateFilter.value === 'yesterday' && (t < today - 864e5 || t >= today)) return false
        if (dateFilter.value === 'last7' && t < today - 6 * 864e5) return false
      }
      if (bq && !(n.body || '').toLocaleLowerCase().includes(bq)) return false
      if (tq && !(n.title || '').toLocaleLowerCase().includes(tq)) return false
      if (!q) return true
      const p = profiles.value[n.profile_id]
      return [n.title, n.body, n.type, n.profile_id, p?.username, p?.display_name, p?.real_name]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase()
        .includes(q)
    })
    list.sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : 0
      const tb = b.created_at ? new Date(b.created_at).getTime() : 0
      return sortOrder.value === 'desc' ? tb - ta : ta - tb
    })
    return list
  })

  const typeDistribution = computed(() => {
    const total = shown.value.length
    const distRows = Object.entries(typeLabels)
      .map(([key, label]) => ({ key, label, count: shown.value.filter((n) => n.type === key).length }))
      .filter((item) => item.count > 0)
    const unknown = shown.value.filter((n) => !(n.type && n.type in typeLabels)).length
    if (unknown > 0) distRows.push({ key: '__unknown__', label: '未分类', count: unknown })
    return { total, rows: distRows.sort((a, b) => b.count - a.count) }
  })

  const totalPages = computed(() => (pageSize.value === 'all' ? 1 : Math.max(1, Math.ceil(shown.value.length / pageSize.value))))
  const currentPage = computed(() => Math.min(page.value, totalPages.value))
  const paged = computed(() => {
    if (pageSize.value === 'all') return shown.value
    return shown.value.slice((currentPage.value - 1) * pageSize.value, currentPage.value * pageSize.value)
  })

  const unreadShownCount = computed(() => shown.value.filter((n) => !n.is_read).length)

  function exportNoticesCsv(list: Notice[], fileLabel: string, doneMsg: string) {
    const escapeCell = (value: string) => '"' + value.replace(/"/g, '""') + '"'
    const lines = [['时间', '类型', '标题', '接收成员', '已读状态', '链接'].map(escapeCell).join(',')]
    list.forEach((n) => {
      const p = profiles.value[n.profile_id]
      lines.push(
        [
          n.created_at ? new Date(n.created_at).toLocaleString() : '时间未知',
          typeLabels[n.type || ''] || n.type || '未分类',
          n.title || '（无标题）',
          p?.display_name || p?.real_name || p?.username || n.profile_id || '未知',
          n.is_read ? '已读' : '未读',
          n.link || ''
        ]
          .map(escapeCell)
          .join(',')
      )
    })
    const d = new Date()
    const stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '通知中心' + (fileLabel ? '-' + fileLabel : '') + '-' + stamp + '.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success(doneMsg)
  }

  function exportCsv() {
    exportNoticesCsv(shown.value, '', '已导出当前筛选的 ' + shown.value.length + ' 条通知为 CSV。')
  }

  function exportUnreadCsv() {
    const unread = shown.value.filter((n) => !n.is_read)
    if (!unread.length) {
      ElMessage.info('当前筛选结果里没有未读通知可导出。')
      return
    }
    exportNoticesCsv(unread, '未读', '已导出当前筛选结果里的 ' + unread.length + ' 条未读通知为 CSV。')
  }

  async function copyText(text: string, okMsg: string) {
    try {
      await navigator.clipboard.writeText(text)
      ElMessage.success(okMsg)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        ElMessage.success(okMsg)
      } catch {
        ElMessage.error('复制失败：当前浏览器不允许访问剪贴板，请手动复制。')
      }
      ta.remove()
    }
  }

  async function copyNotice(n: Notice) {
    const text = (n.title || '（无标题）') + (n.body ? '\n' + n.body : '')
    await copyText(text, '已复制该条通知的标题与正文。')
  }

  // wo55-383 复制通知链接：只复制链接文本，不带标题正文
  async function copyNoticeLink(n: Notice) {
    const link = (n.link || '').trim()
    if (!link) return
    await copyText(link, '通知链接已复制。')
  }

  function openLink(link: string) {
    window.open(link, '_blank', 'noopener,noreferrer')
  }

  function togglePin(id: string) {
    const next = pinnedIds.value.includes(id) ? pinnedIds.value.filter((value) => value !== id) : [...pinnedIds.value, id]
    try {
      localStorage.setItem(PINNED_NOTIFICATIONS_KEY, JSON.stringify(next))
    } catch {
      /* 本机存不下只影响置顶，不阻断列表 */
    }
    pinnedIds.value = next
  }

  function archiveAllRead() {
    const readIds = shown.value.filter((n) => n.is_read).map((n) => String(n.id))
    if (!readIds.length) return ElMessage.info('当前筛选结果里没有已读通知可归档。')
    archivedIds.value = [...new Set([...archivedIds.value, ...readIds])]
    ElMessage.success('已归档当前筛选结果里的 ' + readIds.length + ' 条已读通知（仅本次查看隐藏，不删数据、不改已读状态）。')
  }

  // 一键全部标记已读：复用成员端 markNotificationRead 的单条写法（notifications 表
  // 直 update is_read=true）。注意权限口径：迁移里的 nt_upd 策略只允许改
  // profile_id = 本人的行，他人名下的通知行会返回 0 行、计入失败并如实提示；
  // 要管理员能改全站通知需另立 RPC/迁移线，本项不新增后端、不改 RLS。
  async function markAllRead() {
    const targets = shown.value.filter((n) => !n.is_read)
    if (!targets.length) return ElMessage.info('当前筛选结果里没有未读通知。')
    markAllReadBusy.value = true
    let ok = 0
    let failed = 0
    for (const n of targets) {
      const { data, error } = await supabase.from('notifications').update({ is_read: true }).eq('id', Number(n.id)).select('id')
      if (error || !data || data.length === 0) failed += 1
      else ok += 1
    }
    markAllReadBusy.value = false
    await load()
    ElMessage.success(
      failed === 0
        ? `已全部标记已读：${ok} 条。`
        : `标记已读完成：成功 ${ok} 条，失败 ${failed} 条（失败的可能是他人名下的通知，当前权限只允许改自己的行）。`
    )
  }

  const pagedBodyIds = computed(() => paged.value.filter((n) => n.body).map((n) => String(n.id)))
  const allBodyExpanded = computed(() => pagedBodyIds.value.length > 0 && pagedBodyIds.value.every((id) => bodyExpanded.value[id]))
  function toggleExpandAll() {
    const next = !allBodyExpanded.value
    const copy = { ...bodyExpanded.value }
    pagedBodyIds.value.forEach((id) => {
      copy[id] = next
    })
    bodyExpanded.value = copy
  }

  // wo55-385 角色快选：按 admin_member_accounts 的 role 字段计数；只在已加入成员里取
  const adminRoleCount = computed(() => people.value.filter((p) => roleById.value[p.id] === 'admin').length)
  const superAdminRoleCount = computed(() => people.value.filter((p) => roleById.value[p.id] === 'super_admin').length)
  const adminRoleButtonTitle = computed(() =>
    !rolesLoaded.value
      ? '角色名单尚未成功加载（仅超管可读），暂不能按角色快选'
      : adminRoleCount.value === 0
        ? '已加入成员里暂无管理员'
        : '只选全部管理员收件人'
  )
  const superAdminRoleButtonTitle = computed(() =>
    !isSuperAdmin.value
      ? '仅超管可用：当前账号不是超管，无法按超管角色快选'
      : !rolesLoaded.value
        ? '角色名单尚未成功加载，暂不能按角色快选'
        : superAdminRoleCount.value === 0
          ? '已加入成员里暂无超管'
          : '只选全部超管收件人'
  )

  function selectByRole(role: 'admin' | 'super_admin') {
    if (!rolesLoaded.value) return ElMessage.warning('角色名单尚未成功加载（仅超管可读），暂不能按角色快选。')
    const label = role === 'admin' ? '管理员' : '超管'
    const ids = people.value.filter((p) => roleById.value[p.id] === role).map((p) => p.id)
    if (!ids.length) return ElMessage.info('已加入成员里暂无' + label + '。')
    if (ids.length > 100) {
      selectedRecipients.value = ids.slice(0, 100)
      ElMessage.info('指定收件人最多 100 个，已选前 100 位' + label + '。')
      return
    }
    selectedRecipients.value = ids
    ElMessage.success('已选 ' + ids.length + ' 位' + label + '。')
  }

  const hasActiveFilters = computed(
    () =>
      filter.value !== 'all' ||
      query.value.trim() !== '' ||
      bodyQuery.value.trim() !== '' ||
      titleQuery.value.trim() !== '' ||
      typeFilter.value !== 'all' ||
      dateFilter.value !== 'all' ||
      customRangeOpen.value ||
      customFrom.value !== '' ||
      customTo.value !== '' ||
      sortOrder.value !== 'desc' ||
      adminOnly.value ||
      unreadOnly.value ||
      recipientFilter.value !== 'all' ||
      senderFilter.value !== 'all' ||
      unreadTypeFilter.value !== 'all' ||
      onlyWithLink.value ||
      pinnedOnly.value ||
      archivedOnly.value
  )

  function clearAllFilters() {
    filter.value = 'all'
    query.value = ''
    bodyQuery.value = ''
    titleQuery.value = ''
    typeFilter.value = 'all'
    dateFilter.value = 'all'
    customRangeOpen.value = false
    customFrom.value = ''
    customTo.value = ''
    sortOrder.value = 'desc'
    adminOnly.value = false
    unreadOnly.value = false
    recipientFilter.value = 'all'
    senderFilter.value = 'all'
    unreadTypeFilter.value = 'all'
    onlyWithLink.value = false
    pinnedOnly.value = false
    archivedOnly.value = false
    ElMessage.success('已清除全部筛选，恢复默认排序（最新在前）。')
  }

  function toggleCustomRange() {
    if (!customRangeOpen.value) {
      dateFilter.value = 'all'
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      customFrom.value = start.toISOString().slice(0, 19)
      customTo.value = new Date().toISOString().slice(0, 19)
    }
    customRangeOpen.value = !customRangeOpen.value
  }

  const grouped = computed(() => {
    const startOf = (d: Date) => {
      const c = new Date(d)
      c.setHours(0, 0, 0, 0)
      return c.getTime()
    }
    const today = startOf(new Date())
    const pinnedSet = new Set(pinnedIds.value)
    const pinnedItems = paged.value.filter((n) => pinnedSet.has(String(n.id)))
    const groups: { label: string; items: Notice[] }[] = [
      { label: '今天', items: [] },
      { label: '昨天', items: [] },
      { label: '更早', items: [] }
    ]
    paged.value
      .filter((n) => !pinnedSet.has(String(n.id)))
      .forEach((n) => {
        const t = n.created_at ? startOf(new Date(n.created_at)) : 0
        if (t >= today) groups[0].items.push(n)
        else if (t >= today - 864e5) groups[1].items.push(n)
        else groups[2].items.push(n)
      })
    return [...(pinnedItems.length ? [{ label: '已置顶', items: pinnedItems }] : []), ...groups.filter((g) => g.items.length > 0)]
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

  .compose-form {
    display: grid;
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  .field-label {
    font-size: 12.5px;
    margin-bottom: var(--deai-space-1);
  }

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .recipient-list {
    max-height: 150px;
    overflow-y: auto;
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    padding: var(--deai-space-1) var(--deai-space-1);
  }

  .recipient-row {
    display: block;
    padding: 4px 0;
    cursor: pointer;
  }

  .retry-panel {
    border-color: rgba(190, 18, 60, 0.4);
  }

  .dist-list {
    display: grid;
    gap: var(--deai-space-1);
    margin-top: 8px;
  }

  .dist-row {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
    text-align: left;
    font-size: 12.5px;
    color: var(--el-text-color-primary);
  }

  .dist-label {
    width: 76px;
    flex-shrink: 0;
  }

  .dist-bar {
    flex: 1;
    height: 8px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.06);
    overflow: hidden;
  }

  .dist-fill {
    display: block;
    height: 100%;
    background: rgba(22, 119, 255, 0.55);
    border-radius: 4px;
  }

  .dist-count {
    width: 92px;
    flex-shrink: 0;
    text-align: right;
    color: var(--el-text-color-secondary);
  }

  .filter-block {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-2);
  }

  .search-input {
    width: 260px;
    max-width: 100%;
  }

  .switch-label {
    display: inline-flex;
    gap: var(--deai-space-1);
    align-items: center;
    font-size: 12.5px;
    cursor: pointer;
  }

  .custom-range {
    display: grid;
    gap: var(--deai-space-1);
    margin-top: 8px;
  }

  .top-recipients {
    margin-top: var(--deai-space-2);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .date-group {
    margin-top: var(--deai-space-2);
  }

  .group-label {
    color: var(--el-text-color-secondary);
    font-size: 11px;
    font-weight: 700;
    margin: var(--deai-space-2) 0 var(--deai-space-1);
  }

  .notice-list {
    display: grid;
    gap: var(--deai-space-1);
  }

  .notice-card {
    padding: var(--deai-space-2);
    margin-bottom: 0;
  }

  .notice-head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: flex-start;
  }

  .notice-title-wrap {
    min-width: 0;
  }

  .notice-title {
    font-weight: 750;
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .notice-side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: var(--deai-space-1);
    flex-shrink: 0;
  }

  .notice-time {
    color: var(--el-text-color-secondary);
    font-size: 10px;
    white-space: nowrap;
  }

  /* wo55-382 链接行：常显于卡片内，链接可点开、无链接显示“无链接” */
  .notice-link-row {
    display: flex;
    gap: 4px;
    align-items: baseline;
    margin-top: 8px;
    font-size: 12px;
  }

  .notice-link-label {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .notice-link-text {
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
    text-align: left;
    font-size: 12px;
    color: #ec4899;
    overflow-wrap: anywhere;
  }

  .notice-link-text:hover {
    text-decoration: underline;
  }

  .notice-link-none {
    color: var(--el-text-color-secondary);
  }

  .notice-body {
    margin-top: var(--deai-space-1);
    border-top: 1px solid rgba(0, 0, 0, 0.08);
    padding-top: var(--deai-space-1);
  }

  .notice-summary {
    cursor: pointer;
    color: #ec4899;
    font-size: 12px;
  }

  .notice-body-text {
    margin-top: var(--deai-space-1);
    font-size: 13px;
    line-height: 1.7;
    overflow-wrap: anywhere;
  }

  .notice-detail {
    margin-top: 8px;
  }

  .notice-detail-summary {
    cursor: pointer;
    color: var(--el-text-color-secondary);
    font-size: 11px;
  }

  .detail-list {
    margin-top: var(--deai-space-1);
    display: grid;
    gap: 4px;
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
    font-size: 12px;
  }

  .detail-row span:first-child {
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .detail-row span:last-child {
    overflow-wrap: anywhere;
    text-align: right;
  }

  .pager {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    margin-top: 16px;
  }

  /* wo55-430 去成员分群页新建：真链接，指向 /admin/members/segments。 */
  .sort-icon {
    vertical-align: -2px;
  }

  .segment-create-link {
    font-size: 12px;
    color: var(--el-color-primary);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
