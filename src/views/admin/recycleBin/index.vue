<template>
  <div class="admin-recycle-bin-page">
    <AdminPageHeader
      title="回收站"
      description="成员删掉的动态、表白、公告与照片先放这里，30 天内可以恢复；超过 30 天每天凌晨由定时任务自动清理并先备份快照到工作区。恢复只许删除本人或超管，彻底删除与批量清空只许超管。"
    >
      <template #actions>
        <ElButton :loading="refreshing" @click="() => void refreshAll()">刷新数据</ElButton>
      </template>
    </AdminPageHeader>

    <p v-if="roleChecked && !isAdmin" class="pin-tip">
      回收站只对管理员开放（my_role() 返回 {{ role ?? 'member' }}）：请先完成二级 PIN 验证再使用本页。
    </p>
    <p v-if="loadErr" class="text-sm mb-4" style="color: #be123c">{{ loadErr }}</p>

    <div class="art-card p-5 mb-4">
      <div class="flex items-center gap-2 flex-wrap mb-4">
        <ElSelect v-model="kindFilter" placeholder="按类型筛选" clearable style="width: 160px" @change="() => void loadItems()">
          <ElOption label="全部类型" value="" />
          <ElOption label="动态" value="post" />
          <ElOption label="表白" value="confession" />
          <ElOption label="公告" value="announcement" />
          <ElOption label="照片" value="photo" />
        </ElSelect>
        <ElSelect v-model="statusFilter" placeholder="按状态筛选" clearable style="width: 160px" @change="() => void loadItems()">
          <ElOption label="全部状态" value="" />
          <ElOption label="回收站中" value="trashed" />
          <ElOption label="已恢复" value="restored" />
          <ElOption label="已彻底删除" value="purged" />
        </ElSelect>
        <ElButton size="small" :loading="loading" @click="() => void loadItems()">筛选</ElButton>
        <div class="ml-auto">
          <ElButton
            type="danger"
            plain
            size="small"
            :loading="bulkPurging"
            :disabled="!isSuperAdmin || selected.length === 0"
            @click="() => void bulkPurge()"
          >
            批量清空（{{ selected.length }} 项）
          </ElButton>
        </div>
      </div>

      <p v-if="loading && items.length === 0" class="text-sm text-g-500">正在读取回收站…</p>
      <ElTable
        v-else
        :data="items"
        style="width: 100%"
        empty-text="回收站是空的（删除的动态、表白、公告与照片会在这里出现，保留 30 天）。"
        @selection-change="(rows: TrashItemRow[]) => (selected = rows)">
        <ElTableColumn type="selection" width="50" />
        <ElTableColumn label="类型" width="90">
          <template #default="{ row }">{{ trashKindNameZh(row.kind) }}</template>
        </ElTableColumn>
        <ElTableColumn label="内容" min-width="220">
          <template #default="{ row }">
            <div class="text-sm">{{ row.preview || '（无内容预览）' }}</div>
            <div class="text-xs text-g-500 mt-1">原表 {{ row.original_table }} · 原记录 {{ row.original_id }} · #{{ row.id }}</div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="删除人" width="130">
          <template #default="{ row }">{{ row.deleted_by ?? '—' }}</template>
        </ElTableColumn>
        <ElTableColumn label="删除时间" width="150">
          <template #default="{ row }">{{ formatShanghai(row.deleted_at) }}</template>
        </ElTableColumn>
        <ElTableColumn label="超期倒计时" width="130">
          <template #default="{ row }">
            <span v-if="row.status === 'trashed' && row.expires_at">
              {{ trashDaysLeft(row.expires_at) }} 天后彻底删除
            </span>
            <span v-else>—</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag v-if="row.status === 'trashed'" size="small" type="info">回收站中</ElTag>
            <ElTag v-else-if="row.status === 'restored'" size="small" type="success">已恢复</ElTag>
            <ElTag v-else size="small" type="danger">已彻底删除</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="180">
          <template #default="{ row }">
            <ElButton
              v-if="row.status === 'trashed'"
              size="small"
              :disabled="!canRestore(row)"
              :loading="restoringId === row.id"
              @click="() => void restoreRow(row)"
            >
              恢复
            </ElButton>
            <ElButton
              v-if="row.status === 'trashed'"
              size="small"
              type="danger"
              :disabled="!isSuperAdmin"
              :loading="purgingId === row.id"
              @click="() => void purgeRow(row)"
            >
              彻底删除
            </ElButton>
            <span v-if="row.status !== 'trashed'" class="text-xs text-g-500">—</span>
          </template>
        </ElTableColumn>
      </ElTable>

      <div class="flex items-center gap-3 mt-4">
        <ElPagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="() => void loadItems()"
        />
        <span class="text-xs text-g-500">共 {{ total }} 条</span>
      </div>
      <p class="text-xs text-g-500 mt-3">
        列表调 admin_list_trash_items（admin / 超管，按类型与状态筛选，分页 50 条）。
        恢复调 restore_trash_item（只许删除本人或超管；关联数据没了恢复失败并提示原因）；
        彻底删除与批量清空调 admin_purge_trash_item / admin_purge_trash_items（只许超管）。
        超过 30 天的由每日定时任务自动清理（清理前快照先备份到工作区）。
      </p>
    </div>

    <p class="text-xs text-g-500">
      规则来源：Directus/directus（自 v12.0.0 起 MSCL-1.0-GPL，实查与清单一致），
      修订快照模型（每次内容变动记一条快照，删改可按快照恢复）照抄上游，
      已由后端移植成 SQL + Edge Function trash-cleanup，本页只调契约 RPC。
      详见 THIRD_PARTY_NOTICES.md 与 docs/recycle-bin-admin.md。
    </p>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { supabase } from '@/utils/supabase'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import {
    adminListTrashItems,
    adminPurgeTrashItem,
    adminPurgeTrashItems,
    restoreTrashItem,
    trashDaysLeft,
    trashKindNameZh,
    type TrashItemRow
  } from '@/utils/recycleBin'

  /**
   * 回收站（工单 #55 第 16 批，wo55-547~555）管理后台「回收站」页，
   * 归「内容管理」分组（内容管理之后，与动态 / 表白 / 公告同组）。
   * 只调契约 RPC：admin_list_trash_items / restore_trash_item /
   * admin_purge_trash_item / admin_purge_trash_items。
   * 权限走 my_role()：列表 admin / 超管；恢复只许删除本人或超管
   * （554，前端按当前用户 id 比对 deleted_by 置灰，后端再校验一次）；
   * 彻底删除与批量清空只许超管。未完成二级 PIN 的管理员返回 member，
   * 入口置灰并说明原因。
   */

  const refreshing = ref(false)
  const loadErr = ref('')

  // ---------- 角色 ----------
  const role = ref<string | null>(null)
  const roleChecked = ref(false)
  const isAdmin = computed(() => role.value === 'admin' || role.value === 'super_admin')
  const isSuperAdmin = computed(() => role.value === 'super_admin')

  // 当前用户 id（恢复按钮“本人”判断用；取不到时恢复按钮一律置灰，超管除外）。
  const myId = ref<string | null>(null)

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

  // ---------- 列表 ----------
  const items = ref<TrashItemRow[]>([])
  const total = ref(0)
  const page = ref(1)
  const pageSize = 50
  const kindFilter = ref('')
  const statusFilter = ref('')
  const loading = ref(false)
  const selected = ref<TrashItemRow[]>([])

  /** 554：恢复按钮置灰逻辑——本人（deleted_by === 当前用户 id）或超管才能恢复。 */
  function canRestore(row: TrashItemRow): boolean {
    if (isSuperAdmin.value) return true
    return !!myId.value && row.deleted_by === myId.value
  }

  async function loadItems(): Promise<void> {
    if (!isAdmin.value) {
      items.value = []
      total.value = 0
      return
    }
    loading.value = true
    const res = await adminListTrashItems(
      kindFilter.value || null,
      statusFilter.value || null,
      pageSize,
      (page.value - 1) * pageSize
    )
    loading.value = false
    if (res.error) {
      loadErr.value = `回收站列表读取失败：${res.error}`
      items.value = []
      total.value = 0
      return
    }
    items.value = res.data?.rows ?? []
    total.value = res.data?.total ?? items.value.length
    selected.value = []
  }

  // ---------- 恢复 / 彻底删除 / 批量清空 ----------
  const restoringId = ref<number | null>(null)
  const purgingId = ref<number | null>(null)
  const bulkPurging = ref(false)

  async function restoreRow(row: TrashItemRow): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `恢复「${trashKindNameZh(row.kind)}」这条内容？原行会恢复回原表，评论 / 点赞 / 附件一并回来。`,
        '确认恢复',
        { confirmButtonText: '确认恢复', cancelButtonText: '取消', type: 'info' }
      )
    } catch {
      return
    }
    restoringId.value = row.id
    const res = await restoreTrashItem(row.id)
    restoringId.value = null
    if (res.error || !res.data?.restored) {
      loadErr.value = `恢复失败：${res.error ?? '后端未确认恢复（可能关联数据没了，见提示）。'}`
      return
    }
    ElMessage.success('已恢复。')
    await loadItems()
  }

  async function purgeRow(row: TrashItemRow): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `彻底删除「${trashKindNameZh(row.kind)}」这条内容？原行与回收站记录都会被真删，无法再恢复。`,
        '确认彻底删除',
        { confirmButtonText: '确认彻底删除', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    purgingId.value = row.id
    const res = await adminPurgeTrashItem(row.id)
    purgingId.value = null
    if (res.error || !res.data?.purged) {
      loadErr.value = `彻底删除失败：${res.error ?? res.data?.reason ?? '后端未确认删除。'}`
      return
    }
    ElMessage.success('已彻底删除。')
    await loadItems()
  }

  async function bulkPurge(): Promise<void> {
    const ids = selected.value.filter((r) => r.status === 'trashed').map((r) => r.id)
    if (ids.length === 0) {
      ElMessage.error('请先勾选回收站中的内容。')
      return
    }
    try {
      await ElMessageBox.confirm(
        `批量清空选中的 ${ids.length} 项？原行与回收站记录都会被真删，无法再恢复。`,
        '确认批量清空',
        { confirmButtonText: '确认清空', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    bulkPurging.value = true
    const res = await adminPurgeTrashItems(ids)
    bulkPurging.value = false
    if (res.error) {
      loadErr.value = `批量清空失败：${res.error}`
      return
    }
    const purged = res.data?.purged ?? 0
    const skipped = res.data?.skipped ?? 0
    ElMessage.success(`批量清空完成：彻底删除 ${purged} 项${skipped > 0 ? `，跳过 ${skipped} 项（已恢复或已删除）` : ''}。`)
    await loadItems()
  }

  async function refreshAll(): Promise<void> {
    refreshing.value = true
    loadErr.value = ''
    await loadItems()
    refreshing.value = false
  }

  onMounted(async () => {
    const { data: roleData } = await supabase.rpc('my_role')
    role.value = typeof roleData === 'string' ? roleData : null
    roleChecked.value = true
    const { data: userData } = await supabase.auth.getUser()
    myId.value = userData?.user?.id ?? null
    if (!isAdmin.value) return
    await loadItems()
  })
</script>

<style scoped>
  .pin-tip {
    margin-bottom: 16px;
    padding: 12px 16px;
    border-radius: 8px;
    background: #fff7ed;
    color: #9a3412;
    font-size: 13px;
    line-height: 1.6;
  }
</style>
