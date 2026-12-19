import { AppRouteRecord } from '@/types/router'

/**
 * 管理后台第 1 批页签：审核、通知中心、反馈。
 * 父级分组照旧站 ADMIN_NAV_GROUPS（live main 实查）：
 * 审核、反馈归「待处理」，通知中心归「消息触达」。
 * 注意：旧站分组名与任务描述里的「内容运营 / 消息与反馈」不一致，以 live 为准。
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
      path: 'notifications',
      name: 'Notifications',
      component: '/admin/notifications',
      meta: {
        title: 'menus.admin.notifications',
        icon: 'ri:notification-2-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    }
  ]
}
