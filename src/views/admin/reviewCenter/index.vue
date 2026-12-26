<template>
  <div class="admin-review-center-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <h3 class="text-base font-bold">审核中心</h3>
        <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>
      <p class="text-xs text-g-500 mt-2">
        表白、歌声、段位、举报、反馈、申诉、审批、开盒、防护命中、被藏动态的待办都在这里，按提交时间从早到晚排，在一处审完。
        {{ counts.all > 0 ? `当前共 ${counts.all} 件待办。` : '当前没有待办。' }}
        已处理的历史仍在各原栏目里查看。
      </p>
      <p v-if="banner" class="banner">{{ banner }}</p>

      <!-- 待处理积压统计卡 -->
      <div class="stat-cards">
        <button
          type="button"
          class="stat-mini-card"
          :class="{ active: filter === 'all' && !onlyBacklog72 && !onlyOverdue && waitBucketFilter === 'all' }"
          @click="filter = 'all'; onlyBacklog72 = false; onlyOverdue = false; waitBucketFilter = 'all'"
        >
          <div class="text-xs text-g-500">待办总数</div>
          <div class="stat-mini-value">{{ backlogStats.total }} 件</div>
          <div class="text-xs text-g-500">点按查看全部待办</div>
        </button>
        <button
          type="button"
          class="stat-mini-card"
          :class="{ active: onlyBacklog72 }"
          @click="onlyBacklog72 ? (onlyBacklog72 = false) : (filter = 'all', onlyBacklog72 = true, onlyOverdue = false, waitBucketFilter = 'all')"
        >
          <div class="text-xs text-g-500">超期积压</div>
          <div class="stat-mini-value">{{ backlogStats.backlog72 }} 件</div>
          <div class="text-xs text-g-500">等待超过 72 小时，点按只看积压</div>
        </button>
      </div>

      <!-- 种类筛选 -->
      <div class="toolbar">
        <ElButton
          v-for="[k, label] in filterDefs"
          :key="k"
          :type="filter === k ? 'primary' : 'default'"
          size="small"
          @click="setFilter(k)"
        >
          {{ label }}{{ counts[k] ? `（${counts[k]}）` : '' }}
        </ElButton>
      </div>

      <!-- 举报：处理结果 -->
      <template v-if="filter === 'report'">
        <div class="toolbar">
          <span class="text-xs text-g-500">处理结果：</span>
          <ElButton size="small" :type="reportOutcomeFilter === 'all' ? 'primary' : 'default'" @click="reportOutcomeFilter = 'all'; personFilter = 'all'">
            全部（{{ reportOutcomeCounts.pending + reportOutcomeCounts.done + reportOutcomeCounts.rejected }}）
          </ElButton>
          <ElButton size="small" :type="reportOutcomeFilter === 'pending' ? 'primary' : 'default'" @click="reportOutcomeFilter = 'pending'; personFilter = 'all'">
            待处理（{{ reportOutcomeCounts.pending }}）
          </ElButton>
          <ElButton size="small" :type="reportOutcomeFilter === 'done' ? 'primary' : 'default'" @click="reportOutcomeFilter = 'done'; personFilter = 'all'">
            已处理（{{ reportOutcomeCounts.done }}）
          </ElButton>
          <ElButton size="small" :type="reportOutcomeFilter === 'rejected' ? 'primary' : 'default'" @click="reportOutcomeFilter = 'rejected'; personFilter = 'all'">
            已驳回（{{ reportOutcomeCounts.rejected }}）
          </ElButton>
        </div>
        <div class="stat-cards">
          <div v-for="d in reportOutcomeDistribution" :key="d.label" class="stat-mini-card">
            <div class="text-xs text-g-500">{{ d.label }}</div>
            <div class="stat-mini-value">{{ d.n }} 条</div>
            <div class="text-xs text-g-500">
              占比 {{ reportOutcomeTotal > 0 ? `${Math.round((d.n / reportOutcomeTotal) * 1000) / 10}%` : '—' }}
            </div>
          </div>
        </div>
        <p class="text-xs text-g-500 mt-1">已处理与已驳回仅统计最近 100 条已处理记录，占比按三项合计算。</p>
        <div v-if="reportOutcomeFilter !== 'pending'" class="toolbar">
          <span class="text-xs text-g-500">处理时长排序：</span>
          <ElButton size="small" @click="reportDurationSort = reportDurationSort === 'longest' ? 'shortest' : 'longest'">
            {{ reportDurationSort === 'longest' ? '最长在前' : '最短在前' }}
          </ElButton>
        </div>
        <!-- wo55-381 已处理举报按处理时长分档筛选：处理时长 = handled_at − created_at -->
        <div v-if="reportOutcomeFilter !== 'pending'" class="toolbar">
          <span class="text-xs text-g-500">处理时长：</span>
          <ElButton size="small" :type="reportHandleDurationBucket === 'all' ? 'primary' : 'default'" @click="reportHandleDurationBucket = 'all'">
            全部（{{ reportHandleDurationCounts.all }}）
          </ElButton>
          <ElButton size="small" :type="reportHandleDurationBucket === 'lt1' ? 'primary' : 'default'" @click="reportHandleDurationBucket = 'lt1'">
            &lt;1小时（{{ reportHandleDurationCounts.lt1 }}）
          </ElButton>
          <ElButton size="small" :type="reportHandleDurationBucket === '1to24' ? 'primary' : 'default'" @click="reportHandleDurationBucket = '1to24'">
            1–24小时（{{ reportHandleDurationCounts['1to24'] }}）
          </ElButton>
          <ElButton size="small" :type="reportHandleDurationBucket === 'gt24' ? 'primary' : 'default'" @click="reportHandleDurationBucket = 'gt24'">
            &gt;24小时（{{ reportHandleDurationCounts.gt24 }}）
          </ElButton>
        </div>
        <p v-if="reportOutcomeFilter !== 'pending'" class="text-xs text-g-500 mt-1">
          处理时长 = 处理时间 − 举报时间；没有处理时间的已处理记录只计入「全部」，不进分档。
        </p>
        <div v-if="reportTargetTypes.length > 0" class="toolbar">
          <span class="text-xs text-g-500">目标类型：</span>
          <ElButton size="small" :type="reportTargetFilter === 'all' ? 'primary' : 'default'" @click="reportTargetFilter = 'all'">
            全部（{{ reportRowsInView.length }}）
          </ElButton>
          <ElButton
            v-for="[t, n] in reportTargetTypes"
            :key="t"
            size="small"
            :type="reportTargetFilter === t ? 'primary' : 'default'"
            @click="reportTargetFilter = t"
          >
            {{ targetTypeLabel(t) }}（{{ n }}）
          </ElButton>
        </div>
        <div class="toolbar">
          <span class="text-xs text-g-500">原因长度：</span>
          <ElButton size="small" :type="reportReasonLengthFilter === 'all' ? 'primary' : 'default'" @click="reportReasonLengthFilter = 'all'">
            全部（{{ reportRowsInView.length }}）
          </ElButton>
          <ElButton size="small" :type="reportReasonLengthFilter === 'short' ? 'primary' : 'default'" @click="reportReasonLengthFilter = 'short'">
            短（&lt;30 字）（{{ reportReasonLengthCounts.short }}）
          </ElButton>
          <ElButton size="small" :type="reportReasonLengthFilter === 'medium' ? 'primary' : 'default'" @click="reportReasonLengthFilter = 'medium'">
            中（30–100 字）（{{ reportReasonLengthCounts.medium }}）
          </ElButton>
          <ElButton size="small" :type="reportReasonLengthFilter === 'long' ? 'primary' : 'default'" @click="reportReasonLengthFilter = 'long'">
            长（&gt;100 字）（{{ reportReasonLengthCounts.long }}）
          </ElButton>
        </div>
      </template>

      <!-- 申诉：状态 / 排序 / 等待分档 -->
      <template v-if="filter === 'appeal'">
        <div class="toolbar">
          <span class="text-xs text-g-500">申诉状态：</span>
          <ElButton size="small" :type="appealStatusFilter === 'all' ? 'primary' : 'default'" @click="appealStatusFilter = 'all'; personFilter = 'all'">
            全部（{{ appealStatusCounts.pending + appealStatusCounts.approved + appealStatusCounts.rejected }}）
          </ElButton>
          <ElButton size="small" :type="appealStatusFilter === 'pending' ? 'primary' : 'default'" @click="appealStatusFilter = 'pending'; personFilter = 'all'">
            待处理（{{ appealStatusCounts.pending }}）
          </ElButton>
          <ElButton size="small" :type="appealStatusFilter === 'approved' ? 'primary' : 'default'" @click="appealStatusFilter = 'approved'; personFilter = 'all'">
            已通过（{{ appealStatusCounts.approved }}）
          </ElButton>
          <ElButton size="small" :type="appealStatusFilter === 'rejected' ? 'primary' : 'default'" @click="appealStatusFilter = 'rejected'; personFilter = 'all'">
            已驳回（{{ appealStatusCounts.rejected }}）
          </ElButton>
        </div>
        <div class="toolbar">
          <span class="text-xs text-g-500">申诉排序：</span>
          <ElButton size="small" @click="toggleAppealSort">
            {{ appealSortNewestFirst ? '最新提交在前' : '最早提交在前' }}
          </ElButton>
          <span class="text-xs text-g-500">等待时长排序：</span>
          <ElButton size="small" @click="toggleAppealWaitSort">
            {{ appealWaitSort === 'longest' ? '等待时长最长在前' : '等待时长最短在前' }}
          </ElButton>
        </div>
        <div class="toolbar">
          <span class="text-xs text-g-500">等待时长：</span>
          <ElButton size="small" :type="appealWaitBucket === 'all' ? 'primary' : 'default'" @click="appealWaitBucket = 'all'">
            全部（{{ appealWaitBucketCounts.all }}）
          </ElButton>
          <ElButton size="small" :type="appealWaitBucket === 'lt24' ? 'primary' : 'default'" @click="appealWaitBucket = 'lt24'">
            &lt;24小时（{{ appealWaitBucketCounts.lt24 }}）
          </ElButton>
          <ElButton size="small" :type="appealWaitBucket === '24to72' ? 'primary' : 'default'" @click="appealWaitBucket = '24to72'">
            24–72小时（{{ appealWaitBucketCounts['24to72'] }}）
          </ElButton>
          <ElButton size="small" :type="appealWaitBucket === 'gt72' ? 'primary' : 'default'" @click="appealWaitBucket = 'gt72'">
            &gt;72小时（{{ appealWaitBucketCounts.gt72 }}）
          </ElButton>
        </div>
      </template>

      <!-- 举报/申诉按人筛选 -->
      <div v-if="(filter === 'report' || filter === 'appeal') && (personOptions.length > 0 || unknownPersonCount > 0)" class="toolbar">
        <span class="text-xs text-g-500">{{ filter === 'report' ? '举报人：' : '申请人：' }}</span>
        <ElSelect v-model="personFilter" size="small" style="width: 220px">
          <ElOption label="全部" value="all" />
          <ElOption v-for="p in personOptions" :key="p.id" :label="`${p.label}（${p.count}）`" :value="p.id" />
          <ElOption v-if="unknownPersonCount > 0" :label="`未知举报人（${unknownPersonCount}）`" value="__unknown__" />
        </ElSelect>
      </div>

      <!-- 通用：排序 / 超期 / 等待分档 -->
      <div class="toolbar">
        <span class="text-xs text-g-500">待办排序：</span>
        <ElButton size="small" @click="waitSortNewestFirst = !waitSortNewestFirst">
          {{ waitSortNewestFirst ? '最新在前' : '最久等待在前' }}
        </ElButton>
      </div>
      <div class="toolbar">
        <ElButton size="small" :type="onlyOverdue ? 'primary' : 'default'" @click="onlyOverdue = !onlyOverdue">
          <ArtSvgIcon v-if="onlyOverdue" icon="ri:check-line" />只看超期待办
        </ElButton>
        <span class="text-xs text-g-500">超期 {{ overdueCount }} 条</span>
        <span v-if="onlyOverdue" class="text-xs text-g-500">仅显示等待超过 24 小时的待办。</span>
      </div>
      <!-- wo55-379 只看待我审批：口径见开关旁说明 -->
      <div class="toolbar">
        <ElButton
          size="small"
          :type="onlyMineTodo ? 'primary' : 'default'"
          :disabled="!me"
          :title="!me ? '未取到当前登录人，暂不可按本人筛选' : '只显示待你审批的待办：审批类只留待审批且非我发起的；其余待办无指派人，均为待你处理，本人发起的除外'"
          @click="onlyMineTodo = !onlyMineTodo"
        >
          <ArtSvgIcon v-if="onlyMineTodo" icon="ri:check-line" />只看待我审批{{ onlyMineTodoCount ? `（${onlyMineTodoCount}）` : '' }}
        </ElButton>
        <span class="text-xs text-g-500">
          口径：审批类只留待审批且非我发起的（照搬审批中心）；其余待办无指派人，均为待你处理，本人发起的除外。
        </span>
        <span v-if="!me" class="text-xs text-g-500">未取到当前登录人，暂不可按本人筛选。</span>
      </div>
      <div class="toolbar">
        <span class="text-xs text-g-500">等待时长：</span>
        <ElButton size="small" :type="waitBucketFilter === 'all' ? 'primary' : 'default'" @click="waitBucketFilter = 'all'">
          全部（{{ waitBucketCounts.all }}）
        </ElButton>
        <ElButton size="small" :type="waitBucketFilter === 'lt1' ? 'primary' : 'default'" @click="waitBucketFilter = 'lt1'">
          &lt;1小时（{{ waitBucketCounts.lt1 }}）
        </ElButton>
        <ElButton size="small" :type="waitBucketFilter === '1to24' ? 'primary' : 'default'" @click="waitBucketFilter = '1to24'">
          1–24小时（{{ waitBucketCounts['1to24'] }}）
        </ElButton>
        <ElButton size="small" :type="waitBucketFilter === 'gt24' ? 'primary' : 'default'" @click="waitBucketFilter = 'gt24'">
          &gt;24小时（{{ waitBucketCounts.gt24 }}）
        </ElButton>
      </div>
      <div v-if="filter === 'all' && todoTargetTypes.length > 0" class="toolbar">
        <span class="text-xs text-g-500">目标类型：</span>
        <ElButton size="small" :type="todoTargetFilter === 'all' ? 'primary' : 'default'" @click="todoTargetFilter = 'all'">
          全部（{{ todoTargetTypes.reduce((a, [, n]) => a + n, 0) }}）
        </ElButton>
        <ElButton
          v-for="[t, n] in todoTargetTypes"
          :key="t"
          size="small"
          :type="todoTargetFilter === t ? 'primary' : 'default'"
          @click="todoTargetFilter = t"
        >
          {{ targetTypeLabel(t) }}（{{ n }}）
        </ElButton>
      </div>

      <!-- 导出 -->
      <div class="toolbar">
        <ElButton v-if="filter === 'all' || filter === 'appeal'" size="small" :disabled="appeals.length === 0" @click="exportAppealsCsv">
          导出申诉 CSV（{{ appeals.length }} 条）
        </ElButton>
        <ElButton v-if="filter === 'all' || filter === 'report'" size="small" :disabled="reportRowsInView.length === 0" @click="exportReportsCsv">
          导出举报 CSV（{{ reportRowsInView.length }} 条）
        </ElButton>
        <ElButton size="small" :disabled="todoItems.length === 0" @click="exportTodoCsv">
          导出待办清单 CSV（{{ todoItems.length }} 条）
        </ElButton>
      </div>
      <p v-if="filter !== 'all'" class="text-xs text-g-500 mt-2">
        只看{{ kindMeta[filter].label }}队列。
        <ElButton size="small" @click="goTab(kindMeta[filter].tab)">打开原「{{ kindMeta[filter].tabLabel }}」栏目</ElButton>
      </p>
    </div>

    <!-- 批量栏 -->
    <div v-if="selectableInView.length > 0" class="art-card deai-card p-4 mb-4 batch-bar">
      <div class="batch-summary">
        <span v-if="selectedTotal > 0">
          已选 <strong>{{ selectedTotal }}</strong> 条可批量处理的待办
          <template v-if="selectedBatchable.length > 0">（表白 / 歌声 / 段位 / 举报 {{ selectedBatchable.length }}）</template>
          <template v-if="selectedFeedback.length > 0">（反馈 {{ selectedFeedback.length }}）</template>
          <template v-if="selectedAppeal.length > 0">（申诉 {{ selectedAppeal.length }}）</template>
        </span>
        <span v-else>批量处理：勾选条目，或点「全选本页」/「全选本类」。审批、开盒、防护、藏帖须逐条处理。</span>
      </div>
      <div class="row-actions">
        <ElButton size="small" :disabled="batchBusy" @click="selectAllKind">{{ selectAllKindLabel }}</ElButton>
        <ElButton size="small" :disabled="batchBusy" @click="selectAllPage">全选本页</ElButton>
        <template v-if="selectedBatchable.length > 0">
          <ElButton size="small" type="primary" :disabled="batchBusy" @click="() => void batchDecide(true)">
            {{ batchBusy ? '处理中…' : '批量通过' }}
          </ElButton>
          <ElButton size="small" :disabled="batchBusy" @click="() => void batchDecide(false)">
            {{ batchBusy ? '处理中…' : '批量驳回' }}
          </ElButton>
        </template>
        <ElButton v-if="selectedFeedback.length > 0" size="small" type="primary" :disabled="batchBusy" @click="() => void batchFeedback()">
          {{ batchBusy ? '处理中…' : '批量标记已处理' }}
        </ElButton>
        <template v-if="selectedAppeal.length > 0">
          <ElButton size="small" type="primary" :disabled="batchBusy" @click="() => void batchAppeal(true)">
            {{ batchBusy ? '处理中…' : '批量通过申诉' }}
          </ElButton>
          <ElButton size="small" :disabled="batchBusy" @click="() => void batchAppeal(false)">
            {{ batchBusy ? '处理中…' : '批量驳回申诉' }}
          </ElButton>
        </template>
        <ElButton v-if="selectedTotal > 0" size="small" :disabled="batchBusy" @click="selected = new Set()">清空选择</ElButton>
      </div>
      <div v-if="selectedBatchable.length > 0" class="batch-reason">
        <label class="batch-reason-label">批量驳回理由（将应用到本次批量驳回的全部 {{ selectedBatchable.length }} 条，可留空）</label>
        <ElInput v-model="batchRejectReason" type="textarea" :rows="2" :maxlength="500" :disabled="batchBusy" placeholder="批量驳回时统一填写的理由，例如：内容不合规请修改后重投" />
        <div class="toolbar mt-2">
          <span class="text-xs">快捷回复：</span>
          <ElButton
            v-for="t in allReplyTemplates"
            :key="t.id"
            size="small"
            :disabled="batchBusy"
            :title="t.text"
            @click="applyReplyTemplate(t.text)"
          >
            {{ t.name }}
          </ElButton>
          <ElButton size="small" :disabled="batchBusy" @click="replyTemplateManageOpen = !replyTemplateManageOpen">
            {{ replyTemplateManageOpen ? '收起模板管理' : '管理模板' }}
          </ElButton>
        </div>
        <div v-if="replyTemplateManageOpen" class="template-manage">
          <div class="text-sm font-bold">快捷回复模板管理</div>
          <p class="text-xs text-g-500 mt-1">内置 4 条不可删；自定义模板只存在这台设备（localStorage）。</p>
          <p v-if="customReplyTemplates.length === 0" class="text-xs text-g-500 mt-2">还没有自定义模板，在下面新增一条。</p>
          <div v-for="t in customReplyTemplates" :key="t.id" class="template-row">
            <div class="text-sm"><b>{{ t.name }}</b><span class="text-xs text-g-500"> · {{ t.text }}</span></div>
            <!-- wo55-378 编辑自定义模板：内置 4 条无编辑按钮 -->
            <div style="display: flex; gap: var(--deai-space-1); flex-shrink: 0">
              <ElButton size="small" :disabled="batchBusy" @click="openEditCustomReplyTemplate(t)">编辑</ElButton>
              <ElButton size="small" type="danger" :disabled="batchBusy" @click="() => void deleteCustomReplyTemplate(t.id)">删除</ElButton>
            </div>
          </div>
          <div class="toolbar mt-2">
            <ElInput v-model="newTemplateName" :maxlength="20" placeholder="模板名称（最多 20 字）" style="width: 150px" />
            <ElInput v-model="newTemplateText" :maxlength="200" placeholder="模板内容（最多 200 字）" style="flex: 1" />
            <ElButton size="small" :disabled="batchBusy" @click="addCustomReplyTemplate">新增模板</ElButton>
          </div>
          <!-- wo55-378 编辑自定义模板弹窗 -->
          <ElDialog v-model="editTemplateDialogVisible" title="编辑自定义模板" width="480px">
            <ElInput v-model="editTemplateName" :maxlength="20" placeholder="模板名称（最多 20 字）" />
            <ElInput v-model="editTemplateText" type="textarea" :rows="3" :maxlength="200" placeholder="模板内容（最多 200 字）" class="mt-2" />
            <template #footer>
              <ElButton @click="editTemplateDialogVisible = false">取消</ElButton>
              <ElButton type="primary" @click="saveEditCustomReplyTemplate">保存</ElButton>
            </template>
          </ElDialog>
        </div>
      </div>
    </div>

    <p v-if="!loading && items.length === 0" class="art-card deai-card p-4 text-sm text-g-500">{{ emptyText }}</p>

    <!-- 待办条目 -->
    <div v-for="item in items" :key="item.key" class="art-card deai-card p-4 mb-4">
      <div class="item-head">
        <span class="kind-pill" :style="{ color: kindMeta[item.kind].color, background: kindMeta[item.kind].bg }">
          {{ kindMeta[item.kind].label }}
        </span>
        <span class="text-xs text-g-500">
          {{ isHandledItem(item) ? '已处理记录' : `排队第 ${item.pos} 位` }} · {{ timeAgo(item.at) }}
        </span>
      </div>
      <label v-if="selectable(item)" class="select-label mt-2">
        <input type="checkbox" :checked="selected.has(item.key)" @change="toggleSelect(item.key)" />
        <span>加入批量处理</span>
      </label>

      <!-- 表白 -->
      <template v-if="item.kind === 'love'">
        <div class="text-sm mt-2">
          写给 <b>{{ item.row.recipient_name || '（未填）' }}</b>
          <span v-if="item.row.category" class="text-xs text-g-500"> · {{ item.row.category }}</span>
          <span class="text-xs text-g-500">
            · {{ item.row.is_anonymous ? '匿名投稿' : '实名投稿' }} · 投稿人
            {{ loveProfileName(item.row) }}
          </span>
        </div>
        <div class="item-body">{{ item.row.content }}</div>
        <div v-if="(mediaByPost[item.row.id] || []).length > 0" class="media-row">
          <template v-for="m in mediaByPost[item.row.id] || []" :key="m.id">
            <img v-if="m.kind === 'image' && m.url" :src="m.url" alt="" class="media-thumb" />
            <a v-else-if="m.url" :href="m.url" target="_blank" rel="noreferrer" class="text-xs">{{ m.kind === 'video' ? '查看视频' : '查看附件' }}</a>
            <span v-else class="text-xs text-g-500">附件加载失败</span>
          </template>
        </div>
        <div class="row-actions mt-4">
          <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void loveSetStatus(item.row, 'published')">审核通过并发布</ElButton>
          <ElButton size="small" :disabled="busyKey === item.key" @click="() => void loveSetStatus(item.row, 'rejected')">拒绝投稿</ElButton>
        </div>
      </template>

      <!-- 歌声 -->
      <template v-if="item.kind === 'song'">
        <div class="text-xs text-g-500 mt-2">投稿人 {{ nameOf(item.row.author_id) }}</div>
        <div class="text-sm mt-1"><b>{{ item.row.title || '（无标题）' }}</b></div>
        <div v-if="item.row.description" class="text-sm mt-1 item-body">{{ item.row.description }}</div>
        <audio v-if="songAudioUrls[item.row.id]" controls preload="none" :src="songAudioUrls[item.row.id]" style="width: 100%; height: 36px; margin-top: 8px" />
        <div class="row-actions mt-4">
          <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void songSetStatus(item.row, 'published')">审核通过</ElButton>
          <ElButton size="small" :disabled="busyKey === item.key" @click="() => void songSetStatus(item.row, 'rejected')">拒绝</ElButton>
        </div>
      </template>

      <!-- 段位 -->
      <template v-if="item.kind === 'game'">
        <div class="text-sm mt-2">
          <b>{{ nameOf(item.row.profile_id) }}</b> · {{ item.row.game_name }}
          <span v-if="item.row.rank" style="color: #b97e10"> · {{ item.row.rank }}</span>
          <span v-else class="text-xs text-g-500">（未填段位）</span>
          <span v-if="item.row.game_uid" class="text-xs text-g-500"> · ID: {{ item.row.game_uid }}</span>
        </div>
        <div class="row-actions mt-4">
          <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void gameReview(item.row, true)">通过</ElButton>
          <ElButton size="small" :disabled="busyKey === item.key" @click="() => void gameReview(item.row, false)">驳回</ElButton>
        </div>
      </template>

      <!-- 举报 -->
      <template v-if="item.kind === 'report'">
        <div class="text-sm mt-2">
          <b>{{ item.row.target_type }}</b> #{{ item.row.target_id }}
          <span class="text-xs text-g-500"> · 举报人 {{ nameOf(item.row.reporter_id) }}</span>
          <span v-if="item.handled" class="text-xs text-g-500">
            · {{ item.row.status === 'done' ? '已处理' : '已驳回' }}{{ item.row.handled_at ? ` · 处理于 ${timeAgo(item.row.handled_at)}` : '' }}
          </span>
          <span v-if="item.handled" class="text-xs text-g-500">
            · 处理时长 {{ handleDurationText(item.row.created_at, item.row.handled_at) ?? '—' }}
          </span>
          <span v-else class="text-xs text-g-500"> · 处理时长 —</span>
        </div>
        <div class="text-sm mt-1">原因：{{ item.row.reason }}</div>
        <div v-if="item.handled && item.row.handle_note" class="text-sm mt-1">处理说明：{{ item.row.handle_note }}</div>
        <template v-if="!item.handled">
          <div class="mt-2">
            <div class="toolbar">
              <span class="text-xs">常用理由：</span>
              <ElButton
                v-for="reason in reportQuickReasons"
                :key="reason"
                size="small"
                :disabled="busyKey === item.key"
                title="点选后覆盖填入下方理由框"
                @click="reportReasonDrafts = { ...reportReasonDrafts, [item.row.id]: reason }"
              >
                {{ reason }}
              </ElButton>
            </div>
            <ElInput
              :model-value="reportReasonDrafts[item.row.id] ?? ''"
              placeholder="举报处理理由（驳回时写入处理说明，可留空）"
              :maxlength="500"
              :disabled="busyKey === item.key"
              style="width: 100%"
              @update:model-value="(v: string) => (reportReasonDrafts = { ...reportReasonDrafts, [item.row.id]: v.slice(0, 500) })"
            />
          </div>
          <div class="row-actions mt-4">
            <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void reportHandle(item.row, true)">已处理</ElButton>
            <ElButton size="small" :disabled="busyKey === item.key" @click="() => void reportHandle(item.row, false)">驳回</ElButton>
            <ElButton size="small" @click="() => void copyReport(item.row)">复制举报内容</ElButton>
          </div>
          <!-- wo55-380 同时禁言被举报作者：默认不勾；作者查不到/是本人/非超管时禁用并写清原因 -->
          <div class="mt-2">
            <ElCheckbox
              :model-value="!!reportMuteChecked[item.row.id]"
              :disabled="reportMuteState(item.row).disabled || busyKey === item.key"
              :title="reportMuteState(item.row).reason"
              @change="(v: unknown) => (reportMuteChecked = { ...reportMuteChecked, [item.row.id]: v === true })"
            >
              同时禁言被举报作者{{ reportMuteState(item.row).authorName ? `（${reportMuteState(item.row).authorName}）` : '' }}
            </ElCheckbox>
            <span v-if="reportMuteState(item.row).disabled" class="text-xs text-g-500"> · {{ reportMuteState(item.row).reason }}</span>
            <span v-else class="text-xs text-g-500"> · 社区禁言 24 小时，原因用上方理由框</span>
          </div>
        </template>
      </template>

      <!-- 反馈 -->
      <template v-if="item.kind === 'feedback'">
        <div class="text-xs text-g-500 mt-2">
          {{ item.row.kind === 'login' ? '登录反馈' : '意见反馈' }} · {{ item.row.status === 'in_progress' ? '处理中' : '待处理' }}
          <template v-if="item.row.name || item.row.contact">
            — {{ item.row.name ?? '' }}{{ item.row.name && item.row.contact ? ' / ' : '' }}{{ item.row.contact ?? '' }}
          </template>
          <template v-if="item.row.user_id">
            ·
            <button type="button" class="link-btn" title="在成员管理中查看该成员" @click="jumpToMember(item.row.user_id)">
              {{ nameOf(item.row.user_id) }}
            </button>
          </template>
        </div>
        <div class="text-sm mt-1 item-body">{{ item.row.content }}</div>
        <label class="batch-reason-label">给提交人的处理说明（最多 500 字）</label>
        <ElInput
          :model-value="noteDrafts[item.row.id] ?? ''"
          type="textarea"
          :rows="2"
          :maxlength="500"
          placeholder="填写用户可见的处理结果或下一步安排…"
          @update:model-value="(v: string) => (noteDrafts = { ...noteDrafts, [item.row.id]: v.slice(0, 500) })"
        />
        <div class="row-actions mt-2">
          <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void fbSave(item.row, item.row.status || 'open')">
            {{ busyKey === item.key ? '保存中…' : '保存说明并通知' }}
          </ElButton>
          <ElButton v-if="item.row.status === 'open'" size="small" :disabled="busyKey === item.key" @click="() => void fbSave(item.row, 'in_progress')">开始处理</ElButton>
          <ElButton v-if="item.row.status !== 'done'" size="small" :disabled="busyKey === item.key" @click="() => void fbSave(item.row, 'done')">标记已处理</ElButton>
          <ElButton v-if="item.row.user_id" size="small" @click="replyOpen = replyOpen === item.row.id ? null : item.row.id">站内私信</ElButton>
          <ElButton v-if="isSuper" size="small" type="danger" @click="() => void fbDelete(item.row)">删除</ElButton>
        </div>
        <div v-if="replyOpen === item.row.id" class="mt-2">
          <ElInput
            :model-value="replyText[item.row.id] || ''"
            type="textarea"
            :rows="3"
            :maxlength="2000"
            placeholder="发送一条站内私信…"
            @update:model-value="(v: string) => (replyText = { ...replyText, [item.row.id]: v })"
          />
          <div class="row-actions mt-2">
            <ElButton size="small" type="primary" :disabled="replyBusy" @click="() => void fbReply(item.row)">
              {{ replyBusy ? '发送中…' : '发送私信' }}
            </ElButton>
            <ElButton size="small" @click="replyOpen = null">取消</ElButton>
          </div>
        </div>
      </template>

      <!-- 申诉 -->
      <template v-if="item.kind === 'appeal'">
        <div class="text-sm mt-2">
          <b>{{ nameOf(item.row.profile_id) }}</b> 申诉{{ targetTypeLabel(item.row.target_type) }}
          <span v-if="appealTargets[item.row.id]" class="text-xs text-g-500"> · 当前状态：{{ targetStateLabel(appealTargets[item.row.id]) }}</span>
          <span v-if="item.handled" class="text-xs text-g-500">
            · {{ item.row.status === 'approved' ? '已通过' : '已驳回' }}{{ item.row.handled_at ? ` · 处理于 ${timeAgo(item.row.handled_at)}` : '' }}
          </span>
        </div>
        <div v-if="item.handled && item.row.admin_reply" class="text-sm mt-2 item-body">管理回复：{{ item.row.admin_reply }}</div>
        <div v-if="appealTargets[item.row.id]?.exists" class="appeal-target">
          <template v-if="item.row.target_type === 'capsule'">
            <div class="text-sm">
              胶囊标题：<b>{{ appealTargets[item.row.id].title || '（未开启）' }}</b>
              <span v-if="appealTargets[item.row.id].open_at" class="text-xs text-g-500"> · 开启日期 {{ appealTargets[item.row.id].open_at }}</span>
              <div class="text-xs text-g-500">胶囊正文不对管理员展示，这里只核对元数据与处理状态。</div>
            </div>
          </template>
          <template v-else>
            <div v-if="appealTargets[item.row.id].title" class="text-sm"><b>{{ appealTargets[item.row.id].title }}</b></div>
            <div v-if="appealTargets[item.row.id].excerpt" class="text-sm mt-1 item-body">{{ appealTargets[item.row.id].excerpt }}</div>
          </template>
          <div v-if="appealTargets[item.row.id].hidden_reason" class="text-xs text-g-500 mt-1">处理原因：{{ appealTargets[item.row.id].hidden_reason }}</div>
        </div>
        <div v-else class="text-xs text-g-500 mt-2">目标内容已不存在（可能已被彻底删除），通过申诉也不会恢复出内容。</div>
        <div class="text-sm mt-2 item-body">申诉理由：{{ item.row.reason }}</div>
        <div v-if="item.row.target_type === 'discipline' && !isSuper && !item.handled" class="text-xs text-g-500 mt-1">
          纪律申诉的通过需要超级管理员处理，你可以先驳回或等超管处理。
        </div>
        <div v-if="!item.handled" class="row-actions mt-4">
          <ElButton
            size="small"
            type="primary"
            :disabled="busyKey === item.key || (item.row.target_type === 'discipline' && !isSuper)"
            @click="() => void appealDecide(item.row, true)"
          >
            {{ item.row.target_type === 'discipline' ? '通过并解除限制' : '通过并恢复' }}
          </ElButton>
          <ElButton size="small" :disabled="busyKey === item.key" @click="() => void appealDecide(item.row, false)">驳回</ElButton>
        </div>
      </template>

      <!-- 审批 -->
      <template v-if="item.kind === 'approval'">
        <div class="text-sm mt-2">
          <b>{{ approvalActionLabel(item.row) }}</b>
          <span class="text-xs text-g-500"> · 目标 {{ item.row.target_name }} · 申请人 {{ item.row.requester_name }}</span>
        </div>
        <div class="text-sm mt-1">原因：{{ item.row.reason }}</div>
        <div class="text-xs text-g-500">
          到期：{{ formatTime(item.row.expires_at) }}{{ isExpiringSoon(item.row.expires_at) ? '（24 小时内过期，请尽快处理）' : '' }}
        </div>
        <div v-if="item.row.requester_id === me" class="text-xs text-g-500 mt-1">这是你发起的申请，需要由另一位超级管理员处理。</div>
        <div class="row-actions mt-4">
          <ElButton size="small" type="primary" :disabled="busyKey === item.key || item.row.requester_id === me" @click="() => void approvalDecide(item.row, true)">
            {{ busyKey === item.key ? '处理中…' : '批准并执行' }}
          </ElButton>
          <ElButton size="small" type="danger" :disabled="busyKey === item.key || item.row.requester_id === me" @click="() => void approvalDecide(item.row, false)">拒绝申请</ElButton>
        </div>
      </template>

      <!-- 开盒 -->
      <template v-if="item.kind === 'contact'">
        <div class="text-sm mt-2">
          <b>{{ item.row.request_type }}</b>
          <span class="text-xs text-g-500">
            · {{ contactStatusLabel[item.row.status] ?? item.row.status }} · 申请人 {{ nameOf(item.row.profile_id) }}{{ item.row.contact ? ` · ${item.row.contact}` : '' }}
          </span>
        </div>
        <div class="text-sm mt-1 item-body">{{ item.row.description }}</div>
        <div class="text-xs text-g-500">申请日期：{{ item.row.request_date }}{{ item.row.resolution_note ? ` · 处理备注：${item.row.resolution_note}` : '' }}</div>
        <div v-if="item.row.status === 'pending_confirm'" class="text-xs text-g-500">
          待复核 · 提交人 {{ item.row.resolved_by ? personDisplayName(item.row.resolved_by) : '—' }}
        </div>
        <div class="row-actions mt-4">
          <template v-if="item.row.status === 'pending_confirm'">
            <template v-if="item.row.resolved_by && item.row.resolved_by === me">
              <span class="text-xs text-g-500">你已提交，等待另一位管理员复核</span>
            </template>
            <template v-else>
              <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void contactConfirm(item.row, true)">
                {{ busyKey === item.key ? '处理中…' : '复核确认' }}
              </ElButton>
              <ElButton size="small" type="danger" :disabled="busyKey === item.key" @click="() => void contactConfirm(item.row, false)">驳回复核</ElButton>
            </template>
          </template>
          <template v-else-if="item.row.status === 'selected'">
            <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void contactResolve(item.row, true)">
              {{ busyKey === item.key ? '处理中…' : '标记完成（待复核）' }}
            </ElButton>
            <ElButton size="small" :disabled="busyKey === item.key" @click="() => void contactResolve(item.row, false)">未找到 / 递补</ElButton>
          </template>
          <span v-else class="text-xs text-g-500">{{ item.row.status === 'pending' ? '候选中，等待排到今日处理' : '' }}</span>
        </div>
      </template>

      <!-- 防护命中 -->
      <template v-if="item.kind === 'hit'">
        <div class="text-sm mt-2">
          <b>{{ hitKindLabel[item.row.source_kind] ?? item.row.source_kind }} · {{ hitActionLabel[item.row.action] ?? item.row.action }}</b>
          <span class="text-xs text-g-500"> · 待处理</span>
        </div>
        <div class="text-sm mt-1">
          {{ item.row.author_id ? nameOf(item.row.author_id) : '未知作者' }}
          <template v-if="item.row.matched_word"> · 命中词「{{ item.row.matched_word }}」</template>
          <template v-if="item.row.action === 'rate_limited'"> · 连发限流</template>
        </div>
        <div class="row-actions mt-4">
          <ElButton
            v-if="(item.row.action === 'hidden' || item.row.action === 'rate_limited') && item.row.source_id"
            size="small"
            type="primary"
            :disabled="busyKey === item.key"
            @click="() => void hitRestore(item.row)"
          >
            {{ busyKey === item.key ? '处理中…' : '放行恢复' }}
          </ElButton>
          <ElButton v-else size="small" :disabled="busyKey === item.key" @click="() => void hitMarkHandled(item.row)">
            {{ busyKey === item.key ? '处理中…' : '标记已处理' }}
          </ElButton>
        </div>
      </template>

      <!-- 被藏动态 -->
      <template v-if="item.kind === 'hiddenPost'">
        <div class="text-sm mt-2">
          <b>{{ item.row.section === 'daily' ? '日常' : '动态' }}</b> #{{ item.row.id }}
          <span class="text-xs text-g-500">
            · 作者 {{ nameOf(item.row.author_id) }}{{ item.row.hidden_at ? ` · 藏于 ${timeAgo(item.row.hidden_at)}` : '' }}
          </span>
        </div>
        <div class="text-sm mt-1 item-body">{{ (item.row.content || '').slice(0, 200) }}</div>
        <div v-if="item.row.hidden_reason" class="text-xs text-g-500 mt-1">被藏原因：{{ item.row.hidden_reason }}</div>
        <div class="row-actions mt-4">
          <ElButton size="small" type="primary" :disabled="busyKey === item.key" @click="() => void hiddenPostRestore(item.row)">
            {{ busyKey === item.key ? '处理中…' : '恢复显示' }}
          </ElButton>
          <ElButton size="small" type="danger" :disabled="busyKey === item.key" @click="() => void hiddenPostDelete(item.row)">彻底删除</ElButton>
        </div>
      </template>
    </div>

    <!-- 近期操作 -->
    <div class="art-card deai-card p-4">
      <div class="flex-cb">
        <h3 class="text-base font-bold">近期操作</h3>
        <ElButton size="small" @click="() => void loadOps()">刷新</ElButton>
      </div>
      <p class="text-xs text-g-500 mt-2">最近的审核与置顶操作都在这里。误操作可以撤销，目标会恢复到操作前的状态；已被撤销或目标已彻底删除的操作不可撤销。</p>
      <p v-if="recentOps.length === 0" class="text-xs text-g-500 mt-4">暂无近期操作记录。</p>
      <div v-for="op in recentOps" :key="op.audit_id" class="op-row">
        <div class="op-main">
          <div class="text-sm">
            <b>{{ opLabel(op) }}</b>
            <span v-if="op.target_id && op.action !== 'moderate_undo'" class="text-xs text-g-500">
              #{{ op.target_id.length > 18 ? op.target_id.slice(0, 8) + '…' : op.target_id }}
            </span>
            <span v-if="op.via === 'appeal'" class="text-xs text-g-500"> · 经申诉恢复</span>
          </div>
          <div class="text-xs text-g-500">
            {{ op.actor_name }} · {{ timeAgo(op.created_at) }}{{ op.reason ? ` · 原因：${op.reason}` : '' }}
          </div>
        </div>
        <ElButton v-if="op.reversible" size="small" :disabled="undoBusyId !== null" @click="() => void undoOp(op)">
          {{ undoBusyId === op.audit_id ? '撤销中…' : '撤销' }}
        </ElButton>
        <span v-else class="text-xs text-g-500">不可撤销{{ op.irreversible_reason ? `（${op.irreversible_reason}）` : '' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { timeAgo, logAdminAction } from '@/utils/overview'
  import { getSignedUrls, getSignedUrl } from '@/utils/media'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { useRouter } from 'vue-router'

  const router = useRouter()

  type Kind = 'love' | 'song' | 'game' | 'report' | 'feedback' | 'appeal' | 'approval' | 'contact' | 'hit' | 'hiddenPost'
  interface Item {
    kind: Kind
    key: string
    at: string
    pos: number
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    row: any
    handled?: boolean
  }
  interface AppealTarget {
    exists: boolean
    target_type: string
    target_id: string
    title?: string | null
    excerpt?: string | null
    open_at?: string | null
    author_id?: string | null
    author_name?: string | null
    state?: string | null
    deleted?: boolean
    hidden_reason?: string | null
    created_at?: string | null
  }
  interface RecentOp {
    audit_id: number
    action: string
    actor_name: string
    created_at: string
    kind: string | null
    target_id: string | null
    mod_action: string | null
    reason: string | null
    via: string | null
    undo_of: string | null
    undone: boolean
    reversible: boolean
    irreversible_reason: string
  }
  interface ReviewReplyTemplate {
    id: string
    name: string
    text: string
    builtin?: boolean
  }

  const kindMeta: Record<Kind, { label: string; color: string; bg: string; tab: string; tabLabel: string }> = {
    love: { label: '表白', color: '#c2437e', bg: '#fdeef4', tab: 'loveWall', tabLabel: '表白墙' },
    song: { label: '歌声', color: '#6a4bc4', bg: '#efeafd', tab: 'songWall', tabLabel: '歌声墙' },
    game: { label: '段位', color: '#9a6d0d', bg: '#fdf3d8', tab: 'game', tabLabel: '段位' },
    report: { label: '举报', color: '#c23a3a', bg: '#fdeeee', tab: 'moderate', tabLabel: '审核' },
    feedback: { label: '反馈', color: '#1f66b3', bg: '#e8f1fd', tab: 'feedback', tabLabel: '反馈' },
    appeal: { label: '申诉', color: '#8a5a12', bg: '#fdf3e7', tab: 'contentManager', tabLabel: '内容管理' },
    approval: { label: '审批', color: '#6d28d9', bg: '#f1eafd', tab: 'approvals', tabLabel: '审批中心' },
    contact: { label: '开盒', color: '#0e7490', bg: '#e6f4f8', tab: 'authorizedRequests', tabLabel: '开盒队列' },
    hit: { label: '防护', color: '#b45309', bg: '#fdf3e7', tab: 'security', tabLabel: '安全防护' },
    hiddenPost: { label: '藏帖', color: '#b42318', bg: '#fdeeee', tab: 'moderate', tabLabel: '审核' }
  }
  const filterDefs: ['all' | Kind, string][] = [
    ['all', '全部待办'],
    ['love', '表白'],
    ['song', '歌声'],
    ['game', '段位'],
    ['report', '举报'],
    ['feedback', '反馈'],
    ['appeal', '申诉'],
    ['approval', '审批'],
    ['contact', '开盒'],
    ['hit', '防护'],
    ['hiddenPost', '藏帖']
  ]
  const targetTypeLabel = (t: string): string =>
    ({
      post: '动态',
      comment: '评论',
      love: '表白投稿',
      song: '歌声投稿',
      album_photo: '相册照片',
      timeline: '时间线',
      wish: '心愿',
      capsule: '时光胶囊',
      discipline: '纪律处理'
    })[t] ?? t
  const modActionLabels: Record<string, string> = { hide: '隐藏', restore: '恢复显示', delete: '删除', undelete: '撤销删除' }
  const hitKindLabel: Record<string, string> = { post: '帖子', comment: '评论', love: '表白', song: '歌声' }
  const hitActionLabel: Record<string, string> = { hidden: '已隐藏', blocked: '已拒绝', rate_limited: '限流隐藏' }
  const contactStatusLabel: Record<string, string> = {
    selected: '今日处理中',
    pending: '候选中',
    pending_confirm: '待复核',
    not_found: '未找到',
    completed: '已完成',
    closed: '今日名额已用完',
    expired: '已过期'
  }
  const reportQuickReasons = ['辱骂他人', '刷屏', '广告引流', '色情低俗', '人身攻击']
  const reviewReplyTemplatesBuiltin: ReviewReplyTemplate[] = [
    { id: 'builtin-1', name: '内容不合规', text: '内容不合规请修改后重投', builtin: true },
    { id: 'builtin-2', name: '他人联系方式', text: '请勿发布他人联系方式', builtin: true },
    { id: 'builtin-3', name: '广告引流', text: '请勿发布广告引流内容', builtin: true },
    { id: 'builtin-4', name: '敏感信息', text: '内容含敏感信息请修改', builtin: true }
  ]
  const REVIEW_REPLY_TEMPLATES_KEY = 'qz-review-reply-templates'
  function loadCustomReplyTemplates(): ReviewReplyTemplate[] {
    try {
      const raw = localStorage.getItem(REVIEW_REPLY_TEMPLATES_KEY)
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter(
          (t): t is ReviewReplyTemplate =>
            !!t &&
            typeof t === 'object' &&
            typeof (t as ReviewReplyTemplate).id === 'string' &&
            typeof (t as ReviewReplyTemplate).text === 'string' &&
            (t as ReviewReplyTemplate).text.trim().length > 0
        )
        .map((t) => ({
          id: t.id,
          name: typeof t.name === 'string' && t.name.trim() ? t.name.trim().slice(0, 20) : t.text.trim().slice(0, 12),
          text: t.text.trim().slice(0, 200)
        }))
    } catch {
      return []
    }
  }

  // —— 状态（口径与旧站 AdminReviewCenter.tsx 一致） ——
  const me = ref('')
  const isSuper = ref(false)
  const banner = ref('')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const love = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const songs = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const games = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reports = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const feedbacks = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const appeals = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const approvals = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const contacts = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hits = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hiddenPosts = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handledReports = ref<any[]>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handledAppeals = ref<any[]>([])
  const mediaByPost = ref<Record<string, { id: string; path: string; kind: string; url?: string }[]>>({})
  const songAudioUrls = ref<Record<string, string>>({})
  const names = ref<Record<string, string>>({})
  const loveProfiles = ref<Record<string, { display_name: string | null; real_name: string | null; username: string }>>({})
  const appealTargets = ref<Record<number, AppealTarget>>({})
  const recentOps = ref<RecentOp[]>([])
  const filter = ref<'all' | Kind>('all')
  const reportTargetFilter = ref('all')
  const reportOutcomeFilter = ref<'all' | 'pending' | 'done' | 'rejected'>('pending')
  const appealStatusFilter = ref<'all' | 'pending' | 'approved' | 'rejected'>('pending')
  const appealSortNewestFirst = ref(false)
  const appealWaitSort = ref<'longest' | 'shortest'>('longest')
  const waitSortNewestFirst = ref(false)
  const reportReasonLengthFilter = ref<'all' | 'short' | 'medium' | 'long'>('all')
  const reportDurationSort = ref<'longest' | 'shortest'>('longest')
  // wo55-381 已处理举报按处理时长分档：全部 / <1 小时 / 1–24 小时 / >24 小时
  const reportHandleDurationBucket = ref<'all' | 'lt1' | '1to24' | 'gt24'>('all')
  const onlyOverdue = ref(false)
  // wo55-379 只看待我审批
  const onlyMineTodo = ref(false)
  const waitBucketFilter = ref<'all' | 'lt1' | '1to24' | 'gt24'>('all')
  const onlyBacklog72 = ref(false)
  const appealWaitBucket = ref<'all' | 'lt24' | '24to72' | 'gt72'>('all')
  const reportReasonDrafts = ref<Record<number, string>>({})
  const personFilter = ref('all')
  const todoTargetFilter = ref('all')
  const busyKey = ref<string | null>(null)
  const loading = ref(true)
  const noteDrafts = ref<Record<number, string>>({})
  const replyOpen = ref<number | null>(null)
  const replyText = ref<Record<number, string>>({})
  const replyBusy = ref(false)
  const undoBusyId = ref<number | null>(null)
  const selected = ref<Set<string>>(new Set())
  const batchBusy = ref(false)
  const batchRejectReason = ref('')
  const customReplyTemplates = ref<ReviewReplyTemplate[]>(loadCustomReplyTemplates())
  const replyTemplateManageOpen = ref(false)
  const newTemplateName = ref('')
  const newTemplateText = ref('')
  // wo55-378 编辑自定义模板弹窗状态
  const editTemplateDialogVisible = ref(false)
  const editTemplateId = ref('')
  const editTemplateName = ref('')
  const editTemplateText = ref('')
  // wo55-380 举报目标解析（复用 admin_appeal_target）与「同时禁言作者」勾选
  const reportTargets = ref<Record<number, AppealTarget>>({})
  const reportMuteChecked = ref<Record<number, boolean>>({})

  function setMsg(s: string) {
    banner.value = s
  }
  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }
  function formatTime(s: string) {
    return new Date(s).toLocaleString()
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
  async function promptIt(
    message: string,
    placeholder = '',
    confirmText = '确认',
    validator?: (v: string) => boolean | string
  ): Promise<string | null> {
    try {
      const { value } = await ElMessageBox.prompt(message, '请填写', {
        confirmButtonText: confirmText,
        cancelButtonText: '取消',
        inputPlaceholder: placeholder,
        inputValidator: validator
      })
      return value ?? ''
    } catch {
      return null
    }
  }
  function nameOf(id: string | null | undefined): string {
    return id ? names.value[id] || '…' : '…'
  }
  function personDisplayName(id: string): string {
    const n = names.value[id]
    return n && n !== '…' ? n : id.slice(0, 8)
  }
  function loveProfileName(p: { author_id: string }): string {
    const profile = loveProfiles.value[p.author_id]
    return profile?.display_name || profile?.username || nameOf(p.author_id)
  }
  function waitHours(at: string): number {
    return Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 3600000))
  }
  function reasonLengthBucket(reason: string | null | undefined): 'short' | 'medium' | 'long' {
    const len = (reason || '').length
    if (len < 30) return 'short'
    if (len <= 100) return 'medium'
    return 'long'
  }
  function handleDurationMs(createdAt: string, handledAt: string | null | undefined): number | null {
    if (!handledAt) return null
    const ms = new Date(handledAt).getTime() - new Date(createdAt).getTime()
    if (!Number.isFinite(ms) || ms < 0) return null
    return ms
  }
  function handleDurationText(createdAt: string, handledAt: string | null | undefined): string | null {
    const ms = handleDurationMs(createdAt, handledAt)
    if (ms === null) return null
    const minutes = Math.floor(ms / 60000)
    if (minutes < 60) return `${minutes} 分钟`
    const hours = Math.floor(ms / 3600000)
    if (hours < 48) return `${hours} 小时`
    return `${Math.floor(hours / 24)} 天`
  }
  function appealWaitHours(a: { created_at: string; handled_at: string | null }): string {
    const end = a.handled_at ? new Date(a.handled_at).getTime() : Date.now()
    const ms = end - new Date(a.created_at).getTime()
    return (Math.max(0, ms) / 3600000).toFixed(1)
  }
  function appealWaitHoursNum(a: { created_at: string; handled_at: string | null }): number {
    const end = a.handled_at ? new Date(a.handled_at).getTime() : Date.now()
    const ms = end - new Date(a.created_at).getTime()
    return Number.isFinite(ms) ? Math.max(0, ms) / 3600000 : NaN
  }
  function reportWaitHours(r: { created_at: string }): string {
    const ms = Date.now() - new Date(r.created_at).getTime()
    if (!Number.isFinite(ms) || ms < 0) return ''
    return (ms / 3600000).toFixed(1)
  }
  function isOverdueItem(item: Item): boolean {
    return waitHours(item.at) >= 24
  }
  function approvalActionLabel(item: { action_type: string; requested_role: string | null }): string {
    return item.action_type === 'delete_member_account'
      ? '永久删除成员账号'
      : '调整成员角色为' + (item.requested_role === 'admin' ? '内容管理员' : '普通成员')
  }
  function targetStateLabel(target: AppealTarget): string {
    if (!target.exists) return '目标已不存在'
    if (target.deleted) return '已被删除'
    switch (target.state) {
      case 'hidden':
        return '已被隐藏'
      case 'rejected':
        return '未通过'
      case 'pending':
        return '审核中'
      case 'active':
        return '限制生效中'
      case 'visible':
      case 'published':
        return '正常显示'
      case 'deleted':
        return '已被删除'
      default:
        return target.state ?? ''
    }
  }
  function opLabel(op: RecentOp): string {
    if (op.action === 'moderate_undo') return `撤销了操作 #${op.undo_of ?? ''}`
    if (op.action === 'post_pin_set') return '置顶/精选调整'
    const verb = modActionLabels[op.mod_action ?? ''] ?? '审核操作'
    return `${verb}${targetTypeLabel(op.kind ?? '')}`
  }
  function isExpiringSoon(expiresAt: string): boolean {
    return new Date(expiresAt).getTime() - Date.now() < 24 * 3600 * 1000
  }
  function setFilter(k: 'all' | Kind) {
    filter.value = k
    reportTargetFilter.value = 'all'
    reportOutcomeFilter.value = 'pending'
    appealStatusFilter.value = 'pending'
    appealSortNewestFirst.value = false
    personFilter.value = 'all'
    reportReasonLengthFilter.value = 'all'
    reportDurationSort.value = 'longest'
    reportHandleDurationBucket.value = 'all'
    onlyMineTodo.value = false
    todoTargetFilter.value = 'all'
    waitBucketFilter.value = 'all'
    onlyBacklog72.value = false
    appealWaitBucket.value = 'all'
  }
  function toggleAppealSort() {
    const next = !appealSortNewestFirst.value
    appealSortNewestFirst.value = next
    appealWaitSort.value = next ? 'shortest' : 'longest'
  }
  function toggleAppealWaitSort() {
    const next = appealWaitSort.value === 'longest' ? 'shortest' : 'longest'
    appealWaitSort.value = next
    appealSortNewestFirst.value = next === 'shortest'
  }

  // 旧站 go(tab)：已搬的页签跳路由，未搬的如实提示，不跳转到不存在的页。
  const TAB_ROUTES: Record<string, string> = {
    loveWall: '/admin/pending/loveWall',
    songWall: '/admin/pending/songWall',
    game: '/admin/pending/game',
    moderate: '/admin/pending/moderate',
    feedback: '/admin/pending/feedback',
    reviewCenter: '/admin/pending/reviewCenter',
    approvals: '/admin/pending/approvals',
    accounts: '/admin/members/accounts',
    authorizedRequests: '/admin/pending/authorizedRequests',
    contentManager: '/admin/content/contentManager',
    notifications: '/admin/messaging/notifications',
    security: '/admin/system/security'
  }
  function goTab(tab: string) {
    const to = TAB_ROUTES[tab]
    if (to) void router.push(to)
    else ElMessage.info('该页签尚未搬过来，待后续批次。')
  }
  function jumpToMember(userId: string) {
    // 成员管理已随第 3 批上线：带 ?q=<用户 id> 跳过去，成员页搜索框直接定位该成员。
    void router.push({ path: '/admin/members/accounts', query: { q: userId } })
  }

  // —— 取数 ——
  async function loadOps() {
    const { data, error } = await supabase.rpc('admin_recent_moderation_ops', { p_limit: 20 })
    if (!error) recentOps.value = ((data ?? []) as unknown) as RecentOp[]
  }

  async function load(quiet = false) {
    if (!quiet) loading.value = true
    const [lv, sg, gm, rp, fb, ap, av, ct, ht, hp, hr, ha] = await Promise.all([
      supabase.from('love_wall_posts').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(100),
      supabase.from('song_posts').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(100),
      supabase
        .from('game_profiles')
        .select('id, profile_id, game_name, rank, game_uid, status, created_at')
        .eq('status', 'pending')
        .order('created_at', { ascending: true })
        .limit(100),
      supabase.from('reports').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(100),
      supabase
        .from('feedbacks')
        .select('id, name, contact, content, kind, status, created_at, user_id, admin_note, handled_at')
        .in('status', ['open', 'in_progress'])
        .order('created_at', { ascending: true })
        .limit(100),
      supabase.from('appeals').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(100),
      isSuper.value ? supabase.rpc('admin_sensitive_action_requests') : Promise.resolve({ data: [], error: null }),
      supabase
        .from('authorized_request_queue')
        .select('*')
        .in('status', ['selected', 'pending', 'pending_confirm'])
        .order('created_at', { ascending: true })
        .limit(100),
      isSuper.value
        ? supabase.from('moderation_hits').select('*').is('resolved_at', null).order('created_at', { ascending: true }).limit(100)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('posts')
        .select('id, author_id, content, section, created_at, moderation_status, hidden_reason, hidden_at')
        .eq('moderation_status', 'hidden')
        .order('created_at', { ascending: true })
        .limit(100),
      supabase
        .from('reports')
        .select('*')
        .in('status', ['done', 'rejected'])
        .order('handled_at', { ascending: false, nullsFirst: false })
        .limit(100),
      supabase
        .from('appeals')
        .select('*')
        .in('status', ['approved', 'rejected'])
        .order('handled_at', { ascending: false, nullsFirst: false })
        .limit(100)
    ])
    const loveRows = (lv.data ?? []) as any[]
    const fbRows = (fb.data ?? []) as any[]
    const appealRows = (ap.data ?? []) as any[]
    love.value = loveRows
    songs.value = (sg.data ?? []) as any[]
    games.value = (gm.data ?? []) as any[]
    reports.value = (rp.data ?? []) as any[]
    feedbacks.value = fbRows
    appeals.value = appealRows
    approvals.value = ((av.data ?? []) as { status: string }[]).filter((x) => x.status === 'pending')
    contacts.value = (ct.data ?? []) as any[]
    hits.value = (ht.data ?? []) as any[]
    hiddenPosts.value = (hp.data ?? []) as any[]
    handledReports.value = (hr.data ?? []) as any[]
    handledAppeals.value = (ha.data ?? []) as any[]
    noteDrafts.value = Object.fromEntries(fbRows.map((f) => [f.id, f.admin_note ?? '']))

    if (appealRows.length) {
      const targets = await Promise.all(
        appealRows.map(async (row) => {
          const { data, error } = await supabase.rpc('admin_appeal_target', {
            p_target_type: row.target_type,
            p_target_id: row.target_id
          })
          return [
            row.id,
            error ? { exists: false, target_type: row.target_type, target_id: row.target_id } : (data as unknown as AppealTarget)
          ] as const
        })
      )
      appealTargets.value = Object.fromEntries(targets)
    } else appealTargets.value = {}
    // wo55-380 举报目标解析：与申诉同一调用 admin_appeal_target，取 author_id；
    // 目标类型不支持时 RPC 报错，这里记 exists:false + state:'__error__'，复选框禁用并写清原因。
    if (reports.value.length) {
      const rtargets = await Promise.all(
        reports.value.map(async (row) => {
          const { data, error } = await supabase.rpc('admin_appeal_target', {
            p_target_type: row.target_type,
            p_target_id: row.target_id
          })
          return [
            row.id,
            error
              ? { exists: false, target_type: row.target_type, target_id: String(row.target_id), state: '__error__' }
              : (data as unknown as AppealTarget)
          ] as const
        })
      )
      reportTargets.value = Object.fromEntries(rtargets)
    } else reportTargets.value = {}
    void loadOps()

    if (loveRows.length) {
      const { data: mrows } = await supabase.rpc('love_wall_media_for_posts', { p_post_ids: loveRows.map((x) => x.id) })
      const mlist = ((mrows ?? []) as { id: string; post_id: string; path: string | null; kind: string }[]).filter(
        (row): row is { id: string; post_id: string; path: string; kind: string } =>
          typeof row.path === 'string' && row.path.length > 0
      )
      if (mlist.length) {
        const signed = await getSignedUrls('media', mlist.map((m) => m.path)).catch(() => ({} as Record<string, string>))
        const grouped: Record<string, { id: string; path: string; kind: string; url?: string }[]> = {}
        mlist.forEach((m) => {
          ;(grouped[m.post_id] = grouped[m.post_id] || []).push({ id: m.id, path: m.path, kind: m.kind, url: signed[m.path] })
        })
        mediaByPost.value = grouped
      } else mediaByPost.value = {}
      const { data: people } = await supabase
        .from('profiles')
        .select('id,username,display_name,real_name')
        .in('id', [...new Set(loveRows.map((p) => p.author_id))])
      loveProfiles.value = Object.fromEntries(
        ((people ?? []) as { id: string; display_name: string | null; real_name: string | null; username: string }[]).map((p) => [p.id, p])
      )
    } else {
      mediaByPost.value = {}
      loveProfiles.value = {}
    }

    // 歌声试听：song-audio 私有桶，逐条取签名 URL。
    const urls: Record<string, string> = {}
    await Promise.all(
      (songs.value as { id: string; audio_path: string | null }[]).map(async (s) => {
        const url = await getSignedUrl('song-audio', s.audio_path)
        if (url) urls[s.id] = url
      })
    )
    songAudioUrls.value = urls

    const ids = new Set<string>()
    loveRows.forEach((x) => ids.add(x.author_id))
    ;(sg.data ?? []).forEach((x: { author_id: string }) => ids.add(x.author_id))
    ;(gm.data ?? []).forEach((x: { profile_id: string }) => ids.add(x.profile_id))
    ;(rp.data ?? []).forEach((x: { reporter_id: string | null; handled_by: string | null }) => {
      if (x.reporter_id) ids.add(x.reporter_id)
      if (x.handled_by) ids.add(x.handled_by)
    })
    ;(hr.data ?? []).forEach((x: { reporter_id: string | null; handled_by: string | null }) => {
      if (x.reporter_id) ids.add(x.reporter_id)
      if (x.handled_by) ids.add(x.handled_by)
    })
    fbRows.forEach((x) => {
      if (x.user_id) ids.add(x.user_id)
    })
    appealRows.forEach((x) => ids.add(x.profile_id))
    ;(ct.data ?? []).forEach((x: { profile_id: string }) => ids.add(x.profile_id))
    ;(ht.data ?? []).forEach((x: { author_id: string | null }) => {
      if (x.author_id) ids.add(x.author_id)
    })
    ;(hp.data ?? []).forEach((x: { author_id: string }) => ids.add(x.author_id))
    if (ids.size) {
      const { data: dir } = await supabase.rpc('member_directory', { q: '', lim: 200, skip: 0 })
      const mp: Record<string, string> = {}
      ;((dir ?? []) as { id: string; display_name: string | null; username: string }[]).forEach((x) => {
        if (ids.has(x.id)) mp[x.id] = x.display_name ?? x.username
      })
      names.value = mp
    } else names.value = {}
    if (!quiet) loading.value = false
  }

  // —— 派生列表与筛选 ——
  const reportRowsInView = computed(() => {
    if (filter.value !== 'report' || reportOutcomeFilter.value === 'pending') {
      return reports.value.map((row) => ({ row, handled: false }))
    }
    if (reportOutcomeFilter.value === 'all') {
      return [
        ...reports.value.map((row) => ({ row, handled: false })),
        ...handledReports.value.map((row) => ({ row, handled: true }))
      ]
    }
    return handledReports.value.filter((r) => r.status === reportOutcomeFilter.value).map((row) => ({ row, handled: true }))
  })
  const appealRowsInView = computed(() => {
    if (filter.value !== 'appeal' || appealStatusFilter.value === 'pending') {
      return appeals.value.map((row) => ({ row, handled: false }))
    }
    if (appealStatusFilter.value === 'all') {
      return [
        ...appeals.value.map((row) => ({ row, handled: false })),
        ...handledAppeals.value.map((row) => ({ row, handled: true }))
      ]
    }
    return handledAppeals.value.filter((a) => a.status === appealStatusFilter.value).map((row) => ({ row, handled: true }))
  })
  const reportOutcomeCounts = computed(() => ({
    pending: reports.value.length,
    done: handledReports.value.filter((r) => r.status === 'done').length,
    rejected: handledReports.value.filter((r) => r.status === 'rejected').length
  }))
  const reportOutcomeTotal = computed(
    () => reportOutcomeCounts.value.pending + reportOutcomeCounts.value.done + reportOutcomeCounts.value.rejected
  )
  const reportOutcomeDistribution = computed(() => [
    { label: '待处理', n: reportOutcomeCounts.value.pending },
    { label: '已处理', n: reportOutcomeCounts.value.done },
    { label: '已驳回', n: reportOutcomeCounts.value.rejected }
  ])
  const appealStatusCounts = computed(() => ({
    pending: appeals.value.length,
    approved: handledAppeals.value.filter((a) => a.status === 'approved').length,
    rejected: handledAppeals.value.filter((a) => a.status === 'rejected').length
  }))

  const preOverdueItems = computed<Item[]>(() => {
    const all: Item[] = [
      ...love.value.map((row, i) => ({ kind: 'love' as const, key: 'love-' + row.id, at: row.created_at, pos: i + 1, row })),
      ...songs.value.map((row, i) => ({ kind: 'song' as const, key: 'song-' + row.id, at: row.created_at, pos: i + 1, row })),
      ...games.value.map((row, i) => ({ kind: 'game' as const, key: 'game-' + row.id, at: row.created_at, pos: i + 1, row })),
      ...reportRowsInView.value.map(({ row, handled }, i) => ({ kind: 'report' as const, key: 'report-' + row.id, at: row.created_at, pos: i + 1, row, handled })),
      ...feedbacks.value.map((row, i) => ({ kind: 'feedback' as const, key: 'fb-' + row.id, at: row.created_at, pos: i + 1, row })),
      ...appealRowsInView.value.map(({ row, handled }, i) => ({ kind: 'appeal' as const, key: 'appeal-' + row.id, at: row.created_at, pos: i + 1, row, handled })),
      ...approvals.value.map((row, i) => ({ kind: 'approval' as const, key: 'approval-' + row.id, at: row.created_at, pos: i + 1, row })),
      ...contacts.value.map((row, i) => ({ kind: 'contact' as const, key: 'contact-' + row.id, at: row.created_at, pos: i + 1, row })),
      ...hits.value.map((row, i) => ({ kind: 'hit' as const, key: 'hit-' + row.id, at: row.created_at, pos: i + 1, row })),
      ...hiddenPosts.value.map((row, i) => ({ kind: 'hiddenPost' as const, key: 'hiddenPost-' + row.id, at: row.created_at, pos: i + 1, row }))
    ]
    const newestFirst = filter.value === 'appeal' ? appealWaitSort.value === 'shortest' : waitSortNewestFirst.value
    all.sort((a, b) => (newestFirst ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at)))
    if (filter.value === 'report' && reportOutcomeFilter.value !== 'pending') {
      const durationOf = (item: Item) => (item.kind === 'report' ? handleDurationMs(item.row.created_at, item.row.handled_at) : null)
      all.sort((a, b) => {
        const da = durationOf(a)
        const db = durationOf(b)
        if (da === null && db === null) return 0
        if (da === null) return 1
        if (db === null) return -1
        return reportDurationSort.value === 'longest' ? db - da : da - db
      })
    }
    const filtered = filter.value === 'all' ? all : all.filter((x) => x.kind === filter.value)
    const byTarget =
      filter.value === 'report' && reportTargetFilter.value !== 'all'
        ? filtered.filter((x) => x.kind === 'report' && x.row.target_type === reportTargetFilter.value)
        : filtered
    const byReasonLength =
      filter.value === 'report' && reportReasonLengthFilter.value !== 'all'
        ? byTarget.filter((x) => x.kind === 'report' && reasonLengthBucket(x.row.reason) === reportReasonLengthFilter.value)
        : byTarget
    // wo55-381 处理时长分档：只在看已处理举报时生效；待处理项原样通过，
    // 无 handled_at 的已处理项不进分档（分档下不显示，「全部」里仍在）。
    const byHandleDuration =
      filter.value === 'report' && reportOutcomeFilter.value !== 'pending' && reportHandleDurationBucket.value !== 'all'
        ? byReasonLength.filter(
            (x) =>
              x.kind !== 'report' ||
              !x.handled ||
              reportHandleDurationBucketOf(handleDurationMs(x.row.created_at, x.row.handled_at), reportHandleDurationBucket.value)
          )
        : byReasonLength
    if (filter.value === 'report' && personFilter.value !== 'all') {
      return byHandleDuration.filter(
        (x) => x.kind === 'report' && (personFilter.value === '__unknown__' ? !x.row.reporter_id : x.row.reporter_id === personFilter.value)
      )
    }
    if (filter.value === 'appeal' && personFilter.value !== 'all') {
      return byHandleDuration.filter((x) => x.kind === 'appeal' && x.row.profile_id === personFilter.value)
    }
    return byHandleDuration
  })

  const overdueCount = computed(() => preOverdueItems.value.filter(isOverdueItem).length)
  const waitBucketCounts = computed(() => {
    const next = { all: 0, lt1: 0, '1to24': 0, gt24: 0 }
    preOverdueItems.value.forEach((item) => {
      if ((item.kind === 'report' || item.kind === 'appeal') && item.handled) return
      next.all++
      const h = waitHours(item.at)
      if (h < 1) next.lt1++
      else if (h < 24) next['1to24']++
      else next.gt24++
    })
    return next
  })
  const backlogStats = computed(() => {
    const ats = [
      ...love.value.map((r) => r.created_at),
      ...songs.value.map((r) => r.created_at),
      ...games.value.map((r) => r.created_at),
      ...reports.value.map((r) => r.created_at),
      ...feedbacks.value.map((r) => r.created_at),
      ...appeals.value.map((r) => r.created_at),
      ...approvals.value.map((r) => r.created_at),
      ...contacts.value.map((r) => r.created_at),
      ...hits.value.map((r) => r.created_at),
      ...hiddenPosts.value.map((r) => r.created_at)
    ]
    return { total: ats.length, backlog72: ats.filter((at) => waitHours(at) >= 72).length }
  })
  const appealWaitBucketCounts = computed(() => {
    const next = { all: 0, lt24: 0, '24to72': 0, gt72: 0 }
    preOverdueItems.value.forEach((item) => {
      if (item.kind !== 'appeal') return
      next.all++
      const h = appealWaitHoursNum(item.row)
      if (!Number.isFinite(h)) return
      if (h < 24) next.lt24++
      else if (h <= 72) next['24to72']++
      else next.gt72++
    })
    return next
  })

  const items = computed<Item[]>(() => {
    const base0 = onlyOverdue.value ? preOverdueItems.value.filter(isOverdueItem) : preOverdueItems.value
    const base = onlyBacklog72.value
      ? base0.filter((item) => !((item.kind === 'report' || item.kind === 'appeal') && item.handled) && waitHours(item.at) >= 72)
      : base0
    const byTarget =
      filter.value !== 'all' || todoTargetFilter.value === 'all'
        ? base
        : base.filter((item) => (item.kind === 'report' || item.kind === 'appeal') && item.row.target_type === todoTargetFilter.value)
    const byAppealBucket =
      filter.value === 'appeal' && appealWaitBucket.value !== 'all'
        ? byTarget.filter((item) => {
            if (item.kind !== 'appeal') return true
            const h = appealWaitHoursNum(item.row)
            if (!Number.isFinite(h)) return false
            if (appealWaitBucket.value === 'lt24') return h < 24
            if (appealWaitBucket.value === '24to72') return h >= 24 && h <= 72
            return h > 72
          })
        : byTarget
    const byWait =
      waitBucketFilter.value === 'all'
        ? byAppealBucket
        : byAppealBucket.filter((item) => {
            if ((item.kind === 'report' || item.kind === 'appeal') && item.handled) return true
            const h = waitHours(item.at)
            if (waitBucketFilter.value === 'lt1') return h < 1
            if (waitBucketFilter.value === '1to24') return h >= 1 && h < 24
            return h >= 24
          })
    // wo55-379 只看待我审批：只留未处理的、待我审批的待办，已处理记录不属于待办、开关开时不显示。
    if (!onlyMineTodo.value) return byWait
    return byWait.filter((item) => !isHandledItem(item) && isActionableForMe(item))
  })

  // wo55-379 只看待我审批的判定：审批类照搬审批中心 isActionableForMe
  // （待审批且非我发起，申请人不能批自己的申请）；其余待办无指派人字段，
  // 均为待我处理，本人发起的除外。
  function isActionableForMe(item: Item): boolean {
    if (!me.value) return false
    const row = item.row
    switch (item.kind) {
      case 'approval':
        return row.requester_id !== me.value
      case 'love':
      case 'song':
        return row.author_id !== me.value
      case 'game':
        return row.profile_id !== me.value
      case 'report':
        return row.reporter_id !== me.value
      case 'feedback':
        return !row.user_id || row.user_id !== me.value
      case 'appeal':
      case 'contact':
        return row.profile_id !== me.value
      case 'hit':
        return !row.author_id || row.author_id !== me.value
      case 'hiddenPost':
        return row.author_id !== me.value
      default:
        return true
    }
  }

  const counts = computed<Record<'all' | Kind, number>>(() => ({
    all:
      love.value.length + songs.value.length + games.value.length + reports.value.length + feedbacks.value.length + appeals.value.length + approvals.value.length + contacts.value.length + hits.value.length + hiddenPosts.value.length,
    love: love.value.length,
    song: songs.value.length,
    game: games.value.length,
    report: reports.value.length,
    feedback: feedbacks.value.length,
    appeal: appeals.value.length,
    approval: approvals.value.length,
    contact: contacts.value.length,
    hit: hits.value.length,
    hiddenPost: hiddenPosts.value.length
  }))

  const reportTargetTypes = computed(() => {
    const m = new Map<string, number>()
    reportRowsInView.value.forEach(({ row: r }) => {
      const t = r.target_type || '（未填）'
      m.set(t, (m.get(t) ?? 0) + 1)
    })
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  })
  const reportReasonLengthCounts = computed(() => {
    const next = { short: 0, medium: 0, long: 0 }
    reportRowsInView.value.forEach(({ row: r }) => {
      next[reasonLengthBucket(r.reason)] += 1
    })
    return next
  })
  // wo55-381 已处理举报处理时长分档条数：只计当前处理结果视图里的已处理项；
  // 处理时长 = handled_at − created_at，无 handled_at 的不进分档（只在「全部」里）。
  const reportHandleDurationCounts = computed(() => {
    const next = { all: 0, lt1: 0, '1to24': 0, gt24: 0 }
    reportRowsInView.value.forEach(({ row, handled }) => {
      if (!handled) return
      const ms = handleDurationMs(row.created_at, row.handled_at)
      if (ms === null) return
      next.all++
      if (ms < 3600000) next.lt1++
      else if (ms <= 24 * 3600000) next['1to24']++
      else next.gt24++
    })
    return next
  })
  function reportHandleDurationBucketOf(ms: number | null, bucket: 'all' | 'lt1' | '1to24' | 'gt24'): boolean {
    if (ms === null) return false
    if (bucket === 'all') return true
    if (bucket === 'lt1') return ms < 3600000
    if (bucket === '1to24') return ms >= 3600000 && ms <= 24 * 3600000
    return ms > 24 * 3600000
  }
  const personOptions = computed(() => {
    const m = new Map<string, number>()
    if (filter.value === 'report') {
      reportRowsInView.value.forEach(({ row: r }) => {
        if (r.reporter_id) m.set(r.reporter_id, (m.get(r.reporter_id) ?? 0) + 1)
      })
    } else if (filter.value === 'appeal') {
      appealRowsInView.value.forEach(({ row: a }) => m.set(a.profile_id, (m.get(a.profile_id) ?? 0) + 1))
    } else return [] as { id: string; label: string; count: number }[]
    return [...m.entries()]
      .map(([id, count]) => ({ id, label: personDisplayName(id), count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-CN'))
  })
  const unknownPersonCount = computed(() => {
    if (filter.value !== 'report') return 0
    return reportRowsInView.value.filter(({ row: r }) => !r.reporter_id).length
  })
  const todoTargetTypes = computed(() => {
    const m = new Map<string, number>()
    preOverdueItems.value.forEach((item) => {
      if (item.kind !== 'report' && item.kind !== 'appeal') return
      if (item.handled) return
      const t = item.row.target_type || '（未填）'
      m.set(t, (m.get(t) ?? 0) + 1)
    })
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  })
  const isHandledItem = (item: Item) => (item.kind === 'report' || item.kind === 'appeal') && item.handled
  const todoItems = computed(() => items.value.filter((item) => !isHandledItem(item)))
  // wo55-379 只看待我审批条数：按待办聚合（未处理项）计，与开关是否打开无关。
  const onlyMineTodoCount = computed(() => preOverdueItems.value.filter((item) => !isHandledItem(item) && isActionableForMe(item)).length)
  const emptyText = computed(() =>
    counts.value.all === 0
      ? '全部处理完了，没有待办。'
      : onlyBacklog72.value
        ? '没有等待超过 72 小时的待办。'
        : onlyMineTodo.value
          ? '没有待你审批的待办。'
          : (filter.value === 'report' && reportOutcomeFilter.value !== 'pending') ||
              (filter.value === 'appeal' && appealStatusFilter.value !== 'pending')
            ? '这个筛选下没有已处理记录。'
            : '这个分类没有待办。'
  )

  // —— 批量 ——
  const batchable = (item: Item) =>
    item.kind === 'love' || item.kind === 'song' || item.kind === 'game' || (item.kind === 'report' && !item.handled)
  const selectable = (item: Item) => batchable(item) || item.kind === 'feedback' || (item.kind === 'appeal' && !item.handled)
  function toggleSelect(key: string) {
    const next = new Set(selected.value)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    selected.value = next
  }
  function selectAllKind() {
    let kind: Kind | null = filter.value === 'all' ? null : filter.value
    if (!kind) {
      const first = items.value.find((item) => selectable(item) && selected.value.has(item.key)) ?? items.value.find((item) => selectable(item))
      kind = first ? first.kind : null
    }
    if (!kind) return
    const keys = items.value.filter((item) => item.kind === kind && selectable(item)).map((item) => item.key)
    if (!keys.length) return
    selected.value = new Set([...selected.value, ...keys])
    setMsg(`已全选${kindMeta[kind as Kind].label}类 ${keys.length} 条。`)
  }
  function selectAllPage() {
    const keys = items.value.filter((item) => selectable(item)).map((item) => item.key)
    if (!keys.length) return
    selected.value = new Set([...selected.value, ...keys])
    setMsg(`已全选本页 ${keys.length} 条。`)
  }
  const selectedBatchable = computed(() => items.value.filter((item) => batchable(item) && selected.value.has(item.key)))
  const selectedFeedback = computed(() => items.value.filter((item) => item.kind === 'feedback' && selected.value.has(item.key)))
  const selectedAppeal = computed(() => items.value.filter((item) => item.kind === 'appeal' && selected.value.has(item.key)))
  const selectableInView = computed(() => items.value.filter((item) => selectable(item)))
  const selectedTotal = computed(() => selectedBatchable.value.length + selectedFeedback.value.length + selectedAppeal.value.length)
  const selectAllKindLabel = computed(() => {
    if (filter.value !== 'all') return `全选本类（${kindMeta[filter.value].label}）`
    const first = items.value.find((item) => selectable(item) && selected.value.has(item.key)) ?? items.value.find((item) => selectable(item))
    return first ? `全选本类（${kindMeta[first.kind].label}）` : '全选本类'
  })
  const allReplyTemplates = computed(() => [...reviewReplyTemplatesBuiltin, ...customReplyTemplates.value])
  function applyReplyTemplate(text: string) {
    const clean = batchRejectReason.value.trim()
    if (!clean) {
      batchRejectReason.value = text
      return
    }
    if (clean.split('\n').some((line) => line.trim() === text)) return
    batchRejectReason.value = batchRejectReason.value.replace(/\s+$/, '') + '\n' + text
  }
  function addCustomReplyTemplate() {
    const name = newTemplateName.value.trim().slice(0, 20)
    const text = newTemplateText.value.trim().slice(0, 200)
    if (!name || !text) {
      setMsg('新增模板：请先填写模板名称和内容。')
      return
    }
    const next = [...customReplyTemplates.value, { id: 'custom-' + Date.now().toString(36), name, text }]
    customReplyTemplates.value = next
    try {
      localStorage.setItem(REVIEW_REPLY_TEMPLATES_KEY, JSON.stringify(next))
    } catch {
      /* 本机存不下只影响模板，不阻断审核 */
    }
    newTemplateName.value = ''
    newTemplateText.value = ''
    setMsg(`已新增快捷回复模板「${name}」。`)
  }
  // wo55-378 编辑自定义模板：只改自定义模板，内置 4 条不在此列表里、没有编辑入口；
  // 保存写回同一 localStorage 键（qz-review-reply-templates）。
  function openEditCustomReplyTemplate(t: ReviewReplyTemplate) {
    editTemplateId.value = t.id
    editTemplateName.value = t.name
    editTemplateText.value = t.text
    editTemplateDialogVisible.value = true
  }
  function saveEditCustomReplyTemplate() {
    const name = editTemplateName.value.trim().slice(0, 20)
    const text = editTemplateText.value.trim().slice(0, 200)
    if (!name || !text) {
      setMsg('保存模板：请先填写模板名称和内容。')
      return
    }
    const target = customReplyTemplates.value.find((t) => t.id === editTemplateId.value)
    if (!target) {
      editTemplateDialogVisible.value = false
      return
    }
    const next = customReplyTemplates.value.map((t) => (t.id === editTemplateId.value ? { ...t, name, text } : t))
    customReplyTemplates.value = next
    try {
      localStorage.setItem(REVIEW_REPLY_TEMPLATES_KEY, JSON.stringify(next))
    } catch {
      /* 本机存不下只影响模板，不阻断审核 */
    }
    editTemplateDialogVisible.value = false
    setMsg(`已修改快捷回复模板「${name}」。`)
  }
  // wo55-380 举报作者禁言状态：作者解析复用 admin_appeal_target（load 里已查好）；
  // 禁言 RPC 本身只限超管（生产函数校验），非超管直接禁用；目标已删/查不到作者/
  // 作者就是本人时同样禁用并写清原因。
  function reportMuteState(row: { id: number; target_type: string; target_id: string }): {
    disabled: boolean
    reason: string
    authorId: string | null
    authorName: string
  } {
    if (!isSuper.value) return { disabled: true, reason: '仅超级管理员可执行禁言', authorId: null, authorName: '' }
    const target = reportTargets.value[row.id]
    if (!target) return { disabled: true, reason: '作者信息加载中', authorId: null, authorName: '' }
    if (target.state === '__error__') return { disabled: true, reason: '目标类型不支持，查不到作者', authorId: null, authorName: '' }
    if (!target.exists) return { disabled: true, reason: '目标已不存在，查不到作者', authorId: null, authorName: '' }
    if (target.deleted) return { disabled: true, reason: '目标已被删除，不再禁言作者', authorId: null, authorName: '' }
    if (!target.author_id) return { disabled: true, reason: '查不到作者', authorId: null, authorName: '' }
    if (target.author_id === me.value)
      return { disabled: true, reason: '被举报作者就是你本人', authorId: target.author_id, authorName: target.author_name ?? '' }
    return { disabled: false, reason: '', authorId: target.author_id, authorName: target.author_name ?? '' }
  }
  async function deleteCustomReplyTemplate(id: string) {
    const target = customReplyTemplates.value.find((t) => t.id === id)
    if (!target) return
    if (!(await confirmIt(`删除自定义模板「${target.name}」？删除后点模板时不再出现。`, true, '确认删除'))) return
    const next = customReplyTemplates.value.filter((t) => t.id !== id)
    customReplyTemplates.value = next
    try {
      localStorage.setItem(REVIEW_REPLY_TEMPLATES_KEY, JSON.stringify(next))
    } catch {
      /* ignore */
    }
    setMsg(`已删除自定义模板「${target.name}」。`)
  }
  function failDetail(fails: { label: string; id: string | number; reason: string }[]): string {
    if (!fails.length) return ''
    const shown = fails.slice(0, 10).map((f) => `${f.label}#${f.id}：${f.reason}`).join('\n')
    const extra = fails.length > 10 ? `\n另有 ${fails.length - 10} 条失败未列出。` : ''
    return `\n失败明细：\n${shown}${extra}`
  }

  // —— 批量操作 ——
  async function batchDecide(approve: boolean) {
    if (!selectedBatchable.value.length || batchBusy.value) return
    const verb = approve ? '通过' : '驳回'
    if (
      !(await confirmIt(`确认批量${verb}选中的 ${selectedBatchable.value.length} 条待办？反馈与申诉不在此批量范围内。`, !approve, `确认批量${verb}`))
    )
      return
    const reason = approve ? '' : batchRejectReason.value.trim().slice(0, 500)
    if (!approve && !reason) {
      if (!(await confirmIt('不填理由直接批量驳回？', true, '直接批量驳回'))) return
    }
    batchBusy.value = true
    let success = 0
    const fails: { label: string; id: string | number; reason: string }[] = []
    for (const item of selectedBatchable.value) {
      let error: unknown = null
      if (item.kind === 'love') {
        ;({ error } = await supabase
          .from('love_wall_posts')
          .update({ status: approve ? 'published' : 'rejected', updated_at: new Date().toISOString() })
          .eq('id', item.row.id))
        if (!error && !approve && reason) await logAdminAction('love_reject', { id: item.row.id, reason, batch: true })
      } else if (item.kind === 'song') {
        ;({ error } = await supabase
          .from('song_posts')
          .update({ status: approve ? 'published' : 'rejected', updated_at: new Date().toISOString() })
          .eq('id', item.row.id))
        if (!error && !approve && reason) await logAdminAction('song_reject', { id: item.row.id, reason, batch: true })
      } else if (item.kind === 'game') {
        ;({ error } = await supabase.rpc('review_game_profile', { pid: item.row.profile_id, approve }))
        if (!error)
          await logAdminAction(approve ? 'game_approve' : 'game_reject', {
            pid: item.row.profile_id,
            batch: true,
            ...(!approve && reason ? { reason } : {})
          })
      } else if (item.kind === 'report') {
        ;({ error } = await supabase
          .from('reports')
          .update({
            status: approve ? 'done' : 'rejected',
            ...(!approve && reason ? { handle_note: reason } : {}),
            handled_at: new Date().toISOString()
          })
          .eq('id', item.row.id))
        if (!error)
          await logAdminAction('report_handle', {
            id: item.row.id,
            result: approve ? 'done' : 'rejected',
            batch: true,
            ...(!approve && reason ? { note: reason } : {})
          })
      }
      if (error) fails.push({ label: kindMeta[item.kind].label, id: item.row.id, reason: errMsg(error) })
      else success++
    }
    batchBusy.value = false
    selected.value = new Set()
    if (!approve) batchRejectReason.value = ''
    await load(true)
    setMsg(
      `批量${verb}完成：成功 ${success} 条，失败 ${fails.length} 条。${!approve && reason ? '统一驳回理由已随本次批量驳回记录。' : ''}${failDetail(fails)}`
    )
  }

  async function batchFeedback() {
    if (!selectedFeedback.value.length || batchBusy.value) return
    const note = await promptIt(`批量标记已处理：选中的 ${selectedFeedback.value.length} 条反馈将统一写入下面这条处理说明（可留空）。`, '统一处理说明（可留空，最多 500 字）', '开始批量处理')
    if (note === null) return
    const cleanNote = note.trim().slice(0, 500) || undefined
    batchBusy.value = true
    let success = 0
    const fails: { label: string; id: string | number; reason: string }[] = []
    for (const item of selectedFeedback.value) {
      if (item.kind !== 'feedback') continue
      const { error } = await supabase.rpc('admin_update_feedback', {
        p_feedback_id: item.row.id,
        p_status: 'done',
        p_admin_note: cleanNote
      })
      if (error) fails.push({ label: '反馈', id: item.row.id, reason: errMsg(error) })
      else success++
    }
    batchBusy.value = false
    selected.value = new Set()
    await load(true)
    setMsg(`批量标记已处理完成：成功 ${success} 条，失败 ${fails.length} 条。${failDetail(fails)}`)
  }

  async function batchAppeal(approve: boolean) {
    if (!selectedAppeal.value.length || batchBusy.value) return
    const verb = approve ? '通过' : '驳回'
    const reply = await promptIt(
      `批量${verb}申诉：选中的 ${selectedAppeal.value.length} 条申诉将统一写入下面这条回复（申诉人可见，可留空）。`,
      '统一回复（可留空，最多 500 字）',
      `开始批量${verb}`
    )
    if (reply === null) return
    const cleanReply = reply.trim().slice(0, 500) || undefined
    batchBusy.value = true
    let success = 0
    const fails: { label: string; id: string | number; reason: string }[] = []
    const skipped: { label: string; id: string | number; reason: string }[] = []
    for (const item of selectedAppeal.value) {
      if (item.kind !== 'appeal') continue
      if (approve && item.row.target_type === 'discipline' && !isSuper.value) {
        skipped.push({ label: '申诉', id: item.row.id, reason: '纪律申诉须超管通过，已跳过' })
        continue
      }
      const { error } = await supabase.rpc('admin_decide_appeal', {
        p_id: item.row.id,
        p_approve: approve,
        p_reply: cleanReply
      })
      if (error) fails.push({ label: '申诉', id: item.row.id, reason: errMsg(error) })
      else success++
    }
    batchBusy.value = false
    selected.value = new Set()
    await load(true)
    const skipText = skipped.length ? `\n跳过 ${skipped.length} 条：\n${skipped.slice(0, 10).map((s) => `申诉#${s.id}：${s.reason}`).join('\n')}` : ''
    setMsg(`批量${verb}申诉完成：成功 ${success} 条，失败 ${fails.length} 条。${failDetail(fails)}${skipText}`)
  }

  // —— 单条操作 ——
  async function loveSetStatus(p: { id: string }, status: string) {
    if (busyKey.value) return
    busyKey.value = 'love-' + p.id
    const { error } = await supabase.from('love_wall_posts').update({ status, updated_at: new Date().toISOString() }).eq('id', p.id)
    busyKey.value = null
    if (error) {
      setMsg('处理失败：请检查管理员权限后重试。')
      return
    }
    await logAdminAction('love_wall_status', { id: p.id, status })
    setMsg(status === 'published' ? '表白已通过并发布。' : '表白已驳回。')
    await load(true)
  }
  async function songSetStatus(s: { id: string }, status: string) {
    if (busyKey.value) return
    busyKey.value = 'song-' + s.id
    const { error } = await supabase.from('song_posts').update({ status, updated_at: new Date().toISOString() }).eq('id', s.id)
    busyKey.value = null
    if (error) {
      setMsg('处理失败：请检查管理员权限后重试。')
      return
    }
    await logAdminAction('song_wall_status', { id: s.id, status })
    setMsg(status === 'published' ? '歌声已通过并发布。' : '歌声已拒绝。')
    await load(true)
  }
  async function gameReview(g: { id: number; profile_id: string }, approve: boolean) {
    if (busyKey.value) return
    busyKey.value = 'game-' + g.id
    const { error } = await supabase.rpc('review_game_profile', { pid: g.profile_id, approve })
    busyKey.value = null
    if (error) {
      setMsg('操作失败：' + errMsg(error))
      return
    }
    await logAdminAction(approve ? 'game_approve' : 'game_reject', { pid: g.profile_id })
    setMsg(approve ? '段位已通过。' : '段位已驳回。')
    await load(true)
  }
  async function reportHandle(r: { id: number; target_type: string; target_id: string }, ok: boolean) {
    if (busyKey.value) return
    const draftReason = (reportReasonDrafts.value[r.id] ?? '').trim()
    const answer = ok ? null : draftReason ? draftReason : await promptIt('驳回原因（可选）：')
    if (!ok && answer === null) return
    const muteOn = !!reportMuteChecked.value[r.id]
    busyKey.value = 'report-' + r.id
    const { error } = await supabase
      .from('reports')
      .update({ status: ok ? 'done' : 'rejected', handle_note: (answer ?? '') || null, handled_at: new Date().toISOString() })
      .eq('id', r.id)
    if (error) {
      busyKey.value = null
      setMsg('失败：' + errMsg(error))
      return
    }
    const next = { ...reportReasonDrafts.value }
    delete next[r.id]
    reportReasonDrafts.value = next
    const nextMute = { ...reportMuteChecked.value }
    delete nextMute[r.id]
    reportMuteChecked.value = nextMute
    await logAdminAction('report_handle', { id: r.id, result: ok ? 'done' : 'rejected', note: answer ?? '' })
    // wo55-380 勾选「同时禁言被举报作者」时，举报处理成功后追加社区禁言 24 小时
    // （成员管理批量禁言的默认时长）；原因复用理由框，RPC 要求原因 8–500 字，
    // 理由太短时补「举报处理：」前缀、仍不足 8 字时用默认原因；禁言成败与举报
    // 处理分开报，禁言失败不影响举报已成功的结论。
    if (!muteOn) {
      setMsg('举报已处理。')
    } else {
      const muteState = reportMuteState(r)
      if (muteState.disabled || !muteState.authorId) {
        setMsg(`举报已处理；禁言未执行：${muteState.reason || '查不到作者'}。`)
      } else {
        let muteReason = draftReason
        if (muteReason.length < 8) muteReason = draftReason ? `举报处理：${draftReason}` : '举报成立，社区禁言 24 小时'
        if (muteReason.length < 8) muteReason = '举报成立，社区禁言 24 小时'
        const { error: muteError } = await supabase.rpc('admin_apply_member_moderation', {
          p_target_user_id: muteState.authorId,
          p_action_type: 'community_mute',
          p_reason: muteReason.slice(0, 500),
          p_duration_hours: 24
        })
        if (muteError) {
          setMsg(`举报已处理；禁言失败：${errMsg(muteError)}（作者未被禁言）。`)
        } else {
          await logAdminAction('report_mute_author', { id: r.id, target_user_id: muteState.authorId, duration_hours: 24, reason: muteReason })
          setMsg(`举报已处理；已同时禁言被举报作者${muteState.authorName ? ` ${muteState.authorName}` : ''}（社区禁言 24 小时）。`)
        }
      }
    }
    busyKey.value = null
    await load(true)
  }
  async function copyReport(r: { target_type: string; target_id: string; reporter_id: string | null; reason: string | null }) {
    const text = [`举报目标：${r.target_type}#${r.target_id}`, `举报人：${nameOf(r.reporter_id)}`, `原因：${r.reason || '（未填写）'}`].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setMsg('举报内容已复制。')
    } catch {
      setMsg('复制失败：这个浏览器不允许直接复制')
    }
  }
  async function fbSave(f: { id: number; user_id: string | null; admin_note: string | null }, status: string) {
    if (busyKey.value) return
    const note = (noteDrafts.value[f.id] ?? f.admin_note ?? '').trim()
    if (note.length > 500) {
      setMsg('给用户的处理说明不能超过 500 字。')
      return
    }
    busyKey.value = 'fb-' + f.id
    const { error } = await supabase.rpc('admin_update_feedback', {
      p_feedback_id: f.id,
      p_status: status,
      p_admin_note: note || undefined
    })
    busyKey.value = null
    if (error) {
      setMsg('更新反馈失败：' + errMsg(error))
      return
    }
    setMsg('反馈状态已更新' + (f.user_id ? '，已向提交人发送进度通知。' : '。'))
    await load(true)
  }
  async function fbReply(f: { id: number; user_id: string | null }) {
    const text = (replyText.value[f.id] || '').trim()
    if (!text || !f.user_id || replyBusy.value) return
    replyBusy.value = true
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()
      if (!user) throw new Error('未登录')
      const { data: cid, error: e1 } = await supabase.rpc('get_or_create_conversation', { other: f.user_id })
      if (e1) throw e1
      const { error: e2 } = await supabase.from('messages').insert({ conversation_id: Number(cid), sender_id: user.id, body: text.slice(0, 2000) })
      if (e2) throw e2
      replyText.value = { ...replyText.value, [f.id]: '' }
      replyOpen.value = null
      await logAdminAction('feedback_reply', { id: f.id })
      setMsg('消息已发送，对方在「好友 - 聊天」里能看到。')
    } catch (e) {
      setMsg('发送失败：' + errMsg(e))
    } finally {
      replyBusy.value = false
    }
  }
  async function fbDelete(f: { id: number }) {
    if (!(await confirmIt('删除这条反馈？删除后无法恢复。', true, '确认删除'))) return
    const { error } = await supabase.from('feedbacks').delete().eq('id', f.id)
    if (error) {
      setMsg('删除失败：' + errMsg(error))
      return
    }
    await logAdminAction('feedback_delete', { id: f.id })
    await load(true)
  }
  async function appealDecide(appeal: { id: number; target_type: string }, approve: boolean) {
    if (busyKey.value) return
    const isDiscipline = appeal.target_type === 'discipline'
    const answer = await promptIt(
      approve
        ? isDiscipline
          ? '通过这条纪律申诉？通过后将解除该成员当前全部生效中的限制。可填写回复（申诉人可见）：'
          : '通过这条申诉？通过后相关内容会恢复显示。可填写回复（申诉人可见）：'
        : '驳回这条申诉？可填写回复说明原因（申诉人可见）：',
      '回复（可留空）',
      approve ? '通过并恢复' : '确认驳回'
    )
    if (answer === null) return
    busyKey.value = 'appeal-' + appeal.id
    const { error } = await supabase.rpc('admin_decide_appeal', {
      p_id: appeal.id,
      p_approve: approve,
      p_reply: answer.trim() || undefined
    })
    busyKey.value = null
    if (error) {
      setMsg('处理申诉失败：' + errMsg(error))
      return
    }
    setMsg(approve ? '申诉已通过，内容已恢复。' : '申诉已驳回。')
    await load(true)
  }
  async function approvalDecide(
    item: { id: string; action_type: string; requester_id: string; requested_role: string | null },
    approve: boolean
  ) {
    if (busyKey.value) return
    if (item.requester_id === me.value) {
      setMsg('这是你发起的申请，需要由另一位超级管理员处理；本人不能批准或拒绝自己的申请。')
      return
    }
    let note = ''
    if (approve) {
      if (
        !(await confirmIt(
          '批准后将立即执行「' + approvalActionLabel(item) + '」。请先核对申请人、对象和原因。此操作可能不可逆。',
          item.action_type === 'delete_member_account',
          '批准并执行'
        ))
      )
        return
    } else {
      const value = await promptIt('填写拒绝原因（至少 3 个字）', '说明拒绝原因')
      if (!value || value.trim().length < 3) {
        setMsg('未处理：请填写至少 3 个字的拒绝原因。')
        return
      }
      note = value.trim()
    }
    busyKey.value = 'approval-' + item.id
    const { error } = await supabase.rpc('admin_decide_sensitive_action', {
      p_request_id: item.id,
      p_approve: approve,
      p_note: note
    })
    busyKey.value = null
    if (error) {
      const selfApproval = error.message.toLowerCase().includes('requester cannot approve their own request')
      setMsg(
        selfApproval
          ? '这是你发起的申请，需要由另一位超级管理员处理；本人不能批准或拒绝自己的申请。'
          : (approve ? '审批执行失败：' : '拒绝申请失败：') + errMsg(error)
      )
      return
    }
    setMsg(approve ? '审批通过，操作已由数据库执行。' : '已拒绝该审批申请。')
    await load(true)
  }
  async function contactResolve(item: { id: string }, found: boolean) {
    if (busyKey.value) return
    // 披露（标记完成）须填理由（至少 3 个字）并经第二位管理员复核；未找到不披露，备注仍可留空。
    const note = await promptIt(
      found
        ? '填写披露理由（必填，至少 3 个字，申请人可见）：'
        : '标记为未找到并通知申请人、递补下一位，可留备注：',
      found ? '披露理由（必填，至少 3 个字）' : '备注（可留空）',
      '下一步',
      found ? (v: string) => (v && v.trim().length >= 3) || '披露理由至少 3 个字' : undefined
    )
    if (note === null) return
    const prompt = found
      ? '确认提交这项披露待复核？提交后需另一位管理员确认才会正式完成。'
      : '确认标记为未找到，并通知申请人、递补下一位？'
    if (!(await confirmIt(prompt, !found, found ? '提交待复核' : '确认未找到'))) return
    busyKey.value = 'contact-' + item.id
    const trimmedNote = note.trim().slice(0, 500) || null
    const { data, error } = await supabase.rpc('admin_resolve_authorized_request', {
      p_request_id: item.id,
      p_found: found,
      p_note: trimmedNote
    })
    busyKey.value = null
    if (error) {
      setMsg('处理失败：' + errMsg(error))
      return
    }
    // 后端未升级时旧 RPC 直接完成（返回无 status），按返回的 status 选文案，不误导。
    const dataStatus = (data as { status?: string } | null)?.status
    setMsg(
      (data as { message?: string } | null)?.message ||
        (found
          ? dataStatus === 'pending_confirm'
            ? '已提交待复核，等待第二位管理员确认。'
            : '申请已完成。'
          : '已标记未找到并处理递补。')
    )
    await load(true)
  }
  async function contactConfirm(item: { id: string }, confirm: boolean) {
    if (busyKey.value) return
    // 第二人复核：通过则正式完成；驳回须填理由，退回处理中。后端强制复核人不得与提交人相同。
    let note: string | null
    if (!confirm) {
      note = await promptIt(
        '填写驳回理由（必填，至少 3 个字）：',
        '驳回理由（必填，至少 3 个字）',
        '下一步',
        (v: string) => (v && v.trim().length >= 3) || '驳回理由至少 3 个字'
      )
    } else {
      note = await promptIt(
        '复核通过，可留备注（可留空，将作为最终处理备注）：',
        '备注（可留空）',
        '下一步'
      )
    }
    if (note === null) return
    const prompt = confirm
      ? '确认复核通过？确认后这项申请正式完成，并通知申请人。'
      : '确认驳回复核？申请将退回处理中状态，驳回理由申请人可见。'
    if (!(await confirmIt(prompt, !confirm, confirm ? '确认通过' : '确认驳回'))) return
    busyKey.value = 'contact-' + item.id
    const trimmedNote = note.trim().slice(0, 500) || null
    const { data, error } = await supabase.rpc('admin_confirm_authorized_request', {
      p_request_id: item.id,
      p_confirm: confirm,
      p_note: trimmedNote
    })
    busyKey.value = null
    if (error) {
      setMsg('复核失败：' + errMsg(error))
      return
    }
    setMsg(
      (data as { message?: string } | null)?.message ||
        (confirm ? '复核通过，申请已完成。' : '已驳回，申请退回处理中。')
    )
    await load(true)
  }
  async function hitRestore(hit: { id: number; source_kind: string; source_id: string | null }) {
    if (busyKey.value || !hit.source_id) return
    if (!(await confirmIt('放行恢复这条内容？恢复后其他同学可以重新看到。', false, '确认放行'))) return
    busyKey.value = 'hit-' + hit.id
    const { error } = await supabase.rpc('admin_moderate_content', {
      p_kind: hit.source_kind,
      p_id: hit.source_id,
      p_action: 'restore'
    })
    busyKey.value = null
    if (error) {
      setMsg('放行失败：' + errMsg(error))
      return
    }
    setMsg('已放行恢复，该条命中记录已标记解决。')
    await load(true)
  }
  async function hitMarkHandled(hit: { id: number; source_kind: string; action: string }) {
    if (busyKey.value) return
    busyKey.value = 'hit-' + hit.id
    const { error } = await supabase
      .from('moderation_hits')
      .update({ resolved_at: new Date().toISOString(), resolved_by: me.value })
      .eq('id', hit.id)
    busyKey.value = null
    if (error) {
      setMsg('标记失败：' + errMsg(error))
      return
    }
    await logAdminAction('moderation_hit_handled', { hitId: hit.id, kind: hit.source_kind, action: hit.action })
    setMsg('已标记为已处理。')
    await load(true)
  }
  async function hiddenPostRestore(post: { id: number }) {
    if (busyKey.value) return
    if (!(await confirmIt('恢复显示这条内容？恢复后其他同学可以重新看到，相关命中记录会标记为已解决。', false, '确认恢复'))) return
    busyKey.value = 'hiddenPost-' + post.id
    const { error } = await supabase.rpc('admin_moderate_content', { p_kind: 'post', p_id: String(post.id), p_action: 'restore' })
    busyKey.value = null
    if (error) {
      setMsg('失败：' + errMsg(error))
      return
    }
    setMsg('已恢复显示。')
    await load(true)
  }
  async function hiddenPostDelete(post: { id: number }) {
    if (busyKey.value) return
    if (!(await confirmIt('彻底删除这条帖子？不可恢复！', true, '确认彻底删除'))) return
    if (!(await confirmIt('再次确认：真的彻底删除吗？', true, '确认彻底删除'))) return
    busyKey.value = 'hiddenPost-' + post.id
    const { error } = await supabase.from('posts').delete().eq('id', post.id)
    busyKey.value = null
    if (error) {
      setMsg('失败：' + errMsg(error))
      return
    }
    await logAdminAction('post_delete', { id: post.id })
    setMsg('帖子已彻底删除。')
    await load(true)
  }
  async function undoOp(op: RecentOp) {
    if (undoBusyId.value !== null) return
    if (!(await confirmIt(`撤销这条操作？「${opLabel(op)}」将恢复到操作前的状态。`, false, '确认撤销'))) return
    undoBusyId.value = op.audit_id
    const { error } = await supabase.rpc('admin_undo_moderation', { p_audit_id: op.audit_id })
    undoBusyId.value = null
    if (error) {
      setMsg('撤销失败：' + errMsg(error))
      return
    }
    setMsg('已撤销该操作。')
    await loadOps()
    await load(true)
  }

  // —— CSV 导出 ——
  function downloadCsv(filename: string, lines: string[]) {
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }
  function escapeCell(value: string) {
    return '"' + value.replace(/"/g, '""') + '"'
  }
  function exportAppealsCsv() {
    if (!appeals.value.length) {
      setMsg('暂无申诉可导出。')
      return
    }
    const appealStatusLabel = (s: string) => (s === 'pending' ? '待处理' : s === 'approved' ? '已通过' : s === 'rejected' ? '已驳回' : s)
    const lines = [['申诉 id', '申诉人', '申诉目标类型', '目标 id', '状态', '提交时间', '等待时长（小时）', '申诉理由', '管理回复'].map(escapeCell).join(',')]
    appeals.value.forEach((a) => {
      lines.push(
        [
          String(a.id),
          nameOf(a.profile_id),
          targetTypeLabel(a.target_type) ?? a.target_type,
          a.target_id,
          appealStatusLabel(a.status),
          new Date(a.created_at).toLocaleString(),
          appealWaitHours(a),
          a.reason ?? '',
          a.admin_reply ?? ''
        ]
          .map(escapeCell)
          .join(',')
      )
    })
    const stamp = new Date().toISOString().slice(0, 10)
    downloadCsv('qznb-appeals-' + stamp + '.csv', lines)
    setMsg(`已导出 ${appeals.value.length} 条申诉记录。`)
  }
  function exportReportsCsv() {
    if (!reportRowsInView.value.length) {
      setMsg('当前视图没有举报可导出。')
      return
    }
    const reportStatusLabel = (s: string) => (s === 'pending' ? '待处理' : s === 'done' ? '已处理' : s === 'rejected' ? '已驳回' : s)
    const lines = [
      ['举报 id', '举报人', '目标类型', '目标 id', '状态', '提交时间', '等待时长（小时）', '处理时长', '举报原因', '处理备注', '处理人'].map(escapeCell).join(',')
    ]
    reportRowsInView.value.forEach(({ row: r }) => {
      lines.push(
        [
          String(r.id),
          r.reporter_id ? nameOf(r.reporter_id) : '匿名举报',
          targetTypeLabel(r.target_type) ?? r.target_type,
          r.target_id,
          reportStatusLabel(r.status),
          new Date(r.created_at).toLocaleString(),
          reportWaitHours(r),
          handleDurationText(r.created_at, r.handled_at) ?? '',
          r.reason ?? '',
          r.handle_note ?? '',
          r.handled_by ? personDisplayName(r.handled_by) : ''
        ]
          .map(escapeCell)
          .join(',')
      )
    })
    const stamp = new Date().toISOString().slice(0, 10)
    downloadCsv('qznb-reports-' + stamp + '.csv', lines)
    setMsg(`已导出 ${reportRowsInView.value.length} 条举报记录。`)
  }
  function todoTitle(item: Item): string {
    switch (item.kind) {
      case 'love':
        return `表白给${item.row.recipient_name || '（未填）'}：${(item.row.content || '').slice(0, 40)}`
      case 'song':
        return item.row.title || '（无标题）'
      case 'game':
        return `${nameOf(item.row.profile_id)} · ${item.row.game_name}${item.row.rank ? ' · ' + item.row.rank : ''}`
      case 'report':
        return `${item.row.target_type}#${item.row.target_id}：${item.row.reason || ''}`
      case 'feedback':
        return (item.row.content || '').slice(0, 60)
      case 'appeal':
        return `申诉${targetTypeLabel(item.row.target_type) ?? item.row.target_type}：${(item.row.reason || '').slice(0, 40)}`
      case 'approval':
        return approvalActionLabel(item.row)
      case 'contact':
        return `${item.row.request_type}：${(item.row.description || '').slice(0, 40)}`
      case 'hit':
        return `${hitKindLabel[item.row.source_kind] ?? item.row.source_kind} · ${hitActionLabel[item.row.action] ?? item.row.action}${item.row.matched_word ? ` · 命中「${item.row.matched_word}」` : ''}`
      case 'hiddenPost':
        return `${item.row.section === 'daily' ? '日常' : '动态'}#${item.row.id}：${(item.row.content || '').slice(0, 40)}`
    }
  }
  function todoSubmitter(item: Item): string {
    switch (item.kind) {
      case 'love':
      case 'song':
        return nameOf(item.row.author_id)
      case 'game':
        return nameOf(item.row.profile_id)
      case 'report':
        return item.row.reporter_id ? nameOf(item.row.reporter_id) : '匿名举报'
      case 'feedback':
        return item.row.user_id ? nameOf(item.row.user_id) : item.row.name || '匿名'
      case 'appeal':
        return nameOf(item.row.profile_id)
      case 'approval':
        return item.row.requester_name || '—'
      case 'contact':
        return nameOf(item.row.profile_id)
      case 'hit':
        return nameOf(item.row.author_id)
      case 'hiddenPost':
        return nameOf(item.row.author_id)
    }
  }
  function exportTodoCsv() {
    if (!todoItems.value.length) {
      setMsg('当前没有待办可导出。')
      return
    }
    const lines = [['类型', '标题', '提交人', '是否超期', '等待时长', '等待时长（小时）', '来源', '提交时间'].map(escapeCell).join(',')]
    todoItems.value.forEach((item) => {
      lines.push(
        [
          kindMeta[item.kind].label,
          todoTitle(item),
          todoSubmitter(item),
          isOverdueItem(item) ? '是' : '否',
          timeAgo(item.at),
          String(waitHours(item.at)),
          kindMeta[item.kind].tabLabel,
          new Date(item.at).toLocaleString()
        ]
          .map(escapeCell)
          .join(',')
      )
    })
    const stamp = new Date().toISOString().slice(0, 10)
    downloadCsv('qznb-todo-' + stamp + '.csv', lines)
    setMsg(`已导出待办清单 ${todoItems.value.length} 条。`)
  }

  onMounted(async () => {
    const {
      data: { user }
    } = await supabase.auth.getUser()
    me.value = user?.id ?? ''
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    await load()
  })
</script>

<style scoped>
  .banner {
    margin-top: var(--deai-space-1);
    padding: 8px var(--deai-space-2);
    border-radius: 8px;
    background: var(--el-fill-color-light);
    font-size: 13px;
    white-space: pre-wrap;
  }

  .stat-cards {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .stat-mini-card {
    flex: 1 1 140px;
    text-align: left;
    border: 1px solid var(--deai-border-subtle);
    border-radius: 10px;
    padding: 8px var(--deai-space-1);
    background: #fff;
    color: rgba(0, 0, 0, 0.88);
    cursor: pointer;
    font-family: inherit;
  }

  .stat-mini-card.active {
    border-color: var(--el-color-primary);
  }

  .stat-mini-value {
    font-size: 17px;
    font-weight: 700;
    margin-top: 2px;
  }

  .toolbar {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-1);
  }

  .batch-bar {
    display: flex;
    flex-direction: column;
    gap: var(--deai-space-1);
  }

  .batch-summary {
    font-size: 13px;
  }

  .batch-reason-label {
    display: block;
    font-size: 11.5px;
    color: var(--el-text-color-secondary);
    margin: 8px 0 var(--deai-space-1);
  }

  .template-manage {
    margin-top: 8px;
    padding: var(--deai-space-1) var(--deai-space-2);
    border-radius: 10px;
    background: var(--el-fill-color-lighter);
    border: 1px solid var(--deai-border-subtle);
  }

  .template-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: center;
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .item-head {
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    flex-wrap: wrap;
  }

  .kind-pill {
    font-size: 11px;
    font-weight: 700;
    border-radius: 999px;
    padding: 2px var(--deai-space-1);
  }

  .select-label {
    display: inline-flex;
    align-items: center;
    gap: var(--deai-space-1);
    font-size: 12px;
    color: var(--el-text-color-secondary);
    cursor: pointer;
  }

  .item-body {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .media-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: 8px;
  }

  .media-thumb {
    width: 74px;
    height: 74px;
    object-fit: cover;
    border-radius: 10px;
  }

  .row-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .link-btn {
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
    color: var(--el-color-primary);
    font-size: inherit;
    text-decoration: underline;
  }

  .appeal-target {
    margin-top: var(--deai-space-1);
    padding: 8px var(--deai-space-1);
    border-radius: 10px;
    background: var(--el-fill-color-lighter);
    border: 1px solid var(--deai-border-subtle);
  }

  .op-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: center;
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .op-main {
    min-width: 0;
    flex: 1;
  }
</style>
