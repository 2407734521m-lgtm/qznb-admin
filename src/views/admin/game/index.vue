<template>
  <div class="admin-game-page">
    <div class="art-card deai-card p-4 mb-4">
      <div class="flex-cb">
        <div>
          <h3 class="text-base font-bold">游戏段位审核</h3>
          <p class="text-xs text-g-500 mt-1">
            待审核 {{ pend.length }} · 已通过 {{ ok.length }} · 段位数据仍来自本站，审核操作在每行末尾。
          </p>
        </div>
        <ElButton size="small" :loading="loading" @click="() => void load()">刷新</ElButton>
      </div>
      <p v-if="msg" class="text-xs mt-2" style="color: var(--deai-danger)">{{ msg }}</p>
    </div>

    <!-- 已通过前三领奖台（口径与旧站 GameTab.tsx 一致） -->
    <div v-if="ok.length > 0" class="podium-grid mb-4" aria-label="已通过段位前三">
      <div v-for="(g, i) in podium" :key="g.profile_id" class="art-card deai-card podium-card">
        <div class="text-xs text-g-500">第 {{ i + 1 }} 名</div>
        <div class="podium-name">{{ names[g.profile_id] || '…' }}</div>
        <div class="text-xs text-g-500">{{ g.game_name }}{{ g.rank ? ` · ${g.rank}` : '' }}</div>
      </div>
    </div>

    <div class="art-card deai-card p-4 mb-4" aria-label="待审核段位">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">待审核</h3>
          <p class="text-xs text-g-500 mt-1">通过或驳回后即进入已通过 / 移出队列</p>
        </div>
        <span class="text-sm text-g-500">{{ pend.length }} 条</span>
      </div>
      <div class="toolbar">
        <ElInput v-model="searchPend" placeholder="搜索成员、游戏、段位" clearable class="search-input" />
      </div>
      <ElTable :data="filteredPend" row-key="profile_id" stripe>
        <ElTableColumn label="成员" width="140">
          <template #default="{ row }">
            <strong>{{ names[row.profile_id] || '…' }}</strong>
          </template>
        </ElTableColumn>
        <ElTableColumn label="游戏" prop="game_name" width="140" />
        <ElTableColumn label="段位" width="140">
          <template #default="{ row }">
            <span v-if="row.rank" style="color: #b97e10; font-weight: 700">{{ row.rank }}</span>
            <span v-else class="text-xs text-g-500">未填段位</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="游戏 ID" width="160">
          <template #default="{ row }">{{ row.game_uid ?? '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="170" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <ElButton size="small" type="primary" :disabled="busy === row.profile_id" @click="() => void review(row, true)">通过</ElButton>
              <ElButton size="small" :disabled="busy === row.profile_id" @click="() => void review(row, false)">驳回</ElButton>
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
      <p v-if="filteredPend.length === 0" class="text-sm text-g-500 mt-4">暂无待审核段位</p>
    </div>

    <div class="art-card deai-card p-4" aria-label="已通过段位">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">已通过</h3>
          <p class="text-xs text-g-500 mt-1">撤销后退回待审核队列</p>
        </div>
        <span class="text-sm text-g-500">{{ ok.length }} 条</span>
      </div>
      <div class="toolbar">
        <ElInput v-model="searchOk" placeholder="搜索成员、游戏、段位" clearable class="search-input" />
      </div>
      <ElTable :data="filteredOk" row-key="profile_id" stripe>
        <ElTableColumn label="成员" width="140">
          <template #default="{ row }">
            <strong>{{ names[row.profile_id] || '…' }}</strong>
          </template>
        </ElTableColumn>
        <ElTableColumn label="游戏" prop="game_name" width="140" />
        <ElTableColumn label="段位" width="140">
          <template #default="{ row }">
            <span v-if="row.rank" style="color: #b97e10; font-weight: 700">{{ row.rank }}</span>
            <span v-else class="text-xs text-g-500">未填段位</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="游戏 ID" width="160">
          <template #default="{ row }">{{ row.game_uid ?? '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="110" fixed="right">
          <template #default="{ row }">
            <ElButton size="small" type="danger" :disabled="busy === row.profile_id" @click="() => void revoke(row)">撤销</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
      <p v-if="filteredOk.length === 0" class="text-sm text-g-500 mt-4">暂无已通过段位</p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { supabase } from '@/utils/supabase'
  import { logAdminAction } from '@/utils/overview'
  import { ElMessage, ElMessageBox } from 'element-plus'

  interface GameProfile {
    profile_id: string
    game_name: string
    rank: string | null
    game_uid: string | null
    status: string
  }

  const pend = ref<GameProfile[]>([])
  const ok = ref<GameProfile[]>([])
  const names = ref<Record<string, string>>({})
  const searchPend = ref('')
  const searchOk = ref('')
  const busy = ref<string | null>(null)
  const loading = ref(true)
  const msg = ref('')

  const podium = computed(() => ok.value.slice(0, 3))
  const searchKeys = (g: GameProfile) => `${names.value[g.profile_id] ?? ''} ${g.game_name} ${g.rank ?? ''} ${g.game_uid ?? ''}`
  const filteredPend = computed(() => {
    const q = searchPend.value.trim().toLocaleLowerCase()
    if (!q) return pend.value
    return pend.value.filter((g) => searchKeys(g).toLocaleLowerCase().includes(q))
  })
  const filteredOk = computed(() => {
    const q = searchOk.value.trim().toLocaleLowerCase()
    if (!q) return ok.value
    return ok.value.filter((g) => searchKeys(g).toLocaleLowerCase().includes(q))
  })

  function errMsg(e: unknown): string {
    if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
    return String(e)
  }

  async function load() {
    loading.value = true
    const { data } = await supabase
      .from('game_profiles')
      .select('profile_id, game_name, rank, game_uid, status')
      .order('created_at', { ascending: false })
    loading.value = false
    const list = (data ?? []) as GameProfile[]
    pend.value = list.filter((x) => x.status === 'pending')
    ok.value = list.filter((x) => x.status === 'approved')
    const ids = [...new Set(list.map((x) => x.profile_id))]
    if (ids.length) {
      const { data: dir } = await supabase.rpc('member_directory', { q: '', lim: 200, skip: 0 })
      const mp: Record<string, string> = {}
      ;((dir ?? []) as { id: string; display_name: string | null; username: string }[]).forEach((x) => {
        if (ids.includes(x.id)) mp[x.id] = x.display_name ?? x.username
      })
      names.value = mp
    }
  }

  async function review(g: GameProfile, approve: boolean) {
    busy.value = g.profile_id
    const { error } = await supabase.rpc('review_game_profile', { pid: g.profile_id, approve })
    busy.value = null
    if (!error) {
      await logAdminAction(approve ? 'game_approve' : 'game_reject', { pid: g.profile_id })
      await load()
      ElMessage.success(approve ? '已通过' : '已驳回')
    } else msg.value = '操作失败：' + errMsg(error)
  }

  async function revoke(g: GameProfile) {
    try {
      await ElMessageBox.confirm('撤销这个段位认证？', '确认操作', {
        confirmButtonText: '确认撤销',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    // review_game_profile 只更新 status='pending' 的行，对已通过的行调用必定
    // 抛错；撤销直接把行改回待审核（gp_admin 策略允许管理员直接写这张表）。
    busy.value = g.profile_id
    const { data, error } = await supabase
      .from('game_profiles')
      .update({ status: 'pending', updated_at: new Date().toISOString() })
      .eq('profile_id', g.profile_id)
      .eq('status', 'approved')
      .select('profile_id')
      .maybeSingle()
    busy.value = null
    if (error) {
      msg.value = '操作失败：' + errMsg(error)
      return
    }
    if (!data) {
      msg.value = '操作失败：该段位已不是已通过状态。'
      return
    }
    await logAdminAction('game_revoke', { pid: g.profile_id })
    await load()
  }

  onMounted(() => {
    void load()
  })
</script>

<style scoped>
  .podium-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--deai-space-2);
  }

  @media (max-width: 700px) {
    .podium-grid {
      grid-template-columns: 1fr;
    }
  }

  .podium-card {
    padding: 16px;
  }

  .podium-name {
    font-size: 18px;
    font-weight: 800;
    margin: 4px 0;
  }

  .toolbar {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: var(--deai-space-2);
  }

  .search-input {
    width: 260px;
    max-width: 100%;
  }

  .row-actions {
    display: inline-flex;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
  }
</style>
