<template>
  <div class="pager-wrap">
    <p v-if="total === 0" class="empty-text">{{ emptyText }}</p>
    <ElPagination
      v-else
      :current-page="page"
      :page-size="pageSize"
      :total="total"
      layout="prev, pager, next, total"
      small
      @current-change="$emit('change', $event)"
    />
  </div>
</template>

<script setup lang="ts">
  defineProps<{
    total: number
    page: number
    pageSize: number
    emptyText?: string
  }>()
  defineEmits<{ (e: 'change', page: number): void }>()
</script>

<style scoped>
  .pager-wrap {
    display: flex;
    justify-content: center;
    margin-top: 14px;
  }

  .empty-text {
    font-size: 13px;
    color: var(--el-text-color-secondary);
    text-align: center;
    padding: 18px 0 6px;
  }
</style>
