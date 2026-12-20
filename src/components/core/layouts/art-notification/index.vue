<!-- 通知组件 -->
<template>
  <div
    class="art-notification-panel art-card-sm !shadow-xl"
    :style="{
      transform: show ? 'scaleY(1)' : 'scaleY(0.9)',
      opacity: show ? 1 : 0
    }"
    v-show="visible"
    @click.stop
  >
    <div class="flex-cb px-3.5 mt-3.5">
      <span class="text-base font-medium text-g-800">{{ $t('notice.title') }}</span>
      <span class="text-xs text-g-800 px-1.5 py-1 c-p select-none rounded hover:bg-g-200" @click="markAllRead">
        {{ $t('notice.btnRead') }}
      </span>
    </div>

    <ul class="box-border flex items-end w-full h-12.5 px-3.5 border-b-d">
      <li
        v-for="(item, index) in barList"
        :key="index"
        class="h-12 leading-12 mr-5 overflow-hidden text-[13px] text-g-700 c-p select-none"
        :class="{ 'bar-active': barActiveIndex === index }"
        @click="changeBar(index)"
      >
        {{ item.name }} ({{ item.num }})
      </li>
    </ul>

    <div class="w-full h-[calc(100%-95px)]">
      <div class="h-[calc(100%-60px)] overflow-y-scroll scrollbar-thin">
        <!-- 通知 -->
        <ul v-show="barActiveIndex === 0">
          <li
            v-for="(item, index) in noticeList"
            :key="index"
            class="box-border flex-c px-3.5 py-3.5 c-p last:border-b-0 hover:bg-g-200/60"
            @click="openNotice(item)"
          >
            <div
              class="size-9 leading-9 text-center rounded-lg flex-cc"
              :class="[getNoticeStyle(item.type).iconClass]"
            >
              <ArtSvgIcon class="text-lg !bg-transparent" :icon="getNoticeStyle(item.type).icon" />
            </div>
            <div class="w-[calc(100%-45px)] ml-3.5">
              <h4 class="text-sm leading-5.5 text-g-900" :style="!item.isRead ? { fontWeight: 700 } : undefined">{{ item.title }}</h4>
              <p class="mt-1.5 text-xs text-g-500">{{ item.time }}</p>
            </div>
          </li>
        </ul>

        <!-- 消息 -->
        <ul v-show="barActiveIndex === 1">
          <li
            v-for="(item, index) in msgList"
            :key="index"
            class="box-border flex-c px-3.5 py-3.5 c-p last:border-b-0 hover:bg-g-200/60"
            @click="openNotice(item)"
          >
            <div
              class="size-9 leading-9 text-center rounded-lg flex-cc bg-success/12 text-success"
            >
              <ArtSvgIcon class="text-lg !bg-transparent" icon="ri:volume-down-line" />
            </div>
            <div class="w-[calc(100%-45px)] ml-3.5">
              <h4 class="text-xs leading-5.5" :style="!item.isRead ? { fontWeight: 700 } : undefined">{{ item.title }}</h4>
              <p class="mt-1.5 text-xs text-g-500">{{ item.time }}</p>
            </div>
          </li>
        </ul>

        <!-- 待办 -->
        <ul v-show="barActiveIndex === 2">
          <li
            v-for="(item, index) in pendingList"
            :key="index"
            class="box-border px-5 py-3.5 last:border-b-0 c-p hover:bg-g-200/60"
            @click="goPending(item)"
          >
            <h4>{{ item.title }}</h4>
            <p class="text-xs text-g-500">{{ item.time }}</p>
          </li>
        </ul>

        <!-- 空状态 -->
        <div
          v-show="currentTabIsEmpty"
          class="relative top-25 h-full text-g-500 text-center !bg-transparent"
        >
          <ArtSvgIcon icon="system-uicons:inbox" class="text-5xl" />
          <p class="mt-3.5 text-xs !bg-transparent"
            >{{ $t('notice.text[0]') }}{{ barList[barActiveIndex].name }}</p
          >
        </div>
      </div>

      <div class="relative box-border w-full px-3.5">
        <ElButton class="w-full mt-3" @click="handleViewAll" v-ripple>
          {{ $t('notice.viewAll') }}
        </ElButton>
      </div>
    </div>

    <div class="h-25"></div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch, type Ref, type ComputedRef } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { supabase } from '@/utils/supabase'
  import { timeAgo, loadTodoCounts, type TodoCounts } from '@/utils/overview'
  import { ElMessage } from 'element-plus'

  defineOptions({ name: 'ArtNotification' })

  interface NoticeItem {
    /** 标题 */
    title: string
    /** 时间 */
    time: string
    /** 类型 */
    type: NoticeType
    /** 通知 id（用于标已读） */
    id?: number
    /** 是否未读 */
    isRead?: boolean
    /** 跳转链接（notifications.link，主站相对路径为主） */
    link?: string | null
  }

  interface MessageItem {
    /** 标题 */
    title: string
    /** 时间 */
    time: string
    /** 通知 id */
    id?: number
    /** 是否未读 */
    isRead?: boolean
    /** 跳转链接 */
    link?: string | null
  }

  interface PendingItem {
    /** 标题 */
    title: string
    /** 时间 */
    time: string
    /** 对应页签路由 */
    to: string
  }

  interface BarItem {
    /** 名称 */
    name: ComputedRef<string>
    /** 数量 */
    num: number
  }

  interface NoticeStyle {
    /** 图标 */
    icon: string
    /** icon 样式 */
    iconClass: string
  }

  type NoticeType = 'email' | 'message' | 'collection' | 'user' | 'notice'

  const { t } = useI18n()
  const router = useRouter()

  const props = defineProps<{
    value: boolean
  }>()

  const emit = defineEmits<{
    'update:value': [value: boolean]
  }>()

  const show = ref(false)
  const visible = ref(false)
  const barActiveIndex = ref(0)
  const loaded = ref(false)
  const loading = ref(false)

  /**
   * 铃铛真实数据（第 2 批，口径与通知中心页一致：notifications 表，
   * 未读优先、最近 20 条；待办取工作台同口径的 5 队列计数）。
   * 不再用壳子自带的 2020–2024 年假通知。
   */
  const useNotificationData = () => {
    const noticeList = ref<NoticeItem[]>([])
    const msgList = ref<MessageItem[]>([])
    const pendingList = ref<PendingItem[]>([])
    // 待办角标用真实总数，不用列表条数（列表固定 5 条定义，角标会恒为 5）。
    const pendingTotal = ref(0)

    async function loadRealNotifications() {
      if (loading.value) return
      loading.value = true
      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('id,profile_id,type,title,body,link,is_read,created_at')
          .order('is_read', { ascending: true })
          .order('created_at', { ascending: false })
          .limit(20)
        if (error) {
          noticeList.value = []
          msgList.value = []
          return
        }
        const rows = (data ?? []) as {
          id: number
          type: string | null
          title: string | null
          body: string | null
          link: string | null
          is_read: boolean
          created_at: string
        }[]
        const toType = (type: string | null, title: string | null): NoticeType => {
          const hay = `${type ?? ''} ${title ?? ''}`.toLowerCase()
          if (hay.includes('message') || hay.includes('chat') || hay.includes('私信')) return 'message'
          if (hay.includes('mail') || hay.includes('email') || hay.includes('邮件')) return 'email'
          if (hay.includes('follow') || hay.includes('关注')) return 'collection'
          return 'notice'
        }
        noticeList.value = rows.map((r) => ({
          id: r.id,
          title: r.title || r.body || '通知',
          time: timeAgo(r.created_at) + (r.is_read ? '' : ' · 未读'),
          type: toType(r.type, r.title),
          isRead: r.is_read,
          link: r.link
        }))
        // 消息页签：只列 type 含 message/chat 的通知；没有则如实显示空状态。
        msgList.value = rows
          .filter((r) => {
            const hay = `${r.type ?? ''} ${r.title ?? ''}`.toLowerCase()
            return hay.includes('message') || hay.includes('chat') || hay.includes('私信')
          })
          .map((r) => ({
            id: r.id,
            title: r.title || r.body || '消息',
            time: timeAgo(r.created_at) + (r.is_read ? '' : ' · 未读'),
            isRead: r.is_read,
            link: r.link
          }))
      } finally {
        loading.value = false
        loaded.value = true
      }
    }

    async function loadRealTodos() {
      try {
        const counts: TodoCounts = await loadTodoCounts()
        const defs: { key: keyof TodoCounts; label: string; to: string }[] = [
          { key: 'love', label: '表白待审核', to: '/admin/pending/loveWall' },
          { key: 'song', label: '歌曲待审核', to: '/admin/pending/songWall' },
          { key: 'game', label: '段位待审核', to: '/admin/pending/game' },
          { key: 'report', label: '举报待处理', to: '/admin/pending/reviewCenter' },
          { key: 'feedback', label: '反馈未处理', to: '/admin/pending/feedback' }
        ]
        pendingList.value = defs.map((d) => ({
          title: `${d.label} ${counts[d.key] > 0 ? `（${counts[d.key]} 条）` : '（无）'}`,
          time: '待处理',
          to: d.to
        }))
        pendingTotal.value = defs.reduce((sum, d) => sum + (counts[d.key] ?? 0), 0)
      } catch {
        pendingList.value = []
        pendingTotal.value = 0
      }
    }

    async function refresh() {
      await Promise.all([loadRealNotifications(), loadRealTodos()])
    }

    // 标签栏数据
    const barList = computed<BarItem[]>(() => [
      {
        name: computed(() => t('notice.bar[0]')),
        num: noticeList.value.filter((n) => !n.isRead).length
      },
      {
        name: computed(() => t('notice.bar[1]')),
        num: msgList.value.filter((m) => !m.isRead).length
      },
      {
        name: computed(() => t('notice.bar[2]')),
        num: pendingTotal.value
      }
    ])

    return {
      noticeList,
      msgList,
      pendingList,
      pendingTotal,
      barList,
      refresh
    }
  }

  // 样式管理
  const useNotificationStyles = () => {
    const noticeStyleMap: Record<NoticeType, NoticeStyle> = {
      email: {
        icon: 'ri:mail-line',
        iconClass: 'bg-warning/12 text-warning'
      },
      message: {
        icon: 'ri:volume-down-line',
        iconClass: 'bg-success/12 text-success'
      },
      collection: {
        icon: 'ri:heart-3-line',
        iconClass: 'bg-danger/12 text-danger'
      },
      user: {
        icon: 'ri:volume-down-line',
        iconClass: 'bg-info/12 text-info'
      },
      notice: {
        icon: 'ri:notification-3-line',
        iconClass: 'bg-theme/12 text-theme'
      }
    }

    const getNoticeStyle = (type: NoticeType): NoticeStyle => {
      const defaultStyle: NoticeStyle = {
        icon: 'ri:arrow-right-circle-line',
        iconClass: 'bg-theme/12 text-theme'
      }

      return noticeStyleMap[type] || defaultStyle
    }

    return {
      getNoticeStyle
    }
  }

  // 动画管理
  const useNotificationAnimation = () => {
    const showNotice = (open: boolean) => {
      if (open) {
        visible.value = true
        setTimeout(() => {
          show.value = true
        }, 5)
      } else {
        show.value = false
        setTimeout(() => {
          visible.value = false
        }, 350)
      }
    }

    return {
      showNotice
    }
  }

  // 标签页管理
  const useTabManagement = (
    noticeList: Ref<NoticeItem[]>,
    msgList: Ref<MessageItem[]>,
    pendingList: Ref<PendingItem[]>,
    businessHandlers: {
      handleNoticeAll: () => void
      handleMsgAll: () => void
      handlePendingAll: () => void
    }
  ) => {
    const changeBar = (index: number) => {
      barActiveIndex.value = index
    }

    // 检查当前标签页是否为空
    const currentTabIsEmpty = computed(() => {
      if (!loaded.value) return false
      const tabDataMap = [noticeList.value, msgList.value, pendingList.value]

      const currentData = tabDataMap[barActiveIndex.value]
      return currentData && currentData.length === 0
    })

    const handleViewAll = () => {
      // 查看全部处理器映射
      const viewAllHandlers: Record<number, () => void> = {
        0: businessHandlers.handleNoticeAll,
        1: businessHandlers.handleMsgAll,
        2: businessHandlers.handlePendingAll
      }

      const handler = viewAllHandlers[barActiveIndex.value]
      handler?.()

      // 关闭通知面板
      emit('update:value', false)
    }

    return {
      changeBar,
      currentTabIsEmpty,
      handleViewAll
    }
  }

  // 业务逻辑处理
  const useBusinessLogic = () => {
    const handleNoticeAll = () => {
      void router.push('/admin/messaging/notifications')
    }

    const handleMsgAll = () => {
      void router.push('/admin/messaging/notifications')
    }

    const handlePendingAll = () => {
      void router.push('/admin/pending/reviewCenter')
    }

    return {
      handleNoticeAll,
      handleMsgAll,
      handlePendingAll
    }
  }

  // 组合所有逻辑
  const { noticeList, msgList, pendingList, barList, refresh } = useNotificationData()
  const { getNoticeStyle } = useNotificationStyles()
  const { showNotice } = useNotificationAnimation()
  const { handleNoticeAll, handleMsgAll, handlePendingAll } = useBusinessLogic()
  const { changeBar, currentTabIsEmpty, handleViewAll } = useTabManagement(
    noticeList,
    msgList,
    pendingList,
    { handleNoticeAll, handleMsgAll, handlePendingAll }
  )

  // 标为已读：逐条 update（口径与通知中心页一致：nt_upd 策略只许改本人行，
  // 他人名下的行会返回 0 行、计入失败并如实提示）。
  async function markAllRead() {
    const targets = [...noticeList.value, ...msgList.value].filter((n) => !n.isRead && n.id !== undefined)
    const unique = [...new Map(targets.map((n) => [n.id as number, n])).values()]
    if (!unique.length) {
      ElMessage.info('没有未读通知。')
      return
    }
    let ok = 0
    let failed = 0
    for (const n of unique) {
      const { data, error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', Number(n.id))
        .select('id')
      if (error || !data || data.length === 0) failed += 1
      else ok += 1
    }
    await refresh()
    ElMessage.success(
      failed === 0
        ? `已全部标记已读：${ok} 条。`
        : `标记已读完成：成功 ${ok} 条，失败 ${failed} 条（失败的可能是他人名下的通知，当前权限只允许改自己的行）。`
    )
  }

  function goPending(item: PendingItem) {
    emit('update:value', false)
    void router.push(item.to)
  }

  /**
   * 点一条通知 / 消息：先标已读（只改本人行，他人名下的行会静默失败，
   * 口径与「全部标已读」一致），再跳目标。
   * notifications.link 绝大多数是主站相对路径（/me/notifications、/chat…），
   * 在新后台域名下直接 router.push 会 404，所以主站路径拼主站域名新标签打开；
   * 只有 /admin/ 开头的后台路径才走站内跳转；无链接的回通知中心。
   */
  async function openNotice(item: NoticeItem | MessageItem) {
    emit('update:value', false)
    if (item.id !== undefined && !item.isRead) {
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', Number(item.id))
        .select('id')
    }
    const link = (item.link || '').trim()
    if (link.startsWith('/admin/')) {
      void router.push(link)
    } else if (link.startsWith('/')) {
      window.open(`https://qianzhi.pw${link}`, '_blank', 'noopener,noreferrer')
    } else if (/^https?:\/\//.test(link)) {
      window.open(link, '_blank', 'noopener,noreferrer')
    } else {
      void router.push('/admin/messaging/notifications')
    }
  }

  // 监听属性变化
  watch(
    () => props.value,
    (newValue) => {
      showNotice(newValue)
      if (newValue) void refresh()
    }
  )
</script>

<style scoped>
  @reference '@styles/core/tailwind.css';

  .art-notification-panel {
    @apply absolute 
    top-14.5 
    right-5 
    w-90 
    h-125 
    overflow-hidden 
    transition-all 
    duration-300
    origin-top 
    will-change-[top,left] 
    max-[640px]:top-[65px]
    max-[640px]:right-0
    max-[640px]:w-full 
    max-[640px]:h-[80vh];
  }

  .bar-active {
    color: var(--theme-color) !important;
    border-bottom: 2px solid var(--theme-color);
  }

  .scrollbar-thin::-webkit-scrollbar {
    width: 5px !important;
  }

  .dark .scrollbar-thin::-webkit-scrollbar-track {
    background-color: var(--default-box-color);
  }

  .dark .scrollbar-thin::-webkit-scrollbar-thumb {
    background-color: #222 !important;
  }
</style>
