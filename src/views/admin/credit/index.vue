<template>
  <div class="admin-credit-page">
    <AdminPageHeader
      title="信用分与信任等级"
      description="成员信用分列表：按分数升序（风险高到低）。初始分 100；举报成立 -10、禁言 -15、连续 7 天无违规每日回分 +2；分数低于 60 自动限制互动、回到 70 自动解除；等级 0 新手 / 1 初级 / 2 成员 / 3 活跃 / 4 领袖，4 级只走手动锁定。"
    >
      <template #actions>
        <ElButton :loading="refreshing" @click="() => void refreshAll()">刷新数据</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="roleChecked && !isAdmin" class="pin-tip">
      当前会话未完成二级 PIN 验证（my_role() 返回 member）：信用分列表只对管理员与超管开放。
      请先完成二级 PIN 验证再使用本页。
    </p>
    <p v-if="loadErr" class="text-sm mb-4" style="color: #be123c">{{ loadErr }}</p>

    <div class="art-card p-5 mb-4">
      <ElTabs v-model="activeTab" @tab-change="() => void onTabChange()">
        <!-- 信用分列表 -->
        <ElTabPane label="信用分列表" name="list">
          <p v-if="listLoading && rows.length === 0" class="text-sm text-g-500">正在读取信用分列表…</p>
          <ElTable
            v-else
            :data="rows"
            style="width: 100%"
            empty-text="还没有成员信用记录（无信用行的成员按初始分 100 参与排序，应随成员入班出现）。"
          >
            <ElTableColumn label="成员" min-width="180">
              <template #default="{ row }">
                <div class="font-bold text-sm">{{ row.display_name || row.username || '—' }}</div>
                <div class="text-xs text-g-500 mt-1">@{{ row.username ?? '' }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="信用分" width="90">
              <template #default="{ row }">
                <strong :style="{ color: row.score < 60 ? '#be123c' : row.score < 80 ? '#b45309' : '#15803d' }">
                  {{ row.score }}
                </strong>
              </template>
            </ElTableColumn>
            <ElTableColumn label="信任等级" width="130">
              <template #default="{ row }">Lv{{ row.level }} {{ levelNameZh(row.level) }}</template>
            </ElTableColumn>
            <ElTableColumn label="最近违规" width="170">
              <template #default="{ row }">{{ formatShanghai(row.last_violation_at) }}</template>
            </ElTableColumn>
            <ElTableColumn label="状态" width="130">
              <template #default="{ row }">
                <ElTag v-if="row.restricted" size="small" type="danger">互动受限</ElTag>
                <ElTag v-else size="small" type="success">正常</ElTag>
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作" width="120">
              <template #default="{ row }">
                <ElButton size="small" @click="() => void openDetail(row)">查看明细</ElButton>
              </template>
            </ElTableColumn>
          </ElTable>
          <div v-if="total > pageSize" class="mt-4 flex justify-center items-center gap-3">
            <ElButton size="small" :disabled="offset === 0 || listLoading" @click="() => void changePage(-1)">
              上一页
            </ElButton>
            <span class="text-sm text-g-500">共 {{ total }} 人 · 第 {{ Math.floor(offset / pageSize) + 1 }} 页</span>
            <ElButton
              size="small"
              :disabled="offset + pageSize >= total || listLoading"
              @click="() => void changePage(1)"
            >
              下一页
            </ElButton>
          </div>
          <p class="text-xs text-g-500 mt-3">
            列表调 admin_list_credit（按 score 升序）；点成员看变动明细调 get_member_credit（管理员可读他人）。
            低于 60 分自动限制、回到 70 自动解除，由后端触发器与每日回分执行，前端只展示、不靠前端拦。
          </p>
        </ElTabPane>

        <!-- 配置说明 -->
        <ElTabPane label="配置说明" name="settings">
          <p v-if="settingsLoading && settings.length === 0" class="text-sm text-g-500">正在读取配置…</p>
          <p v-if="settingsErr" class="text-sm mb-3" style="color: #be123c">{{ settingsErr }}</p>
          <ElTable v-else :data="settings" style="width: 100%" empty-text="还没有信用配置（应由迁移播种 13 项）。">
            <ElTableColumn label="配置项" min-width="220">
              <template #default="{ row }">{{ settingKeyLabel(row.key) }}</template>
            </ElTableColumn>
            <ElTableColumn label="值" width="100">
              <template #default="{ row }">
                <strong>{{ row.value }}</strong>
              </template>
            </ElTableColumn>
            <ElTableColumn label="说明" min-width="220">
              <template #default="{ row }">{{ row.note || '—' }}</template>
            </ElTableColumn>
          </ElTable>
          <p class="text-xs text-g-500 mt-3">
            分数与阈值只进 credit_settings 配置表、不进代码；改配置数值没有后端 RPC，
            本页只展示读值，改数值走迁移 / 直接改配置行（不做假编辑按钮）。
          </p>
        </ElTabPane>
      </ElTabs>
    </div>

    <!-- 成员信用明细 -->
    <ElDialog
      v-model="detailVisible"
      :title="detail ? `信用明细：${detail.display_name || detail.username || ''}` : '信用明细'"
      width="720px"
      destroy-on-close
    >
      <div v-if="detailLoading" class="text-sm text-g-500">正在读取明细…</div>
      <p v-if="detailErr" class="text-sm mb-3" style="color: #be123c">{{ detailErr }}</p>
      <div v-if="detail">
        <div class="detail-grid">
          <div>
            信用分：<strong>{{ detail.score }}</strong>
          </div>
          <div>
            信任等级：<strong>Lv{{ detail.level }} {{ levelNameZh(detail.level) }}</strong>
            <span v-if="detail.manual_level !== null" class="text-xs text-g-500">
              （已手动锁定 Lv{{ detail.manual_level }}）
            </span>
          </div>
          <div>
            连续无违规：<strong>{{ detail.consecutive_clean_days }}</strong> 天
          </div>
          <div>
            举报权重：<strong>{{ detail.report_weight }}</strong>
          </div>
          <div>
            发图权限：<strong>{{ detail.allows.post_image ? '可发图' : '暂不可发图（需 1 级）' }}</strong>
          </div>
          <div>
            发链接权限：<strong>{{ detail.allows.post_link ? '可发链接' : '暂不可发链接（需 1 级）' }}</strong>
          </div>
          <div>
            最近违规：<strong>{{ formatShanghai(detail.last_violation_at) }}</strong>
          </div>
        </div>

        <h4 class="text-sm font-bold mt-4 mb-2">变动明细（最近 20 条）</h4>
        <ElTable :data="detail.recent_events" style="width: 100%" empty-text="该成员还没有信用变动记录。">
          <ElTableColumn label="事件" width="110">
            <template #default="{ row }">{{ eventTypeLabel(row.event_type) }}</template>
          </ElTableColumn>
          <ElTableColumn label="变动" width="80">
            <template #default="{ row }">
              <span :style="{ color: row.points > 0 ? '#15803d' : '#be123c', fontWeight: 700 }">
                {{ row.points > 0 ? `+${row.points}` : row.points }}
              </span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="原因" min-width="180">
            <template #default="{ row }">{{ row.reason || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="关联对象" width="130">
            <template #default="{ row }">
              {{ row.ref_type ? `${row.ref_type} #${row.ref_id ?? ''}` : '—' }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="时间" width="160">
            <template #default="{ row }">{{ formatShanghai(row.created_at) }}</template>
          </ElTableColumn>
        </ElTable>

        <!-- 手动调分 / 锁定等级（仅超管） -->
        <div v-if="!isSuper" class="award-locked mt-4">
          <p class="text-sm font-bold">手动调分与锁定等级仅超管可用</p>
          <p class="text-sm text-g-500 mt-1">
            {{
              roleChecked && !isAdmin
                ? '当前会话未完成二级 PIN 验证（my_role() 返回 member），请先完成二级 PIN 验证；超管完成验证后本入口自动可用。'
                : '当前账号是管理员，不是超管。手动调分与锁定等级 RPC 只许超管调用，后端会再校验一次。'
            }}
          </p>
        </div>
        <div v-else class="mt-4">
          <h4 class="text-sm font-bold mb-2">手动调分</h4>
          <ElForm label-width="90px" label-position="left" class="adjust-form">
            <ElFormItem label="分值" required>
              <ElInputNumber v-model="adjustPoints" :min="-100" :max="100" :step="1" :precision="0" />
              <span class="text-xs text-g-500 ml-3">非 0，范围 -100 ~ 100；正数加分、负数扣分。</span>
            </ElFormItem>
            <ElFormItem label="原因" required>
              <ElInput
                v-model="adjustReason"
                type="textarea"
                :rows="2"
                maxlength="500"
                show-word-limit
                placeholder="必填，8~500 字，写进审计与变动记录"
                style="width: 100%"
              />
            </ElFormItem>
            <ElFormItem>
              <ElButton
                type="primary"
                :loading="adjusting"
                :disabled="!adjustPoints || adjustReason.trim().length < 8"
                @click="() => void submitAdjust()"
              >
                确认调分
              </ElButton>
            </ElFormItem>
          </ElForm>
          <p v-if="adjustErr" class="text-sm mt-2" style="color: #be123c">{{ adjustErr }}</p>
          <p v-if="adjustMsg" class="text-sm mt-2" style="color: #15803d">{{ adjustMsg }}</p>

          <h4 class="text-sm font-bold mt-4 mb-2">锁定等级</h4>
          <div class="flex gap-2 flex-wrap items-center">
            <ElSelect
              v-model="lockLevel"
              style="width: 200px"
              aria-label="锁定等级"
              placeholder="选择等级（留空 = 解锁）"
              clearable
            >
              <ElOption :value="0" label="Lv0 新手" />
              <ElOption :value="1" label="Lv1 初级" />
              <ElOption :value="2" label="Lv2 成员" />
              <ElOption :value="3" label="Lv3 活跃" />
              <ElOption :value="4" label="Lv4 领袖（只走手动锁定）" />
            </ElSelect>
            <ElButton :loading="locking" @click="() => void submitLockLevel()">确认锁定 / 解锁</ElButton>
          </div>
          <p v-if="lockErr" class="text-sm mt-2" style="color: #be123c">{{ lockErr }}</p>
          <p v-if="lockMsg" class="text-sm mt-2" style="color: #15803d">{{ lockMsg }}</p>
          <p class="text-xs text-g-500 mt-2">
            手动锁定优先于自动定级；4 级（领袖）不自动晋升，只走这里锁定。留空 = 解除锁定、恢复自动定级。
          </p>
        </div>
      </div>
    </ElDialog>

    <p class="text-xs text-g-500">
      规则来源：discourse/discourse（GPL-2.0，以实查为准），信任等级 0~4 模型、新人沙盒、举报扣分、
      每日回分、低于阈值自动限制、申诉通道照抄上游，已由后端移植成 SQL；本页只调契约 RPC
      与契约允许的读表，不自拟接口。详见 THIRD_PARTY_NOTICES.md 与 docs/credit-trust-levels.md。
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import {
    adminAdjustCredit,
    adminListCredit,
    adminSetCreditLevel,
    eventTypeLabel,
    getMemberCredit,
    levelNameZh,
    listCreditSettings,
    settingKeyLabel,
    type CreditListRow,
    type CreditSetting,
    type MemberCredit
  } from '@/utils/credit'

  /**
   * 成员信用分 / 信任等级（工单 #55 第 12 批，wo55-511~519）管理后台页签，归「安全与审批」分组。
   * 只调契约 RPC：admin_list_credit / get_member_credit / admin_adjust_credit /
   * admin_set_credit_level；配置读值走 credit_settings 表直读（RLS cs_sel 放行登录成员只读）。
   * 改配置数值没有后端 RPC，不画编辑按钮。权限走 my_role()：列表仅 admin / 超管；
   * 手动调分与锁定等级仅超管；未完成二级 PIN 的管理员返回 member，入口置灰并说明原因
   * （后端再校验一次）。
   */

  const activeTab = ref<'list' | 'settings'>('list')
  const refreshing = ref(false)
  const loadErr = ref('')

  // ---------- 角色 ----------
  const role = ref<string | null>(null)
  const roleChecked = ref(false)
  const isSuper = computed(() => role.value === 'super_admin')
  const isAdmin = computed(() => role.value === 'admin' || role.value === 'super_admin')

  function formatShanghai(iso: string | null): string {
    if (!iso) return '—'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  }

  // ---------- 信用分列表 ----------
  const rows = ref<CreditListRow[]>([])
  const total = ref(0)
  const offset = ref(0)
  const pageSize = 50
  const listLoading = ref(false)

  async function loadList(): Promise<void> {
    if (!isAdmin.value) return
    listLoading.value = true
    const res = await adminListCredit(pageSize, offset.value)
    listLoading.value = false
    if (res.error) {
      loadErr.value = `信用分列表读取失败：${res.error}`
      rows.value = []
      total.value = 0
      return
    }
    rows.value = res.data?.rows ?? []
    total.value = res.data?.total ?? 0
  }

  async function changePage(delta: number): Promise<void> {
    offset.value = Math.max(0, offset.value + delta * pageSize)
    await loadList()
  }

  // ---------- 配置说明 ----------
  const settings = ref<CreditSetting[]>([])
  const settingsLoading = ref(false)
  const settingsErr = ref('')

  async function loadSettings(): Promise<void> {
    settingsLoading.value = true
    settingsErr.value = ''
    const res = await listCreditSettings()
    settingsLoading.value = false
    if (res.error) {
      settingsErr.value = `配置读取失败：${res.error}`
      settings.value = []
      return
    }
    settings.value = res.data ?? []
  }

  // ---------- 成员明细 ----------
  const detailVisible = ref(false)
  const detail = ref<MemberCredit | null>(null)
  const detailLoading = ref(false)
  const detailErr = ref('')

  const adjustPoints = ref<number | null>(null)
  const adjustReason = ref('')
  const adjusting = ref(false)
  const adjustErr = ref('')
  const adjustMsg = ref('')

  const lockLevel = ref<number | null>(null)
  const locking = ref(false)
  const lockErr = ref('')
  const lockMsg = ref('')

  async function openDetail(row: CreditListRow): Promise<void> {
    detail.value = null
    detailErr.value = ''
    adjustErr.value = ''
    adjustMsg.value = ''
    lockErr.value = ''
    lockMsg.value = ''
    adjustPoints.value = null
    adjustReason.value = ''
    lockLevel.value = null
    detailVisible.value = true
    detailLoading.value = true
    const res = await getMemberCredit(row.profile_id)
    detailLoading.value = false
    if (res.error) {
      detailErr.value = `明细读取失败：${res.error}`
      return
    }
    detail.value = res.data
    lockLevel.value = res.data?.manual_level ?? null
  }

  async function reloadDetail(): Promise<void> {
    if (!detail.value) return
    const res = await getMemberCredit(detail.value.profile_id)
    if (!res.error && res.data) detail.value = res.data
  }

  async function submitAdjust(): Promise<void> {
    if (!detail.value) return
    const points = adjustPoints.value
    const reason = adjustReason.value.trim()
    if (!points || points === 0 || points < -100 || points > 100) {
      adjustErr.value = '分值须为非 0 整数，范围 -100 ~ 100。'
      return
    }
    if (reason.length < 8 || reason.length > 500) {
      adjustErr.value = '原因必填，8~500 字。'
      return
    }
    const label = detail.value.display_name || detail.value.username || detail.value.profile_id
    try {
      await ElMessageBox.confirm(
        `给 ${label} ${points > 0 ? '加分' : '扣分'} ${points} 分？原因会写进审计与变动记录。`,
        '确认手动调分',
        { type: 'warning', confirmButtonText: '确认调分', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    adjustErr.value = ''
    adjustMsg.value = ''
    adjusting.value = true
    const res = await adminAdjustCredit(detail.value.profile_id, points, reason)
    adjusting.value = false
    if (res.error) {
      adjustErr.value = `调分失败：${res.error}`
      return
    }
    if (res.data && !res.data.applied) {
      adjustMsg.value = `去重命中：本次未重复记账（applied=false，${res.data.reason ?? ''}）。`
    } else if (res.data) {
      adjustMsg.value = `已调分 ${points > 0 ? `+${points}` : points}，该成员信用分现为 ${res.data.score}（Lv${res.data.level} ${res.data.level_name}）。`
    }
    ElMessage.success('手动调分已执行。')
    await reloadDetail()
    await loadList()
  }

  async function submitLockLevel(): Promise<void> {
    if (!detail.value) return
    const level = lockLevel.value
    const label = detail.value.display_name || detail.value.username || detail.value.profile_id
    try {
      await ElMessageBox.confirm(
        level === null
          ? `解除 ${label} 的等级锁定，恢复自动定级？`
          : `把 ${label} 的信任等级锁定为 Lv${level} ${levelNameZh(level)}？手动锁定优先于自动定级。`,
        '确认锁定 / 解锁',
        { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    lockErr.value = ''
    lockMsg.value = ''
    locking.value = true
    const res = await adminSetCreditLevel(detail.value.profile_id, level)
    locking.value = false
    if (res.error) {
      lockErr.value = `锁定失败：${res.error}`
      return
    }
    lockMsg.value =
      res.data && res.data.manual_level === null
        ? '已解除锁定，恢复自动定级。'
        : `已锁定为 Lv${res.data?.level ?? level} ${res.data?.level_name ?? ''}。`
    ElMessage.success('等级锁定已执行。')
    await reloadDetail()
    await loadList()
  }

  // ---------- 入口 ----------
  async function onTabChange(): Promise<void> {
    if (activeTab.value === 'settings' && settings.value.length === 0) await loadSettings()
  }

  async function refreshAll(): Promise<void> {
    refreshing.value = true
    await Promise.all([loadList(), loadSettings()])
    refreshing.value = false
  }

  onMounted(async () => {
    const { data: roleData } = await supabase.rpc('my_role')
    role.value = typeof roleData === 'string' ? roleData : null
    roleChecked.value = true
    await loadList()
  })
</script>

<style scoped>
  .pin-tip {
    color: #be123c;
    font-size: 14px;
    margin: 0 0 16px;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 8px 16px;
    font-size: 14px;
    margin-bottom: 8px;
  }

  .award-locked {
    padding: 16px;
    border: 1px dashed var(--el-border-color);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
  }

  .adjust-form {
    max-width: 720px;
  }
</style>
