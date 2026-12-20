<template>
  <div class="admin-changes-page">
    <AdminPageHeader title="数据变更历史" description="关键记录改动前后的快照与操作者 · 只展示 record_versions 已有的数据，可一键还原">
      <template #actions>
        <ElButton :loading="loading" @click="() => void load(0)">刷新</ElButton>
      </template>
    </AdminPageHeader>

    <div class="art-card deai-card p-4 mb-4">
      <div class="filter-row">
        <ElSelect v-model="targetFilter" size="small" style="width: 180px" @change="() => void load(0)">
          <ElOption label="全部目标表" value="all" />
          <ElOption label="成员资料" value="profiles" />
          <ElOption label="公告板" value="board_messages" />
          <ElOption label="App 公告" value="app_announcements" />
          <ElOption label="活动" value="events" />
        </ElSelect>
        <span class="text-xs text-g-500">只记录成员资料、公告板、App 公告与活动四类表的改动；成员自改资料不在此列。</span>
      </div>
      <p v-if="loadError" class="text-sm mt-4" style="color: var(--deai-danger)">读取失败：{{ loadError }}</p>
    </div>

    <div class="art-card deai-card p-4">
      <div class="table-scroll">
        <ElTable :data="versions" style="width: 100%" :empty-text="loadError ? '读取失败' : '暂无变更记录（有真实改动发生后才会产生记录）'">
          <ElTableColumn label="时间" width="170">
            <template #default="{ row }">{{ fmtTime(row.created_at) }}</template>
          </ElTableColumn>
          <ElTableColumn label="目标" width="110">
            <template #default="{ row }">{{ targetTableLabel(row.target_table) }} #{{ row.target_id }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="80">
            <template #default="{ row }">{{ operationLabel(row.operation) }}</template>
          </ElTableColumn>
          <ElTableColumn label="操作者" min-width="120">
            <template #default="{ row }">{{ row.actor_display_name || row.actor || '—' }}</template>
          </ElTableColumn>
          <ElTableColumn label="详情" min-width="120">
            <template #default="{ row }">
              <ElButton type="primary" link size="small" @click="() => toggleDetail(row)">
                {{ expandedId === row.id ? '收起对照' : '查看对照' }}
              </ElButton>
            </template>
          </ElTableColumn>
          <ElTableColumn label="还原" width="90">
            <template #default="{ row }">
              <ElButton
                v-if="row.operation === 'update' || row.operation === 'delete'"
                type="danger"
                link
                size="small"
                :loading="restoringId === row.id"
                @click="() => void restore(row)"
              >
                还原
              </ElButton>
              <span v-else class="text-xs text-g-500">—</span>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
      <div v-if="expanded" class="detail-box">
        <RecordVersionCompare :version="expanded" />
      </div>
      <div class="pagination-row">
        <ElPagination
          :current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="prev, pager, next"
          @current-change="(p: number) => void load((p - 1) * pageSize)"
        />
        <span class="text-xs text-g-500">共 {{ total.toLocaleString() }} 条</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { logAdminAction } from '@/utils/overview'
  import {
    listRecordVersions,
    restoreRecordVersion,
    targetTableLabel,
    operationLabel,
    type RecordVersion
  } from '@/utils/recordVersions'
  import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
  import RecordVersionCompare from '../logs/RecordVersionCompare.vue'

  /**
   * 数据变更历史（V2 新建独立入口，/admin/ops/changes，仅超管）。
   * 复用日志页已有的能力，不另建表、不新增后端：
   * - 列表：src/utils/recordVersions.ts 的 listRecordVersions（admin_list_record_versions）。
   * - 对比：src/views/admin/logs/RecordVersionCompare.vue（改前 / 改后对照，敏感字段打码）。
   * - 还原：restoreRecordVersion + 日志页同款二次确认 + logAdminAction('record_version_restore')。
   * 目标表只取 profiles / board_messages / app_announcements / events（后端契约）。
   */

  const pageSize = 20
  const loading = ref(false)
  const loadError = ref('')
  const versions = ref<RecordVersion[]>([])
  const total = ref(0)
  const page = ref(1)
  const targetFilter = ref('all')
  const expandedId = ref<number | null>(null)
  const expanded = ref<RecordVersion | null>(null)
  const restoringId = ref<number | null>(null)

  function fmtTime(v: string): string {
    const d = new Date(v)
    return Number.isFinite(d.getTime()) ? d.toLocaleString() : '—'
  }

  function toggleDetail(row: RecordVersion): void {
    if (expandedId.value === row.id) {
      expandedId.value = null
      expanded.value = null
    } else {
      expandedId.value = row.id
      expanded.value = row
    }
  }

  async function load(offset: number): Promise<void> {
    loading.value = true
    loadError.value = ''
    const { result, error } = await listRecordVersions({
      targetTable: targetFilter.value === 'all' ? null : targetFilter.value,
      limit: pageSize,
      offset
    })
    loading.value = false
    if (error || !result) {
      loadError.value = error || '版本记录加载失败。'
      versions.value = []
      total.value = 0
      return
    }
    versions.value = result.rows
    total.value = result.total
    page.value = Math.floor(offset / pageSize) + 1
    expandedId.value = null
    expanded.value = null
  }

  async function restore(v: RecordVersion): Promise<void> {
    try {
      await ElMessageBox.confirm(
        `确定要把「${targetTableLabel(v.target_table)} #${v.target_id}」还原到 ${fmtTime(v.created_at)} 这次改动之前吗？还原只改本次改动的字段，身份类字段不会动；还原本身也会记一版，可反悔。`,
        '还原确认',
        { confirmButtonText: '确认还原', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
    restoringId.value = v.id
    const { ok, result, error } = await restoreRecordVersion(v.id)
    restoringId.value = null
    if (!ok) {
      ElMessage.error(error || '还原失败。')
      return
    }
    ElMessage.success('已还原。')
    await logAdminAction('record_version_restore', {
      version_id: v.id,
      target_table: v.target_table,
      target_id: v.target_id,
      operation: v.operation,
      audit_id: result?.audit_id ?? null
    })
    await load((page.value - 1) * pageSize)
  }

  onMounted(() => void load(0))
</script>

<style scoped>
  .admin-changes-page {
    min-width: 0;
  }

  .filter-row {
    display: flex;
    align-items: center;
    gap: var(--deai-space-2);
    flex-wrap: wrap;
  }

  .table-scroll {
    overflow-x: auto;
  }

  .detail-box {
    margin-top: var(--deai-space-2);
    padding: var(--deai-space-2);
    border: 1px solid var(--deai-border-subtle);
    border-radius: 8px;
  }

  .pagination-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--deai-space-2);
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }
</style>
