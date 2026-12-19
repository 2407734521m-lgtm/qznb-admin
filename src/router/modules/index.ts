import { AppRouteRecord } from '@/types/router'
import { dashboardRoutes } from './dashboard'
import { adminPendingRoutes, adminMessagingRoutes, adminMembersRoutes, adminContentRoutes, adminWorkbenchRoutes, adminSystemRoutes } from './admin'

/**
 * 导出所有模块化路由
 * 第一步只留工作台；其余菜单后续批次搬过去再放开。
 */
export const routeModules: AppRouteRecord[] = [dashboardRoutes, adminPendingRoutes, adminMessagingRoutes, adminMembersRoutes, adminContentRoutes, adminWorkbenchRoutes, adminSystemRoutes]
