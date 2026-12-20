/**
 * 离线图标加载器（去 AI 味第 2 批点 5，2026-12-20）
 *
 * 背景：站里图标走 @iconify/vue，运行时按需从 Iconify CDN（api.iconify.design）
 * 拉取；弱网 / 离线时图标位空白。点 1–3 换上的星标 / 对勾 / 箭头与本批换上的
 * 单选框 / 关闭图标是界面高频图标，先给它们离线兜底。
 *
 * 评估结论：不用 @iconify-json/ri 整包，改用本站收录的按需数据（./deai-icons）。
 * - 整包 icons.json 1,067,739 字节（gzip 约 255 KB），含 3229 个图标；本仓
 *   实际只用 129 个 ri 图标（4%），其余 96% 是死重；静态 import 会整包打进
 *   主 chunk，首屏每次都要解析 1 MB JSON，低端手机首屏变慢；且 4 个非 ri
 *   图标（fluent / iconamoon / system-uicons / vaadin 各 1 个）仍走 CDN，
 *   离线并不完整。
 * - @iconify-icons/ri 按需包与本文件效果相同，但本机 pnpm 写 pnpm-lock.yaml
 *   时 chown 遭 EPERM（两次重试均失败），手改 lockfile 有 CI 校验风险，
 *   故直接收录同源数据，零依赖、零安装。
 * - 未注册的图标仍走 CDN 回落（@iconify/vue 的默认行为），新图标不用改这里
 *   也能显示；想让新图标也离线时，把它加进 deai-icons.ts 即可。
 *
 * main.ts 引入本文件（副作用 import），在应用挂载前完成注册。
 *
 * @module utils/ui/iconify-loader
 */

import { addIcon } from '@iconify/vue'

import { DEAI_OFFLINE_ICONS } from './deai-icons'

// 去 AI 味各批换上的图标：点 1–3（星标 / 对勾 / 箭头 / 关闭）+ 点 5（单选框 / 关闭）+ 点 6（拖动）
for (const [name, data] of Object.entries(DEAI_OFFLINE_ICONS)) {
  addIcon(name, data)
}
