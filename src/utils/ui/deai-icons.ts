/**
 * 去 AI 味离线图标数据（第 2 批点 5，2026-12-20；点 6 补 1 个）
 *
 * 来源：Remix Icon（Apache-2.0），数据逐字取自 @iconify-json/ri 1.2.10
 * 的 icons.json（本机已校验前 13 个图标的 body 与上游逐字节一致）；只收本站
 * 去 AI 味各批实际换上的 14 个图标，不收整包。
 * 第 14 个 ri:drag-move-line（点 6，notificationChannels 拖动手柄用）：本机
 * 无 @iconify-json/ri 包，数据取自 Iconify 官方 API（api.iconify.design，
 * 与 @iconify-json/ri 同源的 Iconify 数据集，width/height 均为 24），未按
 * 1.2.10 逐字节核对；如后续本机装回该包，可再核对一次。
 *
 * 为什么不直接装 @iconify-json/ri 整包：整包 icons.json 1,067,739 字节、
 * 3229 个图标，本仓只用 129 个（4%），静态 import 会整包打进主 chunk、
 * 首屏解析 1 MB JSON；且 4 个非 ri 图标仍走 CDN，离线并不完整。
 * 为什么不用 @iconify-icons/ri 按需包：本机 pnpm 写 pnpm-lock.yaml 时
 * chown 遭 EPERM（两次重试均失败，node_modules 里包已下载但清单未落盘），
 * 手改 lockfile 有 CI 校验风险；本文件与按需包效果相同（同源数据、
 * 同 addIcon 注册），零依赖、零安装。未注册的图标仍走 CDN 回落。
 *
 * 新增离线图标时：从 @iconify-json/ri 的 icons.json 里取对应项追加到下面即可。
 */

import type { IconifyIcon } from '@iconify/vue'

export const DEAI_OFFLINE_ICONS: Record<string, IconifyIcon> = {
  'ri:arrow-down-line': { width: 24, height: 24, body: '<path fill="currentColor" d="m13 16.172l5.364-5.364l1.414 1.414L12 20l-7.778-7.778l1.414-1.414L11 16.172V4h2z"/>' },
  'ri:arrow-right-line': { width: 24, height: 24, body: '<path fill="currentColor" d="m16.172 11l-5.364-5.364l1.414-1.414L20 12l-7.778 7.778l-1.414-1.414L16.172 13H4v-2z"/>' },
  'ri:arrow-right-up-line': { width: 24, height: 24, body: '<path fill="currentColor" d="m16.004 9.414l-8.607 8.607l-1.414-1.414L14.59 8H7.003V6h11v11h-2z"/>' },
  'ri:arrow-up-line': { width: 24, height: 24, body: '<path fill="currentColor" d="M13 7.828V20h-2V7.828l-5.364 5.364l-1.414-1.414L12 4l7.778 7.778l-1.414 1.414z"/>' },
  'ri:check-fill': { width: 24, height: 24, body: '<path fill="currentColor" d="m10 15.17l9.192-9.191l1.414 1.414L10 17.999l-6.364-6.364l1.414-1.414z"/>' },
  'ri:check-line': { width: 24, height: 24, body: '<path fill="currentColor" d="m10 15.17l9.192-9.191l1.414 1.414L10 17.999l-6.364-6.364l1.414-1.414z"/>' },
  'ri:close-circle-line': { width: 24, height: 24, body: '<path fill="currentColor" d="M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10m0-2a8 8 0 1 0 0-16a8 8 0 0 0 0 16m0-9.414l2.828-2.829l1.415 1.415L13.414 12l2.829 2.828l-1.415 1.415L12 13.414l-2.828 2.829l-1.415-1.415L10.586 12L7.757 9.172l1.415-1.415z"/>' },
  'ri:close-fill': { width: 24, height: 24, body: '<path fill="currentColor" d="m12 10.587l4.95-4.95l1.414 1.414l-4.95 4.95l4.95 4.95l-1.415 1.414l-4.95-4.95l-4.949 4.95l-1.414-1.415l4.95-4.95l-4.95-4.95L7.05 5.638z"/>' },
  'ri:close-large-fill': { width: 24, height: 24, body: '<path fill="currentColor" d="M10.586 12L2.793 4.207l1.414-1.414L12 10.586l7.793-7.793l1.414 1.414L13.414 12l7.793 7.793l-1.414 1.414L12 13.414l-7.793 7.793l-1.414-1.414z"/>' },
  'ri:close-line': { width: 24, height: 24, body: '<path fill="currentColor" d="m12 10.587l4.95-4.95l1.414 1.414l-4.95 4.95l4.95 4.95l-1.415 1.414l-4.95-4.95l-4.949 4.95l-1.414-1.415l4.95-4.95l-4.95-4.95L7.05 5.638z"/>' },
  'ri:radio-button-fill': { width: 24, height: 24, body: '<path fill="currentColor" d="M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10m0-6a4 4 0 1 0 0-8a4 4 0 0 0 0 8"/>' },
  'ri:radio-button-line': { width: 24, height: 24, body: '<path fill="currentColor" d="M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10s-4.477 10-10 10m0-2a8 8 0 1 0 0-16a8 8 0 0 0 0 16m0-3a5 5 0 1 1 0-10a5 5 0 0 1 0 10"/>' },
  'ri:star-line': { width: 24, height: 24, body: '<path fill="currentColor" d="m12 18.26l-7.053 3.948l1.575-7.928L.588 8.792l8.027-.952L12 .5l3.385 7.34l8.027.952l-5.934 5.488l1.575 7.928zm0-2.292l4.247 2.377l-.948-4.773l3.573-3.305l-4.833-.573l-2.038-4.419l-2.039 4.42l-4.833.572l3.573 3.305l-.948 4.773z"/>' },
  'ri:drag-move-line': { width: 24, height: 24, body: '<path fill="currentColor" d="m12 2l4.243 4.243l-1.415 1.414L12 4.828L9.172 7.657L7.757 6.243zM2 12l4.243-4.243l1.414 1.415L4.828 12l2.829 2.828l-1.414 1.415zm20 0l-4.243 4.243l-1.414-1.415L19.172 12l-2.829-2.828l1.414-1.415zm-10 2a2 2 0 1 1 0-4a2 2 0 0 1 0 4m0 8l-4.243-4.243l1.415-1.414L12 19.172l2.828-2.829l1.415 1.414z"/>' },
}
