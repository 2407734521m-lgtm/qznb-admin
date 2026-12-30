<template>
  <div class="admin-recruit-page">
    <!-- 二级 PIN 未验证：my_role() 对未完成二级 PIN 的超管返回 member，
      服务端各招聘 RPC 只回空数据，页面会误显示“暂无职位”。先给明确提示，不渲染空列表。 -->
    <ElAlert
      v-if="needsPin && !loading"
      type="warning"
      :closable="false"
      class="mb-4"
      title="请先完成二级验证再查看职位"
    >
      <p>当前会话还没通过 6 位二级密码验证，职位和申请都暂时看不到——不是真的没有职位。</p>
      <div class="toolbar mt-2">
        <ElButton type="primary" size="small" @click="goVerifyPin">去验证</ElButton>
        <ElButton size="small" @click="() => void recheckPin()">我已验证，重新检查</ElButton>
      </div>
    </ElAlert>
    <template v-if="!needsPin">
    <!-- 汇总：口径与旧站 AdminRecruit.tsx 一致 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">招聘管理 · 瑞氏集团有限公司</h3>
          <p class="text-xs text-g-500 mt-1">
            公开职位在 qianzhi.pw/jobs 上，游客不用登录就能看和应聘。名额满了的职位自动显示“已满”，不能再报名；
            审核通过后发录用通知邮件到应聘者的 QQ 邮箱。仅超级管理员可操作。
          </p>
        </div>
        <div class="toolbar">
          <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
          <ElButton type="primary" @click="openNewPosition">新增职位</ElButton>
          <!-- 工单 #55 第 8 批（478/480）：招聘申请 Excel 导入入口，仅超管可见；
            未完成二级 PIN 的超管 my_role() 返回 member，入口置灰（后端再校验一次）。 -->
          <ElButton
            :disabled="!canExcelImport"
            :loading="templateBusy"
            :title="canExcelImport ? '下载招聘申请导入模板（.xlsx）' : '仅超级管理员可用（未完成二级 PIN 验证时同样不可用）'"
            @click="() => void downloadRecruitTemplate()"
          >
            {{ templateBusy ? '生成中…' : '下载模板' }}
          </ElButton>
          <ElButton
            type="primary"
            :disabled="!canExcelImport"
            :title="canExcelImport ? '从 Excel 导入招聘申请' : '仅超级管理员可用（未完成二级 PIN 验证时同样不可用）'"
            @click="recruitImportOpen = true"
          >
            导入申请
          </ElButton>
        </div>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
      <p v-if="loading && !stats" class="text-sm text-g-500">正在加载…</p>
      <p v-else-if="loadErr" class="text-sm" style="color: var(--deai-danger)">{{ loadErr }}</p>
      <div v-else-if="stats" class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ stats.total_positions }}</div>
          <div class="stat-label">职位</div>
          <div class="stat-hint">开放 {{ stats.open_positions }} 个</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ stats.total_applications }}</div>
          <div class="stat-label">申请</div>
          <div class="stat-hint">全部应聘申请</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ stats.pending }}</div>
          <div class="stat-label">待审核</div>
          <div class="stat-hint">点下方列表逐份审核</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ stats.approved }}</div>
          <div class="stat-label">已通过</div>
          <div class="stat-hint">已发录用通知</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ stats.rejected }}</div>
          <div class="stat-label">未通过</div>
          <div class="stat-hint">已驳回的申请</div>
        </div>
      </div>
      <p v-if="fullPositions.length > 0" class="callout mt-4">
        以下职位已招满，前台已显示“已满”，不能再报名：{{ fullPositions.map((p) => p.title).join('、') }}。
      </p>
    </div>

    <!-- 关闭时间 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">关闭时间</h3>
      <p class="text-xs text-g-500 mt-1">
        <template v-if="closeAt">
          <template v-if="isClosed">当前：已结束（关闭时间 {{ fmtDateTime(closeAt) }}，北京时间），前台不再接受新申请。</template>
          <template v-else>当前：将于 {{ fmtDateTime(closeAt) }}（北京时间）截止报名，前台正在显示截止时间。</template>
        </template>
        <template v-else>当前：未设置关闭时间，正常开放招聘。</template>
      </p>
      <div class="field">
        <label>关闭时间</label>
        <input v-model="closeDraft" type="datetime-local" class="dt-input" aria-label="关闭时间" />
      </div>
      <p class="text-xs text-g-500">到了关闭时间，招聘板块自动关闭，不再接受新申请；已提交的申请照常审核，进度查询不受影响。</p>
      <div class="toolbar">
        <ElButton type="primary" :loading="closeBusy" @click="() => void saveCloseAt()">
          {{ closeBusy ? '保存中…' : '保存关闭时间' }}
        </ElButton>
        <ElButton v-if="closeAt" type="danger" :disabled="closeBusy" @click="() => void clearCloseAt()">
          清除（重新开放）
        </ElButton>
      </div>
    </div>

    <!-- 新增 / 编辑职位 -->
    <div v-if="form" class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">{{ form.id === null ? '新增职位' : `编辑职位：${form.title}` }}</h3>
      <div class="field">
        <label>职位名称 *</label>
        <ElInput v-model="form.title" :maxlength="30" placeholder="职位名称" />
      </div>
      <div class="form-row">
        <div class="field">
          <label>部门 *</label>
          <ElInput v-model="form.department" :maxlength="20" placeholder="例如：技术" />
        </div>
        <div class="field">
          <label>名额 *</label>
          <ElInput v-model="form.quota" type="number" :min="0" :max="100" placeholder="名额" />
        </div>
        <div class="field">
          <label>排序</label>
          <ElInput v-model="form.sortOrder" type="number" placeholder="排序" />
        </div>
      </div>
      <div class="form-row">
        <div class="field">
          <label>薪资下限（元/月，可空）</label>
          <ElInput v-model="form.salaryMin" type="number" :min="0" placeholder="面议可留空" />
        </div>
        <div class="field">
          <label>薪资上限（元/月，可空）</label>
          <ElInput v-model="form.salaryMax" type="number" :min="0" placeholder="面议可留空" />
        </div>
      </div>
      <div class="field">
        <label>职位描述</label>
        <ElInput v-model="form.description" type="textarea" :rows="3" :maxlength="2000" placeholder="职位描述" />
      </div>
      <div class="field">
        <label>任职要求</label>
        <ElInput v-model="form.requirements" type="textarea" :rows="3" :maxlength="2000" placeholder="任职要求" />
      </div>
      <div class="field">
        <label>任职人（已入职人员）</label>
        <ElInput v-model="form.holders" :maxlength="500" placeholder="例如：王瑞、李柯，多个名字用顿号隔开" />
        <p class="text-xs text-g-500 mt-1">任职人会算进已占名额：名额占满后前台显示“已满员”，不能再报名；留空表示暂无任职人员。</p>
      </div>
      <ElCheckbox v-model="form.isOpen">对外开放招聘（关掉后游客看不到这个职位，也不能再报名）</ElCheckbox>
      <div class="toolbar mt-4">
        <ElButton type="primary" :loading="saving" @click="() => void savePosition()">
          {{ saving ? '保存中…' : '保存职位' }}
        </ElButton>
        <ElButton @click="form = null">取消</ElButton>
      </div>
    </div>

    <!-- 各职位招录情况 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">各职位招录情况</h3>
      <p v-if="positions.length === 0" class="text-sm text-g-500 mt-2">暂无职位，先新增一个。</p>
      <div v-else class="list">
        <div v-for="p in positions" :key="p.id" class="list-row">
          <span class="list-main">
            <b>{{ p.title }}</b>（{{ p.department }}）· {{ salaryText(p) }} · 名额 {{ p.quota }} ·
            已招 {{ occupiedOf(p) }}<template v-if="(p.holder_names ?? []).length > 0">（通过 {{ p.approved_count }} + 任职 {{ p.holder_names.length }}）</template> ·
            待审 {{ p.pending_count }} · 收到 {{ p.total_count }} 份 · 通过率 {{ passRate(p) }}
            <template v-if="(p.holder_names ?? []).length > 0">
              · 任职：
              <span v-for="name in p.holder_names" :key="name" class="holder-chip">
                {{ name }}
                <ElButton
                  type="danger"
                  size="small"
                  text
                  :loading="dismissBusyKey === `p:${p.id}:${name}`"
                  :disabled="dismissBusyKey !== null"
                  :aria-label="`开除${name}`"
                  @click="() => void dismissEmployee(p.id, name, p.title)"
                >
                  开除
                </ElButton>
              </span>
            </template>
            <template v-if="p.is_open">{{ remainingOf(p) === 0 ? ' · 已满' : ` · 还剩 ${remainingOf(p)}` }}</template>
            <template v-else> · 已关闭</template>
          </span>
          <ElButton size="small" @click="openEditPosition(p)">编辑</ElButton>
        </div>
      </div>
    </div>

    <!-- 新增岗位申请 -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">新增岗位申请</h3>
      <p class="text-xs text-g-500 mt-1">
        访客在招聘页“申请新增岗位”提交的都在这里审核。通过后自动在职位列表里新增该职位（名额 1 人，开放招聘）；
        驳回只记在后台，不通知申请人。
      </p>
      <div class="toolbar mt-4">
        <ElSelect v-model="requestFilter" size="small" style="width: 150px" aria-label="新增岗位申请状态">
          <ElOption label="全部状态" value="all" />
          <ElOption label="待审核" value="pending" />
          <ElOption label="已通过" value="approved" />
          <ElOption label="未通过" value="rejected" />
        </ElSelect>
      </div>
      <p v-if="requests.length === 0" class="text-sm text-g-500 mt-2">没有符合条件的申请。</p>
      <div v-else class="list">
        <div v-for="req in requests" :key="req.id" class="list-row-col">
          <div class="flex-cb">
            <span class="text-sm"><b>{{ req.title }}</b> · {{ req.department }} · {{ salaryText(req) }} · {{ req.qq_email }}</span>
            <ElTag :type="req.status === 'approved' ? 'success' : req.status === 'rejected' ? 'info' : 'warning'">
              {{ POSITION_REQUEST_STATUS_LABEL[req.status] }}{{ req.reviewed_at ? ` · ${fmtDate(req.reviewed_at)}` : '' }}
            </ElTag>
          </div>
          <p v-if="req.description" class="text-xs text-g-500 mt-1">岗位描述：{{ req.description }}</p>
          <p v-if="req.admin_note" class="text-xs text-g-500 mt-1">备注：{{ req.admin_note }}</p>
          <p class="text-xs text-g-500 mt-1">
            申请于 {{ fmtDate(req.created_at) }}
            <template v-if="req.status === 'approved' && req.created_position_id !== null">
              · 已加上：<a :href="`https://qianzhi.pw/#/jobs/${req.created_position_id}`" target="_blank" rel="noreferrer">在前台查看这个职位</a>
            </template>
          </p>
          <div v-if="req.status === 'pending'" class="toolbar mt-2">
            <ElButton type="primary" size="small" :loading="requestBusyId === req.id" @click="() => void reviewRequest(req, 'approved')">
              {{ requestBusyId === req.id ? '处理中…' : '通过并新增职位' }}
            </ElButton>
            <ElButton type="danger" size="small" :disabled="requestBusyId === req.id" @click="() => void reviewRequest(req, 'rejected')">
              驳回
            </ElButton>
          </div>
        </div>
      </div>
    </div>

    <!-- 招聘看板：atomic-crm 的 Kanban 分列思路，只借分列与卡片字段；数据与审核仍走本站 recruit 表与邮件通道 -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <h3 class="text-base font-bold">招聘看板</h3>
        <ElButton size="small" @click="kanbanOpen = !kanbanOpen">{{ kanbanOpen ? '收起看板' : '展开看板' }}</ElButton>
      </div>
      <template v-if="kanbanOpen">
        <p class="text-xs text-g-500 mt-1">
          每职位一条流水线：从收到简历到录用。卡片显示当前岗位、停留时长与下次面试；
          待审核的卡片可直接通过或驳回（与下方列表同一审核流程，通过后照常发录用邮件）。
        </p>
        <div v-if="pipelineByPosition.length > 0" class="mt-2">
          <div v-for="row in pipelineByPosition" :key="row.position.id" class="pipeline-row">
            <strong>{{ row.position.title }}</strong>
            <span class="text-xs text-g-500">收到简历 {{ row.counts.pending }} · 已约面试 {{ row.counts.interview }} · 已录用 {{ row.counts.approved }} · 未通过 {{ row.counts.rejected }} · 已离职 {{ row.counts.dismissed }}</span>
          </div>
        </div>
        <div class="kanban">
          <div v-for="stage in KANBAN_STAGES" :key="stage.id" class="kanban-col">
            <h4>{{ stage.label }}<span class="kanban-count">{{ kanbanByStage[stage.id].length }}</span></h4>
            <p v-if="kanbanByStage[stage.id].length === 0" class="text-xs text-g-500">暂无</p>
            <div v-for="app in kanbanByStage[stage.id]" :key="app.id" class="kanban-card">
              <div class="kanban-name">{{ app.name }}</div>
              <div class="text-xs text-g-500">{{ app.position_title }} · 停留 {{ dwellDays(app.created_at) }} 天</div>
              <div class="text-xs text-g-500">{{ app.interview_at ? `下次面试：${fmtDateTime(app.interview_at)}` : '未安排面试' }}</div>
              <div class="text-xs text-g-500">{{ app.qq_email }}</div>
              <div v-if="app.status === 'pending'" class="toolbar mt-2">
                <ElButton type="primary" size="small" :loading="busyId === app.id" @click="() => void reviewApplication(app, 'approved')">
                  {{ busyId === app.id ? '处理中…' : '通过' }}
                </ElButton>
                <ElButton type="danger" size="small" :disabled="busyId === app.id" @click="() => void reviewApplication(app, 'rejected')">
                  驳回
                </ElButton>
              </div>
              <div v-if="app.status === 'approved'" class="toolbar mt-2">
                <ElButton
                  type="danger"
                  size="small"
                  :loading="dismissBusyKey === `p:${app.position_id}:${app.name}`"
                  :disabled="dismissBusyKey !== null"
                  @click="() => void dismissEmployee(app.position_id, app.name, app.position_title)"
                >
                  {{ dismissBusyKey === `p:${app.position_id}:${app.name}` ? '处理中…' : '开除' }}
                </ElButton>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- 应聘申请 -->
    <div class="art-card deai-card p-4">
      <h3 class="text-base font-bold">应聘申请</h3>
      <div class="toolbar mt-4">
        <ElSelect v-model="positionFilter" size="small" style="width: 180px" aria-label="按职位筛选">
          <ElOption label="全部职位" value="all" />
          <ElOption v-for="p in positions" :key="p.id" :label="`${p.title}（${p.department}）`" :value="String(p.id)" />
        </ElSelect>
        <ElSelect v-model="statusFilter" size="small" style="width: 130px" aria-label="按状态筛选">
          <ElOption label="全部状态" value="all" />
          <ElOption label="待审核" value="pending" />
          <ElOption label="已通过" value="approved" />
          <ElOption label="未通过" value="rejected" />
          <ElOption label="已离职" value="dismissed" />
        </ElSelect>
        <ElButton size="small" :aria-pressed="appSortNewest" title="切换申请列表按提交时间的排序" @click="appSortNewest = !appSortNewest">
          提交时间 <ArtSvgIcon :icon="appSortNewest ? 'ri:arrow-down-line' : 'ri:arrow-up-line'" class="deai-inline-icon" /> {{ appSortNewest ? '新在前' : '旧在前' }}
        </ElButton>
        <!-- wo55-338：导出当前筛选后的已加载申请为 CSV（不含简历附件）。 -->
        <ElButton size="small" :disabled="!visibleApplications.length" title="导出当前筛选后的申请为 CSV（不含简历附件）" @click="exportVisibleApplicationsCsv">
          导出申请 CSV
        </ElButton>
        <ElInput
          v-model="appSearch"
          size="small"
          style="flex: 1 1 200px; min-width: 180px"
          placeholder="按姓名或 QQ 邮箱搜索"
          aria-label="按姓名或 QQ 邮箱搜索申请"
          clearable
        />
      </div>
      <div class="chip-row" role="group" aria-label="按职位筛选">
        <span class="text-xs text-g-500">按职位筛选：</span>
        <ElButton size="small" :type="chipPosition === 'all' ? 'primary' : 'default'" @click="chipPosition = 'all'">
          全部职位（{{ applications.length }}）
        </ElButton>
        <ElButton
          v-for="[title, count] in chipPositionCounts"
          :key="title"
          size="small"
          :type="chipPosition === title ? 'primary' : 'default'"
          @click="chipPosition = title"
        >
          {{ title }}（{{ count }}）
        </ElButton>
      </div>
      <ElCheckbox v-model="interviewOnly" class="mt-2">只看已安排面试（{{ interviewCount }} 份）</ElCheckbox>
      <div v-if="duplicateSummary.length > 0" class="callout mt-2">
        <span>
          发现重复投递：{{ duplicateSummary.map((d) => `${d.email}（${d.positionCount} 个职位、共 ${d.total} 份）`).join('；') }}。
        </span>
        <ElCheckbox v-model="dupOnly" class="ml-2">只看重复项（{{ duplicateTotal }} 份）</ElCheckbox>
      </div>
      <ElCheckbox
        v-if="pendingVisible.length > 0"
        :model-value="pendingVisible.length > 0 && pendingVisible.every((a) => selectedIds.includes(a.id))"
        class="mt-2"
        @change="toggleSelectAllPending"
      >
        全选待审核（{{ pendingVisible.length }} 份）
      </ElCheckbox>
      <div v-if="selectedIds.length > 0" class="callout mt-2">
        <span>已选 <b>{{ selectedIds.length }}</b> 份</span>
        <ElButton type="primary" size="small" :loading="batchBusy" @click="() => void batchReview('approved')">
          {{ batchBusy ? '处理中…' : '批量通过' }}
        </ElButton>
        <ElButton type="danger" size="small" :disabled="batchBusy" @click="() => void batchReview('rejected')">批量驳回</ElButton>
        <ElButton size="small" @click="selectedIds = []">取消选择</ElButton>
      </div>

      <p v-if="applications.length === 0" class="text-sm text-g-500 mt-4">没有符合条件的申请。</p>
      <p v-else-if="visibleApplications.length === 0" class="text-sm text-g-500 mt-4">没有符合搜索或筛选条件的申请。</p>
      <div v-else class="list">
        <div v-for="app in visibleApplications" :key="app.id" class="list-row-col">
          <div class="flex-cb">
            <span class="text-sm">
              <ElCheckbox
                v-if="app.status === 'pending'"
                :model-value="selectedIds.includes(app.id)"
                :aria-label="`选择${app.name}的申请`"
                @change="() => toggleSelect(app.id)"
              />
              <b>{{ app.name }}</b> · {{ app.position_title }} · {{ app.qq_email }}<template v-if="app.phone"> · {{ app.phone }}</template>
            </span>
            <ElTag :type="app.status === 'approved' ? 'success' : (app.status === 'rejected' || app.status === 'dismissed') ? 'info' : 'warning'">
              {{ STATUS_LABEL[app.status] }}{{ app.reviewed_at ? ` · ${fmtDate(app.reviewed_at)}` : '' }}{{ app.email_status === 'sent' ? ' · 邮件已发' : app.email_status === 'failed' ? ' · 邮件发送失败' : '' }}
            </ElTag>
          </div>
          <p v-if="app.intro" class="text-xs text-g-500 mt-1">自我介绍：{{ app.intro }}</p>
          <p v-if="app.experience" class="text-xs text-g-500 mt-1">工作经历：{{ app.experience }}</p>
          <p v-if="app.admin_note" class="text-xs text-g-500 mt-1">备注：{{ app.admin_note }}</p>
          <p class="text-xs text-g-500 mt-1">申请于 {{ fmtDate(app.created_at) }}</p>
          <p v-if="app.status === 'approved'" class="text-xs text-g-500 mt-1">
            <template v-if="app.interview_at">面试时间：{{ fmtDateTime(app.interview_at) }}<template v-if="app.interview_note">（{{ app.interview_note }}）</template></template>
            <template v-else>尚未安排面试。</template>
          </p>
          <div v-if="app.status === 'pending' || app.status === 'approved'" class="mt-2">
            <ElButton size="small" @click="toggleInterviewEditor(app)">
              {{ app.status === 'approved'
                ? (interviewOpen[app.id] ? '收起面试设置' : '修改面试时间')
                : (interviewOpen[app.id] ? '收起面试设置' : '设置面试时间（通过时一并保存）') }}
            </ElButton>
            <div v-if="interviewOpen[app.id]" class="interview-editor">
              <div class="field">
                <label>面试时间</label>
                <input
                  :value="interviewDrafts[app.id]?.at ?? toDateTimeLocal(app.interview_at)"
                  type="datetime-local"
                  class="dt-input"
                  aria-label="面试时间"
                  @input="setInterviewDraft(app.id, { at: ($event.target as HTMLInputElement).value })"
                />
              </div>
              <div class="field">
                <label>面试说明（可选）</label>
                <ElInput
                  :model-value="interviewDrafts[app.id]?.note ?? app.interview_note ?? ''"
                  :maxlength="500"
                  placeholder="例如：带身份证到公司前台"
                  @update:model-value="(v: string) => setInterviewDraft(app.id, { note: v })"
                />
              </div>
              <div v-if="app.status === 'approved'" class="toolbar">
                <ElButton type="primary" size="small" :loading="interviewBusyId === app.id" @click="() => void saveInterview(app)">
                  {{ interviewBusyId === app.id ? '保存中…' : '保存面试时间' }}
                </ElButton>
                <ElButton v-if="app.interview_at" type="danger" size="small" :disabled="interviewBusyId === app.id" @click="() => void clearInterview(app)">
                  清除面试时间
                </ElButton>
              </div>
              <p v-if="app.status === 'pending'" class="text-xs text-g-500">面试时间会在点“通过”时一并保存，并写进录用通知邮件里。</p>
            </div>
          </div>
          <div class="toolbar mt-2">
            <template v-if="app.status === 'pending'">
              <ElButton type="primary" size="small" :loading="busyId === app.id" @click="() => void reviewApplication(app, 'approved')">
                {{ busyId === app.id ? '处理中…' : '通过并发送录用邮件' }}
              </ElButton>
              <ElButton type="danger" size="small" :disabled="busyId === app.id" @click="() => void reviewApplication(app, 'rejected')">
                驳回
              </ElButton>
            </template>
            <ElButton
              v-if="app.status === 'approved' && app.email_status !== 'sent'"
              size="small"
              :loading="mailBusyId === app.id"
              @click="() => void sendMail(app)"
            >
              {{ mailBusyId === app.id ? '发送中…' : '重发录用邮件' }}
            </ElButton>
            <ElButton
              v-if="app.status === 'rejected' && app.email_status !== 'sent'"
              size="small"
              :loading="mailBusyId === app.id"
              @click="() => void sendMail(app)"
            >
              {{ mailBusyId === app.id ? '发送中…' : '发送婉拒邮件' }}
            </ElButton>
            <ElButton
              v-if="app.status === 'approved'"
              type="danger"
              size="small"
              :loading="dismissBusyKey === `p:${app.position_id}:${app.name}`"
              :disabled="dismissBusyKey !== null"
              @click="() => void dismissEmployee(app.position_id, app.name, app.position_title)"
            >
              {{ dismissBusyKey === `p:${app.position_id}:${app.name}` ? '处理中…' : '开除' }}
            </ElButton>
            <ElButton
              v-if="app.status === 'dismissed' && app.email_status !== 'sent'"
              size="small"
              :loading="mailBusyId === app.id"
              @click="() => void sendMail(app)"
            >
              {{ mailBusyId === app.id ? '发送中…' : '重发离职邮件' }}
            </ElButton>
          </div>
        </div>
      </div>
    </div>

    <!-- 工单 #55 第 8 批（473~480）：招聘申请 Excel 导入弹窗 -->
    <ExcelImportDialog
      v-model="recruitImportOpen"
      kind="recruit_application"
      :event-id="null"
      event-title=""
      @imported="() => void load()"
    />
    </template>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { useRouter } from 'vue-router'
  import { RoutesAlias } from '@/router/routesAlias'
  import { buildExcelImportTemplate, getExcelImportSpec } from '@/utils/excelImport'
  import ExcelImportDialog from '../ExcelImportDialog.vue'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 招聘管理（瑞氏集团）：口径与旧站 AdminRecruit.tsx + src/lib/recruit.ts
   * （live main 85c99c813719ff9499abe109ed041d01b9aae45b）一致。
   * 全部数据走真实 RPC / Edge Function，不编造演示数据：
   * - 统计 admin_recruit_stats；职位 admin_list_recruit_positions；
   *   申请 admin_list_recruit_applications（p_limit 100）；
   *   新增岗位申请 admin_list_recruit_position_requests；
   *   关闭时间 public_recruit_close_at / admin_set_recruit_close_at。
   * - 写操作：admin_upsert_recruit_position、admin_review_recruit_application、
   *   admin_review_recruit_applications_batch、admin_set_recruit_interview、
   *   admin_review_recruit_position_request、admin_dismiss_employee；邮件走 Edge Function recruit-notify。
   * - 关键口径：名额已占 = 已通过申请数 + 任职人数（holder_names）；
   *   QQ 头像验证在应聘提交侧由服务端 recruit-apply 做（没头像直接拒绝），
   *   本页不重复校验；通过后发录用邮件、驳回不自动发信（可手动发婉拒邮件）；
   *   开除后把人移出职位、已通过申请改成“已离职”留档，并发离职通知邮件；
   *   有人应聘 / 申请加岗只汇报，绝不自动通过 / 驳回。
   * 权限：旧站 TABS_ALL 第三列 true，仅超管（Admin.tsx:96）；路由 roles 由协调员接线。
   */

  interface RecruitPositionAdmin {
    id: number
    created_at: string
    title: string
    department: string
    quota: number
    salary_min: number | null
    salary_max: number | null
    description: string
    requirements: string
    is_open: boolean
    sort_order: number
    holder_names: string[]
    approved_count: number
    pending_count: number
    total_count: number
  }

  interface RecruitApplication {
    id: number
    created_at: string
    position_id: number
    position_title: string
    name: string
    qq_email: string
    phone: string
    intro: string
    experience: string
    status: 'pending' | 'approved' | 'rejected' | 'dismissed'
    admin_note: string
    reviewed_at: string | null
    email_sent_at: string | null
    email_status: string
    interview_at: string | null
    interview_note: string
  }

  interface RecruitPositionRequest {
    id: number
    created_at: string
    title: string
    department: string
    salary_min: number | null
    salary_max: number | null
    description: string
    qq_email: string
    status: 'pending' | 'approved' | 'rejected'
    admin_note: string
    reviewed_at: string | null
    created_position_id: number | null
  }

  interface RecruitStats {
    total_positions: number
    open_positions: number
    total_applications: number
    pending: number
    approved: number
    rejected: number
  }

  interface PositionForm {
    id: number | null
    title: string
    department: string
    quota: string
    salaryMin: string
    salaryMax: string
    description: string
    requirements: string
    isOpen: boolean
    sortOrder: string
    holders: string
  }

  interface InterviewDraft {
    at: string
    note: string
  }

  const EMPTY_FORM: PositionForm = {
    id: null, title: '', department: '', quota: '1',
    salaryMin: '', salaryMax: '', description: '', requirements: '',
    isOpen: true, sortOrder: '0', holders: ''
  }

  const STATUS_LABEL: Record<RecruitApplication['status'], string> = {
    pending: '待审核', approved: '已通过', rejected: '未通过', dismissed: '已离职'
  }

  const POSITION_REQUEST_STATUS_LABEL: Record<RecruitPositionRequest['status'], string> = {
    pending: '待审核', approved: '已通过', rejected: '未通过'
  }

  type KanbanStage = 'pending' | 'interview' | 'approved' | 'rejected' | 'dismissed'
  const KANBAN_STAGES: { id: KanbanStage; label: string }[] = [
    { id: 'pending', label: '收到简历' },
    { id: 'interview', label: '已约面试' },
    { id: 'approved', label: '已录用' },
    { id: 'rejected', label: '未通过' },
    { id: 'dismissed', label: '已离职' }
  ]

  // ---------- 纯函数（照搬旧站 recruit.ts / recruitHelpers.ts） ----------

  function salaryText(p: { salary_min: number | null; salary_max: number | null }): string {
    if (p.salary_min == null && p.salary_max == null) return '面议'
    if (p.salary_min != null && p.salary_max != null) return `${p.salary_min}–${p.salary_max}元/月`
    if (p.salary_min != null) return `${p.salary_min}元/月起`
    return `最高${p.salary_max}元/月`
  }

  function fmtDate(value: string | null | undefined): string {
    if (!value) return '—'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return '—'
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
  }

  function fmtDateTime(value: string | null | undefined): string {
    if (!value) return '—'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return '—'
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  function toDateTimeLocal(value: string | null): string {
    if (!value) return ''
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  /** 任职人输入切分：顿号、逗号、分号或空格隔开；去空、去重、保序。 */
  function parseHolderNames(text: string): string[] {
    const seen = new Set<string>()
    const out: string[] = []
    for (const part of text.split(/[、，,；;\s]+/)) {
      const name = part.trim()
      if (!name || seen.has(name)) continue
      seen.add(name)
      out.push(name)
    }
    return out
  }

  function formatHolderNames(names: string[] | null | undefined): string {
    return (names ?? []).join('、')
  }

  /** 已占名额 = 已通过申请数 + 任职人数。 */
  function occupiedOf(p: RecruitPositionAdmin): number {
    return (p.approved_count || 0) + (p.holder_names ?? []).length
  }

  function remainingOf(p: RecruitPositionAdmin): number {
    return Math.max(0, p.quota - occupiedOf(p))
  }

  function passRate(p: RecruitPositionAdmin): string {
    return p.total_count > 0 ? `${Math.round((p.approved_count / p.total_count) * 100)}%` : '—'
  }

  function stageOf(app: RecruitApplication): KanbanStage {
    if (app.status === 'approved') return 'approved'
    if (app.status === 'rejected') return 'rejected'
    if (app.status === 'dismissed') return 'dismissed'
    return app.interview_at ? 'interview' : 'pending'
  }

  function dwellDays(createdAt: string): number {
    const ms = Date.now() - new Date(createdAt).getTime()
    if (Number.isNaN(ms) || ms < 0) return 0
    return Math.floor(ms / 86400000)
  }

  function errMsg(e: unknown): string {
    return e instanceof Error ? e.message : '操作没成功，请稍后重试。'
  }

  function describeReviewError(message: string): string {
    if (message.includes('position full')) return '这个职位已经招满了，无法再通过。'
    if (message.includes('already reviewed')) return '这条申请已经审核过了。'
    if (message.includes('forbidden')) return '需要超级管理员权限。'
    return '审核失败，请稍后重试。'
  }

  function describeDismissError(message: string): string {
    if (message.includes('position not found')) return '这个职位不存在，可能已被删除。'
    if (message.includes('employee not found')) return '这个人不在该职位上，可能已被开除。'
    if (message.includes('bad name')) return '名字不对。'
    if (message.includes('bad reason')) return '开除原因不能超过 500 字。'
    if (message.includes('forbidden')) return '需要超级管理员权限。'
    return '开除失败，请稍后重试。'
  }

  function describeBatchReviewError(message: string): string {
    if (message.includes('forbidden')) return '需要超级管理员权限。'
    if (message.includes('bad ids')) return '请选择要审核的申请。'
    if (message.includes('bad status')) return '审核状态不正确。'
    return '批量审核失败，请稍后重试。'
  }

  // ---------- 状态 ----------

  const stats = ref<RecruitStats | null>(null)
  const positions = ref<RecruitPositionAdmin[]>([])
  const applications = ref<RecruitApplication[]>([])
  const requests = ref<RecruitPositionRequest[]>([])
  // 工单 #55 第 8 批（478/480）：招聘申请 Excel 导入；仅超管可见，
  // my_role() 对未完成二级 PIN 的超管返回 member，同样置灰（后端再校验一次）。
  const canExcelImport = ref(false)
  // 未完成二级 PIN：my_role() 返回 member，服务端各招聘 RPC 只回空数据；
  // 此时不渲染“暂无职位”这类空列表，改在页顶提示先验证。
  const needsPin = ref(false)
  const router = useRouter()
  const recruitImportOpen = ref(false)
  const templateBusy = ref(false)
  const positionFilter = ref('all')
  const statusFilter = ref('all')
  const requestFilter = ref('all')
  const appSearch = ref('')
  const dupOnly = ref(false)
  const appSortNewest = ref(true)
  const chipPosition = ref('all')
  const interviewOnly = ref(false)
  const loading = ref(true)
  const loadErr = ref('')
  const msg = ref('')
  const busyId = ref<number | null>(null)
  const mailBusyId = ref<number | null>(null)
  const dismissBusyKey = ref<string | null>(null)
  const batchBusy = ref(false)
  const selectedIds = ref<number[]>([])
  const interviewDrafts = ref<Record<number, InterviewDraft>>({})
  const interviewOpen = ref<Record<number, boolean>>({})
  const interviewBusyId = ref<number | null>(null)
  const closeAt = ref<string | null>(null)
  const closeDraft = ref('')
  const closeBusy = ref(false)
  const form = ref<PositionForm | null>(null)
  const saving = ref(false)
  const requestBusyId = ref<number | null>(null)
  const kanbanOpen = ref(true)

  const isClosed = computed(() => {
    if (!closeAt.value) return false
    const d = new Date(closeAt.value)
    return !Number.isNaN(d.getTime()) && Date.now() >= d.getTime()
  })

  const fullPositions = computed(() =>
    positions.value.filter((p) => p.is_open && occupiedOf(p) >= p.quota)
  )

  const kanbanByStage = computed(() => {
    const out: Record<KanbanStage, RecruitApplication[]> = { pending: [], interview: [], approved: [], rejected: [], dismissed: [] }
    applications.value.forEach((app) => { out[stageOf(app)].push(app) })
    return out
  })

  const pipelineByPosition = computed(() => positions.value.map((p) => {
    const list = applications.value.filter((a) => a.position_title === p.title)
    return {
      position: p,
      counts: {
        pending: list.filter((a) => stageOf(a) === 'pending').length,
        interview: list.filter((a) => stageOf(a) === 'interview').length,
        approved: list.filter((a) => stageOf(a) === 'approved').length,
        rejected: list.filter((a) => stageOf(a) === 'rejected').length,
        dismissed: list.filter((a) => a.status === 'dismissed').length
      }
    }
  }))

  const duplicateKeys = computed(() => {
    const counts = new Map<string, number>()
    applications.value.forEach((a) => {
      const key = `${a.qq_email.trim().toLowerCase()}|${a.position_id}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    })
    return new Set([...counts.entries()].filter(([, n]) => n >= 2).map(([k]) => k))
  })

  const duplicateSummary = computed(() => {
    const byEmail = new Map<string, { positions: Set<number>; total: number }>()
    applications.value.forEach((a) => {
      const key = `${a.qq_email.trim().toLowerCase()}|${a.position_id}`
      if (!duplicateKeys.value.has(key)) return
      const entry = byEmail.get(a.qq_email) ?? { positions: new Set<number>(), total: 0 }
      entry.positions.add(a.position_id)
      entry.total += 1
      byEmail.set(a.qq_email, entry)
    })
    return [...byEmail.entries()].map(([email, v]) => ({ email, positionCount: v.positions.size, total: v.total }))
  })

  const duplicateTotal = computed(() =>
    applications.value.filter((a) => duplicateKeys.value.has(`${a.qq_email.trim().toLowerCase()}|${a.position_id}`)).length
  )

  const visibleApplications = computed(() => {
    const q = appSearch.value.trim().toLowerCase()
    const list = applications.value.filter((a) => {
      if (q && !a.name.toLowerCase().includes(q) && !a.qq_email.toLowerCase().includes(q)) return false
      if (dupOnly.value && !duplicateKeys.value.has(`${a.qq_email.trim().toLowerCase()}|${a.position_id}`)) return false
      if (chipPosition.value !== 'all' && (a.position_title?.trim() ? a.position_title : '未注明职位') !== chipPosition.value) return false
      if (interviewOnly.value && stageOf(a) !== 'interview') return false
      return true
    })
    return [...list].sort((a, b) => {
      const ta = new Date(a.created_at).getTime()
      const tb = new Date(b.created_at).getTime()
      return appSortNewest.value ? tb - ta : ta - tb
    })
  })

  const interviewCount = computed(() =>
    applications.value.filter((a) => stageOf(a) === 'interview').length
  )

  const chipPositionCounts = computed(() => {
    const counts = new Map<string, number>()
    applications.value.forEach((a) => {
      const title = a.position_title?.trim() ? a.position_title : '未注明职位'
      counts.set(title, (counts.get(title) ?? 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  })

  const pendingVisible = computed(() => visibleApplications.value.filter((a) => a.status === 'pending'))

  // ---------- 加载 ----------

  async function load(): Promise<void> {
    // 没过二级 PIN 时服务端只回空数据，不发请求、不渲染空列表，等提示横幅处理。
    if (needsPin.value) {
      loading.value = false
      return
    }
    loading.value = true
    try {
      const [statRes, posRes, appRes, reqRes] = await Promise.all([
        supabase.rpc('admin_recruit_stats'),
        supabase.rpc('admin_list_recruit_positions'),
        supabase.rpc('admin_list_recruit_applications', {
          p_position_id: positionFilter.value === 'all' ? null : Number(positionFilter.value),
          p_status: statusFilter.value === 'all' ? null : statusFilter.value,
          p_limit: 100
        }),
        supabase.rpc('admin_list_recruit_position_requests', {
          p_status: requestFilter.value === 'all' ? null : requestFilter.value
        })
      ])
      if (statRes.error) throw new Error(statRes.error.message)
      if (posRes.error) throw new Error(posRes.error.message)
      if (appRes.error) throw new Error(appRes.error.message)
      if (reqRes.error) throw new Error(reqRes.error.message)
      const statRow = Array.isArray(statRes.data) ? statRes.data[0] : statRes.data
      stats.value = (statRow ?? null) as RecruitStats | null
      positions.value = (posRes.data ?? []) as RecruitPositionAdmin[]
      applications.value = (appRes.data ?? []) as RecruitApplication[]
      requests.value = (reqRes.data ?? []) as RecruitPositionRequest[]
      // 关闭时间读不到也不影响列表，按未设置处理。
      const { data: closeData } = await supabase.rpc('public_recruit_close_at')
      closeAt.value = (closeData ?? null) as string | null
      closeDraft.value = toDateTimeLocal(closeAt.value)
      loadErr.value = ''
    } catch (e) {
      loadErr.value = '读取失败：' + errMsg(e)
    } finally {
      loading.value = false
    }
  }

  // ---------- 邮件 ----------

  async function sendRecruitEmail(applicationId: number, kind: 'offer' | 'rejection' | 'dismissal'): Promise<{ ok: boolean; error?: string }> {
    const { data, error } = await supabase.functions.invoke('recruit-notify', {
      body: { applicationId, kind }
    })
    if (error) return { ok: false, error: error.message }
    if (data && typeof data === 'object' && 'error' in data) {
      return { ok: false, error: String((data as { error: unknown }).error) }
    }
    return { ok: true }
  }

  // ---------- 职位表单 ----------

  function openNewPosition(): void {
    msg.value = ''
    form.value = { ...EMPTY_FORM }
  }

  function openEditPosition(p: RecruitPositionAdmin): void {
    msg.value = ''
    form.value = {
      id: p.id,
      title: p.title,
      department: p.department,
      quota: String(p.quota),
      salaryMin: p.salary_min == null ? '' : String(p.salary_min),
      salaryMax: p.salary_max == null ? '' : String(p.salary_max),
      description: p.description,
      requirements: p.requirements,
      isOpen: p.is_open,
      sortOrder: String(p.sort_order),
      holders: formatHolderNames(p.holder_names)
    }
  }

  async function savePosition(): Promise<void> {
    if (!form.value || saving.value) return
    const f = form.value
    const quota = Number(f.quota)
    const salaryMin = f.salaryMin.trim() === '' ? null : Number(f.salaryMin)
    const salaryMax = f.salaryMax.trim() === '' ? null : Number(f.salaryMax)
    if (!f.title.trim()) { msg.value = '请填写职位名称。'; return }
    if (!f.department.trim()) { msg.value = '请填写部门。'; return }
    if (!Number.isInteger(quota) || quota < 0 || quota > 100) { msg.value = '名额必须是 0–100 的整数。'; return }
    if (salaryMin !== null && (!Number.isInteger(salaryMin) || salaryMin < 0)) { msg.value = '薪资下限格式不对。'; return }
    if (salaryMax !== null && (!Number.isInteger(salaryMax) || salaryMax < 0)) { msg.value = '薪资上限格式不对。'; return }
    if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) { msg.value = '薪资下限不能大于上限。'; return }
    const holderNames = parseHolderNames(f.holders)
    if (holderNames.some((n) => n.length > 20)) { msg.value = '任职人名字不能超过 20 个字。'; return }
    saving.value = true
    try {
      const { data, error } = await supabase.rpc('admin_upsert_recruit_position', {
        p_id: f.id,
        p_title: f.title.trim(),
        p_department: f.department.trim(),
        p_quota: quota,
        p_salary_min: salaryMin,
        p_salary_max: salaryMax,
        p_description: f.description.trim(),
        p_requirements: f.requirements.trim(),
        p_is_open: f.isOpen,
        p_sort_order: Number(f.sortOrder) || 0,
        p_holder_names: holderNames
      })
      if (error) {
        const m = error.message
        msg.value = m.includes('bad holders')
          ? '任职人名字不对：每人 20 字以内，多个名字用顿号隔开。'
          : m.includes('forbidden') ? '需要超级管理员权限。' : '保存失败：' + (m || '请稍后重试。')
        return
      }
      await logAdminAction('recruit_position_save', { position_id: data, title: f.title.trim(), quota })
      msg.value = f.id === null ? '职位已新增。' : '职位已保存。'
      ElMessage.success(msg.value)
      form.value = null
      await load()
    } catch (e) {
      msg.value = errMsg(e)
    } finally {
      saving.value = false
    }
  }

  // ---------- 关闭时间 ----------

  async function saveCloseAt(): Promise<void> {
    if (closeBusy.value) return
    if (!closeDraft.value) { msg.value = '请先选择关闭时间。'; return }
    const at = new Date(closeDraft.value)
    if (Number.isNaN(at.getTime())) { msg.value = '关闭时间格式不对，请重新选择。'; return }
    closeBusy.value = true
    try {
      const { data, error } = await supabase.rpc('admin_set_recruit_close_at', { p_close_at: at.toISOString() })
      if (error) throw new Error(error.message)
      const saved = (data ?? null) as string | null
      await logAdminAction('recruit_close_at', { close_at: saved })
      closeAt.value = saved
      closeDraft.value = toDateTimeLocal(saved)
      msg.value = `关闭时间已保存：${fmtDateTime(saved)}（北京时间）。到了时间，招聘板块自动关闭，不再接受新申请。`
      ElMessage.success(msg.value)
    } catch (e) {
      msg.value = e instanceof Error && e.message.includes('forbidden') ? '需要超级管理员权限。' : '保存关闭时间失败，请稍后重试。'
    } finally {
      closeBusy.value = false
    }
  }

  async function clearCloseAt(): Promise<void> {
    if (closeBusy.value) return
    try {
      await ElMessageBox.confirm('清除关闭时间，重新开放招聘？', '确认', { confirmButtonText: '重新开放', cancelButtonText: '取消', type: 'warning' })
    } catch {
      return
    }
    closeBusy.value = true
    try {
      const { error } = await supabase.rpc('admin_set_recruit_close_at', { p_close_at: null })
      if (error) throw new Error(error.message)
      await logAdminAction('recruit_close_at', { close_at: null })
      closeAt.value = null
      closeDraft.value = ''
      msg.value = '关闭时间已清除，招聘已重新开放。'
      ElMessage.success(msg.value)
    } catch (e) {
      msg.value = e instanceof Error && e.message.includes('forbidden') ? '需要超级管理员权限。' : '保存关闭时间失败，请稍后重试。'
    } finally {
      closeBusy.value = false
    }
  }

  // ---------- 面试 ----------

  function toggleInterviewEditor(app: RecruitApplication): void {
    if (!interviewDrafts.value[app.id]) {
      interviewDrafts.value = {
        ...interviewDrafts.value,
        [app.id]: { at: toDateTimeLocal(app.interview_at), note: app.interview_note ?? '' }
      }
    }
    interviewOpen.value = { ...interviewOpen.value, [app.id]: !(interviewOpen.value[app.id] ?? false) }
  }

  function setInterviewDraft(id: number, patch: Partial<InterviewDraft>): void {
    interviewDrafts.value = {
      ...interviewDrafts.value,
      [id]: { ...(interviewDrafts.value[id] ?? { at: '', note: '' }), ...patch }
    }
  }

  async function saveInterview(app: RecruitApplication, override?: InterviewDraft): Promise<void> {
    const draft = override ?? interviewDrafts.value[app.id]
    if (!draft || interviewBusyId.value !== null) return
    interviewBusyId.value = app.id
    try {
      const at = draft.at ? new Date(draft.at).toISOString() : null
      const { error } = await supabase.rpc('admin_set_recruit_interview', {
        p_id: app.id,
        p_interview_at: at,
        p_interview_note: draft.note.trim()
      })
      if (error) {
        const m = error.message
        msg.value = m.includes('not approved') ? '只有已通过的申请才能安排面试。' : m.includes('forbidden') ? '需要超级管理员权限。' : '保存面试时间失败，请稍后重试。'
        return
      }
      await logAdminAction('recruit_interview', { application_id: app.id, name: app.name, interview_at: at })
      msg.value = at ? '面试时间已保存。如需把面试时间发给对方，可点“重发录用邮件”。' : '面试时间已清除。'
      ElMessage.success(msg.value)
      interviewOpen.value = { ...interviewOpen.value, [app.id]: false }
      await load()
    } catch (e) {
      msg.value = errMsg(e)
    } finally {
      interviewBusyId.value = null
    }
  }

  async function clearInterview(app: RecruitApplication): Promise<void> {
    const cleared: InterviewDraft = { at: '', note: '' }
    setInterviewDraft(app.id, cleared)
    await saveInterview(app, cleared)
  }

  // ---------- 审核申请 ----------

  async function reviewApplication(app: RecruitApplication, status: 'approved' | 'rejected'): Promise<void> {
    if (busyId.value !== null) return
    let note = ''
    const draft = interviewDrafts.value[app.id]
    const interviewAt = status === 'approved' && draft?.at ? new Date(draft.at).toISOString() : null
    const interviewNote = status === 'approved' ? (draft?.note ?? '').trim() : ''
    if (status === 'approved') {
      try {
        await ElMessageBox.confirm(
          `通过「${app.name}」应聘「${app.position_title}」？\n通过后会发录用通知邮件到 ${app.qq_email}。` +
          (interviewAt ? `\n面试时间：${fmtDateTime(interviewAt)}${interviewNote ? `（${interviewNote}）` : ''}，也会写进录用通知里。` : ''),
          '确认通过',
          { confirmButtonText: '通过并发送邮件', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    } else {
      try {
        const { value } = await ElMessageBox.prompt('驳回备注（可选，只记在后台，不会发给应聘者）', '确认驳回', {
          inputPlaceholder: '例如：经验与岗位要求不符',
          confirmButtonText: '确认驳回',
          cancelButtonText: '取消'
        })
        note = (value ?? '').trim()
      } catch {
        return
      }
    }
    busyId.value = app.id
    msg.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_review_recruit_application', {
        p_id: app.id,
        p_status: status,
        p_note: note,
        p_interview_at: interviewAt,
        p_interview_note: interviewNote
      })
      if (error) {
        msg.value = describeReviewError(error.message)
        return
      }
      const row = (Array.isArray(data) ? data[0] : data) as { position_title: string; name: string } | null
      await logAdminAction('recruit_review', {
        application_id: app.id, position: row?.position_title ?? app.position_title, name: row?.name ?? app.name, status
      })
      if (status === 'approved') {
        const sent = await sendRecruitEmail(app.id, 'offer')
        msg.value = sent.ok
          ? `已通过「${app.name}」的申请，录用通知邮件已发到 ${app.qq_email}。`
          : `已通过「${app.name}」的申请，但录用邮件发送失败（${sent.error ?? '请稍后重试'}），可在列表里点“重发录用邮件”。`
      } else {
        msg.value = `已驳回「${app.name}」的申请。如需通知对方，可在列表里点“发送婉拒邮件”。`
      }
      ElMessage.success(msg.value)
      await load()
    } catch (e) {
      msg.value = describeReviewError(e instanceof Error ? e.message : '')
    } finally {
      busyId.value = null
    }
  }

  async function batchReview(status: 'approved' | 'rejected'): Promise<void> {
    if (batchBusy.value || selectedIds.value.length === 0) return
    let note = ''
    if (status === 'approved') {
      try {
        await ElMessageBox.confirm(
          `通过选中的 ${selectedIds.value.length} 份申请？\n通过后会逐份发送录用通知邮件。名额满了的职位会自动跳过，不会超员。`,
          '批量通过',
          { confirmButtonText: '批量通过', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    } else {
      try {
        const { value } = await ElMessageBox.prompt('批量驳回备注（可选，只记在后台）', '确认批量驳回', {
          inputPlaceholder: '例如：经验与岗位要求不符',
          confirmButtonText: '确认批量驳回',
          cancelButtonText: '取消'
        })
        note = (value ?? '').trim()
      } catch {
        return
      }
    }
    batchBusy.value = true
    msg.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_review_recruit_applications_batch', {
        p_ids: selectedIds.value,
        p_status: status,
        p_note: note
      })
      if (error) {
        msg.value = describeBatchReviewError(error.message)
        return
      }
      const result = data as { processed: number; skipped: number; stopped_full: boolean; results: { id: number; result: string }[] }
      let mailOk = 0
      let mailFail = 0
      if (status === 'approved') {
        const doneIds = result.results.filter((r) => r.result === 'done').map((r) => r.id)
        for (const appId of doneIds) {
          const sent = await sendRecruitEmail(appId, 'offer')
          if (sent.ok) mailOk += 1
          else mailFail += 1
        }
      }
      const parts = [`已处理 ${result.processed} 份${result.skipped > 0 ? `，跳过 ${result.skipped} 份` : ''}${result.stopped_full ? '（有职位已满员）' : ''}。`]
      if (status === 'approved') {
        parts.push(`录用邮件已发 ${mailOk} 封${mailFail > 0 ? `，${mailFail} 封发送失败，可在列表里重发` : ''}。`)
      }
      msg.value = parts.join('')
      ElMessage.success(msg.value)
      await logAdminAction('recruit_batch_review', {
        count: selectedIds.value.length, status,
        processed: result.processed, skipped: result.skipped
      })
      selectedIds.value = []
      await load()
    } catch (e) {
      msg.value = describeBatchReviewError(e instanceof Error ? e.message : '')
    } finally {
      batchBusy.value = false
    }
  }

  async function sendMail(app: RecruitApplication): Promise<void> {
    if (mailBusyId.value !== null) return
    const kind = app.status === 'approved' ? 'offer' : app.status === 'dismissed' ? 'dismissal' : 'rejection'
    try {
      await ElMessageBox.confirm(
        kind === 'offer'
          ? `给 ${app.qq_email} 重发录用通知邮件？`
          : kind === 'dismissal'
            ? `给 ${app.qq_email} 重发离职通知邮件？`
            : `给 ${app.qq_email} 发送婉拒邮件？`,
        '发送邮件',
        { confirmButtonText: '发送邮件', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    mailBusyId.value = app.id
    try {
      const sent = await sendRecruitEmail(app.id, kind)
      if (sent.ok) {
        msg.value = kind === 'offer' ? '录用通知邮件已发送。' : kind === 'dismissal' ? '离职通知邮件已发送。' : '婉拒邮件已发送。'
        ElMessage.success(msg.value)
        await load()
      } else {
        msg.value = `邮件发送失败：${sent.error ?? '请稍后重试。'}`
      }
    } finally {
      mailBusyId.value = null
    }
  }

  // ---------- 开除员工 ----------

  async function dismissEmployee(positionId: number, name: string, positionTitle: string): Promise<void> {
    if (dismissBusyKey.value !== null) return
    const key = `p:${positionId}:${name}`
    let reason = ''
    try {
      await ElMessageBox.confirm(
        `开除「${name}」（${positionTitle}）？\n开除后会把他移出这个职位，名额随之释放；如有已通过的申请记录会改成“已离职”留档；并会发离职通知邮件到对方 QQ 邮箱。`,
        '确认开除',
        { confirmButtonText: '确认开除', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    try {
      const { value } = await ElMessageBox.prompt('开除原因（可选，只记在后台备注）', '开除原因', {
        inputPlaceholder: '例如：违反公司规定',
        confirmButtonText: '确认开除',
        cancelButtonText: '取消'
      })
      reason = (value ?? '').trim()
      if (reason.length > 500) {
        msg.value = '开除原因不能超过 500 字。'
        return
      }
    } catch {
      return
    }
    dismissBusyKey.value = key
    msg.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_dismiss_employee', {
        p_position_id: positionId,
        p_name: name,
        p_reason: reason
      })
      if (error) {
        msg.value = describeDismissError(error.message)
        return
      }
      const result = (data ?? {}) as {
        dismissed_applications?: { id: number; qq_email: string }[]
        removed_from_holders?: boolean
      }
      const dismissed = Array.isArray(result.dismissed_applications) ? result.dismissed_applications : []
      await logAdminAction('recruit_dismiss', {
        position_id: positionId, position: positionTitle, name, reason,
        dismissed_application_ids: dismissed.map((d) => d.id)
      })
      if (dismissed.length === 0) {
        msg.value = `已开除「${name}」（${positionTitle}）。此人没有申请记录、无邮箱，未发邮件。`
        ElMessage.success(msg.value)
        await load()
        return
      }
      const failures: string[] = []
      for (const d of dismissed) {
        const sent = await sendRecruitEmail(d.id, 'dismissal')
        if (!sent.ok) failures.push(d.qq_email)
      }
      msg.value = failures.length === 0
        ? `已开除「${name}」（${positionTitle}），离职通知邮件已发到 ${dismissed.map((d) => d.qq_email).join('、')}。`
        : `已开除「${name}」（${positionTitle}），但离职通知邮件发送失败（${failures.join('、')}），可在列表里点“重发离职邮件”。`
      ElMessage.success(msg.value)
      await load()
    } catch (e) {
      msg.value = describeDismissError(e instanceof Error ? e.message : '')
    } finally {
      dismissBusyKey.value = null
    }
  }

  // ---------- 新增岗位申请审核 ----------

  async function reviewRequest(req: RecruitPositionRequest, status: 'approved' | 'rejected'): Promise<void> {
    if (requestBusyId.value !== null) return
    let note = ''
    if (status === 'approved') {
      try {
        await ElMessageBox.confirm(
          `通过「${req.title}」的新增岗位申请？\n通过后会在职位列表里新增「${req.title}」这个职位，名额 1 人，开放招聘。`,
          '确认通过',
          { confirmButtonText: '通过并新增职位', cancelButtonText: '取消', type: 'warning' }
        )
      } catch {
        return
      }
    } else {
      try {
        const { value } = await ElMessageBox.prompt('驳回备注（可选，只记在后台，不会通知申请人）', '确认驳回', {
          inputPlaceholder: '例如：已有相同职位',
          confirmButtonText: '确认驳回',
          cancelButtonText: '取消'
        })
        note = (value ?? '').trim()
      } catch {
        return
      }
    }
    requestBusyId.value = req.id
    msg.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_review_recruit_position_request', {
        p_id: req.id,
        p_status: status,
        p_note: note
      })
      if (error) {
        const m = error.message
        msg.value = m.includes('already reviewed') ? '这条申请已经审核过了。'
          : m.includes('request not found') ? '这条申请找不到了。'
          : m.includes('position exists') ? '这个岗位已经在职位列表里了。'
          : m.includes('forbidden') ? '需要超级管理员权限。' : '审核失败，请稍后重试。'
        return
      }
      const row = (Array.isArray(data) ? data[0] : data) as { title: string } | null
      await logAdminAction('recruit_position_request_review', { request_id: req.id, title: row?.title ?? req.title, status })
      msg.value = status === 'approved'
        ? `已通过「${row?.title ?? req.title}」的新增岗位申请，职位已加到列表里（名额 1 人）。`
        : `已驳回「${row?.title ?? req.title}」的新增岗位申请。`
      ElMessage.success(msg.value)
      await load()
    } catch (e) {
      msg.value = errMsg(e)
    } finally {
      requestBusyId.value = null
    }
  }

  // ---------- wo55-338：导出当前筛选后的已加载申请为 CSV ----------

  /** 导出当前筛选后的已加载申请（visibleApplications，不含简历附件；列：姓名/QQ 邮箱/职位/状态/提交时间）。 */
  function exportVisibleApplicationsCsv(): void {
    if (!visibleApplications.value.length) {
      msg.value = '当前筛选没有可导出的申请。'
      return
    }
    const exportRows = [
      ['姓名', 'QQ 邮箱', '职位', '状态', '提交时间'],
      ...visibleApplications.value.map((a) => [
        a.name,
        a.qq_email,
        a.position_title?.trim() ? a.position_title : '未注明职位',
        STATUS_LABEL[a.status],
        fmtDateTime(a.created_at)
      ])
    ]
    const csv = '\uFEFF' + exportRows.map((row) => row.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'qznb-recruit-applications-' + new Date().toISOString().slice(0, 10) + '.csv'
    link.click()
    URL.revokeObjectURL(url)
    msg.value = `已导出 ${visibleApplications.value.length} 条申请（当前筛选，不含简历附件）。`
    ElMessage.success(msg.value)
    void logAdminAction('recruit_applications_export', { count: visibleApplications.value.length })
  }

  // ---------- 工单 #55 第 8 批：招聘申请 Excel 导入 ----------

  async function detectExcelImportRole(): Promise<void> {
    const { data: role, error } = await supabase.rpc('my_role')
    // 角色查不到时不拦：按原有流程走，loadErr 会兜底。
    if (error) return
    canExcelImport.value = role === 'super_admin'
    needsPin.value = role !== 'super_admin'
  }

  /** 去登录页完成二级验证（登录流程里含 PIN 步骤）。 */
  function goVerifyPin(): void {
    void router.push(RoutesAlias.Login)
  }

  /** 在别处完成验证后回来，不用重新进页，直接重查角色与数据。 */
  async function recheckPin(): Promise<void> {
    needsPin.value = false
    await detectExcelImportRole()
    await load()
  }

  async function downloadRecruitTemplate(): Promise<void> {
    if (!canExcelImport.value || templateBusy.value) return
    templateBusy.value = true
    try {
      await buildExcelImportTemplate(await getExcelImportSpec('recruit_application'))
      ElMessage.success('模板已下载：黄色表头为必填列，数据从第 2 行开始填。')
    } catch (e) {
      msg.value = '模板下载失败：' + errMsg(e)
    } finally {
      templateBusy.value = false
    }
  }

  // ---------- 多选 ----------

  function toggleSelect(id: number): void {
    selectedIds.value = selectedIds.value.includes(id)
      ? selectedIds.value.filter((v) => v !== id)
      : [...selectedIds.value, id]
  }

  function toggleSelectAllPending(): void {
    const ids = pendingVisible.value.map((a) => a.id)
    selectedIds.value = ids.length > 0 && ids.every((id) => selectedIds.value.includes(id))
      ? selectedIds.value.filter((id) => !ids.includes(id))
      : [...new Set([...selectedIds.value, ...ids])]
  }

  // ---------- 筛选变化时重查服务端 ----------

  watch(positionFilter, () => void load())
  watch(statusFilter, () => void load())
  watch(requestFilter, () => void load())

  onMounted(async () => {
    // 先查角色再拉数据：没过二级 PIN 时 load() 直接早退，只显示验证提示。
    await detectExcelImportRole()
    await load()
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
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

  .callout {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    font-size: 13.5px;
    line-height: 1.6;
    padding: var(--deai-space-1) var(--deai-space-2);
    border-radius: 10px;
    background: var(--el-fill-color-light);
    border: 1px solid var(--deai-border-subtle);
  }

  .toolbar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }

  .field {
    margin-top: var(--deai-space-2);
  }

  .field > label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    margin-bottom: var(--deai-space-1);
  }

  .form-row {
    display: flex;
    gap: var(--deai-space-2);
    flex-wrap: wrap;
  }

  .form-row .field {
    flex: 1 1 140px;
    min-width: 0;
  }

  .dt-input {
    width: 260px;
    max-width: 100%;
    box-sizing: border-box;
    font: inherit;
    font-size: 13.5px;
    padding: var(--deai-space-1) 11px;
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    background: var(--el-fill-color-blank);
    color: var(--el-text-color-regular);
  }

  .list {
    margin-top: 8px;
  }

  .list-row {
    display: flex;
    gap: var(--deai-space-1);
    align-items: flex-start;
    justify-content: space-between;
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
    font-size: 13.5px;
    line-height: 1.7;
  }

  .list-row-col {
    padding: var(--deai-space-2) 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .list-main {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .chip-row {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-1);
  }

  .pipeline-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 12.5px;
    padding: var(--deai-space-1) 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .kanban {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--deai-space-2);
    margin-top: var(--deai-space-2);
  }

  .kanban-col {
    border: 1px solid var(--deai-border-subtle);
    border-radius: 12px;
    padding: var(--deai-space-2);
    background: var(--el-fill-color-light);
    min-width: 0;
  }

  .kanban-col h4 {
    margin: 0 0 var(--deai-space-1);
    font-size: 13.5px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .kanban-count {
    color: var(--el-text-color-secondary);
    font-weight: 400;
  }

  .kanban-card {
    background: var(--el-fill-color-blank);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 10px;
    padding: var(--deai-space-1) var(--deai-space-2);
    margin-top: 8px;
    line-height: 1.7;
    overflow-wrap: anywhere;
  }

  .kanban-name {
    font-size: 13.5px;
    font-weight: 700;
  }

  .holder-chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin: 2px 6px 2px 0;
    padding: 0 2px 0 8px;
    border-radius: 999px;
    background: var(--el-fill-color-light);
    border: 1px solid var(--deai-border-subtle);
    white-space: nowrap;
  }

  .interview-editor {
    margin-top: 8px;
    padding: var(--deai-space-2);
    border-radius: 10px;
    border: 1px solid var(--deai-border-subtle);
    background: var(--el-fill-color-light);
  }
  .deai-inline-icon {
    vertical-align: -2px;
  }
</style>
