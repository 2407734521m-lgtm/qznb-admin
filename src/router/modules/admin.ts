import { AppRouteRecord } from '@/types/router'

/**
 * 管理后台第 1 批页签：审核、通知中心、反馈。
 * 第 2 批页签：审核中心、表白墙、歌声墙、段位（均归「待处理」）。
 * 第 3 批页签：审批中心（归「待处理」，仅超管）；成员管理、邀请码、账户安全（归「成员与权限」，成员管理仅超管）。
 * 第 4 批页签：沟通中心、广播、批量邮件（归「消息触达」）；公告、活动（归「内容与活动」）。
 * 第 5 批页签：开盒队列（归「待处理」）；内容管理、音乐下载记录、音乐共享账号（归「内容与活动」）；数据分析（归「工作台」，仅超管）。
 * 父级分组照旧站 ADMIN_NAV_GROUPS（live main 实查）：
 * 审核、反馈、审核中心、表白墙、歌声墙、段位归「待处理」，通知中心归「消息触达」。
 * 注意：旧站分组名与任务描述里的「内容运营 / 消息与反馈」不一致，以 live 为准。
 * 维护订阅（maintenanceSubscribers）仅超管：访客邮箱是隐私数据，普通管理员不可见。
 * 报表订阅（reportSubscriptions）仅超管：收件邮箱是隐私数据，普通管理员不可见。
 */
export const adminPendingRoutes: AppRouteRecord = {
  name: 'AdminPending',
  path: '/admin/pending',
  component: '/index/index',
  meta: {
    title: 'menus.admin.pending',
    icon: 'ri:time-line',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      path: 'reviewCenter',
      name: 'ReviewCenter',
      component: '/admin/reviewCenter',
      meta: {
        title: 'menus.admin.reviewCenter',
        icon: 'ri:checkbox-multiple-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'moderate',
      name: 'Moderate',
      component: '/admin/moderate',
      meta: {
        title: 'menus.admin.moderate',
        icon: 'ri:shield-check-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'authorizedRequests',
      name: 'AuthorizedRequests',
      component: '/admin/authorizedRequests',
      meta: {
        title: 'menus.admin.authorizedRequests',
        icon: 'ri:key-2-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'approvals',
      name: 'Approvals',
      component: '/admin/approvals',
      meta: {
        title: 'menus.admin.approvals',
        icon: 'ri:stamp-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'loveWall',
      name: 'LoveWall',
      component: '/admin/loveWall',
      meta: {
        title: 'menus.admin.loveWall',
        icon: 'ri:heart-3-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'songWall',
      name: 'SongWall',
      component: '/admin/songWall',
      meta: {
        title: 'menus.admin.songWall',
        icon: 'ri:mic-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'game',
      name: 'Game',
      component: '/admin/game',
      meta: {
        title: 'menus.admin.game',
        icon: 'ri:trophy-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'feedback',
      name: 'Feedback',
      component: '/admin/feedback',
      meta: {
        title: 'menus.admin.feedback',
        icon: 'ri:message-2-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    }
  ]
}

/**
 * 管理后台第 3 批页签：成员管理、邀请码、账户安全。
 * 父级分组照旧站 ADMIN_NAV_GROUPS（live main 实查）：三者归「成员与权限」。
 * accounts 仅超管（旧站 TABS_ALL 第三列 true），invite / mySecurity 管理员与超管均可用。
 */
export const adminMembersRoutes: AppRouteRecord = {
  name: 'AdminMembers',
  path: '/admin/members',
  component: '/index/index',
  meta: {
    title: 'menus.admin.members',
    icon: 'ri:team-line',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      path: 'accounts',
      name: 'Accounts',
      component: '/admin/accounts',
      meta: {
        title: 'menus.admin.accounts',
        icon: 'ri:user-settings-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'segments',
      name: 'MemberSegments',
      component: '/admin/segments',
      meta: {
        title: 'menus.admin.memberSegments',
        icon: 'ri:group-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'invite',
      name: 'Invite',
      component: '/admin/invite',
      meta: {
        title: 'menus.admin.invite',
        icon: 'ri:coupon-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'mySecurity',
      name: 'MySecurity',
      component: '/admin/mySecurity',
      meta: {
        title: 'menus.admin.mySecurity',
        icon: 'ri:shield-keyhole-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    }
  ]
}

export const adminMessagingRoutes: AppRouteRecord = {
  name: 'AdminMessaging',
  path: '/admin/messaging',
  component: '/index/index',
  meta: {
    title: 'menus.admin.messaging',
    icon: 'ri:message-3-line',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      path: 'communication',
      name: 'Communication',
      component: '/admin/communication',
      meta: {
        title: 'menus.admin.communication',
        icon: 'ri:chat-3-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'notifications',
      name: 'Notifications',
      component: '/admin/notifications',
      meta: {
        title: 'menus.admin.notifications',
        icon: 'ri:notification-2-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'broadcast',
      name: 'Broadcast',
      component: '/admin/broadcast',
      meta: {
        title: 'menus.admin.broadcast',
        icon: 'ri:megaphone-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'bulkEmail',
      name: 'BulkEmail',
      component: '/admin/bulkEmail',
      meta: {
        title: 'menus.admin.bulkEmail',
        icon: 'ri:mail-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'zhiOrders',
      name: 'ZhiOrders',
      component: '/admin/zhiOrders',
      meta: {
        title: 'menus.admin.zhiOrders',
        icon: 'ri:clipboard-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'coupleQuiz',
      name: 'CoupleQuiz',
      component: '/admin/coupleQuiz',
      meta: {
        title: 'menus.admin.coupleQuiz',
        icon: 'ri:heart-pulse-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'maintenanceSubscribers',
      name: 'MaintenanceSubscribers',
      component: '/admin/maintenanceSubscribers',
      meta: {
        title: 'menus.admin.maintenanceSubscribers',
        icon: 'ri:mail-send-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'reportSubscriptions',
      name: 'ReportSubscriptions',
      component: '/admin/reportSubscriptions',
      meta: {
        title: 'menus.admin.reportSubscriptions',
        icon: 'ri:mail-add-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    }
  ]
}

/**
 * 管理后台第 4 批页签：公告、活动。
 * 父级分组照旧站 ADMIN_NAV_GROUPS（live main 实查）：两者归「内容与活动」。
 * 两者均为非仅超管（旧站 TABS_ALL 第三列 false）。
 * 第 9 批页签：问卷调查（归「内容与活动」，管理员与超管均可；后端只许
 * admin / super_admin，含二级 PIN 门）。
 */
export const adminContentRoutes: AppRouteRecord = {
  name: 'AdminContent',
  path: '/admin/content',
  component: '/index/index',
  meta: {
    title: 'menus.admin.content',
    icon: 'ri:file-list-3-line',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      path: 'board',
      name: 'Board',
      component: '/admin/board',
      meta: {
        title: 'menus.admin.board',
        icon: 'ri:notification-3-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'events',
      name: 'Events',
      component: '/admin/events',
      meta: {
        title: 'menus.admin.events',
        icon: 'ri:calendar-event-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'contentManager',
      name: 'ContentManager',
      component: '/admin/contentManager',
      meta: {
        title: 'menus.admin.contentManager',
        icon: 'ri:image-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'recruit',
      name: 'Recruit',
      component: '/admin/recruit',
      meta: {
        title: 'menus.admin.recruit',
        icon: 'ri:briefcase-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'cardsAdmin',
      name: 'CardsAdmin',
      component: '/admin/cardsAdmin',
      meta: {
        title: 'menus.admin.cardsAdmin',
        icon: 'ri:gift-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'musicShared',
      name: 'MusicShared',
      component: '/admin/musicShared',
      meta: {
        title: 'menus.admin.musicShared',
        icon: 'ri:disc-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'musicDownloads',
      name: 'MusicDownloads',
      component: '/admin/musicDownloads',
      meta: {
        title: 'menus.admin.musicDownloads',
        icon: 'ri:download-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'surveys',
      name: 'Surveys',
      component: '/admin/surveys',
      meta: {
        title: 'menus.admin.surveys',
        icon: 'ri:question-answer-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    }
  ]
}

/**
 * 管理后台第 5 批页签：数据分析。
 * 父级分组照旧站 ADMIN_NAV_GROUPS（live main 实查）：归「工作台」（与总览、运营指挥台同组）。
 * 仅超管（旧站 TABS_ALL 第三列 true）。
 */
export const adminWorkbenchRoutes: AppRouteRecord = {
  name: 'AdminWorkbench',
  path: '/admin/workbench',
  component: '/index/index',
  meta: {
    title: 'menus.admin.workbench',
    icon: 'ri:dashboard-line',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      path: 'opsStudio',
      name: 'OpsStudio',
      component: '/admin/opsStudio',
      meta: {
        title: 'menus.admin.opsStudio',
        icon: 'ri:dashboard-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'analytics',
      name: 'Analytics',
      component: '/admin/analytics',
      meta: {
        title: 'menus.admin.analytics',
        icon: 'ri:line-chart-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    }
  ]
}

/**
 * 管理后台第 6 批页签：应用管理、原生版发布管理、软件点击统计、版本发布。
 * 第 7 批页签：附件管理（归「系统与发布」，仅超管）。
 * 父级分组照旧站 ADMIN_NAV_GROUPS（live main 实查）：归「系统与发布」（应用、版本、备份、安全与设置）。
 * 权限照旧站 TABS_ALL 第三列：release 仅超管，其余三者管理员与超管均可。
 */
export const adminSystemRoutes: AppRouteRecord = {
  name: 'AdminSystem',
  path: '/admin/system',
  component: '/index/index',
  meta: {
    title: 'menus.admin.system',
    icon: 'ri:settings-3-line',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      path: 'appCenter',
      name: 'AppCenter',
      component: '/admin/appCenter',
      meta: {
        title: 'menus.admin.appCenter',
        icon: 'ri:smartphone-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'nativeAppCenter',
      name: 'NativeAppCenter',
      component: '/admin/nativeAppCenter',
      meta: {
        title: 'menus.admin.nativeAppCenter',
        icon: 'ri:android-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'appClickStats',
      name: 'AppClickStats',
      component: '/admin/appClickStats',
      meta: {
        title: 'menus.admin.appClickStats',
        icon: 'ri:bar-chart-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'release',
      name: 'Release',
      component: '/admin/release',
      meta: {
        title: 'menus.admin.release',
        icon: 'ri:download-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'security',
      name: 'Security',
      component: '/admin/security',
      meta: {
        title: 'menus.admin.security',
        icon: 'ri:shield-check-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'system',
      name: 'System',
      component: '/admin/system',
      meta: {
        title: 'menus.admin.systemMonitor',
        icon: 'ri:monitor-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'logs',
      name: 'Logs',
      component: '/admin/logs',
      meta: {
        title: 'menus.admin.logs',
        icon: 'ri:file-list-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'backups',
      name: 'Backups',
      component: '/admin/backups',
      meta: {
        title: 'menus.admin.backups',
        icon: 'ri:database-2-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'storageFiles',
      name: 'StorageFiles',
      component: '/admin/storageFiles',
      meta: {
        title: 'menus.admin.storageFiles',
        icon: 'ri:folder-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'guestAccess',
      name: 'GuestAccess',
      component: '/admin/guestAccess',
      meta: {
        title: 'menus.admin.guestAccess',
        icon: 'ri:eye-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
    {
      path: 'settings',
      name: 'Settings',
      component: '/admin/settings',
      meta: {
        title: 'menus.admin.settings',
        icon: 'ri:settings-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    },
    {
      path: 'test',
      name: 'AdminTest',
      component: '/admin/test',
      meta: {
        title: 'menus.admin.test',
        icon: 'ri:flask-line',
        keepAlive: false,
        roles: ['R_SUPER']
      }
    }
  ]
}
