<template>
  <div class="admin-scheduled-page">
    <AdminPageHeader title="定时任务中心" description="汇总已有定时能力，不新建定时任务 · 报表订阅与维护计划均跳到来源页管理">
      <template #actions>
        <ElButton :loading="loading" @click="() => void load()">刷新</ElButton>
      </template>
    </AdminPageHeader>

    <div class="art-card deai-card p-4 mb-4">
      <p class="text-sm">
        本页只汇总已有定时能力，不新建定时任务。报表订阅的增删改与重发在「报表订阅」页，维护计划的设置与取消在「设置」页。
      </p>
      <p v-if="loadError" class="text-sm mt-2" style="color: var(--deai-danger)">{{ loadError }}</p>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <h3 class="text-base font-bold">定时报表订阅</h3>
        <ElButton type="primary" link size="small" @click="() => go('ReportSubscriptions')">去报表订阅页管理</ElButton>
      </div>
      <p v-if="subsError" class="text-sm mb-4" style="color: var(--deai-danger)">订阅列表读取失败：{{ subsError }}</p>
      <div class="table-scroll">
        <ElTable :data="subs" style="width: 100%" :empty-text="subsError ? '读取失败' : '暂无报表订阅'">
          <ElTableColumn label="报表" width="90">
            <template #default="{ row }">{{ reportTypeLabel(row.report_type) }}</template>
          </ElTableColumn>
          <ElTableColumn label="发送周期" min-width="150">
            <template #default="{ row }">{{ describeSendSchedule(row) }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" width="80">
            <template #default="{ row }">{{ row.is_enabled ? '启用' : '停用' }}</template>
          </ElTableColumn>
          <ElTableColumn label="上次发送" min-width="170">
            <template #default="{ row }">{{ lastSendText(row.id) }}</template>
          </ElTableColumn>
          <ElTableColumn label="收件邮箱" min-width="180">
            <template #default="{ row }">{{ row.subscriber_email }}</template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb mb-4">
        <h3 class="text-base font-bold">维护计划</h3>
        <ElButton type="primary" link size="small" @click="() => go('Settings')">去设置页管理</ElButton>
      </div>
      <p v-if="settingsError" class="text-sm mb-4" style="color: var(--deai-danger)">维护计划读取失败：{{ settingsError }}</p>
      <p v-else class="text-sm">
        维护模式：{{ maintenanceOn ? '维护中' : '正常开放' }} ·
        定时计划：{{ scheduleText }}
      </p>
      <p class="text-xs text-g-500 mt-2">到达设定时间后自动开启维护，并在结束时间自动关闭；计划的设置与取消只在设置页做。</p>
    </div>

    <div class="art-card deai-card p-4">
      <h3 class="text-base font-bold mb-4">最近发送记录（最多 10 条）</h3>
      <p v-if="logsError" class="text-sm mb-4" style="color: var(--deai-danger)">发送记录读取失败：{{ logsError }}</p>
      <div class="table-scroll">
        <ElTable :data="recentLogs" style="width: 100%" :empty-text="logsError ? '读取失败' : '暂无发送记录'">
          <ElTableColumn label="报表" width="90">
            <template #default="{ row }">{{ reportTypeLabel(row.report_type) }}</template>
          </ElTableColumn>
          <ElTableColumn label="发送时间" min-width="160">
            <template #default="{ row }">{{ row.sent_at ? new Date(row.sent_at).toLocaleString() : '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="状态" width="100">
            <template #default="{ row }">{{ sendStatusText(row.status) }}</template>
          </ElTableColumn>
          <ElTableColumn label="收件人" min-width="160">
            <template #default="{ row }">{{ row.recipient_email || row.subscriber_email || '—' }}</template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { supabase } from '@/utils/supabase'
  import {
    reportTypeLabel,
    describeSendSchedule,
    listReportSubscriptions,
    listReportSendLogs,
    latestSendBySubscription,
    type ReportSubscription,
    type ReportSendLog
  } from '@/utils/reportSubscriptions'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'

  /**
   * 定时任务中心（V2 新建，/admin/ops/scheduled，仅超管）。
   * 只汇总已有定时能力，不新增任何定时后端：
   * - 报表订阅：src/utils/reportSubscriptions.ts 的 listReportSubscriptions /
   *   listReportSendLogs（与报表订阅页同款来源，含上次发送状态）。
   * - 维护计划：site_settings 的 maintenance 与 maintenance_schedule 键
   *   （与设置页同款读法：maintenance_schedule 是 JSON 字符串）。
   * 订阅邮箱只在仅超管可见的本页展示；改动一律跳到来源页。
   */

  const router = useRouter()
  const loading = ref(false)
  const loadError = ref('')
  const subs = ref<ReportSubscription[]>([])
  const subsError = ref('')
  const recentLogs = ref<ReportSendLog[]>([])
  const logsError = ref('')
  const lastSendMap = ref<Map<string, ReportSendLog>>(new Map())
  const maintenanceOn = ref(false)
  const scheduleText = ref('未设置')
  const settingsError = ref('')

  function go(routeName: string): void {
    void router.push({ name: routeName })
  }

  function errText(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  function lastSendText(subscriptionId: string): string {
    const log = lastSendMap.value.get(subscriptionId)
    if (!log) return '未发送过'
    const at = log.sent_at ? new Date(log.sent_at).toLocaleString() : '时间未知'
    return `${at} · ${sendStatusText(log.status)}`
  }

  function sendStatusText(status: string | null): string {
    return ({ sent: '已发送', failed: '发送失败', pending: '待发送', skipped: '已跳过' })[status ?? ''] ?? status ?? '—'
  }

  async function load(): Promise<void> {
    loading.value = true
    loadError.value = ''
    subsError.value = ''
    logsError.value = ''
    settingsError.value = ''
    const [s, l, m] = await Promise.allSettled([
      listReportSubscriptions(),
      listReportSendLogs(50),
      supabase.from('site_settings').select('key, value').in('key', ['maintenance', 'maintenance_schedule'])
    ])
    loading.value = false

    if (s.status === 'fulfilled' && !s.value.error) {
      subs.value = s.value.rows ?? []
    } else {
      subs.value = []
      subsError.value = s.status === 'rejected' ? errText(s.reason) : s.value.error || '订阅列表加载失败。'
    }

    if (l.status === 'fulfilled' && !l.value.error) {
      const logs = l.value.rows ?? []
      recentLogs.value = logs.slice(0, 10)
      lastSendMap.value = latestSendBySubscription(logs)
    } else {
      recentLogs.value = []
      logsError.value = l.status === 'rejected' ? errText(l.reason) : l.value.error || '发送记录加载失败。'
    }

    if (m.status === 'fulfilled' && !m.value.error) {
      const o: Record<string, string> = {}
      ;(m.value.data ?? []).forEach((x: { key: string; value: string }) => {
        o[x.key] = x.value
      })
      maintenanceOn.value = o.maintenance === 'true'
      try {
        const schedule = JSON.parse(o.maintenance_schedule || '{}') as {
          start_at?: string
          end_at?: string
          enabled?: boolean
        }
        if (schedule.enabled && schedule.start_at && schedule.end_at) {
          scheduleText.value = `已启用：${new Date(schedule.start_at).toLocaleString()} 至 ${new Date(schedule.end_at).toLocaleString()}`
        } else {
          scheduleText.value = '未启用'
        }
      } catch {
        scheduleText.value = '未设置'
      }
    } else {
      settingsError.value =
        m.status === 'rejected' ? errText(m.reason) : '维护计划加载失败：' + errText(m.value.error)
    }

    if (subsError.value || logsError.value || settingsError.value) {
      loadError.value = '部分内容读取失败，失败部分已标出，其余内容不受影响。'
    }
  }

  onMounted(() => void load())
</script>

<style scoped>
  .admin-scheduled-page {
    min-width: 0;
  }

  .table-scroll {
    overflow-x: auto;
  }
</style>
