<!-- 顶部快速入口面板 -->
<template>
  <ElPopover
    ref="popoverRef"
    :width="700"
    :offset="0"
    :show-arrow="false"
    trigger="hover"
    placement="bottom-start"
    popper-class="fast-enter-popover"
    :popper-style="{
      border: '1px solid var(--default-border)',
      borderRadius: 'calc(var(--custom-radius) / 2 + 4px)'
    }"
  >
    <template #reference>
      <div class="flex-c gap-2">
        <slot />
      </div>
    </template>

    <div class="grid grid-cols-[2fr_0.8fr]">
      <div>
        <div class="grid grid-cols-2 gap-1.5">
          <!-- 应用列表 -->
          <div
            v-for="application in enabledApplications"
            :key="application.name"
            class="mr-3 c-p flex-c gap-3 rounded-lg p-2 hover:bg-g-200/70 dark:hover:bg-g-200/90 hover:[&_.app-icon]:!bg-transparent"
            @click="handleApplicationClick(application)"
          >
            <div class="app-icon size-12 flex-cc rounded-lg bg-g-200/80 dark:bg-g-300/30">
              <ArtSvgIcon
                class="text-xl"
                :icon="application.icon"
                :style="{ color: application.iconColor }"
              />
            </div>
            <div>
              <h3 class="m-0 text-sm font-medium text-g-800">{{ application.name }}</h3>
              <p class="mt-1 text-xs text-g-600">{{ application.description }}</p>
            </div>
          </div>
        </div>
      </div>

      <div class="border-l-d pl-6 pt-2">
        <h3 class="mb-2.5 text-base font-medium text-g-800">快速链接</h3>
        <ul>
          <li
            v-for="quickLink in enabledQuickLinks"
            :key="quickLink.name"
            class="c-p py-2 hover:[&_span]:text-theme"
            @click="handleQuickLinkClick(quickLink)"
          >
            <span class="text-g-600 no-underline">{{ quickLink.name }}</span>
          </li>
        </ul>
      </div>
    </div>

    <!-- wo55-375 最近打开的页签：本机 localStorage（键 qz-recent-tabs），上限 8 条 -->
    <div class="mt-3 border-t pt-3" style="border-top-color: var(--default-border)">
      <div class="flex-cb mb-1">
        <h3 class="m-0 text-base font-medium text-g-800">最近打开</h3>
        <ElButton v-if="recentTabs.length > 0" size="small" link @click="clearRecentTabs">清空最近打开</ElButton>
      </div>
      <p v-if="recentTabs.length === 0" class="m-0 text-xs text-g-500">暂无最近打开的页签，在后台里打开页签后这里会列出最近 8 个。</p>
      <ul v-else class="m-0 list-none p-0">
        <li
          v-for="tab in recentTabs"
          :key="tab.link || tab.path"
          class="c-p flex-cb gap-3 rounded-lg px-2 py-1.5 hover:bg-g-200/70 dark:hover:bg-g-200/90"
          @click="handleRecentTabClick(tab)"
        >
          <span class="truncate text-sm text-g-700">{{ tab.title }}</span>
          <span class="shrink-0 text-xs text-g-500">{{ tab.link || tab.path }}</span>
        </li>
      </ul>
    </div>
  </ElPopover>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { useFastEnter } from '@/hooks/core/useFastEnter'
  import type { FastEnterApplication, FastEnterQuickLink } from '@/types/config'

  defineOptions({ name: 'ArtFastEnter' })

  const router = useRouter()
  const popoverRef = ref()
  const { t, te } = useI18n()

  // 使用快速入口配置
  const { enabledApplications, enabledQuickLinks } = useFastEnter()

  // wo55-375 最近打开的页签历史：本机 localStorage（键 qz-recent-tabs），上限 8 条，
  // 同一路由只留最新一条。记录口径：本组件挂在顶栏、随布局常驻（宽屏 ≥1200px 时挂载）
  // 时用 router.afterEach 监听路由变化记录（侧栏/页签/面板内跳转都记）；面板内点按
  // 应用/链接/外部链接时也直接记一条（点的是当前页、无路由跳转时也能记上）。
  // 窄屏（<1200px，含手机）时本组件不挂载，afterEach 随之注销，那段时间内的跳转
  // 不进历史；历史存在本机，回到宽屏打开面板时仍在。
  interface RecentTab {
    title: string
    path: string
    name?: string
    link?: string
  }
  const RECENT_TABS_KEY = 'qz-recent-tabs'
  const RECENT_TABS_MAX = 8
  function loadRecentTabs(): RecentTab[] {
    try {
      const raw = localStorage.getItem(RECENT_TABS_KEY)
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter(
          (x): x is RecentTab =>
            !!x && typeof x === 'object' && typeof (x as RecentTab).title === 'string' && typeof (x as RecentTab).path === 'string'
        )
        .map((x) => ({ title: x.title.slice(0, 40), path: x.path, name: x.name, link: x.link }))
        .slice(0, RECENT_TABS_MAX)
    } catch {
      return []
    }
  }
  const recentTabs = ref<RecentTab[]>(loadRecentTabs())
  function saveRecentTabs() {
    try {
      localStorage.setItem(RECENT_TABS_KEY, JSON.stringify(recentTabs.value))
    } catch {
      /* 本机存不下只影响历史，不阻断导航 */
    }
  }
  function recordRecentTab(tab: RecentTab) {
    const key = tab.link || tab.path
    if (!key) return
    recentTabs.value = [tab, ...recentTabs.value.filter((x) => (x.link || x.path) !== key)].slice(0, RECENT_TABS_MAX)
    saveRecentTabs()
  }
  function routeTitle(to: { meta?: Record<string, unknown>; name?: unknown; path: string }): string {
    const key = to.meta?.title
    if (typeof key === 'string' && key) return te(key) ? t(key) : key
    return (typeof to.name === 'string' && to.name) || to.path
  }
  function recordRoute(to: { meta?: Record<string, unknown>; name?: unknown; path: string }) {
    // 登录/403/404 等不进页签的路由不记；最新一条已是同一路由时不重复记
    // （面板内点按刚记过配置名，afterEach 不再用路由标题覆盖它）。
    if (to.meta?.isHideTab) return
    if (recentTabs.value[0] && (recentTabs.value[0].link || recentTabs.value[0].path) === to.path) return
    recordRecentTab({
      title: routeTitle(to),
      path: to.path,
      name: typeof to.name === 'string' ? to.name : undefined
    })
  }
  // 组件随顶栏挂载/卸载：挂载时注册 afterEach，卸载时注销，不留重复监听。
  let unregisterAfterEach: (() => void) | null = null
  onMounted(() => {
    recordRoute(router.currentRoute.value)
    unregisterAfterEach = router.afterEach((to) => recordRoute(to))
  })
  onUnmounted(() => {
    unregisterAfterEach?.()
    unregisterAfterEach = null
  })

  async function clearRecentTabs() {
    try {
      await ElMessageBox.confirm('确定要清空「最近打开」吗？清空后无法恢复。', '清空最近打开', {
        confirmButtonText: '确认清空',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    recentTabs.value = []
    saveRecentTabs()
    ElMessage.success('已清空最近打开。')
  }

  /**
   * 点选最近打开的页签跳转（外链新开窗口，站内按路由名/路径跳转）
   * @param tab 最近打开的页签记录
   */
  const handleRecentTabClick = (tab: RecentTab): void => {
    if (tab.link) {
      window.open(tab.link, '_blank')
    } else if (tab.name) {
      router.push({ name: tab.name })
    } else {
      router.push(tab.path)
    }
    popoverRef.value?.hide()
  }

  /**
   * 处理导航跳转
   * @param routeName 路由名称
   * @param link 外部链接
   * @param displayName 面板上显示的名称，记入最近打开
   */
  const handleNavigate = (routeName?: string, link?: string, displayName?: string): void => {
    const targetPath = routeName || link

    if (!targetPath) {
      console.warn('导航配置无效：缺少路由名称或链接')
      return
    }

    if (targetPath.startsWith('http')) {
      recordRecentTab({ title: displayName || link || targetPath, path: targetPath, link: targetPath })
      window.open(targetPath, '_blank')
    } else {
      // 面板内点按先记一条（配置名作标题）；随后 afterEach 见最新一条已是同一路由不再覆盖。
      try {
        const resolved = router.resolve({ name: targetPath })
        recordRecentTab({ title: displayName || routeTitle(resolved), path: resolved.path, name: targetPath })
      } catch {
        /* 解析失败不阻断跳转，afterEach 仍会记录 */
      }
      router.push({ name: targetPath })
    }

    popoverRef.value?.hide()
  }

  /**
   * 处理应用项点击
   * @param application 应用配置对象
   */
  const handleApplicationClick = (application: FastEnterApplication): void => {
    handleNavigate(application.routeName, application.link, application.name)
  }

  /**
   * 处理快速链接点击
   * @param quickLink 快速链接配置对象
   */
  const handleQuickLinkClick = (quickLink: FastEnterQuickLink): void => {
    handleNavigate(quickLink.routeName, quickLink.link, quickLink.name)
  }
</script>
