import { AppRouteRecord } from '@/types/router'

/**
 * 管理后台 V2 结构重组（2026-12-20）。
 *
 * 一级菜单由旧 7 组（仪表盘 + 待处理 + 成员与权限 + 消息触达 + 内容与活动 +
 * 工作台 + 系统与发布）改为 9 组：
 * 工作台（dashboard.ts）/ 成员管理 / 内容管理 / 消息与通知 / 数据中心 /
 * 安全与审批 / 系统运维 / 应用与版本 / 系统设置。
 *
 * 规则（详见 docs/admin-v2-mapping.md）：
 * - 路由名、组件路径、meta.roles 一字不改，只改父级分组与子路径。
 * - 每个被移动的页保留一条旧路径隐藏路由（同组件、isHide:true、路由名加
 *   Legacy 后缀、roles 不变），旧 URL 永远能打开。
 * - test 页不进任何新菜单，只保留旧隐藏路由（超管测试页）。
 * - zhiOrders（给栀的工单）留在消息与通知组内，路径不变。
 * - 维护订阅 / 报表订阅仅超管：收件邮箱是隐私数据，普通管理员不可见。
 */

type Role = 'R_SUPER' | 'R_ADMIN'

function page(
  path: string,
  name: string,
  component: string,
  title: string,
  icon: string,
  roles: Role[],
  hide = false
): AppRouteRecord {
  return {
    path,
    name,
    component,
    meta: {
      title,
      icon,
      keepAlive: false,
      roles,
      ...(hide ? { isHide: true } : {})
    }
  }
}

function group(
  name: string,
  path: string,
  title: string,
  icon: string,
  children: AppRouteRecord[],
  hide = false
): AppRouteRecord {
  return {
    name,
    path,
    component: '/index/index',
    meta: {
      title,
      icon,
      roles: ['R_SUPER', 'R_ADMIN'],
      ...(hide ? { isHide: true } : {})
    },
    children
  }
}

const ALL: Role[] = ['R_SUPER', 'R_ADMIN']
const SUPER: Role[] = ['R_SUPER']

/** 成员管理：accounts / segments / invite 路径不变；mySecurity 移到安全与审批组。 */
export const adminMembersRoutes: AppRouteRecord = group('AdminMembers', '/admin/members', 'menus.admin.members', 'ri:team-line', [
  page('accounts', 'Accounts', '/admin/accounts', 'menus.admin.accounts', 'ri:user-settings-line', SUPER),
  page('segments', 'MemberSegments', '/admin/segments', 'menus.admin.memberSegments', 'ri:group-line', ALL),
  page('invite', 'Invite', '/admin/invite', 'menus.admin.invite', 'ri:coupon-line', ALL),
  // 工单 #55 第 11 批：积分与徽章（501~510）。页签本身管理员与超管均可见；
  // 手动加 / 扣分只许超管，前端按 my_role() 置灰（后端 award_points 再校验一次）。
  page('points', 'Points', '/admin/points', 'menus.admin.points', 'ri:medal-line', ALL),
  // 旧路径保留：/admin/members/mySecurity（隐藏）
  page('mySecurity', 'MySecurityLegacy', '/admin/mySecurity', 'menus.admin.mySecurity', 'ri:shield-keyhole-line', ALL, true)
])

/**
 * 内容管理：审核类 6 页自旧「待处理」移入，board / events / contentManager /
 * surveys / recruit / cardsAdmin / musicShared / musicDownloads 路径不变，
 * coupleQuiz 自旧「消息触达」移入（内容型产品后台，不是消息）。
 */
export const adminContentRoutes: AppRouteRecord = group('AdminContent', '/admin/content', 'menus.admin.content', 'ri:file-list-3-line', [
  page('reviewCenter', 'ReviewCenter', '/admin/reviewCenter', 'menus.admin.reviewCenter', 'ri:checkbox-multiple-line', ALL),
  page('moderate', 'Moderate', '/admin/moderate', 'menus.admin.moderate', 'ri:shield-check-line', ALL),
  page('loveWall', 'LoveWall', '/admin/loveWall', 'menus.admin.loveWall', 'ri:heart-3-line', ALL),
  page('songWall', 'SongWall', '/admin/songWall', 'menus.admin.songWall', 'ri:mic-line', ALL),
  page('game', 'Game', '/admin/game', 'menus.admin.game', 'ri:trophy-line', ALL),
  page('feedback', 'Feedback', '/admin/feedback', 'menus.admin.feedback', 'ri:message-2-line', ALL),
  page('board', 'Board', '/admin/board', 'menus.admin.board', 'ri:notification-3-line', ALL),
  page('events', 'Events', '/admin/events', 'menus.admin.events', 'ri:calendar-event-line', ALL),
  page('contentManager', 'ContentManager', '/admin/contentManager', 'menus.admin.contentManager', 'ri:image-line', ALL),
  // 工单 #55 第 16 批：回收站（547~555）。按类型筛选 / 单条恢复 / 批量清空 / 超期倒计时。
  page('recycleBin', 'RecycleBin', '/admin/recycleBin', 'menus.admin.recycleBin', 'ri:delete-bin-line', ALL),
  page('surveys', 'Surveys', '/admin/surveys', 'menus.admin.surveys', 'ri:question-answer-line', ALL),
  page('recruit', 'Recruit', '/admin/recruit', 'menus.admin.recruit', 'ri:briefcase-line', SUPER),
  page('cardsAdmin', 'CardsAdmin', '/admin/cardsAdmin', 'menus.admin.cardsAdmin', 'ri:gift-line', SUPER),
  page('coupleQuiz', 'CoupleQuiz', '/admin/coupleQuiz', 'menus.admin.coupleQuiz', 'ri:heart-pulse-line', SUPER),
  page('musicShared', 'MusicShared', '/admin/musicShared', 'menus.admin.musicShared', 'ri:disc-line', ALL),
  page('musicDownloads', 'MusicDownloads', '/admin/musicDownloads', 'menus.admin.musicDownloads', 'ri:download-line', ALL)
])

/**
 * 消息与通知：communication / notifications / broadcast / bulkEmail /
 * zhiOrders / maintenanceSubscribers / reportSubscriptions 路径不变；
 * coupleQuiz 已移出到内容管理组，旧路径保留隐藏。
 * 发送历史已在 notifications 与 bulkEmail（含 admin_email_campaign_history）内，不另建页。
 */
export const adminMessagingRoutes: AppRouteRecord = group('AdminMessaging', '/admin/messaging', 'menus.admin.messaging', 'ri:message-3-line', [
  page('communication', 'Communication', '/admin/communication', 'menus.admin.communication', 'ri:chat-3-line', ALL),
  // 工单 #55 第 10 批：群管理（管理员与超管均可；后端只许 admin / super_admin，含二级 PIN 门）。
  page('chatRooms', 'ChatRooms', '/admin/chatRooms', 'menus.admin.chatRooms', 'ri:group-2-line', ALL),
  page('notifications', 'Notifications', '/admin/notifications', 'menus.admin.notifications', 'ri:notification-2-line', ALL),
  // 工单 #55 第 13 批：多渠道通知路由（520~528）。渠道开关 / 路由优先级拖拽 / 发送记录按渠道筛选。
  page('notificationChannels', 'NotificationChannels', '/admin/notificationChannels', 'menus.admin.notificationChannels', 'ri:send-plane-line', ALL),
  // 工单 #55 第 14 批：事件 Webhook 对外推送（529~537）。订阅管理 / 测试推送 / 投递记录与重推 / 密钥只显示一次。
  page('webhookSubscriptions', 'WebhookSubscriptions', '/admin/webhookSubscriptions', 'menus.admin.webhookSubscriptions', 'ri:webhook-line', ALL),
  // 工单 #55 第 15 批：开放 API（538~546）。消费者管理 / 发 Key（明文只显示一次）/ 用量统计。
  page('openApi', 'OpenApi', '/admin/openApi', 'menus.admin.openApi', 'ri:key-line', ALL),
  page('broadcast', 'Broadcast', '/admin/broadcast', 'menus.admin.broadcast', 'ri:megaphone-line', ALL),
  page('bulkEmail', 'BulkEmail', '/admin/bulkEmail', 'menus.admin.bulkEmail', 'ri:mail-line', ALL),
  page('zhiOrders', 'ZhiOrders', '/admin/zhiOrders', 'menus.admin.zhiOrders', 'ri:clipboard-line', SUPER),
  page('maintenanceSubscribers', 'MaintenanceSubscribers', '/admin/maintenanceSubscribers', 'menus.admin.maintenanceSubscribers', 'ri:mail-send-line', SUPER),
  page('reportSubscriptions', 'ReportSubscriptions', '/admin/reportSubscriptions', 'menus.admin.reportSubscriptions', 'ri:mail-add-line', SUPER),
  // 旧路径保留：/admin/messaging/coupleQuiz（隐藏）
  page('coupleQuiz', 'CoupleQuizLegacy', '/admin/coupleQuiz', 'menus.admin.coupleQuiz', 'ri:heart-pulse-line', SUPER, true)
])

/** 数据中心（新建组）：analytics 自工作台移入，appClickStats 自系统组移入，成员活跃分析为新建页。 */
export const adminDataRoutes: AppRouteRecord = group('AdminData', '/admin/data', 'menus.admin.data', 'ri:bar-chart-line', [
  page('analytics', 'Analytics', '/admin/analytics', 'menus.admin.analytics', 'ri:line-chart-line', SUPER),
  page('appClickStats', 'AppClickStats', '/admin/appClickStats', 'menus.admin.appClickStats', 'ri:bar-chart-line', ALL),
  page('memberActivity', 'MemberActivity', '/admin/memberActivity', 'menus.admin.memberActivity', 'ri:bar-chart-box-line', SUPER)
])

/** 安全与审批（新建组）：approvals / authorizedRequests 自待处理移入，security / logs 自系统组移入，mySecurity 自成员组移入。 */
export const adminSecurityRoutes: AppRouteRecord = group('AdminSecurity', '/admin/security', 'menus.admin.securityGroup', 'ri:shield-check-line', [
  page('approvals', 'Approvals', '/admin/approvals', 'menus.admin.approvals', 'ri:stamp-line', SUPER),
  page('authorizedRequests', 'AuthorizedRequests', '/admin/authorizedRequests', 'menus.admin.authorizedRequests', 'ri:key-2-line', ALL),
  page('security', 'Security', '/admin/security', 'menus.admin.security', 'ri:shield-check-line', SUPER),
  // 工单 #55 第 12 批：成员信用分 / 信任等级（511~519）。列表 admin / 超管均可见；
  // 手动调分与锁定等级只许超管，前端按 my_role() 置灰（后端 admin_adjust_credit /
  // admin_set_credit_level 再校验一次）。
  page('credit', 'Credit', '/admin/credit', 'menus.admin.credit', 'ri:shield-star-line', ALL),
  page('logs', 'Logs', '/admin/logs', 'menus.admin.logs', 'ri:file-list-line', ALL),
  page('mySecurity', 'MySecurity', '/admin/mySecurity', 'menus.admin.mySecurity', 'ri:shield-keyhole-line', ALL)
])

/**
 * 系统运维（新建组）：backups 自系统组移入；diagnostics 与 files 为同组件新路径
 * （diagnostics 复用 /admin/system 健康检查页，files 复用 /admin/storageFiles
 * 附件管理页）；scheduled 与 changes 为新建页。
 */
export const adminOpsRoutes: AppRouteRecord = group('AdminOps', '/admin/ops', 'menus.admin.ops', 'ri:settings-3-line', [
  page('diagnostics', 'Diagnostics', '/admin/system', 'menus.admin.diagnostics', 'ri:monitor-line', SUPER),
  page('backups', 'Backups', '/admin/backups', 'menus.admin.backups', 'ri:database-2-line', SUPER),
  page('files', 'Files', '/admin/storageFiles', 'menus.admin.files', 'ri:folder-line', SUPER),
  page('scheduled', 'Scheduled', '/admin/scheduled', 'menus.admin.scheduled', 'ri:time-line', SUPER),
  page('changes', 'Changes', '/admin/changes', 'menus.admin.changes', 'ri:history-line', SUPER)
])

/** 应用与版本（新建组）：appCenter / nativeAppCenter / release 自系统组移入。网站部署状态入口已在 release 页内（GitHub Actions 部署历史）。 */
export const adminAppsRoutes: AppRouteRecord = group('AdminApps', '/admin/apps', 'menus.admin.apps', 'ri:smartphone-line', [
  page('appCenter', 'AppCenter', '/admin/appCenter', 'menus.admin.appCenter', 'ri:smartphone-line', ALL),
  page('nativeAppCenter', 'NativeAppCenter', '/admin/nativeAppCenter', 'menus.admin.nativeAppCenter', 'ri:android-line', ALL),
  page('release', 'Release', '/admin/release', 'menus.admin.release', 'ri:download-line', SUPER)
])

/** 系统设置（新建组）：settings / guestAccess 自系统组移入，featureFlags 为新建页。 */
export const adminSettingsRoutes: AppRouteRecord = group('AdminSettings', '/admin/settings', 'menus.admin.settingsGroup', 'ri:settings-line', [
  page('settings', 'Settings', '/admin/settings', 'menus.admin.settings', 'ri:settings-line', SUPER),
  page('guestAccess', 'GuestAccess', '/admin/guestAccess', 'menus.admin.guestAccess', 'ri:eye-line', ALL),
  page('featureFlags', 'FeatureFlags', '/admin/featureFlags', 'menus.admin.featureFlags', 'ri:toggle-line', SUPER)
])

/** 以下三组为旧路径保留（整组隐藏）：同组件、roles 不变、路由名加 Legacy 后缀。 */

/** 旧「待处理」组：8 页旧路径。 */
export const adminPendingLegacyRoutes: AppRouteRecord = group(
  'AdminPendingLegacy',
  '/admin/pending',
  'menus.admin.pending',
  'ri:time-line',
  [
    page('reviewCenter', 'ReviewCenterLegacy', '/admin/reviewCenter', 'menus.admin.reviewCenter', 'ri:checkbox-multiple-line', ALL, true),
    page('moderate', 'ModerateLegacy', '/admin/moderate', 'menus.admin.moderate', 'ri:shield-check-line', ALL, true),
    page('authorizedRequests', 'AuthorizedRequestsLegacy', '/admin/authorizedRequests', 'menus.admin.authorizedRequests', 'ri:key-2-line', ALL, true),
    page('approvals', 'ApprovalsLegacy', '/admin/approvals', 'menus.admin.approvals', 'ri:stamp-line', SUPER, true),
    page('loveWall', 'LoveWallLegacy', '/admin/loveWall', 'menus.admin.loveWall', 'ri:heart-3-line', ALL, true),
    page('songWall', 'SongWallLegacy', '/admin/songWall', 'menus.admin.songWall', 'ri:mic-line', ALL, true),
    page('game', 'GameLegacy', '/admin/game', 'menus.admin.game', 'ri:trophy-line', ALL, true),
    page('feedback', 'FeedbackLegacy', '/admin/feedback', 'menus.admin.feedback', 'ri:message-2-line', ALL, true)
  ],
  true
)

/** 旧「工作台」组：opsStudio 与 analytics 旧路径。 */
export const adminWorkbenchLegacyRoutes: AppRouteRecord = group(
  'AdminWorkbenchLegacy',
  '/admin/workbench',
  'menus.admin.workbench',
  'ri:dashboard-line',
  [
    page('opsStudio', 'OpsStudioLegacy', '/admin/opsStudio', 'menus.admin.opsStudio', 'ri:dashboard-line', ALL, true),
    page('analytics', 'AnalyticsLegacy', '/admin/analytics', 'menus.admin.analytics', 'ri:line-chart-line', SUPER, true)
  ],
  true
)

/** 旧「系统与发布」组：12 页旧路径（含 test 超管测试页，只保留隐藏路由）。 */
export const adminSystemLegacyRoutes: AppRouteRecord = group(
  'AdminSystemLegacy',
  '/admin/system',
  'menus.admin.system',
  'ri:settings-3-line',
  [
    page('appCenter', 'AppCenterLegacy', '/admin/appCenter', 'menus.admin.appCenter', 'ri:smartphone-line', ALL, true),
    page('nativeAppCenter', 'NativeAppCenterLegacy', '/admin/nativeAppCenter', 'menus.admin.nativeAppCenter', 'ri:android-line', ALL, true),
    page('appClickStats', 'AppClickStatsLegacy', '/admin/appClickStats', 'menus.admin.appClickStats', 'ri:bar-chart-line', ALL, true),
    page('release', 'ReleaseLegacy', '/admin/release', 'menus.admin.release', 'ri:download-line', SUPER, true),
    page('security', 'SecurityLegacy', '/admin/security', 'menus.admin.security', 'ri:shield-check-line', SUPER, true),
    page('system', 'SystemLegacy', '/admin/system', 'menus.admin.systemMonitor', 'ri:monitor-line', SUPER, true),
    page('logs', 'LogsLegacy', '/admin/logs', 'menus.admin.logs', 'ri:file-list-line', ALL, true),
    page('backups', 'BackupsLegacy', '/admin/backups', 'menus.admin.backups', 'ri:database-2-line', SUPER, true),
    page('storageFiles', 'StorageFilesLegacy', '/admin/storageFiles', 'menus.admin.storageFiles', 'ri:folder-line', SUPER, true),
    page('guestAccess', 'GuestAccessLegacy', '/admin/guestAccess', 'menus.admin.guestAccess', 'ri:eye-line', ALL, true),
    page('settings', 'SettingsLegacy', '/admin/settings', 'menus.admin.settings', 'ri:settings-line', SUPER, true),
    page('test', 'AdminTestLegacy', '/admin/test', 'menus.admin.test', 'ri:flask-line', SUPER, true)
  ],
  true
)
