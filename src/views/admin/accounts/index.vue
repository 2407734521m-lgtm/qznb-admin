<template>
  <div class="admin-accounts-page">
    <!-- 统计卡：点卡切换筛选（口径与旧站 AdminAccountManagement.tsx 一致） -->
    <div class="stat-grid">
      <div class="art-card deai-card stat-card" @click="clearRoleStatus">
        <div class="stat-value">{{ rows.length.toLocaleString() }}</div>
        <div class="stat-label">全部账号</div>
        <div class="stat-hint">注册成员总数 · 点卡清除筛选</div>
      </div>
      <div class="art-card deai-card stat-card" @click="status = 'active'">
        <div class="stat-value">{{ activeCount.toLocaleString() }}</div>
        <div class="stat-label">正常成员</div>
        <div class="stat-hint">班级权限正常</div>
      </div>
      <div class="art-card deai-card stat-card" @click="status = 'disabled'">
        <div class="stat-value">{{ disabledCount.toLocaleString() }}</div>
        <div class="stat-label">已禁用</div>
        <div class="stat-hint">班级权限已暂停</div>
      </div>
      <div class="art-card deai-card stat-card" @click="roleFilter = 'super_admin'">
        <div class="stat-value">{{ roleCounts.super_admin.toLocaleString() }}</div>
        <div class="stat-label">超级管理员</div>
        <div class="stat-hint">点卡只看超级管理员</div>
      </div>
      <div class="art-card deai-card stat-card" @click="roleFilter = 'admin'">
        <div class="stat-value">{{ roleCounts.admin.toLocaleString() }}</div>
        <div class="stat-label">内容管理员</div>
        <div class="stat-hint">点卡只看内容管理员</div>
      </div>
      <div class="art-card deai-card stat-card" @click="roleFilter = 'member'">
        <div class="stat-value">{{ roleCounts.member.toLocaleString() }}</div>
        <div class="stat-label">普通成员</div>
        <div class="stat-hint">点卡只看普通成员</div>
      </div>
    </div>

    <!-- 角色与权限矩阵（旧站 ROLE_MATRIX 原样展示；改角色走审批中心，不在本页直接改） -->
    <div class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">角色与权限矩阵</h3>
      <p class="text-xs text-g-500 mt-1">角色决定能看到哪些菜单、能操作哪些账号；改角色在本页点「申请改角色」发起，走审批中心双人审批，不直接改。普通成员不进入管理后台。</p>
      <div class="matrix-grid">
        <div class="matrix-head">能力</div>
        <div class="matrix-head matrix-center">超级管理员</div>
        <div class="matrix-head matrix-center">内容管理员</div>
        <template v-for="row in roleMatrix" :key="row.capability">
          <div class="matrix-cell">{{ row.capability }}</div>
          <div class="matrix-cell matrix-center">
            <ElTag :type="row.superAdmin ? 'success' : 'danger'" size="small">{{ row.superAdmin ? '可' : '无' }}</ElTag>
          </div>
          <div class="matrix-cell matrix-center">
            <ElTag :type="row.admin ? 'success' : 'danger'" size="small">{{ row.admin ? '可' : '无' }}</ElTag>
          </div>
        </template>
      </div>
      <p class="text-xs text-g-500 mt-4">最近上线取登录时间与在线心跳中较晚的一个：成员登录后不退出、每天打开站点也会更新。敏感字段仅通过受权限保护的数据库函数读取。</p>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">账号列表</h3>
          <p class="text-xs text-g-500 mt-1">
            当前 {{ filtered.length.toLocaleString() }} 个账号 · 第 {{ page }}/{{ pageCount }} 页 · 搜索、筛选与排序只影响本页显示；导出不含邮箱（QQ 号按 QQ 邮箱派生后单独成列，非 QQ 邮箱留空；CSV 另含账号 ID）。
          </p>
        </div>
        <ElButton size="small" :loading="loading" @click="load">刷新</ElButton>
      </div>
      <p v-if="loadError" class="err-text">读取失败：{{ loadError }}</p>
      <ElButton v-if="pinGateError" size="small" type="primary" :loading="reloginBusy" class="pin-relogin-btn" @click="reverifyPin">
        重新登录验证
      </ElButton>

      <!-- 手机窄屏（≤768px）：筛选默认收起、导出收进菜单，打开先看到成员卡片；桌面宽屏不受影响 -->
      <div class="mobile-filter-toolbar">
        <ElButton size="small" @click="filtersOpen = !filtersOpen">
          {{ filtersOpen ? '收起筛选' : '筛选' + (activeFilterCount > 0 ? ` · ${activeFilterCount}` : '') }}
        </ElButton>
        <ElDropdown trigger="click">
          <ElButton size="small">
            导出 / 批量
            <ElIcon class="el-icon--right"><ArrowDown /></ElIcon>
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem @click="exportFilteredCsv">导出当前筛选 CSV</ElDropdownItem>
              <ElDropdownItem @click="exportFilteredJson">导出当前筛选 JSON</ElDropdownItem>
              <ElDropdownItem :disabled="dormantMembers.length === 0" @click="exportDormantCsv">
                导出沉寂成员 CSV（{{ dormantMembers.length }}）
              </ElDropdownItem>
              <ElDropdownItem :disabled="dormantMembers.length === 0" @click="notifyDormantMembers">
                给沉寂成员发通知（{{ dormantMembers.length }}）
              </ElDropdownItem>
              <ElDropdownItem :disabled="selected.size === 0" @click="exportSelectedCsv">
                导出已选成员 CSV{{ selected.size > 0 ? `（${selected.size}）` : '' }}
              </ElDropdownItem>
              <ElDropdownItem :disabled="selected.size === 0" @click="copySelectedQqNumbers">
                复制已选成员 QQ 号{{ selected.size > 0 ? `（${selected.size}）` : '' }}
              </ElDropdownItem>
              <ElDropdownItem @click="downloadImportTemplate">下载导入模板</ElDropdownItem>
              <ElDropdownItem @click="triggerImportFile">导入校验预览</ElDropdownItem>
              <ElDropdownItem @click="selectPage">选择本页</ElDropdownItem>
              <ElDropdownItem @click="selectFiltered">选择筛选结果</ElDropdownItem>
              <ElDropdownItem @click="selected = new Set()">清空选择</ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
      </div>

      <div class="filter-panel" :class="{ 'filter-panel-open': filtersOpen }">
      <div class="filter-row">
        <ElInput v-model="query" placeholder="搜索用户名、真实姓名、QQ 号、邮箱或账号 ID，支持拼音首字母（如 wz 搜王志）" clearable class="search-input" />
        <ElInput v-model="noteKeyword" placeholder="按用户名或备注关键词搜索" clearable class="note-input" />
      </div>

      <div class="filter-row">
        <span class="text-xs text-g-500">班级权限状态</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in statusOptions"
            :key="opt.value"
            :type="status === opt.value ? 'primary' : 'default'"
            size="small"
            @click="status = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">角色</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in roleOptions"
            :key="opt.value"
            :type="roleFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="roleFilter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">使用平台</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in platformOptions"
            :key="opt.value"
            :type="platformFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="platformFilter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">禁言状态</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in muteOptions"
            :key="opt.value"
            :type="muteFilter === opt.value ? 'primary' : 'default'"
            size="small"
            @click="muteFilter = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
        <span class="text-xs text-g-500">禁言状态只按当前页核查，未查过的成员暂计入未禁言。</span>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">最后活跃</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in lastActiveOptions"
            :key="opt.value"
            :type="lastActiveBucket === opt.value ? 'primary' : 'default'"
            size="small"
            @click="lastActiveBucket = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>
      <div class="filter-row">
        <span class="text-xs text-g-500">入班天数</span>
        <ElButtonGroup>
          <ElButton
            v-for="opt in joinedDaysOptions"
            :key="opt.value"
            :type="joinedDaysBucket === opt.value ? 'primary' : 'default'"
            size="small"
            @click="joinedDaysBucket = opt.value"
          >
            {{ opt.label }}
          </ElButton>
        </ElButtonGroup>
      </div>

      <div class="filter-row">
        <span class="text-xs text-g-500">更多筛选</span>
        <ElButton :type="onlyNoted ? 'primary' : 'default'" size="small" @click="onlyNoted = !onlyNoted">只看有备注</ElButton>
        <ElButton :type="onlyDupQq ? 'primary' : 'default'" size="small" @click="onlyDupQq = !onlyDupQq">只看重复 QQ</ElButton>
        <ElButton :type="onlyNeverOnline ? 'primary' : 'default'" size="small" @click="onlyNeverOnline = !onlyNeverOnline">
          只看从未上线（{{ neverOnlineCount }}）
        </ElButton>
        <ElButton :type="avatarFilter === 'with' ? 'primary' : 'default'" size="small" @click="toggleAvatarFilter('with')">
          只看有头像{{ avatarCounts ? `（${avatarCounts.withAvatar}）` : '' }}
        </ElButton>
        <ElButton :type="avatarFilter === 'without' ? 'primary' : 'default'" size="small" @click="toggleAvatarFilter('without')">
          只看无头像{{ avatarCounts ? `（${avatarCounts.withoutAvatar}）` : '' }}
        </ElButton>
        <ElButton :type="onlyLongMute ? 'primary' : 'default'" size="small" @click="onlyLongMute = !onlyLongMute">
          只看长期禁言（{{ longMuteMembers.length }}）
        </ElButton>
        <ElButton
          :type="onlyExpiringMute ? 'primary' : 'default'"
          size="small"
          :disabled="expiringMuteMembers.length === 0"
          @click="onlyExpiringMute = !onlyExpiringMute"
        >
          只看即将到期（{{ expiringMuteMembers.length }}）
        </ElButton>
      </div>

      <div class="filter-row">
        <span class="text-xs text-g-500">入班日期</span>
        <ElDatePicker
          v-model="joinedFrom"
          type="date"
          placeholder="开始日期"
          value-format="YYYY-MM-DD"
          clearable
          size="small"
          @change="onDateRangeChange"
        />
        <span class="text-xs text-g-500">至</span>
        <ElDatePicker
          v-model="joinedTo"
          type="date"
          placeholder="结束日期"
          value-format="YYYY-MM-DD"
          clearable
          size="small"
          @change="onDateRangeChange"
        />
        <ElButton v-if="joinedFrom || joinedTo" size="small" @click="joinedFrom = ''; joinedTo = ''">清除日期</ElButton>
        <ElButton :type="onlyTodayJoined ? 'primary' : 'default'" size="small" @click="toggleTodayJoined">
          只看今日注册（{{ todayJoinedCount }}）
        </ElButton>
        <ElButton :type="onlyThisMonthJoined ? 'primary' : 'default'" size="small" @click="toggleThisMonthJoined">
          只看本月新成员（{{ thisMonthJoinedCount }}）
        </ElButton>
        <ElButton :type="onlyThisWeekJoined ? 'primary' : 'default'" size="small" @click="onlyThisWeekJoined = !onlyThisWeekJoined">
          只看本周新注册（{{ thisWeekJoinedCount }}）
        </ElButton>
      </div>

      <div class="filter-row">
        <span class="text-xs text-g-500">排序</span>
        <ElSelect v-model="sortBy" size="small" class="sort-select">
          <ElOption v-for="opt in sortOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </ElSelect>
        <ElButton size="small" @click="toggleCreatedSort">注册时间：{{ sortBy === 'oldest' ? '最早在前' : '最新在前' }}</ElButton>
        <ElButton size="small" @click="toggleLastSeenSort">
          最后活跃：{{ sortBy === 'least_recent_login' ? '最久未活跃在前' : '最近在前' }}
        </ElButton>
        <ElButton size="small" @click="toggleMuteRemainingSort">
          禁言剩余：{{ sortBy === 'mute_remaining_desc' ? '最长在前' : '最短在前' }}
        </ElButton>
        <ElButton size="small" @click="cycleJoinedSort">
          入班天数排序：{{ joinedSort === 'none' ? '默认' : joinedSort === 'longest' ? '最长在前' : '最短在前' }}
        </ElButton>
        <ElButton size="small" @click="clearAllFilters">清空全部筛选</ElButton>
      </div>

      <p v-if="expiringMuteMembers.length > 0" class="warn-text">
        禁言即将到期：24 小时内到期的禁言有 {{ expiringMuteMembers.length }} 人（长期禁言不计；仅统计已核查成员）。
      </p>
      <p v-else class="text-xs text-g-500">暂无 24 小时内到期的禁言（长期禁言不计；仅统计已核查成员）。</p>

      <div v-if="monthGroups.length > 0" class="month-block">
        <div class="text-xs font-bold">按注册月份分组（{{ monthGroups.length }} 个月）</div>
        <p class="text-xs text-g-500">点月份只看当月入班的成员；会关掉「只看今日注册」，按当月起止日期筛选，点「清除日期」可取消。</p>
        <div class="filter-row">
          <ElButton
            v-for="[month, count] in monthGroups"
            :key="month"
            :type="isMonthActive(month) ? 'primary' : 'default'"
            size="small"
            @click="applyMonthFilter(month)"
          >
            {{ month }}（{{ count.toLocaleString() }}）
          </ElButton>
        </div>
      </div>

      <div class="filter-panel-foot">
        <ElButton size="small" @click="clearAllFilters">清除筛选</ElButton>
        <ElButton size="small" @click="filtersOpen = false">收起筛选</ElButton>
      </div>
      </div>

      <div class="actions-row actions-row-main">
        <ElButton size="small" @click="exportFilteredCsv">导出当前筛选 CSV</ElButton>
        <ElButton size="small" @click="exportFilteredJson">导出当前筛选 JSON</ElButton>
        <ElButton size="small" :disabled="dormantMembers.length === 0" @click="exportDormantCsv">
          导出沉寂成员 CSV（{{ dormantMembers.length }}）
        </ElButton>
        <!-- wo55-387 给沉寂成员发通知：复用 wo55-133 口径，写 localStorage 后跳通知中心；无沉寂成员时禁用。 -->
        <ElButton size="small" :disabled="dormantMembers.length === 0" @click="notifyDormantMembers">
          给沉寂成员发通知（{{ dormantMembers.length }}）
        </ElButton>
        <ElButton size="small" :disabled="selected.size === 0" @click="exportSelectedCsv">
          导出已选成员 CSV{{ selected.size > 0 ? `（${selected.size}）` : '' }}
        </ElButton>
        <ElButton size="small" :disabled="selected.size === 0" @click="copySelectedQqNumbers">
          复制已选成员 QQ 号{{ selected.size > 0 ? `（${selected.size}）` : '' }}
        </ElButton>
        <ElButton size="small" @click="downloadImportTemplate">下载导入模板</ElButton>
        <ElButton size="small" @click="triggerImportFile">导入校验预览</ElButton>
        <input ref="importInputRef" type="file" accept=".csv" style="display: none" @change="onImportFileChange" />
        <ElButton size="small" @click="selectPage">选择本页</ElButton>
        <ElButton size="small" @click="selectFiltered">选择筛选结果</ElButton>
        <ElButton size="small" @click="selected = new Set()">清空选择</ElButton>
      </div>

      <div v-if="selectedInFiltered.length > 0" class="batch-bar">
        <span class="text-xs">当前筛选已选 {{ selectedInFiltered.length }} 个</span>
        <ElButton size="small" type="primary" @click="openMessageForSelected">发送给已选成员</ElButton>
        <ElButton size="small" :disabled="batchBusy" @click="exportSelectedCsv">导出已选 CSV</ElButton>
        <ElButton size="small" :disabled="batchBusy" @click="exportSelectedJson">导出已选 JSON</ElButton>
        <ElButton size="small" :disabled="batchBusy" @click="batchSetJoined(true)">批量恢复</ElButton>
        <ElButton size="small" type="danger" :disabled="batchBusy" @click="batchSetJoined(false)">批量暂停权限</ElButton>
        <template v-if="isSuper">
          <div class="batch-section">
            <div class="text-xs font-bold">批量禁言 / 解禁（仅社区禁言）</div>
            <div class="filter-row">
              <span class="text-xs text-g-500">统一时长</span>
              <ElSelect v-model="batchMuteDuration" size="small" class="sort-select">
                <ElOption v-for="opt in batchMuteDurationOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </ElSelect>
            </div>
            <ElInput
              v-model="batchMuteReason"
              type="textarea"
              :rows="2"
              :maxlength="500"
              show-word-limit
              :disabled="batchBusy"
              placeholder="统一禁言原因（至少 8 个字；解禁时另填解除原因）"
            />
            <div class="actions-row">
              <ElButton size="small" type="danger" :disabled="batchBusy" @click="batchMute">批量禁言</ElButton>
              <ElButton size="small" :disabled="batchBusy" @click="batchUnmute">批量解禁</ElButton>
            </div>
          </div>
          <div class="batch-section">
            <div class="text-xs font-bold">批量给已选成员发通知</div>
            <div class="actions-row">
              <ElButton size="small" @click="notifySelectedMembers">
                给已选成员发通知（{{ selectedNotMe.length }} 位）
              </ElButton>
            </div>
            <p class="text-xs text-g-500">点后跳到通知中心，收件人已填好，填标题与正文就能发；只发给已选成员，不含本人。</p>
          </div>
        </template>
      </div>

      <div v-if="batchModResult" class="result-block">
        <div class="text-xs font-bold">
          {{ batchModResult.kind === 'mute' ? '批量禁言' : '批量解禁' }}结果：成功 {{ batchModResult.success }} 个 · 失败
          {{ batchModResult.fails.length }} 个
        </div>
        <div v-if="batchModResult.fails.length > 0" class="result-list">
          <div v-for="(fail, i) in batchModResult.fails" :key="fail.name + '-' + i" class="detail-row">
            <span>{{ fail.name }}</span>
            <span class="text-danger">{{ fail.reason }}</span>
          </div>
        </div>
        <p v-else class="text-xs text-g-500">全部成功，没有失败。</p>
        <ElButton size="small" @click="batchModResult = null">清除结果</ElButton>
      </div>

      <div v-if="importResult" class="result-block">
        <div class="text-xs font-bold">导入校验预览：{{ importResult.fileName }}</div>
        <div class="filter-row">
          <ElButtonGroup>
            <ElButton :type="importMode === 'dry' ? 'primary' : 'default'" size="small" @click="importMode = 'dry'">干跑校验</ElButton>
            <ElButton :type="importMode === 'real' ? 'primary' : 'default'" size="small" @click="importMode = 'real'">正式导入</ElButton>
          </ElButtonGroup>
        </div>
        <p class="text-xs text-g-500">
          共 {{ importResult.total.toLocaleString() }} 行 · 有效 {{ importResult.validRows.length.toLocaleString() }} 行 · 无效 {{ importResult.errors.length.toLocaleString() }} 行。
          {{
            importMode === 'dry'
              ? '干跑校验模式：只校验预览，不写入任何数据。'
              : '正式导入模式：逐行调用 create_invite_code 生成注册邀请码（显示名称为邀请备注、角色按导入角色）；浏览器端无法直接创建账号，成员凭邀请码自行注册入班。'
          }}
        </p>
        <div v-if="importMode === 'real' && importResult.validRows.length > 0">
          <ElButton size="small" type="primary" :loading="importBusy" @click="runFormalImport">
            {{ importBusy ? '正在生成邀请码…' : `开始正式导入（${importResult.validRows.length} 行）` }}
          </ElButton>
        </div>
        <div v-if="importRun" class="mt-2">
          <div class="text-xs font-bold">
            正式导入结果：{{ importRun.fileName }} · 成功 {{ importRun.success }} 个 · 失败 {{ importRun.failed }} 个 · 跳过
            {{ importRun.skipped }} 个
          </div>
          <p v-if="importRun.auditFailed" class="text-danger text-xs">导入审计记录写入失败，请在操作日志中核对本次导入。</p>
          <div class="result-list">
            <div v-for="row in importRun.rows" :key="row.line" class="detail-row">
              <span>第 {{ row.line }} 行 · {{ row.displayName }}（@{{ row.username }} · {{ row.role }}）</span>
              <span v-if="row.status === 'success'">
                邀请码 {{ row.code }}
                <ElButton size="small" @click="copyInviteCode(row.code ?? '')">复制</ElButton>
              </span>
              <span v-else-if="row.status === 'skipped'">已存在，跳过</span>
              <span v-else class="text-danger">失败：{{ row.reason }}</span>
            </div>
          </div>
        </div>
        <div v-if="importResult.errors.length > 0" class="mt-2">
          <div class="text-xs font-bold">无效行（{{ importResult.errors.length }}）</div>
          <div class="result-list">
            <div v-for="error in importResult.errors" :key="error.line" class="detail-row">
              <span>第 {{ error.line }} 行</span>
              <span>{{ error.reason }}</span>
            </div>
          </div>
        </div>
        <div v-if="importResult.validRows.length > 0" class="mt-2">
          <div class="text-xs font-bold">有效行预览（前 10 行，共 {{ importResult.validRows.length }} 行）</div>
          <ElTable :data="importResult.validRows.slice(0, 10)" size="small" stripe>
            <ElTableColumn label="行号" prop="line" width="70" />
            <ElTableColumn label="显示名称" prop="displayName" />
            <ElTableColumn label="用户名" prop="username" />
            <ElTableColumn label="角色" prop="role" width="120" />
          </ElTable>
        </div>
        <ElButton size="small" @click="importResult = null; importRun = null">清除校验结果</ElButton>
      </div>

      <div v-if="dupQqGroups.length > 0" class="result-block">
        <div class="text-xs font-bold">发现重复 QQ 号（{{ dupQqGroups.length }} 个）</div>
        <p class="text-xs text-g-500">同一 QQ 号对应多个成员账号，请核对是否为同一人重复注册；点成员名可填入搜索框定位。</p>
        <div class="result-list">
          <div v-for="group in dupQqGroups" :key="group.qq" class="detail-row">
            <span>QQ 号 {{ group.qq }}</span>
            <span>
              <ElButton
                v-for="member in group.members"
                :key="member.id"
                size="small"
                @click="query = member.username"
              >
                {{ member.display_name || member.username }}
              </ElButton>
            </span>
          </div>
        </div>
      </div>
    </div>

    <p v-if="loading && rows.length === 0" class="empty-text">正在读取账号信息…</p>
    <p v-if="!loading && filtered.length === 0" class="empty-text">没有找到符合条件的账号。</p>

    <div v-if="shown.length > 0" class="art-card deai-card p-4">
      <label v-if="pageOperable.length > 0" class="select-all-row">
        <ElCheckbox :model-value="allPageSelected" @change="toggleSelectPage">全选本页（{{ pageOperable.length.toLocaleString() }} 位可操作成员）</ElCheckbox>
      </label>
      <ElTable v-if="!isMobile" :data="shown" row-key="id" stripe @selection-change="onTableSelectionChange">
        <ElTableColumn type="selection" width="45" :selectable="isRowSelectable" />
        <ElTableColumn label="成员" min-width="220">
          <template #default="{ row }">
            <div class="member-name">
              {{ row.display_name || row.username }}
              <span class="text-xs text-g-500">{{ roleLabel(row.role) }}</span>
            </div>
            <div class="cell-sub">@{{ row.username }} · {{ row.real_name || '未填写真实姓名' }}</div>
            <div class="cell-sub">{{ row.email || '未取得邮箱记录' }}</div>
            <div v-if="memberNotes[row.id]" class="cell-sub">备注：{{ memberNotes[row.id] }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag :type="row.joined ? 'success' : 'danger'">{{ row.joined ? '正常' : '已禁用' }}</ElTag>
            <ElTag v-if="mutedById[row.id]" type="warning" class="ml-1">
              {{ mutedById[row.id] }}{{ muteRemainingLabel(muteExpiresById[row.id]) ? ` · ${muteRemainingLabel(muteExpiresById[row.id])}` : '' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="注册时间" width="150">
          <template #default="{ row }">
            <span style="white-space: nowrap">{{ stamp(row.created_at) }}</span>
            <span class="cell-sub">{{ joinedAgoLabel(row.created_at) }} · {{ joinedDaysLabel(row.created_at) }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="最近上线" width="150">
          <template #default="{ row }">
            <span style="white-space: nowrap">{{ stamp(lastSeenAt(row)) }}</span>
            <span class="cell-sub">禁言剩余：{{ mutedById[row.id] ? muteRemainingLabel(muteExpiresById[row.id]) || '未统计' : '—' }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="平台 / 地区" width="130">
          <template #default="{ row }">
            <span>{{ platformLabel(row) }}</span>
            <span class="cell-sub">{{ row.location || '未分享' }}</span>
            <span v-if="row.client" class="cell-sub">{{ clientLabel(row.client) }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="330" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <ElButton size="small" @click="detailId = row.id">成员档案</ElButton>
              <ElButton v-if="isSuper && row.role === 'member' && row.joined" size="small" @click="openMessageForOne(row)">发送消息</ElButton>
              <ElButton v-if="isSuper && row.role === 'member' && row.joined" size="small" @click="popupTarget = { id: row.id, name: row.display_name || row.username }">单独弹窗</ElButton>
              <ElButton v-if="isSuper && row.role === 'member'" size="small" @click="moderationId = moderationId === row.id ? null : row.id">纪律管理</ElButton>
              <ElButton v-if="isSuper && row.role === 'member'" size="small" :disabled="row.id === me || busy === row.id" @click="openRoleRequest(row)">申请改角色</ElButton>
              <ElButton size="small" @click="copyAccountId(row)">复制账号 ID</ElButton>
              <ElButton size="small" @click="copyMemberInfo(row)">复制成员信息</ElButton>
              <ElButton size="small" @click="editNote(row)">{{ memberNotes[row.id] ? '改备注' : '写备注' }}</ElButton>
              <ElButton
                size="small"
                :type="row.joined ? 'danger' : 'primary'"
                :disabled="!isSuper || row.id === me || busy === row.id"
                @click="toggleAccount(row)"
              >
                {{ busy === row.id ? '处理中…' : row.joined ? '暂停班级权限' : '恢复班级权限' }}
              </ElButton>
              <ElButton v-if="isSuper && row.role === 'member'" size="small" type="danger" :disabled="row.id === me || busy === row.id" @click="deletePosts(row)">
                {{ busy === row.id ? '处理中…' : '删除全部帖子' }}
              </ElButton>
              <ElButton v-if="isSuper && row.role === 'member'" size="small" type="danger" :disabled="row.id === me || busy === row.id" @click="deleteAccount(row)">
                {{ busy === row.id ? '处理中…' : '直接永久删除' }}
              </ElButton>
              <span v-if="!isSuper" class="text-xs text-g-500">账号管理操作仅超级管理员可用</span>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
      <!-- 手机窄屏改卡片：身份在先，操作收进「更多」；宽表在 390px 下会被横向裁切、成员列看不到 -->
      <div v-else class="mobile-member-list">
        <div v-for="row in shown" :key="row.id" class="member-card">
          <div class="member-card-head">
            <ElCheckbox
              :model-value="selected.has(row.id)"
              :disabled="!isRowSelectable(row)"
              @change="toggleSelectOne(row, $event)"
            />
            <div class="member-avatar">
              <img v-if="avatarUrlById[row.id]" :src="avatarUrlById[row.id]" alt="" @error="onAvatarError(row.id)" />
              <span v-else>{{ (row.display_name || row.username || '?').slice(0, 1) }}</span>
            </div>
            <div class="member-identity">
              <div class="member-name">
                {{ row.display_name || row.username }}
                <span class="text-xs text-g-500">{{ roleLabel(row.role) }}</span>
              </div>
              <div class="cell-sub">@{{ row.username }} · {{ row.real_name || '未填写真实姓名' }}</div>
              <div class="cell-sub">{{ row.email || '未取得邮箱记录' }}</div>
              <div v-if="memberNotes[row.id]" class="cell-sub">备注：{{ memberNotes[row.id] }}</div>
            </div>
          </div>
          <div class="member-card-tags">
            <ElTag :type="row.joined ? 'success' : 'danger'" size="small">{{ row.joined ? '正常' : '已禁用' }}</ElTag>
            <ElTag v-if="mutedById[row.id]" type="warning" size="small" class="ml-1">
              {{ mutedById[row.id] }}{{ muteRemainingLabel(muteExpiresById[row.id]) ? ` · ${muteRemainingLabel(muteExpiresById[row.id])}` : '' }}
            </ElTag>
          </div>
          <div class="member-card-meta">
            <span>注册 {{ stamp(row.created_at) }} · {{ joinedDaysLabel(row.created_at) }}</span>
            <span>最近上线 {{ stamp(lastSeenAt(row)) }}</span>
            <span>
              {{ platformLabel(row) }} · {{ row.location || '未分享' }}
              <span v-if="row.client"> · {{ clientLabel(row.client) }}</span>
            </span>
          </div>
          <div class="member-card-actions">
            <ElButton size="small" @click="detailId = row.id">成员档案</ElButton>
            <ElButton v-if="isSuper && row.role === 'member' && row.joined" size="small" @click="openMessageForOne(row)">
              发送消息
            </ElButton>
            <ElButton size="small" @click="editNote(row)">{{ memberNotes[row.id] ? '改备注' : '写备注' }}</ElButton>
            <ElDropdown trigger="click">
              <ElButton size="small">
                更多操作
                <ElIcon class="el-icon--right"><ArrowDown /></ElIcon>
              </ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem
                    v-if="isSuper && row.role === 'member' && row.joined"
                    @click="popupTarget = { id: row.id, name: row.display_name || row.username }"
                  >
                    单独弹窗
                  </ElDropdownItem>
                  <ElDropdownItem v-if="isSuper && row.role === 'member'" @click="moderationId = moderationId === row.id ? null : row.id">
                    纪律管理
                  </ElDropdownItem>
                  <ElDropdownItem
                    v-if="isSuper && row.role === 'member'"
                    :disabled="row.id === me || busy === row.id"
                    @click="openRoleRequest(row)"
                  >
                    申请改角色
                  </ElDropdownItem>
                  <ElDropdownItem @click="copyAccountId(row)">复制账号 ID</ElDropdownItem>
                  <ElDropdownItem @click="copyMemberInfo(row)">复制成员信息</ElDropdownItem>
                  <ElDropdownItem :disabled="!isSuper || row.id === me || busy === row.id" @click="toggleAccount(row)">
                    {{ busy === row.id ? '处理中…' : row.joined ? '暂停班级权限' : '恢复班级权限' }}
                  </ElDropdownItem>
                  <ElDropdownItem
                    v-if="isSuper && row.role === 'member'"
                    :disabled="row.id === me || busy === row.id"
                    @click="deletePosts(row)"
                  >
                    {{ busy === row.id ? '处理中…' : '删除全部帖子' }}
                  </ElDropdownItem>
                  <ElDropdownItem
                    v-if="isSuper && row.role === 'member'"
                    :disabled="row.id === me || busy === row.id"
                    @click="deleteAccount(row)"
                  >
                    {{ busy === row.id ? '处理中…' : '直接永久删除' }}
                  </ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </div>
          <span v-if="!isSuper" class="text-xs text-g-500">账号管理操作仅超级管理员可用</span>
        </div>
      </div>
      <EmptyOrPager :total="filtered.length" :page="page" :page-size="pageSize" @change="page = $event" />
    </div>

    <div class="art-card deai-card p-4">
      <div class="text-xs font-bold">管理边界说明</div>
      <p class="text-xs text-g-500 mt-2">本版的“暂停班级权限”沿用现有 set_joined 权限函数，只限制班级成员权限，不会阻止 Supabase 登录，也不等同于远程撤销会话。</p>
      <p class="text-xs text-g-500">“删除全部帖子”只删该成员的动态、表白墙与歌声墙帖子，账号本身保留；删除前会先显示数量并二次确认，操作写入审计日志。管理员账号与自己的帖子不能用这个按钮删除。</p>
      <p class="text-xs text-g-500">社区禁言、私聊禁言和全站互动限制由数据库 RLS 与受保护的管理函数执行；浏览、登录和举报能力保持独立。</p>
    </div>

    <MemberDetailDialog v-if="detailId" :member-id="detailId" :is-super="isSuper" @close="detailId = null" @changed="load" />
    <MemberModerationDialog
      v-if="moderationTarget"
      :member-id="moderationTarget.id"
      :member-name="moderationTarget.display_name || moderationTarget.username"
      @close="onModerationClose(moderationTarget.id)"
    />
    <MemberMessageDialog v-if="messageRecipients" :recipients="messageRecipients" @close="messageRecipients = null" />
    <MemberPopupDialog v-if="popupTarget" :recipient="popupTarget" :created-by="me" @close="popupTarget = null" />
    <!-- 申请改角色：只超管、只对普通成员、不能对自己；提交后走审批中心双人审批 -->
    <ElDialog v-model="roleRequestOpen" title="申请改角色" width="420px" @closed="roleRequestTarget = null">
      <div v-if="roleRequestTarget" class="mb-4 text-sm">
        将「{{ roleRequestTarget.display_name || roleRequestTarget.username }}」（@{{ roleRequestTarget.username }}）的角色改为：
      </div>
      <ElSelect v-model="roleRequestRole" style="width: 100%">
        <ElOption label="内容管理员" value="admin" />
        <ElOption label="普通成员" value="member" :disabled="roleRequestTarget?.role === 'member'" />
      </ElSelect>
      <p class="text-xs text-g-500 mt-2">改角色走审批中心双人审批：提交后需另一位超级管理员批准才生效，申请人不能批准自己的申请；申请 72 小时内有效，超时自动过期。</p>
      <ElInput v-model="roleRequestReason" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="填写申请理由（8~300 字）" class="mt-2" />
      <template #footer>
        <ElButton @click="roleRequestOpen = false">取消</ElButton>
        <ElButton type="primary" :loading="roleRequestBusy" @click="() => void submitRoleRequest()">提交申请</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { getSignedUrls } from '@/utils/media'
  // wo55-386 拼音首字母搜索：轻量首字母表（见 src/utils/pinyinInitials.ts）。
  import { matchesPinyinInitials } from '@/utils/pinyinInitials'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { ArrowDown } from '@element-plus/icons-vue'
  import { useRouter, useRoute } from 'vue-router'
  import EmptyOrPager from '../moderate/EmptyOrPager.vue'
  import MemberDetailDialog from './MemberDetailDialog.vue'
  import MemberModerationDialog from './MemberModerationDialog.vue'
  import MemberMessageDialog from './MemberMessageDialog.vue'
  import MemberPopupDialog from './MemberPopupDialog.vue'

  const router = useRouter()
  const route = useRoute()

  interface Account {
    id: string
    username: string
    display_name: string | null
    real_name: string | null
    role: string
    joined: boolean
    created_at: string
    email: string | null
    last_sign_in_at: string | null
    location: string | null
    device: string | null
    client: string | null
    client_platform: 'mobile' | 'web' | 'unknown' | null
    app_version_name: string | null
    app_version_code: number | null
    presence_updated_at: string | null
  }

  type MemberPlatform = 'mobile' | 'web' | 'unknown'
  type LastActiveBucket = 'all' | 'd7' | 'd8_30' | 'over30' | 'never'
  type JoinedDaysBucket = 'all' | 'lt30' | 'd30_90' | 'd90_180' | 'over180'
  type SortBy = 'newest' | 'recent_login' | 'least_recent_login' | 'oldest' | 'mute_remaining_asc' | 'mute_remaining_desc'
  interface ModerationActionRow {
    id: string
    action_type: string
    expires_at: string | null
    revoked_at: string | null
  }
  interface BatchModFail {
    name: string
    reason: string
  }
  interface ImportRow {
    line: number
    displayName: string
    username: string
    role: string
  }
  interface ImportError {
    line: number
    reason: string
  }
  interface ImportValidation {
    fileName: string
    total: number
    validRows: ImportRow[]
    errors: ImportError[]
  }
  interface ImportRunRow extends ImportRow {
    status: 'success' | 'failed' | 'skipped'
    code?: string
    reason?: string
  }
  interface ImportRun {
    fileName: string
    rows: ImportRunRow[]
    success: number
    failed: number
    skipped: number
    auditFailed: boolean
  }

  const SORT_OPTIONS = [
    { value: 'newest', label: '最新注册' },
    { value: 'recent_login', label: '最近上线' },
    { value: 'least_recent_login', label: '最久未活跃' },
    { value: 'oldest', label: '最早注册' },
    { value: 'mute_remaining_asc', label: '禁言剩余最短在前' },
    { value: 'mute_remaining_desc', label: '禁言剩余最长在前' }
  ] as const
  const sortOptions = [...SORT_OPTIONS]
  const BATCH_MUTE_DURATION_OPTIONS = [
    { value: '1', label: '1 小时' },
    { value: '24', label: '24 小时' },
    { value: '72', label: '3 天' },
    { value: '168', label: '7 天' },
    { value: 'unlimited', label: '长期，直到手动解除' }
  ] as const
  const batchMuteDurationOptions = [...BATCH_MUTE_DURATION_OPTIONS]
  const EXPORT_COUNT_CONFIRM_LIMIT = 200
  const DORMANT_DAYS = 30

  const ROLE_MATRIX = [
    { capability: '账号管理（改状态、删账号、删帖）', superAdmin: true, admin: false },
    { capability: '审批中心（双人审批高风险操作）', superAdmin: true, admin: false },
    { capability: '安全防护（登录异常、敏感词、会话）', superAdmin: true, admin: false },
    { capability: '安全与监控（巡检、备份、邮件）', superAdmin: true, admin: false },
    { capability: '数据分析 / 备份与恢复 / 版本发布 / 招聘', superAdmin: true, admin: false },
    { capability: '内容审核 / 表白墙 / 歌声墙 / 广播 / 反馈', superAdmin: true, admin: true },
    { capability: '公告 / 活动 / 段位 / 应用管理 / 游客管理', superAdmin: true, admin: true },
    { capability: '账户安全（改本人密码、二级密码、验证器）', superAdmin: true, admin: true }
  ]
  const roleMatrix = ROLE_MATRIX

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function stamp(value: string | null | undefined): string {
    if (!value) return '暂无记录'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '暂无记录' : date.toLocaleString()
  }

  /** 最近上线：登录时间与在线心跳较晚者（旧站 lib/lastSeen 口径）。 */
  function lastSeenAt(a: Account): string | null {
    const login = a.last_sign_in_at ? Date.parse(a.last_sign_in_at) : NaN
    const presence = a.presence_updated_at ? Date.parse(a.presence_updated_at) : NaN
    const best = Math.max(Number.isFinite(login) ? login : 0, Number.isFinite(presence) ? presence : 0)
    if (!best) return null
    return new Date(best).toISOString()
  }

  function platformOf(a: Account): MemberPlatform {
    return a.client_platform === 'mobile' ? 'mobile' : a.client_platform === 'web' ? 'web' : 'unknown'
  }

  function qqFromEmail(email: string | null): string {
    if (!email) return ''
    const m = email.trim().toLocaleLowerCase().match(/^(\d+)@qq\.com$/)
    return m ? m[1] : ''
  }

  function shanghaiDateKey(d: Date): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d)
  }

  function daysSinceJoined(createdAt: string): number | null {
    const created = Date.parse(createdAt)
    if (!Number.isFinite(created)) return null
    const today = Date.parse(shanghaiDateKey(new Date()) + 'T00:00:00+08:00')
    const start = Date.parse(shanghaiDateKey(new Date(created)) + 'T00:00:00+08:00')
    return Math.max(0, Math.round((today - start) / 864e5))
  }

  function joinedDaysLabel(createdAt: string): string {
    const days = daysSinceJoined(createdAt)
    return days === null ? '暂无记录' : `入班 ${days} 天`
  }

  function joinedAgoLabel(createdAt: string): string {
    const days = daysSinceJoined(createdAt)
    if (days === null) return '暂无记录'
    if (days === 0) return '今天注册'
    if (days < 30) return `${days} 天前`
    return `${Math.floor(days / 30)} 个月前`
  }

  function lastActiveDaysAgo(a: Account): number | null {
    const seen = lastSeenAt(a)
    if (!seen) return null
    const t = Date.parse(seen)
    if (!Number.isFinite(t)) return null
    return Math.max(0, Math.floor((Date.now() - t) / 864e5))
  }

  function muteRemainingLabel(expiresAt: number | null | undefined): string {
    if (expiresAt === undefined) return ''
    if (expiresAt === null) return '长期'
    const ms = expiresAt - Date.now()
    if (ms <= 60000) return '即将到期'
    const mins = Math.floor(ms / 60000)
    if (mins < 60) return `剩 ${mins} 分钟`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `剩 ${hours} 小时${mins % 60 ? ` ${mins % 60} 分钟` : ''}`
    const days = Math.floor(hours / 24)
    return `剩 ${days} 天${hours % 24 ? ` ${hours % 24} 小时` : ''}`
  }

  function roleLabel(role: string): string {
    return role === 'super_admin' ? '超级管理员' : role === 'admin' ? '内容管理员' : '成员'
  }

  function platformLabel(a: Account): string {
    return a.client_platform === 'mobile' ? '移动端软件' : a.client_platform === 'web' ? '网页版' : '待识别'
  }

  function clientLabel(client: string): string {
    return client.startsWith('app:')
      ? '软件版 ' + client.slice(4)
      : client.startsWith('admin:')
        ? '管理版 ' + client.slice(6)
        : '网页版'
  }

  function monthRange(monthKey: string): { from: string; to: string } {
    const [y, m] = monthKey.split('-').map(Number)
    const pad = (n: number) => String(n).padStart(2, '0')
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay)}` }
  }

  function parseCsvText(text: string): string[][] {
    const rows: string[][] = []
    let row: string[] = []
    let field = ''
    let inQuotes = false
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"'
            i++
          } else inQuotes = false
        } else field += ch
      } else if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        row.push(field)
        field = ''
      } else if (ch === '\r') {
        // 忽略回车，由换行符断行。
      } else if (ch === '\n') {
        row.push(field)
        field = ''
        rows.push(row)
        row = []
      } else field += ch
    }
    if (field !== '' || row.length > 0) {
      row.push(field)
      rows.push(row)
    }
    return rows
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

  const rows = ref<Account[]>([])
  const query = ref('')
  const status = ref<'all' | 'active' | 'disabled'>('all')
  const roleFilter = ref<'all' | 'member' | 'admin' | 'super_admin'>('all')
  const sortBy = ref<SortBy>('newest')
  const platformFilter = ref<'all' | MemberPlatform>('all')
  const joinedFrom = ref('')
  const joinedTo = ref('')
  const onlyTodayJoined = ref(false)
  const mutedById = ref<Record<string, string>>({})
  const muteExpiresById = ref<Record<string, number | null>>({})
  const mutedChecked = new Set<string>()
  const muteTick = ref(0)
  const detailId = ref<string | null>(null)
  const moderationId = ref<string | null>(null)
  const messageRecipients = ref<Array<{ id: string; name: string }> | null>(null)
  const popupTarget = ref<{ id: string; name: string } | null>(null)
  // 申请改角色：只超管可见、只对普通成员、不能对自己；走 admin_request_sensitive_action 发起审批
  const roleRequestTarget = ref<Account | null>(null)
  const roleRequestOpen = ref(false)
  const roleRequestRole = ref<'admin' | 'member'>('admin')
  const roleRequestReason = ref('')
  const roleRequestBusy = ref(false)
  const loading = ref(true)
  const loadError = ref('')
  const pinGateError = ref(false)
  const reloginBusy = ref(false)
  const busy = ref<string | null>(null)
  const selected = ref<Set<string>>(new Set())
  const page = ref(1)
  const pageSize = 25
  const batchBusy = ref(false)
  const batchMuteDuration = ref('24')
  const batchMuteReason = ref('')
  const batchModResult = ref<{ kind: 'mute' | 'unmute'; success: number; fails: BatchModFail[] } | null>(null)
  const memberNotes = ref<Record<string, string>>({})
  const onlyNoted = ref(false)
  const onlyDupQq = ref(false)
  const noteKeyword = ref('')
  const joinedDaysBucket = ref<JoinedDaysBucket>('all')
  const onlyLongMute = ref(false)
  const onlyThisMonthJoined = ref(false)
  const onlyThisWeekJoined = ref(false)
  const joinedSort = ref<'none' | 'longest' | 'shortest'>('none')
  const onlyNeverOnline = ref(false)
  const muteFilter = ref<'all' | 'muted' | 'unmuted'>('all')
  const onlyExpiringMute = ref(false)
  const avatarFilter = ref<'all' | 'with' | 'without'>('all')
  const avatarById = ref<Record<string, boolean> | null>(null)
  const avatarPathById = ref<Record<string, string>>({})
  const avatarUrlById = ref<Record<string, string>>({})
  const avatarUrlRequested = new Set<string>()
  let avatarMapTried = false
  // 手机窄屏（≤768px）改卡片列表，宽表在手机上会被横向裁切、成员列看不到。
  const isMobile = ref(false)
  let mobileQuery: MediaQueryList | null = null
  function applyMobileQuery(e: MediaQueryList | MediaQueryListEvent) {
    isMobile.value = e.matches
  }
  const lastActiveBucket = ref<LastActiveBucket>('all')
  // 手机窄屏：筛选区默认收起，只留「筛选」按钮；桌面宽屏不受影响。
  const filtersOpen = ref(false)
  const activeFilterCount = computed(() => {
    let n = 0
    if (query.value.trim()) n++
    if (noteKeyword.value.trim()) n++
    if (status.value !== 'all') n++
    if (roleFilter.value !== 'all') n++
    if (platformFilter.value !== 'all') n++
    if (muteFilter.value !== 'all') n++
    if (lastActiveBucket.value !== 'all') n++
    if (joinedDaysBucket.value !== 'all') n++
    if (onlyNoted.value) n++
    if (onlyDupQq.value) n++
    if (onlyNeverOnline.value) n++
    if (avatarFilter.value !== 'all') n++
    if (onlyLongMute.value) n++
    if (onlyExpiringMute.value) n++
    if (joinedFrom.value || joinedTo.value) n++
    if (onlyTodayJoined.value) n++
    if (onlyThisMonthJoined.value) n++
    if (onlyThisWeekJoined.value) n++
    return n
  })
  const importResult = ref<ImportValidation | null>(null)
  const importMode = ref<'dry' | 'real'>('dry')
  const importRun = ref<ImportRun | null>(null)
  const importBusy = ref(false)
  const importInputRef = ref<HTMLInputElement | null>(null)
  const isSuper = ref(false)
  const me = ref('')

  try {
    const raw = localStorage.getItem('qznb-admin-member-notes')
    const parsed = raw ? (JSON.parse(raw) as unknown) : null
    if (parsed && typeof parsed === 'object') memberNotes.value = parsed as Record<string, string>
  } catch {
    memberNotes.value = {}
  }
  watch(
    memberNotes,
    (next) => {
      try {
        localStorage.setItem('qznb-admin-member-notes', JSON.stringify(next))
      } catch {
        // 本机存储写失败不打断列表展示。
      }
    },
    { deep: true }
  )

  const statusOptions = computed<Array<{ value: 'all' | 'active' | 'disabled'; label: string }>>(() => [
    { value: 'all', label: `全部（${rows.value.length}）` },
    { value: 'active', label: `权限正常（${activeCount.value}）` },
    { value: 'disabled', label: `已暂停（${disabledCount.value}）` }
  ])
  const roleOptions = computed<Array<{ value: 'all' | 'member' | 'admin' | 'super_admin'; label: string }>>(() => [
    { value: 'all', label: `全部角色（${rows.value.length}）` },
    { value: 'member', label: `普通成员（${roleCounts.value.member}）` },
    { value: 'admin', label: `内容管理员（${roleCounts.value.admin}）` },
    { value: 'super_admin', label: `超级管理员（${roleCounts.value.super_admin}）` }
  ])
  const platformOptions = computed<Array<{ value: 'all' | MemberPlatform; label: string }>>(() => [
    { value: 'all', label: `全部平台（${rows.value.length}）` },
    { value: 'mobile', label: `移动端软件（${platformCounts.value.mobile}）` },
    { value: 'web', label: `网页版（${platformCounts.value.web}）` },
    { value: 'unknown', label: `待识别（${platformCounts.value.unknown}）` }
  ])
  const muteOptions = computed<Array<{ value: 'all' | 'muted' | 'unmuted'; label: string }>>(() => [
    { value: 'all', label: `全部成员（${rows.value.length}）` },
    { value: 'muted', label: `禁言中（${mutedCount.value}）` },
    { value: 'unmuted', label: `未禁言（${rows.value.length - mutedCount.value}）` }
  ])
  const lastActiveOptions = computed<Array<{ value: LastActiveBucket; label: string }>>(() => [
    { value: 'all', label: `全部成员（${rows.value.length}）` },
    { value: 'd7', label: `7 天内（${lastActiveBucketCounts.value.d7}）` },
    { value: 'd8_30', label: `8–30 天（${lastActiveBucketCounts.value.d8_30}）` },
    { value: 'over30', label: `超 30 天（${lastActiveBucketCounts.value.over30}）` },
    { value: 'never', label: `从未上线（${lastActiveBucketCounts.value.never}）` }
  ])
  const joinedDaysOptions = computed<Array<{ value: JoinedDaysBucket; label: string }>>(() => [
    { value: 'all', label: `全部成员（${rows.value.length}）` },
    { value: 'lt30', label: `30 天内（${joinedDaysBucketCounts.value.lt30}）` },
    { value: 'd30_90', label: `30–90 天（${joinedDaysBucketCounts.value.d30_90}）` },
    { value: 'd90_180', label: `90–180 天（${joinedDaysBucketCounts.value.d90_180}）` },
    { value: 'over180', label: `180 天以上（${joinedDaysBucketCounts.value.over180}）` }
  ])

  async function load() {
    loading.value = true
    loadError.value = ''
    pinGateError.value = false
    const { data, error } = await supabase.rpc('admin_member_accounts')
    loading.value = false
    if (error) {
      const msg = errMsg(error)
      pinGateError.value = msg.toLowerCase().includes('forbidden')
      loadError.value = pinGateError.value
        ? '二级 PIN 未验证或已过期：请重新登录并验证 6 位二级 PIN 后再试。'
        : '账号资料加载失败：' + msg
      return
    }
    rows.value = (data ?? []) as Account[]
  }

  /** 二级 PIN 未验证/已过期时退出当前会话，回登录页重新验证。 */
  async function reverifyPin() {
    if (reloginBusy.value) return
    reloginBusy.value = true
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch {
      // 退出失败也不拦回登录页。
    } finally {
      reloginBusy.value = false
    }
    await router.push({ name: 'Login' })
  }

  onMounted(async () => {
    const { data: role } = await supabase.rpc('my_role')
    isSuper.value = role === 'super_admin'
    const {
      data: { user }
    } = await supabase.auth.getUser()
    me.value = user?.id ?? ''
    // 审核中心/反馈「跳成员管理」带 ?q=<用户 id 或账号>，落到搜索框直接定位该成员。
    const q = route.query.q
    if (typeof q === 'string' && q.trim()) query.value = q.trim()
    await load()
    mobileQuery = window.matchMedia('(max-width: 768px)')
    applyMobileQuery(mobileQuery)
    mobileQuery.addEventListener('change', applyMobileQuery)
  })

  onUnmounted(() => {
    mobileQuery?.removeEventListener('change', applyMobileQuery)
  })

  async function ensureAvatarMap() {
    if (avatarById.value) return
    try {
      const { data, error } = await supabase.from('profiles').select('id, avatar_path').limit(1000)
      if (error) throw error
      const map: Record<string, boolean> = {}
      const paths: Record<string, string> = {}
      ;((data ?? []) as Array<{ id: string; avatar_path: string | null }>).forEach((row) => {
        map[row.id] = Boolean(row.avatar_path && row.avatar_path.trim())
        if (row.avatar_path && row.avatar_path.trim()) paths[row.id] = row.avatar_path.trim()
      })
      avatarById.value = map
      avatarPathById.value = paths
    } catch {
      ElMessage.error('头像信息读取失败，有头像筛选未生效，请稍后重试。')
    }
  }

  /** 手机卡片头像：只给当前页有头像的成员签一次名，失败时留空走首字母兜底。 */
  async function ensureAvatarUrls() {
    if (!isMobile.value) return
    if (!avatarById.value && !avatarMapTried) {
      avatarMapTried = true
      await ensureAvatarMap()
    }
    const paths = shown.value
      .map((a) => avatarPathById.value[a.id])
      .filter((p): p is string => !!p && !avatarUrlRequested.has(p))
    if (!paths.length) return
    paths.forEach((p) => avatarUrlRequested.add(p))
    try {
      const urls = await getSignedUrls('avatars', paths)
      const pathToId: Record<string, string> = {}
      Object.entries(avatarPathById.value).forEach(([id, path]) => {
        pathToId[path] = id
      })
      const next = { ...avatarUrlById.value }
      Object.entries(urls).forEach(([path, url]) => {
        const id = pathToId[path]
        if (id) next[id] = url
      })
      avatarUrlById.value = next
    } catch {
      // 签名失败不打断列表展示，卡片走首字母兜底。
    }
  }

  function onAvatarError(id: string) {
    const next = { ...avatarUrlById.value }
    delete next[id]
    avatarUrlById.value = next
  }

  function toggleAvatarFilter(v: 'with' | 'without') {
    avatarFilter.value = avatarFilter.value === v ? 'all' : v
    void ensureAvatarMap()
  }

  function toggleTodayJoined() {
    const next = !onlyTodayJoined.value
    onlyTodayJoined.value = next
    if (next) {
      joinedFrom.value = ''
      joinedTo.value = ''
      onlyThisMonthJoined.value = false
    }
  }

  function toggleThisMonthJoined() {
    const next = !onlyThisMonthJoined.value
    onlyThisMonthJoined.value = next
    if (next) {
      joinedFrom.value = ''
      joinedTo.value = ''
      onlyTodayJoined.value = false
    }
  }

  function onDateRangeChange() {
    if (joinedFrom.value || joinedTo.value) {
      onlyTodayJoined.value = false
      onlyThisMonthJoined.value = false
    }
  }

  function clearRoleStatus() {
    status.value = 'all'
    roleFilter.value = 'all'
  }

  function toggleCreatedSort() {
    sortBy.value = sortBy.value === 'newest' ? 'oldest' : 'newest'
  }

  function toggleLastSeenSort() {
    sortBy.value = sortBy.value === 'recent_login' ? 'least_recent_login' : 'recent_login'
  }

  function toggleMuteRemainingSort() {
    sortBy.value = sortBy.value === 'mute_remaining_asc' ? 'mute_remaining_desc' : 'mute_remaining_asc'
  }

  function cycleJoinedSort() {
    joinedSort.value = joinedSort.value === 'none' ? 'longest' : joinedSort.value === 'longest' ? 'shortest' : 'none'
  }

  function clearAllFilters() {
    query.value = ''
    status.value = 'all'
    roleFilter.value = 'all'
    platformFilter.value = 'all'
    muteFilter.value = 'all'
    onlyNoted.value = false
    onlyDupQq.value = false
    onlyTodayJoined.value = false
    joinedFrom.value = ''
    joinedTo.value = ''
    noteKeyword.value = ''
    onlyNeverOnline.value = false
    avatarFilter.value = 'all'
    lastActiveBucket.value = 'all'
    onlyExpiringMute.value = false
    joinedDaysBucket.value = 'all'
    onlyLongMute.value = false
    onlyThisMonthJoined.value = false
    onlyThisWeekJoined.value = false
    joinedSort.value = 'none'
    sortBy.value = 'newest'
    ElMessage.success('已清空全部筛选与排序，恢复默认列表。')
  }

  const activeCount = computed(() => rows.value.filter((r) => r.joined).length)
  const disabledCount = computed(() => rows.value.length - activeCount.value)
  const roleCounts = computed(() => {
    const counts = { super_admin: 0, admin: 0, member: 0 }
    rows.value.forEach((r) => {
      if (r.role in counts) counts[r.role as keyof typeof counts]++
    })
    return counts
  })
  const platformCounts = computed(() => {
    const counts: Record<MemberPlatform, number> = { mobile: 0, web: 0, unknown: 0 }
    rows.value.forEach((r) => {
      counts[platformOf(r)]++
    })
    return counts
  })
  const mutedCount = computed(() => rows.value.filter((r) => mutedById.value[r.id]).length)
  const neverOnlineCount = computed(() => rows.value.filter((r) => !lastSeenAt(r)).length)
  const todayJoinedCount = computed(() => {
    const todayKey = shanghaiDateKey(new Date())
    return rows.value.filter((r) => {
      const created = Date.parse(r.created_at)
      return Number.isFinite(created) && shanghaiDateKey(new Date(created)) === todayKey
    }).length
  })
  const thisMonthJoinedCount = computed(() => {
    const monthKey = shanghaiDateKey(new Date()).slice(0, 7)
    return rows.value.filter((r) => {
      const created = Date.parse(r.created_at)
      return Number.isFinite(created) && shanghaiDateKey(new Date(created)).slice(0, 7) === monthKey
    }).length
  })
  const thisWeekJoinedCount = computed(() => {
    const cutoff = Date.now() - 7 * 864e5
    return rows.value.filter((r) => {
      const created = Date.parse(r.created_at)
      return Number.isFinite(created) && created >= cutoff
    }).length
  })
  const lastActiveBucketCounts = computed(() => {
    const counts = { d7: 0, d8_30: 0, over30: 0, never: 0 }
    rows.value.forEach((r) => {
      const days = lastActiveDaysAgo(r)
      if (days === null) counts.never++
      else if (days <= 7) counts.d7++
      else if (days <= 30) counts.d8_30++
      else counts.over30++
    })
    return counts
  })
  const joinedDaysBucketCounts = computed(() => {
    const counts = { lt30: 0, d30_90: 0, d90_180: 0, over180: 0 }
    rows.value.forEach((r) => {
      const days = daysSinceJoined(r.created_at)
      if (days === null) return
      if (days < 30) counts.lt30++
      else if (days < 90) counts.d30_90++
      else if (days < 180) counts.d90_180++
      else counts.over180++
    })
    return counts
  })
  const dupQqGroups = computed(() => {
    const byQq = new Map<string, Account[]>()
    rows.value.forEach((r) => {
      const qq = qqFromEmail(r.email)
      if (!qq) return
      const list = byQq.get(qq) ?? []
      list.push(r)
      byQq.set(qq, list)
    })
    return [...byQq.entries()]
      .filter(([, list]) => list.length >= 2)
      .map(([qq, members]) => ({ qq, members }))
  })
  const dupQqIds = computed(() => {
    const ids = new Set<string>()
    dupQqGroups.value.forEach((g) => g.members.forEach((m) => ids.add(m.id)))
    return ids
  })
  const expiringMuteMembers = computed(() => {
    const now = Date.now()
    const limit = now + 24 * 3600 * 1000
    return rows.value.filter((r) => {
      if (!mutedById.value[r.id]) return false
      const exp = muteExpiresById.value[r.id]
      return typeof exp === 'number' && exp > now && exp <= limit
    })
  })
  const expiringMuteIds = computed(() => new Set(expiringMuteMembers.value.map((r) => r.id)))
  const longMuteMembers = computed(() => {
    const limit = Date.now() + 30 * 864e5
    return rows.value.filter((r) => {
      if (!mutedById.value[r.id]) return false
      const exp = muteExpiresById.value[r.id]
      if (exp === null) return true
      return typeof exp === 'number' && exp > limit
    })
  })
  const longMuteIds = computed(() => new Set(longMuteMembers.value.map((r) => r.id)))
  const avatarCounts = computed(() => {
    if (!avatarById.value) return null
    let withAvatar = 0
    rows.value.forEach((r) => {
      if (avatarById.value?.[r.id]) withAvatar++
    })
    return { withAvatar, withoutAvatar: rows.value.length - withAvatar }
  })
  const dormantMembers = computed(() => {
    const cutoff = Date.now() - DORMANT_DAYS * 864e5
    return rows.value.filter((r) => {
      const seen = lastSeenAt(r)
      if (!seen) return true
      const t = Date.parse(seen)
      return !Number.isFinite(t) || t < cutoff
    })
  })
  const monthGroups = computed(() => {
    const counts = new Map<string, number>()
    rows.value.forEach((r) => {
      const created = Date.parse(r.created_at)
      if (!Number.isFinite(created)) return
      const key = shanghaiDateKey(new Date(created)).slice(0, 7)
      counts.set(key, (counts.get(key) ?? 0) + 1)
    })
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  })

  const filtered = computed(() => {
    const q = query.value.trim().toLocaleLowerCase()
    const fromTime = joinedFrom.value ? Date.parse(joinedFrom.value + 'T00:00:00') : NaN
    const toTime = joinedTo.value ? Date.parse(joinedTo.value + 'T23:59:59') : NaN
    const todayKey = shanghaiDateKey(new Date())
    const matched = rows.value.filter((r) => {
      if (status.value === 'active' && !r.joined) return false
      if (status.value === 'disabled' && r.joined) return false
      if (roleFilter.value !== 'all' && r.role !== roleFilter.value) return false
      if (platformFilter.value !== 'all' && platformOf(r) !== platformFilter.value) return false
      if (muteFilter.value === 'muted' && !mutedById.value[r.id]) return false
      if (muteFilter.value === 'unmuted' && mutedById.value[r.id]) return false
      if (onlyNoted.value && !(memberNotes.value[r.id] ?? '').trim()) return false
      const noteQ = noteKeyword.value.trim().toLocaleLowerCase()
      if (
        noteQ &&
        !((memberNotes.value[r.id] ?? '').toLocaleLowerCase().includes(noteQ) ||
          (r.username ?? '').toLocaleLowerCase().includes(noteQ))
      )
        return false
      if (onlyNeverOnline.value && lastSeenAt(r)) return false
      if (avatarFilter.value !== 'all' && avatarById.value) {
        if (avatarFilter.value === 'with' && !avatarById.value[r.id]) return false
        if (avatarFilter.value === 'without' && avatarById.value[r.id]) return false
      }
      if (lastActiveBucket.value !== 'all') {
        const days = lastActiveDaysAgo(r)
        if (lastActiveBucket.value === 'd7' && !(days !== null && days <= 7)) return false
        if (lastActiveBucket.value === 'd8_30' && !(days !== null && days > 7 && days <= 30)) return false
        if (lastActiveBucket.value === 'over30' && !(days !== null && days > 30)) return false
        if (lastActiveBucket.value === 'never' && days !== null) return false
      }
      if (onlyDupQq.value && !dupQqIds.value.has(r.id)) return false
      const created = Date.parse(r.created_at)
      if (onlyTodayJoined.value && (!Number.isFinite(created) || shanghaiDateKey(new Date(created)) !== todayKey)) return false
      if (Number.isFinite(fromTime) && (!Number.isFinite(created) || created < fromTime)) return false
      if (Number.isFinite(toTime) && (!Number.isFinite(created) || created > toTime)) return false
      if (onlyExpiringMute.value && !expiringMuteIds.value.has(r.id)) return false
      if (onlyLongMute.value && !longMuteIds.value.has(r.id)) return false
      if (joinedDaysBucket.value !== 'all') {
        const days = daysSinceJoined(r.created_at)
        if (days === null) return false
        if (joinedDaysBucket.value === 'lt30' && !(days < 30)) return false
        if (joinedDaysBucket.value === 'd30_90' && !(days >= 30 && days < 90)) return false
        if (joinedDaysBucket.value === 'd90_180' && !(days >= 90 && days < 180)) return false
        if (joinedDaysBucket.value === 'over180' && !(days >= 180)) return false
      }
      if (onlyThisMonthJoined.value) {
        const monthKey = shanghaiDateKey(new Date()).slice(0, 7)
        if (!Number.isFinite(created) || shanghaiDateKey(new Date(created)).slice(0, 7) !== monthKey) return false
      }
      if (onlyThisWeekJoined.value) {
        const cutoff = Date.now() - 7 * 864e5
        if (!Number.isFinite(created) || created < cutoff) return false
      }
      if (!q) return true
      // wo55-386 拼音首字母搜索：原文子串命中即显示；输入为拉丁字母时，
      // 再把真实姓名/显示名按字转首字母后做前缀/子串匹配（如 wz 匹配王志、w 匹配所有王姓）。
      const hay = [r.username, r.display_name ?? '', r.real_name ?? '', r.email ?? '', r.id, qqFromEmail(r.email)]
        .join(' ')
        .toLocaleLowerCase()
      if (hay.includes(q)) return true
      if (/^[a-z]+$/.test(q)) {
        return matchesPinyinInitials(q, r.display_name ?? '') || matchesPinyinInitials(q, r.real_name ?? '')
      }
      return false
    })
    const time = (value: string | null) => {
      const parsed = value ? Date.parse(value) : 0
      return Number.isFinite(parsed) ? parsed : 0
    }
    return matched.sort((a, b) => {
      if (joinedSort.value !== 'none') {
        const da = daysSinceJoined(a.created_at)
        const db = daysSinceJoined(b.created_at)
        if (da === null && db === null) return 0
        if (da === null) return 1
        if (db === null) return -1
        return joinedSort.value === 'longest' ? db - da : da - db
      }
      if (sortBy.value === 'recent_login') return time(lastSeenAt(b)) - time(lastSeenAt(a))
      if (sortBy.value === 'least_recent_login') return time(lastSeenAt(a)) - time(lastSeenAt(b))
      if (sortBy.value === 'oldest') return time(a.created_at) - time(b.created_at)
      if (sortBy.value === 'mute_remaining_asc' || sortBy.value === 'mute_remaining_desc') {
        const remaining = (account: Account): number | null => {
          if (!mutedById.value[account.id]) return null
          const exp = muteExpiresById.value[account.id]
          if (exp === undefined || exp === null) return Infinity
          return Math.max(0, exp - Date.now())
        }
        const ra = remaining(a)
        const rb = remaining(b)
        if (ra === null && rb === null) return time(b.created_at) - time(a.created_at)
        if (ra === null) return 1
        if (rb === null) return -1
        return sortBy.value === 'mute_remaining_asc' ? ra - rb : rb - ra
      }
      return time(b.created_at) - time(a.created_at)
    })
  })

  watch(
    [query, status, roleFilter, platformFilter, sortBy, joinedFrom, joinedTo, muteFilter, onlyNoted, onlyDupQq, onlyTodayJoined, noteKeyword, onlyNeverOnline, avatarFilter, lastActiveBucket, onlyExpiringMute, joinedDaysBucket, onlyLongMute, onlyThisMonthJoined, onlyThisWeekJoined, joinedSort],
    () => {
      page.value = 1
    }
  )

  const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))
  const shown = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
  const selectedInFiltered = computed(() => filtered.value.filter((a) => selected.value.has(a.id)))
  const selectedNotMe = computed(() => filtered.value.filter((a) => selected.value.has(a.id) && a.id !== me.value))
  const pageOperable = computed(() => shown.value.filter((a) => a.role === 'member' && a.id !== me.value))
  const allPageSelected = computed(
    () => pageOperable.value.length > 0 && pageOperable.value.every((a) => selected.value.has(a.id))
  )
  const moderationTarget = computed(() => rows.value.find((a) => a.id === moderationId.value && a.role === 'member') ?? null)

  function isRowSelectable(row: Account): boolean {
    return row.id !== me.value && row.role === 'member'
  }

  function onTableSelectionChange(selection: Account[]) {
    // el-table 的 selection-change 只含本页选中行：与已有选择合并，取消的从集合里去掉。
    const pageIds = new Set(shown.value.map((a) => a.id))
    const next = new Set(selected.value)
    shown.value.forEach((a) => {
      if (pageIds.has(a.id)) next.delete(a.id)
    })
    selection.forEach((a) => next.add(a.id))
    selected.value = next
  }

  function toggleSelectPage(checked: boolean | string | number) {
    const next = new Set(selected.value)
    if (checked) pageOperable.value.forEach((a) => next.add(a.id))
    else pageOperable.value.forEach((a) => next.delete(a.id))
    selected.value = next
  }

  /** 手机卡片单选：复用批量栏同一 selected 集合，不可选成员不响应。 */
  function toggleSelectOne(row: Account, checked: boolean | string | number) {
    if (!isRowSelectable(row)) return
    const next = new Set(selected.value)
    if (checked) next.add(row.id)
    else next.delete(row.id)
    selected.value = next
  }

  function selectPage() {
    const next = new Set(selected.value)
    pageOperable.value.forEach((a) => next.add(a.id))
    selected.value = next
  }

  function selectFiltered() {
    const next = new Set(selected.value)
    filtered.value
      .filter((a) => a.role === 'member' && a.id !== me.value)
      .forEach((a) => next.add(a.id))
    selected.value = next
  }

  // 只查当前页普通成员的禁言状态：复用已有 admin_member_moderation RPC，每人每会话最多查一次。
  watch(
    [shown, muteTick],
    async () => {
      const targets = shown.value.filter((a) => a.role === 'member' && !mutedChecked.has(a.id)).map((a) => a.id)
      if (!targets.length) return
      const now = Date.now()
      const found: Record<string, string> = {}
      const expires: Record<string, number | null> = {}
      for (const id of targets) {
        mutedChecked.add(id)
        try {
          const { data } = await supabase.rpc('admin_member_moderation', { p_target_user_id: id })
          const payload = data as unknown as { actions?: ModerationActionRow[] } | null
          const active = (payload?.actions ?? []).find(
            (action) =>
              action.action_type !== 'warning' && !action.revoked_at && (!action.expires_at || Date.parse(action.expires_at) > now)
          )
          if (active) {
            found[id] =
              active.action_type === 'chat_mute' ? '私聊禁言中' : active.action_type === 'interaction_suspend' ? '互动受限' : '禁言中'
            const exp = active.expires_at ? Date.parse(active.expires_at) : NaN
            expires[id] = Number.isFinite(exp) ? exp : null
          }
        } catch {
          // 查不到就当没有禁言，不打断列表展示。
        }
      }
      if (Object.keys(found).length > 0) {
        mutedById.value = { ...mutedById.value, ...found }
        muteExpiresById.value = { ...muteExpiresById.value, ...expires }
      }
    },
    { immediate: true }
  )

  // 手机卡片头像：翻页或切到手机视图时，给当前页有头像的成员签一次名。
  watch(
    [shown, isMobile],
    () => {
      void ensureAvatarUrls()
    }
  )

  function onModerationClose(id: string) {
    moderationId.value = null
    mutedChecked.delete(id)
    const nextMuted = { ...mutedById.value }
    delete nextMuted[id]
    mutedById.value = nextMuted
    const nextExp = { ...muteExpiresById.value }
    delete nextExp[id]
    muteExpiresById.value = nextExp
    muteTick.value++
  }

  function openMessageForOne(row: Account) {
    messageRecipients.value = [{ id: row.id, name: row.display_name || row.username }]
  }

  function openRoleRequest(row: Account) {
    if (!isSuper.value || row.role !== 'member' || row.id === me.value) return
    roleRequestTarget.value = row
    roleRequestRole.value = 'admin'
    roleRequestReason.value = ''
    roleRequestOpen.value = true
  }

  async function submitRoleRequest() {
    const target = roleRequestTarget.value
    if (!target) return
    const reason = roleRequestReason.value.trim()
    if (reason.length < 8 || reason.length > 300) {
      ElMessage.warning('请填写 8~300 字的申请理由。')
      return
    }
    roleRequestBusy.value = true
    const { error } = await supabase.rpc('admin_request_sensitive_action', {
      p_action_type: 'set_role',
      p_target_user_id: target.id,
      p_requested_role: roleRequestRole.value,
      p_reason: reason,
    })
    roleRequestBusy.value = false
    if (error) {
      ElMessage.error(`提交申请失败：${errMsg(error)}`)
      return
    }
    roleRequestOpen.value = false
    await ElMessageBox.confirm('申请已提交，需另一位超级管理员批准后才生效；申请 72 小时内有效。', '申请已提交', {
      confirmButtonText: '去审批中心查看',
      cancelButtonText: '留在本页',
      type: 'success',
    })
      .then(() => {
        void router.push({ path: '/admin/approvals' })
      })
      .catch(() => undefined)
  }

  function openMessageForSelected() {
    const recipients = filtered.value
      .filter((a) => selected.value.has(a.id) && a.role === 'member' && a.joined)
      .map((a) => ({ id: a.id, name: a.display_name || a.username }))
    if (recipients.length > 100) {
      ElMessage.warning('每次最多向 100 位成员发送消息，请减少选中人数后重试。')
      return
    }
    if (!recipients.length) {
      ElMessage.warning('没有可发送消息的选中成员。')
      return
    }
    messageRecipients.value = recipients
  }

  async function toggleAccount(account: Account) {
    if (!isSuper.value) {
      ElMessage.warning('账号禁用/恢复仅限超级管理员操作。')
      return
    }
    if (account.id === me.value) {
      ElMessage.warning('不能禁用自己的账号。')
      return
    }
    const next = !account.joined
    const verb = next ? '恢复班级权限' : '暂停班级权限'
    if (
      !(await confirmIt(
        `${verb}账号「${account.display_name || account.username}」？${next ? '' : '暂停后将失去班级成员权限，但不会阻止其登录认证。'}`,
        !next,
        verb
      ))
    )
      return
    busy.value = account.id
    const { error } = await supabase.rpc('set_joined', { target: account.id, j: next })
    busy.value = null
    if (error) {
      ElMessage.error(`${verb}失败：${errMsg(error)}`)
      return
    }
    ElMessage.success(`已${verb}账号。`)
    await load()
  }

  async function batchSetJoined(joined: boolean) {
    if (!isSuper.value) {
      ElMessage.warning('批量账号操作仅限超级管理员。')
      return
    }
    const targets = filtered.value.filter(
      (a) => selected.value.has(a.id) && a.role === 'member' && a.id !== me.value && a.joined !== joined
    )
    if (!targets.length) {
      ElMessage.warning('没有可执行的选中账号。')
      return
    }
    const verb = joined ? '恢复班级权限' : '暂停班级权限'
    if (!(await confirmIt('确认' + verb + '选中的 ' + targets.length + ' 个账号？不会处理当前登录账号。', !joined, verb))) return
    batchBusy.value = true
    let success = 0
    let failed = 0
    for (const account of targets) {
      const { error } = await supabase.rpc('set_joined', { target: account.id, j: joined })
      if (error) failed++
      else success++
    }
    batchBusy.value = false
    selected.value = new Set()
    await load()
    ElMessage.success('批量' + verb + '完成：成功 ' + success + ' 个，失败 ' + failed + ' 个。')
  }

  function batchModFailDetail(fails: BatchModFail[]): string {
    if (!fails.length) return ''
    const shownFails = fails.slice(0, 10).map((f) => `${f.name}：${f.reason}`).join('\n')
    const extra = fails.length > 10 ? `\n另有 ${fails.length - 10} 条失败未列出。` : ''
    return `\n失败名单：\n${shownFails}${extra}`
  }

  async function batchMute() {
    if (!isSuper.value) {
      ElMessage.warning('批量禁言仅限超级管理员操作。')
      return
    }
    const targets = filtered.value.filter((a) => selected.value.has(a.id) && a.role === 'member' && a.id !== me.value)
    if (!targets.length) {
      ElMessage.warning('没有可批量禁言的选中成员。')
      return
    }
    const reason = batchMuteReason.value.trim()
    if (reason.length < 8) {
      ElMessage.warning('请填写至少 8 个字的处理原因。')
      return
    }
    const durationLabel = BATCH_MUTE_DURATION_OPTIONS.find((o) => o.value === batchMuteDuration.value)?.label ?? ''
    if (
      !(await confirmIt(
        `确认对选中的 ${targets.length} 位成员执行社区禁言（${durationLabel}）吗？禁言期间不可发布动态、评论与留言。`,
        true,
        '确认批量禁言'
      ))
    )
      return
    batchBusy.value = true
    let success = 0
    const fails: BatchModFail[] = []
    const mutedOk: string[] = []
    for (const account of targets) {
      const params: Record<string, unknown> = {
        p_target_user_id: account.id,
        p_action_type: 'community_mute',
        p_reason: reason
      }
      if (batchMuteDuration.value !== 'unlimited') params.p_duration_hours = Number(batchMuteDuration.value)
      const { error } = await supabase.rpc('admin_apply_member_moderation', params)
      if (error) fails.push({ name: account.display_name || account.username, reason: errMsg(error) })
      else {
        success++
        mutedOk.push(account.id)
      }
    }
    batchBusy.value = false
    if (mutedOk.length > 0) {
      mutedOk.forEach((id) => mutedChecked.add(id))
      const next = { ...mutedById.value }
      mutedOk.forEach((id) => {
        next[id] = '禁言中'
      })
      mutedById.value = next
    }
    batchModResult.value = { kind: 'mute', success, fails }
    selected.value = new Set()
    ElMessage.success(`批量禁言完成：成功 ${success} 个，失败 ${fails.length} 个。${batchModFailDetail(fails)}`)
  }

  async function batchUnmute() {
    if (!isSuper.value) {
      ElMessage.warning('批量解禁仅限超级管理员操作。')
      return
    }
    const targets = filtered.value.filter((a) => selected.value.has(a.id) && a.role === 'member' && a.id !== me.value)
    if (!targets.length) {
      ElMessage.warning('没有可批量解禁的选中成员。')
      return
    }
    if (
      !(await confirmIt(
        `确认批量解除选中的 ${targets.length} 位成员的社区禁言吗？只解除当前生效中的社区禁言，其他类型限制不动。`,
        false,
        '确认批量解禁'
      ))
    )
      return
    let reason = ''
    try {
      const { value } = await ElMessageBox.prompt('填写解除原因（至少 8 个字）', '批量解禁', {
        confirmButtonText: '确认解禁',
        cancelButtonText: '取消',
        inputPlaceholder: '说明为什么批量解除社区禁言'
      })
      reason = (value ?? '').trim()
    } catch {
      return
    }
    if (reason.length < 8) {
      ElMessage.warning('未解禁：请填写至少 8 个字的解除原因。')
      return
    }
    batchBusy.value = true
    let success = 0
    const fails: BatchModFail[] = []
    const clearedIds: string[] = []
    for (const account of targets) {
      const label = account.display_name || account.username
      const { data, error: loadError } = await supabase.rpc('admin_member_moderation', { p_target_user_id: account.id })
      if (loadError) {
        fails.push({ name: label, reason: errMsg(loadError) })
        continue
      }
      const payload = data as unknown as { actions?: ModerationActionRow[] }
      const now = Date.now()
      const active = (payload?.actions ?? []).filter(
        (action) =>
          action.action_type === 'community_mute' && !action.revoked_at && (!action.expires_at || Date.parse(action.expires_at) > now)
      )
      if (!active.length) {
        fails.push({ name: label, reason: '当前没有生效中的社区禁言' })
        clearedIds.push(account.id)
        continue
      }
      let ok = true
      for (const action of active) {
        const { error } = await supabase.rpc('admin_revoke_member_moderation', {
          p_action_id: action.id,
          p_reason: reason
        })
        if (error) {
          fails.push({ name: label, reason: errMsg(error) })
          ok = false
          break
        }
      }
      if (ok) {
        success++
        clearedIds.push(account.id)
      }
    }
    batchBusy.value = false
    if (clearedIds.length > 0) {
      clearedIds.forEach((id) => mutedChecked.add(id))
      const next = { ...mutedById.value }
      clearedIds.forEach((id) => {
        delete next[id]
      })
      mutedById.value = next
    }
    batchModResult.value = { kind: 'unmute', success, fails }
    selected.value = new Set()
    ElMessage.success(`批量解禁完成：成功 ${success} 个，失败 ${fails.length} 个。${batchModFailDetail(fails)}`)
  }

  function notifySelectedMembers() {
    if (!isSuper.value) {
      ElMessage.warning('批量发通知仅限超级管理员操作。')
      return
    }
    const targets = filtered.value.filter((a) => selected.value.has(a.id) && a.id !== me.value)
    if (!targets.length) {
      ElMessage.warning('没有可发通知的选中成员。')
      return
    }
    try {
      localStorage.setItem('qznb-admin-notify-recipients', JSON.stringify(targets.map((a) => a.id)))
    } catch {
      ElMessage.error('本机存储不可用，无法把收件人带到通知中心。')
      return
    }
    selected.value = new Set()
    ElMessage.success(`已选 ${targets.length} 位成员，正在打开通知中心填写通知。`)
    void router.push({ name: 'Notifications' })
  }

  // wo55-387 给沉寂成员发通知：复用 notifySelectedMembers（wo55-133）的超管门控、
  // 提示文案与 handoff 口径——写 localStorage 'qznb-admin-notify-recipients' 后跳通知中心；
  // 收件人为全部沉寂成员（dormantMembers，不含本人，与已选发通知一致）。
  function notifyDormantMembers() {
    if (!isSuper.value) {
      ElMessage.warning('批量发通知仅限超级管理员操作。')
      return
    }
    const targets = dormantMembers.value.filter((a) => a.id !== me.value)
    if (!targets.length) {
      ElMessage.warning('当前没有沉寂成员（30 天未上线，含从未上线）。')
      return
    }
    try {
      localStorage.setItem('qznb-admin-notify-recipients', JSON.stringify(targets.map((a) => a.id)))
    } catch {
      ElMessage.error('本机存储不可用，无法把收件人带到通知中心。')
      return
    }
    ElMessage.success(`已选 ${targets.length} 位沉寂成员，正在打开通知中心填写通知。`)
    void router.push({ name: 'Notifications' })
  }

  async function editNote(row: Account) {
    let value = ''
    try {
      const res = await ElMessageBox.prompt('写备注（仅保存在本机浏览器，不写数据库；留空保存即清除备注）', '成员备注', {
        confirmButtonText: '保存备注',
        cancelButtonText: '取消',
        inputValue: memberNotes.value[row.id] ?? '',
        inputPlaceholder: '写备注…',
        inputValidator: (v) => (v.length <= 200 ? true : '备注最多 200 字')
      })
      value = res.value ?? ''
    } catch {
      return
    }
    const text = value.trim()
    const next = { ...memberNotes.value }
    if (text) next[row.id] = text
    else delete next[row.id]
    memberNotes.value = next
    ElMessage.success(text ? '已保存成员备注（仅保存在本机浏览器）。' : '已清除该成员备注。')
  }

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
  }

  function exportAccounts(accounts: Account[], scope: 'filtered' | 'selected' | 'dormant') {
    if (!accounts.length) {
      ElMessage.warning(
        scope === 'selected' ? '当前筛选中没有已选成员。' : scope === 'dormant' ? '当前没有沉寂成员。' : '当前筛选没有可导出的账号。'
      )
      return
    }
    const header = [
      '显示名称',
      '用户名',
      'QQ 号',
      '角色',
      '账号状态',
      '最近使用平台',
      '注册时间',
      '入班天数',
      '注册月份',
      '最近上线',
      '最后活跃',
      '最后活跃距今天数',
      '禁言状态',
      '禁言剩余时长',
      '备注',
      '账号 ID'
    ]
    const exportRows = [
      header,
      ...accounts.map((account) => [
        account.display_name || account.username,
        account.username,
        qqFromEmail(account.email),
        account.role,
        account.joined ? '权限正常' : '班级权限已暂停',
        platformLabel(account),
        account.created_at,
        (() => {
          const days = daysSinceJoined(account.created_at)
          return days === null ? '未统计' : String(days)
        })(),
        (() => {
          const created = Date.parse(account.created_at)
          return Number.isFinite(created) ? shanghaiDateKey(new Date(created)).slice(0, 7) : '未统计'
        })(),
        lastSeenAt(account) || '',
        lastSeenAt(account) ? stamp(lastSeenAt(account)) : '从未上线',
        (() => {
          const days = lastActiveDaysAgo(account)
          return days === null ? '从未上线' : String(days)
        })(),
        mutedById.value[account.id] ?? (mutedChecked.has(account.id) ? '未禁言' : '未核查'),
        mutedById.value[account.id]
          ? muteRemainingLabel(muteExpiresById.value[account.id]) || '未统计'
          : mutedChecked.has(account.id)
            ? '未禁言'
            : '未核查',
        memberNotes.value[account.id] ?? '',
        account.id
      ])
    ]
    const csv =
      '\uFEFF' +
      exportRows.map((row) => row.map((value) => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n')
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), 'qznb-members-' + scope + '-' + new Date().toISOString().slice(0, 10) + '.csv')
    ElMessage.success(
      '已导出 ' + accounts.length + ' 条基础账号记录（含 QQ 号、入班天数、注册月份、最后活跃距今天数、禁言状态、禁言剩余时长、备注与账号 ID），不包含邮箱；QQ 号按 QQ 邮箱派生，非 QQ 邮箱留空。'
    )
    void logAdminAction('member_export', { count: accounts.length, scope: scope + '_basic_fields' })
  }

  function exportAccountsJson(accounts: Account[], scope: 'filtered' | 'selected') {
    if (!accounts.length) {
      ElMessage.warning(scope === 'selected' ? '当前筛选中没有已选成员。' : '当前筛选没有可导出的账号。')
      return
    }
    const records = accounts.map((account) => ({
      显示名称: account.display_name || account.username,
      用户名: account.username,
      'QQ 号': qqFromEmail(account.email),
      角色: account.role,
      账号状态: account.joined ? '权限正常' : '班级权限已暂停',
      最近使用平台: platformLabel(account),
      注册时间: account.created_at,
      入班天数: (() => {
        const days = daysSinceJoined(account.created_at)
        return days === null ? '未统计' : days
      })(),
      最近上线: lastSeenAt(account) || '',
      last_active: lastSeenAt(account) || '从未上线',
      最后活跃距今天数: (() => {
        const days = lastActiveDaysAgo(account)
        return days === null ? '从未上线' : days
      })()
    }))
    downloadBlob(
      new Blob([JSON.stringify(records, null, 2)], { type: 'application/json;charset=utf-8;' }),
      'qznb-members-' + scope + '-' + new Date().toISOString().slice(0, 10) + '.json'
    )
    ElMessage.success('已导出 ' + accounts.length + ' 条成员记录（JSON 格式，含 QQ 号与最后活跃距今天数），不包含邮箱或账号 ID；QQ 号按 QQ 邮箱派生，非 QQ 邮箱留空。')
    void logAdminAction('member_export', { format: 'json', count: accounts.length, scope: scope + '_basic_fields' })
  }

  async function confirmLargeExport(count: number, scopeLabel: string): Promise<boolean> {
    if (count <= EXPORT_COUNT_CONFIRM_LIMIT) return true
    return confirmIt(
      `本次将导出 ${count} 条成员记录（${scopeLabel}），超过 ${EXPORT_COUNT_CONFIRM_LIMIT} 条，确认继续导出吗？`,
      false,
      '确认导出'
    )
  }

  async function exportFilteredCsv() {
    if (!(await confirmLargeExport(filtered.value.length, '当前筛选'))) return
    exportAccounts(filtered.value, 'filtered')
  }

  async function exportSelectedCsv() {
    const targets = filtered.value.filter((a) => selected.value.has(a.id))
    if (!(await confirmLargeExport(targets.length, '已选成员'))) return
    exportAccounts(targets, 'selected')
  }

  async function exportDormantCsv() {
    if (!dormantMembers.value.length) {
      ElMessage.warning('当前没有沉寂成员（30 天未上线，含从未上线）。')
      return
    }
    if (!(await confirmLargeExport(dormantMembers.value.length, '沉寂成员'))) return
    exportAccounts(dormantMembers.value, 'dormant')
  }

  async function exportFilteredJson() {
    if (!(await confirmLargeExport(filtered.value.length, '当前筛选'))) return
    exportAccountsJson(filtered.value, 'filtered')
  }

  async function exportSelectedJson() {
    const targets = filtered.value.filter((a) => selected.value.has(a.id))
    if (!(await confirmLargeExport(targets.length, '已选成员'))) return
    exportAccountsJson(targets, 'selected')
  }

  function applyMonthFilter(monthKey: string) {
    const range = monthRange(monthKey)
    onlyTodayJoined.value = false
    onlyThisMonthJoined.value = false
    joinedFrom.value = range.from
    joinedTo.value = range.to
    ElMessage.success(`已按 ${monthKey} 月筛选入班日期（${range.from} 至 ${range.to}），点「清除日期」可取消。`)
  }

  function isMonthActive(monthKey: string): boolean {
    const range = monthRange(monthKey)
    return joinedFrom.value === range.from && joinedTo.value === range.to
  }

  function downloadImportTemplate() {
    const templateRows = [
      ['显示名称', '用户名', '角色'],
      ['示例用户1', 'demo-user-1', 'member'],
      ['示例用户2', 'demo-user-2', 'admin']
    ]
    const csv =
      '\uFEFF' + templateRows.map((row) => row.map((value) => '"' + value.replace(/"/g, '""') + '"').join(',')).join('\r\n')
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), 'qznb-members-import-template.csv')
    ElMessage.success('已下载导入模板：仅含显示名称、用户名、角色三列；请把示例行替换为真实数据，角色只能填 member、admin 或 super_admin。')
  }

  function validateImportCsv(text: string, fileName: string) {
    const parsed = parseCsvText(text)
    const validRoles = new Set(Object.keys(roleCounts.value))
    const existingUsernames = new Set(rows.value.map((r) => r.username.toLocaleLowerCase()))
    const seen = new Set<string>()
    const validRows: ImportRow[] = []
    const errors: ImportError[] = []
    let total = 0
    let headerSkipped = false
    for (let i = 0; i < parsed.length; i++) {
      const cells = parsed[i]
      if (cells.every((cell) => cell.trim() === '')) continue
      if (!headerSkipped && (cells[0]?.trim() === '显示名称' || cells[1]?.trim() === '用户名')) {
        headerSkipped = true
        continue
      }
      const line = i + 1
      total++
      const displayName = (cells[0] ?? '').trim()
      const username = (cells[1] ?? '').trim()
      const role = (cells[2] ?? '').trim()
      const problems: string[] = []
      if (!displayName) problems.push('显示名称必填')
      if (!username) problems.push('用户名必填')
      else if (!/^[A-Za-z0-9_-]{2,20}$/.test(username)) problems.push('用户名格式不合法（仅允许字母、数字、下划线、连字符，长度 2–20）')
      if (!role) problems.push('角色必填')
      else if (!validRoles.has(role)) problems.push('角色须为 ' + [...validRoles].join(' / ') + ' 之一')
      const lower = username.toLocaleLowerCase()
      if (username && seen.has(lower)) problems.push('与文件内其他行用户名重复')
      else if (username) seen.add(lower)
      if (username && existingUsernames.has(lower)) problems.push('用户名已存在于当前成员列表')
      if (problems.length > 0) errors.push({ line, reason: problems.join('；') })
      else validRows.push({ line, displayName, username, role })
    }
    importResult.value = { fileName, total, validRows, errors }
    importRun.value = null
    ElMessage.success(`导入校验完成：共 ${total} 行，有效 ${validRows.length} 行，无效 ${errors.length} 行。本批只做校验预览，不写入数据库。`)
  }

  function triggerImportFile() {
    importInputRef.value?.click()
  }

  function onImportFileChange(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0]
    ;(e.target as HTMLInputElement).value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      validateImportCsv(String(reader.result ?? ''), file.name)
    }
    reader.onerror = () => ElMessage.error('读取导入文件失败，请重试。')
    reader.readAsText(file, 'utf-8')
  }

  function generateInviteCode(used: Set<string>): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
    const bytes = new Uint32Array(8)
    crypto.getRandomValues(bytes)
    let code = ''
    for (let i = 0; i < 8; i++) code += alphabet[bytes[i] % alphabet.length]
    if (used.has(code)) return generateInviteCode(used)
    used.add(code)
    return code
  }

  async function copyInviteCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      ElMessage.success('已复制邀请码 ' + code + '，请发给对应成员注册使用。')
    } catch {
      ElMessage.warning('复制失败，请手动复制邀请码 ' + code + '。')
    }
  }

  async function runFormalImport() {
    if (!importResult.value || importResult.value.validRows.length === 0 || importBusy.value) return
    const count = importResult.value.validRows.length
    if (
      !(await confirmIt(
        `正式导入将为 ${count} 位成员各生成一个注册邀请码（显示名称作为邀请备注、角色按导入角色），成员凭邀请码自行注册入班；浏览器端无法直接创建账号。确认开始导入吗？`,
        false,
        '确认正式导入'
      ))
    )
      return
    importBusy.value = true
    importRun.value = null
    const { data: codeRows, error: codeError } = await supabase.from('invite_codes').select('nickname')
    if (codeError) {
      importBusy.value = false
      ElMessage.error(`正式导入已取消：读取现有邀请码失败（${errMsg(codeError)}），未生成任何邀请码。`)
      return
    }
    const existingNicknames = new Set(
      ((codeRows ?? []) as Array<{ nickname: string | null }>)
        .map((row) => (row.nickname ?? '').trim().toLocaleLowerCase())
        .filter(Boolean)
    )
    const existingUsernames = new Set(rows.value.map((r) => r.username.toLocaleLowerCase()))
    const usedCodes = new Set<string>()
    const runRows: ImportRunRow[] = []
    let success = 0
    let failed = 0
    let skipped = 0
    for (const row of importResult.value.validRows) {
      const nickKey = row.displayName.trim().toLocaleLowerCase()
      if (existingNicknames.has(nickKey) || existingUsernames.has(row.username.toLocaleLowerCase())) {
        skipped++
        runRows.push({ ...row, status: 'skipped', reason: '已存在，跳过' })
        continue
      }
      const code = generateInviteCode(usedCodes)
      const { error } = await supabase.rpc('create_invite_code', {
        new_code: code,
        nick: row.displayName,
        p_role: row.role
      })
      if (error) {
        failed++
        runRows.push({ ...row, status: 'failed', reason: errMsg(error) })
      } else {
        success++
        existingNicknames.add(nickKey)
        runRows.push({ ...row, status: 'success', code })
      }
    }
    const { error: auditError } = await supabase.rpc('log_admin_action', {
      p_action: 'member_import',
      p_detail: JSON.stringify({ file: importResult.value.fileName, mode: 'formal', success, failed, skipped })
    })
    importRun.value = {
      fileName: importResult.value.fileName,
      rows: runRows,
      success,
      failed,
      skipped,
      auditFailed: !!auditError
    }
    importBusy.value = false
    ElMessage.success(
      `正式导入完成：成功 ${success} 个、失败 ${failed} 个、跳过 ${skipped} 个。` +
        (auditError ? '注意：导入审计记录写入失败，请在操作日志中核对本次导入。' : '已写入导入审计记录。')
    )
  }

  async function copyAccountId(account: Account) {
    try {
      await navigator.clipboard.writeText(account.id)
      ElMessage.success('已复制 ' + (account.display_name || account.username) + ' 的账号 ID。')
    } catch {
      ElMessage.warning('复制失败，请展开详细信息后手动复制账号 ID。')
    }
  }

  async function copyMemberInfo(account: Account) {
    const qq = qqFromEmail(account.email)
    const created = Date.parse(account.created_at)
    const joinedDate = Number.isFinite(created) ? shanghaiDateKey(new Date(created)) : ''
    const text = [`用户名：${account.username}`, `QQ 号：${qq}`, `入班日期：${joinedDate}`].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      // gap1-2：复制成员信息含 QQ 号（站外可用的联系方式），属披露类操作，补写审计。
      void logAdminAction('member_info_copy', { target: account.id })
      ElMessage.success('已复制 ' + (account.display_name || account.username) + ' 的成员信息。')
    } catch {
      ElMessage.warning('复制失败，请重试或手动复制成员信息。')
    }
  }

  async function copySelectedQqNumbers() {
    const targets = filtered.value.filter((a) => selected.value.has(a.id))
    if (!targets.length) {
      ElMessage.warning('没有已选成员，请先勾选成员。')
      return
    }
    const qqList: string[] = []
    let skipped = 0
    targets.forEach((account) => {
      const qq = qqFromEmail(account.email)
      if (qq) qqList.push(qq)
      else skipped++
    })
    if (!qqList.length) {
      ElMessage.warning(`已选 ${targets.length} 位成员都没有 QQ 号（邮箱非 QQ 邮箱），无可复制的 QQ 号。`)
      return
    }
    try {
      await navigator.clipboard.writeText(qqList.join('\n'))
      // gap1-2：批量复制成员 QQ 号（站外群发用），属披露类操作，补写审计；导出成员已有 member_export，此处是复制路径的同类缺口。
      void logAdminAction('member_qq_copy', { count: qqList.length, skipped })
      ElMessage.success(`已复制 ${qqList.length} 个 QQ 号（每行一个，方便粘贴到 QQ 群发）${skipped > 0 ? `；已选成员中有 ${skipped} 位无 QQ 号，已跳过` : ''}。`)
    } catch {
      ElMessage.warning('复制失败，请重试或手动复制 QQ 号。')
    }
  }

  async function deleteAccount(account: Account) {
    if (!isSuper.value) {
      ElMessage.warning('删除账号仅限超级管理员操作。')
      return
    }
    if (account.id === me.value) {
      ElMessage.warning('不能删除自己的账号。')
      return
    }
    if (account.role !== 'member') {
      ElMessage.warning('为防止误删管理员，只允许删除普通成员账号。')
      return
    }
    const label = account.display_name || account.username
    if (
      !(await confirmIt(
        `确定永久删除成员「${label}」？此操作不可撤销。该成员的个人资料和登录账号将被删除；其发布的帖子、评论、私信等关联内容也可能因数据库级联规则一并删除。其他成员的账号不会被删除。`,
        true,
        '确认删除'
      ))
    )
      return
    let reason = ''
    try {
      const { value } = await ElMessageBox.prompt('填写直接永久删除原因（至少 8 个字）', '删除账号', {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        inputPlaceholder: '说明删除原因及必要性'
      })
      reason = (value ?? '').trim()
    } catch {
      return
    }
    if (reason.length < 8) {
      ElMessage.warning('未提交：请填写至少 8 个字的审批原因。')
      return
    }
    busy.value = account.id
    const { error } = await supabase.rpc('admin_execute_sensitive_action', {
      p_action_type: 'delete_member_account',
      p_target_user_id: account.id,
      p_requested_role: null,
      p_reason: reason
    })
    busy.value = null
    if (error) {
      ElMessage.error(`超级管理员直接删除失败：${errMsg(error)}`)
      return
    }
    ElMessage.success(`已直接删除「${label}」的成员账号，操作已写入审计日志。`)
    await load()
  }

  async function deletePosts(account: Account) {
    if (!isSuper.value) {
      ElMessage.warning('删除账号仅限超级管理员操作。')
      return
    }
    if (account.id === me.value) {
      ElMessage.warning('不能删除自己的帖子。')
      return
    }
    if (account.role !== 'member') {
      ElMessage.warning('为防止误删管理员，只允许删除普通成员账号的帖子。')
      return
    }
    const label = account.display_name || account.username
    busy.value = account.id
    const { data, error } = await supabase.rpc('count_account_posts', { p_target: account.id })
    busy.value = null
    if (error) {
      ElMessage.error(`读取帖子数量失败：${errMsg(error)}`)
      return
    }
    const counts = (data ?? {}) as { posts?: number; love_wall_posts?: number; song_posts?: number; total?: number }
    const posts = counts.posts ?? 0
    const love = counts.love_wall_posts ?? 0
    const songs = counts.song_posts ?? 0
    const total = counts.total ?? posts + love + songs
    if (total === 0) {
      ElMessage.warning(`「${label}」没有可删除的帖子。`)
      return
    }
    if (
      !(await confirmIt(
        `确定删除「${label}」的全部帖子吗？动态 ${posts} 条、表白墙 ${love} 条、歌声墙 ${songs} 条，共 ${total} 条，删除后不可恢复；账号本身保留。`,
        true,
        '确认删除全部帖子'
      ))
    )
      return
    busy.value = account.id
    const { data: result, error: delError } = await supabase.rpc('delete_account_posts', { p_target: account.id })
    busy.value = null
    if (delError) {
      ElMessage.error(`删除帖子失败：${errMsg(delError)}`)
      return
    }
    const done = (result ?? {}) as { posts?: number; love_wall_posts?: number; song_posts?: number; total?: number }
    ElMessage.success(
      `已删除「${label}」的全部帖子：动态 ${done.posts ?? 0} 条、表白墙 ${done.love_wall_posts ?? 0} 条、歌声墙 ${done.song_posts ?? 0} 条，共 ${done.total ?? total} 条。操作已写入审计日志。`
    )
    await load()
  }
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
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

  .matrix-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.6fr) minmax(0, 0.7fr) minmax(0, 0.7fr);
    margin-top: var(--deai-space-2);
    font-size: 12px;
  }

  .matrix-head {
    color: var(--el-text-color-secondary);
    font-weight: 700;
    padding: var(--deai-space-1) 4px;
    border-bottom: 1px solid var(--deai-border-subtle);
  }

  .matrix-cell {
    padding: var(--deai-space-1) 4px;
    border-bottom: 1px solid var(--deai-border-subtle);
    line-height: 1.5;
  }

  .matrix-center {
    text-align: center;
  }

  .filter-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: var(--deai-space-2);
  }

  .search-input {
    width: 320px;
    max-width: 100%;
  }

  .note-input {
    width: 220px;
    max-width: 100%;
  }

  .sort-select {
    width: 170px;
  }

  .err-text {
    color: var(--deai-danger);
    font-size: 13px;
    margin-top: var(--deai-space-1);
  }

  .pin-relogin-btn {
    margin-top: 8px;
  }

  .warn-text {
    color: var(--el-color-warning);
    font-size: 13px;
    margin-top: var(--deai-space-2);
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: var(--deai-space-3) 0;
  }

  .month-block {
    margin-top: var(--deai-space-2);
    padding: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
  }

  .actions-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .batch-bar {
    margin-top: var(--deai-space-2);
    padding: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }

  .batch-section {
    flex-basis: 100%;
    border-top: 1px solid var(--deai-border-subtle);
    padding-top: var(--deai-space-1);
    margin-top: 4px;
  }

  .result-block {
    margin-top: var(--deai-space-2);
    padding: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
  }

  .result-list {
    max-height: 220px;
    overflow: auto;
    margin-top: var(--deai-space-1);
  }

  .detail-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-2);
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--deai-border-subtle);
    font-size: 12.5px;
  }

  .text-danger {
    color: var(--deai-danger);
  }

  .member-name {
    font-size: 14px;
    font-weight: 700;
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

  .select-all-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    cursor: pointer;
    margin-bottom: 8px;
  }

  /* 手机卡片：身份在先、操作在后，禁止横向溢出 */
  .mobile-member-list {
    display: flex;
    flex-direction: column;
    gap: var(--deai-space-2);
    width: 100%;
    min-width: 0;
  }

  .member-card {
    border: 1px solid var(--deai-border-subtle);
    border-radius: 12px;
    padding: var(--deai-space-2);
    background: var(--el-bg-color);
    min-width: 0;
  }

  .member-card-head {
    display: flex;
    align-items: flex-start;
    gap: var(--deai-space-1);
    min-width: 0;
  }

  .member-avatar {
    width: 44px;
    height: 44px;
    flex: 0 0 44px;
    border-radius: 50%;
    overflow: hidden;
    background: var(--el-fill-color-light);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    font-weight: 700;
    color: var(--el-text-color-secondary);
  }

  .member-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .member-identity {
    flex: 1;
    min-width: 0;
  }

  .member-card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--deai-space-1);
    margin-top: 8px;
  }

  .member-card-meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 8px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
    overflow-wrap: anywhere;
  }

  .member-card-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--deai-space-1);
    margin-top: var(--deai-space-1);
  }

  /* 手机窄屏整理：筛选区与导出区默认收起；桌面宽屏一字不动 */
  .mobile-filter-toolbar {
    display: none;
  }

  .filter-panel {
    display: contents;
  }

  .filter-panel-foot {
    display: none;
  }

  @media (max-width: 768px) {
    .mobile-filter-toolbar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: var(--deai-space-2);
    }

    .filter-panel {
      display: none;
    }

    .filter-panel-open {
      display: block;
    }

    .filter-panel-open .filter-panel-foot {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: var(--deai-space-2);
    }

    .actions-row-main {
      display: none;
    }
  }
</style>
