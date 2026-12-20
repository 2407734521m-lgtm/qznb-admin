<template>
  <div class="art-card admin-page-header">
    <div class="admin-page-header-text">
      <h3 class="text-base font-bold">{{ title }}</h3>
      <p v-if="description" class="text-xs text-g-500 mt-1">{{ description }}</p>
    </div>
    <div class="admin-page-header-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 管理后台统一标题区（V2 重组新增）。
   * 标题 + 说明文字在左，主操作按钮放右侧 actions slot；所有新页共用，
   * 位置与尺寸一致。根节点在 art-card 上，不依赖 admin-*-page 类名。
   */
  defineProps<{
    title: string
    description?: string
  }>()
</script>

<style scoped>
  .admin-page-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 20px;
    margin-bottom: 16px;
  }

  .admin-page-header-text {
    min-width: 0;
  }

  .admin-page-header-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
  }

  @media (max-width: 768px) {
    .admin-page-header {
      padding: 16px;
    }
  }
</style>
