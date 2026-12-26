<template>
  <div class="admin-broadcast-page">
    <!-- 常用模板（服务器模板） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div class="min-w-0">
          <h3 class="text-base font-bold">常用模板</h3>
          <p class="text-xs text-g-500 mt-1">
            {{
              templates.length === 0
                ? '暂无模板。在下面把广播填好，点「存为模板」，下次选一下就能直接套用，不用重打。'
                : '选一个模板会把类型、标题、正文、投票选项和可见范围填进下面的发布表单（指定成员名单和发布时间不入模板）。'
            }}
          </p>
        </div>
        <span class="text-xs text-g-500" style="white-space: nowrap; flex-shrink: 0">共 {{ templates.length }} 个模板</span>
      </div>
      <div class="chip-row mt-4">
        <ElSelect v-model="templatePick" placeholder="选择模板" style="width: 260px" @change="applyTemplate">
          <ElOption label="不使用模板" value="" />
          <ElOption
            v-for="t in templates"
            :key="t.id"
            :label="`${t.name}（${kindLabel(t.kind)}）`"
            :value="String(t.id)"
          />
        </ElSelect>
        <ElButton size="small" @click="saveTemplate">存为模板</ElButton>
        <ElButton v-if="pickedTemplate" size="small" @click="deleteTemplate">删除所选模板</ElButton>
      </div>
    </div>

    <!-- 本地模板（只存本机浏览器） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div class="min-w-0">
          <h3 class="text-base font-bold">本地模板</h3>
          <p class="text-xs text-g-500 mt-1">
            存在这台设备的浏览器里，不占服务器。选一个模板会把类型、标题、正文、按钮文字和可见范围填进下面的发布表单（指定成员名单和发布时间不入模板）。
          </p>
        </div>
        <span class="text-xs text-g-500" style="white-space: nowrap; flex-shrink: 0">共 {{ localTemplates.length }} 个模板</span>
      </div>
      <div class="chip-row mt-4">
        <ElSelect v-model="localTemplatePick" placeholder="选择本地模板" style="width: 260px" @change="applyLocalTemplate">
          <ElOption label="不使用模板" value="" />
          <ElOption
            v-for="t in localTemplates"
            :key="t.id"
            :label="`${t.name}（${kindLabel(t.kind)}）${t.builtin ? ' · 内置' : ''}`"
            :value="t.id"
          />
        </ElSelect>
        <ElButton size="small" @click="saveLocalTemplate">存为模板</ElButton>
        <ElButton v-if="missingBuiltins.length > 0" size="small" @click="restoreBuiltinTemplates">恢复内置模板</ElButton>
      </div>
      <div v-if="localTemplates.length > 0" class="mt-2">
        <div v-for="t in localTemplates" :key="t.id" class="row-line">
          <strong>{{ t.name }}</strong>
          <span v-if="t.builtin" class="text-xs text-g-500">内置</span>
          <span class="text-xs text-g-500">{{ kindLabel(t.kind) }} · {{ audienceLabel(t.audience) }}</span>
          <span v-if="!t.builtin && t.createdAt" class="text-xs text-g-500">{{ new Date(t.createdAt).toLocaleDateString() }} 保存</span>
          <span class="flex-1" />
          <ElButton size="small" @click="applyLocalTemplate(t.id)">选用</ElButton>
          <ElButton size="small" @click="deleteLocalTemplate(t.id)">删除</ElButton>
        </div>
      </div>
    </div>

    <!-- 公告草稿箱（只存本机浏览器） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">公告草稿箱{{ drafts.length > 0 ? `（${drafts.length}）` : '' }}</h3>
          <p class="text-xs text-g-500 mt-1">
            正在编辑还没发布的公告可以先存为草稿（只存在这台设备的浏览器里）。恢复会把类型、标题、正文、按钮文字、可见范围、样式和投票选项填回下面的发布表单。
          </p>
        </div>
        <span class="flex-cb gap-2">
          <span class="text-xs text-g-500">共 {{ drafts.length }} 份草稿</span>
          <ElButton size="small" :disabled="drafts.length === 0" @click="clearAllDrafts">清空全部草稿</ElButton>
        </span>
      </div>
      <div v-if="drafts.length > 0" class="chip-row mt-4">
        <ElInput v-model="draftQuery" placeholder="按草稿名称搜索" clearable style="width: 220px" :maxlength="40" />
        <span v-if="draftQuery.trim()" class="text-xs text-g-500">找到 {{ filteredDrafts.length }} 份</span>
        <ElButton v-if="draftQuery.trim()" size="small" @click="draftQuery = ''">清除搜索</ElButton>
      </div>
      <div v-if="drafts.length > 0" class="chip-row mt-2">
        <span class="text-xs text-g-500">定时：</span>
        <ElButton size="small" round :type="draftScheduleFilter === 'all' ? 'primary' : 'default'" @click="draftScheduleFilter = 'all'">
          全部草稿 {{ drafts.length }}
        </ElButton>
        <ElButton size="small" round :type="draftScheduleFilter === 'scheduled' ? 'primary' : 'default'" @click="draftScheduleFilter = draftScheduleFilter === 'scheduled' ? 'all' : 'scheduled'">
          有定时 {{ draftScheduleCounts.scheduled }}
        </ElButton>
        <ElButton size="small" round :type="draftScheduleFilter === 'unscheduled' ? 'primary' : 'default'" @click="draftScheduleFilter = draftScheduleFilter === 'unscheduled' ? 'all' : 'unscheduled'">
          无定时 {{ draftScheduleCounts.unscheduled }}
        </ElButton>
      </div>
      <p v-if="drafts.length === 0" class="empty-text">还没有草稿。在下面把公告填好，点「存为草稿」即可。</p>
      <p v-else-if="filteredDrafts.length === 0" class="empty-text">
        {{
          draftQuery.trim()
            ? `没有名称或标题匹配「${draftQuery.trim()}」的草稿。`
            : draftScheduleFilter === 'scheduled'
              ? '没有设定时发送的草稿。'
              : '没有未设定时的草稿。'
        }}
      </p>
      <div v-else class="mt-2">
        <div v-for="d in filteredDrafts" :key="d.id">
          <div class="row-line">
            <strong>{{ d.name }}</strong>
            <span class="text-xs text-g-500">{{ kindLabel(d.kind) }} · {{ d.title || '（无标题）' }}</span>
            <span v-if="d.createdAt" class="text-xs text-g-500">{{ new Date(d.createdAt).toLocaleDateString() }} 保存</span>
            <span v-if="d.scheduled_at" class="text-xs text-g-500">草稿定时：{{ fmtStart(d.scheduled_at) }}发布</span>
            <span class="flex-1" />
            <ElButton size="small" @click="applyDraft(d.id)">恢复到编辑区</ElButton>
            <ElButton size="small" @click="openDraftSchedule(d)">草稿定时</ElButton>
            <ElButton size="small" @click="deleteDraft(d.id)">删除</ElButton>
          </div>
          <div v-if="draftScheduleId === d.id" class="inline-panel">
            <p class="text-xs text-g-500">草稿定时：给「{{ d.name }}」设定时发送时间（北京时间），只保存在本机草稿里；恢复到编辑区后按该时间定时发布。</p>
            <ElDatePicker v-model="draftScheduleAt" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择定时发送时间" />
            <div class="chip-row mt-2">
              <ElButton size="small" type="primary" @click="saveDraftSchedule(d)">保存草稿定时</ElButton>
              <ElButton v-if="d.scheduled_at" size="small" @click="clearDraftSchedule(d)">清除定时</ElButton>
              <ElButton size="small" @click="draftScheduleId = null">取消</ElButton>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 发布弹窗 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">发布弹窗</h3>
          <p class="text-xs text-g-500 mt-1">
            普通弹窗：可配置图片、站内跳转、重点/紧凑样式、最多展示次数和重复间隔，后台记录查看与点击。位置征集：成员自愿共享城市 / 地区，本人点同意才定位，定位估算误差不超过 1000 米才采用，不存精确坐标。投票征集：成员选一项，后台看票数和名单。填写征集：成员填一段文字提交。报名：成员选参加 / 不参加，后台自动统计。软件版更新：选一个已发布版本，标题和更新说明自动带入，只发给软件版成员，成员端点「下载并更新」。远程刷新：不弹窗，成员在网站时会自动刷新到最新页面。可见范围可选全部 / 仅软件版 / 仅网页版 / 指定成员或保存的成员分组，支持有效期和撤回。定时发布按预约时间生效，成员在下一轮页面同步时收到；发布前可以预览，发布后可以催办。
          </p>
        </div>
      </div>
      <div class="chip-row mt-4">
        <ElSelect v-model="kind" style="width: 180px" @change="handleKindChange">
          <ElOption v-for="o in KIND_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <ElSelect v-if="kind === 'app_update'" model-value="app" disabled style="width: 180px">
          <ElOption label="仅软件版（软件版更新固定）" value="app" />
        </ElSelect>
        <ElSelect v-else v-model="audience" style="width: 180px">
          <ElOption v-for="o in AUDIENCE_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <ElSelect v-model="exp" style="width: 130px">
          <ElOption v-for="o in EXP_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <ElSelect v-model="whenMode" style="width: 130px">
          <ElOption v-for="o in WHEN_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
      </div>
      <div v-if="whenMode === 'later'" class="chip-row mt-4">
        <span class="text-xs text-g-500">发布时间：</span>
        <ElDatePicker v-model="startAt" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" :min="nowLocalMin" placeholder="选择日期和时间" />
        <span class="text-xs text-g-500">到点自动发出，不用守着。</span>
      </div>
      <div v-if="kind === 'app_update'" class="chip-row mt-4">
        <ElSelect v-model="releaseId" placeholder="选择已发布版本" style="width: 320px" @change="applyRelease">
          <ElOption
            v-for="r in releases"
            :key="r.id"
            :label="`${r.version_name} · #${r.version_code}${r.force_update ? ' · 强制更新' : ''}`"
            :value="String(r.id)"
          />
        </ElSelect>
        <span v-if="selectedRelease" class="text-xs text-g-500">
          最低版本 {{ selectedRelease.min_code }} · {{ new Date(selectedRelease.published_at).toLocaleDateString() }}发布
        </span>
      </div>
      <p v-if="kind === 'app_update' && releasesLoaded && releases.length === 0" class="text-xs text-g-500 mt-2">
        还没有已发布的软件版本，先在「软件运营」里发布版本再来选。
      </p>
      <p v-if="kind === 'app_update' && !releasesLoaded" class="text-xs text-g-500 mt-2">正在加载已发布版本…</p>

      <div v-if="audience === 'selected'" class="inline-panel mt-4">
        <p class="text-xs text-g-500">成员定向触达 · 预计接收 {{ selectedIds.length }} 人</p>
        <div class="chip-row mt-2">
          <ElSelect v-model="roleFilter" style="width: 130px">
            <ElOption label="普通成员" value="member" />
            <ElOption label="管理员" value="admin" />
            <ElOption label="超级管理员" value="super_admin" />
            <ElOption label="所有角色" value="all" />
          </ElSelect>
          <ElSelect v-model="registrationFilter" style="width: 150px">
            <ElOption label="不限注册时间" value="all" />
            <ElOption label="近 7 天注册" value="7" />
            <ElOption label="近 30 天注册" value="30" />
            <ElOption label="近 90 天注册" value="90" />
          </ElSelect>
          <ElSelect v-model="activityFilter" style="width: 160px">
            <ElOption label="不限活跃状态" value="all" />
            <ElOption label="近 30 天活跃" value="active30" />
            <ElOption label="超过 30 天未活跃" value="inactive30" />
          </ElSelect>
          <ElSelect v-model="platformFilter" style="width: 120px">
            <ElOption label="全部端" value="all" />
            <ElOption label="网页版" value="web" />
            <ElOption label="软件版" value="mobile" />
          </ElSelect>
          <ElButton size="small" @click="applyMemberFilters">按条件筛选</ElButton>
        </div>
        <div class="chip-row mt-2">
          <ElSelect v-model="selectedGroup" placeholder="载入保存的分组" style="width: 220px" @change="applySavedGroup">
            <ElOption label="选择已保存分组" value="" />
            <ElOption v-for="g in groups" :key="g.id" :label="g.name" :value="String(g.id)" />
          </ElSelect>
          <ElButton size="small" @click="saveSelectedGroup">将当前名单保存为分组</ElButton>
          <ElButton size="small" :disabled="!selectedGroup" @click="deleteSelectedGroup">删除所选分组</ElButton>
        </div>
        <p v-if="members.length === 0" class="text-xs text-g-500 mt-2">正在加载成员名单…</p>
        <div v-else class="member-list">
          <label v-for="m in members" :key="m.id" class="member-row">
            <ElCheckbox :model-value="selectedIds.includes(m.id)" @change="toggleTarget(m.id)">
              <span class="member-name">{{ m.label }}</span>
              <span class="text-xs text-g-500 ml-2">{{ m.role === 'admin' ? '管理员' : m.role === 'super_admin' ? '超级管理员' : '成员' }}</span>
            </ElCheckbox>
          </label>
        </div>
        <p class="text-xs text-g-500 mt-2">可按角色、注册日期、近 30 天活跃状态与使用端筛选；也可保存或载入手动分组，再逐个调整收件人。</p>
      </div>

      <p v-if="kind === 'refresh'" class="text-xs text-g-500 mt-4">
        远程刷新不用填标题和正文，发布后成员的页面会自动刷新一次；谁刷新了会记在下面的回执名单里。
      </p>
      <div class="mt-4">
        <div class="field-label">弹窗标题</div>
        <ElInput
          v-model="title"
          :maxlength="60"
          :placeholder="kind === 'location' ? '标题（留空用「位置共享邀请」）' : kind === 'vote' ? '投票问题（标题，必填）' : kind === 'app_update' ? '标题（选版本后自动带入，可改）' : '弹窗标题'"
        />
      </div>
      <div class="mt-4">
        <div class="field-label">弹窗正文</div>
        <ElInput
          v-model="body"
          type="textarea"
          :rows="3"
          :maxlength="500"
          :placeholder="kind === 'location' ? '说明为什么想收集大家的城市 / 地区（会显示在弹窗里）' : kind === 'vote' ? '补充说明（可留空）' : kind === 'form' ? '说明要收集什么（会显示在弹窗里）' : kind === 'signup' ? '活动说明：时间、地点、要带什么' : kind === 'app_update' ? '更新说明（选版本后自动带入，可改）' : '弹窗正文'"
        />
      </div>
      <div v-if="kind === 'vote'" class="mt-4">
        <div class="field-label">投票选项 · 一行一个，至少 2 个、最多 6 个</div>
        <ElInput
          v-model="optionsText"
          type="textarea"
          :rows="4"
          :maxlength="300"
          placeholder="投票选项，一行一个，至少 2 个、最多 6 个&#10;例如：&#10;周六&#10;周日"
        />
      </div>
      <div v-if="kind === 'popup' || kind === 'app_update'" class="media-fields">
        <ElInput v-model="buttonLabel" :maxlength="12" placeholder="关闭按钮文字（默认「知道了」）" />
        <ElInput v-model="imageUrl" :maxlength="1000" placeholder="图片 HTTPS 地址（可选）" />
        <ElInput v-model="actionUrl" :maxlength="300" placeholder="按钮跳转站内路径，例如 /discover（可选）" />
        <ElInput v-if="actionUrl.trim()" v-model="actionLabel" :maxlength="20" placeholder="跳转按钮文字，例如 查看详情" />
        <div class="chip-row">
          <ElSelect v-model="visualStyle" style="width: 150px">
            <ElOption v-for="o in VISUAL_STYLE_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
          </ElSelect>
          <ElSelect v-model="maxImpressions" style="width: 130px">
            <ElOption label="显示 1 次" value="1" />
            <ElOption label="最多 2 次" value="2" />
            <ElOption label="最多 3 次" value="3" />
            <ElOption label="最多 5 次" value="5" />
          </ElSelect>
          <ElSelect v-model="repeatIntervalHours" style="width: 130px">
            <ElOption label="间隔 1 小时" value="1" />
            <ElOption label="间隔 6 小时" value="6" />
            <ElOption label="间隔 12 小时" value="12" />
            <ElOption label="间隔 24 小时" value="24" />
            <ElOption label="间隔 3 天" value="72" />
          </ElSelect>
        </div>
        <p class="text-xs text-g-500">展示次数从成员实际看到弹窗时计数；跳转仅支持站内路径。默认只展示一次。</p>
      </div>
      <div class="chip-row mt-4">
        <ElButton type="primary" :loading="busy" @click="publish">
          {{ busy ? '发布中…' : whenMode === 'later' ? '预约发布' : '发布' }}
        </ElButton>
        <ElButton @click="openPreview">预览效果</ElButton>
        <ElButton @click="saveDraft">存为草稿</ElButton>
      </div>
    </div>

    <!-- 待发送队列 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">待发送队列</h3>
          <p class="text-xs text-g-500 mt-1">已预约但还没到发布时间的公告，到点自动生效；也可以点「立即发布」提前发出。</p>
        </div>
        <span class="flex-cb gap-2">
          <span class="text-xs text-g-500">共 {{ scheduledQueue.length }} 条</span>
          <ElButton size="small" :title="'点击切换定时队列排序'" @click="scheduleSort = scheduleSort === 'soonest' ? 'latest' : 'soonest'">
            <ArtSvgIcon :icon="scheduleSort === 'soonest' ? 'ri:arrow-up-line' : 'ri:arrow-down-line'" class="sort-icon" /> {{ scheduleSort === 'soonest' ? '最近发布在前' : '最晚发布在前' }}
          </ElButton>
        </span>
      </div>
      <p v-if="scheduledQueue.length === 0" class="empty-text">暂无待发送的定时公告</p>
      <div v-else class="mt-2">
        <div v-for="row in scheduledQueue" :key="row.id">
          <div class="row-line">
            <strong>{{ row.title || '（无标题）' }}</strong>
            <span class="text-xs text-g-500">{{ kindLabel(row.kind) }}</span>
            <span v-if="row.starts_at" class="text-xs text-g-500">{{ fmtStart(row.starts_at) }}发布</span>
            <span v-if="countdownText(row)" class="text-xs text-g-500">{{ countdownText(row) }}</span>
            <span class="flex-1" />
            <ElButton size="small" @click="openEditSchedule(row)">编辑定时</ElButton>
            <ElButton size="small" @click="cancelScheduled(row)">取消发送</ElButton>
            <ElButton size="small" :loading="nowPublishing === row.id" @click="publishNow(row)">
              {{ nowPublishing === row.id ? '发布中…' : '立即发布' }}
            </ElButton>
          </div>
          <div v-if="editScheduleId === row.id" class="inline-panel">
            <p class="text-xs text-g-500">编辑定时：把「{{ broadcastName(row) }}」改到下面这个时间发布（北京时间）。</p>
            <ElDatePicker v-model="editScheduleAt" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择新的发布时间" />
            <div class="chip-row mt-2">
              <ElButton size="small" type="primary" @click="saveEditSchedule(row)">保存新时间</ElButton>
              <ElButton size="small" @click="editScheduleId = null">取消</ElButton>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 发布记录与回执 -->
    <div id="broadcast-history" class="art-card deai-card p-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">发布记录与回执</h3>
          <p class="text-xs text-g-500 mt-1">点「看回执名单」展开投票票数、触达记录与逐人回执；撤回后还没看到的成员就不会再收到。</p>
        </div>
        <span class="text-xs text-g-500">
          共 {{ filteredHistoryList.length }} 条{{ filteredHistoryList.length !== list.length ? `（全部 ${list.length} 条）` : '' }}
        </span>
      </div>

      <div class="stat-grid mt-4">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ deliveryTotals.received }}</div>
          <div class="stat-label">总送达</div>
          <div class="stat-hint">全部历史公告的送达总数</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ deliveryTotals.viewed }}</div>
          <div class="stat-label">总已读</div>
          <div class="stat-hint">全部历史公告的已读总数</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ deliveryTotals.clicks }}</div>
          <div class="stat-label">总点击</div>
          <div class="stat-hint">全部历史公告的点击总数</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ readRateText }}</div>
          <div class="stat-label">平均阅读率</div>
          <div class="stat-hint">{{ deliveryTotals.received > 0 ? '已读 / 总送达' : '暂无送达数据' }}</div>
        </div>
        <div class="art-card deai-card stat-card" @click="historyStatus = 'active'">
          <div class="stat-value">{{ stateCounts.active }}</div>
          <div class="stat-label">进行中</div>
          <div class="stat-hint">成员下一轮同步时看到</div>
        </div>
        <div class="art-card deai-card stat-card" @click="historyStatus = 'scheduled'">
          <div class="stat-value">{{ stateCounts.scheduled }}</div>
          <div class="stat-label">待发布</div>
          <div class="stat-hint">到预约时间自动生效</div>
        </div>
        <div class="art-card deai-card stat-card" @click="historyStatus = 'all'">
          <div class="stat-value">{{ stateCounts.expired }}</div>
          <div class="stat-label">已过期</div>
          <div class="stat-hint">过期后不再展示</div>
        </div>
        <div class="art-card deai-card stat-card" @click="historyStatus = 'revoked'">
          <div class="stat-value">{{ stateCounts.revoked }}</div>
          <div class="stat-label">已撤回</div>
          <div class="stat-hint">回执记录保留</div>
        </div>
      </div>

      <div class="chip-row mt-4">
        <ElSelect v-model="historyKind" style="width: 150px">
          <ElOption label="全部类型" value="all" />
          <ElOption v-for="o in KIND_OPTIONS" :key="o.value" :label="o.label" :value="o.value" />
        </ElSelect>
        <ElInput v-model="historyTitleQuery" placeholder="按标题或正文关键词检索" clearable style="width: 200px" :maxlength="60" />
        <ElSelect v-model="senderFilter" style="width: 170px">
          <ElOption label="全部发送人" value="all" />
          <ElOption v-for="s in senderOptions.known" :key="s.id" :label="s.name" :value="s.id" />
          <ElOption v-if="senderOptions.hasUnknown" label="未知发送人" value="__unknown__" />
        </ElSelect>
        <ElSelect v-model="historyAudience" style="width: 190px">
          <ElOption :label="`全部可见范围（${historyAudienceCounts.total}）`" value="all" />
          <ElOption :label="`全部（${historyAudienceCounts.all}）`" value="__aud_all__" />
          <ElOption :label="`仅软件版（${historyAudienceCounts.app}）`" value="app" />
          <ElOption :label="`仅网页版（${historyAudienceCounts.web}）`" value="web" />
          <ElOption :label="`指定成员（${historyAudienceCounts.selected}）`" value="selected" />
          <ElOption v-if="historyAudienceCounts.other > 0" :label="`其他（${historyAudienceCounts.other}）`" value="__other__" />
        </ElSelect>
        <ElSelect v-model="historyStatus" style="width: 160px">
          <ElOption :label="`全部状态（${historyStatusCounts.all}）`" value="all" />
          <ElOption :label="`已生效（${historyStatusCounts.active}）`" value="active" />
          <ElOption :label="`待发送（${historyStatusCounts.scheduled}）`" value="scheduled" />
          <ElOption :label="`已撤回（${historyStatusCounts.revoked}）`" value="revoked" />
        </ElSelect>
        <ElSelect v-model="historyScheduledFilter" style="width: 170px">
          <ElOption :label="`全部发送方式（${historyScheduledCounts.total}）`" value="all" />
          <ElOption :label="`定时发送（${historyScheduledCounts.scheduled}）`" value="scheduled" />
          <ElOption :label="`立即发送（${historyScheduledCounts.immediate}）`" value="immediate" />
        </ElSelect>
        <ElButton size="small" :disabled="!filteredHistoryList.length" @click="exportHistoryCsv">导出 CSV</ElButton>
        <ElButton size="small" @click="cycleReadRateSort">
          {{ readRateSort === 'none' ? '阅读率排序：默认' : readRateSort === 'desc' ? '阅读率高到低' : '阅读率低到高' }}
        </ElButton>
        <ElButton size="small" @click="cycleDeliveredSort">
          {{ deliveredSort === 'none' ? '送达数排序：默认' : deliveredSort === 'desc' ? '送达数高到低' : '送达数低到高' }}
        </ElButton>
        <!-- wo55-341 广播历史按点击数排序切换：默认、最多在前、最少在前循环；点击数取 deliveryStats（点击次数），无送达记录的排最后；打开时阅读率排序（wo55-307）与送达数排序（wo55-326）归回默认。 -->
        <ElButton size="small" @click="cycleClicksSort">
          {{ clicksSort === 'none' ? '点击数排序：默认' : clicksSort === 'desc' ? '点击数最多在前' : '点击数最少在前' }}
        </ElButton>
        <!-- wo55-342 按发布日期范围筛选：起止日期（北京时间），只筛已加载历史行的 created_at 日期；清空后不限。 -->
        <ElDatePicker
          v-model="historyDateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          clearable
          style="width: 240px"
        />
        <ElButton v-if="hasHistoryFilters" size="small" @click="clearHistoryFilters">清除筛选</ElButton>
      </div>

      <div v-if="filteredHistoryList.length > 0" class="chip-row mt-4">
        <ElCheckbox :model-value="filteredHistoryList.every((r) => selectedBroadcastIds.includes(r.id))" @change="toggleBroadcastAll">
          全选本页
        </ElCheckbox>
        <span class="text-xs text-g-500">已选 {{ selectedBroadcastIds.length }} 条</span>
        <template v-if="selectedBroadcastIds.length > 0">
          <ElButton size="small" :loading="batchBusy" @click="batchRevoke">批量撤回</ElButton>
          <ElButton size="small" :loading="batchBusy" @click="openBatchReschedule">批量改定时</ElButton>
          <ElButton size="small" @click="selectedBroadcastIds = []; rescheduleOpen = false">取消选择</ElButton>
        </template>
      </div>
      <div v-if="rescheduleOpen && selectedBroadcastIds.length > 0" class="inline-panel mt-2">
        <p class="text-xs text-g-500">批量改定时：把已选 {{ selectedBroadcastIds.length }} 条待发布公告统一改到下面这个时间发布（北京时间），其余状态的会跳过。</p>
        <ElDatePicker v-model="batchStartAt" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择统一发布时间" />
        <div class="chip-row mt-2">
          <ElButton size="small" type="primary" :loading="batchBusy" @click="batchReschedule">确认改定时</ElButton>
          <ElButton size="small" @click="rescheduleOpen = false">取消</ElButton>
        </div>
      </div>
      <div v-if="batchSummary" class="inline-panel mt-2">
        <strong class="text-sm">
          {{ batchSummary.title }}结果：成功 {{ batchSummary.ok }} 条
          <template v-if="batchSummary.failed.length > 0"> · 失败 {{ batchSummary.failed.length }} 条</template>
          <template v-if="batchSummary.skipped.length > 0"> · 跳过 {{ batchSummary.skipped.length }} 条</template>
        </strong>
        <p v-for="(f, i) in batchSummary.failed" :key="`fail-${i}`" class="text-xs text-g-500 mt-1">失败：{{ f.name }} —— {{ f.reason }}</p>
        <p v-for="(s, i) in batchSummary.skipped" :key="`skip-${i}`" class="text-xs text-g-500 mt-1">跳过：{{ s.name }} —— {{ s.reason }}</p>
        <div class="mt-2"><ElButton size="small" @click="batchSummary = null">关闭</ElButton></div>
      </div>

      <p v-if="list.length === 0" class="empty-text">还没有发过广播弹窗。</p>
      <p v-else-if="filteredHistoryList.length === 0" class="empty-text">当前筛选没有符合条件的广播。</p>
      <div v-for="row in filteredHistoryList" :key="row.id" class="history-item">
        <div class="history-head">
          <ElCheckbox :model-value="selectedBroadcastIds.includes(row.id)" @change="toggleBroadcastSelect(row.id)" :aria-label="`选择公告 ${broadcastName(row)}`" />
          <strong class="text-sm">{{ row.title || '（无标题）' }}</strong>
          <ElTag :type="stateTagType(row)">{{ stateOf(row) }}</ElTag>
          <span class="text-xs text-g-500">
            {{ kindLabel(row.kind) }} · {{ audienceLabel(row.audience) }} · {{ timeAgo(row.created_at) }} · 发送人：{{ senderName(row) }}
          </span>
          <span class="flex-1" />
          <ElButton size="small" @click="toggleDetail(row)">{{ expanded === row.id ? '收起名单' : '看回执名单' }}</ElButton>
          <ElButton v-if="isScheduled(row)" size="small" :loading="nowPublishing === row.id" @click="publishNow(row)">
            {{ nowPublishing === row.id ? '发布中…' : '立即发布' }}
          </ElButton>
          <ElButton size="small" @click="copyAsDraft(row)">复制为草稿</ElButton>
          <ElButton v-if="historyStatusOf(row) === 'active'" size="small" @click="resendBroadcast(row)">重新发送</ElButton>
          <ElButton size="small" @click="copyBroadcastText(row)">复制标题+正文</ElButton>
          <ElButton v-if="!row.revoked && row.kind !== 'refresh'" size="small" @click="poke(row, null)">催办</ElButton>
          <ElButton v-if="!row.revoked" size="small" @click="revoke(row)">撤回</ElButton>
        </div>
        <p v-if="row.body" class="history-body">{{ row.body }}</p>
        <p v-if="row.kind === 'vote' && rowOptions(row).length > 0" class="text-xs text-g-500 mt-1">选项：{{ rowOptions(row).join(' / ') }}</p>
        <p v-if="row.audience === 'selected' && rowTargets(row).length > 0" class="text-xs text-g-500 mt-1">指定 {{ rowTargets(row).length }} 位成员</p>
        <p v-if="row.image_url" class="text-xs text-g-500 mt-1">含图片 · {{ row.visual_style }} 样式</p>
        <p v-if="row.action_url" class="text-xs text-g-500 mt-1">按钮跳转：{{ row.action_url }}</p>
        <p v-if="row.release_id != null" class="text-xs text-g-500 mt-1">关联软件版本：{{ releaseName(row.release_id) }}</p>
        <p class="text-xs text-g-500 mt-1">{{ countText(row) }}</p>
        <p v-if="countdownText(row)" class="text-xs text-g-500 mt-1">{{ countdownText(row) }}</p>
        <p v-if="row.poke_count > 0" class="text-xs text-g-500 mt-1">
          已催办 {{ row.poke_count }} 次<template v-if="pokeTargets(row).length > 0"> · 上次只催了 {{ pokeTargets(row).length }} 人</template>
        </p>
        <div v-if="expanded === row.id" class="detail-block">
          <p v-if="loadingDetail" class="text-xs text-g-500">正在加载名单…</p>
          <template v-else>
            <p v-if="respondents.length === 0" class="text-xs text-g-500">还没有成员回执。</p>
            <p v-if="row.kind === 'vote' && respondents.some((r) => r.status === 'voted')" class="text-xs text-g-500">
              票数：{{
                rowOptions(row)
                  .map((opt) => `${opt} ${respondents.filter((r) => r.status === 'voted' && r.answer === opt).length} 票`)
                  .join(' · ')
              }}
            </p>
            <div v-if="row.kind === 'vote' && respondents.some((r) => r.status === 'voted')" class="statbar-list">
              <div v-for="opt in rowOptions(row)" :key="opt" class="statbar-row">
                <span class="statbar-label">{{ opt }}</span>
                <span class="statbar-track"><span class="statbar-fill" :style="{ width: `${votePct(row, opt)}%` }" /></span>
                <span class="statbar-count">{{ respondents.filter((r) => r.status === 'voted' && r.answer === opt).length }} 票</span>
              </div>
            </div>
            <div v-if="row.kind === 'signup' && respondents.some((r) => r.status === 'joined' || r.status === 'not_joined')" class="statbar-list">
              <div class="statbar-row">
                <span class="statbar-label">参加</span>
                <span class="statbar-track"><span class="statbar-fill" :style="{ width: `${signupPct(row, 'joined')}%` }" /></span>
                <span class="statbar-count">{{ respondents.filter((r) => r.status === 'joined').length }} 人</span>
              </div>
              <div class="statbar-row">
                <span class="statbar-label">不参加</span>
                <span class="statbar-track"><span class="statbar-fill" :style="{ width: `${signupPct(row, 'not_joined')}%` }" /></span>
                <span class="statbar-count">{{ respondents.filter((r) => r.status === 'not_joined').length }} 人</span>
              </div>
            </div>
            <div v-if="respondents.length > 0" class="chip-row mt-2">
              <ElButton size="small" @click="copyRespondents(row)">复制名单</ElButton>
            </div>
            <div v-if="row.kind !== 'refresh' && pokeableIds(row).length > 0" class="poke-panel">
              <p class="text-xs text-g-500">
                可催办 {{ pokeableIds(row).length }} 人：点了「{{ row.kind === 'location' ? '暂不分享' : '暂不参与' }}」的
                {{ respondents.filter((r) => r.status === 'declined').length }} 人
                <template v-if="row.kind === 'location' && respondents.some((r) => r.status === 'denied')">
                  、系统未授权的 {{ respondents.filter((r) => r.status === 'denied').length }} 人
                </template>
                。催办后弹窗上会写明是第 {{ (row.poke_count ?? 0) + 1 }} 次提醒。
              </p>
              <ElButton size="small" @click="poke(row, pokeableIds(row))">催办全部未交的人</ElButton>
            </div>
            <div v-if="deliveryRows.length > 0" class="delivery-panel">
              <strong class="text-sm">触达记录 · {{ deliveryRows.length }} 位收件人</strong>
              <div v-for="item in deliveryRows" :key="item.user_id" class="delivery-row">
                <strong>{{ names[item.user_id] ?? '成员' }}</strong>
                <span>{{ item.first_viewed_at ? '已查看' : '尚未查看' }}</span>
                <span>{{ item.view_count }} 次展示</span>
                <span>{{ item.click_count }} 次点击</span>
                <span class="text-xs text-g-500">送达 {{ timeAgo(item.created_at) }}</span>
                <span v-if="item.first_viewed_at" class="text-xs text-g-500">查看 {{ timeAgo(item.first_viewed_at) }}</span>
                <span v-if="item.clicked_at" class="text-xs text-g-500">点击 {{ timeAgo(item.clicked_at) }}</span>
              </div>
            </div>
            <div v-for="r in respondents" :key="r.user_id" class="receipt-row">
              <strong>{{ names[r.user_id] ?? '成员' }}</strong>
              <span>{{ statusLabel(row.kind, r.status) }}</span>
              <span v-if="r.region" class="text-xs text-g-500">{{ r.region }}</span>
              <span v-if="r.answer && (r.status === 'voted' || r.status === 'submitted')" class="receipt-answer">
                {{ r.status === 'voted' ? `投了「${r.answer}」` : r.answer }}
              </span>
              <span class="text-xs text-g-500">{{ timeAgo(r.updated_at) }}</span>
              <ElButton
                v-if="r.status === 'declined' || (row.kind === 'location' && r.status === 'denied')"
                size="small"
                @click="poke(row, [r.user_id])"
              >
                单独催办
              </ElButton>
            </div>
          </template>
        </div>
      </div>
      <div class="chip-row mt-4">
        <ElButton size="small" :loading="loading" @click="load">刷新</ElButton>
        <ElButton v-if="historyHasMore" size="small" :loading="loading" @click="loadMoreHistory">
          加载更多（已加载 {{ list.length }} 条）
        </ElButton>
      </div>
    </div>

    <!-- 预览 -->
    <ElDialog v-model="preview" title="预览效果" width="440px" :close-on-click-modal="false">
      <div class="preview-mode-row">
        <ElButton size="small" :type="previewMode === 'modal' ? 'primary' : 'default'" @click="previewMode = 'modal'">弹窗预览</ElButton>
        <ElButton size="small" :type="previewMode === 'banner' ? 'primary' : 'default'" @click="previewMode = 'banner'">横幅预览</ElButton>
      </div>
      <div v-if="previewMode === 'banner'" class="preview-banner">
        <div class="preview-banner-main">
          <div class="preview-kicker">{{ previewKicker }}</div>
          <div class="preview-title">{{ title.trim() || previewDefaultTitle }}</div>
          <div v-if="body.trim()" class="preview-body">{{ body.trim() }}</div>
        </div>
        <ElButton type="primary" size="small" @click="preview = false">{{ kind === 'popup' ? buttonLabel.trim() || '知道了' : '查看' }}</ElButton>
        <p class="text-xs text-g-500 preview-note">横幅形态预览；点下方「确认发送」才会正式发布，关闭只关预览。</p>
      </div>
      <div v-else class="preview-card" :class="`preview-card--${visualStyle}`">
        <img v-if="(kind === 'popup' || kind === 'app_update') && imageUrl.trim()" class="preview-image" :src="imageUrl.trim()" alt="" />
        <div class="preview-kicker">{{ previewKicker }}</div>
        <div class="preview-title">{{ title.trim() || previewDefaultTitle }}</div>
        <p v-if="body.trim()" class="preview-body">{{ body.trim() }}</p>
        <template v-if="kind === 'popup'">
          <div class="preview-actions">
            <ElButton v-if="actionUrl.trim()" type="primary" @click="preview = false">{{ actionLabel.trim() || '查看详情' }}</ElButton>
            <ElButton :type="actionUrl.trim() ? 'default' : 'primary'" @click="preview = false">
              {{ actionUrl.trim() ? '知道了' : buttonLabel.trim() || '知道了' }}
            </ElButton>
          </div>
        </template>
        <template v-if="kind === 'app_update'">
          <p v-if="selectedRelease" class="preview-note">
            版本 {{ selectedRelease.version_name }} · #{{ selectedRelease.version_code }}{{ selectedRelease.force_update ? ' · 强制更新' : '' }} · 最低版本 {{ selectedRelease.min_code }}
          </p>
          <div class="preview-actions">
            <ElButton type="primary" @click="preview = false">下载并更新</ElButton>
            <ElButton @click="preview = false">{{ buttonLabel.trim() || '知道了' }}</ElButton>
          </div>
        </template>
        <template v-if="kind === 'location'">
          <p class="preview-note">
            同意后会弹出系统定位授权，只获取城市 / 地区（定位估算误差不超过 1000 米才采用，坐标先粗化到约 1 公里），不会保存精确坐标和街道地址。不同意也不会有任何影响。
          </p>
          <div class="preview-actions">
            <ElButton type="primary" @click="preview = false">同意并分享所在地区</ElButton>
            <ElButton @click="preview = false">暂不分享</ElButton>
          </div>
        </template>
        <template v-if="kind === 'vote'">
          <div class="preview-vote">
            <ElButton
              v-for="opt in pvOptions"
              :key="opt"
              size="small"
              :type="pvVote === opt ? 'primary' : 'default'"
              @click="pvVote = opt"
            >
              <ArtSvgIcon :icon="pvVote === opt ? 'ri:radio-button-fill' : 'ri:radio-button-line'" class="vote-icon" /> {{ opt }}
            </ElButton>
          </div>
          <p v-if="pvOptions.length === 0" class="preview-note">还没有填投票选项（在发布表单里一行一个填写）。</p>
          <div class="preview-actions">
            <ElButton type="primary" :disabled="!pvVote" @click="preview = false">提交投票</ElButton>
            <ElButton @click="preview = false">暂不参与</ElButton>
          </div>
        </template>
        <template v-if="kind === 'form'">
          <ElInput v-model="pvForm" type="textarea" :rows="4" :maxlength="500" placeholder="在这里填写…" />
          <div class="preview-actions">
            <ElButton type="primary" :disabled="pvForm.trim().length === 0" @click="preview = false">提交</ElButton>
            <ElButton @click="preview = false">暂不填写</ElButton>
          </div>
        </template>
        <template v-if="kind === 'signup'">
          <div class="preview-actions">
            <ElButton type="primary" @click="preview = false">报名参加</ElButton>
            <ElButton @click="preview = false">不参加</ElButton>
          </div>
        </template>
        <template v-if="kind === 'refresh'">
          <p class="preview-note">成员端不会弹窗，页面只会自动刷新一次到最新版本，谁刷新了会记在回执名单里。</p>
          <div class="preview-actions">
            <ElButton type="primary" @click="preview = false">关闭预览</ElButton>
          </div>
        </template>
        <p class="text-xs text-g-500 preview-note">预览效果；点下方「确认发送」才会正式发布，不会记录任何回执。</p>
      </div>
      <template #footer>
        <ElButton @click="preview = false">关闭预览</ElButton>
        <ElButton type="primary" :loading="busy" @click="confirmPreviewPublish">
          {{ busy ? '发布中…' : whenMode === 'later' ? '确认预约发布' : '确认发送' }}
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction, timeAgo } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const KIND_OPTIONS = [
    { value: 'popup', label: '普通弹窗' },
    { value: 'location', label: '位置征集弹窗' },
    { value: 'vote', label: '投票征集弹窗' },
    { value: 'form', label: '填写征集弹窗' },
    { value: 'signup', label: '报名弹窗' },
    { value: 'app_update', label: '软件版更新' },
    { value: 'refresh', label: '远程刷新（不弹窗）' }
  ] as const
  const VISUAL_STYLE_OPTIONS = [
    { value: 'standard', label: '标准样式' },
    { value: 'highlight', label: '重点提醒' },
    { value: 'compact', label: '紧凑样式' },
    { value: 'update', label: '版本更新' },
    { value: 'hero', label: '大图横幅' },
    { value: 'urgent', label: '紧急提醒' },
    { value: 'celebration', label: '庆祝' },
    { value: 'glass', label: '毛玻璃' }
  ] as const
  const VISUAL_STYLE_LABEL: Record<string, string> = {
    standard: '标准样式', highlight: '重点提醒', compact: '紧凑样式', update: '版本更新',
    hero: '大图横幅', urgent: '紧急提醒', celebration: '庆祝', glass: '毛玻璃'
  }
  const BROADCAST_COLUMNS =
    'id, kind, title, body, button_label, audience, created_at, expires_at, revoked, options, target_ids, starts_at, poke_at, poke_count, poke_target_ids, image_url, action_url, action_label, visual_style, max_impressions, repeat_interval_hours, created_by'
  const AUDIENCE_OPTIONS = [
    { value: 'all', label: '全部成员' },
    { value: 'app', label: '仅软件版' },
    { value: 'web', label: '仅网页版' },
    { value: 'selected', label: '指定成员' }
  ] as const
  const EXP_OPTIONS = [
    { value: '0', label: '不过期' },
    { value: '1', label: '1 天' },
    { value: '3', label: '3 天' },
    { value: '7', label: '7 天' }
  ] as const
  const WHEN_OPTIONS = [
    { value: 'now', label: '立即发布' },
    { value: 'later', label: '定时发布' }
  ] as const
  const KIND_LABEL: Record<string, string> = {
    popup: '普通弹窗', location: '位置征集', vote: '投票征集', form: '填写征集',
    signup: '报名', app_update: '软件版更新', refresh: '远程刷新'
  }
  const AUDIENCE_LABEL: Record<string, string> = { all: '全部', app: '仅软件版', web: '仅网页版', selected: '指定成员' }
  const STATUS_LABEL: Record<string, string> = {
    seen: '已读', declined: '暂不分享', shared: '已共享', denied: '系统未授权',
    voted: '已投票', submitted: '已填写', joined: '参加', not_joined: '不参加'
  }
  const PREVIEW_KICKER: Record<string, string> = {
    popup: '管理员广播', location: '位置共享', vote: '投票征集',
    form: '信息征集', signup: '活动报名', app_update: '软件版更新', refresh: '远程刷新'
  }
  const PREVIEW_DEFAULT_TITLE: Record<string, string> = {
    popup: '管理员消息', location: '位置共享邀请', vote: '投票征集',
    form: '信息征集', signup: '活动报名', app_update: '软件版更新', refresh: '远程刷新'
  }

  const LOCAL_TEMPLATE_KEY = 'qz-broadcast-templates'
  const BROADCAST_DRAFT_KEY = 'qz-broadcast-drafts'

  interface BroadcastRow {
    id: number
    kind: string
    title: string
    body: string
    button_label: string
    audience: string
    created_at: string
    expires_at: string | null
    revoked: boolean
    options: unknown
    target_ids: unknown
    starts_at: string | null
    poke_at: string | null
    poke_count: number
    poke_target_ids: unknown
    image_url: string | null
    action_url: string | null
    action_label: string
    visual_style: string
    max_impressions: number
    repeat_interval_hours: number
    created_by: string | null
    release_id: number | null
  }
  interface Release {
    id: number
    version_name: string
    version_code: number
    update_notes: string
    force_update: boolean
    min_code: number
    published_at: string
  }
  interface TemplateRow {
    id: number
    name: string
    kind: string
    title: string | null
    body: string | null
    options: unknown
    audience: string
  }
  interface LocalBroadcastTemplate {
    id: string
    name: string
    kind: string
    title: string
    body: string
    button_label: string
    audience: string
    createdAt: string
    builtin?: boolean
  }
  interface BroadcastDraft {
    id: string
    name: string
    kind: string
    title: string
    body: string
    button_label: string
    audience: string
    visual_style: string
    options_text: string
    createdAt: string
    scheduled_at?: string | null
  }
  interface ReceiptRow {
    broadcast_id: number
    user_id: string
    status: string
    region: string | null
    answer: string | null
    updated_at: string
  }
  interface DeliveryRow {
    broadcast_id: number
    user_id: string
    created_at: string
    first_viewed_at: string | null
    last_viewed_at: string | null
    view_count: number
    clicked_at: string | null
    click_count: number
    dismissed_at: string | null
  }
  interface TargetMember {
    id: string
    label: string
    role: string
    created_at: string
    lastActive: string | null
    platform: string | null
  }
  interface BatchSummary {
    title: string
    ok: number
    failed: { name: string; reason: string }[]
    skipped: { name: string; reason: string }[]
  }

  const BUILTIN_LOCAL_TEMPLATES: LocalBroadcastTemplate[] = [
    {
      id: 'builtin-activity', name: '活动通知', kind: 'popup',
      title: '活动通知',
      body: '班级将组织一次活动，具体时间、地点与安排请留意后续通知，欢迎大家积极参加。',
      button_label: '知道了', audience: 'all', createdAt: '', builtin: true
    },
    {
      id: 'builtin-holiday', name: '放假通知', kind: 'popup',
      title: '放假通知',
      body: '根据安排，近期将放假，具体放假与返校时间请以学校正式通知为准，假期请注意安全。',
      button_label: '知道了', audience: 'all', createdAt: '', builtin: true
    }
  ]

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function fmtStart(iso: string): string {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  /** 下一小时整点（北京时间 ISO，当地时间直接算即可），作定时默认时间。 */
  function nextHourISO(): string {
    const d = new Date()
    d.setMinutes(0, 0, 0)
    d.setHours(d.getHours() + 1)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
  }

  function loadLocalTemplatesFromStorage(): LocalBroadcastTemplate[] {
    try {
      const raw = localStorage.getItem(LOCAL_TEMPLATE_KEY)
      if (!raw) {
        const seeded = BUILTIN_LOCAL_TEMPLATES.map((t) => ({ ...t, createdAt: new Date().toISOString() }))
        localStorage.setItem(LOCAL_TEMPLATE_KEY, JSON.stringify(seeded))
        return seeded
      }
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return BUILTIN_LOCAL_TEMPLATES.map((t) => ({ ...t, createdAt: new Date().toISOString() }))
      return parsed.filter(
        (t): t is LocalBroadcastTemplate =>
          !!t && typeof t === 'object' && typeof (t as LocalBroadcastTemplate).id === 'string' && typeof (t as LocalBroadcastTemplate).name === 'string'
      )
    } catch {
      return BUILTIN_LOCAL_TEMPLATES.map((t) => ({ ...t, createdAt: new Date().toISOString() }))
    }
  }
  function persistLocalTemplates(next: LocalBroadcastTemplate[]): void {
    try {
      localStorage.setItem(LOCAL_TEMPLATE_KEY, JSON.stringify(next))
    } catch {
      /* 存不下只影响本地模板，不拦发布 */
    }
  }
  function loadBroadcastDraftsFromStorage(): BroadcastDraft[] {
    try {
      const raw = localStorage.getItem(BROADCAST_DRAFT_KEY)
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed.filter(
        (d): d is BroadcastDraft =>
          !!d && typeof d === 'object' && typeof (d as BroadcastDraft).id === 'string' && typeof (d as BroadcastDraft).name === 'string'
      )
    } catch {
      return []
    }
  }
  function persistBroadcastDrafts(next: BroadcastDraft[]): void {
    try {
      localStorage.setItem(BROADCAST_DRAFT_KEY, JSON.stringify(next))
    } catch {
      /* 存不下只影响草稿，不拦发布 */
    }
  }

  function kindLabel(kind: string): string {
    return KIND_LABEL[kind] ?? kind
  }
  function audienceLabel(audience: string): string {
    return AUDIENCE_LABEL[audience] ?? audience
  }
  function statusLabel(kind: string, status: string): string {
    if (status === 'declined') return kind === 'location' ? '暂不分享' : '暂不参与'
    if (status === 'seen' && kind === 'refresh') return '已刷新'
    return STATUS_LABEL[status] ?? status
  }
  function rowOptions(row: BroadcastRow): string[] {
    if (!Array.isArray(row.options)) return []
    return row.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
  }
  function rowTargets(row: BroadcastRow): string[] {
    if (!Array.isArray(row.target_ids)) return []
    return row.target_ids.filter((o): o is string => typeof o === 'string')
  }
  function pokeTargets(row: BroadcastRow): string[] {
    if (!Array.isArray(row.poke_target_ids)) return []
    return row.poke_target_ids.filter((o): o is string => typeof o === 'string')
  }
  function templateOptions(t: TemplateRow): string[] {
    if (!Array.isArray(t.options)) return []
    return t.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
  }
  function broadcastName(row: BroadcastRow): string {
    return row.title || KIND_LABEL[row.kind] || '（无标题）'
  }
  function stateOf(row: BroadcastRow): string {
    if (row.revoked) return '已撤回'
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return '已过期'
    if (row.starts_at && new Date(row.starts_at).getTime() > Date.now()) return `待发布 · ${fmtStart(row.starts_at)}发布`
    return '进行中'
  }
  function stateTagType(row: BroadcastRow): 'success' | 'warning' | 'info' | 'danger' {
    if (row.revoked) return 'danger'
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return 'warning'
    if (row.starts_at && new Date(row.starts_at).getTime() > Date.now()) return 'info'
    return 'success'
  }

  async function confirmDlg(message: string, confirmText: string): Promise<boolean> {
    try {
      await ElMessageBox.confirm(message, '确认操作', { confirmButtonText: confirmText, cancelButtonText: '取消', type: 'warning' })
      return true
    } catch {
      return false
    }
  }

  /** 站内输入框起名（替代旧站 promptDialog），取消返回 null。 */
  async function promptName(message: string, placeholder: string, confirmText: string): Promise<string | null> {
    try {
      const { value } = await ElMessageBox.prompt(message, '请填写', {
        confirmButtonText: confirmText,
        cancelButtonText: '取消',
        inputPlaceholder: placeholder
      })
      const name = (value || '').trim()
      return name || null
    } catch {
      return null
    }
  }

  async function copyText(text: string, okMsg: string): Promise<void> {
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

  /** 叫醒在线成员：往 broadcast-wake 频道发轻信号（只含 new-broadcast 与时间戳），失败静默不影响发布。
   * 口径与旧站 src/lib/broadcastWake.ts 的 sendBroadcastWake 逐项一致：频道配置 broadcast.self=false、
   * 订阅/发送各 2500ms 超时、payload 含 event 与数字时间戳、finally 里清理频道。 */
  const WAKE_TIMEOUT_MS = 2500
  async function sendBroadcastWake(): Promise<boolean> {
    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      channel = supabase.channel('broadcast-wake', { config: { broadcast: { self: false } } })
      const subscribed = await new Promise<boolean>((resolve) => {
        let done = false
        const timer = window.setTimeout(() => finish(false), WAKE_TIMEOUT_MS)
        const finish = (ok: boolean) => {
          if (done) return
          done = true
          window.clearTimeout(timer)
          resolve(ok)
        }
        try {
          channel!.subscribe((status) => {
            if (status === 'SUBSCRIBED') finish(true)
            else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR' || status === 'CLOSED') finish(false)
          })
        } catch {
          finish(false)
        }
      })
      if (!subscribed) return false
      const result = await Promise.race([
        channel.send({
          type: 'broadcast',
          event: 'new-broadcast',
          payload: { event: 'new-broadcast', at: Date.now() },
        }),
        new Promise<'timed out'>((resolve) => window.setTimeout(() => resolve('timed out'), WAKE_TIMEOUT_MS)),
      ])
      return result === 'ok'
    } catch {
      return false
    } finally {
      if (channel) {
        try {
          await supabase.removeChannel(channel)
        } catch { /* 频道清理失败不影响发布 */ }
      }
    }
  }

  // ---- 状态 ----
  const me = ref('')
  const kind = ref('popup')
  const audience = ref('all')
  const exp = ref('0')
  const title = ref('')
  const body = ref('')
  const buttonLabel = ref('知道了')
  const imageUrl = ref('')
  const actionUrl = ref('')
  const actionLabel = ref('查看详情')
  const visualStyle = ref('standard')
  const maxImpressions = ref('1')
  const repeatIntervalHours = ref('24')
  const optionsText = ref('')
  const busy = ref(false)
  const list = ref<BroadcastRow[]>([])
  const loading = ref(false)
  // 历史只按需多取：默认 30 条，“加载更多”每次 +30，避免旧广播翻不到。
  const historyLimit = ref(30)
  const historyHasMore = ref(false)
  const counts = ref<Record<number, Record<string, number>>>({})
  const expanded = ref<number | null>(null)
  const respondents = ref<ReceiptRow[]>([])
  const names = ref<Record<string, string>>({})
  const loadingDetail = ref(false)
  const members = ref<TargetMember[]>([])
  const membersLoaded = ref(false)
  const selectedIds = ref<string[]>([])
  const groups = ref<{ id: number; name: string }[]>([])
  const selectedGroup = ref('')
  const roleFilter = ref('member')
  const registrationFilter = ref('all')
  const activityFilter = ref('all')
  const platformFilter = ref('all')
  const deliveryRows = ref<DeliveryRow[]>([])
  const deliveryStats = ref<Record<number, { received: number; viewed: number; clicks: number; pending: number }>>({})
  const whenMode = ref('now')
  const startAt = ref('')
  const preview = ref(false)
  const pvVote = ref('')
  const pvForm = ref('')
  const templates = ref<TemplateRow[]>([])
  const templatePick = ref('')
  const localTemplates = ref<LocalBroadcastTemplate[]>(loadLocalTemplatesFromStorage())
  const localTemplatePick = ref('')
  const nowPublishing = ref<number | null>(null)
  const nowMs = ref(Date.now())
  const scheduleSort = ref<'soonest' | 'latest'>('soonest')
  const selectedBroadcastIds = ref<number[]>([])
  const batchBusy = ref(false)
  const rescheduleOpen = ref(false)
  const batchStartAt = ref('')
  const batchSummary = ref<BatchSummary | null>(null)
  const drafts = ref<BroadcastDraft[]>(loadBroadcastDraftsFromStorage())
  const draftQuery = ref('')
  const draftScheduleFilter = ref<'all' | 'scheduled' | 'unscheduled'>('all')
  const historyKind = ref('all')
  const historyTitleQuery = ref('')
  const senderFilter = ref('all')
  const historyStatus = ref<'all' | 'active' | 'scheduled' | 'revoked'>('all')
  const historyAudience = ref('all')
  const historyScheduledFilter = ref<'all' | 'scheduled' | 'immediate'>('all')
  const readRateSort = ref<'none' | 'desc' | 'asc'>('none')
  const deliveredSort = ref<'none' | 'desc' | 'asc'>('none')
  // wo55-341 广播历史按点击数排序：'none' = 默认顺序（发布时间倒序），'desc' = 点击数从高到低，'asc' = 点击数从低到高；
  // 点击数取 deliveryStats[row.id].clicks（与 wo55-228 导出同口径）；无送达记录的广播两种方向都排最后（与 wo55-307/wo55-326 口径一致）；
  // 只切展示顺序，不改数据；与阅读率排序（wo55-307）、送达数排序（wo55-326）互斥，打开本项时两者归回默认。
  const clicksSort = ref<'none' | 'desc' | 'asc'>('none')
  // wo55-342 广播历史按发布日期范围筛选：起止日期（北京时间日期），只筛已加载历史行的 created_at 日期；
  // 定时未发的广播也按 created_at 算；与类型/状态/可见范围/发送方式筛选叠加；清空后不限。
  const historyDateRange = ref<string[] | null>(null)
  const senderNames = ref<Record<string, string>>({})
  const editScheduleId = ref<number | null>(null)
  const editScheduleAt = ref('')
  const draftScheduleId = ref<string | null>(null)
  const draftScheduleAt = ref('')
  const releases = ref<Release[]>([])
  const releaseId = ref('')
  const releasesLoaded = ref(false)
  const previewMode = ref<'modal' | 'banner'>('modal')

  const nowDate = new Date()
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const nowLocalMin = `${nowDate.getFullYear()}-${pad2(nowDate.getMonth() + 1)}-${pad2(nowDate.getDate())}T${pad2(nowDate.getHours())}:${pad2(nowDate.getMinutes())}`

  // ---- 计算 ----
  const pvOptions = computed<string[]>(() => [...new Set(optionsText.value.split('\n').map((s) => s.trim()).filter((s) => s.length > 0))].slice(0, 6))
  const selectedRelease = computed<Release | undefined>(() => releases.value.find((r) => String(r.id) === releaseId.value))
  const pickedTemplate = computed<TemplateRow | undefined>(() => templates.value.find((t) => String(t.id) === templatePick.value))
  const missingBuiltins = computed<LocalBroadcastTemplate[]>(() =>
    BUILTIN_LOCAL_TEMPLATES.filter((b) => !localTemplates.value.some((t) => t.id === b.id))
  )
  const previewKicker = computed<string>(() => PREVIEW_KICKER[kind.value] ?? '管理员广播')
  const previewDefaultTitle = computed<string>(() => PREVIEW_DEFAULT_TITLE[kind.value] || '管理员消息')

  const filteredDrafts = computed<BroadcastDraft[]>(() => {
    const q = draftQuery.value.trim().toLocaleLowerCase()
    let filtered = drafts.value
    if (q) filtered = filtered.filter((d) => (d.name || '').toLocaleLowerCase().includes(q) || (d.title || '').toLocaleLowerCase().includes(q))
    if (draftScheduleFilter.value === 'scheduled') filtered = filtered.filter((d) => !!d.scheduled_at)
    else if (draftScheduleFilter.value === 'unscheduled') filtered = filtered.filter((d) => !d.scheduled_at)
    return filtered
  })
  const draftScheduleCounts = computed<{ scheduled: number; unscheduled: number }>(() => ({
    scheduled: drafts.value.filter((d) => !!d.scheduled_at).length,
    unscheduled: drafts.value.filter((d) => !d.scheduled_at).length
  }))

  function isScheduled(row: BroadcastRow): boolean {
    return !row.revoked && !!row.starts_at && new Date(row.starts_at).getTime() > nowMs.value
  }
  function historyStatusOf(row: BroadcastRow): 'active' | 'scheduled' | 'revoked' {
    if (row.revoked) return 'revoked'
    if (isScheduled(row)) return 'scheduled'
    return 'active'
  }
  function isBatchRevocable(row: BroadcastRow): boolean {
    if (row.revoked) return false
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return false
    return true
  }
  function countdownText(row: BroadcastRow): string | null {
    if (!row.starts_at || row.revoked) return null
    const diffMs = new Date(row.starts_at).getTime() - nowMs.value
    if (diffMs <= 0) return '已到发布时间'
    const mins = Math.floor(diffMs / 60000)
    if (mins <= 0) return '将于 1 分钟内发布'
    const days = Math.floor(mins / 1440)
    const hours = Math.floor((mins % 1440) / 60)
    const rem = mins % 60
    if (days > 0) return hours > 0 ? `将于 ${days} 天 ${hours} 小时后发布` : `将于 ${days} 天后发布`
    if (hours > 0) return rem > 0 ? `将于 ${hours} 小时 ${rem} 分钟后发布` : `将于 ${hours} 小时后发布`
    return `将于 ${mins} 分钟后发布`
  }

  const stateCounts = computed<{ active: number; scheduled: number; expired: number; revoked: number }>(() => {
    const now = Date.now()
    const next = { active: 0, scheduled: 0, expired: 0, revoked: 0 }
    list.value.forEach((row) => {
      if (row.revoked) next.revoked += 1
      else if (row.expires_at && new Date(row.expires_at).getTime() < now) next.expired += 1
      else if (row.starts_at && new Date(row.starts_at).getTime() > now) next.scheduled += 1
      else next.active += 1
    })
    return next
  })
  const scheduledQueue = computed<BroadcastRow[]>(() => {
    const queue = list.value.filter((row) => isScheduled(row))
    queue.sort((a, b) => {
      const diff = new Date(a.starts_at as string).getTime() - new Date(b.starts_at as string).getTime()
      return scheduleSort.value === 'soonest' ? diff : -diff
    })
    return queue
  })
  const deliveryTotals = computed<{ received: number; viewed: number; clicks: number }>(() => {
    let received = 0
    let viewed = 0
    let clicks = 0
    Object.values(deliveryStats.value).forEach((s) => {
      received += s.received
      viewed += s.viewed
      clicks += s.clicks
    })
    return { received, viewed, clicks }
  })
  const readRateText = computed<string>(() =>
    deliveryTotals.value.received > 0 ? `${Math.round((deliveryTotals.value.viewed / deliveryTotals.value.received) * 100)}%` : '暂无数据'
  )

  const preStatusHistoryList = computed<BroadcastRow[]>(() => {
    const q = historyTitleQuery.value.trim().toLocaleLowerCase()
    return list.value.filter(
      (row) =>
        (historyKind.value === 'all' || row.kind === historyKind.value) &&
        (!q || (row.title || '').toLocaleLowerCase().includes(q) || (row.body || '').toLocaleLowerCase().includes(q)) &&
        (senderFilter.value === 'all' ||
          (senderFilter.value === '__unknown__' ? !row.created_by : row.created_by === senderFilter.value))
    )
  })
  const historyAudienceCounts = computed<{ total: number; all: number; app: number; web: number; selected: number; other: number }>(() => {
    const next = { total: preStatusHistoryList.value.length, all: 0, app: 0, web: 0, selected: 0, other: 0 }
    preStatusHistoryList.value.forEach((row) => {
      if (row.audience in AUDIENCE_LABEL) next[row.audience as 'all' | 'app' | 'web' | 'selected'] += 1
      else next.other += 1
    })
    return next
  })
  const historyStatusCounts = computed<{ all: number; active: number; scheduled: number; revoked: number }>(() => {
    const next = { all: preStatusHistoryList.value.length, active: 0, scheduled: 0, revoked: 0 }
    preStatusHistoryList.value.forEach((row) => {
      next[historyStatusOf(row)] += 1
    })
    return next
  })
  const historyScheduledCounts = computed<{ total: number; scheduled: number; immediate: number }>(() => {
    const next = { total: preStatusHistoryList.value.length, scheduled: 0, immediate: 0 }
    preStatusHistoryList.value.forEach((row) => {
      if (row.starts_at) next.scheduled += 1
      else next.immediate += 1
    })
    return next
  })
  const filteredHistoryList = computed<BroadcastRow[]>(() => {
    const next = preStatusHistoryList.value.filter(
      (row) =>
        (historyAudience.value === 'all' ||
          (historyAudience.value === '__aud_all__'
            ? row.audience === 'all'
            : historyAudience.value === '__other__'
              ? !(row.audience in AUDIENCE_LABEL)
              : row.audience === historyAudience.value)) &&
        (historyStatus.value === 'all' || historyStatusOf(row) === historyStatus.value) &&
        (historyScheduledFilter.value === 'all' ||
          (historyScheduledFilter.value === 'scheduled' ? !!row.starts_at : !row.starts_at)) &&
        // wo55-342 按发布日期范围筛选：只筛 created_at 日期落在区间内的已加载历史行（定时未发的广播也按 created_at 算）；起止为空的一端不限。
        (historyDateRange.value === null ||
          ((row.created_at || '').slice(0, 10) >= historyDateRange.value[0] &&
            (row.created_at || '').slice(0, 10) <= historyDateRange.value[1]))
    )
    // wo55-341 按点击数排序：点击数取 deliveryStats[row.id].clicks，无送达记录的排最后（与 wo55-307/wo55-326 口径一致：无记录或
    // received 为 0 都算无送达）；打开时优先于送达数与阅读率排序。
    if (clicksSort.value !== 'none') {
      const clicksOf = (row: BroadcastRow): number | null => {
        const stats = deliveryStats.value[row.id]
        return stats && stats.received > 0 ? stats.clicks : null
      }
      next.sort((a, b) => {
        const ra = clicksOf(a)
        const rb = clicksOf(b)
        if (ra === null && rb === null) return 0
        if (ra === null) return 1
        if (rb === null) return -1
        return clicksSort.value === 'desc' ? rb - ra : ra - rb
      })
    } else if (deliveredSort.value !== 'none') {
      const receivedOf = (row: BroadcastRow): number | null => {
        const stats = deliveryStats.value[row.id]
        return stats && stats.received > 0 ? stats.received : null
      }
      next.sort((a, b) => {
        const ra = receivedOf(a)
        const rb = receivedOf(b)
        if (ra === null && rb === null) return 0
        if (ra === null) return 1
        if (rb === null) return -1
        return deliveredSort.value === 'desc' ? rb - ra : ra - rb
      })
    } else if (readRateSort.value !== 'none') {
      const rateOf = (row: BroadcastRow): number | null => {
        const stats = deliveryStats.value[row.id]
        return stats && stats.received > 0 ? stats.viewed / stats.received : null
      }
      next.sort((a, b) => {
        const ra = rateOf(a)
        const rb = rateOf(b)
        if (ra === null && rb === null) return 0
        if (ra === null) return 1
        if (rb === null) return -1
        return readRateSort.value === 'desc' ? rb - ra : ra - rb
      })
    }
    return next
  })
  const senderOptions = computed<{ known: { id: string; name: string }[]; hasUnknown: boolean }>(() => {
    const ids = [...new Set(list.value.map((row) => row.created_by).filter((id): id is string => !!id))]
    const known = ids
      .map((id) => ({ id, name: senderNames.value[id] ?? id.slice(0, 8) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    const hasUnknown = list.value.some((row) => !row.created_by)
    return { known, hasUnknown }
  })
  const hasHistoryFilters = computed<boolean>(
    () =>
      historyKind.value !== 'all' ||
      historyTitleQuery.value.trim() !== '' ||
      senderFilter.value !== 'all' ||
      historyStatus.value !== 'all' ||
      historyAudience.value !== 'all' ||
      historyScheduledFilter.value !== 'all' ||
      readRateSort.value !== 'none' ||
      deliveredSort.value !== 'none' ||
      clicksSort.value !== 'none' ||
      historyDateRange.value !== null
  )

  function senderName(row: BroadcastRow): string {
    if (!row.created_by) return '未知'
    return senderNames.value[row.created_by] ?? row.created_by.slice(0, 8)
  }
  function countText(row: BroadcastRow): string {
    const delivery = deliveryStats.value[row.id]
    if (delivery) return `送达 ${delivery.received} · 已查看 ${delivery.viewed} · 待查看 ${delivery.pending} · 点击 ${delivery.clicks}`
    const c = counts.value[row.id] ?? {}
    const total = Object.values(c).reduce((a, b) => a + b, 0)
    if (!total) return '暂无收件记录'
    const parts = Object.entries(c).map(([s, n]) => `${statusLabel(row.kind, s)} ${n}`)
    return `回执 ${total}：${parts.join(' · ')}`
  }
  function releaseName(id: number): string {
    const r = releases.value.find((x) => x.id === id)
    return r ? `${r.version_name} · #${r.version_code}` : `版本记录 #${id}`
  }
  function votePct(row: BroadcastRow, opt: string): number {
    const total = respondents.value.filter((r) => r.status === 'voted').length
    if (total === 0) return 0
    return Math.round((respondents.value.filter((r) => r.status === 'voted' && r.answer === opt).length / total) * 100)
  }
  function signupPct(row: BroadcastRow, status: string): number {
    void row
    const total = respondents.value.filter((r) => r.status === 'joined' || r.status === 'not_joined').length
    if (total === 0) return 0
    return Math.round((respondents.value.filter((r) => r.status === status).length / total) * 100)
  }
  function pokeableIds(row: BroadcastRow): string[] {
    return respondents.value
      .filter((r) => r.status === 'declined' || (row.kind === 'location' && r.status === 'denied'))
      .map((r) => r.user_id)
  }
  function cycleReadRateSort(): void {
    const next = readRateSort.value === 'none' ? 'desc' : readRateSort.value === 'desc' ? 'asc' : 'none'
    // wo55-341 互斥：打开阅读率排序时送达数排序（wo55-326）与点击数排序（wo55-341）归回默认。
    if (next !== 'none') {
      deliveredSort.value = 'none'
      clicksSort.value = 'none'
    }
    readRateSort.value = next
  }
  function cycleDeliveredSort(): void {
    const next = deliveredSort.value === 'none' ? 'desc' : deliveredSort.value === 'desc' ? 'asc' : 'none'
    // wo55-341 互斥：打开送达数排序时阅读率排序（wo55-307）与点击数排序（wo55-341）归回默认。
    if (next !== 'none') {
      readRateSort.value = 'none'
      clicksSort.value = 'none'
    }
    deliveredSort.value = next
  }
  // wo55-341 广播历史按点击数排序切换：默认、最多在前、最少在前循环；打开时阅读率排序（wo55-307）与送达数排序（wo55-326）归回默认。
  function cycleClicksSort(): void {
    const next = clicksSort.value === 'none' ? 'desc' : clicksSort.value === 'desc' ? 'asc' : 'none'
    if (next !== 'none') {
      readRateSort.value = 'none'
      deliveredSort.value = 'none'
    }
    clicksSort.value = next
  }
  function clearHistoryFilters(): void {
    historyKind.value = 'all'
    historyTitleQuery.value = ''
    senderFilter.value = 'all'
    historyStatus.value = 'all'
    historyAudience.value = 'all'
    historyScheduledFilter.value = 'all'
    readRateSort.value = 'none'
    deliveredSort.value = 'none'
    clicksSort.value = 'none'
    historyDateRange.value = null
  }

  // ---- 数据加载 ----
  async function load(): Promise<void> {
    loading.value = true
    // 先带 release_id 查；该列随 DB 线迁移落地前会报 42703，这时退回不带该列，
    // 列表本身不受影响（关联版本那行不显示）。
    const first = await supabase
      .from('admin_broadcasts')
      .select(`${BROADCAST_COLUMNS}, release_id`)
      .order('created_at', { ascending: false })
      .limit(historyLimit.value)
    let data: unknown = first.data
    if (!data) {
      const retry = await supabase.from('admin_broadcasts').select(BROADCAST_COLUMNS).order('created_at', { ascending: false }).limit(historyLimit.value)
      data = retry.data
    }
    const rows = ((data ?? []) as unknown as BroadcastRow[]).map((row) => ({ ...row, release_id: row.release_id ?? null }))
    historyHasMore.value = rows.length >= historyLimit.value
    list.value = rows
    const senderIds = [...new Set(rows.map((r) => r.created_by).filter((id): id is string => !!id))]
    if (senderIds.length) {
      const { data: profs } = await supabase.from('profiles').select('id, display_name, username').in('id', senderIds)
      const map: Record<string, string> = {}
      ;((profs ?? []) as { id: string; display_name: string | null; username: string | null }[]).forEach((p) => {
        map[p.id] = p.display_name || p.username || p.id.slice(0, 8)
      })
      senderNames.value = map
    } else {
      senderNames.value = {}
    }
    if (rows.length) {
      const { data: recs } = await supabase.from('broadcast_receipts').select('broadcast_id, status').in(
        'broadcast_id',
        rows.map((r) => r.id)
      )
      const agg: Record<number, Record<string, number>> = {}
      ;((recs ?? []) as { broadcast_id: number; status: string }[]).forEach((r) => {
        agg[r.broadcast_id] = agg[r.broadcast_id] ?? {}
        agg[r.broadcast_id][r.status] = (agg[r.broadcast_id][r.status] ?? 0) + 1
      })
      counts.value = agg
      const { data: deliveries } = await supabase
        .from('broadcast_deliveries')
        .select('broadcast_id, first_viewed_at, click_count')
        .in(
          'broadcast_id',
          rows.map((r) => r.id)
        )
      const stats: Record<number, { received: number; viewed: number; clicks: number; pending: number }> = {}
      ;((deliveries ?? []) as { broadcast_id: number; first_viewed_at: string | null; click_count: number | null }[]).forEach((d) => {
        const item = stats[d.broadcast_id] ?? { received: 0, viewed: 0, clicks: 0, pending: 0 }
        item.received += 1
        if (d.first_viewed_at) item.viewed += 1
        item.clicks += d.click_count ?? 0
        stats[d.broadcast_id] = item
      })
      Object.values(stats).forEach((item) => {
        item.pending = item.received - item.viewed
      })
      deliveryStats.value = stats
    } else {
      counts.value = {}
      deliveryStats.value = {}
    }
    loading.value = false
  }

  async function loadMoreHistory(): Promise<void> {
    historyLimit.value += 30
    await load()
  }

  async function loadMembers(): Promise<void> {
    if (membersLoaded.value) return
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name, username, role, created_at')
      .eq('joined', true)
      .in('role', ['member', 'admin', 'super_admin']) // P1-3: 定向受众须含超管（原查询漏掉两位超管，筛选器“所有角色”是假全集）
      .order('created_at', { ascending: false })
      .limit(1000)
    const profiles = (data ?? []) as { id: string; display_name: string | null; username: string | null; role: string; created_at: string }[]
    const ids = profiles.map((p) => p.id)
    const presenceRes = ids.length
      ? await supabase.from('member_presence').select('profile_id, updated_at, client_platform').in('profile_id', ids)
      : { data: [] as { profile_id: string; updated_at: string; client_platform: string }[] | null }
    const presenceMap = new Map(((presenceRes.data ?? []) as { profile_id: string; updated_at: string; client_platform: string }[]).map((p) => [p.profile_id, p]))
    members.value = profiles.map((p) => {
      const status = presenceMap.get(p.id)
      return {
        id: p.id,
        label: p.display_name || p.username || '成员',
        role: p.role,
        created_at: p.created_at,
        lastActive: status?.updated_at ?? null,
        platform: status?.client_platform ?? null
      }
    })
    membersLoaded.value = true
  }

  async function loadGroups(): Promise<void> {
    const { data } = await supabase.from('admin_member_groups').select('id, name').order('name', { ascending: true })
    groups.value = (data ?? []) as { id: number; name: string }[]
  }

  async function loadTemplates(): Promise<void> {
    const { data } = await supabase.from('broadcast_templates').select('id, name, kind, title, body, options, audience').order('created_at', { ascending: false })
    templates.value = (data ?? []) as TemplateRow[]
  }

  async function loadReleases(): Promise<void> {
    if (releasesLoaded.value) return
    const { data } = await supabase.rpc('admin_list_app_releases')
    releases.value = (data ?? []) as Release[]
    releasesLoaded.value = true
  }

  watch(audience, (v) => {
    if (v === 'selected') void loadMembers()
  })
  watch(kind, (v) => {
    if (v === 'app_update') void loadReleases()
  })

  function toggleTarget(id: string): void {
    if (selectedIds.value.includes(id)) selectedIds.value = selectedIds.value.filter((x) => x !== id)
    else selectedIds.value = [...selectedIds.value, id]
  }

  function applyMemberFilters(): void {
    const cutoffRegistration = registrationFilter.value === 'all' ? 0 : Date.now() - Number(registrationFilter.value) * 24 * 60 * 60 * 1000
    const cutoffActivity = Date.now() - 30 * 24 * 60 * 60 * 1000
    const ids = members.value
      .filter((member) => {
        if (roleFilter.value !== 'all' && member.role !== roleFilter.value) return false
        if (cutoffRegistration && new Date(member.created_at).getTime() < cutoffRegistration) return false
        if (activityFilter.value === 'active30' && (!member.lastActive || new Date(member.lastActive).getTime() < cutoffActivity)) return false
        if (activityFilter.value === 'inactive30' && member.lastActive && new Date(member.lastActive).getTime() >= cutoffActivity) return false
        if (platformFilter.value !== 'all' && member.platform !== platformFilter.value) return false
        return true
      })
      .map((member) => member.id)
    selectedIds.value = ids
    ElMessage.success(`筛选完成：预计触达 ${ids.length} 位成员。发布前可以继续手动调整名单。`)
  }

  async function applySavedGroup(id: string): Promise<void> {
    selectedGroup.value = id
    if (!id) return
    const { data, error } = await supabase.from('admin_member_group_members').select('user_id').eq('group_id', Number(id))
    if (error) {
      ElMessage.error('成员分组读取失败：' + errMsg(error))
      return
    }
    const eligible = new Set(members.value.map((member) => member.id))
    const ids = [...new Set(((data ?? []) as { user_id: string }[]).map((row) => row.user_id).filter((uid) => eligible.has(uid)))]
    selectedIds.value = ids
    ElMessage.success(`已载入成员分组，当前 ${ids.length} 位成员符合接收条件。`)
  }

  async function saveSelectedGroup(): Promise<void> {
    if (!selectedIds.value.length) {
      ElMessage.warning('先选择成员，再保存为分组。')
      return
    }
    const name = await promptName('给成员分组命名', '例如：近期活跃成员', '保存分组')
    if (!name) return
    const { data, error } = await supabase.from('admin_member_groups').insert({ name, created_by: me.value }).select('id, name').single()
    if (error || !data) {
      ElMessage.error('分组保存失败：' + errMsg(error || '未返回分组'))
      return
    }
    const group = data as { id: number; name: string }
    const { error: memberError } = await supabase
      .from('admin_member_group_members')
      .insert(selectedIds.value.map((user_id) => ({ group_id: group.id, user_id })))
    if (memberError) {
      await supabase.from('admin_member_groups').delete().eq('id', group.id)
      ElMessage.error('分组成员保存失败：' + errMsg(memberError))
      return
    }
    groups.value = [...groups.value, group].sort((a, b) => a.name.localeCompare(b.name))
    selectedGroup.value = String(group.id)
    await logAdminAction('broadcast_member_group_create', { group_id: group.id, size: selectedIds.value.length })
    ElMessage.success(`已保存成员分组「${group.name}」，共 ${selectedIds.value.length} 人。`)
  }

  async function deleteSelectedGroup(): Promise<void> {
    const groupId = Number(selectedGroup.value)
    const group = groups.value.find((item) => item.id === groupId)
    if (!groupId || !group) return
    if (!(await confirmDlg(`确定删除成员分组「${group.name}」？不会删除成员账号或已发布广播。`, '删除分组'))) return
    const { error } = await supabase.from('admin_member_groups').delete().eq('id', groupId)
    if (error) {
      ElMessage.error('删除分组失败：' + errMsg(error))
      return
    }
    groups.value = groups.value.filter((item) => item.id !== groupId)
    selectedGroup.value = ''
    await logAdminAction('broadcast_member_group_delete', { group_id: groupId })
    ElMessage.success('成员分组已删除。')
  }

  function handleKindChange(v: string): void {
    kind.value = v
    if (v === 'app_update') {
      audience.value = 'app'
      visualStyle.value = 'update'
    }
  }

  function applyRelease(idStr: string): void {
    releaseId.value = idStr
    const r = releases.value.find((x) => String(x.id) === idStr)
    if (!r) return
    title.value = `版本更新：${r.version_name}`
    body.value = r.update_notes || ''
    visualStyle.value = 'update'
  }

  function applyTemplate(idStr: string): void {
    templatePick.value = idStr
    const t = templates.value.find((x) => String(x.id) === idStr)
    if (!t) return
    if (KIND_LABEL[t.kind]) kind.value = t.kind
    if (AUDIENCE_LABEL[t.audience]) audience.value = t.audience
    if (t.kind === 'app_update') {
      audience.value = 'app'
      visualStyle.value = 'update'
    }
    title.value = t.title ?? ''
    body.value = t.body ?? ''
    optionsText.value = templateOptions(t).join('\n')
  }

  async function saveTemplate(): Promise<void> {
    const name = await promptName('给这个模板起个名字', '例如：周末活动报名', '保存模板')
    if (!name) return
    const voteOpts =
      kind.value === 'vote'
        ? [...new Set(optionsText.value.split('\n').map((s) => s.trim()).filter((s) => s.length > 0))].slice(0, 6)
        : []
    const { error } = await supabase.from('broadcast_templates').insert({
      name,
      kind: kind.value,
      title: title.value.trim() || null,
      body: body.value.trim() || null,
      options: voteOpts,
      audience: audience.value,
      created_by: me.value
    })
    if (error) {
      ElMessage.error('模板保存失败：' + errMsg(error))
      return
    }
    await logAdminAction('broadcast_template_save', { kind: kind.value, audience: audience.value })
    ElMessage.success('模板已保存，下次在上方选一下就能套用')
    void loadTemplates()
  }

  async function deleteTemplate(): Promise<void> {
    const t = templates.value.find((x) => String(x.id) === templatePick.value)
    if (!t) return
    if (!(await confirmDlg(`删除模板「${t.name}」？删掉后不能恢复。`, '删除'))) return
    const { error } = await supabase.from('broadcast_templates').delete().eq('id', t.id)
    if (error) {
      ElMessage.error('模板删除失败：' + errMsg(error))
      return
    }
    // gap1-2：删模板此前无审计记录（同页分组删除有 broadcast_member_group_delete），补写。
    await logAdminAction('broadcast_template_delete', { id: t.id, name: t.name })
    templatePick.value = ''
    ElMessage.success('模板已删除')
    void loadTemplates()
  }

  // ---- 本地模板 ----
  async function saveLocalTemplate(): Promise<void> {
    const name = await promptName('给这个模板起个名字', '例如：周末活动通知', '保存模板')
    if (!name) return
    const existing = localTemplates.value.find((t) => t.name === name)
    if (existing) {
      if (!(await confirmDlg(`已有同名本地模板「${name}」，保存会覆盖它，确定覆盖吗？`, '覆盖保存'))) return
      const next = localTemplates.value.map((t) =>
        t.name === name
          ? { ...t, kind: kind.value, title: title.value.trim(), body: body.value.trim(), button_label: buttonLabel.value.trim() || '知道了', audience: audience.value, createdAt: new Date().toISOString() }
          : t
      )
      localTemplates.value = next
      persistLocalTemplates(next)
      localTemplatePick.value = existing.id
      ElMessage.success(`本地模板「${name}」已覆盖保存`)
      return
    }
    const tpl: LocalBroadcastTemplate = {
      id: `local-${Date.now()}`,
      name,
      kind: kind.value,
      title: title.value.trim(),
      body: body.value.trim(),
      button_label: buttonLabel.value.trim() || '知道了',
      audience: audience.value,
      createdAt: new Date().toISOString()
    }
    const next = [tpl, ...localTemplates.value]
    localTemplates.value = next
    persistLocalTemplates(next)
    localTemplatePick.value = tpl.id
    ElMessage.success(`本地模板「${name}」已保存，下次在上方选一下就能套用`)
  }

  function applyLocalTemplate(idStr: string): void {
    localTemplatePick.value = idStr
    const t = localTemplates.value.find((x) => x.id === idStr)
    if (!t) return
    if (KIND_LABEL[t.kind]) kind.value = t.kind
    if (AUDIENCE_LABEL[t.audience]) audience.value = t.audience
    if (t.kind === 'app_update') {
      audience.value = 'app'
      visualStyle.value = 'update'
    }
    title.value = t.title ?? ''
    body.value = t.body ?? ''
    buttonLabel.value = t.button_label || '知道了'
    ElMessage.success(`已套用本地模板「${t.name}」`)
  }

  async function deleteLocalTemplate(id: string): Promise<void> {
    const t = localTemplates.value.find((x) => x.id === id)
    if (!t) return
    if (!(await confirmDlg(`删除本地模板「${t.name}」？删掉后不能恢复。`, '删除'))) return
    const next = localTemplates.value.filter((x) => x.id !== id)
    localTemplates.value = next
    persistLocalTemplates(next)
    if (localTemplatePick.value === id) localTemplatePick.value = ''
    ElMessage.success('本地模板已删除')
  }

  function restoreBuiltinTemplates(): void {
    const next = [...localTemplates.value]
    BUILTIN_LOCAL_TEMPLATES.forEach((b) => {
      if (!next.some((t) => t.id === b.id)) next.push({ ...b, createdAt: new Date().toISOString() })
    })
    localTemplates.value = next
    persistLocalTemplates(next)
    ElMessage.success('已恢复内置模板')
  }

  // ---- 草稿箱 ----
  function fillFormFromDraft(d: BroadcastDraft): void {
    if (KIND_LABEL[d.kind]) kind.value = d.kind
    if (AUDIENCE_LABEL[d.audience]) audience.value = d.audience
    if (d.kind === 'app_update') {
      audience.value = 'app'
      visualStyle.value = 'update'
    } else if (VISUAL_STYLE_LABEL[d.visual_style]) visualStyle.value = d.visual_style
    title.value = d.title ?? ''
    body.value = d.body ?? ''
    buttonLabel.value = d.button_label || '知道了'
    optionsText.value = d.options_text ?? ''
  }

  async function saveDraft(): Promise<void> {
    if (!title.value.trim() && !body.value.trim()) {
      ElMessage.warning('标题和正文都为空，没什么可存为草稿的。')
      return
    }
    const name = await promptName('给这份草稿起个名字', '例如：周末活动通知草稿', '保存草稿')
    if (!name) return
    const existing = drafts.value.find((d) => d.name === name)
    if (existing) {
      if (!(await confirmDlg(`已有同名草稿「${name}」，保存会覆盖它，确定覆盖吗？`, '覆盖保存'))) return
      const next = drafts.value.map((d) =>
        d.name === name
          ? { ...d, kind: kind.value, title: title.value.trim(), body: body.value.trim(), button_label: buttonLabel.value.trim() || '知道了', audience: audience.value, visual_style: visualStyle.value, options_text: optionsText.value, createdAt: new Date().toISOString() }
          : d
      )
      drafts.value = next
      persistBroadcastDrafts(next)
      ElMessage.success(`草稿「${name}」已覆盖保存`)
      return
    }
    const draft: BroadcastDraft = {
      id: `draft-${Date.now()}`,
      name,
      kind: kind.value,
      title: title.value.trim(),
      body: body.value.trim(),
      button_label: buttonLabel.value.trim() || '知道了',
      audience: audience.value,
      visual_style: visualStyle.value,
      options_text: optionsText.value,
      createdAt: new Date().toISOString()
    }
    const next = [draft, ...drafts.value]
    drafts.value = next
    persistBroadcastDrafts(next)
    ElMessage.success(`草稿「${name}」已保存，在下方草稿箱里可恢复或删除`)
  }

  function applyDraft(id: string): void {
    const d = drafts.value.find((x) => x.id === id)
    if (!d) return
    fillFormFromDraft(d)
    if (d.scheduled_at && new Date(d.scheduled_at).getTime() > Date.now()) {
      whenMode.value = 'later'
      startAt.value = d.scheduled_at
      ElMessage.success(`已恢复草稿「${d.name}」到编辑区，并带入草稿定时 ${fmtStart(d.scheduled_at)}`)
    } else {
      ElMessage.success(`已恢复草稿「${d.name}」到编辑区`)
    }
  }

  async function deleteDraft(id: string): Promise<void> {
    const d = drafts.value.find((x) => x.id === id)
    if (!d) return
    if (!(await confirmDlg(`删除草稿「${d.name}」？删掉后不能恢复。`, '删除'))) return
    const next = drafts.value.filter((x) => x.id !== id)
    drafts.value = next
    persistBroadcastDrafts(next)
    ElMessage.success('草稿已删除')
  }

  async function clearAllDrafts(): Promise<void> {
    if (!drafts.value.length) {
      ElMessage.info('草稿箱已经是空的。')
      return
    }
    if (!(await confirmDlg(`清空草稿箱里的全部 ${drafts.value.length} 份草稿？只删本机草稿，已发布的公告不受影响，删掉后不能恢复。`, '清空全部草稿'))) return
    const n = drafts.value.length
    drafts.value = []
    persistBroadcastDrafts([])
    draftScheduleId.value = null
    ElMessage.success(`已清空草稿箱（${n} 份草稿）。`)
  }

  function copyAsDraft(row: BroadcastRow): void {
    if (KIND_LABEL[row.kind]) kind.value = row.kind
    if (AUDIENCE_LABEL[row.audience]) audience.value = row.audience
    if (row.kind === 'app_update') {
      audience.value = 'app'
      visualStyle.value = 'update'
    } else if (VISUAL_STYLE_LABEL[row.visual_style]) visualStyle.value = row.visual_style
    title.value = row.title ?? ''
    body.value = row.body ?? ''
    buttonLabel.value = row.button_label || '知道了'
    optionsText.value = rowOptions(row).join('\n')
    ElMessage.success('已复制为草稿，改好后可重新发送')
  }

  function resendBroadcast(row: BroadcastRow): void {
    copyAsDraft(row)
    whenMode.value = 'now'
    startAt.value = ''
    ElMessage.success(`已把「${broadcastName(row)}」填回发送表单，确认后点发送即可重新发送。`)
  }

  function openDraftSchedule(d: BroadcastDraft): void {
    draftScheduleId.value = d.id
    draftScheduleAt.value = d.scheduled_at ?? nextHourISO()
  }

  function saveDraftSchedule(d: BroadcastDraft): void {
    if (!draftScheduleAt.value) {
      ElMessage.warning('先选定时发送时间')
      return
    }
    const at = new Date(draftScheduleAt.value)
    if (isNaN(at.getTime()) || at.getTime() <= Date.now()) {
      ElMessage.warning('定时发送时间要晚于现在')
      return
    }
    const next = drafts.value.map((x) => (x.id === d.id ? { ...x, scheduled_at: at.toISOString() } : x))
    drafts.value = next
    persistBroadcastDrafts(next)
    draftScheduleId.value = null
    ElMessage.success(`草稿「${d.name}」已设定时 ${fmtStart(at.toISOString())}，恢复到编辑区后按该时间定时发布`)
  }

  function clearDraftSchedule(d: BroadcastDraft): void {
    const next = drafts.value.map((x) => (x.id === d.id ? { ...x, scheduled_at: null } : x))
    drafts.value = next
    persistBroadcastDrafts(next)
    draftScheduleId.value = null
    ElMessage.success(`草稿「${d.name}」的定时已清除`)
  }

  // ---- 发布 ----
  async function publish(): Promise<void> {
    const t = title.value.trim()
    const b = body.value.trim()
    const voteOpts =
      kind.value === 'vote'
        ? [...new Set(optionsText.value.split('\n').map((s) => s.trim()).filter((s) => s.length > 0))].slice(0, 6)
        : []
    const appUpdateRelease = kind.value === 'app_update' ? releases.value.find((r) => String(r.id) === releaseId.value) : undefined
    const withMedia = kind.value === 'popup' || kind.value === 'app_update'
    if (kind.value === 'popup' && !t && !b) {
      ElMessage.warning('弹窗标题和正文至少填一个')
      return
    }
    if (kind.value === 'app_update' && !appUpdateRelease) {
      ElMessage.warning('软件版更新要先选一个已发布版本')
      return
    }
    if (kind.value === 'vote') {
      if (!t) {
        ElMessage.warning('投票弹窗先填问题（标题）')
        return
      }
      if (voteOpts.length < 2) {
        ElMessage.warning('投票至少要 2 个选项，一行一个')
        return
      }
    }
    if (kind.value === 'form' && !t && !b) {
      ElMessage.warning('填写征集的标题和说明至少填一个')
      return
    }
    if (kind.value === 'signup' && !t && !b) {
      ElMessage.warning('报名弹窗的标题和说明至少填一个')
      return
    }
    if (audience.value === 'selected' && selectedIds.value.length === 0) {
      ElMessage.warning('指定成员要先勾选至少一位成员')
      return
    }
    if (withMedia && imageUrl.value.trim() && !/^https:\/\//i.test(imageUrl.value.trim())) {
      ElMessage.warning('图片地址必须使用 HTTPS')
      return
    }
    if (withMedia && actionUrl.value.trim() && (!actionUrl.value.trim().startsWith('/') || actionUrl.value.trim().startsWith('//'))) {
      ElMessage.warning('跳转地址只能填写站内路径，例如 /discover')
      return
    }
    let startsAtIso: string | null = null
    if (whenMode.value === 'later') {
      if (!startAt.value) {
        ElMessage.warning('定时发布要先选发布时间')
        return
      }
      const at = new Date(startAt.value)
      if (isNaN(at.getTime()) || at.getTime() <= Date.now()) {
        ElMessage.warning('发布时间要晚于现在')
        return
      }
      startsAtIso = at.toISOString()
    }
    busy.value = true
    const days = parseInt(exp.value, 10)
    const insertPayload = {
      kind: kind.value,
      title:
        t ||
        (kind.value === 'location'
          ? '位置共享邀请'
          : kind.value === 'refresh'
            ? '远程刷新'
            : kind.value === 'app_update' && appUpdateRelease
              ? `版本更新：${appUpdateRelease.version_name}`
              : ''),
      body: b,
      button_label: withMedia ? buttonLabel.value.trim() || '知道了' : '知道了',
      audience: audience.value,
      created_by: me.value,
      options: voteOpts,
      target_ids: audience.value === 'selected' ? selectedIds.value : [],
      image_url: withMedia ? imageUrl.value.trim() || null : null,
      action_url: withMedia ? actionUrl.value.trim() || null : null,
      action_label: actionLabel.value.trim() || '查看详情',
      visual_style: visualStyle.value,
      max_impressions: withMedia ? Number(maxImpressions.value) : 1,
      repeat_interval_hours: Number(repeatIntervalHours.value),
      starts_at: startsAtIso,
      expires_at: days > 0 ? new Date((startsAtIso ? new Date(startsAtIso).getTime() : Date.now()) + days * 864e5).toISOString() : null,
      ...(kind.value === 'app_update' && appUpdateRelease ? { release_id: appUpdateRelease.id } : {})
    }
    const { error } = await supabase.from('admin_broadcasts').insert(insertPayload)
    busy.value = false
    if (error) {
      ElMessage.error('发布失败：' + errMsg(error))
      return
    }
    if (!startsAtIso) void sendBroadcastWake()
    await logAdminAction('broadcast_post', {
      kind: kind.value,
      audience: audience.value,
      exp_days: days,
      targets: audience.value === 'selected' ? selectedIds.value.length : 0,
      starts_at: startsAtIso
    })
    title.value = ''
    body.value = ''
    buttonLabel.value = '知道了'
    optionsText.value = ''
    selectedIds.value = []
    exp.value = '0'
    imageUrl.value = ''
    actionUrl.value = ''
    actionLabel.value = '查看详情'
    visualStyle.value = 'standard'
    maxImpressions.value = '1'
    repeatIntervalHours.value = '24'
    releaseId.value = ''
    whenMode.value = 'now'
    startAt.value = ''
    if (startsAtIso) {
      ElMessage.success(`已预约：${fmtStart(startsAtIso)} 自动生效，成员到点后在下一轮页面同步时收到`)
    } else {
      ElMessage.success(
        kind.value === 'refresh' ? '远程刷新已发布，成员打开或停留在网站时会自动刷新到最新页面' : `${KIND_LABEL[kind.value]}已发布，成员下一轮页面同步时会看到`
      )
    }
    void load()
  }

  function openPreview(): void {
    pvVote.value = ''
    pvForm.value = ''
    preview.value = true
  }

  async function confirmPreviewPublish(): Promise<void> {
    preview.value = false
    await publish()
  }

  // ---- 催办 / 撤回 / 定时 ----
  async function poke(row: BroadcastRow, targetIds: string[] | null): Promise<void> {
    if (targetIds !== null && targetIds.length === 0) {
      ElMessage.warning('没有可催办的人')
      return
    }
    const nextCount = (row.poke_count ?? 0) + 1
    const who =
      targetIds === null
        ? '全部未处理的人'
        : targetIds.length === 1
          ? `「${names.value[targetIds[0]] ?? '这位成员'}」一个人`
          : `${targetIds.length} 人`
    if (
      !(await confirmDlg(
        `催办这条广播？这次只会再弹给${who}；弹窗上会写明这是第 ${nextCount} 次提醒。还没打开过网站的人本来下次打开就会看到，不受影响。`,
        '催办'
      ))
    )
      return
    const { error } = await supabase
      .from('admin_broadcasts')
      .update({ poke_at: new Date().toISOString(), poke_count: nextCount, poke_target_ids: targetIds ?? [] })
      .eq('id', row.id)
    if (error) {
      ElMessage.error('催办失败：' + errMsg(error))
      return
    }
    await logAdminAction('broadcast_poke', { id: row.id, kind: row.kind, targets: targetIds === null ? 'all' : targetIds.length })
    ElMessage.success(`已催办：这次只会再弹给${who}，弹窗上会写明是第 ${nextCount} 次提醒`)
    void load()
  }

  async function revoke(row: BroadcastRow): Promise<void> {
    if (!(await confirmDlg('撤回这条广播？撤回后还没看到的成员就不会再收到这条弹窗，已经回执的记录会保留。', '撤回'))) return
    const { error } = await supabase.from('admin_broadcasts').update({ revoked: true }).eq('id', row.id)
    if (error) {
      ElMessage.error('撤回失败：' + errMsg(error))
      return
    }
    await logAdminAction('broadcast_revoke', { id: row.id, kind: row.kind })
    ElMessage.success('已撤回')
    void load()
  }

  async function publishNow(row: BroadcastRow): Promise<void> {
    nowPublishing.value = row.id
    const { error } = await supabase.from('admin_broadcasts').update({ starts_at: null }).eq('id', row.id)
    nowPublishing.value = null
    if (error) {
      ElMessage.error('立即发布失败：' + errMsg(error))
      return
    }
    void sendBroadcastWake()
    await logAdminAction('broadcast_publish_now', { id: row.id, kind: row.kind })
    ElMessage.success('已立即发布，成员下一轮页面同步时会看到')
    void load()
  }

  function openEditSchedule(row: BroadcastRow): void {
    editScheduleId.value = row.id
    editScheduleAt.value = row.starts_at ?? nextHourISO()
  }

  async function saveEditSchedule(row: BroadcastRow): Promise<void> {
    if (!editScheduleAt.value) {
      ElMessage.warning('先选新的发布时间')
      return
    }
    const at = new Date(editScheduleAt.value)
    if (isNaN(at.getTime()) || at.getTime() <= Date.now()) {
      ElMessage.warning('发布时间要晚于现在')
      return
    }
    if (!(await confirmDlg(`把「${broadcastName(row)}」的发布时间改到 ${fmtStart(at.toISOString())}？`, '确认改定时'))) return
    const { error } = await supabase.from('admin_broadcasts').update({ starts_at: at.toISOString() }).eq('id', row.id)
    if (error) {
      ElMessage.error('改定时失败：' + errMsg(error))
      return
    }
    await logAdminAction('broadcast_reschedule', { id: row.id, kind: row.kind, starts_at: at.toISOString() })
    editScheduleId.value = null
    ElMessage.success(`已把「${broadcastName(row)}」改到 ${fmtStart(at.toISOString())} 发布`)
    void load()
  }

  async function cancelScheduled(row: BroadcastRow): Promise<void> {
    if (
      !(await confirmDlg(`取消发送「${broadcastName(row)}」？取消后它不会再自动发出，记录会保留在发布记录里（显示为已撤回）。`, '取消发送'))
    )
      return
    const { error } = await supabase.from('admin_broadcasts').update({ revoked: true }).eq('id', row.id)
    if (error) {
      ElMessage.error('取消发送失败：' + errMsg(error))
      return
    }
    await logAdminAction('broadcast_cancel_scheduled', { id: row.id, kind: row.kind })
    ElMessage.success(`已取消发送「${broadcastName(row)}」`)
    void load()
  }

  // ---- 批量操作 ----
  function toggleBroadcastSelect(id: number): void {
    if (selectedBroadcastIds.value.includes(id)) selectedBroadcastIds.value = selectedBroadcastIds.value.filter((x) => x !== id)
    else selectedBroadcastIds.value = [...selectedBroadcastIds.value, id]
  }
  function toggleBroadcastAll(): void {
    selectedBroadcastIds.value =
      filteredHistoryList.value.length > 0 && filteredHistoryList.value.every((r) => selectedBroadcastIds.value.includes(r.id))
        ? []
        : filteredHistoryList.value.map((r) => r.id)
  }

  async function batchRevoke(): Promise<void> {
    const rows = list.value.filter((r) => selectedBroadcastIds.value.includes(r.id))
    if (!rows.length) {
      ElMessage.warning('先勾选要撤回的公告')
      return
    }
    if (!(await confirmDlg(`批量撤回已选的 ${rows.length} 条公告？只对进行中/待发布的生效，已撤回/已过期的会跳过。`, '批量撤回'))) return
    batchBusy.value = true
    batchSummary.value = null
    let done = 0
    const failed: { name: string; reason: string }[] = []
    const skipped: { name: string; reason: string }[] = []
    for (const row of rows) {
      if (!isBatchRevocable(row)) {
        skipped.push({ name: broadcastName(row), reason: stateOf(row) })
        continue
      }
      const { error } = await supabase.from('admin_broadcasts').update({ revoked: true }).eq('id', row.id)
      if (error) {
        failed.push({ name: broadcastName(row), reason: errMsg(error) })
        continue
      }
      await logAdminAction('broadcast_revoke', { id: row.id, kind: row.kind })
      done += 1
    }
    batchBusy.value = false
    selectedBroadcastIds.value = []
    batchSummary.value = { title: '批量撤回', ok: done, failed, skipped }
    ElMessage.success(`批量撤回完成：成功 ${done} 条，失败 ${failed.length} 条，跳过 ${skipped.length} 条`)
    void load()
  }

  function openBatchReschedule(): void {
    if (!selectedBroadcastIds.value.length) {
      ElMessage.warning('先勾选要改定时的公告')
      return
    }
    batchStartAt.value = nextHourISO()
    rescheduleOpen.value = true
  }

  async function batchReschedule(): Promise<void> {
    const rows = list.value.filter((r) => selectedBroadcastIds.value.includes(r.id))
    if (!rows.length) {
      ElMessage.warning('先勾选要改定时的公告')
      return
    }
    if (!batchStartAt.value) {
      ElMessage.warning('先选统一发布时间')
      return
    }
    const at = new Date(batchStartAt.value)
    if (isNaN(at.getTime()) || at.getTime() <= Date.now()) {
      ElMessage.warning('发布时间要晚于现在')
      return
    }
    if (!(await confirmDlg(`把已选的 ${rows.length} 条公告统一改到 ${fmtStart(at.toISOString())} 发布？只对待发布的生效，其余会跳过。`, '确认改定时'))) return
    batchBusy.value = true
    batchSummary.value = null
    const iso = at.toISOString()
    let done = 0
    const failed: { name: string; reason: string }[] = []
    const skipped: { name: string; reason: string }[] = []
    for (const row of rows) {
      if (!isScheduled(row)) {
        skipped.push({ name: broadcastName(row), reason: stateOf(row) })
        continue
      }
      const { error } = await supabase.from('admin_broadcasts').update({ starts_at: iso }).eq('id', row.id)
      if (error) {
        failed.push({ name: broadcastName(row), reason: errMsg(error) })
        continue
      }
      await logAdminAction('broadcast_reschedule', { id: row.id, kind: row.kind, starts_at: iso })
      done += 1
    }
    batchBusy.value = false
    selectedBroadcastIds.value = []
    rescheduleOpen.value = false
    batchSummary.value = { title: '批量改定时', ok: done, failed, skipped }
    ElMessage.success(`批量改定时完成：成功 ${done} 条，失败 ${failed.length} 条，跳过 ${skipped.length} 条`)
    void load()
  }

  // ---- 回执详情 ----
  async function toggleDetail(row: BroadcastRow): Promise<void> {
    if (expanded.value === row.id) {
      expanded.value = null
      return
    }
    expanded.value = row.id
    loadingDetail.value = true
    const { data } = await supabase
      .from('broadcast_receipts')
      .select('broadcast_id, user_id, status, region, answer, updated_at')
      .eq('broadcast_id', row.id)
      .order('updated_at', { ascending: false })
    const recs = (data ?? []) as ReceiptRow[]
    respondents.value = recs
    const { data: deliveryData } = await supabase
      .from('broadcast_deliveries')
      .select('broadcast_id, user_id, created_at, first_viewed_at, last_viewed_at, view_count, clicked_at, click_count, dismissed_at')
      .eq('broadcast_id', row.id)
      .order('created_at', { ascending: true })
    const currentDeliveries = (deliveryData ?? []) as DeliveryRow[]
    deliveryRows.value = currentDeliveries
    const stat = {
      received: currentDeliveries.length,
      viewed: currentDeliveries.filter((item) => !!item.first_viewed_at).length,
      clicks: currentDeliveries.reduce((sum, item) => sum + item.click_count, 0),
      pending: currentDeliveries.filter((item) => !item.first_viewed_at).length
    }
    deliveryStats.value = { ...deliveryStats.value, [row.id]: stat }
    const agg: Record<string, number> = {}
    recs.forEach((r) => {
      agg[r.status] = (agg[r.status] ?? 0) + 1
    })
    counts.value = { ...counts.value, [row.id]: agg }
    if (recs.length || currentDeliveries.length) {
      const ids = [...new Set([...recs.map((r) => r.user_id), ...currentDeliveries.map((r) => r.user_id)])]
      const { data: profs } = await supabase.from('profiles').select('id, display_name, username').in('id', ids)
      const map: Record<string, string> = {}
      ;((profs ?? []) as { id: string; display_name: string | null; username: string | null }[]).forEach((p) => {
        map[p.id] = p.display_name || p.username || '成员'
      })
      names.value = map
    }
    loadingDetail.value = false
  }

  async function copyRespondents(row: BroadcastRow): Promise<void> {
    if (!respondents.value.length) {
      ElMessage.warning('还没有回执可复制')
      return
    }
    const name = (id: string) => names.value[id] ?? '成员'
    const lines: string[] = [`${row.title || KIND_LABEL[row.kind]} · 回执名单`]
    if (row.kind === 'vote') {
      rowOptions(row).forEach((opt) => {
        const who = respondents.value.filter((r) => r.status === 'voted' && r.answer === opt).map((r) => name(r.user_id))
        if (who.length) lines.push(`投票-${opt}（${who.length} 人）：${who.join('、')}`)
      })
      respondents.value.filter((r) => r.status !== 'voted').forEach((r) => lines.push(`${statusLabel(row.kind, r.status)}：${name(r.user_id)}`))
    } else if (row.kind === 'form') {
      respondents.value.forEach((r) => {
        lines.push(r.status === 'submitted' ? `${name(r.user_id)}：${r.answer ?? ''}` : `${statusLabel(row.kind, r.status)}：${name(r.user_id)}`)
      })
    } else {
      const byStatus = new Map<string, string[]>()
      respondents.value.forEach((r) => {
        const label = statusLabel(row.kind, r.status)
        const entry = name(r.user_id) + (r.region ? `（${r.region}）` : '')
        byStatus.set(label, [...(byStatus.get(label) ?? []), entry])
      })
      byStatus.forEach((who, label) => lines.push(`${label}：${who.join('、')}`))
    }
    await copyText(lines.join('\n'), '名单已复制，去微信或文档里粘贴即可')
  }

  async function copyBroadcastText(row: BroadcastRow): Promise<void> {
    const text = (row.title || '（无标题）') + (row.body ? '\n' + row.body : '')
    await copyText(text, '已复制该条广播的标题与正文。')
  }

  function exportHistoryCsv(): void {
    if (!filteredHistoryList.value.length) {
      ElMessage.warning('当前筛选没有可导出的广播历史。')
      return
    }
    const exportRows = [
      ['发布时间', '类型', '标题', '可见范围', '发送方式', '状态', '送达数', '已读数', '点击数', '阅读率'],
      ...filteredHistoryList.value.map((row) => {
        const stats = deliveryStats.value[row.id]
        const readRate = stats && stats.received > 0 ? `${Math.round((stats.viewed / stats.received) * 100)}%` : ''
        return [
          new Date(row.created_at).toLocaleString(),
          KIND_LABEL[row.kind] ?? row.kind,
          row.title || '（无标题）',
          AUDIENCE_LABEL[row.audience] ?? row.audience,
          row.starts_at ? '定时发送' : '立即发送',
          stateOf(row),
          stats ? String(stats.received) : '',
          stats ? String(stats.viewed) : '',
          stats ? String(stats.clicks) : '',
          readRate
        ]
      })
    ]
    const csv = '\uFEFF' + exportRows.map((row) => row.map((value) => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'qznb-broadcast-history-' + new Date().toISOString().slice(0, 10) + '.csv'
    link.click()
    URL.revokeObjectURL(url)
    ElMessage.success(`已导出 ${filteredHistoryList.value.length} 条广播历史记录。`)
  }

  // ---- 生命周期 ----
  let countdownTimer: number | undefined
  onMounted(async () => {
    const {
      data: { user }
    } = await supabase.auth.getUser()
    me.value = user?.id ?? ''
    void load()
    void loadTemplates()
    void loadGroups()
    countdownTimer = window.setInterval(() => {
      nowMs.value = Date.now()
    }, 60000)
  })
  onUnmounted(() => {
    if (countdownTimer !== undefined) window.clearInterval(countdownTimer)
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

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
  }

  .field-label {
    font-size: 12.5px;
    margin-bottom: var(--deai-space-1);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .row-line {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: var(--deai-space-1) 0;
    border-top: 1px dashed rgba(43, 33, 19, 0.08);
    font-size: 13px;
    flex-wrap: wrap;
  }

  .flex-1 {
    flex: 1;
  }

  .inline-panel {
    border: 1px solid var(--deai-border-subtle);
    border-radius: 10px;
    padding: var(--deai-space-1);
    margin: 4px 0 8px;
    background: var(--el-bg-color);
  }

  .member-list {
    max-height: 190px;
    overflow-y: auto;
    border-top: 1px solid rgba(0, 0, 0, 0.08);
    margin-top: 8px;
  }

  .member-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: var(--deai-space-1) 2px;
    font-size: 13.5px;
    cursor: pointer;
  }

  .member-name {
    flex: 1;
  }

  .media-fields {
    display: grid;
    gap: 8px;
    margin-top: var(--deai-space-2);
  }

  .history-item {
    border-top: 1px solid var(--el-border-color);
    padding: var(--deai-space-2) 0;
  }

  .history-head {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }

  .history-body {
    font-size: 12.5px;
    color: var(--el-text-color-secondary);
    margin: 4px 0 0;
    white-space: pre-wrap;
  }

  .detail-block {
    margin-top: 8px;
  }

  .statbar-list {
    display: grid;
    gap: var(--deai-space-1);
    margin: 0 0 8px;
  }

  .statbar-row {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 12.5px;
  }

  .statbar-label {
    width: 88px;
    flex-shrink: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .statbar-track {
    flex: 1;
    height: 8px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.06);
    overflow: hidden;
  }

  .statbar-fill {
    display: block;
    height: 100%;
    background: #ec4899;
    border-radius: 4px;
  }

  .statbar-count {
    flex-shrink: 0;
    color: var(--el-text-color-secondary);
  }

  .poke-panel {
    margin: 0 0 8px;
    padding: 8px var(--deai-space-1);
    border: 1px solid rgba(176, 64, 79, 0.35);
    border-radius: 10px;
    background: var(--el-bg-color);
  }

  .delivery-panel {
    margin: 0 0 var(--deai-space-1);
    padding: 8px var(--deai-space-1);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 10px;
    background: var(--el-bg-color);
  }

  .delivery-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    padding: var(--deai-space-1) 0;
    border-top: 1px dashed rgba(0, 0, 0, 0.08);
    font-size: 12.5px;
  }

  .receipt-row {
    display: flex;
    gap: 8px;
    padding: var(--deai-space-1) 0;
    border-top: 1px dashed rgba(0, 0, 0, 0.08);
    font-size: 13px;
    flex-wrap: wrap;
    align-items: center;
  }

  .receipt-answer {
    white-space: pre-wrap;
    word-break: break-word;
  }

  .preview-mode-row {
    display: flex;
    gap: var(--deai-space-1);
    justify-content: center;
    margin-bottom: var(--deai-space-2);
  }

  .preview-banner {
    width: 100%;
    box-sizing: border-box;
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color);
    border-radius: 14px;
    padding: var(--deai-space-2) var(--deai-space-2);
    display: flex;
    gap: var(--deai-space-1);
    align-items: center;
    flex-wrap: wrap;
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
  }

  .preview-banner-main {
    flex: 1;
    min-width: 180px;
  }

  .preview-card {
    background: var(--el-bg-color);
    border: 1px solid var(--el-border-color);
    border-radius: 16px;
    padding: var(--deai-space-2);
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.12);
  }

  .preview-card--highlight {
    border-color: rgba(236, 72, 153, 0.5);
  }

  .preview-card--urgent {
    border-color: rgba(190, 18, 60, 0.55);
  }

  .preview-card--hero {
    padding: 0 0 var(--deai-space-2);
    overflow: hidden;
  }

  .preview-card--hero .preview-kicker,
  .preview-card--hero .preview-title,
  .preview-card--hero .preview-body,
  .preview-card--hero .preview-note,
  .preview-card--hero .preview-actions,
  .preview-card--hero .preview-vote {
    padding-left: var(--deai-space-2);
    padding-right: var(--deai-space-2);
  }

  .preview-image {
    width: 100%;
    display: block;
    border-radius: 16px 16px 0 0;
    object-fit: cover;
  }

  .preview-kicker {
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }

  .preview-title {
    font-size: 16px;
    font-weight: 750;
    margin-top: 4px;
  }

  .preview-body {
    font-size: 13px;
    line-height: 1.6;
    margin-top: var(--deai-space-1);
    white-space: pre-wrap;
  }

  .preview-note {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    margin: var(--deai-space-1) 0 0;
    line-height: 1.5;
    text-align: center;
    width: 100%;
  }

  .preview-actions {
    display: flex;
    gap: 8px;
    margin-top: var(--deai-space-2);
    flex-wrap: wrap;
  }

  .preview-vote {
    display: grid;
    gap: 8px;
    margin-top: var(--deai-space-2);
  }

  .sort-icon {
    vertical-align: -2px;
  }

  .vote-icon {
    vertical-align: -2px;
  }
</style>
