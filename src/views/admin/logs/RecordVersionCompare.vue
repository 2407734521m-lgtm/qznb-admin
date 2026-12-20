<template>
  <div class="version-compare">
    <div v-if="entries.length === 0" class="text-sm text-g-500">这次改动没有字段级差异可对照。</div>
    <div v-else class="compare-grid">
      <div class="compare-col">
        <div class="compare-head">改前</div>
        <div
          v-for="e in entries"
          :key="e.key"
          class="compare-cell compare-before"
        >
          <span class="compare-key">{{ fieldLabel(e.key) }}</span>
          <span class="compare-value">{{ formatDiffValue(e.key, e.before) }}</span>
        </div>
      </div>
      <div class="compare-col">
        <div class="compare-head">改后</div>
        <div
          v-for="e in entries"
          :key="e.key"
          class="compare-cell compare-after"
        >
          <span class="compare-key">{{ fieldLabel(e.key) }}</span>
          <span class="compare-value">{{ formatDiffValue(e.key, e.after) }}</span>
        </div>
      </div>
    </div>
    <div v-if="unchanged.length > 0" class="mt-2">
      <ElButton type="primary" link size="small" @click="showUnchanged = !showUnchanged">
        {{ showUnchanged ? '收起未改字段' : `未改字段 ${unchanged.length} 个（灰字）` }}
      </ElButton>
      <div v-if="showUnchanged" class="unchanged-list">
        <span v-for="k in unchanged" :key="k" class="unchanged-key">{{ fieldLabel(k) }}</span>
      </div>
    </div>
    <p v-if="version.operation === 'delete'" class="text-xs text-g-500 mt-2">
      这是一次删除：改后为空，还原会按改前快照把整行插回。
    </p>
    <p v-if="version.operation === 'restore'" class="text-xs text-g-500 mt-2">
      这是一次还原操作本身的记录：对照的是还原前后的值。
    </p>
  </div>
</template>

<script setup lang="ts">
  import {
    diffEntries,
    formatDiffValue,
    unchangedKeys,
    type RecordVersion
  } from '@/utils/recordVersions'

  /**
   * 版本对比（工单 #55 第 6 批 wo55-458）：左右两列「改前 / 改后」，
   * 按后端 diff 字段标红绿——改了的字段行改前值红底、改后值绿底；
   * 未改字段只列字段名、灰字。敏感字段打码（formatDiffValue 内处理）。
   */

  const props = defineProps<{ version: RecordVersion }>()

  // 常见字段的中文名；未收录的显示原字段名。
  const FIELD_LABELS: Record<string, string> = {
    display_name: '显示名',
    real_name: '真实姓名',
    signature: '个性签名',
    bio: '简介',
    personality: '性格',
    hobbies: '爱好',
    age: '年龄',
    title: '标题',
    body: '正文',
    content: '内容',
    is_published: '是否发布',
    published_at: '发布时间',
    capacity: '名额',
    ends_at: '结束时间',
    starts_at: '开始时间',
    username: '用户名',
    role: '角色',
    joined: '入班状态',
    intro_video_status: '视频认证',
    author_id: '作者',
    created_by: '创建人',
    is_top: '置顶',
    popup_enabled: '弹窗',
    audience: '受众'
  }

  const fieldLabel = (k: string): string => FIELD_LABELS[k] || k

  const entries = computed(() => diffEntries(props.version))
  const unchanged = computed(() => unchangedKeys(props.version))
  const showUnchanged = ref(false)
</script>

<style scoped>
  .compare-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--deai-space-2);
  }

  @media (max-width: 640px) {
    .compare-grid {
      grid-template-columns: 1fr;
    }
  }

  .compare-head {
    font-size: 13px;
    font-weight: 700;
    padding: var(--deai-space-1) var(--deai-space-1);
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  .compare-cell {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--deai-space-1) var(--deai-space-1);
    font-size: 13px;
    border-bottom: 1px solid var(--el-border-color-lighter);
    overflow-wrap: anywhere;
  }

  .compare-before {
    background: rgba(180, 35, 54, 0.06);
  }

  .compare-after {
    background: rgba(22, 163, 74, 0.07);
  }

  .compare-key {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .compare-value {
    text-align: left;
  }

  .unchanged-list {
    display: flex;
    flex-wrap: wrap;
    gap: var(--deai-space-1);
    margin-top: var(--deai-space-1);
  }

  .unchanged-key {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    border-radius: 4px;
    padding: 2px 8px;
  }
</style>
