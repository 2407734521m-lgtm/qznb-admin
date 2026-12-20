<template>
  <div class="admin-security-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">安全防护</h3>
          <p class="text-xs text-g-500 mt-1">
            仅超级管理员可读取；登录异常提醒会显示成员与 /24 网段，不存原始 IP 与原始设备标识。
          </p>
        </div>
        <ElButton :loading="overviewLoading" @click="() => void loadOverview()">刷新数据</ElButton>
      </div>
      <p v-if="overviewError" class="text-sm" style="color: #be123c">读取失败：{{ overviewError }}</p>
      <p v-if="overview?.generated_at" class="text-xs text-g-500">
        数据更新时间：{{ fmtTime(overview.generated_at) }}
      </p>
    </div>

    <!-- 登录异常监控：admin_security_overview RPC 的 login 聚合 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">登录异常监控</h3>
      <div class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ login.active_identifiers_24h ?? '—' }}</div>
          <div class="stat-label">24 小时识别对象</div>
          <div class="stat-hint">按匿名哈希聚合，不显示身份</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ login.attempts_24h ?? '—' }}</div>
          <div class="stat-label">24 小时累计尝试</div>
          <div class="stat-hint">用户名登录限流记录</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value" :class="{ 'stat-warn': (login.auth_failures_24h ?? 0) > 0 }">
            {{ login.auth_failures_24h ?? '—' }}
          </div>
          <div class="stat-label">24 小时登录失败</div>
          <div class="stat-hint">网站端匿名聚合计数</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ login.email_failures_24h ?? '—' }}</div>
          <div class="stat-label">邮箱登录失败</div>
          <div class="stat-hint">仅统计网站登录表单</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ login.username_failures_24h ?? '—' }}</div>
          <div class="stat-label">用户名登录失败</div>
          <div class="stat-hint">仅统计网站登录表单</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value" :class="{ 'stat-warn': (login.admin_failures_24h ?? 0) > 0 }">
            {{ login.admin_failures_24h ?? '—' }}
          </div>
          <div class="stat-label">管理员登录失败</div>
          <div class="stat-hint">管理员密码登录页统计</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value" :class="{ 'stat-warn': (login.currently_rate_limited ?? 0) > 0 }">
            {{ login.currently_rate_limited ?? '—' }}
          </div>
          <div class="stat-label">当前限流对象</div>
          <div class="stat-hint">15 分钟窗口内超过 8 次</div>
        </div>
      </div>
      <p class="text-xs text-g-500 mt-4" style="line-height: 1.7">
        失败计数仅记录登录方式、固定失败类别和分钟时间桶，不保存邮箱、用户名、密码、验证码、IP 或设备标识。
        它统计网站登录表单捕获的失败，不等于 Supabase 全平台认证日志；客户端未能上报的失败不会计入。
      </p>
    </section>

    <!-- 登录异常提醒：wo55-421 明细列表 + wo55-420 一键下线 + wo55-424 已处理状态 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">登录异常提醒</h3>
          <p class="text-xs text-g-500 mt-1">新设备登录逐条记录；只显示成员名与 /24 网段，不存原始 IP 与原始设备标识。</p>
        </div>
        <ElButton :loading="anomaliesLoading" @click="() => void loadAnomalies()">刷新</ElButton>
      </div>
      <p v-if="anomaliesError" class="text-sm" style="color: #be123c">读取失败：{{ anomaliesError }}</p>
      <div class="mb-4" style="display: flex; gap: 8px; flex-wrap: wrap">
        <ElButton size="small" :type="anomalyFilter === 'all' ? 'primary' : 'default'" @click="anomalyFilter = 'all'; void loadAnomalies()">全部</ElButton>
        <ElButton size="small" :type="anomalyFilter === 'pending' ? 'primary' : 'default'" @click="anomalyFilter = 'pending'; void loadAnomalies()">待处理</ElButton>
        <ElButton size="small" :type="anomalyFilter === 'handled' ? 'primary' : 'default'" @click="anomalyFilter = 'handled'; void loadAnomalies()">已处理</ElButton>
        <ElButton size="small" :type="anomalyFilter === 'dismissed' ? 'primary' : 'default'" @click="anomalyFilter = 'dismissed'; void loadAnomalies()">已忽略</ElButton>
      </div>
      <p v-if="!anomalies.length && !anomaliesLoading" class="text-sm text-g-500">暂无新设备登录记录。</p>
      <ElTable v-else :data="anomalies" style="width: 100%">
        <ElTableColumn prop="member_name" label="成员" min-width="90" />
        <ElTableColumn label="设备" min-width="80">
          <template #default="{ row }">{{ deviceTypeLabel(row.device_type) }}</template>
        </ElTableColumn>
        <ElTableColumn prop="ip_network" label="网络" min-width="130" />
        <ElTableColumn label="时间" min-width="150">
          <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
        </ElTableColumn>
        <ElTableColumn label="状态" min-width="80">
          <template #default="{ row }">{{ anomalyStatusLabel(row.status) }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" min-width="200">
          <template #default="{ row }">
            <ElButton
              size="small"
              type="danger"
              :loading="anomalyBusyId === row.id"
              :disabled="row.status !== 'pending'"
              @click="() => void revokeAnomaly(row)"
            >
              一键下线
            </ElButton>
            <ElButton
              size="small"
              :loading="anomalyBusyId === row.id"
              :disabled="row.status !== 'pending'"
              @click="() => void handleAnomaly(row, 'handled')"
            >
              标为已处理
            </ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <p class="text-xs text-g-500 mt-4" style="line-height: 1.7">
        一键下线会吊销该成员在全部设备上的登录（下次都要重新登录），并把这台设备记为不再提醒；
        注册 24 小时内的首次登录与同一设备 7 天内的重复提醒不会出现在这里。
      </p>
    </section>

    <!-- 风险事件摘要：24 小时聚合 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">风险事件摘要</h3>
      <p class="text-xs text-g-500 mt-1 mb-2">只记事件摘要，不存密码明文；以下均为 24 小时聚合数据。</p>
      <div
        v-for="row in riskSummary"
        :key="row.label"
        class="summary-row"
      >
        <span class="text-sm">{{ row.label }}</span>
        <span class="text-xs font-bold" :style="{ color: row.warn ? '#be123c' : '#475569', textAlign: 'right' }">
          {{ row.value }}
        </span>
      </div>
      <p class="text-xs text-g-500 mt-4" style="line-height: 1.7">
        锁定与吊销走服务端：登录限流由数据库函数执行，被锁对象 15 分钟窗口后自动解除；
        一键下线走服务端 revoke_all_sessions（吊销该账号全部会话）；单会话独立吊销仍无服务端接口，见下方会话说明。
      </p>
    </section>

    <!-- 自动防护设置：site_settings moderation_* 四键 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <h3 class="text-base font-bold">自动防护设置</h3>
        <ElButton :loading="modLoading" @click="() => void loadModeration()">刷新</ElButton>
      </div>
      <p v-if="modLoadError" class="text-sm" style="color: #be123c">读取失败：{{ modLoadError }}</p>
      <div class="setting-row">
        <div>
          <strong class="text-sm">敏感词自动防护</strong>
          <p class="text-xs text-g-500 mt-1">帖子、评论、表白、歌声发布时在数据库层检查；管理员本人发布不受影响。</p>
        </div>
        <ElSwitch v-model="modEnabled" :active-text="modEnabled ? '已开启' : '已关闭'" />
      </div>
      <div class="setting-row">
        <div>
          <strong class="text-sm">连发限流</strong>
          <p class="text-xs text-g-500 mt-1">同一成员短时间内发布过多时，超出的内容先隐藏，等管理员放行。</p>
        </div>
        <ElSwitch v-model="rateEnabled" :active-text="rateEnabled ? '已开启' : '已关闭'" />
      </div>
      <div class="setting-inputs">
        <label class="setting-field">
          <span class="text-xs text-g-500">限流窗口（分钟）</span>
          <ElInput v-model="windowMin" inputmode="numeric" maxlength="4" placeholder="10" />
        </label>
        <label class="setting-field">
          <span class="text-xs text-g-500">窗口内上限（条）</span>
          <ElInput v-model="rateMax" inputmode="numeric" maxlength="4" placeholder="5" />
        </label>
      </div>
      <p class="text-xs text-g-500 mt-2">窗口内帖子、评论、表白、歌声合计达到上限后，下一条起会被隐藏并记入下方命中记录。</p>
      <ElButton type="primary" class="mt-4" :loading="savingSettings" @click="() => void saveSettings()">
        {{ savingSettings ? '保存中…' : '保存设置' }}
      </ElButton>
    </section>

    <!-- 敏感词管理：sensitive_words 表 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-2">
        <h3 class="text-base font-bold">敏感词管理</h3>
        <ElButton type="primary" @click="addOpen = true">添加敏感词</ElButton>
      </div>
      <p class="text-xs text-g-500" style="line-height: 1.7">
        「隐藏」级命中后内容先藏起来，作者本人能看到并收到原因；「直接拒绝」级命中时发布会被拦下并提示修改。
        匹配会忽略空格与常见分隔符（如「加 微 信」）。
      </p>
      <!-- wo55-347 敏感词关键词搜索框：只搜已加载词表的词文本。 -->
      <ElInput
        v-model="wordSearch"
        placeholder="搜索敏感词"
        aria-label="搜索敏感词"
        clearable
        class="mt-4"
      />
      <p v-if="words.length === 0" class="text-sm text-g-500 mt-4">暂无敏感词。</p>
      <p v-else-if="filteredWords.length === 0" class="text-sm text-g-500 mt-4">没有符合搜索条件的敏感词。</p>
      <div v-else class="mt-2">
        <div v-for="word in filteredWords" :key="word.id" class="list-row" :style="{ opacity: word.enabled ? 1 : 0.55 }">
          <div class="flex-cb">
            <strong class="text-sm word-text">{{ word.word }}</strong>
            <span
              class="text-xs font-bold"
              :style="{ color: word.level === 'block' ? '#be123c' : '#d97706' }"
            >
              {{ word.level === 'block' ? '直接拒绝' : '隐藏' }}
            </span>
          </div>
          <div class="row-actions">
            <ElSelect
              :model-value="word.level"
              size="small"
              style="width: 130px"
              :disabled="wordBusyId === word.id"
              @change="(level: string) => void changeWordLevel(word, level)"
            >
              <ElOption label="隐藏" value="hide" />
              <ElOption label="直接拒绝" value="block" />
            </ElSelect>
            <ElSwitch
              :model-value="word.enabled"
              :disabled="wordBusyId === word.id"
              :active-text="word.enabled ? '已启用' : '已停用'"
              @change="() => void toggleWord(word)"
            />
            <ElButton type="danger" size="small" :disabled="wordBusyId === word.id" @click="() => void deleteWord(word)">
              删除
            </ElButton>
          </div>
        </div>
      </div>
    </section>

    <!-- 敏感词测试：moderation_check_text RPC -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">敏感词测试</h3>
      <p class="text-xs text-g-500 mt-1">输入一段话，立即按当前词库检测会不会被拦。改词库前先在这里试，确认不会误伤正常聊天再保存。</p>
      <ElInput
        v-model="testText"
        type="textarea"
        :rows="3"
        :maxlength="500"
        placeholder="例如：把一句话粘贴进来试试"
        class="mt-4"
        @input="testResult = null"
      />
      <ElButton type="primary" class="mt-4" :loading="testBusy" @click="() => void runWordTest()">
        {{ testBusy ? '检测中…' : '开始检测' }}
      </ElButton>
      <div v-if="testResult !== null" class="mt-4">
        <p v-if="testResult.length === 0" class="text-xs text-g-500">未命中任何敏感词，这段话可以正常发布。</p>
        <div v-else class="test-hits">
          <div v-for="(hit, index) in testResult" :key="index" class="test-hit">
            <span
              class="text-xs font-bold"
              :style="{ color: hit.level === 'block' ? '#be123c' : '#d97706' }"
            >
              {{ hit.level === 'block' ? '直接拒绝' : '隐藏' }}
            </span>
            <span class="text-sm">
              命中「{{ hit.word }}」{{ hit.level === 'block' ? '，发布时会被拦下' : '，发布后会先藏起来' }}
            </span>
          </div>
        </div>
      </div>
    </section>

    <!-- 自动防护命中记录：moderation_hits 表，最近 50 条 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <h3 class="text-base font-bold">自动防护命中记录</h3>
        <span class="text-xs text-g-500">最近 {{ hits.length }} 条</span>
      </div>
      <div class="chip-row">
        <ElButton
          v-for="[key, label] in hitKindOptions"
          :key="key"
          size="small"
          :type="hitKindFilter === key ? 'primary' : 'default'"
          @click="hitKindFilter = key"
        >
          {{ label }}（{{ hitKindCounts[key] ?? 0 }}）
        </ElButton>
      </div>
      <div class="chip-row">
        <ElButton
          v-for="[key, label] in hitResolvedOptions"
          :key="key"
          size="small"
          :type="hitResolvedFilter === key ? 'primary' : 'default'"
          @click="hitResolvedFilter = key"
        >
          {{ label }}（{{ (hitResolvedCounts as Record<string, number>)[key] ?? 0 }}）
        </ElButton>
      </div>
      <!-- wo55-348 按处置动作筛选（复用 HIT_ACTION_LABEL 三档口径：已隐藏/已拒绝/限流隐藏；
           action 为其他值时不归入三档，只在「全部动作」里出现、列表里仍显示原值）。 -->
      <div class="chip-row">
        <span class="text-xs text-g-500" style="align-self: center">按处置动作</span>
        <ElButton
          v-for="[key, label] in hitActionOptions"
          :key="key"
          size="small"
          :type="hitActionFilter === key ? 'primary' : 'default'"
          @click="hitActionFilter = key"
        >
          {{ label }}（{{ (hitActionCounts as Record<string, number>)[key] ?? 0 }}）
        </ElButton>
      </div>
      <div class="chip-row">
        <ElButton
          size="small"
          :disabled="filteredHits.length === 0"
          :title="filteredHits.length ? `导出当前筛选的 ${filteredHits.length} 条命中记录为 CSV` : '当前筛选下暂无命中记录可导出'"
          @click="exportHitsCsv"
        >
          导出命中记录 CSV{{ filteredHits.length ? `（${filteredHits.length} 条）` : '' }}
        </ElButton>
        <ElButton
          type="primary"
          size="small"
          :disabled="bulkHandling || unresolvedFilteredHits.length === 0"
          :loading="bulkHandling"
          :title="unresolvedFilteredHits.length ? `把当前筛选下的 ${unresolvedFilteredHits.length} 条待处理命中全部标记为已解决（只改标记，不放行内容）` : '当前筛选下暂无待处理命中记录'"
          @click="() => void markAllHitsHandled()"
        >
          {{ bulkHandling ? '正在标记…' : `全部标记已解决${unresolvedFilteredHits.length ? `（${unresolvedFilteredHits.length} 条待处理）` : ''}` }}
        </ElButton>
      </div>
      <p v-if="hits.length === 0" class="text-sm text-g-500 mt-4">暂无命中记录。</p>
      <p v-else-if="filteredHits.length === 0" class="text-sm text-g-500 mt-4">没有符合筛选条件的命中记录。</p>
      <div v-else class="mt-2">
        <div v-for="hit in filteredHits" :key="hit.id" class="list-row" :style="{ opacity: hit.resolved_at ? 0.55 : 1 }">
          <div class="flex-cb">
            <strong class="text-sm">{{ hitKindLabel(hit.source_kind) }} · {{ hitActionLabel(hit.action) }}</strong>
            <span
              class="text-xs font-bold"
              :style="{ color: hit.resolved_at ? '#067647' : '#d97706' }"
            >
              {{ hit.resolved_at ? '已解决' : '待处理' }}
            </span>
          </div>
          <p class="text-xs text-g-500 mt-1" style="line-height: 1.7">
            {{ hit.author_id ? (names[hit.author_id] || '班级成员') : '未知作者' }}
            <span v-if="hit.matched_word"> · 命中词「{{ hit.matched_word }}」</span>
            <span v-if="hit.action === 'rate_limited'"> · 连发限流</span>
            · {{ timeAgo(hit.created_at) }} · {{ fmtTime(hit.created_at) }}
          </p>
          <div v-if="!hit.resolved_at" class="row-actions">
            <ElButton
              v-if="(hit.action === 'hidden' || hit.action === 'rate_limited') && hit.source_id"
              type="primary"
              size="small"
              :disabled="hitBusyId === hit.id"
              :loading="hitBusyId === hit.id"
              @click="() => void restoreHit(hit)"
            >
              放行恢复
            </ElButton>
            <ElButton
              v-else
              size="small"
              :disabled="hitBusyId === hit.id"
              :loading="hitBusyId === hit.id"
              @click="() => void markHitHandled(hit)"
            >
              标记已处理
            </ElButton>
          </div>
        </div>
      </div>
    </section>

    <!-- 异常成员提醒：admin_member_risk_list RPC -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">异常成员提醒</h3>
      <p class="text-xs text-g-500 mt-1" style="line-height: 1.7">
        出现以下任一情况的成员会列在这里：有未复核的防护命中、被举报 2 次以上、或 24 小时内发动态 10 条以上。
        只是提醒，不自动处罚，处理请到账号管理里点开成员详情。
      </p>
      <p v-if="riskList.length === 0" class="text-sm text-g-500 mt-4">暂无异常成员。</p>
      <div v-else class="mt-2">
        <div v-for="row in riskList" :key="row.user_id" class="flex-cb list-row">
          <span class="text-sm">
            <strong>{{ row.name || row.username }}</strong>
            <span class="text-xs text-g-500"> @{{ row.username }}</span>
          </span>
          <span class="text-xs" style="color: #d97706">{{ riskReasons(row) }}</span>
        </div>
      </div>
    </section>

    <!-- 当前管理员会话 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">当前管理员会话</h3>
      <dl class="detail-list">
        <div class="detail-row"><span>设备</span><span>{{ deviceName() }}</span></div>
        <div class="detail-row"><span>登录时间</span><span>{{ lastSignInAt ? fmtTime(lastSignInAt) : '当前会话' }}</span></div>
        <div class="detail-row"><span>会话有效期</span><span>{{ expiryLabel }}</span></div>
        <div class="detail-row"><span>用户 ID</span><code class="text-xs">{{ currentUserId ? currentUserId.slice(0, 8) + '…' : '—' }}</code></div>
      </dl>
      <div class="row-actions">
        <ElButton type="danger" :disabled="signingOut" :loading="signingOut" @click="() => void signOutCurrentDevice()">
          {{ signingOut ? '正在退出…' : '退出当前设备' }}
        </ElButton>
        <ElButton :disabled="signingOutOthers" :loading="signingOutOthers" @click="() => void signOutOtherDevices()">
          {{ signingOutOthers ? '正在处理…' : '退出其他设备' }}
        </ElButton>
      </div>
      <p class="text-xs text-g-500 mt-4" style="line-height: 1.7">
        「退出其他设备」仅作用于当前登录的管理员账号，并保留本设备。它不是撤销其他管理员账号的会话；
        被撤销会话的 Access Token 仍可能在过期前短暂有效。
      </p>
    </section>

    <!-- 管理员登录设备：admin_list_own_sessions RPC -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-2">
        <h3 class="text-base font-bold">管理员登录设备</h3>
        <ElButton :loading="sessionsLoading" @click="() => void loadSessions()">刷新设备</ElButton>
      </div>
      <p v-if="sessionsError" class="text-sm" style="color: #be123c">{{ sessionsError }}</p>
      <p v-else-if="sessionsLoading && sessions.length === 0" class="text-sm text-g-500">正在读取当前管理员账号的会话…</p>
      <p v-else-if="sessions.length === 0" class="text-sm text-g-500">没有读取到其他有效会话。</p>
      <div v-else>
        <p class="text-xs text-g-500 mb-2">
          共 {{ sessions.length }} 个会话（当前设备排在最前）。字段：设备、登录时间、最后活跃、会话截止、当前会话标记。
        </p>
        <div v-for="item in sortedSessions" :key="item.session_id" class="list-row">
          <div class="flex-cb">
            <strong class="text-sm">{{ item.device_label || '未知设备' }}</strong>
            <span class="flex gap-2">
              <span v-if="item.not_after && new Date(item.not_after).getTime() < Date.now()" class="text-xs font-bold" style="color: #be123c">已过期</span>
              <span v-if="item.is_current" class="text-xs font-bold" style="color: #067647">当前设备</span>
            </span>
          </div>
          <p class="text-xs text-g-500 mt-1">登录时间：{{ fmtTime(item.created_at) }}</p>
          <p class="text-xs text-g-500">
            最后活跃：{{ item.updated_at ? fmtTime(item.updated_at) + '（' + timeAgo(item.updated_at) + '）' : '暂无记录' }}
          </p>
          <p v-if="item.not_after" class="text-xs text-g-500">会话截止：{{ fmtTime(item.not_after) }}</p>
        </div>
      </div>
      <p class="text-xs text-g-500 mt-4" style="line-height: 1.7">
        这里只列出当前管理员账号的会话，不显示其他管理员或普通用户的设备；会话表不含 IP 归属字段，本页不显示 IP。
        单个历史会话的独立撤销不是 Supabase Auth 当前公开的 signOut 范围；可使用上方“退出其他设备”一次撤销本账号除当前设备外的会话。
      </p>
    </section>

    <!-- 管理员操作审计：admin_security_overview 的 recent_admin_actions -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <h3 class="text-base font-bold">管理员操作审计</h3>
        <span class="text-xs text-g-500">最近 {{ recentActions.length }} 条</span>
      </div>
      <p v-if="recentActions.length === 0" class="text-sm text-g-500 mt-4">暂无审计记录。</p>
      <div v-else class="mt-2">
        <div v-for="item in recentActions" :key="item.id" class="list-row">
          <div class="flex-cb">
            <strong class="text-sm word-text">{{ item.action }}</strong>
            <span v-if="item.high_risk" class="text-xs shrink-0" style="color: #d97706">高风险操作</span>
          </div>
          <p class="text-xs text-g-500 mt-1">
            {{ item.actor_name }} · {{ timeAgo(item.created_at) }} · {{ fmtTime(item.created_at) }}
          </p>
        </div>
      </div>
      <p class="text-xs text-g-500 mt-4">审计列表仅展示操作类型、操作者和时间，不返回原始 detail，避免泄露操作对象或个人信息。</p>
    </section>

    <!-- 角色权限矩阵（wo55-094）：只读一览，不改任何权限逻辑 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">角色权限矩阵</h3>
      <p class="text-xs text-g-500 mt-1" style="line-height: 1.7">
        只读一览：各角色在后台关键能力上的有无。口径以页签门控与服务端校验为准：
        后台入口认 admin/super_admin；改角色与删成员服务端只认 super_admin；
        审核与发广播、看操作日志允许 admin/super_admin；邀请码管理与站点设置仅超管。
      </p>
      <div class="matrix-wrap">
        <table class="matrix-table">
          <thead>
            <tr>
              <th class="matrix-cell matrix-head matrix-left">能力</th>
              <th v-for="h in ROLE_MATRIX_HEADERS" :key="h" class="matrix-cell matrix-head">{{ h }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in roleMatrix" :key="row.cap">
              <td class="matrix-cell matrix-left matrix-cap">
                {{ row.cap }}
                <div v-if="row.note" class="text-xs text-g-500 font-normal">{{ row.note }}</div>
              </td>
              <td
                v-for="(has, i) in [row.super_admin, row.admin, row.member, row.guest]"
                :key="i"
                class="matrix-cell font-bold"
                :style="{ color: has ? '#067647' : '#b42336' }"
              >
                <ArtSvgIcon v-if="has" icon="ri:check-line" /><span v-else>—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-xs text-g-500 mt-4">
        成员与游客均进不了管理后台；管理员能进后台，但看不到仅超管页签（设置、安全防护、账号管理等）。
        本表只展示，不改任何权限逻辑。
      </p>
    </section>

    <!-- 添加敏感词 -->
    <ElDialog v-model="addOpen" title="添加敏感词" width="420px" @closed="resetAddForm">
      <label class="setting-field">
        <span class="text-xs text-g-500">敏感词</span>
        <ElInput v-model="newWord" placeholder="例如：加微信" :maxlength="50" />
      </label>
      <div class="mt-4">
        <div class="text-xs text-g-500 mb-2">处理等级</div>
        <ElSelect v-model="newLevel" style="width: 100%">
          <ElOption label="隐藏（命中后先藏起来，可放行）" value="hide" />
          <ElOption label="直接拒绝（发布时报错拦下）" value="block" />
        </ElSelect>
      </div>
      <template #footer>
        <ElButton :disabled="adding" @click="addOpen = false">取消</ElButton>
        <ElButton type="primary" :disabled="adding" :loading="adding" @click="() => void addWord()">
          {{ adding ? '添加中…' : '添加' }}
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction, timeAgo } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  /**
   * 安全防护：旧站 src/components/AdminSecurityCenter.tsx 全量搬运。
   * 口径以旧站 live main（85c99c813719ff9499abe109ed041d01b9aae45b）为准：
   * - 登录异常监控 + 操作审计：admin_security_overview RPC
   * - 自动防护设置：site_settings moderation_* 四键（upsert，onConflict key）
   * - 敏感词：sensitive_words 表；命中记录：moderation_hits 表（最近 50 条）
   * - 敏感词测试：moderation_check_text RPC；放行恢复：admin_moderate_content RPC
   * - 异常成员：admin_member_risk_list RPC；作者名：member_directory RPC
   * - 管理员登录设备：admin_list_own_sessions RPC
   * - 写操作全部走 log_admin_action 审计（@/utils/overview 的 logAdminAction）。
   * 权限：旧站 TABS_ALL 第三列 true（仅超管），渲染处 isSuper 门控；路由 roles 由协调员接线。
   */

  const HIT_KIND_LABEL: Record<string, string> = { post: '帖子', comment: '评论', love: '表白', song: '歌声' }
  const HIT_ACTION_LABEL: Record<string, string> = { hidden: '已隐藏', blocked: '已拒绝', rate_limited: '限流隐藏' }

  // wo55-094 角色权限矩阵：只读展示，口径逐项核对过真实门控，不凭空编造。
  const ROLE_MATRIX_HEADERS = ['超级管理员', '管理员', '成员', '游客']
  const roleMatrix: Array<{
    cap: string
    super_admin: boolean
    admin: boolean
    member: boolean
    guest: boolean
    note?: string
  }> = [
    { cap: '进管理后台', super_admin: true, admin: true, member: false, guest: false },
    { cap: '改成员角色', super_admin: true, admin: false, member: false, guest: false },
    { cap: '审核内容', super_admin: true, admin: true, member: false, guest: false },
    { cap: '发广播', super_admin: true, admin: true, member: false, guest: false },
    { cap: '管邀请码', super_admin: true, admin: false, member: false, guest: false, note: '管理员页签可见、不可管理' },
    { cap: '看操作日志', super_admin: true, admin: true, member: false, guest: false },
    { cap: '改站点设置', super_admin: true, admin: false, member: false, guest: false },
    { cap: '删成员', super_admin: true, admin: false, member: false, guest: false }
  ]

  interface SecurityLogin {
    active_identifiers_24h?: number
    attempts_24h?: number
    currently_rate_limited?: number
    latest_window_at?: string | null
    auth_failures_24h?: number
    email_failures_24h?: number
    username_failures_24h?: number
    admin_failures_24h?: number
    failure_latest_at?: string | null
  }

  interface AdminActionRow {
    id: number
    action: string
    created_at: string
    actor_name: string
    high_risk: boolean
  }

  interface SecurityData {
    generated_at?: string
    login?: SecurityLogin
    recent_admin_actions?: AdminActionRow[]
  }

  interface SensitiveWord {
    id: number
    word: string
    level: string
    enabled: boolean
  }

  interface ModerationHit {
    id: number
    source_kind: string
    action: string
    author_id: string | null
    matched_word: string | null
    created_at: string
    resolved_at: string | null
    resolved_by?: string | null
    source_id: string | null
  }

  interface RiskRow {
    user_id: string
    name?: string | null
    username?: string | null
    hits_unresolved?: number
    reports_against?: number
    posts_24h?: number
  }

  interface AdminSessionRow {
    session_id: string
    created_at: string
    updated_at: string | null
    refreshed_at: string | null
    not_after: string | null
    device_label: string
    is_current: boolean
  }

  function fmtTime(value?: string | null): string {
    if (!value) return '—'
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    })
  }

  function errText(e: unknown): string {
    return e instanceof Error ? e.message : '操作没成功，请稍后重试。'
  }

  function deviceName(): string {
    const ua = navigator.userAgent
    if (/Android/i.test(ua)) return 'Android 设备'
    if (/iPhone|iPad|iPod/i.test(ua)) return 'Apple 移动设备'
    if (/Windows/i.test(ua)) return 'Windows 设备'
    if (/Macintosh/i.test(ua)) return 'Mac 设备'
    return '当前浏览器设备'
  }

  function hitKindLabel(kind: string): string {
    return HIT_KIND_LABEL[kind] ?? kind
  }

  function hitActionLabel(action: string): string {
    return HIT_ACTION_LABEL[action] ?? action
  }

  function riskReasons(row: RiskRow): string {
    return [
      (row.hits_unresolved ?? 0) > 0 ? `命中待复核 ${row.hits_unresolved}` : '',
      (row.reports_against ?? 0) >= 2 ? `被举报 ${row.reports_against} 次` : '',
      (row.posts_24h ?? 0) >= 10 ? `24 小时发了 ${row.posts_24h} 条` : ''
    ].filter(Boolean).join(' · ')
  }

  // ---------- 当前会话 ----------
  const currentUserId = ref('')
  const lastSignInAt = ref('')
  const expiresAt = ref<number | null>(null)
  const signingOut = ref(false)
  const signingOutOthers = ref(false)

  const expiryLabel = computed(() => {
    if (!expiresAt.value) return '由 Supabase 自动刷新管理'
    const d = new Date(expiresAt.value * 1000)
    return (d.getTime() > Date.now() ? '预计 ' : '已于 ') + d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
  })

  async function loadCurrentSession(): Promise<void> {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    currentUserId.value = session.user.id
    lastSignInAt.value = session.user.last_sign_in_at ?? ''
    expiresAt.value = session.expires_at ?? null
  }

  async function signOutCurrentDevice(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '确定退出当前设备的管理员登录？其他设备的会话不会受到影响。',
        '确认退出',
        { confirmButtonText: '确认退出', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    signingOut.value = true
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) ElMessage.error('退出当前设备失败：' + errText(error))
      else ElMessage.success('当前设备已退出登录。')
    } finally {
      signingOut.value = false
    }
  }

  async function signOutOtherDevices(): Promise<void> {
    try {
      await ElMessageBox.confirm(
        '确定退出此账号在其他设备和浏览器上的所有登录？当前设备会保持登录。',
        '确认退出',
        { confirmButtonText: '确认退出', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    signingOutOthers.value = true
    try {
      const { error } = await supabase.auth.signOut({ scope: 'others' })
      if (error) {
        ElMessage.error('退出其他设备失败：' + errText(error))
      } else {
        ElMessage.success('已请求退出此账号的其他设备；当前设备保持登录。')
        await loadSessions()
      }
    } finally {
      signingOutOthers.value = false
    }
  }

  // ---------- 登录异常监控 + 操作审计 ----------
  const overview = ref<SecurityData | null>(null)
  const overviewLoading = ref(false)
  const overviewError = ref('')

  const login = computed<SecurityLogin>(() => overview.value?.login ?? {})
  const recentActions = computed<AdminActionRow[]>(() => overview.value?.recent_admin_actions ?? [])

  // ---------- 登录异常提醒：wo55-421 明细 + wo55-420 一键下线 + wo55-424 已处理 ----------
  interface LoginAnomaly {
    id: number
    user_id: string
    member_name: string
    username: string | null
    device_type: string
    ip_network: string | null
    ua_hash: string
    status: 'pending' | 'handled' | 'dismissed'
    email_sent: boolean
    created_at: string
    handled_by: string | null
    handled_at: string | null
  }

  const anomalies = ref<LoginAnomaly[]>([])
  const anomaliesLoading = ref(false)
  const anomaliesError = ref('')
  const anomalyFilter = ref<'all' | 'pending' | 'handled' | 'dismissed'>('pending')
  const anomalyBusyId = ref<number | null>(null)

  const pendingAnomalies = computed(() => anomalies.value.filter((row) => row.status === 'pending').length)

  function deviceTypeLabel(value: string): string {
    return ({ desktop: '电脑', mobile: '手机', tablet: '平板', other: '其他设备' })[value] ?? value
  }

  function anomalyStatusLabel(value: string): string {
    return ({ pending: '待处理', handled: '已处理', dismissed: '已忽略' })[value] ?? value
  }

  async function loadAnomalies(): Promise<void> {
    anomaliesLoading.value = true
    anomaliesError.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_list_login_anomalies', {
        p_status: anomalyFilter.value,
        p_limit: 50,
        p_offset: 0
      })
      if (error) {
        anomaliesError.value = errText(error)
        anomalies.value = []
      } else {
        const payload = (data ?? {}) as { total?: number; rows?: LoginAnomaly[] }
        anomalies.value = Array.isArray(payload.rows) ? payload.rows : []
      }
    } catch (e) {
      anomaliesError.value = errText(e)
      anomalies.value = []
    } finally {
      anomaliesLoading.value = false
    }
  }

  async function revokeAnomaly(row: LoginAnomaly): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `确定要下线 ${row.member_name} 在全部设备上的登录吗？下线后该成员每台设备都要重新登录，这台设备也不会再触发提醒。`,
        '一键下线',
        { confirmButtonText: '确认下线', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    anomalyBusyId.value = row.id
    try {
      const { data, error } = await supabase.rpc('revoke_all_sessions', {
        p_target: row.user_id,
        p_event_id: row.id
      })
      if (error) {
        ElMessage.error('下线失败：' + errText(error))
        return
      }
      const payload = (data ?? {}) as { ok?: boolean }
      if (payload.ok !== true) {
        ElMessage.error('下线失败，请稍后重试。')
        return
      }
      await logAdminAction('revoke_all_sessions', { target: row.user_id, event_id: row.id })
      ElMessage.success('已下线该成员全部会话。')
      await loadAnomalies()
    } catch (e) {
      ElMessage.error('下线失败：' + errText(e))
    } finally {
      anomalyBusyId.value = null
    }
  }

  async function handleAnomaly(row: LoginAnomaly, status: 'handled' | 'dismissed'): Promise<void> {
    anomalyBusyId.value = row.id
    try {
      const { data, error } = await supabase.rpc('admin_handle_login_anomaly', {
        p_event_id: row.id,
        p_status: status
      })
      if (error) {
        ElMessage.error('操作失败：' + errText(error))
        return
      }
      const payload = (data ?? {}) as { ok?: boolean }
      if (payload.ok !== true) {
        ElMessage.error('操作失败，请稍后重试。')
        return
      }
      await loadAnomalies()
    } catch (e) {
      ElMessage.error('操作失败：' + errText(e))
    } finally {
      anomalyBusyId.value = null
    }
  }

  const riskSummary = computed(() => [
    {
      label: '登录失败',
      value: (login.value.auth_failures_24h ?? 0) > 0 ? `${login.value.auth_failures_24h} 次` : '无',
      warn: (login.value.auth_failures_24h ?? 0) > 0
    },
    {
      label: '管理员登录失败',
      value: (login.value.admin_failures_24h ?? 0) > 0 ? `${login.value.admin_failures_24h} 次` : '无',
      warn: (login.value.admin_failures_24h ?? 0) > 0
    },
    {
      label: '多次失败锁定（当前限流对象）',
      value: (login.value.currently_rate_limited ?? 0) > 0
        ? `${login.value.currently_rate_limited} 个对象被限流`
        : '无',
      warn: (login.value.currently_rate_limited ?? 0) > 0
    },
    {
      label: '异地登录（新设备）',
      value: pendingAnomalies.value > 0 ? `${pendingAnomalies.value} 条待处理` : '无待处理',
      warn: pendingAnomalies.value > 0
    }
  ])

  async function loadOverview(): Promise<void> {
    overviewLoading.value = true
    overviewError.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_security_overview')
      if (error) overviewError.value = errText(error)
      else overview.value = (data ?? null) as SecurityData | null
    } catch (e) {
      overviewError.value = errText(e)
    } finally {
      overviewLoading.value = false
    }
  }

  // ---------- 管理员登录设备 ----------
  const sessions = ref<AdminSessionRow[]>([])
  const sessionsLoading = ref(false)
  const sessionsError = ref('')

  const sortedSessions = computed(() =>
    [...sessions.value].sort((a, b) => Number(b.is_current) - Number(a.is_current))
  )

  async function loadSessions(): Promise<void> {
    sessionsLoading.value = true
    sessionsError.value = ''
    try {
      const { data, error } = await supabase.rpc('admin_list_own_sessions')
      if (error) sessionsError.value = errText(error)
      else sessions.value = ((data ?? []) as AdminSessionRow[])
    } catch (e) {
      sessionsError.value = errText(e)
    } finally {
      sessionsLoading.value = false
    }
  }

  // ---------- 自动防护：设置 / 敏感词 / 命中记录 / 异常成员 ----------
  const modLoading = ref(false)
  const modLoadError = ref('')
  const modEnabled = ref(true)
  const rateEnabled = ref(true)
  const windowMin = ref('10')
  const rateMax = ref('5')
  const savingSettings = ref(false)

  const words = ref<SensitiveWord[]>([])
  // wo55-347 敏感词关键词搜索：只在已加载的词表里按词文本做内存过滤，不改词的启用/级别。
  const wordSearch = ref('')
  const filteredWords = computed(() => {
    const q = wordSearch.value.trim()
    if (!q) return words.value
    return words.value.filter((word) => word.word.includes(q))
  })
  const hits = ref<ModerationHit[]>([])
  const names = ref<Record<string, string>>({})
  const riskList = ref<RiskRow[]>([])
  const wordBusyId = ref<number | null>(null)
  const hitBusyId = ref<number | null>(null)

  const addOpen = ref(false)
  const newWord = ref('')
  const newLevel = ref('hide')
  const adding = ref(false)

  const testText = ref('')
  const testBusy = ref(false)
  const testResult = ref<Array<{ word: string; level: string }> | null>(null)

  const hitKindFilter = ref('all')
  const hitResolvedFilter = ref('all')
  // wo55-348 命中记录按处置动作筛选（已隐藏/已拒绝/限流隐藏），与来源/状态筛选叠加。
  const hitActionFilter = ref('all')
  const bulkHandling = ref(false)

  const hitKindOptions: Array<[string, string]> = [
    ['all', '全部来源'], ['post', '帖子'], ['comment', '评论'], ['love', '表白'], ['song', '歌声']
  ]
  const hitResolvedOptions: Array<[string, string]> = [
    ['all', '全部状态'], ['unresolved', '待处理'], ['resolved', '已解决']
  ]
  // wo55-348 处置动作选项：复用 HIT_ACTION_LABEL 三档口径。
  const hitActionOptions: Array<[string, string]> = [
    ['all', '全部动作'], ['hidden', '已隐藏'], ['blocked', '已拒绝'], ['rate_limited', '限流隐藏']
  ]

  const hitKindCounts = computed(() => {
    const counts: Record<string, number> = { all: hits.value.length }
    for (const k of ['post', 'comment', 'love', 'song']) {
      counts[k] = hits.value.filter((h) => h.source_kind === k).length
    }
    return counts
  })
  const hitResolvedCounts = computed(() => ({
    all: hits.value.length,
    unresolved: hits.value.filter((h) => !h.resolved_at).length,
    resolved: hits.value.filter((h) => h.resolved_at).length
  }))
  // wo55-348 各处置动作在最近 50 条里的条数（action 为其他值时不计入三档，只在「全部动作」里出现）。
  const hitActionCounts = computed(() => ({
    all: hits.value.length,
    hidden: hits.value.filter((h) => h.action === 'hidden').length,
    blocked: hits.value.filter((h) => h.action === 'blocked').length,
    rate_limited: hits.value.filter((h) => h.action === 'rate_limited').length
  }))
  const filteredHits = computed(() =>
    hits.value.filter(
      (h) =>
        (hitKindFilter.value === 'all' || h.source_kind === hitKindFilter.value) &&
        (hitResolvedFilter.value === 'all' ||
          (hitResolvedFilter.value === 'resolved' ? !!h.resolved_at : !h.resolved_at)) &&
        // wo55-348 按处置动作再筛一层（与来源/状态筛选叠加）。
        (hitActionFilter.value === 'all' || h.action === hitActionFilter.value)
    )
  )
  const unresolvedFilteredHits = computed(() => filteredHits.value.filter((h) => !h.resolved_at))

  async function loadModeration(): Promise<void> {
    modLoading.value = true
    modLoadError.value = ''
    try {
      const [settingsRes, wordsRes, hitsRes] = await Promise.all([
        supabase.from('site_settings').select('key, value').like('key', 'moderation%'),
        supabase.from('sensitive_words').select('*').order('id'),
        supabase.from('moderation_hits').select('*').order('created_at', { ascending: false }).limit(50)
      ])
      const firstError = settingsRes.error || wordsRes.error || hitsRes.error
      if (firstError) modLoadError.value = errText(firstError)
      const vals: Record<string, string> = {}
      ;(settingsRes.data ?? []).forEach((row: { key: string; value: string }) => {
        vals[row.key] = row.value
      })
      modEnabled.value = vals.moderation_enabled !== 'false'
      rateEnabled.value = vals.moderation_rate_enabled !== 'false'
      windowMin.value = vals.moderation_rate_window_minutes || '10'
      rateMax.value = vals.moderation_rate_max || '5'
      words.value = (wordsRes.data ?? []) as SensitiveWord[]
      hits.value = (hitsRes.data ?? []) as ModerationHit[]
      const { data: risk } = await supabase.rpc('admin_member_risk_list')
      if (Array.isArray(risk)) riskList.value = risk as RiskRow[]
      const authorIds = new Set<string>()
      hits.value.forEach((hit) => {
        if (hit.author_id) authorIds.add(hit.author_id)
      })
      if (authorIds.size) {
        const { data: dir } = await supabase.rpc('member_directory', { q: '', lim: 200, skip: 0 })
        const mp: Record<string, string> = {}
        ;((dir ?? []) as Array<{ id: string; display_name?: string | null; username?: string | null }>).forEach(
          (x) => {
            mp[x.id] = x.display_name ?? x.username ?? ''
          }
        )
        names.value = mp
      }
    } catch (e) {
      modLoadError.value = errText(e)
    } finally {
      modLoading.value = false
    }
  }

  async function saveSettings(): Promise<void> {
    const windowValue = Number(windowMin.value)
    const maxValue = Number(rateMax.value)
    if (!Number.isInteger(windowValue) || windowValue < 1 || windowValue > 1440) {
      ElMessage.error('限流窗口请填写 1–1440 的整数分钟。')
      return
    }
    if (!Number.isInteger(maxValue) || maxValue < 1 || maxValue > 1000) {
      ElMessage.error('连发上限请填写 1–1000 的整数条数。')
      return
    }
    savingSettings.value = true
    try {
      const { error } = await supabase.from('site_settings').upsert(
        [
          { key: 'moderation_enabled', value: String(modEnabled.value) },
          { key: 'moderation_rate_enabled', value: String(rateEnabled.value) },
          { key: 'moderation_rate_window_minutes', value: String(windowValue) },
          { key: 'moderation_rate_max', value: String(maxValue) }
        ],
        { onConflict: 'key' }
      )
      if (error) {
        ElMessage.error('自动防护设置保存失败：' + errText(error))
        return
      }
      await logAdminAction('moderation_settings_changed', {
        enabled: modEnabled.value,
        rateEnabled: rateEnabled.value,
        windowMinutes: windowValue,
        max: maxValue
      })
      ElMessage.success('自动防护设置已保存，数据库触发器立即按新设置执行。')
      await loadModeration()
    } finally {
      savingSettings.value = false
    }
  }

  async function toggleWord(word: SensitiveWord): Promise<void> {
    wordBusyId.value = word.id
    try {
      const { error } = await supabase
        .from('sensitive_words')
        .update({ enabled: !word.enabled })
        .eq('id', word.id)
      if (error) {
        ElMessage.error('敏感词更新失败：' + errText(error))
        return
      }
      await logAdminAction('sensitive_word_toggled', { word: word.word, enabled: !word.enabled })
      await loadModeration()
    } finally {
      wordBusyId.value = null
    }
  }

  async function changeWordLevel(word: SensitiveWord, level: string): Promise<void> {
    if (level === word.level) return
    wordBusyId.value = word.id
    try {
      const { error } = await supabase.from('sensitive_words').update({ level }).eq('id', word.id)
      if (error) {
        ElMessage.error('敏感词等级更新失败：' + errText(error))
        return
      }
      await logAdminAction('sensitive_word_level_changed', { word: word.word, level })
      await loadModeration()
    } finally {
      wordBusyId.value = null
    }
  }

  async function deleteWord(word: SensitiveWord): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `删除敏感词「${word.word}」？删除后包含该词的新内容不再被自动防护处理。`,
        '确认删除',
        { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    wordBusyId.value = word.id
    try {
      const { error } = await supabase.from('sensitive_words').delete().eq('id', word.id)
      if (error) {
        ElMessage.error('敏感词删除失败：' + errText(error))
        return
      }
      await logAdminAction('sensitive_word_deleted', { word: word.word })
      ElMessage.success(`敏感词「${word.word}」已删除。`)
      await loadModeration()
    } finally {
      wordBusyId.value = null
    }
  }

  function resetAddForm(): void {
    newWord.value = ''
    newLevel.value = 'hide'
  }

  async function addWord(): Promise<void> {
    const word = newWord.value.trim()
    if (!word) {
      ElMessage.error('请先填写敏感词。')
      return
    }
    if (word.length > 50) {
      ElMessage.error('敏感词请控制在 50 个字以内。')
      return
    }
    adding.value = true
    try {
      const { error } = await supabase
        .from('sensitive_words')
        .insert({ word, level: newLevel.value, enabled: true, created_by: currentUserId.value })
      if (error) {
        ElMessage.error(
          (error as { code?: string }).code === '23505'
            ? `敏感词「${word}」已存在。`
            : '敏感词添加失败：' + errText(error)
        )
        return
      }
      await logAdminAction('sensitive_word_added', { word, level: newLevel.value })
      addOpen.value = false
      resetAddForm()
      ElMessage.success(`敏感词「${word}」已添加。`)
      await loadModeration()
    } finally {
      adding.value = false
    }
  }

  async function runWordTest(): Promise<void> {
    const text = testText.value.trim()
    if (!text) {
      ElMessage.error('先输入一段要测试的话。')
      return
    }
    testBusy.value = true
    try {
      const { data, error } = await supabase.rpc('moderation_check_text', { p_text: text })
      if (error) {
        ElMessage.error('测试失败：' + errText(error))
        return
      }
      testResult.value = (data ?? []) as Array<{ word: string; level: string }>
    } finally {
      testBusy.value = false
    }
  }

  async function restoreHit(hit: ModerationHit): Promise<void> {
    if (!hit.source_id) return
    try {
      await ElMessageBox.confirm(
        '放行恢复这条内容？恢复后其他同学可以重新看到。',
        '确认放行',
        { confirmButtonText: '确认放行', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    hitBusyId.value = hit.id
    try {
      const { error } = await supabase.rpc('admin_moderate_content', {
        p_kind: hit.source_kind,
        p_id: hit.source_id,
        p_action: 'restore'
      })
      if (error) {
        ElMessage.error('放行失败：' + errText(error))
        return
      }
      ElMessage.success('已放行恢复，该条命中记录已标记解决。如需撤销，可到「审核中心」的操作记录里撤销。')
      await loadModeration()
    } finally {
      hitBusyId.value = null
    }
  }

  async function markHitHandled(hit: ModerationHit): Promise<void> {
    hitBusyId.value = hit.id
    try {
      const { error } = await supabase
        .from('moderation_hits')
        .update({ resolved_at: new Date().toISOString(), resolved_by: currentUserId.value })
        .eq('id', hit.id)
      if (error) {
        ElMessage.error('标记失败：' + errText(error))
        return
      }
      await logAdminAction('moderation_hit_handled', {
        hitId: hit.id,
        kind: hit.source_kind,
        action: hit.action
      })
      await loadModeration()
    } finally {
      hitBusyId.value = null
    }
  }

  // wo55-329：一键标记当前筛选后的全部待处理命中为已解决。只改标记，不放行、不恢复内容。
  async function markAllHitsHandled(): Promise<void> {
    const targets = unresolvedFilteredHits.value
    if (!targets.length) {
      ElMessage.info('当前筛选下没有待处理的命中记录。')
      return
    }
    try {
      await ElMessageBox.confirm(
        `将把当前筛选下的 ${targets.length} 条待处理命中记录全部标记为已解决（只改标记，不放行、不恢复内容）。确定继续吗？`,
        '全部标记已解决',
        { confirmButtonText: '全部标记已解决', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    bulkHandling.value = true
    let ok = 0
    let failed = 0
    try {
      for (const hit of targets) {
        const { error } = await supabase
          .from('moderation_hits')
          .update({ resolved_at: new Date().toISOString(), resolved_by: currentUserId.value })
          .eq('id', hit.id)
        if (error) failed += 1
        else ok += 1
      }
      await logAdminAction('moderation_hits_bulk_handled', { handled: ok, failed, total: targets.length })
      if (failed > 0) ElMessage.warning(`已标记 ${ok} 条为已解决，${failed} 条标记失败（请刷新后重试，或逐条处理）。`)
      else ElMessage.success(`已把 ${ok} 条待处理命中记录全部标记为已解决。`)
      await loadModeration()
    } finally {
      bulkHandling.value = false
    }
  }

  // wo55-276：导出当前筛选后的命中记录 CSV（列与列表展示一致）。
  function exportHitsCsv(): void {
    if (!filteredHits.value.length) return
    const csvCell = (v: string) => '"' + v.replace(/"/g, '""') + '"'
    const lines = [
      ['来源', '处理方式', '状态', '作者', '命中词', '时间'].map(csvCell).join(','),
      ...filteredHits.value.map((hit) =>
        [
          hitKindLabel(hit.source_kind),
          hitActionLabel(hit.action),
          hit.resolved_at ? '已解决' : '待处理',
          hit.author_id ? names.value[hit.author_id] || '班级成员' : '未知作者',
          hit.matched_word ?? '',
          hit.created_at ? new Date(hit.created_at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) : ''
        ]
          .map(csvCell)
          .join(',')
      )
    ]
    const stamp = new Date().toISOString().slice(0, 10)
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '安全防护命中记录-' + stamp + '.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    ElMessage.success('已导出当前筛选的 ' + filteredHits.value.length + ' 条命中记录为 CSV。')
  }

  // 会话过期自动跳转（旧站口径）：access token 过期且未被自动刷新时整页刷新回到登录态。
  let expiryTimer: number | null = null

  onMounted(() => {
    void loadCurrentSession()
    void loadOverview()
    void loadAnomalies()
    void loadSessions()
    void loadModeration()
    expiryTimer = window.setInterval(() => {
      if (expiresAt.value && expiresAt.value * 1000 < Date.now()) window.location.reload()
    }, 30_000)
  })

  onBeforeUnmount(() => {
    if (expiryTimer !== null) window.clearInterval(expiryTimer)
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
    gap: var(--deai-space-2);
  }

  .stat-card {
    padding: 16px;
  }

  .stat-value {
    font-size: 24px;
    font-weight: 800;
    line-height: 1.2;
  }

  .stat-value.stat-warn {
    color: #be123c;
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

  .summary-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-1);
    align-items: center;
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .setting-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--deai-space-1);
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .setting-row:first-of-type {
    border-top: none;
  }

  .setting-inputs {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .setting-field {
    display: grid;
    gap: var(--deai-space-1);
    flex: 1 1 140px;
  }

  .list-row {
    border-top: 1px solid var(--el-border-color-lighter);
    padding-top: var(--deai-space-1);
    margin-top: 8px;
  }

  .list-row:first-child {
    border-top: none;
    padding-top: 0;
    margin-top: 0;
  }

  .word-text {
    overflow-wrap: anywhere;
    min-width: 0;
  }

  .row-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .chip-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-1);
  }

  .test-hits {
    display: grid;
    gap: var(--deai-space-1);
  }

  .test-hit {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }

  .detail-list {
    margin: 0;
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

  .matrix-wrap {
    overflow-x: auto;
    margin-top: var(--deai-space-2);
  }

  .matrix-table {
    border-collapse: collapse;
    width: 100%;
    min-width: 480px;
  }

  .matrix-cell {
    padding: var(--deai-space-1) var(--deai-space-1);
    font-size: 13px;
    text-align: center;
    border-top: 1px solid var(--el-border-color-lighter);
    white-space: nowrap;
  }

  .matrix-head {
    border-top: none;
    color: var(--el-text-color-secondary);
    font-size: 12.5px;
  }

  .matrix-left {
    text-align: left;
  }

  .matrix-cap {
    font-weight: 600;
  }
</style>
