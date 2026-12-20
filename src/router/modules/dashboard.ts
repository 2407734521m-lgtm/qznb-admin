import { AppRouteRecord } from '@/types/router'

/**
 * 工作台（V2 重组）：原「仪表盘」组改名，子页为总览 + 待办中心 + 运营指挥台。
 * - console：总览（原路径 /dashboard/console 不变）。
 * - todos：统一待办中心（新建，/dashboard/todos）。
 * - opsStudio：运营指挥台（组件不变，路径由 /admin/workbench/opsStudio
 *   改为 /dashboard/opsStudio；旧路径保留隐藏路由，见 admin.ts 的
 *   adminWorkbenchLegacyRoutes）。
 */
export const dashboardRoutes: AppRouteRecord = {
  name: 'Dashboard',
  path: '/dashboard',
  component: '/index/index',
  meta: {
    title: 'menus.dashboard.title',
    icon: 'ri:pie-chart-line',
    roles: ['R_SUPER', 'R_ADMIN']
  },
  children: [
    {
      path: 'console',
      name: 'Console',
      component: '/dashboard/console',
      meta: {
        title: 'menus.dashboard.console',
        icon: 'ri:home-smile-2-line',
        keepAlive: false,
        fixedTab: true
      }
    },
    {
      path: 'todos',
      name: 'Todos',
      component: '/admin/todos',
      meta: {
        title: 'menus.admin.todos',
        icon: 'ri:todo-line',
        keepAlive: false,
        roles: ['R_SUPER', 'R_ADMIN']
      }
    },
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
    }
  ]
}
