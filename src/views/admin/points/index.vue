<template>
  <div class="admin-points-page">
    <AdminPageHeader
      title="积分与徽章"
      description="积分账本流水、手动加 / 扣分、徽章规则配置、排行榜。分值：发动态 +20、被点赞 +10、活动签到 +10；等级 = 已解锁徽章的最高 level（无徽章默认 Lv1 初级）。"
    >
      <template #actions>
        <ElButton :loading="refreshing" @click="() => void refreshAll()">刷新数据</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="roleChecked && !isAdmin" class="pin-tip">
      当前会话未完成二级 PIN 验证（my_role() 返回 member）：只能查看自己的账本与徽章，
      查他人账本、排行榜之外的管理操作与手动加 / 扣分不可用。请先完成二级 PIN 验证再使用本页。
    </p>
    <p v-if="loadErr" class="text-sm mb-4" style="color: var(--deai-danger)">{{ loadErr }}</p>

    <div class="art-card deai-card p-4 mb-4">
      <ElTabs v-model="activeTab" @tab-change="() => void onTabChange()">
        <!-- 账本流水 -->
        <ElTabPane label="账本流水" name="ledger">
          <div class="toolbar">
            <ElSelect
              v-model="selectedMemberId"
              filterable
              placeholder="选择成员（默认自己）"
              style="width: 260px"
              aria-label="选择成员"
              :disabled="!isAdmin && memberOptions.length <= 1"
              @change="() => void loadLedger(true)"
            >
              <ElOption
                v-for="p in memberOptions"
                :key="p.id"
                :label="`${p.display_name || p.username || p.id}（@${p.username ?? ''}）${p.id === selfId ? '（我）' : ''}`"
                :value="p.id"
              />
            </ElSelect>
            <span v-if="memberLevel" class="text-sm">
              累计积分 <strong>{{ memberLevel.total_points.toLocaleString() }}</strong>
              （{{ shortNumber(memberLevel.total_points) }}）· 等级
              <strong>Lv{{ memberLevel.level }} {{ levelNameZh(memberLevel.level_name) }}</strong>
            </span>
            <span v-if="ledgerMemberBadges.length > 0" class="text-xs text-g-500">
              已解锁徽章：{{ ledgerMemberBadges.map((b) => b.name).join('、') }}
            </span>
          </div>
          <p v-if="ledgerHint" class="text-sm mt-4" style="color: var(--deai-danger)">{{ ledgerHint }}</p>
          <p v-if="ledgerLoading && ledgerRows.length === 0" class="text-sm text-g-500 mt-4">正在读取账本…</p>
          <ElTable
            v-else
            :data="ledgerRows"
            style="width: 100%"
            :empty-text="ledgerHint ? '当前会话只能读自己的账本。' : '该成员还没有积分流水。'"
          >
            <ElTableColumn label="变动" width="90">
              <template #default="{ row }">
                <span :style="{ color: row.points > 0 ? '#15803d' : 'var(--deai-danger)', fontWeight: 700 }">
                  {{ row.points > 0 ? `+${row.points.toLocaleString()}` : row.points.toLocaleString() }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="原因" min-width="150">
              <template #default="{ row }">{{ reasonLabel(row.reason) }}</template>
            </ElTableColumn>
            <ElTableColumn label="关联对象" width="140">
              <template #default="{ row }">
                {{ row.ref_type ? `${row.ref_type} #${row.ref_id ?? ''}` : '—' }}
              </template>
            </ElTableColumn>
            <ElTableColumn label="操作人" width="170">
              <template #default="{ row }">{{ memberLabel(row.actor_id) }}</template>
            </ElTableColumn>
            <ElTableColumn label="时间" width="170">
              <template #default="{ row }">{{ formatShanghai(row.created_at) }}</template>
            </ElTableColumn>
          </ElTable>
          <div v-if="ledgerRows.length > 0 && ledgerHasMore" class="mt-4 flex justify-center">
            <ElButton size="small" :loading="ledgerLoading" @click="() => void loadLedgerMore()">加载更多</ElButton>
          </div>
          <p class="text-xs text-g-500 mt-4">
            后台查他人账本没有现成 RPC（不要编一个去调）：本页走 point_ledger 表直读，RLS pl_sel
            明确放行 PIN 已验证的管理员读全部；自己的账本走 get_my_ledger。
          </p>
        </ElTabPane>

        <!-- 排行榜 -->
        <ElTabPane label="排行榜" name="leaderboard">
          <p v-if="leaderboardLoading && leaderboard.length === 0" class="text-sm text-g-500">正在读取排行榜…</p>
          <p v-if="leaderboardErr" class="text-sm mb-4" style="color: var(--deai-danger)">{{ leaderboardErr }}</p>
          <ElTable v-else :data="leaderboard" style="width: 100%" empty-text="还没有人上榜（只含累计积分 > 0 的成员）。">
            <ElTableColumn label="名次" width="70">
              <template #default="{ row }">{{ row.rank }}</template>
            </ElTableColumn>
            <ElTableColumn label="成员" min-width="180">
              <template #default="{ row }">
                <div class="font-bold text-sm">{{ row.display_name || row.username || '—' }}</div>
                <div class="text-xs text-g-500 mt-1">@{{ row.username ?? '' }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="累计积分" width="120">
              <template #default="{ row }">
                <strong>{{ row.total_points.toLocaleString() }}</strong>
                <span class="text-xs text-g-500 ml-1">({{ shortNumber(row.total_points) }})</span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="等级" width="140">
              <template #default="{ row }">Lv{{ row.level }} {{ levelNameZh(row.level_name) }}</template>
            </ElTableColumn>
          </ElTable>
          <p class="text-xs text-g-500 mt-4">按累计积分倒序，只含累计积分 &gt; 0 的成员；0 分与负分不入榜。</p>
        </ElTabPane>

        <!-- 徽章规则 -->
        <ElTabPane label="徽章规则" name="badges">
          <div class="toolbar">
            <ElButton size="small" :loading="rechecking" @click="() => void submitRecheck()">重新核算我的徽章</ElButton>
            <span v-if="recheckMsg" class="text-sm" style="color: #15803d">{{ recheckMsg }}</span>
            <span v-if="recheckErr" class="text-sm" style="color: var(--deai-danger)">{{ recheckErr }}</span>
          </div>
          <p v-if="badgesLoading && badges.length === 0" class="text-sm text-g-500 mt-4">正在读取徽章…</p>
          <p v-if="badgesErr" class="text-sm mt-4" style="color: var(--deai-danger)">{{ badgesErr }}</p>
          <ElTable v-else :data="badges" style="width: 100%" empty-text="还没有徽章定义。" class="mt-4">
            <ElTableColumn label="徽章" min-width="200">
              <template #default="{ row }">
                <div class="font-bold text-sm">
                  {{ row.name }}
                  <span v-if="badgeZhName(row.name)" class="text-xs text-g-500">（{{ badgeZhName(row.name) }}）</span>
                </div>
                <div class="text-xs text-g-500 mt-1">{{ row.description || '—' }}</div>
                <div class="text-xs text-g-500">图标：{{ row.icon || '—' }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="等级" width="80">
              <template #default="{ row }">Lv{{ row.level }}</template>
            </ElTableColumn>
            <ElTableColumn label="解锁条件" min-width="200">
              <template #default="{ row }">
                <div class="text-sm">{{ ruleText(row.rule) }}</div>
                <div class="text-xs text-g-500 mt-1 rule-json">{{ JSON.stringify(row.rule) }}</div>
              </template>
            </ElTableColumn>
            <ElTableColumn label="我的状态" width="150">
              <template #default="{ row }">
                <ElTag v-if="row.unlocked" size="small" type="success">已解锁</ElTag>
                <ElTag v-else size="small" type="info">未解锁</ElTag>
                <div v-if="row.unlocked_at" class="text-xs text-g-500 mt-1">{{ formatShanghai(row.unlocked_at) }}</div>
              </template>
            </ElTableColumn>
          </ElTable>
          <p class="text-xs text-g-500 mt-4">
            徽章定义由迁移播种，解锁状态以接口返回为准（徽章会收回：扣分跌回阈值以下、删帖导致计数变化都会收回，
            不是一次解锁永久有效）。本批没有改徽章规则的后端接口，故不提供编辑入口。
          </p>
          <div v-if="selectedMemberId && selectedMemberId !== selfId" class="mt-4">
            <h4 class="text-sm font-bold mb-2">所选成员已解锁的徽章</h4>
            <p v-if="selectedBadges.length === 0" class="text-sm text-g-500">该成员还没有解锁任何徽章。</p>
            <div v-else class="flex flex-wrap gap-2">
              <ElTag v-for="b in selectedBadges" :key="b.id" size="small" type="success">
                {{ b.name }} · Lv{{ b.level }}
              </ElTag>
            </div>
          </div>
        </ElTabPane>

        <!-- 手动加 / 扣分（仅超管） -->
        <ElTabPane label="手动加 / 扣分" name="award">
          <div v-if="!isSuper" class="award-locked">
            <p class="text-sm font-bold">手动加 / 扣分仅超管可用</p>
            <p class="text-sm text-g-500 mt-1">
              {{
                roleChecked && !isAdmin
                  ? '当前会话未完成二级 PIN 验证（my_role() 返回 member），请先完成二级 PIN 验证；超管完成验证后本入口自动可用。'
                  : '当前账号是管理员，不是超管。手动发分 RPC（award_points）只许超管调用，后端会再校验一次。'
              }}
            </p>
          </div>
          <ElForm v-else label-width="110px" label-position="left" class="award-form">
            <ElFormItem label="目标成员" required>
              <ElSelect
                v-model="awardMemberId"
                filterable
                placeholder="搜索用户名 / 展示名"
                style="width: 320px"
                aria-label="目标成员"
              >
                <ElOption
                  v-for="p in memberOptions"
                  :key="p.id"
                  :label="`${p.display_name || p.username}（@${p.username}）`"
                  :value="p.id"
                />
              </ElSelect>
            </ElFormItem>
            <ElFormItem label="分值" required>
              <ElInputNumber v-model="awardPointsValue" :min="-10000" :max="10000" :step="1" :precision="0" />
              <span class="text-xs text-g-500 ml-4">非 0，范围 -10000 ~ 10000；正数发分、负数扣分 / 纠正。</span>
            </ElFormItem>
            <ElFormItem label="关联对象（可选）">
              <div class="flex gap-2 flex-wrap items-center">
                <ElSelect v-model="awardRefType" style="width: 130px" aria-label="关联对象类型" clearable placeholder="无关联">
                  <ElOption label="动态" value="post" />
                  <ElOption label="活动" value="event" />
                </ElSelect>
                <ElInputNumber
                  v-model="awardRefId"
                  :min="1"
                  :step="1"
                  :precision="0"
                  :disabled="!awardRefType"
                  placeholder="对象 id"
                  aria-label="关联对象 id"
                />
                <span class="text-xs text-g-500">带关联对象时同对象去重（重复发分会返回 awarded=false）；不带则每次都记。</span>
              </div>
            </ElFormItem>
            <ElFormItem>
              <ElButton type="primary" :loading="awarding" :disabled="!awardMemberId || !awardPointsValue" @click="() => void submitAward()">
                确认发分
              </ElButton>
            </ElFormItem>
          </ElForm>
          <p v-if="awardErr" class="text-sm mt-4" style="color: var(--deai-danger)">{{ awardErr }}</p>
          <div v-if="awardResult" class="award-result">
            <p v-if="awardResult.awarded" class="text-sm" style="color: #15803d">
              已发分 {{ awardResult.points > 0 ? `+${awardResult.points.toLocaleString()}` : awardResult.points.toLocaleString() }}，该成员累计积分现为
              {{ (awardResult.total_points ?? 0).toLocaleString() }}。
            </p>
            <p v-else class="text-sm" style="color: #b45309">去重命中：同关联对象已记过分，本次未重复记账（awarded=false）。</p>
            <p v-if="awardResult.newly_unlocked.length > 0" class="text-sm mt-1">
              新解锁徽章：{{ awardResult.newly_unlocked.map((b) => b.name).join('、') }}
            </p>
            <p v-if="awardResult.newly_removed.length > 0" class="text-sm mt-1">
              收回徽章：{{ awardResult.newly_removed.map((b) => b.name).join('、') }}
            </p>
          </div>
          <p class="text-xs text-g-500 mt-4">
            手动发分记 reason=manual，操作人记为当前超管；发分成功会顺带同步徽章。本页只做真实发分，
            不做测试分——核对只到渲染为止，真操作留用户真机验。
          </p>
        </ElTabPane>
      </ElTabs>
    </div>

    <p class="text-xs text-g-500">
      规则来源：qcod/laravel-gamify（MIT，以实查为准；清单记的 GPL-3.0 是错的），分值、徽章判定与等级分段照抄上游，
      已由后端移植成 SQL；本页只调契约 RPC 与契约允许的读表，不自拟接口。详见 THIRD_PARTY_NOTICES.md 与 docs/points-badges.md。
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import {
    awardPoints,
    badgeZhName,
    getMemberBadges,
    getMemberLevel,
    getMyLedger,
    getPointsLeaderboard,
    levelNameZh,
    listBadges,
    listLedgerForMember,
    listMemberOptions,
    reasonLabel,
    recheckMyBadges,
    ruleText,
    shortNumber,
    type AwardResult,
    type BadgeItem,
    type LeaderboardEntry,
    type LedgerRow,
    type MemberBadge,
    type MemberLevel,
    type MemberOption
  } from '@/utils/points'

  /**
   * 积分与徽章（工单 #55 第 11 批，wo55-501~510）管理后台页签，归「成员管理」分组。
   * 只调契约 RPC：award_points / recheck_my_badges / get_my_ledger / list_badges /
   * get_member_badges / get_points_leaderboard；读他人账本没有现成 RPC，走
   * point_ledger 表直读（RLS pl_sel 放行 PIN 已验证的管理员读全部），等级与总分读
   * member_level 视图。徽章改规则没有后端 RPC，不画编辑按钮。
   * 权限走 my_role()：仅超管可见手动加 / 扣分；未完成二级 PIN 的管理员返回 member，
   * 此时入口置灰并说明原因（后端再校验一次）。
   */

  const activeTab = ref<'ledger' | 'leaderboard' | 'badges' | 'award'>('ledger')
  const refreshing = ref(false)
  const loadErr = ref('')

  // ---------- 角色 ----------
  const role = ref<string | null>(null)
  const roleChecked = ref(false)
  const isSuper = computed(() => role.value === 'super_admin')
  const isAdmin = computed(() => role.value === 'admin' || role.value === 'super_admin')

  // ---------- 成员选择 ----------
  const selfId = ref('')
  const memberOptions = ref<MemberOption[]>([])
  const selectedMemberId = ref('')

  function memberLabel(id: string | null): string {
    if (!id) return '—'
    const p = memberOptions.value.find((m) => m.id === id)
    if (p) return `@${p.username ?? p.display_name ?? id}`
    if (id === selfId.value) return '我'
    return `${id.slice(0, 8)}…`
  }

  function formatShanghai(iso: string): string {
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

  // ---------- 账本流水 ----------
  const ledgerRows = ref<LedgerRow[]>([])
  const ledgerLoading = ref(false)
  const ledgerHint = ref('')
  const ledgerHasMore = ref(false)
  const ledgerOffset = ref(0)
  const ledgerPageSize = 20
  const memberLevel = ref<MemberLevel | null>(null)
  const ledgerMemberBadges = ref<MemberBadge[]>([])

  async function loadLedger(reset = false): Promise<void> {
    const memberId = selectedMemberId.value
    if (!memberId) return
    if (reset) {
      ledgerOffset.value = 0
      ledgerRows.value = []
      ledgerHasMore.value = false
    }
    ledgerHint.value = ''
    // 未完成 PIN 的管理员只能读自己的账本：不查他人，避免空表误导。
    if (!isAdmin.value && memberId !== selfId.value) {
      ledgerHint.value = '当前会话未完成二级 PIN 验证，只能查看自己的账本。请先完成二级 PIN 验证，再查他人账本。'
      ledgerRows.value = []
      memberLevel.value = null
      ledgerMemberBadges.value = []
      return
    }
    ledgerLoading.value = true
    const offset = ledgerOffset.value
    if (memberId === selfId.value) {
      // 自己的账本走 get_my_ledger（契约 509，只能读自己）。
      const res = await getMyLedger(ledgerPageSize, offset)
      ledgerLoading.value = false
      if (res.error) {
        loadErr.value = `账本读取失败：${res.error}`
        return
      }
      ledgerRows.value = reset ? (res.data?.rows ?? []) : [...ledgerRows.value, ...(res.data?.rows ?? [])]
      ledgerHasMore.value = (res.data?.rows ?? []).length === ledgerPageSize
      ledgerOffset.value = ledgerRows.value.length
      memberLevel.value = {
        profile_id: memberId,
        total_points: res.data?.total_points ?? 0,
        level: memberLevel.value?.level ?? 1,
        level_name: memberLevel.value?.level_name ?? 'beginner'
      }
    } else {
      // 他人账本：没有现成 RPC，走 point_ledger 表直读（RLS pl_sel）。
      const res = await listLedgerForMember(memberId, ledgerPageSize, offset)
      ledgerLoading.value = false
      if (res.error) {
        loadErr.value = `账本读取失败：${res.error}`
        return
      }
      ledgerRows.value = reset ? (res.data?.rows ?? []) : [...ledgerRows.value, ...(res.data?.rows ?? [])]
      ledgerHasMore.value = ledgerRows.value.length < (res.data?.total ?? 0)
      ledgerOffset.value = ledgerRows.value.length
    }
    // 等级与总分读 member_level 视图（契约 第5.2节）。
    const lv = await getMemberLevel(memberId)
    if (!lv.error && lv.data) memberLevel.value = lv.data
    const mb = await getMemberBadges(memberId)
    if (!mb.error) ledgerMemberBadges.value = mb.data ?? []
  }

  async function loadLedgerMore(): Promise<void> {
    await loadLedger(false)
  }

  // ---------- 排行榜 ----------
  const leaderboard = ref<LeaderboardEntry[]>([])
  const leaderboardLoading = ref(false)
  const leaderboardErr = ref('')

  async function loadLeaderboard(): Promise<void> {
    leaderboardLoading.value = true
    leaderboardErr.value = ''
    const res = await getPointsLeaderboard(20)
    leaderboardLoading.value = false
    if (res.error) {
      leaderboardErr.value = `排行榜读取失败：${res.error}`
      leaderboard.value = []
      return
    }
    leaderboard.value = res.data ?? []
  }

  // ---------- 徽章规则 ----------
  const badges = ref<BadgeItem[]>([])
  const badgesLoading = ref(false)
  const badgesErr = ref('')
  const selectedBadges = ref<MemberBadge[]>([])
  const rechecking = ref(false)
  const recheckMsg = ref('')
  const recheckErr = ref('')

  async function loadBadges(): Promise<void> {
    badgesLoading.value = true
    badgesErr.value = ''
    const res = await listBadges()
    badgesLoading.value = false
    if (res.error) {
      badgesErr.value = `徽章读取失败：${res.error}`
      badges.value = []
      return
    }
    badges.value = res.data ?? []
    if (selectedMemberId.value && selectedMemberId.value !== selfId.value) {
      const mb = await getMemberBadges(selectedMemberId.value)
      if (!mb.error) selectedBadges.value = mb.data ?? []
    } else {
      selectedBadges.value = []
    }
  }

  async function submitRecheck(): Promise<void> {
    rechecking.value = true
    recheckMsg.value = ''
    recheckErr.value = ''
    const res = await recheckMyBadges()
    rechecking.value = false
    if (res.error) {
      recheckErr.value = `补算失败：${res.error}`
      return
    }
    const un = res.data?.newly_unlocked ?? []
    const rm = res.data?.newly_removed ?? []
    if (un.length === 0 && rm.length === 0) {
      recheckMsg.value = '补算完成：徽章没有变化。'
    } else {
      recheckMsg.value = `补算完成：新解锁 ${un.map((b) => b.name).join('、') || '无'}；收回 ${rm.map((b) => b.name).join('、') || '无'}。`
    }
    await loadBadges()
  }

  // ---------- 手动加 / 扣分 ----------
  const awardMemberId = ref('')
  const awardPointsValue = ref<number | null>(null)
  const awardRefType = ref<'post' | 'event' | null>(null)
  const awardRefId = ref<number | null>(null)
  const awarding = ref(false)
  const awardErr = ref('')
  const awardResult = ref<AwardResult | null>(null)

  async function submitAward(): Promise<void> {
    awardErr.value = ''
    awardResult.value = null
    const target = awardMemberId.value
    const points = awardPointsValue.value
    if (!target) {
      awardErr.value = '请先选择目标成员。'
      return
    }
    if (!points || points === 0 || points < -10000 || points > 10000) {
      awardErr.value = '分值须为非 0 整数，范围 -10000 ~ 10000。'
      return
    }
    if (awardRefType.value && !awardRefId.value) {
      awardErr.value = '选了关联对象类型就要填对象 id；不关联就把类型留空。'
      return
    }
    const label = memberLabel(target)
    try {
      await ElMessageBox.confirm(
        `给 ${label} ${points > 0 ? '加分' : '扣分'} ${points} 分？reason=manual，操作人记为当前超管。`,
        '确认手动发分',
        { type: 'warning', confirmButtonText: '确认发分', cancelButtonText: '取消' }
      )
    } catch {
      return
    }
    awarding.value = true
    const res = await awardPoints(target, points, awardRefType.value, awardRefType.value ? awardRefId.value : null)
    awarding.value = false
    if (res.error) {
      awardErr.value = `发分失败：${res.error}`
      return
    }
    awardResult.value = res.data
    ElMessage.success('手动发分已执行。')
    await loadLeaderboard()
    if (selectedMemberId.value === target) await loadLedger(true)
  }

  // ---------- 入口 ----------
  async function onTabChange(): Promise<void> {
    if (activeTab.value === 'leaderboard' && leaderboard.value.length === 0) await loadLeaderboard()
    if (activeTab.value === 'badges' && badges.value.length === 0) await loadBadges()
  }

  async function refreshAll(): Promise<void> {
    refreshing.value = true
    await Promise.all([loadLedger(true), loadLeaderboard(), loadBadges()])
    refreshing.value = false
  }

  onMounted(async () => {
    const { data: userData } = await supabase.auth.getUser()
    selfId.value = userData.user?.id ?? ''
    const { data: roleData } = await supabase.rpc('my_role')
    role.value = typeof roleData === 'string' ? roleData : null
    roleChecked.value = true
    memberOptions.value = await listMemberOptions()
    if (selfId.value) {
      selectedMemberId.value = selfId.value
      awardMemberId.value = selfId.value
    } else if (memberOptions.value.length > 0) {
      selectedMemberId.value = memberOptions.value[0]?.id ?? ''
    }
    await Promise.all([loadLedger(true), loadLeaderboard(), loadBadges()])
  })
</script>

<style scoped>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin-bottom: var(--deai-space-2);
  }

  .pin-tip {
    color: var(--deai-danger);
    font-size: 14px;
    margin: 0 0 16px;
  }

  .rule-json {
    word-break: break-all;
  }

  .award-locked {
    padding: 16px;
    border: 1px dashed var(--deai-border-subtle);
    border-radius: 8px;
    background: var(--el-fill-color-lighter);
  }

  .award-form {
    max-width: 720px;
  }

  .award-result {
    margin-top: var(--deai-space-2);
    padding: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
  }
</style>
