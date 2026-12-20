<!-- 全局搜索组件 -->
<template>
  <div class="layout-search">
    <ElDialog
      v-model="showSearchDialog"
      width="600"
      :show-close="false"
      :lock-scroll="false"
      modal-class="search-modal"
      @close="closeSearchDialog"
    >
      <ElInput
        v-model.trim="searchVal"
        :placeholder="$t('search.placeholder')"
        @input="search"
        @blur="searchBlur"
        ref="searchInput"
        :prefix-icon="Search"
        class="h-12"
      >
        <template #suffix>
          <!-- wo55-183 清空搜索词：仅搜索词非空时显示 -->
          <div
            v-if="searchVal"
            class="mr-1.5 flex-cc c-p text-g-500"
            title="清空搜索词"
            aria-label="清空搜索词"
            @click="clearSearchVal"
          >
            <ArtSvgIcon icon="ri:close-large-fill" class="text-xs" />
          </div>
          <div
            class="h-4.5 flex-cc rounded border border-g-300 dark:!bg-g-200/50 !bg-box px-1.5 text-g-500"
          >
            <ArtSvgIcon icon="fluent:arrow-enter-left-20-filled" />
          </div>
        </template>
      </ElInput>

      <!-- wo55-145/163/184 搜索范围开关（16 类，可折叠，可记忆） -->
      <div class="mt-3">
        <div class="flex-cb">
          <div class="c-p flex-c text-sm text-g-700" @click="scopePanelOpen = !scopePanelOpen">
            <ArtSvgIcon
              icon="ri:arrow-down-s-line"
              class="mr-1 text-g-500 transition-transform"
              :class="scopePanelOpen ? 'rotate-180' : ''"
            />
            搜索范围（已启用 {{ enabledScopeCount }}/{{ SEARCH_SCOPES.length }}）
          </div>
          <div class="flex-c">
            <ElButton size="small" link type="primary" @click="enableAllScopes">全部启用</ElButton>
            <ElButton size="small" link type="primary" @click="disableAllScopes">全部禁用</ElButton>
          </div>
        </div>
        <div v-show="scopePanelOpen" class="mt-2">
          <ElCheckboxGroup
            v-model="enabledScopeKeys"
            class="flex flex-wrap"
            @change="onScopeChange"
          >
            <ElCheckbox
              v-for="scope in SEARCH_SCOPES"
              :key="scope.key"
              :label="scope.key"
              :disabled="isSuperOnlyScope(scope) && !isSuper"
            >
              {{ scope.label
              }}<span v-if="isSuperOnlyScope(scope) && !isSuper">（仅超级管理员）</span>
            </ElCheckbox>
          </ElCheckboxGroup>
          <!-- wo55-163 范围记忆提示 -->
          <p class="mt-1.5 text-xs text-g-500">范围选择已记住，下次打开仍生效。</p>
        </div>
      </div>

      <!-- wo55-373/376/377 结果视图切换、只搜最近 7 天、时间排序切换 -->
      <div v-show="searchVal.trim().length >= 1" class="mt-3">
        <div class="flex-cb">
          <ElRadioGroup v-model="viewMode" size="small" @change="onViewModeChange">
            <ElRadioButton label="all">全部</ElRadioButton>
            <ElRadioButton label="records">仅记录</ElRadioButton>
            <ElRadioButton label="actions">仅快捷动作</ElRadioButton>
          </ElRadioGroup>
          <!-- wo55-372 导出搜索结果 CSV -->
          <ElButton size="small" :disabled="!canExportResults" @click="exportResultsCsv">
            导出搜索结果 CSV
          </ElButton>
        </div>
        <div class="mt-2 flex-cb">
          <div class="flex-c">
            <!-- wo55-376 只搜最近 7 天 -->
            <ElCheckbox v-model="onlyLast7Days" @change="onOnlyLast7DaysChange">
              只搜最近 7 天
            </ElCheckbox>
            <span class="ml-1 text-xs text-g-500">仅对业务记录生效，菜单页面结果不受影响。</span>
          </div>
          <!-- wo55-377 时间排序切换 -->
          <ElButton size="small" :disabled="recordResults.length === 0" @click="toggleSortOrder">
            时间排序：{{ sortOrder === 'desc' ? '最新在前' : '最早在前' }}
          </ElButton>
        </div>
      </div>

      <ElScrollbar class="mt-5" max-height="370px" ref="searchResultScrollbar" always>
        <div class="result w-full" v-show="viewMode !== 'records' && searchResult.length">
          <div
            class="box !mt-0 c-p text-base leading-none"
            v-for="(item, index) in searchResult"
            :key="index"
          >
            <div
              class="mt-2 h-12 flex-cb rounded-custom-sm bg-g-200/80 px-4 text-sm text-g-700"
              :class="isHighlighted(index) ? 'highlighted !bg-theme/70 !text-white' : ''"
              :data-nav-idx="index"
              @click="searchGoPage(item)"
              @mouseenter="highlightOnHover(index)"
            >
              {{ formatMenuTitle(item.meta.title) }}
              <ArtSvgIcon v-show="isHighlighted(index)" icon="fluent:arrow-enter-left-20-filled" />
            </div>
          </div>
        </div>

        <!-- wo55-162 记录结果：按类型分组 + 计数（wo55-373 仅快捷动作视图时隐藏） -->
        <div v-show="viewMode !== 'actions' && searchVal.trim().length >= 2" class="mt-2">
          <p v-show="recordSearching" class="py-2 text-sm text-g-500">正在搜索…</p>
          <p
            v-show="!recordSearching && recordResults.length === 0"
            class="py-2 text-sm text-g-500"
          >
            没有找到相关记录，换个词试试。
          </p>
          <div v-show="!recordSearching && recordResults.length > 0">
            <div class="mt-1 flex flex-wrap gap-2">
              <ElTag
                effect="plain"
                class="c-p"
                :type="recordGroupFilter === null ? 'primary' : 'info'"
                @click="toggleRecordGroupFilter(null)"
              >
                全部（{{ recordResults.length }}）
              </ElTag>
              <ElTag
                v-for="group in recordGroups"
                :key="group.kind"
                effect="plain"
                class="c-p"
                :type="recordGroupFilter === group.kind ? 'primary' : 'info'"
                @click="toggleRecordGroupFilter(group.kind)"
              >
                {{ group.label }}（{{ group.count }}）
              </ElTag>
            </div>
            <div v-for="group in visibleRecordGroups" :key="group.kind" class="mt-3">
              <p class="text-xs text-g-500">{{ group.label }}（{{ group.count }}）</p>
              <div class="mt-1.5 w-full">
                <div
                  v-for="hit in group.hits"
                  :key="hit.kind + '-' + hit.id"
                  :data-nav-idx="recordNavIndex(hit)"
                  class="box mt-2 min-h-12 c-p flex-cb rounded-custom-sm bg-g-200/80 px-4 py-2"
                  :class="isRecordHighlighted(hit) ? 'highlighted !bg-theme/70 !text-white' : ''"
                  @click="goRecordHit(hit)"
                  @mouseenter="highlightRecordOnHover(hit)"
                >
                  <div class="min-w-0 flex-1">
                    <div
                      class="truncate text-sm text-g-800"
                      :class="isRecordHighlighted(hit) ? '!text-white' : ''"
                    >
                      {{ hit.label }}
                    </div>
                    <div
                      v-if="hit.description"
                      class="truncate text-xs text-g-500"
                      :class="isRecordHighlighted(hit) ? '!text-white' : ''"
                    >
                      {{ hit.description }}
                    </div>
                  </div>
                  <ArtSvgIcon
                    icon="fluent:arrow-enter-left-20-filled"
                    class="ml-2 shrink-0 text-g-500"
                    :class="isRecordHighlighted(hit) ? '!text-white' : ''"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- wo55-112/113 最近搜索（wo55-374 置顶搜索：最多 3 条，清空最近搜索不影响置顶） -->
        <div v-show="!searchVal && (recentSearches.length > 0 || pinnedSearches.length > 0)">
          <div v-if="pinnedSearches.length > 0" class="mb-2">
            <p class="text-xs text-g-500">置顶搜索（最多 3 条，点 <ArtSvgIcon icon="ri:close-line" class="pin-close-icon" /> 取消置顶）</p>
            <div class="mt-1.5 flex flex-wrap gap-2">
              <ElTag
                v-for="word in pinnedSearches"
                :key="'pin-' + word"
                effect="plain"
                type="warning"
                class="c-p"
                closable
                @click="applyRecentSearch(word)"
                @close="togglePinSearch(word)"
              >
                {{ word }}
              </ElTag>
            </div>
          </div>
          <div class="flex-cb">
            <p class="text-xs text-g-500">最近搜索</p>
            <div class="flex-c">
              <!-- wo55-371 导出搜索历史 CSV -->
              <ElButton
                size="small"
                link
                type="primary"
                :disabled="recentSearchEntries.length === 0"
                @click="exportRecentSearchesCsv"
              >
                导出搜索历史 CSV
              </ElButton>
              <ElButton size="small" link type="primary" @click="clearRecentSearches">清空</ElButton>
            </div>
          </div>
          <div class="mt-1.5 flex flex-wrap gap-2">
            <span v-for="word in recentSearches" :key="word" class="flex-c gap-1">
              <ElTag effect="plain" type="info" class="c-p" @click="applyRecentSearch(word)">
                {{ word }}
              </ElTag>
              <!-- wo55-374 置顶该词：已置顶或已满 3 条时禁用 -->
              <ElButton
                size="small"
                link
                type="primary"
                :disabled="pinnedSearches.includes(word) || (!pinnedSearches.includes(word) && pinnedSearches.length >= PINNED_SEARCHES_MAX)"
                :title="pinnedSearches.includes(word) ? '已置顶' : pinnedSearches.length >= PINNED_SEARCHES_MAX ? '置顶搜索最多 3 条' : '置顶该搜索词'"
                @click="togglePinSearch(word)"
              >
                {{ pinnedSearches.includes(word) ? '已置顶' : '置顶' }}
              </ElButton>
            </span>
          </div>
        </div>

        <div v-show="!searchVal && searchResult.length === 0 && historyResult.length > 0">
          <p class="text-xs text-g-500">{{ $t('search.historyTitle') }}</p>
          <div class="mt-1.5 w-full">
            <div
              class="box mt-2 h-12 c-p flex-cb rounded-custom-sm bg-g-200/80 px-4 text-sm text-g-800"
              v-for="(item, index) in historyResult"
              :key="index"
              :class="
                historyHIndex === index
                  ? 'highlighted !bg-theme/70 !text-white [&_.selected-icon]:!text-white'
                  : ''
              "
              @click="searchGoPage(item)"
              @mouseenter="highlightOnHoverHistory(index)"
            >
              {{ formatMenuTitle(item.meta.title) }}
              <div
                class="size-5 selected-icon select-none rounded-full text-g-500 flex-cc c-p"
                @click.stop="deleteHistory(index)"
              >
                <ArtSvgIcon icon="ri:close-large-fill" class="text-xs" />
              </div>
            </div>
          </div>
        </div>
      </ElScrollbar>

      <template #footer>
        <div class="dialog-footer box-border flex-c border-t-d pt-4.5 pb-1">
          <div class="flex-cc">
            <ArtSvgIcon icon="fluent:arrow-enter-left-20-filled" class="keyboard" />
            <span class="mr-3.5 text-xs text-g-700">{{ $t('search.selectKeydown') }}</span>
          </div>
          <div class="flex-c">
            <ArtSvgIcon icon="ri:arrow-up-wide-fill" class="keyboard" />
            <ArtSvgIcon icon="ri:arrow-down-wide-fill" class="keyboard" />
            <span class="mr-3.5 text-xs text-g-700">{{ $t('search.switchKeydown') }}</span>
          </div>
          <div class="flex-c">
            <i class="keyboard !w-8 flex-cc"><p class="text-[10px] font-medium">ESC</p></i>
            <span class="mr-3.5 text-xs text-g-700">{{ $t('search.exitKeydown') }}</span>
          </div>
        </div>
      </template>
    </ElDialog>
  </div>
</template>

<script lang="ts" setup>
  import { useUserStore } from '@/store/modules/user'
  import { AppRouteRecord } from '@/types/router'
  import { Search } from '@element-plus/icons-vue'
  import { mittBus } from '@/utils/sys'
  import { useMenuStore } from '@/store/modules/menu'
  import { formatMenuTitle } from '@/utils/router'
  import { handleMenuJump } from '@/utils/navigation'
  import { type ScrollbarInstance, ElMessage, ElMessageBox } from 'element-plus'
  import { useRouter } from 'vue-router'
  import { supabase } from '@/utils/supabase'
  // wo55-112/113/145/162/163/183/184 记录搜索：接口由 W1 的 src/utils/adminRecordSearch.ts 提供
  import {
    SEARCH_SCOPES,
    searchAdminRecords,
    sanitizeSearchKeyword,
    loadSearchScopes,
    saveSearchScopes,
    loadRecentSearchEntries,
    recordRecentSearchEntry,
    saveRecentSearchEntries,
    loadPinnedSearches,
    savePinnedSearches,
    PINNED_SEARCHES_MAX,
    downloadCsv,
    csvDateStamp
  } from '@/utils/adminRecordSearch'
  import type { RecordSearchHit, RecentSearchEntry } from '@/utils/adminRecordSearch'

  defineOptions({ name: 'ArtGlobalSearch' })

  const userStore = useUserStore()
  const { menuList } = storeToRefs(useMenuStore())
  const router = useRouter()

  const showSearchDialog = ref(false)
  const searchVal = ref('')
  const searchResult = ref<AppRouteRecord[]>([])
  const historyMaxLength = 10

  const { searchHistory: historyResult } = storeToRefs(userStore)

  const searchInput = ref<HTMLInputElement | null>(null)
  const highlightedIndex = ref(0)
  const historyHIndex = ref(0)
  const searchResultScrollbar = ref<ScrollbarInstance>()
  const isKeyboardNavigating = ref(false) // 新增状态：是否正在使用键盘导航

  // wo55-145 超管判定：照搬 reviewCenter 口径（my_role() === 'super_admin'）
  const isSuper = ref(false)
  const isSuperResolved = ref(false)
  const resolveIsSuper = async () => {
    if (isSuperResolved.value) return
    try {
      const { data: role } = await supabase.rpc('my_role')
      isSuper.value = role === 'super_admin'
      isSuperResolved.value = true
    } catch {
      // 查不到角色时按非超管处理：招聘/问答/审批/工单四类不显示也不请求
      isSuper.value = false
    }
  }

  // wo55-145 仅超级管理员可查的四类（按 W1 的 scope.key 判定）
  const SUPER_ONLY_SCOPE_KEYS = ['workOrders', 'recruit', 'quiz', 'approvals']
  const isSuperOnlyScope = (scope: { key: string; label: string }) =>
    SUPER_ONLY_SCOPE_KEYS.includes(scope.key)
  const isSuperOnlyKey = (key: string) => SUPER_ONLY_SCOPE_KEYS.includes(key)

  // wo55-145/163/184 搜索范围：启用项 key 列表，持久化走 load/saveSearchScopes
  // W1 的 load/save 用 Record<key, boolean> 存取；面板内部用启用 key 数组，边界处互转
  const scopesMapToKeys = (map: Record<string, boolean>) =>
    SEARCH_SCOPES.filter((scope) => map[scope.key]).map((scope) => scope.key)
  const scopesKeysToMap = (keys: string[]) => {
    const map: Record<string, boolean> = {}
    for (const scope of SEARCH_SCOPES) map[scope.key] = keys.includes(scope.key)
    return map
  }
  const scopePanelOpen = ref(false)
  const enabledScopeKeys = ref<string[]>(scopesMapToKeys(loadSearchScopes()))
  const effectiveEnabledKinds = computed(() =>
    enabledScopeKeys.value.filter((key) => isSuper.value || !isSuperOnlyKey(key))
  )
  const enabledScopeCount = computed(
    () =>
      SEARCH_SCOPES.filter(
        (scope) =>
          enabledScopeKeys.value.includes(scope.key) && (isSuper.value || !isSuperOnlyScope(scope))
      ).length
  )
  const refreshSearchScopes = () => {
    enabledScopeKeys.value = scopesMapToKeys(loadSearchScopes())
  }
  const persistScopes = () => {
    saveSearchScopes(scopesKeysToMap(enabledScopeKeys.value))
  }
  const onScopeChange = () => {
    persistScopes()
    if (searchVal.value.trim().length >= 2) triggerRecordSearch(true)
  }
  const enableAllScopes = () => {
    enabledScopeKeys.value = SEARCH_SCOPES.map((scope) => scope.key)
    persistScopes()
    if (searchVal.value.trim().length >= 2) triggerRecordSearch(true)
  }
  const disableAllScopes = () => {
    enabledScopeKeys.value = []
    persistScopes()
    if (searchVal.value.trim().length >= 2) triggerRecordSearch(true)
  }

  // wo55-112 最近搜索词（wo55-371：词条带搜索时间，供导出 CSV 用）
  const recentSearches = ref<string[]>([])
  const recentSearchEntries = ref<RecentSearchEntry[]>([])
  // wo55-374 置顶搜索词（最多 3 条，独立存储，清空最近搜索不影响）
  const pinnedSearches = ref<string[]>(loadPinnedSearches())
  const refreshRecentSearches = () => {
    const entries = loadRecentSearchEntries()
    recentSearchEntries.value = entries
    recentSearches.value = entries.map((entry) => entry.term)
    pinnedSearches.value = loadPinnedSearches()
  }
  // wo55-374 置顶/取消置顶搜索词：已置顶点按即取消；未置顶且已满 3 条时提示不置顶
  const togglePinSearch = (word: string) => {
    const term = word.trim()
    if (!term) return
    if (pinnedSearches.value.includes(term)) {
      pinnedSearches.value = pinnedSearches.value.filter((item) => item !== term)
      savePinnedSearches(pinnedSearches.value)
      ElMessage.success(`已取消置顶「${term}」。`)
      return
    }
    if (pinnedSearches.value.length >= PINNED_SEARCHES_MAX) {
      ElMessage.warning('置顶搜索最多 3 条，先取消一条再置顶。')
      return
    }
    pinnedSearches.value = [...pinnedSearches.value, term]
    savePinnedSearches(pinnedSearches.value)
    ElMessage.success(`已置顶搜索「${term}」。`)
  }
  const recordRecentSearch = (word: string) => {
    const keyword = word.trim()
    if (keyword.length < 2) return
    const entries = recordRecentSearchEntry(keyword)
    recentSearchEntries.value = entries
    recentSearches.value = entries.map((entry) => entry.term)
  }
  const applyRecentSearch = (word: string) => {
    searchVal.value = word
    search(word)
    triggerRecordSearch(true)
  }
  // wo55-113 一键清空最近搜索（只清查询词，不动页面历史）
  const clearRecentSearches = async () => {
    try {
      await ElMessageBox.confirm('确定要清空最近搜索吗？页面搜索历史不受影响。', '清空最近搜索', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })
    } catch {
      return
    }
    recentSearchEntries.value = []
    recentSearches.value = []
    saveRecentSearchEntries([])
  }

  // wo55-371 导出搜索历史 CSV（查询词、搜索时间；旧格式词条无时间，记为「未知」）
  const exportRecentSearchesCsv = () => {
    if (recentSearchEntries.value.length === 0) {
      ElMessage.info('暂无最近搜索可导出。')
      return
    }
    downloadCsv(
      `搜索历史-${csvDateStamp()}.csv`,
      ['查询词', '搜索时间'],
      recentSearchEntries.value.map((entry) => [
        entry.term,
        entry.searchedAt ? new Date(entry.searchedAt).toLocaleString() : '未知'
      ])
    )
    ElMessage.success(`已导出 ${recentSearchEntries.value.length} 条最近搜索为 CSV。`)
  }

  // wo55-162 记录结果：防抖搜索 + 按类型分组
  const RECORD_SEARCH_DEBOUNCE_MS = 260
  const RECORD_SEARCH_MIN_LENGTH = 2
  const RECORD_SEARCH_LIMIT_PER_KIND = 4
  const recordResults = ref<RecordSearchHit[]>([])
  const recordSearching = ref(false)
  const recordGroupFilter = ref<string | null>(null)
  const lastRecordKeyword = ref('')
  let recordSearchTimer: ReturnType<typeof setTimeout> | undefined
  let recordSearchSeq = 0

  const cancelRecordSearch = () => {
    if (recordSearchTimer !== undefined) {
      clearTimeout(recordSearchTimer)
      recordSearchTimer = undefined
    }
    recordSearching.value = false
  }

  const runRecordSearch = async (keyword: string) => {
    if (keyword.trim().length < RECORD_SEARCH_MIN_LENGTH) {
      recordResults.value = []
      recordSearching.value = false
      return
    }
    const enabledKinds = effectiveEnabledKinds.value
    if (enabledKinds.length === 0) {
      recordResults.value = []
      recordSearching.value = false
      return
    }
    // 换搜索词时分组过滤自动恢复全部
    if (keyword !== lastRecordKeyword.value) {
      lastRecordKeyword.value = keyword
      recordGroupFilter.value = null
    }
    const seq = ++recordSearchSeq
    recordSearching.value = true
    try {
      const hits = await searchAdminRecords(keyword, enabledKinds, isSuper.value, {
        limitPerKind: RECORD_SEARCH_LIMIT_PER_KIND,
        // wo55-376 只搜最近 7 天（关闭时不传，不过滤）
        recentDays: onlyLast7Days.value ? 7 : undefined
      })
      if (seq !== recordSearchSeq) return
      recordResults.value = hits
    } catch {
      // 失败时该次结果置空、不弹错、不影响菜单搜索
      if (seq === recordSearchSeq) recordResults.value = []
    } finally {
      if (seq === recordSearchSeq) recordSearching.value = false
    }
  }

  const triggerRecordSearch = (immediate = false) => {
    cancelRecordSearch()
    const keyword = sanitizeSearchKeyword(searchVal.value)
    if (keyword.trim().length < RECORD_SEARCH_MIN_LENGTH) {
      recordResults.value = []
      return
    }
    if (immediate) {
      void runRecordSearch(keyword)
      return
    }
    // 防抖等待期间也显示「正在搜索…」，避免「没有找到相关记录」先闪一下
    recordSearching.value = true
    recordSearchTimer = setTimeout(() => {
      void runRecordSearch(keyword)
    }, RECORD_SEARCH_DEBOUNCE_MS)
  }

  // wo55-373 结果视图切换：菜单/页面结果即「快捷动作」，11 类业务记录即「记录」
  type ResultViewMode = 'all' | 'records' | 'actions'
  const viewMode = ref<ResultViewMode>('all')
  const onViewModeChange = () => {
    highlightedIndex.value = 0
  }
  // wo55-376 只搜最近 7 天（仅对业务记录生效，菜单页面结果不受影响）
  const onlyLast7Days = ref(false)
  const onOnlyLast7DaysChange = () => {
    if (searchVal.value.trim().length >= 2) triggerRecordSearch(true)
  }
  // wo55-377 记录结果时间排序（默认最新在前，与现有每类倒序一致）
  const sortOrder = ref<'desc' | 'asc'>('desc')
  const toggleSortOrder = () => {
    sortOrder.value = sortOrder.value === 'desc' ? 'asc' : 'desc'
  }

  const recordGroups = computed(() => {
    const order = new Map<string, number>(SEARCH_SCOPES.map((scope, index) => [scope.key, index]))
    const grouped = new Map<string, RecordSearchHit[]>()
    recordResults.value.forEach((hit) => {
      const list = grouped.get(hit.kind) ?? []
      list.push(hit)
      grouped.set(hit.kind, list)
    })
    return [...grouped.entries()]
      .map(([kind, hits]) => ({
        kind,
        label: SEARCH_SCOPES.find((scope) => scope.key === kind)?.label ?? hits[0]?.group ?? kind,
        count: hits.length,
        // wo55-377：组内按 created_at 重排；无时间的排最后
        hits: sortHitsByTime(hits)
      }))
      .sort((a, b) => (order.get(a.kind) ?? 999) - (order.get(b.kind) ?? 999))
  })
  // wo55-377：组内按时间重排（desc 默认最新在前，与现有倒序一致）
  const sortHitsByTime = (hits: RecordSearchHit[]) => {
    const timeOf = (hit: RecordSearchHit) => {
      const t = hit.createdAt ? Date.parse(hit.createdAt) : NaN
      return Number.isNaN(t) ? null : t
    }
    return [...hits].sort((a, b) => {
      const ta = timeOf(a)
      const tb = timeOf(b)
      if (ta === null && tb === null) return 0
      if (ta === null) return 1
      if (tb === null) return -1
      return sortOrder.value === 'desc' ? tb - ta : ta - tb
    })
  }
  const visibleRecordGroups = computed(() =>
    recordGroupFilter.value
      ? recordGroups.value.filter((group) => group.kind === recordGroupFilter.value)
      : recordGroups.value
  )
  const toggleRecordGroupFilter = (kind: string | null) => {
    recordGroupFilter.value = recordGroupFilter.value === kind ? null : kind
  }

  // wo55-373 键盘导航只在可见结果里走：菜单结果（快捷动作）在前、记录结果在后
  interface NavItem {
    type: 'menu' | 'record'
    menu?: AppRouteRecord
    hit?: RecordSearchHit
  }
  const visibleRecordHits = computed(() =>
    visibleRecordGroups.value.flatMap((group) => group.hits)
  )
  const navItems = computed<NavItem[]>(() => {
    if (!searchVal.value.trim()) return []
    const items: NavItem[] = []
    if (viewMode.value !== 'records') {
      searchResult.value.forEach((item) => items.push({ type: 'menu', menu: item }))
    }
    if (viewMode.value !== 'actions') {
      visibleRecordHits.value.forEach((hit) => items.push({ type: 'record', hit }))
    }
    return items
  })
  // 结果集变化后高亮下标越界时回到 0
  watch(navItems, () => {
    if (highlightedIndex.value >= navItems.value.length) highlightedIndex.value = 0
  })
  const recordNavIndex = (hit: RecordSearchHit) =>
    navItems.value.findIndex(
      (item) => item.type === 'record' && item.hit?.id === hit.id && item.hit?.kind === hit.kind
    )
  const isRecordHighlighted = (hit: RecordSearchHit) => {
    const current = navItems.value[highlightedIndex.value]
    return current?.type === 'record' && current.hit?.id === hit.id && current.hit?.kind === hit.kind
  }
  const highlightRecordOnHover = (hit: RecordSearchHit) => {
    if (isKeyboardNavigating.value || !searchVal.value) return
    const index = recordNavIndex(hit)
    if (index >= 0) highlightedIndex.value = index
  }

  // wo55-372 导出搜索结果 CSV：当前关键词下已搜到的全部结果
  //（菜单快捷动作 + 业务记录，不受视图切换与分组过滤影响，按当前显示顺序导出）
  const canExportResults = computed(
    () => searchResult.value.length > 0 || recordResults.value.length > 0
  )
  const formatHitTime = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString() : '未知'
  const exportResultsCsv = () => {
    if (!canExportResults.value) {
      ElMessage.info('当前没有可导出的搜索结果。')
      return
    }
    const rows: string[][] = []
    searchResult.value.forEach((item) => {
      rows.push([
        '快捷动作',
        formatMenuTitle(item.meta.title),
        '',
        '—',
        item.path || String(item.meta.link || '')
      ])
    })
    recordGroups.value.forEach((group) => {
      group.hits.forEach((hit) => {
        rows.push([
          hit.group,
          hit.label,
          hit.description || '',
          formatHitTime(hit.createdAt),
          hit.kind === 'members' && hit.memberQuery
            ? `${hit.tabRoute}?q=${hit.memberQuery}`
            : hit.tabRoute
        ])
      })
    })
    downloadCsv(`搜索结果-${csvDateStamp()}.csv`, ['类型', '标题', '摘要', '时间', '跳转目标'], rows)
    ElMessage.success(`已导出 ${rows.length} 条搜索结果为 CSV。`)
  }

  // wo55-162/112 记录结果点击：跳页（成员类带 ?q=），同时记下当前搜索词
  const goRecordHit = (hit: RecordSearchHit) => {
    recordRecentSearch(searchVal.value)
    showSearchDialog.value = false
    searchVal.value = ''
    recordResults.value = []
    recordGroupFilter.value = null
    if (hit.kind === 'members' && hit.memberQuery) {
      router.push({ path: hit.tabRoute, query: { q: hit.memberQuery } })
    } else {
      router.push(hit.tabRoute)
    }
  }

  // wo55-183 清空搜索词：清空搜索词、清空记录结果、分组过滤恢复全部
  const clearSearchVal = () => {
    searchVal.value = ''
    searchResult.value = []
    cancelRecordSearch()
    recordResults.value = []
    recordGroupFilter.value = null
    highlightedIndex.value = 0
    focusInput()
  }

  // 生命周期钩子
  onMounted(() => {
    mittBus.on('openSearchDialog', openSearchDialog)
    document.addEventListener('keydown', handleKeydown)
    refreshRecentSearches()
    refreshSearchScopes()
    void resolveIsSuper()
  })

  onUnmounted(() => {
    document.removeEventListener('keydown', handleKeydown)
  })

  // 对话框打开时刷新最近搜索 / 范围 / 角色（覆盖 Ctrl+K 与 mittBus 两路入口）
  watch(showSearchDialog, (open) => {
    if (!open) return
    refreshRecentSearches()
    refreshSearchScopes()
    void resolveIsSuper()
  })

  // 键盘快捷键处理
  const handleKeydown = (event: KeyboardEvent) => {
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0
    const isCommandKey = isMac ? event.metaKey : event.ctrlKey

    if (isCommandKey && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      showSearchDialog.value = true
      focusInput()
    }

    // 当搜索对话框打开时，处理方向键和回车键
    if (showSearchDialog.value) {
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        highlightPrevious()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        highlightNext()
      } else if (event.key === 'Enter') {
        event.preventDefault()
        // wo55-112 回车执行搜索时记入最近搜索（仍优先选中高亮的菜单结果）
        recordRecentSearch(searchVal.value)
        selectHighlighted()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        showSearchDialog.value = false
      }
    }
  }

  const focusInput = () => {
    setTimeout(() => {
      searchInput.value?.focus()
    }, 100)
  }

  // 搜索逻辑
  const search = (val: string) => {
    if (val) {
      searchResult.value = flattenAndFilterMenuItems(menuList.value, val)
    } else {
      searchResult.value = []
    }
    // wo55-162 菜单搜索保持同步立即执行；记录搜索走 260ms 防抖
    triggerRecordSearch()
  }

  const flattenAndFilterMenuItems = (items: AppRouteRecord[], val: string): AppRouteRecord[] => {
    const lowerVal = val.toLowerCase()
    const result: AppRouteRecord[] = []

    const flattenAndMatch = (item: AppRouteRecord) => {
      if (item.meta?.isHide) return

      const lowerItemTitle = formatMenuTitle(item.meta.title).toLowerCase()

      if (item.children && item.children.length > 0) {
        item.children.forEach(flattenAndMatch)
        return
      }

      if (
        lowerItemTitle.includes(lowerVal) &&
        ((item.path && item.path.trim()) || item.meta.link || item.meta.isIframe)
      ) {
        result.push({ ...item, children: undefined })
      }
    }

    items.forEach(flattenAndMatch)
    return result
  }

  // 高亮控制并实现滚动条跟随
  const highlightPrevious = () => {
    isKeyboardNavigating.value = true
    if (searchVal.value) {
      // wo55-373：只在当前视图可见的结果里导航
      if (navItems.value.length) {
        highlightedIndex.value =
          (highlightedIndex.value - 1 + navItems.value.length) % navItems.value.length
        scrollToHighlightedItem()
      }
    } else {
      historyHIndex.value =
        (historyHIndex.value - 1 + historyResult.value.length) % historyResult.value.length
      scrollToHighlightedHistoryItem()
    }
    // 延迟重置键盘导航状态，防止立即被 hover 覆盖
    setTimeout(() => {
      isKeyboardNavigating.value = false
    }, 100)
  }

  const highlightNext = () => {
    isKeyboardNavigating.value = true
    if (searchVal.value) {
      // wo55-373：只在当前视图可见的结果里导航
      if (navItems.value.length) {
        highlightedIndex.value = (highlightedIndex.value + 1) % navItems.value.length
        scrollToHighlightedItem()
      }
    } else {
      historyHIndex.value = (historyHIndex.value + 1) % historyResult.value.length
      scrollToHighlightedHistoryItem()
    }
    setTimeout(() => {
      isKeyboardNavigating.value = false
    }, 100)
  }

  const scrollToHighlightedItem = () => {
    nextTick(() => {
      if (!searchResultScrollbar.value || !navItems.value.length) return

      const scrollWrapper = searchResultScrollbar.value.wrapRef
      if (!scrollWrapper) return

      // wo55-373：菜单行与记录行都带 data-nav-idx，按统一导航下标定位
      const highlightedElement = scrollWrapper.querySelector(
        `[data-nav-idx="${highlightedIndex.value}"]`
      ) as HTMLElement | null
      if (!highlightedElement) return

      const itemHeight = highlightedElement.offsetHeight
      const scrollTop = scrollWrapper.scrollTop
      const containerHeight = scrollWrapper.clientHeight
      const itemTop = highlightedElement.offsetTop
      const itemBottom = itemTop + itemHeight

      if (itemTop < scrollTop) {
        searchResultScrollbar.value.setScrollTop(itemTop)
      } else if (itemBottom > scrollTop + containerHeight) {
        searchResultScrollbar.value.setScrollTop(itemBottom - containerHeight)
      }
    })
  }

  const scrollToHighlightedHistoryItem = () => {
    nextTick(() => {
      if (!searchResultScrollbar.value || !historyResult.value.length) return

      const scrollWrapper = searchResultScrollbar.value.wrapRef
      if (!scrollWrapper) return

      const historyItems = scrollWrapper.querySelectorAll('.history-result .box')
      if (!historyItems[historyHIndex.value]) return

      const highlightedElement = historyItems[historyHIndex.value] as HTMLElement
      const itemHeight = highlightedElement.offsetHeight
      const scrollTop = scrollWrapper.scrollTop
      const containerHeight = scrollWrapper.clientHeight
      const itemTop = highlightedElement.offsetTop
      const itemBottom = itemTop + itemHeight

      if (itemTop < scrollTop) {
        searchResultScrollbar.value.setScrollTop(itemTop)
      } else if (itemBottom > scrollTop + containerHeight) {
        searchResultScrollbar.value.setScrollTop(itemBottom - containerHeight)
      }
    })
  }

  const selectHighlighted = () => {
    // wo55-373：回车选中当前导航项（菜单快捷动作或业务记录）
    if (searchVal.value && navItems.value.length) {
      const current = navItems.value[highlightedIndex.value]
      if (!current) return
      if (current.type === 'menu' && current.menu) searchGoPage(current.menu)
      else if (current.type === 'record' && current.hit) goRecordHit(current.hit)
    } else if (!searchVal.value && historyResult.value.length) {
      searchGoPage(historyResult.value[historyHIndex.value])
    }
  }

  const isHighlighted = (index: number) => {
    return highlightedIndex.value === index
  }

  const searchBlur = () => {
    highlightedIndex.value = 0
  }

  const searchGoPage = (item: AppRouteRecord) => {
    showSearchDialog.value = false
    addHistory(item)
    handleMenuJump(item)
    searchVal.value = ''
    searchResult.value = []
  }

  // 历史记录管理
  const updateHistory = () => {
    if (Array.isArray(historyResult.value)) {
      userStore.setSearchHistory(historyResult.value)
    }
  }

  const addHistory = (item: AppRouteRecord) => {
    const itemKey = item.path || String(item.meta.link || '')
    const hasItemIndex = historyResult.value.findIndex(
      (historyItem: AppRouteRecord) =>
        (historyItem.path || String(historyItem.meta.link || '')) === itemKey
    )

    if (hasItemIndex !== -1) {
      historyResult.value.splice(hasItemIndex, 1)
    } else if (historyResult.value.length >= historyMaxLength) {
      historyResult.value.pop()
    }

    const cleanedItem = { ...item }
    delete cleanedItem.children
    delete cleanedItem.meta.authList
    historyResult.value.unshift(cleanedItem)
    updateHistory()
  }

  const deleteHistory = (index: number) => {
    historyResult.value.splice(index, 1)
    updateHistory()
  }

  // 对话框控制
  const openSearchDialog = () => {
    showSearchDialog.value = true
    focusInput()
  }

  const closeSearchDialog = () => {
    searchVal.value = ''
    searchResult.value = []
    highlightedIndex.value = 0
    historyHIndex.value = 0
    // wo55-162/183 关对话框时一并清掉记录搜索状态
    cancelRecordSearch()
    recordResults.value = []
    recordGroupFilter.value = null
    lastRecordKeyword.value = ''
    // wo55-373 关对话框时视图恢复「全部」
    viewMode.value = 'all'
  }

  // 修改 hover 高亮逻辑，只有在非键盘导航时才生效
  const highlightOnHover = (index: number) => {
    if (!isKeyboardNavigating.value && searchVal.value) {
      highlightedIndex.value = index
    }
  }

  const highlightOnHoverHistory = (index: number) => {
    if (!isKeyboardNavigating.value && !searchVal.value) {
      historyHIndex.value = index
    }
  }
</script>
<style lang="scss" scoped>
  .layout-search {
    :deep(.search-modal) {
      background-color: rgb(0 0 0 / 20%);
    }

    :deep(.el-dialog__body) {
      padding: 5px 0 0 !important;
    }

    :deep(.el-dialog__header) {
      padding: 0;
    }

    .el-input {
      :deep(.el-input__wrapper) {
        background-color: var(--art-gray-200);
        border: 1px solid var(--default-border-dashed);
        border-radius: calc(var(--custom-radius) / 2 + 2px) !important;
        box-shadow: none;
      }

      :deep(.el-input__inner) {
        color: var(--art-gray-800) !important;
      }
    }
  }

  .dark .layout-search {
    .el-input {
      :deep(.el-input__wrapper) {
        background-color: #333;
        border: 1px solid #4c4d50;
      }
    }

    :deep(.search-modal) {
      background-color: rgb(23 23 26 / 60%);
      backdrop-filter: none;
    }

    :deep(.el-dialog) {
      background-color: #252526;
    }
  }
</style>

<style scoped>
  @reference '@styles/core/tailwind.css';

  .keyboard {
    @apply mr-2 
    box-border
    h-5 
    w-5.5
    rounded
    border 
    border-g-400 
    px-1 
    text-g-500
    shadow-[0_2px_0_var(--default-border-dashed)] 
    last-of-type:mr-1.5;
  }

  .pin-close-icon {
    vertical-align: -2px;
  }
</style>
