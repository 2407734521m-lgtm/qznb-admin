/**
 * 给菜单容器内的当前页菜单项补上 aria-current="page"。
 *
 * 背景：Element Plus 的 ElMenu 只给活动项加 is-active 样式类，不写
 * aria-current；ElMenuItem 的 <li> 是静态 props（仅 class 参与更新），
 * 透传属性在路由切换时可能不跟随更新，所以这里在路由变化后直接同步
 * DOM 属性，保证读屏器始终能读到当前页标记。
 *
 * 只标记叶子页（.el-menu-item.is-active）与双列菜单左侧一级项
 * （.dual-menu-left .is-active），不标记父级子菜单标题。
 */
export function syncMenuAriaCurrent(root: HTMLElement | null | undefined): void {
  if (!root) return

  root.querySelectorAll('[aria-current="page"]').forEach((el) => {
    el.removeAttribute('aria-current')
  })

  root.querySelectorAll('.el-menu-item.is-active').forEach((el) => {
    el.setAttribute('aria-current', 'page')
  })

  root.querySelectorAll('.dual-menu-left .is-active').forEach((el) => {
    el.setAttribute('aria-current', 'page')
  })
}
