<template>
  <div class="admin-cardsadmin-page">
    <div class="art-card deai-card p-4">
      <div class="flex-cb mb-4">
        <div>
          <h3 class="text-base font-bold">圣诞贺卡后台</h3>
          <p class="text-xs text-g-500 mt-1">
            圣诞贺卡站的独立后台：查看信件、打开记录与点击统计。内容在贺卡站后台里，本页只做入口，不在这里渲染。
          </p>
          <p class="text-xs text-g-500 mt-1">
            入口地址：cards.qianzhi.pw/admin（新窗口打开）
          </p>
        </div>
        <ElTag type="warning">仅超管可见</ElTag>
      </div>

      <div class="entry-url">
        <span class="entry-url-label">入口地址</span>
        <span class="entry-url-value">{{ CARDS_ADMIN_URL }}</span>
      </div>

      <div class="row-actions">
        <ElButton type="primary" @click="openExternal">在新窗口打开贺卡后台</ElButton>
        <ElButton @click="copyUrl">{{ copied ? '已复制' : '复制入口地址' }}</ElButton>
      </div>

      <p class="text-xs text-g-500 entry-note">
        本页不调用贺卡站接口、不展示任何贺卡数据；信件、打开记录与点击统计请在贺卡站后台里查看。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ElMessage } from 'element-plus'

  /**
   * 圣诞贺卡后台（仅超管）：外部入口页，不渲染内容。
   * 口径与旧站 AdminCardsEntry.tsx 一致（live main 85c99c8 实查）：
   * 外链 https://cards.qianzhi.pw/admin（ADMIN_EXTERNAL_LINKS.cardsAdmin），
   * TABS_ALL 第三列 true（仅超管），分组「内容与活动」。
   * 本页不调贺卡站接口、不编造贺卡数据。
   */

  const CARDS_ADMIN_URL = 'https://cards.qianzhi.pw/admin'

  const copied = ref(false)

  function openExternal(): void {
    window.open(CARDS_ADMIN_URL, '_blank', 'noopener,noreferrer')
  }

  async function copyUrl(): Promise<void> {
    try {
      await navigator.clipboard.writeText(CARDS_ADMIN_URL)
      copied.value = true
      ElMessage.success('入口地址已复制')
      window.setTimeout(() => {
        copied.value = false
      }, 2000)
    } catch {
      ElMessage.error('复制失败，请手动复制上面的地址')
    }
  }
</script>

<style scoped>
  .entry-url {
    display: flex;
    align-items: center;
    gap: var(--deai-space-1);
    flex-wrap: wrap;
    padding: var(--deai-space-2) var(--deai-space-2);
    border-radius: 12px;
    background: var(--el-fill-color-light);
    box-sizing: border-box;
  }

  .entry-url-label {
    font-size: 13px;
    font-weight: 700;
    color: var(--el-text-color-secondary);
    flex-shrink: 0;
  }

  .entry-url-value {
    font-size: 13.5px;
    overflow-wrap: anywhere;
  }

  .row-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: var(--deai-space-2);
  }

  .entry-note {
    margin: var(--deai-space-2) 0 0;
    line-height: 1.7;
  }
</style>
