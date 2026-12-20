<template>
  <div class="admin-analytics-page">
    <!-- 看板头：区间切换 + 刷新 + 导出（口径与旧站 AdminAnalyticsCenter 一致） -->
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">数据分析中心</h3>
          <p class="text-xs text-g-500 mt-1">全站运营数据汇总 · 成员活跃榜单仅超管可见，不展示内容正文</p>
        </div>
        <div class="head-actions">
          <ElButton size="small" :loading="loading" @click="() => void load()">刷新数据</ElButton>
          <ElButton size="small" :disabled="loading || series.length === 0" @click="exportDailyCsv">导出每日明细 CSV</ElButton>
          <ElButton size="small" :disabled="loading || series.length === 0" @click="exportMemberGrowthCsv">导出成员增长 CSV</ElButton>
          <ElButton size="small" :disabled="loading || !data" @click="exportDashboardJson">导出看板 JSON</ElButton>
        </div>
      </div>
      <div class="toolbar">
        <ElButton
          v-for="v in [7, 14, 30, 90]"
          :key="v"
          :type="days === v ? 'primary' : 'default'"
          size="small"
          @click="days = v"
        >
          {{ v }} 天
        </ElButton>
        <span class="text-xs text-g-500">上次刷新：{{ lastRefreshedAt ? new Date(lastRefreshedAt).toLocaleTimeString() : '尚未刷新' }}</span>
      </div>
      <p v-if="data" class="text-xs text-g-500 mt-2">统计区间：近 {{ data.days }} 天 · 更新于 {{ new Date(data.generated_at).toLocaleString() }}</p>
      <p v-if="error" class="text-xs mt-2" style="color: var(--deai-danger)">读取失败：{{ error }}</p>
    </div>

    <!-- wo55-144 审核量异常波动提醒 -->
    <div v-if="reviewSpike" class="art-card p-4 mb-4" role="alert" style="border: 1px solid #e8c87a; background: #fffaf0">
      <p class="text-sm font-bold" style="color: #7a5a12">今日举报与反馈量明显高于平时，请留意审核队列</p>
      <p class="text-xs text-g-500 mt-1">今日 {{ reviewSpike.today }} 条 · 前 7 天日均 {{ reviewSpike.avg.toFixed(1) }} 条</p>
    </div>

    <p v-if="loading && !data" class="text-sm text-g-500 mb-4">正在汇总数据…</p>

    <template v-if="totals">
      <!-- 核心指标卡 -->
      <div class="stat-grid mb-4">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ totals.members.toLocaleString() }}</div>
          <div class="stat-label">注册成员</div>
          <div class="stat-hint">{{ signupDelta === null ? `其中 ${totals.joined_members.toLocaleString()} 人已加入` : `较上 7 天 ${fmtDelta(signupDelta)} · 其中 ${totals.joined_members.toLocaleString()} 人已加入` }}</div>
          <Sparkline :values="series.map((i) => i.signups)" color="#b48df3" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ totals.new_members_7d.toLocaleString() }}</div>
          <div class="stat-label">近 7 天新增</div>
          <div class="stat-hint">{{ signupDelta === null ? `近 30 天新增 ${totals.new_members_30d.toLocaleString()} 人` : `较上 7 天 ${fmtDelta(signupDelta)} · 近 30 天新增 ${totals.new_members_30d.toLocaleString()} 人` }}</div>
          <Sparkline :values="series.map((i) => i.signups)" color="#b48df3" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ totals.content_active_7d.toLocaleString() }}</div>
          <div class="stat-label">近 7 天内容活跃成员</div>
          <div class="stat-hint">{{ activeDelta === null ? '按发布、评论、上传或发送消息去重' : `较上 7 天 ${fmtDelta(activeDelta)} · 按发布、评论、上传或发送消息去重` }}</div>
          <Sparkline :values="series.map((i) => i.content_active_members)" color="#e8a33d" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ totals.content_active_30d.toLocaleString() }}</div>
          <div class="stat-label">近 30 天内容活跃成员</div>
          <div class="stat-hint">{{ contentDelta === null ? '不是登录 DAU，不代表登录人数' : `内容活动较上 7 天 ${fmtDelta(contentDelta)} · 不是登录 DAU` }}</div>
          <Sparkline :values="contentTotals" color="#67c23a" />
        </div>
        <div class="art-card deai-card stat-card clickable" @click="goToReviewCenter">
          <div class="stat-value">{{ todayPending === null ? '未统计' : todayPending.toLocaleString() }}</div>
          <div class="stat-label">今日待办数</div>
          <div class="stat-hint">今日举报与反馈提交数，点卡片去审核中心处理</div>
          <Sparkline :values="todayPendingSpark" color="#e6a23c" />
        </div>
        <div class="art-card deai-card stat-card clickable" @click="goToMembers">
          <div class="stat-value">{{ todaySignups === null ? '未统计' : todaySignups.toLocaleString() }}</div>
          <div class="stat-label">今日新增成员</div>
          <div class="stat-hint">今日新增注册成员，点卡片去成员管理</div>
          <Sparkline :values="series.map((i) => i.signups)" color="#b48df3" />
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ avgDailySignups30d === null ? '未统计' : avgDailySignups30d.toFixed(1) }}</div>
          <div class="stat-label">近 30 天日均新增成员</div>
          <div class="stat-hint">近 30 天新增总数 / 实际天数</div>
          <Sparkline :values="series.map((i) => i.signups)" color="#e8a33d" />
        </div>
      </div>

      <!-- wo55-160 周环比 -->
      <div v-if="weekOverWeek" class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">周环比</h3>
        <p class="text-xs text-g-500 mt-1">本周 = 近 7 天求和；上周 = 再往前 7 天求和。审核提交量 = 举报 + 反馈提交数；已处理审核数接口未提供，不在这里编造。</p>
        <div class="stat-grid mt-4">
          <div v-for="m in weekOverWeek" :key="m.label" class="art-card deai-card stat-card">
            <div class="stat-value">{{ m.current.toLocaleString() }}</div>
            <div class="stat-label">本周{{ m.label }}</div>
            <div class="stat-hint" :style="m.pct !== null && ((m.invert && m.pct > 0) || (!m.invert && m.pct < 0)) ? 'color: var(--deai-danger)' : ''">
              {{ m.prev === null ? '上周对比未统计（区间不足 14 天）' : `上周 ${(m.prev ?? 0).toLocaleString()} · 变化 ${m.diff !== null && m.diff >= 0 ? '+' : ''}${(m.diff ?? 0).toLocaleString()}` }}
            </div>
            <Sparkline :values="m.spark" color="#b48df3" />
          </div>
        </div>
      </div>

      <!-- wo55-109/110/111 本周周报 -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="flex-cb mb-2">
          <div>
            <h3 class="text-base font-bold">本周周报</h3>
            <p class="text-xs text-g-500 mt-1">按已有趋势数据汇总近 7 天关键数；取不到的项写「未统计」，不编造。</p>
          </div>
          <div class="head-actions">
            <ElButton size="small" :disabled="loading || series.length === 0" @click="buildWeeklyReport">生成本周周报</ElButton>
            <ElButton size="small" :disabled="!weeklyReport" @click="() => void copyWeeklyReport()">复制周报</ElButton>
            <ElButton size="small" :disabled="!weeklyReport" @click="downloadWeeklyReport">下载周报 .md</ElButton>
          </div>
        </div>
        <pre v-if="weeklyReport" class="report-pre">{{ weeklyReport }}</pre>
        <p v-else class="text-xs text-g-500">点「生成本周周报」后在这里查看本周汇总与上周对比。</p>
      </div>

      <!-- wo55-232 今日日报 -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="flex-cb mb-2">
          <div>
            <h3 class="text-base font-bold">今日日报</h3>
            <p class="text-xs text-g-500 mt-1">按已有趋势数据汇总今日关键数、累计数、审核量提醒与留存要点；取不到的项写「未统计」，不编造。</p>
          </div>
          <div class="head-actions">
            <ElButton size="small" :disabled="loading || series.length === 0" @click="buildDailyReport">生成今日日报</ElButton>
            <ElButton size="small" :disabled="!dailyReport" @click="() => void copyDailyReport()">复制日报</ElButton>
            <ElButton size="small" :disabled="!dailyReport" @click="downloadDailyReport">下载日报 .md</ElButton>
          </div>
        </div>
        <pre v-if="dailyReport" class="report-pre">{{ dailyReport }}</pre>
        <p v-else class="text-xs text-g-500">点「生成今日日报」后在这里查看今日汇总。</p>
      </div>

      <!-- wo55-449 报表订阅 -->
      <div class="art-card deai-card p-4 mb-4">
        <div class="flex-cb mb-2">
          <div>
            <h3 class="text-base font-bold">报表订阅</h3>
            <p class="text-xs text-g-500 mt-1">定时 / 周期报表邮件：日报 / 周报 / 月报发到指定管理员邮箱，阈值命中时加急发送。新建、阈值加急、预览本次报表与失败重试去「报表订阅」页签。</p>
          </div>
          <div class="head-actions">
            <ElButton size="small" :loading="reportLoading" @click="loadReportSection">刷新</ElButton>
            <ElButton size="small" type="primary" @click="goToReportSubscriptions">新增订阅</ElButton>
          </div>
        </div>

        <div v-if="reportSubs.length" class="stat-grid mt-4">
          <div class="art-card deai-card stat-card">
            <div class="stat-value">{{ reportSubs.filter((s) => s.is_enabled).length }}</div>
            <div class="stat-label">启用中订阅</div>
            <div class="stat-hint">共 {{ reportSubs.length }} 个订阅</div>
          </div>
          <div class="art-card deai-card stat-card">
            <div class="stat-value">{{ reportSent7d }}</div>
            <div class="stat-label">近 7 天已发送</div>
            <div class="stat-hint">成功发送的报表邮件数</div>
          </div>
          <div class="art-card deai-card stat-card">
            <div class="stat-value">{{ reportFailedCount }}</div>
            <div class="stat-label">失败待重试</div>
            <div class="stat-hint">去「报表订阅」页签重试</div>
          </div>
        </div>

        <p v-if="reportLoading && !reportSubs.length" class="text-xs text-g-500 mt-2">正在读取订阅…</p>
        <p v-else-if="!reportSubs.length" class="text-xs text-g-500 mt-2">
          暂无报表订阅，点右上「新增订阅」添加。
        </p>
        <div v-else class="table-wrap mt-2">
          <ElTable :data="reportSubs" stripe style="width: 100%" :min-width="560">
            <ElTableColumn prop="subscriber_email" label="订阅人" min-width="200" show-overflow-tooltip />
            <ElTableColumn label="报表类型" min-width="80">
              <template #default="{ row }">{{ reportTypeLabel(row.report_type) }}</template>
            </ElTableColumn>
            <ElTableColumn label="最近发送" min-width="200">
              <template #default="{ row }">
                <template v-if="reportLatestSend(row.id)">
                  <div>{{ reportLatestSend(row.id)!.sent_at ? new Date(reportLatestSend(row.id)!.sent_at!).toLocaleString() : '时间未知' }}</div>
                  <ElTag :type="reportLatestSend(row.id)!.status === 'sent' ? 'success' : reportLatestSend(row.id)!.status === 'failed' ? 'danger' : 'info'" size="small">
                    {{ reportLatestSend(row.id)!.status === 'sent' ? '发送成功' : reportLatestSend(row.id)!.status === 'failed' ? '发送失败' : '发送中' }}
                  </ElTag>
                  <span v-if="reportLatestSend(row.id)!.opened_at" class="text-xs text-g-500"> · 已打开</span>
                  <span v-else-if="reportLatestSend(row.id)!.status === 'sent'" class="text-xs text-g-500"> · 未打开</span>
                </template>
                <span v-else class="text-xs text-g-500">尚未发送</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="状态" min-width="110">
              <template #default="{ row }">
                <ElSwitch
                  :model-value="row.is_enabled"
                  :loading="reportToggleBusyId === row.id"
                  :disabled="reportToggleBusyId === row.id"
                  active-text="启用"
                  inactive-text="停用"
                  @change="(v: string | number | boolean) => toggleReportSub(row, v === true)"
                />
              </template>
            </ElTableColumn>
          </ElTable>
        </div>
      </div>

      <!-- wo55-088 成员活跃度 -->
      <div v-if="activityStats" class="stat-grid mb-4">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activityStats.active7d.toLocaleString() }}</div>
          <div class="stat-label">近 7 天活跃成员</div>
          <div class="stat-hint">按最后活跃时间统计</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activityStats.active30d.toLocaleString() }}</div>
          <div class="stat-label">近 30 天活跃成员</div>
          <div class="stat-hint">按最后活跃时间统计</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activityStats.total.toLocaleString() }}</div>
          <div class="stat-label">总成员数</div>
          <div class="stat-hint">按最后活跃时间统计 · 含从未活跃成员</div>
        </div>
      </div>
      <div v-else class="art-card deai-card p-4 mb-4">
        <p v-if="activityError" class="text-xs" style="color: var(--deai-danger)">活跃数据读取失败：{{ activityError }}</p>
        <p v-else class="text-xs text-g-500">正在汇总成员活跃数据…</p>
      </div>

      <!-- wo55-327 成员活跃度分档 -->
      <div class="stat-grid mb-4">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activityBuckets === null ? '未统计' : activityBuckets.within7.toLocaleString() }}</div>
          <div class="stat-label">近 7 天活跃</div>
          <div class="stat-hint">最后活跃在 7 天内</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activityBuckets === null ? '未统计' : activityBuckets.days8to30.toLocaleString() }}</div>
          <div class="stat-label">8–30 天活跃</div>
          <div class="stat-hint">最后活跃在 8–30 天前</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activityBuckets === null ? '未统计' : activityBuckets.over30.toLocaleString() }}</div>
          <div class="stat-label">超 30 天未活跃</div>
          <div class="stat-hint">最后活跃在 30 天前</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activityBuckets === null ? '未统计' : activityBuckets.never.toLocaleString() }}</div>
          <div class="stat-label">从未上线</div>
          <div class="stat-hint">无登录与在线心跳记录</div>
        </div>
      </div>
      <p v-if="activityBuckets" class="text-xs text-g-500 mb-4">四档人数之和 = 总成员数 {{ activityBuckets.total.toLocaleString() }} 人；口径：最后活跃时间 = 登录时间与在线心跳两者较晚者（与成员管理 wo55-244 一致）。</p>

      <!-- wo55-089/090 活跃 Top 榜与沉寂提醒 -->
      <div v-if="activityStats" class="two-col mb-4">
        <div class="art-card deai-card p-4">
          <h3 class="text-base font-bold">活跃成员 Top 榜</h3>
          <p class="text-xs text-g-500 mt-1">统计窗口：近 {{ topWindow }} 天内有活跃记录的成员，按最后活跃时间倒序取前 10 名；数据来源：admin_member_accounts 的最后活跃时间（登录或在线心跳两者较晚者）。</p>
          <div class="toolbar mt-2">
            <ElButton v-for="w in [7, 30]" :key="w" :type="topWindow === w ? 'primary' : 'default'" size="small" @click="topWindow = w as 7 | 30">近 {{ w }} 天</ElButton>
          </div>
          <ElTable :data="topActiveWindow" style="width: 100%" :empty-text="`近 ${topWindow} 天内暂无活跃记录（未统计）`">
            <ElTableColumn label="排名" width="60"><template #default="{ row }">{{ row.rank }}</template></ElTableColumn>
            <ElTableColumn label="成员"><template #default="{ row }">{{ row.display_name || row.username }}</template></ElTableColumn>
            <ElTableColumn label="用户名" prop="username" />
            <ElTableColumn label="角色"><template #default="{ row }">{{ roleLabel(row.role) }}</template></ElTableColumn>
            <ElTableColumn label="最后活跃"><template #default="{ row }">{{ row.last_seen_at ? timeAgo(row.last_seen_at) : '从未活跃' }}</template></ElTableColumn>
          </ElTable>
          <div class="toolbar mt-2">
            <ElButton size="small" :disabled="topActiveWindow.length === 0" @click="exportTopActiveCsv">导出活跃 Top 10 CSV（近 {{ topWindow }} 天）</ElButton>
            <span v-if="topActiveWindow.length === 0" class="text-xs text-g-500">暂无活跃记录可导出</span>
          </div>
        </div>

        <div class="art-card deai-card p-4">
          <h3 class="text-base font-bold">沉寂成员提醒</h3>
          <p class="text-xs text-g-500 mt-1">超过 30 天未活跃的成员共 {{ activityStats.dormantCount.toLocaleString() }} 人（含从未活跃），下面列出最久未活跃的前 10 名。</p>
          <ElTable :data="activityStats.dormantTop" style="width: 100%" empty-text="暂无沉寂成员">
            <ElTableColumn label="成员"><template #default="{ row }">{{ row.display_name || row.username }}</template></ElTableColumn>
            <ElTableColumn label="用户名" prop="username" />
            <ElTableColumn label="最后活跃"><template #default="{ row }">{{ row.last_seen_at ? timeAgo(row.last_seen_at) : '从未活跃' }}</template></ElTableColumn>
            <ElTableColumn label="操作" width="110"><template #default><ElButton size="small" @click="goToMembers">去成员管理</ElButton></template></ElTableColumn>
          </ElTable>
          <div class="toolbar mt-2">
            <ElButton size="small" :disabled="activityStats.dormantCount === 0" @click="notifyDormantMembers">通知沉寂成员（{{ activityStats.dormantCount.toLocaleString() }}）</ElButton>
            <span class="text-xs text-g-500">{{ activityStats.dormantCount === 0 ? '暂无沉寂成员，无需通知' : '点后跳到通知中心，收件人已填好；只带入仍在班的成员（最多 100 位）' }}</span>
          </div>
        </div>
      </div>

      <!-- wo55-161/182/231 成员留存简表 -->
      <div v-if="activity" class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">成员留存简表</h3>
        <p class="text-xs text-g-500 mt-1">按注册周分组：该周注册的成员中，近 7 天 / 近 30 天内仍有活跃记录（登录或在线心跳）的占比。注册不久的周留存天然偏高，仅作参考。</p>
        <template v-if="retentionCohorts && retentionCohorts.cohorts.length > 0">
          <ElTable :data="retentionCohorts.cohorts" style="width: 100%" empty-text="暂无留存数据">
            <ElTableColumn label="注册周"><template #default="{ row }">{{ row.weekStart.slice(5) }} 当周</template></ElTableColumn>
            <ElTableColumn label="该周注册"><template #default="{ row }">{{ row.total.toLocaleString() }}</template></ElTableColumn>
            <ElTableColumn label="近 7 天仍活跃"><template #default="{ row }">{{ row.active7.toLocaleString() }}</template></ElTableColumn>
            <ElTableColumn label="7 天留存率"><template #default="{ row }">{{ row.rate7.toFixed(1) }}%</template></ElTableColumn>
            <ElTableColumn label="近 30 天仍活跃"><template #default="{ row }">{{ row.active30.toLocaleString() }}</template></ElTableColumn>
            <ElTableColumn label="30 天留存率"><template #default="{ row }">{{ row.rate30.toFixed(1) }}%</template></ElTableColumn>
          </ElTable>
          <div class="toolbar mt-2">
            <ElButton size="small" @click="exportRetentionCsv">导出留存 CSV</ElButton>
          </div>
          <div class="mt-4">
            <h4 class="text-sm font-bold">留存趋势（近 30 天活跃占比）</h4>
            <p class="text-xs text-g-500 mt-1">各注册周的成员中，近 30 天内仍有活跃记录的占比（纵轴为百分比）。</p>
            <BarChart :labels="retentionBarLabels" :values="retentionBarValues" aria-label="各注册周近 30 天活跃占比柱状图" color="#b48df3" />
          </div>
          <p v-if="retentionCohorts.missingCreated > 0" class="text-xs text-g-500 mt-2">另有 {{ retentionCohorts.missingCreated }} 人无注册日期，未计入分组。</p>
        </template>
        <template v-else>
          <p class="text-xs text-g-500 mt-2">留存未统计：成员账号接口未返回注册日期。</p>
          <p class="text-xs text-g-500 mt-2">暂无留存数据</p>
        </template>
      </div>
      <div v-else class="art-card deai-card p-4 mb-4">
        <p v-if="activityError" class="text-xs" style="color: var(--deai-danger)">留存数据读取失败：{{ activityError }}</p>
        <p v-else class="text-xs text-g-500">正在汇总成员留存数据…</p>
      </div>

      <!-- wo55-181/253 趋势图区间切换 + 每日内容活动趋势 -->
      <div class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">每日内容活动趋势</h3>
        <p class="text-xs text-g-500 mt-1">按每日创建时间统计。已删除的动态和评论不计入；聊天仅统计消息数量，不读取消息正文。</p>
        <div class="toolbar mt-2">
          <ElButton v-for="v in [7, 30, 90]" :key="v" :type="trendDays === v ? 'primary' : 'default'" size="small" @click="trendDays = v as 7 | 30 | 90">近 {{ v }} 天</ElButton>
          <span class="text-xs text-g-500">只切趋势图，其他卡片口径不动</span>
          <span v-if="trendDays === 90" class="text-xs text-g-500">当前显示 {{ trendSeries.length }} 天{{ trendSeries.length < 90 ? '（所选区间不足 90 天，按实际返回天数显示）' : '' }}</span>
        </div>
        <LineChart :labels="trendLabels" :series="contentTrendSeries" aria-label="每日动态、评论、照片和聊天消息趋势" />
      </div>

      <!-- wo55-204 趋势图指标显隐开关 -->
      <div class="toolbar mb-4" role="group" aria-label="趋势图指标显隐">
        <span class="text-xs text-g-500">趋势图指标显隐：</span>
        <ElButton :type="trendVisible.reports ? 'primary' : 'default'" size="small" @click="trendVisible.reports = !trendVisible.reports">举报曲线</ElButton>
        <ElButton :type="trendVisible.feedbacks ? 'primary' : 'default'" size="small" @click="trendVisible.feedbacks = !trendVisible.feedbacks">反馈曲线</ElButton>
        <ElButton :type="trendVisible.members ? 'primary' : 'default'" size="small" @click="trendVisible.members = !trendVisible.members">累计注册曲线</ElButton>
      </div>

      <div class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">每日审核趋势</h3>
        <p class="text-xs text-g-500 mt-1">按每日创建时间统计举报与反馈的提交数。只计数量，不展示举报/反馈内容与提交人。</p>
        <LineChart v-if="trendVisible.reports || trendVisible.feedbacks" :labels="trendLabels" :series="reviewTrendSeries" aria-label="每日举报与反馈提交数趋势" />
        <p v-else class="text-xs text-g-500 mt-2">举报与反馈曲线已隐藏，点上方开关恢复显示。</p>
      </div>

      <div class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">注册成员累计趋势</h3>
        <p class="text-xs text-g-500 mt-1">按当日累计注册成员。区间末日等于当前注册总数，往前按每日新增倒推；区间开始前的注册数只进基数，不拆日。</p>
        <LineChart v-if="trendVisible.members" :labels="trendLabels" :series="memberTrendSeries" aria-label="累计注册成员趋势" />
        <p v-else class="text-xs text-g-500 mt-2">累计注册曲线已隐藏，点上方开关恢复显示。</p>
      </div>

      <div class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">内容增长</h3>
        <p class="text-xs text-g-500 mt-1">每日内容活动总量（动态 + 评论 + 照片 + 聊天消息）。</p>
        <BarChart :labels="trendLabels" :values="trendContentTotals" aria-label="每日内容活动总量柱状图" color="#67c23a" />
      </div>

      <div class="two-col mb-4">
        <div class="art-card deai-card p-4">
          <h3 class="text-base font-bold">内容占比</h3>
          <p class="text-xs text-g-500 mt-1">累计内容按类型分布。</p>
          <DonutChart :segments="shareSegments" center-label="累计内容" />
        </div>
        <div class="art-card deai-card p-4">
          <h3 class="text-base font-bold">内容排行</h3>
          <p class="text-xs text-g-500 mt-1">按累计数量排序。</p>
          <ElTable :data="rankRows" style="width: 100%" empty-text="暂无内容统计">
            <ElTableColumn label="排名" prop="rank" width="60" />
            <ElTableColumn label="内容类型" prop="label" />
            <ElTableColumn label="累计"><template #default="{ row }">{{ row.value.toLocaleString('zh-CN') }}</template></ElTableColumn>
            <ElTableColumn label="占比"><template #default="{ row }">{{ row.share.toFixed(1) }}%</template></ElTableColumn>
          </ElTable>
        </div>
      </div>

      <div class="art-card deai-card p-4 mb-4">
        <h3 class="text-base font-bold">最近 7 天每日明细</h3>
        <ElTable :data="recentDays" style="width: 100%" empty-text="暂无每日明细">
          <ElTableColumn label="日期"><template #default="{ row }">{{ new Date(row.day).toLocaleDateString() }}</template></ElTableColumn>
          <ElTableColumn label="注册"><template #default="{ row }">{{ row.signups.toLocaleString() }}</template></ElTableColumn>
          <ElTableColumn label="内容活动"><template #default="{ row }">{{ (row.posts + row.comments + row.photos + row.chat_messages).toLocaleString() }}</template></ElTableColumn>
          <ElTableColumn label="活跃成员"><template #default="{ row }">{{ row.content_active_members.toLocaleString() }}</template></ElTableColumn>
        </ElTable>
      </div>
    </template>

    <div class="art-card deai-card p-4">
      <h3 class="text-sm font-bold">统计口径</h3>
      <p class="text-xs text-g-500 mt-1" style="line-height: 1.7">
        “内容活跃成员”按当日有发布动态、评论、上传照片、普通留言、发送聊天、表白墙或歌声墙内容的不同账号去重。它不等于登录活跃人数。举报与反馈趋势只计每日提交数量，不展示内容与提交人；累计注册曲线按区间末日注册总数往前按每日新增倒推。所有统计只返回聚合数值，不包含账号 ID、邮箱、聊天内容或帖子正文。成员活跃度另取自超管专用的 admin_member_accounts，按最后活跃时间（登录时间与在线心跳两者较晚者）统计，仅超管可见，不展示邮箱与内容。周环比口径：本周为近 7 天求和，上周为再往前 7 天求和，区间不足 14 天时上周对比写「未统计」；审核提交量为举报与反馈提交数之和，已处理审核数接口未提供。成员留存简表口径：按注册周（UTC 周一分组）统计该周注册成员中近 7 天 / 近 30 天内仍有活跃记录的占比，注册日期缺失的成员不计入分组。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { timeAgo, logAdminAction } from '@/utils/overview'
  import { ElMessage } from 'element-plus'
  import { useRouter } from 'vue-router'
  import {
    reportTypeLabel,
    listReportSubscriptions,
    listReportSendLogs,
    setReportSubscriptionEnabled,
    latestSendBySubscription
  } from '@/utils/reportSubscriptions'
  import type { ReportSubscription, ReportSendLog } from '@/utils/reportSubscriptions'
  import Sparkline from './Sparkline.vue'
  import LineChart from './LineChart.vue'
  import type { LineSeries } from './LineChart.vue'
  import BarChart from './BarChart.vue'
  import DonutChart from './DonutChart.vue'
  import type { DonutSegment } from './DonutChart.vue'

  interface Totals {
    members: number
    joined_members: number
    admins: number
    new_members_7d: number
    new_members_30d: number
    posts: number
    daily_posts: number
    comments: number
    photos: number
    chat_messages: number
    love_wall_posts: number
    song_posts: number
    board_messages: number
    reports: number
    content_active_7d: number
    content_active_30d: number
  }

  interface DailyPoint {
    day: string
    signups: number
    posts: number
    daily_posts: number
    comments: number
    photos: number
    chat_messages: number
    love_wall_posts: number
    song_posts: number
    board_messages: number
    content_active_members: number
    reports: number
    feedbacks: number
  }

  interface AnalyticsData {
    generated_at: string
    days: number
    totals: Totals
    series: DailyPoint[]
  }

  interface MemberAccountRow {
    id: string
    username: string
    display_name: string | null
    role: string
    created_at: string | null
    last_sign_in_at: string | null
    presence_updated_at: string | null
  }

  interface MemberActivity {
    id: string
    username: string
    display_name: string | null
    role: string
    created_at: string | null
    last_seen_at: string | null
  }

  interface RankedMember extends MemberActivity {
    rank: number
    seenMs: number
  }

  interface ActivityStats {
    total: number
    active7d: number
    active30d: number
    dormantCount: number
    dormantTop: RankedMember[]
    dormantAll: RankedMember[]
    topActive: RankedMember[]
    topActive7: RankedMember[]
    topActive30: RankedMember[]
  }

  interface WeekMetric {
    label: string
    current: number
    prev: number | null
    diff: number | null
    pct: number | null
    invert: boolean
    spark: number[]
  }

  interface Cohort {
    weekStart: string
    total: number
    active7: number
    active30: number
    rate7: number
    rate30: number
  }

  const router = useRouter()

  const days = ref(30)
  const trendDays = ref<7 | 30 | 90>(30)
  const topWindow = ref<7 | 30>(7)
  const trendVisible = ref({ reports: true, feedbacks: true, members: true })
  const data = ref<AnalyticsData | null>(null)
  const loading = ref(true)
  const error = ref('')
  const activity = ref<MemberActivity[] | null>(null)
  const activityError = ref('')
  const weeklyReport = ref<string | null>(null)
  const dailyReport = ref<string | null>(null)
  const lastRefreshedAt = ref<string | null>(null)

  /** 注册日期所在周的周一（UTC 日期），wo55-161 留存按注册周分组用。 */
  function weekMonday(iso: string): string {
    const d = new Date(iso)
    const diff = (d.getUTCDay() + 6) % 7
    return new Date(d.getTime() - diff * 86400 * 1000).toISOString().slice(0, 10)
  }

  function roleLabel(role: string): string {
    return role === 'super_admin' ? '超级管理员' : role === 'admin' ? '内容管理员' : '成员'
  }

  /** 最近上线：登录时间与在线心跳较晚者（旧站 lib/lastSeen 口径，与成员管理一致）。 */
  function lastSeenAt(a: MemberAccountRow): string | null {
    const login = a.last_sign_in_at ? Date.parse(a.last_sign_in_at) : NaN
    const presence = a.presence_updated_at ? Date.parse(a.presence_updated_at) : NaN
    const best = Math.max(Number.isFinite(login) ? login : 0, Number.isFinite(presence) ? presence : 0)
    if (!best) return null
    return new Date(best).toISOString()
  }

  /** 近 7 天合计 vs 再往前 7 天合计的环比；上期为 0 时不编造，返回 null。 */
  function deltaPctFor(values: number[]): number | null {
    if (values.length < 14) return null
    const prev = values.slice(-14, -7).reduce((a, b) => a + b, 0)
    if (prev === 0) return null
    const last = values.slice(-7).reduce((a, b) => a + b, 0)
    return ((last - prev) / prev) * 100
  }

  function fmtDelta(pct: number): string {
    return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load() {
    loading.value = true
    error.value = ''
    const { data: result, error: rpcError } = await supabase.rpc('admin_analytics_overview', { p_days: days.value })
    if (rpcError) {
      error.value = errMsg(rpcError)
      data.value = null
      ElMessage.error('数据分析读取失败：' + errMsg(rpcError))
    } else {
      data.value = (result ?? null) as unknown as AnalyticsData | null
    }
    const { data: accounts, error: accountsError } = await supabase.rpc('admin_member_accounts')
    if (accountsError) {
      activityError.value = errMsg(accountsError)
      activity.value = null
    } else {
      activityError.value = ''
      activity.value = ((accounts ?? []) as MemberAccountRow[]).map((row) => ({
        id: row.id,
        username: row.username,
        display_name: row.display_name,
        role: row.role,
        created_at: row.created_at ?? null,
        last_seen_at: lastSeenAt(row)
      }))
    }
    loading.value = false
    lastRefreshedAt.value = new Date().toISOString()
  }

  watch(days, () => {
    void load()
  })

  onMounted(() => {
    void load()
    void loadReportSection()
  })

  const totals = computed(() => data.value?.totals ?? null)
  const series = computed(() => data.value?.series ?? [])
  const contentTotals = computed(() => series.value.map((i) => i.posts + i.comments + i.photos + i.chat_messages))
  const signupDelta = computed(() => deltaPctFor(series.value.map((i) => i.signups)))
  const contentDelta = computed(() => deltaPctFor(contentTotals.value))
  const activeDelta = computed(() => deltaPctFor(series.value.map((i) => i.content_active_members)))
  const recentDays = computed(() => series.value.slice(-7).reverse())
  const trendSeries = computed(() => series.value.slice(-trendDays.value))
  const trendLabels = computed(() =>
    trendSeries.value.map((i) => {
      const d = new Date(i.day)
      return `${d.getMonth() + 1}-${d.getDate()}`
    })
  )
  const trendContentTotals = computed(() =>
    trendSeries.value.map((i) => i.posts + i.comments + i.photos + i.chat_messages)
  )

  /** wo55-063 累计注册成员曲线：区间末日 = 当前注册总数，往前按每日新增倒推。 */
  const cumulativeMembers = computed(() => {
    if (!totals.value) return []
    const out = new Array<number>(series.value.length)
    let after = 0
    for (let i = series.value.length - 1; i >= 0; i--) {
      out[i] = totals.value.members - after
      after += series.value[i].signups
    }
    return out
  })
  const trendCumulative = computed(() => cumulativeMembers.value.slice(-trendDays.value))

  /** wo55-144 审核量异常波动提醒：今日举报+反馈超过前 7 天日均 2 倍才提醒。 */
  const reviewSpike = computed(() => {
    if (series.value.length < 8) return null
    const today = series.value[series.value.length - 1]
    const todayCount = (today.reports ?? 0) + (today.feedbacks ?? 0)
    const prevTotal = series.value.slice(-8, -1).reduce((sum, i) => sum + (i.reports ?? 0) + (i.feedbacks ?? 0), 0)
    const avg = prevTotal / 7
    if (!(todayCount > avg * 2)) return null
    return { today: todayCount, avg }
  })

  const activityStats = computed((): ActivityStats | null => {
    if (!activity.value) return null
    const now = Date.now()
    const seen = activity.value.map((m) => ({
      ...m,
      seenMs: m.last_seen_at ? Date.parse(m.last_seen_at) : NaN
    }))
    const isActiveWithin = (m: (typeof seen)[number], d: number) =>
      Number.isFinite(m.seenMs) && now - m.seenMs <= d * 86400 * 1000
    const rank = (list: (typeof seen)[number][]): RankedMember[] =>
      list.map((m, index) => ({ ...m, rank: index + 1 }))
    const topIn = (d: number) =>
      rank(
        seen
          .filter((m) => isActiveWithin(m, d))
          .sort((a, b) => b.seenMs - a.seenMs)
          .slice(0, 10)
      )
    const dormant = seen
      .filter((m) => !isActiveWithin(m, 30))
      .sort((a, b) => (Number.isFinite(a.seenMs) ? a.seenMs : 0) - (Number.isFinite(b.seenMs) ? b.seenMs : 0))
    return {
      total: activity.value.length,
      active7d: seen.filter((m) => isActiveWithin(m, 7)).length,
      active30d: seen.filter((m) => isActiveWithin(m, 30)).length,
      dormantCount: dormant.length,
      dormantTop: rank(dormant.slice(0, 10)),
      dormantAll: rank(dormant),
      topActive: rank(seen.filter((m) => Number.isFinite(m.seenMs)).sort((a, b) => b.seenMs - a.seenMs).slice(0, 10)),
      topActive7: topIn(7),
      topActive30: topIn(30)
    }
  })

  const topActiveWindow = computed((): RankedMember[] => {
    if (!activityStats.value) return []
    return topWindow.value === 7 ? activityStats.value.topActive7 : activityStats.value.topActive30
  })

  /** wo55-327 成员活跃度分档：7 天内 / 8–30 天 / 超 30 天 / 从未上线，四档之和 = 总成员数。 */
  const activityBuckets = computed(() => {
    if (!activity.value) return null
    const now = Date.now()
    const buckets = { within7: 0, days8to30: 0, over30: 0, never: 0 }
    activity.value.forEach((m) => {
      const ms = m.last_seen_at ? Date.parse(m.last_seen_at) : NaN
      if (!Number.isFinite(ms)) {
        buckets.never += 1
        return
      }
      const age = now - ms
      if (age <= 7 * 86400 * 1000) buckets.within7 += 1
      else if (age <= 30 * 86400 * 1000) buckets.days8to30 += 1
      else buckets.over30 += 1
    })
    return { ...buckets, total: activity.value.length }
  })

  /** wo55-160 周环比卡：本周 = 近 7 天求和，上周 = 再往前 7 天求和。 */
  const weekOverWeek = computed((): WeekMetric[] | null => {
    if (series.value.length < 7) return null
    const last7 = series.value.slice(-7)
    const prev7 = series.value.length >= 14 ? series.value.slice(-14, -7) : null
    const sum = (items: DailyPoint[], get: (i: DailyPoint) => number) => items.reduce((acc, i) => acc + get(i), 0)
    const build = (label: string, get: (i: DailyPoint) => number, invert: boolean): WeekMetric => {
      const current = sum(last7, get)
      const prev = prev7 ? sum(prev7, get) : null
      const diff = prev === null ? null : current - prev
      const pct = prev === null || prev === 0 || diff === null ? null : (diff / prev) * 100
      return { label, current, prev, diff, pct, invert, spark: last7.map(get) }
    }
    return [
      build('新增成员', (i) => i.signups, false),
      build('新增动态', (i) => i.posts, false),
      build('新增举报', (i) => i.reports ?? 0, true),
      build('新增反馈', (i) => i.feedbacks ?? 0, true),
      build('审核提交量', (i) => (i.reports ?? 0) + (i.feedbacks ?? 0), true)
    ]
  })

  /** wo55-161 成员留存简表：按注册周分组算近 7/30 天仍活跃占比。 */
  const retentionCohorts = computed(() => {
    if (!activity.value) return null
    const withCreated = activity.value.filter((m) => m.created_at)
    const missingCreated = activity.value.length - withCreated.length
    const groups = new Map<string, MemberActivity[]>()
    withCreated.forEach((m) => {
      const week = weekMonday(m.created_at as string)
      const list = groups.get(week) ?? []
      list.push(m)
      groups.set(week, list)
    })
    const now = Date.now()
    const cohorts: Cohort[] = [...groups.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 8)
      .map(([weekStart, members]) => {
        const activeWithin = (d: number) =>
          members.filter((m) => m.last_seen_at && now - Date.parse(m.last_seen_at) <= d * 86400 * 1000).length
        const active7 = activeWithin(7)
        const active30 = activeWithin(30)
        return {
          weekStart,
          total: members.length,
          active7,
          active30,
          rate7: members.length ? (active7 / members.length) * 100 : 0,
          rate30: members.length ? (active30 / members.length) * 100 : 0
        }
      })
    return { cohorts, missingCreated }
  })
  const retentionBarLabels = computed(() =>
    retentionCohorts.value ? [...retentionCohorts.value.cohorts].reverse().map((c) => c.weekStart.slice(5)) : []
  )
  const retentionBarValues = computed(() =>
    retentionCohorts.value
      ? [...retentionCohorts.value.cohorts].reverse().map((c) => Math.round(c.rate30 * 10) / 10)
      : []
  )

  /** wo55-254 今日待办数：今日举报 + 反馈提交数。 */
  const todayPending = computed(() => {
    if (!series.value.length) return null
    const today = series.value[series.value.length - 1]
    return (today.reports ?? 0) + (today.feedbacks ?? 0)
  })
  const todayPendingSpark = computed(() => series.value.map((i) => (i.reports ?? 0) + (i.feedbacks ?? 0)))

  /** wo55-309 今日新增成员：series 末日 signups。 */
  const todaySignups = computed(() => (series.value.length ? series.value[series.value.length - 1].signups : null))

  /** wo55-310 近 30 天日均新增成员：近 30 天新增总数 / 实际天数。 */
  const avgDailySignups30d = computed(() => {
    if (!series.value.length) return null
    const last30 = series.value.slice(-30)
    return last30.reduce((sum, i) => sum + i.signups, 0) / last30.length
  })

  const shareSegments = computed((): DonutSegment[] => {
    if (!totals.value) return []
    const t = totals.value
    return [
      { label: '社区动态', value: t.posts, color: '#b48df3' },
      { label: '评论', value: t.comments, color: '#e6a23c' },
      { label: '相册照片', value: t.photos, color: '#e8a33d' },
      { label: '聊天消息', value: t.chat_messages, color: '#67c23a' },
      { label: '表白墙', value: t.love_wall_posts, color: '#909399' },
      { label: '歌声墙', value: t.song_posts, color: '#C9A25E' }
    ]
  })

  const countItems: Array<[keyof Totals, string]> = [
    ['posts', '社区动态'],
    ['daily_posts', '日常帖子'],
    ['comments', '评论'],
    ['photos', '相册照片'],
    ['chat_messages', '聊天消息'],
    ['love_wall_posts', '表白墙内容'],
    ['song_posts', '歌声墙内容'],
    ['board_messages', '普通留言'],
    ['reports', '累计举报']
  ]
  const rankRows = computed(() => {
    if (!totals.value) return []
    const t = totals.value
    const total = countItems.reduce((sum, [key]) => sum + t[key], 0)
    return countItems
      .map(([key, label]) => ({ key, label, value: t[key], share: total > 0 ? (t[key] / total) * 100 : 0 }))
      .sort((a, b) => b.value - a.value)
      .map((row, index) => ({ ...row, rank: index + 1 }))
  })

  const contentTrendSeries = computed((): LineSeries[] => [
    { key: 'posts', label: '动态', color: '#b48df3', values: trendSeries.value.map((i) => i.posts) },
    { key: 'comments', label: '评论', color: '#e6a23c', values: trendSeries.value.map((i) => i.comments) },
    { key: 'photos', label: '照片', color: '#e8a33d', values: trendSeries.value.map((i) => i.photos) },
    { key: 'chat_messages', label: '聊天消息', color: '#67c23a', values: trendSeries.value.map((i) => i.chat_messages) }
  ])
  const reviewTrendSeries = computed((): LineSeries[] => [
    ...(trendVisible.value.reports
      ? [{ key: 'reports', label: '举报', color: '#e6a23c', values: trendSeries.value.map((i) => i.reports ?? 0) }]
      : []),
    ...(trendVisible.value.feedbacks
      ? [{ key: 'feedbacks', label: '反馈', color: '#67c23a', values: trendSeries.value.map((i) => i.feedbacks ?? 0) }]
      : [])
  ])
  const memberTrendSeries = computed((): LineSeries[] => [
    { key: 'members', label: '累计注册成员', color: '#e8a33d', values: trendCumulative.value }
  ])

  function goToReviewCenter() {
    void router.push({ name: 'ReviewCenter' })
  }

  function goToMembers() {
    void router.push({ name: 'Accounts' })
  }

  function goToReportSubscriptions() {
    void router.push({ name: 'ReportSubscriptions' })
  }

  // wo55-449 数据看板「报表订阅」区：订阅列表、停用开关、最近发送与打开情况。
  const reportSubs = ref<ReportSubscription[]>([])
  const reportSends = ref<ReportSendLog[]>([])
  const reportLoading = ref(false)
  const reportToggleBusyId = ref<string | null>(null)

  const reportLatestSendMap = computed(() => latestSendBySubscription(reportSends.value))
  const reportLatestSend = (subscriptionId: string): ReportSendLog | undefined => reportLatestSendMap.value.get(subscriptionId)
  const reportSent7d = computed(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    return reportSends.value.filter((s) => s.status === 'sent' && s.sent_at && new Date(s.sent_at).getTime() >= sevenDaysAgo).length
  })
  const reportFailedCount = computed(() => reportSends.value.filter((s) => s.status === 'failed').length)

  async function loadReportSection(): Promise<void> {
    reportLoading.value = true
    const [subsRes, sendsRes] = await Promise.all([listReportSubscriptions(), listReportSendLogs()])
    if (subsRes.error) ElMessage.error('报表订阅加载失败：' + subsRes.error)
    else reportSubs.value = subsRes.rows
    if (sendsRes.error) ElMessage.error('报表发送记录加载失败：' + sendsRes.error)
    else reportSends.value = sendsRes.rows
    reportLoading.value = false
  }

  async function toggleReportSub(row: ReportSubscription, enabled: boolean): Promise<void> {
    reportToggleBusyId.value = row.id
    try {
      const res = await setReportSubscriptionEnabled(row.id, enabled)
      if (!res.ok) {
        throw new Error(res.error ?? '切换订阅状态失败。')
      }
      row.is_enabled = enabled
      ElMessage.success(enabled ? '订阅已启用。' : '订阅已停用，不再发送报表。')
      await logAdminAction('report_subscription_toggle', { id: row.id, enabled })
    } catch (e) {
      ElMessage.error(e instanceof Error ? e.message : '切换订阅状态失败。')
    } finally {
      reportToggleBusyId.value = null
    }
  }

  /** wo55-262 沉寂成员提醒加「发通知」：复用通知中心 handoff（本机键 + 跳通知中心）。 */
  function notifyDormantMembers() {
    if (!activityStats.value || !activityStats.value.dormantAll.length) {
      ElMessage.info('当前没有沉寂成员（30 天未活跃，含从未活跃），无需通知。')
      return
    }
    const ids = activityStats.value.dormantAll.map((m) => m.id)
    try {
      localStorage.setItem('qznb-admin-notify-recipients', JSON.stringify(ids))
    } catch {
      ElMessage.error('本机存储不可用，无法把收件人带到通知中心。')
      return
    }
    ElMessage.success(`已选 ${ids.length} 位沉寂成员，正在打开通知中心填写通知（只带入仍在班的成员）。`)
    void router.push({ name: 'Notifications' })
  }

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`

  /** wo55-064 每日明细导出 CSV。 */
  function exportDailyCsv() {
    if (!series.value.length) return
    const activityOf = (i: DailyPoint) => i.posts + i.comments + i.photos + i.chat_messages
    const lines = [
      ['日期', '注册', '动态', '评论', '照片', '聊天', '表白', '歌声', '公告留言', '举报', '反馈', '内容活动', '活跃成员'].map(csvCell).join(','),
      ...series.value.map((i) =>
        [
          i.day.slice(0, 10),
          String(i.signups),
          String(i.posts),
          String(i.comments),
          String(i.photos),
          String(i.chat_messages),
          String(i.love_wall_posts),
          String(i.song_posts),
          String(i.board_messages),
          String(i.reports ?? 0),
          String(i.feedbacks ?? 0),
          String(activityOf(i)),
          String(i.content_active_members)
        ]
          .map(csvCell)
          .join(',')
      )
    ]
    downloadBlob(
      new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
      `数据分析-每日明细-${series.value[0].day.slice(0, 10)}_${series.value[series.value.length - 1].day.slice(0, 10)}.csv`
    )
  }

  /** wo55-143 成员增长导出 CSV。 */
  function exportMemberGrowthCsv() {
    if (!series.value.length || !totals.value) {
      ElMessage.info('暂无成员增长数据可导出。')
      return
    }
    const lines = [
      ['日期', '当日新增注册', '当日累计注册', '当日举报', '当日反馈'].map(csvCell).join(','),
      ...series.value.map((i, index) =>
        [
          i.day.slice(0, 10),
          String(i.signups),
          String(cumulativeMembers.value[index] ?? 0),
          String(i.reports ?? 0),
          String(i.feedbacks ?? 0)
        ]
          .map(csvCell)
          .join(',')
      )
    ]
    downloadBlob(
      new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
      `成员增长-${series.value[0].day.slice(0, 10)}_${series.value[series.value.length - 1].day.slice(0, 10)}.csv`
    )
    ElMessage.success(`已导出成员增长 CSV（近 ${data.value?.days ?? series.value.length} 天，共 ${series.value.length} 天明细）。`)
  }

  /** wo55-127 数据看板导出 JSON：只导出前端已加载的统计数据，不新调 RPC。 */
  function exportDashboardJson() {
    if (!data.value || !series.value.length) return
    const payload = {
      exported_at: new Date().toISOString(),
      generated_at: data.value.generated_at,
      days: data.value.days,
      totals: data.value.totals,
      series: data.value.series,
      activity: activityStats.value
        ? {
            total: activityStats.value.total,
            active7d: activityStats.value.active7d,
            active30d: activityStats.value.active30d,
            dormantCount: activityStats.value.dormantCount
          }
        : null
    }
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
      `数据分析-看板-${series.value[0].day.slice(0, 10)}_${series.value[series.value.length - 1].day.slice(0, 10)}.json`
    )
    ElMessage.success(`已导出当前看板数据为 JSON（近 ${data.value.days} 天，共 ${series.value.length} 天明细）。`)
  }

  /** wo55-268/295 活跃 Top 10 导出 CSV，与榜单同统计窗口。 */
  function exportTopActiveCsv() {
    if (!activityStats.value) {
      ElMessage.info('暂无活跃记录可导出。')
      return
    }
    if (!topActiveWindow.value.length) {
      ElMessage.info(`近 ${topWindow.value} 天内暂无活跃记录可导出（未统计）。`)
      return
    }
    const lines = [
      ['排名', '成员', '用户名', '角色', '最后活跃'].map(csvCell).join(','),
      ...topActiveWindow.value.map((m) =>
        [
          String(m.rank),
          m.display_name || m.username,
          m.username,
          roleLabel(m.role),
          m.last_seen_at ? timeAgo(m.last_seen_at) : '从未活跃'
        ]
          .map(csvCell)
          .join(',')
      )
    ]
    downloadBlob(
      new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
      `活跃成员Top10-近${topWindow.value}天-${new Date().toISOString().slice(0, 10)}.csv`
    )
    ElMessage.success(`已导出活跃 Top 10 CSV（近 ${topWindow.value} 天，共 ${topActiveWindow.value.length} 名）。`)
  }

  /** wo55-182 导出留存 CSV。 */
  function exportRetentionCsv() {
    if (!retentionCohorts.value || retentionCohorts.value.cohorts.length === 0) {
      ElMessage.info('暂无留存数据可导出。')
      return
    }
    const cohorts = retentionCohorts.value.cohorts
    const lines = [
      ['注册周', '注册人数', '近 7 天活跃占比', '近 30 天活跃占比'].map(csvCell).join(','),
      ...cohorts.map((c) =>
        [c.weekStart, String(c.total), `${c.rate7.toFixed(1)}%`, `${c.rate30.toFixed(1)}%`].map(csvCell).join(',')
      )
    ]
    downloadBlob(
      new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
      `成员留存-${cohorts[cohorts.length - 1].weekStart}_${cohorts[0].weekStart}.csv`
    )
    ElMessage.success(`已导出留存 CSV（共 ${cohorts.length} 个注册周）。`)
  }

  /** wo55-109/111 本周周报：本周 = 近 7 天求和，上周 = 再往前 7 天求和。 */
  function buildWeeklyReport() {
    if (!series.value.length || !totals.value) return
    const last7 = series.value.slice(-7)
    const prev7 = series.value.length >= 14 ? series.value.slice(-14, -7) : null
    const sum = (items: DailyPoint[], get: (i: DailyPoint) => number) => items.reduce((acc, i) => acc + get(i), 0)
    const fmtDate = (day: string) => day.slice(0, 10)
    const compareLine = (label: string, thisWeek: number, prevWeek: number | null) => {
      if (prevWeek === null) return `- ${label}：本周 ${thisWeek} · 上周对比未统计`
      const diff = thisWeek - prevWeek
      const pctText =
        prevWeek === 0
          ? '上周为 0，无法计算百分比'
          : `${((diff / prevWeek) * 100) >= 0 ? '+' : ''}${((diff / prevWeek) * 100).toFixed(1)}%`
      return `- ${label}：本周 ${thisWeek} · 上周 ${prevWeek} · 变化 ${diff >= 0 ? '+' : ''}${diff}（${pctText}）`
    }
    const newMembers = sum(last7, (i) => i.signups)
    const newPosts = sum(last7, (i) => i.posts)
    const newReports = sum(last7, (i) => i.reports ?? 0)
    const newFeedbacks = sum(last7, (i) => i.feedbacks ?? 0)
    const prev = prev7
      ? {
          members: sum(prev7, (i) => i.signups),
          posts: sum(prev7, (i) => i.posts),
          reports: sum(prev7, (i) => i.reports ?? 0),
          feedbacks: sum(prev7, (i) => i.feedbacks ?? 0)
        }
      : null
    const lines = [
      '# 本周周报（Class Memory 数据分析）',
      '',
      `统计区间：${fmtDate(last7[0].day)} 至 ${fmtDate(last7[last7.length - 1].day)}（近 7 天）`,
      `生成时间：${new Date().toLocaleString()}`,
      '',
      '## 本周关键数',
      `- 新增成员：${newMembers} 人`,
      `- 新增动态：${newPosts} 条`,
      `- 新增举报：${newReports} 条`,
      `- 新增反馈：${newFeedbacks} 条`,
      `- 本周内容活跃成员：${totals.value.content_active_7d} 人（去重人数）`,
      '- 已处理审核数：未统计（数据分析接口只返回举报与反馈的提交数，未提供已处理审核数）',
      '',
      '## 本周 vs 上周'
    ]
    if (!prev) {
      lines.push('上周对比未统计：当前统计区间不足 14 天，请切换到 14 天及以上区间后重新生成。')
    } else {
      lines.push(
        compareLine('新增成员', newMembers, prev.members),
        compareLine('新增动态', newPosts, prev.posts),
        compareLine('新增举报', newReports, prev.reports),
        compareLine('新增反馈', newFeedbacks, prev.feedbacks),
        '- 内容活跃成员：上周对比未统计（去重人数无法从每日明细还原）',
        '- 已处理审核数：未统计（数据分析接口未提供已处理审核数）'
      )
    }
    lines.push('', '口径：新增成员/动态/举报/反馈按每日创建时间求和；内容活跃成员按当日有发布、评论、上传或发送消息的不同账号去重，不是登录人数。')
    weeklyReport.value = lines.join('\n')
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

  function copyWeeklyReport() {
    if (!weeklyReport.value) return
    return copyText(weeklyReport.value, '已复制本周周报。')
  }

  function downloadWeeklyReport() {
    if (!weeklyReport.value || !series.value.length) return
    const last7 = series.value.slice(-7)
    const stamp = (day: string) => day.slice(0, 10)
    downloadBlob(
      new Blob([weeklyReport.value], { type: 'text/markdown;charset=utf-8' }),
      `本周周报-${stamp(last7[0].day)}_${stamp(last7[last7.length - 1].day)}.md`
    )
  }

  /** wo55-232 今日日报：今日 = series 最后 1 天；累计数取 totals。 */
  function buildDailyReport() {
    if (!series.value.length || !totals.value) return
    const today = series.value[series.value.length - 1]
    const day = today.day.slice(0, 10)
    const num = (v: number | null | undefined) => (v === null || v === undefined ? '未统计' : String(v))
    let reviewLine = '审核量提醒：未统计（统计区间不足 8 天，无法与前 7 天日均对比）'
    if (series.value.length >= 8) {
      const todayCount = (today.reports ?? 0) + (today.feedbacks ?? 0)
      const prevTotal = series.value.slice(-8, -1).reduce((s, i) => s + (i.reports ?? 0) + (i.feedbacks ?? 0), 0)
      const avg = prevTotal / 7
      reviewLine =
        todayCount > avg * 2
          ? `审核量提醒：今日举报与反馈 ${todayCount} 条，明显高于前 7 天日均 ${avg.toFixed(1)} 条，请留意审核队列`
          : `审核量提醒：今日举报与反馈 ${todayCount} 条，未超过前 7 天日均 ${avg.toFixed(1)} 条的 2 倍，无异常提醒`
    }
    let retentionLine = '留存简表：未统计（成员账号接口未返回注册日期）'
    if (retentionCohorts.value && retentionCohorts.value.cohorts.length > 0) {
      const latest = retentionCohorts.value.cohorts[0]
      retentionLine = `留存简表：共 ${retentionCohorts.value.cohorts.length} 个注册周；最新一周（${latest.weekStart} 当周）注册 ${latest.total} 人，近 30 天仍活跃 ${latest.active30} 人，30 天留存率 ${latest.rate30.toFixed(1)}%`
    }
    const lines = [
      '# 今日日报（Class Memory 数据分析）',
      '',
      `日期：${day}`,
      `生成时间：${new Date().toLocaleString()}`,
      '',
      '## 今日关键数',
      `- 新增成员：${today.signups} 人`,
      `- 新增动态：${today.posts} 条`,
      `- 新增评论：${today.comments} 条`,
      `- 新增照片：${today.photos} 张`,
      `- 聊天消息：${today.chat_messages} 条`,
      `- 表白墙内容：${today.love_wall_posts} 条`,
      `- 歌声墙内容：${today.song_posts} 条`,
      `- 公告留言：${today.board_messages} 条`,
      `- 新增举报：${today.reports ?? 0} 条`,
      `- 新增反馈：${today.feedbacks ?? 0} 条`,
      `- 今日内容活跃成员：${today.content_active_members} 人（去重人数）`,
      '',
      '## 累计数',
      `- 注册成员总数：${num(totals.value.members)} 人`,
      `- 近 7 天新增成员：${num(totals.value.new_members_7d)} 人`,
      `- 近 30 天新增成员：${num(totals.value.new_members_30d)} 人`,
      `- 近 7 天内容活跃成员：${num(totals.value.content_active_7d)} 人`,
      `- 近 30 天内容活跃成员：${num(totals.value.content_active_30d)} 人`,
      '',
      '## 审核与留存',
      `- ${reviewLine}`,
      `- ${retentionLine}`,
      '- 已处理审核数：未统计（数据分析接口只返回举报与反馈的提交数，未提供已处理审核数）',
      '',
      '口径：今日为趋势数据最后 1 天；内容活跃成员按当日有发布、评论、上传或发送消息的不同账号去重，不是登录人数。'
    ]
    dailyReport.value = lines.join('\n')
  }

  function copyDailyReport() {
    if (!dailyReport.value) return
    return copyText(dailyReport.value, '已复制今日日报。')
  }

  function downloadDailyReport() {
    if (!dailyReport.value || !series.value.length) return
    const day = series.value[series.value.length - 1].day.slice(0, 10)
    downloadBlob(new Blob([dailyReport.value], { type: 'text/markdown;charset=utf-8' }), `qznb-daily-${day}.md`)
  }
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--deai-space-2);
  }

  /* wo55-449 报表订阅区表格横向滚动（手机上不挤坏布局）。 */
  .table-wrap {
    overflow-x: auto;
  }

  @media (max-width: 900px) {
    .stat-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .stat-card {
    padding: var(--deai-space-2);
  }

  .stat-card.clickable {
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
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--deai-space-1);
  }

  .head-actions {
    display: flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--deai-space-2);
  }

  @media (max-width: 900px) {
    .two-col {
      grid-template-columns: 1fr;
    }
  }

  .report-pre {
    margin: var(--deai-space-1) 0 0;
    max-height: 320px;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 13px;
    line-height: 1.7;
    font-family: inherit;
  }
</style>
