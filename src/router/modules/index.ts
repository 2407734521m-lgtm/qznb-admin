import { AppRouteRecord } from '@/types/router'
import { dashboardRoutes } from './dashboard'
import { adminMembersRoutes, adminMessagingRoutes, adminContentRoutes, adminDataRoutes, adminSecurityRoutes, adminOpsRoutes, adminAppsRoutes, adminSettingsRoutes, adminPendingLegacyRoutes, adminWorkbenchLegacyRoutes, adminSystemLegacyRoutes } from './admin'

/**
 * 个人中心（只注册这一条，不整包引入 systemRoutes）：
 * 顶栏头像菜单点的是 /system/user-center，但 system.ts 从未被 import，
 * 路由一直没注册，点进去就是 404。system.ts 里其余用户 / 角色 / 菜单 /
 * 嵌套页是 Art 演示页，不进新后台。
 */
export const userCenterRoute: AppRouteRecord = {
  name: 'UserCenter',
  path: '/system/user-center',
  component: '/system/user-center',
  meta: {
    title: 'menus.system.userCenter',
    icon: 'ri:user-line',
    isHide: true,
    keepAlive: true,
    isHideTab: true,
    roles: ['R_SUPER', 'R_ADMIN']
  }
}

/**
 * 导出所有模块化路由。
 * 数组顺序即后台一级菜单顺序；仅调整这里的顺序不会改变子路由 URL、组件或权限。
 * V2 一级菜单顺序：工作台 → 成员管理 → 内容管理 → 消息与通知 → 数据中心 →
 * 安全与审批 → 系统运维 → 应用与版本 → 系统设置；末尾三组为旧路径保留
 * （整组隐藏，不显示在菜单里）。
 */
export const routeModules: AppRouteRecord[] = [
  dashboardRoutes,
  adminMembersRoutes,
  adminContentRoutes,
  adminMessagingRoutes,
  adminDataRoutes,
  adminSecurityRoutes,
  adminOpsRoutes,
  adminAppsRoutes,
  adminSettingsRoutes,
  adminPendingLegacyRoutes,
  adminWorkbenchLegacyRoutes,
  adminSystemLegacyRoutes,
  userCenterRoute
]
