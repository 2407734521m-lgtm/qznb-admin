<template>
  <div class="admin-system-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">安全与监控</h3>
          <p class="text-xs text-g-500 mt-1">实时运行监控、安全审计与全站运维入口</p>
          <p class="text-xs text-g-500 mt-1">
            {{ dashboard ? `最近更新：${fmtTime(dashboard.loadedAt)} · 每 30 秒刷新` : '正在连接监控数据…' }}
          </p>
        </div>
        <ElButton :loading="busy" @click="() => void refresh(false)">立即巡检</ElButton>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <!-- 实时运行状态 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">实时运行状态</h3>
      <div class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ onlineCountText }}</div>
          <div class="stat-label">当前在线人数（登录）</div>
          <div class="stat-hint">5 分钟心跳去重人数（登录账号）</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ presenceOnlineText }}</div>
          <div class="stat-label">登录实时连接</div>
          <div class="stat-hint">
            {{ presence.status === 'connected' ? 'Realtime Presence · 含多设备/多标签页连接' : `实时通道：${presence.status}` }}
          </div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ guestOnlineText }}</div>
          <div class="stat-label">游客在线</div>
          <div class="stat-hint">
            {{ guestPresence.status === 'connected' ? '未登录访客实时连接 · 与登录分开统计' : `游客通道：${guestPresence.status}` }}
          </div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ activeCountText }}</div>
          <div class="stat-label">近 30 分钟活跃账号</div>
          <div class="stat-hint">服务端活动窗口统计，不等同于实时在线</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ dbMsText }}</div>
          <div class="stat-label">数据库响应</div>
          <div class="stat-hint">profiles 只读探测往返时间</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ sessionText }}</div>
          <div class="stat-label">管理员会话</div>
          <div class="stat-hint">{{ dashboard ? `服务端角色：${dashboard.role}` : '等待权限核验' }}</div>
        </div>
      </div>
      <p class="text-xs text-g-500 mt-4">
        登录人数为 5 分钟心跳去重人数；登录实时连接数含同一账号多设备/多标签页；游客在线为未登录访客实时连接，与登录分开统计，可能含爬虫访问。
      </p>
    </section>

    <!-- 外部端点监控 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-2">
        <h3 class="text-base font-bold">外部端点监控</h3>
        <span class="text-xs text-g-500">检查间隔 30 秒 · HTTP 探测</span>
      </div>
      <div v-for="item in probeTargets" :key="item.key" class="probe-row">
        <div class="flex-cb">
          <strong class="text-sm">{{ item.label }} <span class="text-g-500 font-normal">· {{ item.type }}</span></strong>
          <ElTag :type="probeTagType(item.key)">{{ probeStatusText(item.key) }}</ElTag>
        </div>
        <p class="text-xs text-g-500 mt-1" style="overflow-wrap: anywhere">
          {{ item.url }}
          <template v-if="probes[item.key]?.status === 'ok'"> · 响应约 {{ probes[item.key]?.ms }} ms</template>
          <template v-else-if="probes[item.key]?.status === 'error'"> · 网络不可达</template>
          <template v-else> · 探测中…</template>
          <template v-if="probes[item.key]?.checkedAt"> · 最近检查 {{ fmtTime(probes[item.key]?.checkedAt) }}</template>
        </p>
      </div>
      <div class="probe-row">
        <div class="flex-cb">
          <strong class="text-sm">Supabase 数据库 <span class="text-g-500 font-normal">· 只读探测</span></strong>
          <ElTag :type="!dashboard ? 'warning' : dashboard.dbOk ? 'success' : 'danger'">
            {{ !dashboard ? '需核实' : dashboard.dbOk ? '正常' : '异常' }}
          </ElTag>
        </div>
        <p class="text-xs text-g-500 mt-1">
          <template v-if="dashboard">
            {{ dashboard.dbOk ? `只读探测成功，响应约 ${dashboard.dbMs} ms` : '只读探测失败' }}
            · 最近检查 {{ fmtTime(dashboard.loadedAt) }}
          </template>
          <template v-else>探测中…</template>
        </p>
      </div>
      <div class="probe-row">
        <div class="flex-cb">
          <strong class="text-sm">证书到期 <span class="text-g-500 font-normal">· HTTPS 证书</span></strong>
          <ElTag type="warning">需核实</ElTag>
        </div>
        <p class="text-xs text-g-500 mt-1">未接通：浏览器端读不到证书到期日，需服务端探针留存结果后才能显示。</p>
      </div>
      <p class="text-xs text-g-500 mt-4">
        维护开关：{{ dashboard?.maintenance ?? '读取中…' }}。历史可用率曲线与阈值告警需服务端留存每次探针结果，当前只保留最近一次检查时间，不编造历史曲线。
      </p>
    </section>

    <!-- 安全巡检 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-2">
        <h3 class="text-base font-bold">安全巡检</h3>
        <span class="text-xs text-g-500">全部为只读检查</span>
      </div>
      <p v-if="!dashboard" class="text-sm text-g-500">正在读取数据库、管理员权限与审计状态…</p>
      <!-- wo55-350 只看异常检查项开关：异常 = status 非 ok（含 warn/error），只筛展示。 -->
      <div v-if="dashboard" class="flex gap-2 flex-wrap items-center mt-1 mb-2">
        <span class="text-xs text-g-500">只看异常项</span>
        <ElSwitch v-model="showAbnormalOnly" aria-label="只看异常项" />
        <span v-if="showAbnormalOnly" class="text-xs text-g-500">仅显示异常检查项（{{ visibleChecks.length }} 项）</span>
      </div>
      <p v-if="dashboard && showAbnormalOnly && visibleChecks.length === 0" class="text-sm text-g-500">
        全部正常，暂无异常检查项。
      </p>
      <div v-for="check in visibleChecks" :key="check.key" class="probe-row">
        <div class="flex-cb">
          <strong class="text-sm">{{ check.label }}</strong>
          <ElTag :type="check.status === 'ok' ? 'success' : check.status === 'warn' ? 'warning' : 'danger'">
            {{ statusName(check.status) }}
          </ElTag>
        </div>
        <p class="text-xs text-g-500 mt-1" style="overflow-wrap: anywhere">{{ check.detail }}</p>
      </div>
      <div v-if="dashboard" class="flex gap-2 flex-wrap mt-4">
        <ElButton size="small" @click="exportReport">导出巡检报告</ElButton>
        <!-- wo55-349：复制巡检摘要（纯文本）：各检查项状态 + 在线人数 + 数据库响应。 -->
        <ElButton size="small" data-wo="wo55-349" @click="() => void copyHealthSummary()">复制巡检摘要</ElButton>
        <ElButton
          size="small"
          :disabled="!dashboard.checks.length"
          :title="dashboard.checks.length ? undefined : '暂无检查结果，无法导出'"
          @click="exportChecksCsv"
        >
          导出检查结果 CSV
        </ElButton>
        <ElButton size="small" @click="goTab('Logs')">查看完整审计日志</ElButton>
      </div>
    </section>

    <!-- 服务与数据健康 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">服务与数据健康</h3>
      <div class="stat-grid">
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ loginFailuresText }}</div>
          <div class="stat-label">24 小时登录失败</div>
          <div class="stat-hint">{{ dashboard?.securityOk ? '网站登录表单聚合计数' : '安全统计读取失败' }}</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ rateLimitedText }}</div>
          <div class="stat-label">当前限流对象</div>
          <div class="stat-hint">匿名聚合统计，不显示身份</div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ dashboard?.backupOk ? formatBytes(dashboard.databaseSizeBytes) : '未验证' }}</div>
          <div class="stat-label">数据库体积</div>
          <div class="stat-hint">
            {{ dashboard?.publicTableCount == null ? '公共表数量未验证' : `公共业务表 ${dashboard.publicTableCount.toLocaleString()} 张` }}
          </div>
        </div>
        <div class="art-card deai-card stat-card">
          <div class="stat-value">{{ dashboard?.backupOk ? formatBytes(storageTotalBytes) : '未验证' }}</div>
          <div class="stat-label">Storage 总占用</div>
          <div class="stat-hint">{{ dashboard?.backupOk ? `${dashboard.storageBuckets.length} 个存储桶` : '存储统计读取失败' }}</div>
        </div>
      </div>

      <div class="sub-block">
        <div class="sub-title">最近邮件任务</div>
        <p v-if="!dashboard?.emailHistoryOk" class="text-xs text-g-500">邮件历史读取失败，无法验证发送状态。</p>
        <p v-else-if="!dashboard.latestEmailCampaign" class="text-xs text-g-500">暂无发送记录，暂时无法验证邮件服务状态。</p>
        <div v-else class="text-xs text-g-500" style="line-height: 1.8">
          <div>
            状态：{{ dashboard.latestEmailCampaign.status === 'completed' ? '已全部提交给服务商'
              : dashboard.latestEmailCampaign.status === 'partial' ? '部分提交失败'
                : dashboard.latestEmailCampaign.status === 'failed' ? '发送失败' : '处理中' }}
          </div>
          <div>时间：{{ fmtTime(dashboard.latestEmailCampaign.created_at) }}</div>
          <div>
            收件账号 {{ dashboard.latestEmailCampaign.selected_count.toLocaleString() }} · 已提交 {{ dashboard.latestEmailCampaign.sent_count.toLocaleString() }}
            · 失败 {{ dashboard.latestEmailCampaign.failed_count.toLocaleString() }}
          </div>
          <div>无邮箱 {{ dashboard.latestEmailCampaign.no_email_count.toLocaleString() }} · 服务商失败 {{ dashboard.latestEmailCampaign.provider_failure_count.toLocaleString() }}</div>
          <div style="margin-top: 4px">“已提交”仅代表提交给邮件服务商，不代表最终送达收件箱。</div>
        </div>
      </div>

      <div class="sub-block">
        <div class="sub-title">存储桶占用</div>
        <p v-if="!dashboard?.backupOk" class="text-xs text-g-500">存储统计不可用，未将缺少数据视为正常。</p>
        <p v-else-if="dashboard.storageBuckets.length === 0" class="text-xs text-g-500">没有返回存储桶统计。</p>
        <div
          v-for="bucket in dashboard?.storageBuckets ?? []"
          :key="bucket.bucket_id"
          class="bucket-row"
        >
          <span style="overflow-wrap: anywhere">{{ bucket.bucket_id }}{{ bucket.is_public ? ' · 公开' : ' · 私有' }}</span>
          <span style="white-space: nowrap; color: var(--el-text-color-secondary)">
            {{ bucket.object_count.toLocaleString() }} 个 · {{ formatBytes(bucket.total_bytes) }}
          </span>
        </div>
      </div>

      <div class="sub-block">
        <div class="sub-title">备份登记核验</div>
        <p class="text-xs text-g-500" style="margin-bottom: 0">
          <template v-if="!dashboard?.backupOk">备份登记读取失败。</template>
          <template v-else-if="dashboard.manualBackupCount === 0">暂无人工备份登记。</template>
          <template v-else>
            后台记录了 {{ dashboard.manualBackupCount }} 次人工备份登记，最近一次：{{ fmtTime(dashboard.latestManualBackupAt) }}。
          </template>
          此处不能验证 Supabase 自动备份是否开启，也不能证明备份文件可恢复；请在 Supabase 项目端核验实际快照和恢复演练。
        </p>
      </div>
    </section>

    <!-- 资源用量明细（免费额度） -->
    <section v-if="usage" class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">资源用量明细（免费额度）</h3>
      <div style="display: grid; gap: var(--deai-space-1)">
        <div v-for="row in usageBars" :key="row.label">
          <div class="flex-cb text-sm">
            <span>{{ row.label }}</span>
            <span class="text-xs text-g-500">
              {{ formatBytes(row.used) }} / 免费版参考上限 {{ formatBytes(row.limit) }}（{{ row.pct }}%）
            </span>
          </div>
          <ElProgress :percentage="row.pct" :status="row.pct > 80 ? 'exception' : 'success'" :show-text="false" class="mt-1" />
        </div>
      </div>
      <div class="sub-block">
        <div class="sub-title">占用最大的数据表</div>
        <div
          v-for="t in (usage.tables ?? []).slice(0, 8)"
          :key="t.name"
          class="bucket-row"
        >
          <span style="overflow-wrap: anywhere">{{ t.name }}</span>
          <span style="white-space: nowrap; color: var(--el-text-color-secondary)">
            约 {{ Number(t.rows_estimate ?? 0).toLocaleString() }} 行 · {{ formatBytes(Number(t.bytes) || 0) }}
          </span>
        </div>
        <p class="text-xs text-g-500 mt-2">
          行数为数据库估算值。成员 {{ usage.members_total == null ? '—' : usage.members_total.toLocaleString() }} 人 · 动态 {{ usage.posts_total == null ? '—' : usage.posts_total.toLocaleString() }} 条。
          免费版参考上限为 Supabase 免费套餐的数据库 500MB 与文件存储 1GB，接近上限时需要清理或升级。
        </p>
      </div>

      <div class="sub-block">
        <div class="sub-title">服务器运行指标</div>
        <p v-if="serverMetricsError" class="text-xs text-g-500">
          读取失败：服务器指标接口未就绪（对应数据库迁移未执行或当前账号不是超管），此处不显示推测数字。
        </p>
        <p v-else-if="!serverMetrics" class="text-xs text-g-500">正在读取服务器运行指标…</p>
        <div v-else style="display: grid; gap: var(--deai-space-1)">
          <div class="flex-cb text-sm">
            <span>数据库已连续运行</span>
            <span class="text-xs text-g-500">{{ formatUptime(serverMetrics.uptime_seconds) }}</span>
          </div>
          <div class="flex-cb text-sm">
            <span>数据库活跃连接</span>
            <span class="text-xs text-g-500">
              {{ serverMetrics.active_connections.toLocaleString() }} / {{ serverMetrics.max_connections.toLocaleString() }} 个
            </span>
          </div>
          <div class="flex-cb text-sm">
            <span>待处理举报</span>
            <span class="text-xs text-g-500">{{ serverMetrics.counts.reports_pending.toLocaleString() }} 条</span>
          </div>
          <div class="flex-cb text-sm">
            <span>未处理反馈</span>
            <span class="text-xs text-g-500">{{ serverMetrics.counts.feedbacks_open.toLocaleString() }} 条</span>
          </div>
          <div class="flex-cb text-sm">
            <span>维护恢复通知已确认订阅</span>
            <span class="text-xs text-g-500">{{ serverMetrics.counts.maintenance_subscribers_confirmed.toLocaleString() }} 个</span>
          </div>
          <p class="text-xs text-g-500" style="margin: 0">
            指标由 admin_server_metrics 只读聚合返回，仅超管可见；只含计数与体积，不含任何个人信息与行内容。
            更新时间：{{ fmtTime(serverMetrics.generated_at) }}。
          </p>
        </div>
      </div>
    </section>

    <!-- 维护状态 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <h3 class="text-base font-bold">维护状态</h3>
        <ElTag v-if="dashboard" :type="maintenanceTone === 'ok' ? 'success' : maintenanceTone === 'warn' ? 'warning' : 'danger'">
          {{ statusName(maintenanceTone) }}
        </ElTag>
      </div>
      <div style="font-size: 18px; font-weight: 800; margin-top: var(--deai-space-1)">{{ dashboard?.maintenance ?? '读取中…' }}</div>
      <div class="text-xs text-g-500 mt-1">{{ dashboard?.nextMaintenance ?? '正在读取维护配置' }}</div>
      <div class="flex gap-2 flex-wrap mt-4">
        <ElButton size="small" @click="goTab('Settings')">维护计划与全站设置</ElButton>
        <ElButton size="small" @click="goTab('Settings')">临时通行码管理</ElButton>
      </div>
    </section>

    <!-- 高风险操作审计 -->
    <section class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-2">
        <h3 class="text-base font-bold">高风险操作审计</h3>
        <span style="color: #d97706; font-size: 11px; font-weight: 750">
          近 24 小时：{{ dashboard?.criticalCount == null ? '暂不可用' : `${dashboard.criticalCount.toLocaleString()} 次` }}
        </span>
      </div>
      <div
        v-for="entry in dashboard?.audit ?? []"
        :key="entry.id"
        class="audit-row"
      >
        <span
          class="audit-dot"
          :style="{ background: highRiskActions.includes(entry.action) ? '#ffb86c' : '#6f9dff' }"
        />
        <div style="min-width: 0; flex: 1">
          <div style="font-size: 12.5px; font-weight: 750">{{ actionNames[entry.action] || entry.action }}</div>
          <div class="text-xs text-g-500">{{ fmtTime(entry.created_at) }} · 管理员操作</div>
        </div>
        <span v-if="highRiskActions.includes(entry.action)" style="color: #d97706; font-size: 10px; white-space: nowrap">重点关注</span>
      </div>
      <p v-if="dashboard && dashboard.audit.length === 0" class="text-xs text-g-500">暂时没有审计记录。</p>
      <ElButton size="small" class="mt-4" @click="goTab('Logs')">打开操作日志</ElButton>
    </section>

    <!-- 数据导出记录 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold mb-4">数据导出记录</h3>
      <template v-if="dashboard?.latestExport">
        <div style="font-size: 13px; font-weight: 700">
          最近一次记录：{{ dashboard.latestExport.status === 'ok' ? '导出完成'
            : dashboard.latestExport.status === 'fail' ? '导出失败'
              : dashboard.latestExport.status === 'manual_verified' ? '人工备份已登记（非自动备份）'
                : dashboard.latestExport.status }}
        </div>
        <div class="text-xs text-g-500 mt-1">
          {{ fmtTime(dashboard.latestExport.created_at) }} · {{ formatExportScope(dashboard.latestExport.scope) }}
        </div>
        <div v-if="dashboard.latestExport.note" class="text-xs text-g-500 mt-1" style="overflow-wrap: anywhere">
          {{ dashboard.latestExport.note }}
        </div>
      </template>
      <p v-else class="text-xs text-g-500">暂未读取到数据导出记录。</p>
      <p class="text-xs text-g-500" style="margin: var(--deai-space-1) 0 0">
        这里展示的是后台业务数据导出记录，不代表 Supabase 自动备份或可恢复快照。真正灾备状态需在 Supabase 项目端核验。
      </p>
    </section>

    <!-- 快捷管理入口 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">快捷管理入口</h3>
      <p class="text-xs text-g-500">这些入口会打开已有管理模块，不会创建重复的控制开关。</p>
      <div class="flex gap-2 flex-wrap mt-2">
        <ElButton size="small" @click="goTab('Accounts')">账号与会话管理</ElButton>
        <ElButton size="small" @click="goTab('Moderate')">内容审核与举报</ElButton>
        <ElButton size="small" @click="goTab('Notifications')">全站通知中心</ElButton>
        <ElButton size="small" @click="goTab('Settings')">全站设置与维护</ElButton>
        <ElButton size="small" @click="goTab('Logs')">管理员操作日志</ElButton>
      </div>
    </section>

    <!-- 成员数据导出 -->
    <section class="art-card deai-card p-4 mb-4">
      <h3 class="text-base font-bold">成员数据导出</h3>
      <p class="text-xs text-g-500">最多导出 5,000 条基础成员资料，包含用户 ID、用户名、显示名称和角色；不包含邮箱、联系方式、照片地址或个人简介。</p>
      <ElButton size="small" :loading="exportBusy" @click="() => void exportMembers()">
        {{ exportBusy ? '正在导出…' : '导出成员 CSV' }}
      </ElButton>
      <p class="text-xs text-g-500" style="margin-bottom: 0">文件包含可识别的成员资料，请仅用于必要的管理工作并妥善保管。</p>
    </section>

    <div class="art-card p-4 callout">
      <div style="font-size: 13px; font-weight: 800; color: #d97706">监控范围说明</div>
      <p class="text-xs text-g-500" style="margin-bottom: 0">
        此面板可验证当前管理员会话、角色 RPC、数据库只读请求、审计表、维护配置和 Presence 连接。
        浏览器端无法证明全部 RLS 隔离正确，也不能直接读取服务器 CPU、内存、磁盘、登录失败明细或 Supabase 自动备份快照；这些项目不会被伪装成“正常”。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { ElMessage } from 'element-plus'
  import { useRouter } from 'vue-router'
  import type { Ref } from 'vue'

  /**
   * 安全与监控：旧站 AdminSystemCenter.tsx 全量搬迁（live main 85c99c813719ff9499abe109ed041d01b9aae45b）。
   * 旧站口径：TABS_ALL ['system', '安全与监控', true] 仅超管；分组「系统与发布」。
   * 全部只读检查 + 客户端文件导出；本页签没有写库操作，因此没有 log_admin_action 调用。
   * Presence 通道照旧站 lib/sitePresence.ts / lib/guestPresence.ts：
   * 登录通道 site-presence（私有，订阅后 track { online: true }，管理员自身计入一次），
   * 游客通道 site-presence-guest（私有，只订阅、不上报，管理员自身不计入游客数）。
   * 新后台此前没有 Presence 基础设施，本文件内自带两条通道的订阅逻辑，不动其他文件。
   */

  type CheckStatus = 'ok' | 'warn' | 'error'
  type Check = { key: string; label: string; status: CheckStatus; detail: string }
  type SecuritySnapshot = {
    login?: {
      auth_failures_24h?: number
      email_failures_24h?: number
      username_failures_24h?: number
      currently_rate_limited?: number
    }
  }
  type StorageBucketSnapshot = {
    bucket_id: string
    is_public: boolean
    object_count: number
    total_bytes: number
  }
  type BackupSnapshot = {
    database_size_bytes: number
    public_table_count: number
    storage_buckets: StorageBucketSnapshot[]
    manual_backup_count: number
    latest_manual_backup_at: string | null
    manual_backup_logs: Array<{ status: string; scope: string; created_at: string; note: string | null }>
  }
  type EmailCampaignSnapshot = {
    id: number
    selected_count: number
    sent_count: number
    failed_count: number
    no_email_count: number
    provider_failure_count: number
    status: string
    created_at: string
    completed_at: string | null
  }
  type AuditRow = { id: number; actor: string | null; action: string; created_at: string; detail: unknown }
  type Dashboard = {
    loadedAt: string
    dbOk: boolean
    dbMs: number
    role: string
    roleOk: boolean
    sessionOk: boolean
    settingsOk: boolean
    auditOk: boolean
    activityOk: boolean
    activeCount: number | null
    onlineCount: number | null
    securityOk: boolean
    loginFailures24h: number | null
    currentlyRateLimited: number | null
    backupOk: boolean
    databaseSizeBytes: number | null
    publicTableCount: number | null
    storageBuckets: StorageBucketSnapshot[]
    manualBackupCount: number | null
    latestManualBackupAt: string | null
    emailHistoryOk: boolean
    emailHistoryCount: number | null
    latestEmailCampaign: EmailCampaignSnapshot | null
    criticalCount: number | null
    maintenance: string
    nextMaintenance: string
    checks: Check[]
    audit: AuditRow[]
    latestExport: { status: string; scope: string; created_at: string; note: string | null } | null
  }
  type ResourceUsage = {
    db_size_bytes?: number
    storage?: Array<{ bytes?: number }>
    tables?: Array<{ name: string; rows_estimate?: number; bytes?: number }>
    members_total?: number
    posts_total?: number
  }
  // 服务器运行指标（admin_server_metrics RPC，只读聚合，仅超管可调）。
  type ServerMetrics = {
    generated_at: string
    database_size_bytes: number
    uptime_seconds: number
    active_connections: number
    max_connections: number
    top_tables: Array<{ table_name: string; total_bytes: number; table_bytes: number }>
    counts: {
      profiles: number
      posts: number
      reports_pending: number
      feedbacks_open: number
      maintenance_subscribers_confirmed: number
    }
  }
  type PresenceSnapshot = {
    status: 'connecting' | 'connected' | 'error' | 'closed'
    online: number | null
    updatedAt: string | null
  }
  type ProbeState = { status: 'checking' | 'ok' | 'error'; ms: number | null; checkedAt: string }

  const router = useRouter()

  const highRiskActions = [
    'setting_change', 'member_ban', 'member_unban', 'set_role',
    'maintenance_codes_revoked', 'notice_purge', 'comment_purge',
    'database_export', 'invite_delete', 'invite_toggle'
  ]
  const actionNames: Record<string, string> = {
    setting_change: '修改全站设置',
    member_ban: '封禁成员',
    member_unban: '解除封禁',
    set_role: '修改成员角色',
    maintenance_codes_revoked: '撤销维护通行码',
    maintenance_code_created: '生成维护通行码',
    maintenance_schedule_saved: '设置定时维护',
    maintenance_schedule_cleared: '取消定时维护',
    notice_purge: '永久删除公告',
    comment_purge: '永久删除评论',
    database_export: '导出业务数据',
    invite_delete: '删除邀请码',
    invite_toggle: '启停邀请码',
    health_check: '运行健康检查'
  }

  const dashboard = ref<Dashboard | null>(null)
  const busy = ref(false)
  const exportBusy = ref(false)
  // wo55-350 健康检查「只看异常项」开关：异常 = status 非 ok（含 warn/error），只筛展示、不改检查结果。
  const showAbnormalOnly = ref(false)
  const msg = ref('')
  const usage = ref<ResourceUsage | null>(null)
  const serverMetrics = ref<ServerMetrics | null>(null)
  const serverMetricsError = ref(false)
  const probes = ref<Record<string, ProbeState>>({})
  const presence = ref<PresenceSnapshot>({ status: 'connecting', online: null, updatedAt: null })
  const guestPresence = ref<PresenceSnapshot>({ status: 'connecting', online: null, updatedAt: null })

  const probeTargets = [
    { key: 'pages', label: '主站 Pages', type: 'HTTP', url: 'https://qianzhi.pw/' },
    { key: 'api', label: '接口 api.qianzhi.pw', type: 'HTTP', url: 'https://api.qianzhi.pw/' }
  ] as const

  const onlineCountText = computed(() =>
    dashboard.value?.onlineCount == null ? '—' : String(dashboard.value.onlineCount))
  const presenceOnlineText = computed(() =>
    presence.value.status === 'connected' && presence.value.online !== null ? String(presence.value.online) : '—')
  const guestOnlineText = computed(() =>
    guestPresence.value.status === 'connected' && guestPresence.value.online !== null
      ? String(guestPresence.value.online) : '—')
  const activeCountText = computed(() =>
    dashboard.value?.activeCount == null ? '—' : String(dashboard.value.activeCount))
  const dbMsText = computed(() =>
    !dashboard.value ? '—' : dashboard.value.dbOk ? `${dashboard.value.dbMs} ms` : '异常')
  const sessionText = computed(() =>
    !dashboard.value ? '—' : dashboard.value.sessionOk ? '有效' : '失效')
  const loginFailuresText = computed(() =>
    dashboard.value?.loginFailures24h == null ? '未验证' : String(dashboard.value.loginFailures24h))
  const rateLimitedText = computed(() =>
    dashboard.value?.currentlyRateLimited == null ? '未验证' : String(dashboard.value.currentlyRateLimited))
  const storageTotalBytes = computed(() =>
    (dashboard.value?.storageBuckets ?? []).reduce((sum, item) => sum + (Number(item.total_bytes) || 0), 0))
  const maintenanceTone = computed<CheckStatus>(() => {
    const label = dashboard.value?.maintenance ?? ''
    if (label.includes('维护进行中') || label.includes('手动维护已开启')) return 'warn'
    if (label.includes('异常')) return 'error'
    return 'ok'
  })
  // wo55-350 只看异常项时的展示列表：异常 = status 非 ok，只筛展示、不改检查结果。
  const visibleChecks = computed(() =>
    !dashboard.value ? [] : showAbnormalOnly.value
      ? dashboard.value.checks.filter((check) => check.status !== 'ok')
      : dashboard.value.checks)
  const usageBars = computed(() => {
    const u = usage.value
    if (!u) return []
    const dbUsed = Number(u.db_size_bytes) || 0
    const storageUsed = (u.storage ?? []).reduce((sum, b) => sum + (Number(b.bytes) || 0), 0)
    const dbLimit = 500 * 1024 * 1024
    const storageLimit = 1024 * 1024 * 1024
    return [
      { label: '数据库', used: dbUsed, limit: dbLimit, pct: Math.min(100, Math.round((dbUsed / dbLimit) * 100)) },
      { label: '文件存储', used: storageUsed, limit: storageLimit, pct: Math.min(100, Math.round((storageUsed / storageLimit) * 100)) }
    ]
  })

  function statusName(status: CheckStatus): string {
    return status === 'ok' ? '正常' : status === 'warn' ? '需核实' : '异常'
  }

  function fmtTime(value: string | null | undefined): string {
    if (!value) return '暂无记录'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return '时间未知'
    return date.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    })
  }

  function formatBytes(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '未验证'
    if (value < 1024) return `${value} B`
    const units = ['KB', 'MB', 'GB', 'TB']
    let size = value / 1024
    let index = 0
    while (size >= 1024 && index < units.length - 1) { size /= 1024; index++ }
    return `${size.toFixed(size >= 100 ? 0 : 1)} ${units[index]}`
  }

  function formatUptime(seconds: number | null | undefined): string {
    if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '未验证'
    const total = Math.floor(seconds)
    const days = Math.floor(total / 86400)
    const hours = Math.floor((total % 86400) / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    if (days > 0) return `${days} 天 ${hours} 小时 ${minutes} 分钟`
    if (hours > 0) return `${hours} 小时 ${minutes} 分钟`
    return `${minutes} 分钟`
  }

  function formatExportScope(scope: string): string {
    if (scope === 'database') return '数据库导出'
    if (scope === 'storage') return 'Storage 对象导出'
    if (scope === 'full') return '数据库 + Storage 完整备份'
    return scope || '—'
  }

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
      return (e as { message: string }).message
    }
    return e instanceof Error ? e.message : '未知错误'
  }

  function csvCell(value: unknown): string {
    const s = String(value ?? '')
    return `"${s.replace(/"/g, '""')}"`
  }

  function downloadFile(filename: string, body: string, mime: string): void {
    const url = URL.createObjectURL(new Blob([body], { type: mime }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  function parseMaintenance(settings: Map<string, string>): { label: string; next: string } {
    const manual = settings.get('maintenance') === 'true'
    const raw = settings.get('maintenance_schedule')
    if (raw) {
      try {
        const schedule = JSON.parse(raw) as { enabled?: boolean; start_at?: string | null; end_at?: string | null }
        if (schedule.enabled) {
          const start = schedule.start_at ? new Date(schedule.start_at) : null
          const end = schedule.end_at ? new Date(schedule.end_at) : null
          if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
            return { label: '定时计划配置异常', next: '请到全站设置检查计划时间' }
          }
          const now = Date.now()
          if (start.getTime() <= now && end.getTime() > now) {
            return { label: '计划维护进行中', next: `预计结束：${end.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}` }
          }
          if (start.getTime() > now) {
            return { label: '已排期，尚未开始', next: `计划开始：${start.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}` }
          }
          return { label: '计划时段已结束', next: `计划结束：${end.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}` }
        }
      } catch {
        return { label: '维护计划读取异常', next: '请到全站设置重新检查计划' }
      }
    }
    return manual
      ? { label: '手动维护已开启', next: '关闭时间由管理员手动控制' }
      : { label: '正常开放', next: '当前没有生效的维护计划' }
  }

  function probeTagType(key: string): 'success' | 'warning' | 'danger' {
    const probe = probes.value[key]
    if (!probe || probe.status === 'checking') return 'warning'
    return probe.status === 'ok' ? 'success' : 'danger'
  }

  function probeStatusText(key: string): string {
    const probe = probes.value[key]
    if (!probe || probe.status === 'checking') return '需核实'
    return probe.status === 'ok' ? '正常' : '异常'
  }

  async function probeEndpoints(): Promise<void> {
    const targets = [
      { key: 'pages', url: 'https://qianzhi.pw/' },
      { key: 'api', url: 'https://api.qianzhi.pw/' }
    ]
    targets.forEach((t) => {
      const prev = probes.value[t.key]
      probes.value = {
        ...probes.value,
        [t.key]: { status: 'checking', ms: prev?.ms ?? null, checkedAt: prev?.checkedAt ?? '' }
      }
    })
    await Promise.all(targets.map(async (t) => {
      const started = performance.now()
      try {
        await fetch(t.url, { mode: 'no-cors', cache: 'no-store' })
        probes.value = {
          ...probes.value,
          [t.key]: { status: 'ok', ms: Math.round(performance.now() - started), checkedAt: new Date().toISOString() }
        }
      } catch {
        probes.value = {
          ...probes.value,
          [t.key]: { status: 'error', ms: null, checkedAt: new Date().toISOString() }
        }
      }
    }))
  }

  let loading = false

  async function refresh(silent = false): Promise<void> {
    if (loading) return
    loading = true
    if (!silent) { busy.value = true; msg.value = '' }
    try {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      const dbStarted = Date.now()
      const dbTask = supabase.from('profiles').select('id', { count: 'exact', head: true })
        .then((result) => ({ ...result, responseMs: Date.now() - dbStarted }))
      const [db, roleResult, authResult, settingsResult, auditResult, criticalResult, activityResult, exportResult, securityResult, backupResult, emailResult] =
        await Promise.all([
          dbTask,
          supabase.rpc('my_role'),
          supabase.auth.getSession(),
          supabase.from('site_settings').select('key, value').in('key', ['maintenance', 'maintenance_schedule']),
          supabase.from('admin_audit_logs').select('id, actor, action, created_at, detail')
            .order('created_at', { ascending: false }).limit(8),
          supabase.from('admin_audit_logs').select('id', { count: 'exact', head: true })
            .gte('created_at', since24h)
            .or('action.ilike.%delete%,action.ilike.%role%,action.ilike.%ban%,action.ilike.%maintenance%,action.ilike.%feature_flag%,action.ilike.%export%,action.ilike.%password%,action.ilike.%security%'),
          supabase.rpc('admin_presence_summary'),
          supabase.from('backup_logs').select('status, scope, created_at, note')
            .order('created_at', { ascending: false }).limit(1),
          supabase.rpc('admin_security_overview'),
          supabase.rpc('admin_backup_overview'),
          supabase.rpc('admin_email_campaign_history')
        ])

      const settings = new Map(((settingsResult.data ?? []) as Array<{ key: string; value: string }>).map((row) => [row.key, row.value]))
      const maintenance = parseMaintenance(settings)
      const activity = activityResult.data as { active_count?: number; online_count?: number } | null
      const role = typeof roleResult.data === 'string' ? roleResult.data : '未知'
      const audit = (auditResult.data ?? []) as AuditRow[]
      const latest = (exportResult.data as Array<{ status?: unknown; scope?: unknown; created_at?: unknown; note?: string | null }> | null)?.[0] ?? null
      const security = securityResult.data as SecuritySnapshot | null
      const backup = backupResult.data as BackupSnapshot | null
      const emailRows = Array.isArray(emailResult.data) ? emailResult.data as EmailCampaignSnapshot[] : []
      const latestEmail = emailRows[0] ?? null
      const storageBuckets = Array.isArray(backup?.storage_buckets) ? backup.storage_buckets : []
      const loginFailures24h = typeof security?.login?.auth_failures_24h === 'number'
        ? security.login.auth_failures_24h : null
      const currentlyRateLimited = typeof security?.login?.currently_rate_limited === 'number'
        ? security.login.currently_rate_limited : null
      const latestManualBackupAt = backup?.latest_manual_backup_at ?? backup?.manual_backup_logs?.[0]?.created_at ?? null
      const dbOk = !db.error
      const roleOk = !roleResult.error && role === 'super_admin'
      const sessionOk = !authResult.error && Boolean(authResult.data.session)
      const settingsOk = !settingsResult.error
      const auditOk = !auditResult.error
      const activityOk = !activityResult.error
      const securityOk = !securityResult.error && Boolean(security)
      const backupOk = !backupResult.error && Boolean(backup)
      const emailHistoryOk = !emailResult.error && Array.isArray(emailResult.data)

      const checks: Check[] = [
        {
          key: 'database', label: '数据库连接', status: dbOk ? 'ok' : 'error',
          detail: dbOk ? `只读探测成功，响应约 ${db.responseMs} ms。` : `profiles 只读探测失败：${errMsg(db.error)}`
        },
        {
          key: 'permission', label: '超级管理员权限', status: roleOk ? 'ok' : roleResult.error ? 'error' : 'warn',
          detail: roleResult.error ? `角色验证 RPC 失败：${errMsg(roleResult.error)}` : `服务端角色结果：${role}。`
        },
        {
          key: 'session', label: '管理员登录会话', status: sessionOk ? 'ok' : 'error',
          detail: authResult.error ? errMsg(authResult.error) : sessionOk ? '当前会话有效。' : '没有读取到有效登录会话。'
        },
        {
          key: 'audit', label: '管理员审计日志', status: auditOk ? 'ok' : 'error',
          detail: auditOk ? `审计日志读取成功，最近读取 ${audit.length} 条。` : `审计日志读取失败：${errMsg(auditResult.error)}`
        },
        {
          key: 'settings', label: '全站设置读取', status: settingsOk ? 'ok' : 'warn',
          detail: settingsOk ? '维护开关与计划配置可读取。' : `设置读取失败：${errMsg(settingsResult.error)}`
        },
        {
          key: 'activity', label: '活跃账号统计', status: activityOk ? 'ok' : 'warn',
          detail: activityOk ? '服务端活动窗口统计可用。' : '统计 RPC 暂不可用；不影响实时 Presence 连接计数。'
        },
        {
          key: 'login_security', label: '登录异常遥测', status: !securityOk ? 'warn' : (currentlyRateLimited ?? 0) > 0 ? 'warn' : 'ok',
          detail: !securityOk ? '安全统计 RPC 读取失败，当前无法验证登录异常。'
            : `近 24 小时捕获登录失败 ${loginFailures24h ?? '未知'} 次；当前限流对象 ${currentlyRateLimited ?? '未知'} 个。只统计网站登录表单，不代表 Supabase 全平台认证日志。`
        },
        {
          key: 'storage', label: 'Storage 存储统计', status: backupOk ? 'ok' : 'warn',
          detail: backupOk ? `已读取 ${storageBuckets.length} 个存储桶的对象数量与占用空间。`
            : '存储统计 RPC 读取失败；不能据此判断文件存储是否正常。'
        },
        {
          key: 'backup_evidence', label: '备份状态凭证', status: 'warn',
          detail: !backupOk ? '备份信息读取失败，无法验证人工登记情况。'
            : (backup?.manual_backup_count ?? 0) === 0
              ? '系统内没有人工备份登记。此项不代表 Supabase 自动备份不存在，但当前后台没有可核验的登记记录。'
              : `最近人工登记：${fmtTime(latestManualBackupAt)}。人工登记不是自动备份证明，也不能证明快照可恢复；请在 Supabase 项目端核验。`
        },
        {
          key: 'email_delivery', label: '邮件任务记录', status: !emailHistoryOk ? 'warn'
            : !latestEmail ? 'warn'
              : latestEmail.status === 'failed' ? 'error'
                : latestEmail.status !== 'completed' || latestEmail.failed_count > 0 ? 'warn' : 'ok',
          detail: !emailHistoryOk ? '邮件历史 RPC 读取失败，无法验证邮件任务状态。'
            : !latestEmail ? '暂无邮件发送记录，当前无法验证邮件服务状态。'
              : `最近任务 ${fmtTime(latestEmail.created_at)}：已提交 ${latestEmail.sent_count}，失败 ${latestEmail.failed_count}，无邮箱 ${latestEmail.no_email_count}。提交给服务商不等于最终进入收件箱。`
        }
      ]

      dashboard.value = {
        loadedAt: new Date().toISOString(),
        dbOk, dbMs: db.responseMs, role, roleOk, sessionOk, settingsOk, auditOk,
        activityOk,
        activeCount: activityOk && typeof activity?.active_count === 'number' ? activity.active_count : null,
        onlineCount: activityOk && typeof activity?.online_count === 'number' ? activity.online_count : null,
        securityOk,
        loginFailures24h: securityOk ? loginFailures24h : null,
        currentlyRateLimited: securityOk ? currentlyRateLimited : null,
        backupOk,
        databaseSizeBytes: backupOk && typeof backup?.database_size_bytes === 'number' ? backup.database_size_bytes : null,
        publicTableCount: backupOk && typeof backup?.public_table_count === 'number' ? backup.public_table_count : null,
        storageBuckets: backupOk ? storageBuckets : [],
        manualBackupCount: backupOk && typeof backup?.manual_backup_count === 'number' ? backup.manual_backup_count : null,
        latestManualBackupAt: backupOk ? latestManualBackupAt : null,
        emailHistoryOk,
        emailHistoryCount: emailHistoryOk ? emailRows.length : null,
        latestEmailCampaign: emailHistoryOk && latestEmail ? latestEmail : null,
        criticalCount: criticalResult.error ? null : criticalResult.count ?? 0,
        maintenance: maintenance.label,
        nextMaintenance: maintenance.next,
        checks,
        audit,
        latestExport: latest ? {
          status: String(latest.status ?? 'unknown'),
          scope: String(latest.scope ?? '—'),
          created_at: String(latest.created_at ?? ''),
          note: latest.note ?? null
        } : null
      }
      if (!silent) {
        msg.value = '系统巡检完成。请查看数据库、会话、权限和审计状态。'
        ElMessage.success(msg.value)
      }
    } catch (error) {
      if (!silent) {
        msg.value = `系统巡检失败：${errMsg(error)}`
        ElMessage.error(msg.value)
      }
    } finally {
      loading = false
      if (!silent) busy.value = false
    }
  }

  async function exportMembers(): Promise<void> {
    exportBusy.value = true
    msg.value = ''
    try {
      const { data, error } = await supabase.from('profiles')
        .select('id, username, display_name, role, joined, created_at')
        .order('created_at', { ascending: false }).limit(5000)
      if (error) throw error
      const rows: unknown[][] = [
        ['用户 ID', '用户名', '显示名称', '角色', '已加入', '注册时间'],
        ...((data ?? []) as Array<Record<string, unknown>>).map((r) => [r.id, r.username, r.display_name, r.role, r.joined, r.created_at])
      ]
      downloadFile(
        `class-members-${new Date().toISOString().slice(0, 10)}.csv`,
        `﻿${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`,
        'text/csv;charset=utf-8;'
      )
      msg.value = `已导出 ${data?.length ?? 0} 条基础成员记录。文件包含用户标识与昵称，请妥善保管。`
      ElMessage.success(msg.value)
    } catch (error) {
      msg.value = `导出失败：${errMsg(error)}`
      ElMessage.error(msg.value)
    } finally {
      exportBusy.value = false
    }
  }

  function exportReport(): void {
    if (!dashboard.value) return
    const report = {
      format: 'qznb-admin-health-report-v1',
      generated_at: new Date().toISOString(),
      site: window.location.origin,
      checks: dashboard.value.checks,
      metrics: {
        database: { available: dashboard.value.dbOk, response_ms: dashboard.value.dbMs },
        administrator: { session_valid: dashboard.value.sessionOk, role: dashboard.value.role },
        realtime: { status: presence.value.status, connections: presence.value.status === 'connected' ? presence.value.online : null },
        guest_realtime: { status: guestPresence.value.status, connections: guestPresence.value.status === 'connected' ? guestPresence.value.online : null },
        member_online_deduped_5min: dashboard.value.onlineCount,
        active_accounts_window: dashboard.value.activeCount,
        high_risk_admin_actions_24h: dashboard.value.criticalCount,
        maintenance: dashboard.value.maintenance,
        latest_data_export: dashboard.value.latestExport
      },
      limitations: [
        '浏览器侧探测不代表数据库完整性或全部 RLS 隔离测试。',
        '当前报告不包含服务器 CPU、内存、磁盘、真实备份快照或登录失败明细。',
        '实时连接数是 Presence 连接数，不等于去重后的自然人数。',
        '游客在线为未登录访客实时连接，与登录人数分开统计，可能含爬虫访问。'
      ]
    }
    downloadFile(
      `qznb-system-report-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8;'
    )
    msg.value = '系统巡检报告已导出；报告不包含成员邮箱、联系方式或个人资料。'
    ElMessage.success(msg.value)
  }

  // wo55-349：复制巡检摘要（纯文本）：各检查项状态 + 在线人数 + 数据库响应。
  // 只用已加载的 dashboard.checks 与在线数，取不到写「未统计」；不含成员邮箱与登录失败明细。
  // 复制写法照本页复制兜底（剪贴板不可用时用临时文本域）。
  async function copyHealthSummary(): Promise<void> {
    if (!dashboard.value) return
    const lines = [
      '系统巡检摘要（' + fmtTime(new Date().toISOString()) + '）',
      ...dashboard.value.checks.map((check) => '- ' + check.label + '：' + statusName(check.status) + (check.detail ? '（' + check.detail + '）' : '')),
      '当前在线人数（登录）：' + (dashboard.value.onlineCount == null ? '未统计' : String(dashboard.value.onlineCount)),
      '数据库响应：' + (dashboard.value.dbOk ? '约 ' + dashboard.value.dbMs + ' ms' : '异常')
    ]
    const text = lines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      msg.value = '已复制巡检摘要。'
      ElMessage.success(msg.value)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        msg.value = '已复制巡检摘要。'
        ElMessage.success(msg.value)
      } catch {
        msg.value = '复制失败：当前浏览器不允许访问剪贴板，请手动复制。'
        ElMessage.error(msg.value)
      }
      ta.remove()
    }
  }

  function exportChecksCsv(): void {
    if (!dashboard.value || !dashboard.value.checks.length) {
      msg.value = '暂无检查结果，无法导出。'
      ElMessage.warning(msg.value)
      return
    }
    const rows: unknown[][] = [
      ['检查项', '状态', '详情'],
      ...dashboard.value.checks.map((check) => [check.label, statusName(check.status), check.detail])
    ]
    downloadFile(
      `qznb-health-checks-${new Date().toISOString().slice(0, 10)}.csv`,
      `﻿${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`,
      'text/csv;charset=utf-8;'
    )
    msg.value = `已导出检查结果 CSV（共 ${dashboard.value.checks.length} 项）。`
    ElMessage.success(msg.value)
  }

  function goTab(name: string): void {
    void router.push({ name })
  }

  // —— Presence 通道（旧站 lib/sitePresence.ts / lib/guestPresence.ts 的同款逻辑，
  // 收进本文件：订阅失败按 2s 到 30s 退避重试；卸载时撤掉通道） ——
  type PresenceChannel = ReturnType<typeof supabase.channel>

  function createPresenceConnection(
    topic: string,
    trackSelf: boolean,
    target: Ref<PresenceSnapshot>
  ): () => void {
    let channel: PresenceChannel | null = null
    let opening = false
    let retryTimer: number | null = null
    let retryDelay = 2000
    let generation = 0
    let alive = true

    function publish(next: PresenceSnapshot): void {
      target.value = next
    }

    function clearRetry(): void {
      if (retryTimer !== null) { window.clearTimeout(retryTimer); retryTimer = null }
    }

    function scheduleRetry(): void {
      if (retryTimer !== null || !alive) return
      const delay = retryDelay
      retryDelay = Math.min(retryDelay * 2, 30000)
      retryTimer = window.setTimeout(() => {
        retryTimer = null
        if (!alive || channel || opening) return
        publish({ status: 'connecting', online: null, updatedAt: null })
        openChannel()
      }, delay)
    }

    function failChannel(current: PresenceChannel): void {
      if (channel !== current) return
      channel = null
      generation += 1
      publish({ ...target.value, status: 'error' })
      void supabase.removeChannel(current)
      scheduleRetry()
    }

    function openChannel(): void {
      if (opening) return
      opening = true
      const gen = generation
      void (async () => {
        if (trackSelf) {
          // 私有频道靠登录令牌过 RLS：订阅前先把当前会话令牌同步给 Realtime。
          try {
            const { data } = await supabase.auth.getSession()
            await supabase.realtime.setAuth(data.session?.access_token ?? null)
          } catch {
            // 同步失败也继续尝试订阅，失败后有退避重试兜底。
          }
        }
        if (gen !== generation || !alive || channel) { opening = false; return }
        const current = supabase.channel(topic, { config: { private: true } })
        channel = current
        opening = false

        current.on('presence', { event: 'sync' }, () => {
          if (channel !== current) return
          const online = Object.values(current.presenceState<{ online: boolean }>())
            .reduce((total, metas) => total + metas.length, 0)
          retryDelay = 2000
          publish({ status: 'connected', online, updatedAt: new Date().toISOString() })
        })

        current.subscribe((status) => {
          if (channel !== current) return
          if (status === 'SUBSCRIBED') {
            retryDelay = 2000
            publish({ ...target.value, status: 'connected' })
            if (trackSelf) {
              void (async () => {
                const result = await current.track({ online: true })
                if (result === 'ok') return
                failChannel(current)
              })()
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            failChannel(current)
          }
        })
      })()
    }

    publish({ status: 'connecting', online: null, updatedAt: null })
    openChannel()
    return () => {
      alive = false
      clearRetry()
      retryDelay = 2000
      generation += 1
      opening = false
      if (channel) {
        const previous = channel
        channel = null
        void supabase.removeChannel(previous)
      }
      publish({ status: 'closed', online: null, updatedAt: null })
    }
  }

  let stopLoginPresence: (() => void) | null = null
  let stopGuestPresence: (() => void) | null = null
  let refreshTimer: number | null = null

  function refreshVisible(): void {
    if (document.visibilityState === 'visible') {
      void refresh(true)
      void probeEndpoints()
    }
  }

  onMounted(() => {
    void supabase.rpc('admin_resource_usage').then(({ data, error }) => {
      if (!error && data) usage.value = data as ResourceUsage
    })
    void supabase.rpc('admin_server_metrics').then(({ data, error }) => {
      if (!error && data) {
        serverMetrics.value = data as ServerMetrics
        serverMetricsError.value = false
      } else {
        serverMetrics.value = null
        serverMetricsError.value = true
      }
    })
    stopLoginPresence = createPresenceConnection('site-presence', true, presence)
    stopGuestPresence = createPresenceConnection('site-presence-guest', false, guestPresence)
    void refresh(true)
    void probeEndpoints()
    refreshTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') { void refresh(true); void probeEndpoints() }
    }, 30_000)
    document.addEventListener('visibilitychange', refreshVisible)
    window.addEventListener('focus', refreshVisible)
  })

  onBeforeUnmount(() => {
    stopLoginPresence?.()
    stopGuestPresence?.()
    if (refreshTimer !== null) window.clearInterval(refreshTimer)
    document.removeEventListener('visibilitychange', refreshVisible)
    window.removeEventListener('focus', refreshVisible)
  })
</script>

<style scoped>
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--deai-space-2);
  }

  @media (max-width: 700px) {
    .stat-grid {
      grid-template-columns: 1fr;
    }
  }

  .stat-card {
    padding: var(--deai-space-2);
  }

  .stat-value {
    font-size: 24px;
    font-weight: 800;
    line-height: 1.2;
    overflow-wrap: anywhere;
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
    line-height: 1.6;
  }

  .probe-row {
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .probe-row:first-of-type {
    border-top: none;
  }

  .sub-block {
    border-top: 1px solid var(--el-border-color-lighter);
    margin-top: var(--deai-space-2);
    padding-top: var(--deai-space-1);
  }

  .sub-title {
    font-size: 13px;
    font-weight: 700;
    margin-bottom: var(--deai-space-1);
  }

  .bucket-row {
    display: flex;
    justify-content: space-between;
    gap: var(--deai-space-1);
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
    font-size: 12px;
  }

  .audit-row {
    display: flex;
    align-items: flex-start;
    gap: var(--deai-space-1);
    padding: var(--deai-space-1) 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .audit-dot {
    width: 7px;
    height: 7px;
    border-radius: 99px;
    flex-shrink: 0;
    margin-top: var(--deai-space-1);
  }

  .callout {
    border-color: rgba(217, 119, 6, 0.35);
  }
</style>
