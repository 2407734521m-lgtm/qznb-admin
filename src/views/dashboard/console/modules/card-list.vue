<template>
  <ElRow :gutter="20" class="flex">
    <ElCol v-for="(item, index) in dataList" :key="index" :sm="12" :md="6" :lg="6">
      <div class="art-card relative flex flex-col justify-center h-35 px-5 mb-5 max-sm:mb-4">
        <span class="text-g-700 text-sm">{{ item.des }}</span>
        <ArtCountTo class="text-[26px] font-medium mt-2" :target="item.num" :duration="1300" />
        <div class="flex-c mt-1">
          <span class="ml-1 text-xs text-g-600">{{ item.hint }}</span>
        </div>
        <div class="absolute top-0 bottom-0 right-5 m-auto size-12.5 rounded-xl flex-cc bg-theme/10">
          <ArtSvgIcon :icon="item.icon" class="text-xl text-theme" />
        </div>
      </div>
    </ElCol>
  </ElRow>
  <p v-if="loadError" class="text-xs text-danger mb-4">核心统计读取失败，请刷新页面重试。</p>
</template>

<script setup lang="ts">
  import { loadMemberStats } from '@/utils/overview'

  interface CardDataItem {
    des: string
    icon: string
    num: number
    hint: string
  }

  /**
   * 核心统计卡片（真实数据，口径与主站 Overview.tsx 一致）：
   * 注册成员 / 社区动态 / 日常帖子 / 相册照片；副文案为近 7 天新增成员数。
   */
  const dataList = reactive<CardDataItem[]>([
    { des: '注册成员', icon: 'ri:group-line', num: 0, hint: '统计中…' },
    { des: '社区动态', icon: 'ri:pie-chart-line', num: 0, hint: '统计中…' },
    { des: '日常帖子', icon: 'ri:progress-2-line', num: 0, hint: '统计中…' },
    { des: '相册照片', icon: 'ri:image-line', num: 0, hint: '统计中…' }
  ])

  const loadError = ref(false)

  onMounted(async () => {
    try {
      const stats = await loadMemberStats()
      dataList[0].num = stats.members
      dataList[0].hint = `近 7 天新增 +${stats.new7}`
      dataList[1].num = stats.posts
      dataList[1].hint = '累计发布'
      dataList[2].num = stats.dailyPosts
      dataList[2].hint = '累计发布'
      dataList[3].num = stats.photos
      dataList[3].hint = '累计上传'
    } catch {
      loadError.value = true
      dataList.forEach((item) => (item.hint = '读取失败'))
    }
  })
</script>
