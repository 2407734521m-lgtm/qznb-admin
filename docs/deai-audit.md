# 管理后台“去 AI 味”审计报告

- 审计对象：`qznb-admin`，分支 `feat/admin-deai-polish`，基底 `origin/main dd2c0b7`（PR #38 已合）
- 审计方式：只读审计（grep / ripgrep 全仓扫描 + 重点文件精读），未改任何源码，未建分支，未推代码
- 审计日期：2026-12-20
- 技术栈：Vue 3 + Art Design Pro 模板 + Element Plus + Tailwind CSS 4 + ECharts 6
- 统计口径：如无特别说明，计数范围均为 `src/` 下 `.vue / .ts / .scss / .css`；行号以基底提交为准

## 1. 总览：各类别数量汇总

| 类别 | 数量 | 一句话结论 |
|---|---|---|
| a) emoji（真彩 pictograph） | 用户可见 **2 处**；注释里 **3 处**（含 1 个 11 枚 emoji 的注释数组） | 锁屏页 `🔒` 是唯一界面内 emoji；另有 **345 处** `→ ↑ ↓ ✓ ★ ☆ ↗` 等符号字形在界面里当图标/标记用 |
| b) 颜色（十六进制） | **633 处**，**260 种**（归一化后；原始写法 264 种） | 无单一主色：默认主色是蓝 `#5D87FF`，粉紫只在预设里；另有两套近似玫红错误色 `#be123c`（54 处）与 `#b0404f`（35 处）并存 |
| c) border / 描边 | `border: 1px …` **171 处**；Tailwind `border*` 类名 **579 处** | 全站卡片统一 1px 描边（`.art-card`），Element Plus 默认边框另有一套；描边是主要分层手段，阴影极少（`box-shadow` 仅 27 处） |
| d) 圆角 | `border-radius` 声明约 **190 处**，数值 **20+ 种**；Tailwind `rounded-*` **78 处** | 主力是 8px（32 处）/ 12px（20 处）/ 10px（19 处），另有 2–22px 长尾；全局基准 `--custom-radius` 默认 0.75rem（12px） |
| e) 间距 | CSS/SCSS 的 padding/margin/gap 共 **1188 个 px 数值**，其中非 8 倍数 **859 处**；Tailwind 间距类名 **1734 个**，其中非 8 倍数 **1020 处** | 合计非 8 倍数 **1879 处**；全仓唯一的间距 token 是 `--admin-action-gap: 8px`，其余全部写死 |
| f) 字体 | 全仓**没有一处全局 `font-family` 定义** | 靠 Tailwind preflight 默认系统栈；字号以 13px（123 处）为主，另有 12.5px / 13.5px 等半像素字号；`tabular-nums` 全仓仅 **3 处** |
| g) 图表 | ECharts 相关 **17 个文件**，核心抽象在 `src/hooks/core/useChart.ts` | 配色 7 色且有重复（`#FFAF20` 出现两次）；网格线已是 1px 虚线 `#EDEDED`；数字无统一千分位格式 |
| h) 文案（总览页） | 展示文案约 **25 条**：真实业务文案 **20 条**，待改文案 **5 条**，写死假数据 **0 条** | 总览 6 个模块全部接真实 Supabase 查询，无 mock；问题在文案重复、口径缺失、数字写死在文案里；模板假数据只剩未注册路由的 `ecommerce / analysis` 死代码（见 §9） |

---

## 2. a) Emoji 清单

宽松匹配（含箭头/对勾/星号等符号字形）共 55 行；严格的真彩 emoji（U+1F000–U+1FAFF、U+2600–U+27BF）共 14 行匹配，其中用户真正看得到的只有 2 处。

### a1. 用户可见的真彩 emoji（2 处，必须改）

| 文件:行 | 现状原文 | 建议 |
|---|---|---|
| `src/components/core/layouts/art-screen-lock/index.vue:10` | `<div class="mb-7.5 text-5xl">🔒</div>`（锁屏页大锁 emoji） | 换 `Lock` 线性图标（`@element-plus/icons-vue` 已在该文件 129 行 import，`Lock, Unlock` 现成） |
| `src/utils/sys/console.ts:5` | 控制台彩蛋文案含 `💯`：`…祝使用体验满分💯`（浏览器开发者工具可见） | 删 emoji，或整句改为中性文案；另注意该文件还含模板残留文案“哇！你居然在用我的项目～…去 GitHub 点个 ★Star 呀” |

### a2. 只在注释 / 死代码里的 emoji（3 处，顺手清掉）

| 文件:行 | 现状原文 |
|---|---|
| `src/config/modules/festival.ts:41` | 注释掉的公告文案含 `🚀`：`'🚀 系统 v3.0 测试阶段正式开启！…'` |
| `src/utils/ui/emojo.ts:22` | 注释掉的数组含 11 枚：`['🟢', '🔴', '🟡 ', '🚀', '✨', '💡', '🛠️', '🔥', '🎉', '🌟', '🌈']`（整个文件疑似未被引用，见 §8） |
| `src/utils/table/tableCache.ts:99, 127` | 注释 `// 🔧 优化：增强类型安全性`、`// 🔧 优化：LRU 缓存清理` |

### a3. 符号字形当图标/标记用（345 处，分批替换）

`→ ↑ ↓ ✓ ★ ☆ ↗ ⌘ …` 在界面里承担了图标职责，重点文件：

| 文件:行 | 现状原文 | 建议 |
|---|---|---|
| `src/views/admin/opsStudio/index.vue:297, 322` | `{{ favorites.includes(tool.id) ? '★' : '☆' }}`（收藏星标，两处） | 换 `ri:star-line / ri:star-fill`（Iconify 已有 star 系图标）或 Element Plus `Star / StarFilled` |
| `src/views/admin/security/index.vue:506`、`src/views/admin/events/index.vue:80`、`src/views/admin/reviewCenter/index.vue:199, 213`、`src/views/admin/approvals/index.vue:139, 143` | `{{ has ? '✓' : '—' }}`、`{{ onlyMine ? '✓ ' : '' }}只看待我审批` 等（筛选开关前的对勾） | 换 `ri:check-line` 或直接去掉对勾、只保留文字状态 |
| `src/views/admin/release/index.vue:18, 58, 170, 189`、`src/views/admin/backups/index.vue:321, 322` | `查看这次部署详情 ↗`、`打开 GitHub Actions ↗`（外链箭头） | 换 `ri:external-link-line` |
| `src/views/admin/recruit/index.vue:267`、`src/views/admin/notifications/index.vue:342`、`src/views/admin/bulkEmail/index.vue:182, 190`、`src/views/admin/musicDownloads/index.vue:118` 等 | `提交时间：新在前 ↓`、`最新在前 ↓` 等排序箭头（约 15 处） | 换 `ri:arrow-up-line / ri:arrow-down-line`，或保留文字、去掉箭头 |
| `src/views/admin/moderate/index.vue:353–354` | `提问人 → 收件人`、`{{ asker }} → {{ recipient }}`（箭头作分隔） | 换 `ri:arrow-right-line` 或改用 `·` / 换行排版 |
| `src/views/admin/appCenter/index.vue:102, 106, 277`、`src/views/admin/invite/index.vue:9, 287`、`src/views/admin/ExcelImportDialog.vue:2–3` | `1.0 → {{ 版本 }}`、`创建 → 可使用 → 已过期`、`下载模板 → 选 .xlsx → 干跑校验 → …`（流程箭头） | 流程类箭头可保留为文字排版，或统一换 `ri:arrow-right-line` |
| `src/views/admin/opsStudio/index.vue:335, 365, 1395` | `↑↓ 选、Enter 运行、Esc 关闭`、`Ctrl / ⌘ + K`（键盘提示） | 键盘符号可保留（属功能性符号非 emoji），但 `↑↓` 建议换 `ri:arrow-up-down-line` 或保留 |

---

## 3. b) 颜色清单

### b1. 总量与分布

- 十六进制颜色：**633 处，260 种**（归一化：大小写统一、3 位展开为 6 位；原始写法 264 种，如 `#fff` / `#ffffff` / `#FFFFFF` 三写法并存）。
- 另有 `rgba()/rgb()` 约 90 处（去重后约 30 种，以 `rgba(0, 0, 0, 0.08)` 10 处为首）；OKLCH 主题 token 7 个（见 b2）；命名色（`white/black/transparent` 等）32 处。
- **仓库里没有 `#0A0A0A` 与 `#8066FF`**（grep 0 命中），任务要求的“不要照搬深色/紫”目前没有既成违规，但也没有可复用的单主色 token。

### b2. 主色与主题 token（核心问题：主色不是粉紫）

| 色值 | 出现次数 | 位置与现状 |
|---|---|---|
| `#5D87FF`（蓝） | 预设第 1 位 | `src/config/index.ts:121`，`systemMainColor` 列表第 1 个 = 默认主色。`setting.ts:45` `systemThemeColor: AppConfig.systemMainColor[0]`，即**仓库默认主色是蓝色**，不是粉紫 |
| `#B48DF3`（粉紫）、`#FF80C8`（粉） | 各 1（仅预设） | `src/config/index.ts:122, 127`，只在 7 色预设列表里（另 5 色：`#1D84FF`、`#60C041`、`#38C0FC`、`#F9901F`）；粉紫主色只在用户手动切主题后才生效，未固化为默认 |
| `--art-primary: oklch(0.7 0.23 260)` | — | `src/assets/styles/core/tailwind.css:13`，Tailwind 侧主色 token（OKLCH，色相 260 = 蓝紫）；另有 `--art-secondary/error/info/success/warning/danger` 共 7 个 OKLCH token |
| `--el-color-primary` | 运行时注入 | `src/utils/ui/colors.ts:240, 265`，`setElementThemeColor()` 把 `systemThemeColor` 写进 `--el-color-primary` 及其 light-1~9 / dark-1~2 变体；Element Plus 默认 `#409EFF`（`src/` 内 3 处）仅作回落 |
| `#ec4899`（粉） | 16 处 | 散落在 8 个 admin 页（`settings / notifications / mySecurity / musicShared / broadcast / guestAccess / coupleQuiz / bulkEmail`），作局部强调色，未进 token |
| `#fafbfc`（浅色底） | 6 处 | `src/assets/styles/core/tailwind.css` `--default-bg-color: #fafbfc`；`index.html` 内联样式 `html { background-color: #fafbfc; }`；浅色马卡龙底色已存在，可保留 |

### b3. 强调色 / 状态色（多套并存，是降噪重点）

| 用途 | 并存的色值（次数） | 现状 |
|---|---|---|
| 错误 / 危险文字 | `#be123c`（54 处，12 个文件）与 `#b0404f`（35 处，10 个文件） | 两套近似玫红/暗红混用，如 `settings/index.vue:1273` `.text-danger { color: #be123c; }` 与 `todos/index.vue:10` `style="color: #b0404f"`；另有 Element Plus 覆盖的 `#ff4d4f`（danger）、`#fa896b`（error，`el-light.scss:17`） |
| 成功 | `#67c23a`（14 处，Element 默认）/ `#13deb9`（`el-light.scss:11` 覆盖）/ `#178a68`（12 处）/ `#2e7d32`（5 处）/ `#15803d`（4 处）/ `#067647`（3 处）/ `#22863a`（3 处） | 至少 7 种绿/青混用 |
| 警告 | `#d97706`（10 处）/ `#e8a33d`（9 处）/ `#e6a23c`（7 处，Element 默认）/ `#b45309`（4 处）/ `#ffae1f`（`el-light.scss:14` 覆盖）/ `#b97e10`（3 处）/ `#FFAF20`（图表，见 §8） | 至少 7 种黄/橙混用 |
| 信息 / 链接蓝 | `#5b8def`（14 处）/ `#4C87F3`（4 处）/ `#409eff`（3 处）/ `#318ef4`（3 处）/ `#005cc5`（5 处）/ `#1d4ed8`（2 处） | 至少 6 种蓝混用 |
| 中性灰 | `#333`（12 处）/ `#999`（9 处）/ `#666`（3 处）/ `#444`（4 处）/ `#ddd`（7 处）/ `#ccc`（6 处）/ `#eee`（5 处）/ `#909399`（4 处）等 | 灰阶未收敛到 `--art-gray-100~900`（`tailwind.css:22–30` 已定义 9 级灰，但散落的十六进制灰仍大量存在） |
| 其他高频 | `#ffffff`（64 处，含 `#fff` 48 + `#ffffff` 10 + `#FFFFFF` 4 + `#FFF` 2）/ `#000000`（10 处）/ `#EDEEF0`（3 处，分割线）/ `#edeDED`（图表网格线，见 §8） | 白/黑三写法并存；`#38291`（`src/` 内 2 处，5 位非法十六进制，疑似手误，应核查） |

### b4. 建议收敛方向（只建议）

单主色 + 中性灰：主色取现有粉紫系（如预设 `#B48DF3` 或 `#ec4899` 二选一，定下来写进 `systemMainColor[0]` 与 `--art-primary`）；状态色只留 Element Plus 覆盖的那一套（success `#13deb9` / warning `#ffae1f` / danger `#ff4d4f` / error `#fa896b`）；错误文字二选一（建议留 `#be123c`，删 `#b0404f` 的 35 处）；中性灰强制走 `--art-gray-*` / `text-g-*`；`#38291` 先核查是否为笔误。

---

## 4. c) Border / 描边清单

### c1. 总量

| 写法 | 数量 | 现状 |
|---|---|---|
| `border: 1px solid …`（CSS/SCSS/行内 style） | **171 处** | 遍布 admin 各页与核心样式；其中 `border: 1px solid var(--el-border-color)` / `var(--el-border-color-lighter)` 为主力（`events/index.vue:975, 982`、`storageFiles/index.vue:935`、`songWall/index.vue:325`、`settings/index.vue:1265–1454` 约 10 处等） |
| Tailwind `border` / `border-b` / `border-t` / `border-l` / `border-r` 类名 | **579 处** | 最多的文件：`settings/index.vue` 40 处、`appCenter/index.vue` 29 处、`broadcast/index.vue` 26 处、`recruit/index.vue` 22 处、`accounts/index.vue` 21 处；行分隔线多为 `border-b border-g-300`（如 `dynamic-stats.vue:21`、`todo-list.vue:47`） |
| `box-shadow` | 27 处 | 极少，说明分层目前主要靠描边而非阴影（与任务“靠间距和卡片分层”方向一致） |
| `.art-card` 全局卡片 | 1 处定义，全站复用 | `src/assets/styles/core/app.scss:86–115`：`border: 1px solid var(--art-card-border)`（`--art-card-border: rgba(0, 0, 0, 0.08)`，`tailwind.css:32`）；暗色下另有阴影变体（`app.scss:111–115`，`0 1px 3px rgba(0,0,0,0.03)` 等） |

### c2. 值得注意的个案

- `src/assets/styles/core/tailwind.css:150–172` 已有 `.border-full-d / .border-b-d / .border-t-d / .border-l-d / .border-r-d` 五个统一样式（走 `--default-border: #e2e8ee`），但各页仍大量手写 `border: 1px solid var(--el-border-color…)`，未收敛。
- 硬编码描边色个案：`settings/index.vue:1297` `border: 1px solid #202632`（深色描边，与浅色底不协调）；`changes/index.vue:200` `border: 1px solid #ebeef5`；`guestAccess/index.vue:643` 与 `release/index.vue:500` `border: 1px solid rgba(236, 72, 153, 0.12)`（粉色描边，两处）。
- Element Plus 自带边框：`el-table / el-card / el-input` 等默认带 1px 边框，由 `el-ui.scss` / `el-light.scss` 控制，未在源码里逐个写出，改造时需在主题层统一处理，不能只改业务页。
- 总览页描边：`active-user.vue`、`dynamic-stats.vue`、`todo-list.vue` 的行分隔线均为 `border-b border-g-300`（`#e6eaeb`），建议按任务要求改为“间距 + 卡片分层”，行间描边可删或只留组间一条。

---

## 5. d) 圆角清单

### d1. `border-radius` 声明分布（CSS/SCSS/行内 style，约 190 处）

| 数值 | 次数 | 备注 |
|---|---|---|
| 8px | 32 | 最多，如 `new-user.vue:37` 头像 `border-radius: 8px` |
| 12px | 20 | 含 `$messagebox: 'border-radius': '12px'`（`el-light.scss:29`） |
| 10px | 19 | 含 `$popover: 'border-radius': '10px'`（`el-light.scss:32`） |
| 50% | 18 | 圆形头像/圆点 |
| 999px | 10 | 胶囊徽标，如 `todo-list.vue:49` 待办数徽标 `border-radius: 999px` |
| `$box-radius` | 9 | 变量，未在本次审计展开（`app.scss` 混入 `art-card-base`） |
| 5px | 8 | |
| 4px | 7 | |
| 11px | 5 | |
| 99px | 4 | |
| 6px | 6（含 `!important` 3 处） | |
| 3px / 14px | 各 3 | |
| 2px / 9px / 13px / 16px / 20px / 22px / 30% / 100px | 各 1–2 | 长尾 |
| `calc(var(--custom-radius) …)` | 约 12 | Element Plus 全局圆角全部由此派生（`el-ui.scss:18–22, 122`、`tailwind.css:126–131` 的 `rounded-custom-xs/sm`） |

### d2. Tailwind `rounded-*` 类名（78 处）

`rounded-full` 20 处、`rounded`（4px）20 处、`rounded-lg`（8px）19 处、`rounded-md`（6px）11 处、`rounded-custom` 5 处、`rounded-xl`（12px）2 处、`rounded-5` 1 处。

### d3. 基准

- 全局基准 `--custom-radius` 默认 `'0.75'`，即 **0.75rem = 12px**（`src/config/setting.ts:83`；`src/store/modules/setting.ts:351` 写入 `--custom-radius: ${radius}rem`；`src/hooks/core/useTheme.ts:155` 同步）。
- Element Plus 派生：`--el-border-radius-base: calc(var(--custom-radius) / 3 + 2px)` ≈ 6px；`--el-border-radius-small: calc(var(--custom-radius) / 3 + 4px)` ≈ 8px（`el-ui.scss:18–22`）。
- 结论：圆角已有“12px 基准 + calc 派生”的骨架，但业务页手写 2–22px 长尾未收敛；任务要求“圆角收小统一”，建议收敛为 2 档（如卡片 8px / 控件 6px / 胶囊 999px），并删掉 11px / 13px / 14px / 20px / 22px 等零散值。

---

## 6. e) 间距清单

### e1. 总量（核心超标项）

| 口径 | 总数 | 非 8 倍数 | 备注 |
|---|---|---|---|
| CSS/SCSS/行内 style 里的 `padding / margin / gap` 的 px 数值 | 1188 个 | **859 个（72%）** | 见 e2 |
| Tailwind 间距类名（`p-* / m-* / gap-* / space-*`） | 1734 个 | **1020 个（59%）** | Tailwind 以 4px 为步进（`mt-1`=4px、`mt-3`=12px、`p-5`=20px），天然大量非 8 倍数；见 e3 |
| Tailwind 任意值间距类名（`p-[10px]` 等） | 9 个 | 7 个 | `p-[10px]`、`mb-[3px]`、`px-[15px]`、`ml-[7px]`、`mt-[25px]`、`p-[65px]` 等 |
| **合计非 8 倍数** | — | **1879 处** | 不含 `ElRow :gutter="20"` 这类组件属性（见 e4） |

### e2. CSS/SCSS 的 px 数值分布（前 12 名）

`12px` 230 次、`8px` 210 次、`10px` 159 次、`6px` 126 次、`4px` 92 次、`16px` 92 次、`2px` 54 次、`14px` 41 次、`9px` 28 次、`7px` 27 次、`5px` 26 次、`24px` 16 次；另有 `15px` 14 次、`20px` 12 次、`18px` 10 次、`3px` 8 次、`13px` 8 次、`11px` 8 次、`30px` 6 次、`1px` 3 次等。**最常见的间距是 12px 而不是 16px**，与任务“核心间距 16px”有差距。

### e3. Tailwind 间距类名分布（前 8 名）

`*-4`（16px）337 个、`*-5`（20px）331 个、`*-1`（4px）305 个、`*-2`（8px）311 个、`*-3`（12px）267 个、`*-1.5`（6px）24 个、`*-2.5`（10px）29 个、`*-3.5`（14px）34 个。`p-5`（20px）是卡片内边距主力（如总览页 `p-5`），`mt-2 / mb-4 / mt-1 / mt-3` 是最常见的纵向间距。

### e4. 其他间距问题

- 全仓唯一的间距 token：`--admin-action-gap: 8px` 与 `--admin-control-height: 34px`（`src/assets/styles/admin-consistency.scss:17–18`），只覆盖管理页工具栏；**没有全局 spacing token**（无 `--spacing-*` / `--space-*` 定义）。
- `admin-consistency.scss` 自身仍混用非 8 倍数值：`gap: 6px`（:61）、`gap: 12px`（:128, 138）、`gap: 10px`（:133, 178, 184）、`padding-left/right: 10px`（:149–150）、`gap: 7px`（:205）。
- 总览页：`index.vue:7, 15` 两个 `ElRow :gutter="20"`（20 非 8 倍数）；模块卡片 `p-4`（16px）与 `p-5`（20px）混用（`active-user.vue:2` 用 `p-4`，其余 5 个模块用 `p-5`）；卡片下外边距 `mb-5`（20px）与 `max-sm:mb-4`（16px）混用。
- 建议：先定义 `--spacing-*` token（4 / 8 / 16 / 24 / 32），把 `p-5`（20px）统一为 `p-4`（16px），`gutter="20"` 改为 16 或 24。

---

## 7. f) 字体清单

### f1. 现状：没有字体栈

- 全仓**没有任何一处全局 `font-family` 定义**（`src/` 内 `font-family` 仅 8 处，全部是局部/例外，见下表）。正文、标题、数字全部依赖 Tailwind v4 preflight 的默认系统栈（未在 `tailwind.css` 的 `@theme` 里声明 `--font-sans`），即浏览器默认无衬线栈。
- `index.html` 无任何字体外链；`src/main.ts` 无字体 import；无 `@font-face`；无 `fontsource` / `Plus Jakarta Sans` 相关依赖（见 §10）。

| 文件:行 | 现状原文 |
|---|---|
| `src/views/admin/invite/index.vue:706` | `font-family: ui-monospace, monospace;`（邀请码） |
| `src/views/admin/test/index.vue:564` | `font-family: ui-monospace, SFMono-Regular, Menlo, monospace;` |
| `src/views/admin/backups/index.vue:840` | `font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;` |
| `src/views/admin/reviewCenter/index.vue:2342`、`release/index.vue:620`、`analytics/index.vue:1308`、`opsStudio/index.vue:2312` | `font-family: inherit;`（各 1 处） |
| `src/views/admin/nativeAppCenter/index.vue:129, 738` | 行内 `style="font-family: monospace"` 与 `font-family: monospace;` |

### f2. 字号分布（`font-size` 声明，约 380 处）

`13px` 123 处、`12px` 55 处、`11px` 46 处、`14px` 28 处、`24px` 26 处、`12.5px` 24 处、`13.5px` 19 处、`11.5px` 9 处、`16px` 8 处、`18px` 7 处、`10px` 6 处、`20px` 5 处、`30px` 3 处、`26px` 3 处、`15px` 3 处、`14.5px` 3 处、`28px` 2 处、`22px` 2 处等。**存在 12.5px / 13.5px / 11.5px / 14.5px 等半像素字号**，应收敛为 12 / 13 / 14 / 16 / 20 / 24 六档。

### f3. 字重分布

`700` 75 处、`800` 38 处、`600` 13 处、`400` 5 处、`500` 2 处，另有 `750 / 850 / 650` 等可变字重零星出现（`750` 2 处、`850` 1 处、`650` 1 处）。标题多为 `font-medium`（500），数字多为 `font-medium` / `800` 混用（总览 `todo-list.vue:41` 徽标 `font-weight: 800`）。

### f4. 数字字体（tabular-nums）

- 全仓仅 **3 处**：`src/components/core/text-effect/art-count-to/index.vue:4`（`class="text-g-900 tabular-nums"`，总览卡片数字滚动组件，默认 `separator: ''` 即**无千分位分隔符**，`art-count-to/index.vue:64`）；`src/views/admin/settings/index.vue:1304` 与 `src/views/admin/appCenter/index.vue:1014`（各 1 处 `font-variant-numeric: tabular-nums`）。
- 其余所有数字（表格、统计、图表轴标签）均未设等宽数字；图表轴标签字号 13px、颜色 `#999`（`useChart.ts:66–67`）。

---

## 8. g) 图表清单（ECharts）

### g1. 文件清单（17 个文件含 ECharts）

| 文件 | 角色 |
|---|---|
| `src/hooks/core/useChart.ts` | **核心抽象**：配色、轴线、网格线、tooltip、图例全部集中于此 |
| `src/plugins/echarts.ts`、`src/plugins/index.ts` | ECharts 注册/按需引入 |
| `src/components/core/charts/art-bar-chart/index.vue` | 柱状图（总览“新增成员”在用） |
| `src/components/core/charts/art-line-chart/index.vue` | 折线图（总览“成员增长”在用） |
| `src/components/core/charts/art-ring-chart/index.vue`、`art-donut-chart-card/index.vue`、`art-bar-chart-card/index.vue`、`art-line-chart-card/index.vue` | 环形/卡片类图表 |
| `src/components/core/charts/art-radar-chart/index.vue`、`art-map-chart/index.vue`、`art-k-line-chart/index.vue`、`art-h-bar-chart/index.vue`、`art-dual-bar-compare-chart/index.vue`、`art-scatter-chart/index.vue` | 雷达/地图/K 线/横向柱/双柱对比/散点（模板遗留，总览未用） |
| `src/types/component/chart.ts` | 图表 props 类型 |
| `src/views/admin/analytics/DonutChart.vue`、`LineChart.vue` | **手写 SVG 图表（非 ECharts）**，数据分析页在用，见 g3 |

### g2. `useChart.ts` 核心配置现状

| 配置项 | 现状原文（行号） | 评价 |
|---|---|---|
| 配色 `colors` | `useChart.ts:69–76`：`[primary-light-1, '#4ABEFF', '#EDF2FF', '#14DEBA', '#FFAF20', '#FA8A6C', '#FFAF20']` | **7 色中有重复**（`#FFAF20` 出现两次）；`#EDF2FF` 是极浅灰蓝，弱对比；未与 §3 的状态色收敛 |
| 轴标签 | `useChart.ts:248–256`：`color: '#999'`（`fontColor`）、`fontSize: 13` | 灰 `#999` 偏浅，可提至 `text-g-600` |
| 轴线 | `useChart.ts:220–227`：`lineStyle: isDark ? '#444' : '#EDEDED'` | 已较弱；总览两图另传 `showAxisLine: false`（`active-user.vue:9`、`sales-overview.vue:24`），轴线已隐藏 |
| 网格线 | `useChart.ts:234–241`：`lineStyle: '#EDEDED', 1, 'dashed'` | 已是 1px 虚线，符合“细网格线”方向，只需统一色值进 token |
| 刻度 | `useChart.ts:264–266`：`getAxisTickStyle() → { show: false }` | 已隐藏，好 |
| tooltip | `useChart.ts:271–282`：浅色 `rgba(255,255,255,0.9)` / `borderColor: '#ddd'` / `borderWidth: 1`，文字 `#333` | 边框色 `#ddd` 与描边 token 未统一；无数字格式化 |
| 图例 | `useChart.ts:340–360`：`itemWidth: 12, itemHeight: 12, itemGap: 20`，默认 `position: 'bottom'` | `itemGap: 20` 非 8 倍数，建议改 16 |
| 动画 | `useChart.ts:269` 附近：`animationDuration: 1500`，`animationDelay: idx * 50 + 200` | 1.5 秒偏长，可考虑缩短 |

### g3. 各图表组件现状

- `art-bar-chart/index.vue:20`：默认 `borderRadius: 4`、`barWidth: '40%'`；总览 `active-user.vue:6` 传 `barWidth="50%"`；默认渐变取 `--el-color-primary-light-4 → --el-color-primary`（:56–64），即主色渐变，符合“单主色”方向。
- `art-line-chart/index.vue:26`：默认 `lineWidth: 2.5`、`smooth: true`、`symbol: 'none'`；总览 `sales-overview.vue:19–25` 传 `showAreaColor: true`、`showAxisLine: false`。
- `art-line-chart/index.vue:4`：容器 `w-[calc(100%+10px)]`（+10px 溢出补偿，非 8 倍数）。
- `analytics/DonutChart.vue:25`、`LineChart.vue:6–7`：手写 SVG，线宽 2、面积 `fill-opacity: 0.08`；图例为手写圆点 + `toLocaleString()`（`DonutChart.vue:25`，是全仓少有的千分位格式）；配色由父组件 `analytics/index.vue` 传入，未走 `useChart.ts`，需单独收敛。
- 数字格式：ECharts 侧**无统一 formatter**（无千分位、无单位后缀）；总览两图的 y 轴为原始人数，无“人”单位标注；`ArtCountTo` 默认无分隔符（见 §7 f4）。

---

## 9. h) 文案清单：总览 / 工作台（`src/views/dashboard/console/`）

数据来源核查结论先行：6 个模块全部经 `src/utils/overview.ts` 查真实 Supabase 表/RPC（`profiles / posts / album_photos / love_wall_posts / song_posts / game_profiles / reports / feedbacks / admin_audit_logs`，RPC `admin_presence_summary / admin_client_stats`），**无一处 mock、无一处写死假数字**。`overview.ts:1–7` 明确标注“工作台真实数据查询…只读；失败时返回 null / 抛出”。下表逐条列出全部展示文案。

### h1. `index.vue`（38 行，纯布局，无文案）

无展示文案；仅两个 `ElRow :gutter="20"`（:7、:15），20 非 8 倍数，建议改 16。

### h2. `modules/card-list.vue`（4 张核心统计卡）

| 位置 | 文案原文 | 分类 | 数据来源 | 建议 |
|---|---|---|---|---|
| 卡 1 标题 | 注册成员 | 真实业务 | `loadMemberStats()` → `profiles` 全量计数 | 保留 |
| 卡 1 副文案 | `近 7 天新增 +N` | 真实业务 | 同上，`created_at >= 7 天前` 计数 | 保留；建议补“较上周”对比时再给口径（目前只有近 7 天新增，无上周对比） |
| 卡 2 标题 | 社区动态 | 真实业务 | `posts`（`section='feed'`，未删）计数 | 保留 |
| 卡 2 副文案 | 累计发布 | 真实业务（口径缺失） | 同上累计数 | **待改**：与卡 3 副文案完全重复（见下条），建议改为 `累计发布 · 近 7 天 +N` 或注明口径 |
| 卡 3 标题 | 日常帖子 | 真实业务 | `posts`（`section='daily'`，未删）计数 | 保留 |
| 卡 3 副文案 | 累计发布 | 真实业务（口径缺失） | 同上累计数 | **待改**：与卡 2 重复，建议区分口径（如 `累计发布 · 含置顶 N`）或只留其一 |
| 卡 4 标题 | 相册照片 | 真实业务 | `album_photos` 全量计数 | 保留 |
| 卡 4 副文案 | 累计上传 | 真实业务 | 同上累计数 | 保留；可与卡 2/3 统一为“累计 N”体例 |
| 加载态 | `统计中…`（4 卡初始 hint） | 真实（加载态） | — | 可保留，或统一为 `—` |
| 失败态 | `核心统计读取失败，请刷新页面重试。` | 真实（失败态） | catch 分支 | 保留，是全站少有的合格失败文案 |
| 数字 | `ArtCountTo` 滚动数字，无千分位 | — | — | 建议加千分位分隔符（`separator: ','`，见 §7 f4） |

### h3. `modules/active-user.vue`（新增成员柱状图 + 4 格小统计）

| 位置 | 文案原文 | 分类 | 数据来源 | 建议 |
|---|---|---|---|---|
| 标题 | 新增成员 | 真实业务 | 柱状图 = 近 30 天每日新注册（`profiles.created_at` 分桶） | 保留 |
| 副文案 1 | `近 30 天新增 N 人` | 真实业务 | `loadMemberStats().new30` | 保留；建议补“较前 30 天 ±N”对比（目前无对比口径） |
| 副文案 2 | `每日新注册成员数（近 30 天）` | 真实业务 | 同上 | 保留；x 轴标签为 `M-D`（`last30DayLabels()`），建议注明年份或只在悬停显示完整日期 |
| 小格 1 | 注册成员 | 真实业务 | `profiles` 全量计数 | 保留 |
| 小格 2 | 近 30 天新增 | 真实业务 | `new30` | 与副文案 1 重复展示同一数，**待改**：建议换成“较前 30 天”对比或“本周新增” |
| 小格 3 | 当前在线 | 真实业务 | RPC `admin_presence_summary`，15 秒轮询 | 保留；失败时显示 `—`，符合“拿不到写待接通”精神（目前是 `—`，建议统一为“待接通”文案） |
| 小格 4 | 数据库延迟 | **技术指标，非业务文案** | `admin_client_stats` ping 延迟（`stats.dbMs`），异常显示 `异常` | **待改**：建议移出业务卡片（改放系统页），或换成业务指标如“今日新增”；如保留，失败态应写“待接通”而非 `异常` |
| 失败态 | `（读取失败）` | 真实（失败态） | catch 分支 | 保留 |

### h4. `modules/sales-overview.vue`（成员增长折线图）

| 位置 | 文案原文 | 分类 | 数据来源 | 建议 |
|---|---|---|---|---|
| 标题 | 成员增长 | 真实业务 | 折线 = 近 30 天累计注册成员（`stats.cumulative`） | 保留；文件名 `sales-overview` 是模板残留（销售），建议重命名为 `member-growth.vue` |
| 副文案 | `近 30 天新增 N 人` | 真实业务 | `loadMemberStats().new30` | **待改**：与 `active-user.vue` 副文案 1 **一字重复**，两图并排展示同一数字；建议本卡改为“累计 N 人 · 较上月 +N%”或只留图表 |
| 失败态 | `（读取失败）` | 真实（失败态） | catch 分支 | 保留 |

### h5. `modules/new-user.vue`（最近加入）

| 位置 | 文案原文 | 分类 | 数据来源 | 建议 |
|---|---|---|---|---|
| 标题 | 最近加入 | 真实业务 | 最近 5 名成员（`profiles` 按 `created_at` 倒序，`loadRecentMembers()`） | 保留 |
| 副文案 | 最新注册的成员 | 真实业务 | 同上 | 保留 |
| 表头 | 成员 / 用户名 / 注册时间 | 真实业务 | 同上 | 保留 |
| 注册时间 | `timeAgo()`（刚刚 / N 分钟前 / N 小时前 / N 天前，30 天以上显示日期） | 真实业务 | `overview.ts:10–21` | 保留；注意列宽 `min-width="110"` + `white-space: nowrap`，窄屏下日期可能被截断（此前补查曾见截断现象），建议放宽列宽或改用 `yyyy-MM-dd` |
| 空态 | `暂时还没有新成员` | 真实（空态） | `tableData.length === 0` | 保留 |
| 加载态 | `正在加载…` | 真实（加载态） | — | 保留 |
| 失败态 | `（读取失败）` | 真实（失败态） | catch 分支 | 保留 |

### h6. `modules/dynamic-stats.vue`（最近操作）

| 位置 | 文案原文 | 分类 | 数据来源 | 建议 |
|---|---|---|---|---|
| 标题 | 最近操作 | 真实业务 | 最近 5 条 `admin_audit_logs`（`loadRecentLogs()`） | 保留；文件名 `dynamic-stats` 是模板残留，建议重命名为 `recent-logs.vue` |
| 副文案 | 管理审计记录 | 真实业务 | 同上 | 保留 |
| 行文案 | `{{ 动作 }} {{ 相对时间 }}` | 真实业务 | 同上，`timeAgo()` | 保留；建议补操作人（目前只有动作 + 时间，无“谁做的”） |
| 按钮 | 刷新 | 真实业务 | `refresh()` | 保留 |
| 空态 | `暂无管理操作记录` | 真实（空态） | `list.length === 0` | 保留 |
| 加载态 | `正在加载…` | 真实（加载态） | — | 保留 |
| 失败态 | `（读取失败）` | 真实（失败态） | catch 分支 | 保留 |

### h7. `modules/todo-list.vue`（待处理）

| 位置 | 文案原文 | 分类 | 数据来源 | 建议 |
|---|---|---|---|---|
| 标题 | `待处理（共 N 件）` | 真实业务 | 5 队列计数之和（`loadTodoCounts()`） | 保留；N=0 时不显示括号，好 |
| 副文案 | `五个待处理队列` | **数字写死在文案里** | 队列数固定 5（`labels` 数组写死） | **待改**：数字应由数据派生或去掉，建议改为 `待审核与待处理的队列`，或 `共 5 类` 改为动态 `共 N 类` |
| 行 1 | 表白待审核 | 真实业务 | `love_wall_posts`（`status='pending'`）计数 | 保留；点击跳 `/admin/pending/loveWall` |
| 行 2 | 歌曲待审核 | 真实业务 | `song_posts`（`status='pending'`）计数 | 保留 |
| 行 3 | 段位待审核 | 真实业务 | `game_profiles`（`status='pending'`）计数 | 保留 |
| 行 4 | 举报待处理 | 真实业务 | `reports`（`status='pending'`）计数 | 保留 |
| 行 5 | 反馈未处理 | 真实业务 | `feedbacks`（`status='open'`）计数 | 保留 |
| 计数徽标 | 数字徽标（`#b0404f` 底、`999px` 圆角）/ `无` | 真实业务 | 同上 | 保留；颜色应收进 token（见 §3 b3，`#b0404f` 与 `#be123c` 二选一） |
| 空态 | `全部处理完了，没有积压。` | 真实（空态） | `total === 0` | 保留，是全站少有的好空态文案 |
| 加载态 | `正在统计…` | 真实（加载态） | — | 保留 |
| 失败态 | `（读取失败）` | 真实（失败态） | catch 分支 | 保留 |
| 悬停提示 | `点此打开对应页签` / `对应页签尚未搬过来` | 真实业务 | `to` 是否为空 | 保留 |

### h8. 文案小结（总览页）

- **写死假数据：0 条**。总览页没有 AI 废话式假数字，所有数字均来自 Supabase；初始占位为 `—` / `0`（图表 `Array(30).fill(0)` 首屏先画 30 个 0，数据回来后才替换——技术性假零 1 处，建议首屏先显示加载态而非 0 值图）。
- **待改文案：5 条**：(1) 卡 2/卡 3 副文案“累计发布”重复；(2) `active-user.vue` 小格 2 与副文案重复展示 `new30`；(3) `sales-overview.vue` 副文案与 `active-user.vue` 一字重复；(4) `todo-list.vue`“五个待处理队列”数字写死；(5) `active-user.vue`“数据库延迟”是技术指标不是业务指标。
- **无对比口径**：全部 4 张统计卡 + 2 张图都只有绝对值，无任何“较上周 / 较上月 / 待处理数”对比；按任务要求，拿不到对比数的先写“待接通”，不许编——目前是直接缺失，建议第一批补 `new7 / new30` 的环比口径（`overview.ts` 已有 `since30 / week` 两个时间窗，环比只需再取一个窗）。
- **模板残留文件名**：`sales-overview.vue`（销售总览）、`dynamic-stats.vue`（动态统计）是 Art Design Pro 模板原名，与“成员增长 / 最近操作”不符，建议重命名（只改文件名与 `index.vue` 的 import，不动逻辑）。

### h9. 总览页之外：模板假数据死代码（不在本次改造范围，但应知晓）

- `src/views/dashboard/ecommerce/` 与 `src/views/dashboard/analysis/` 共约 14 个模块文件，全部是模板写死假数据（如 `hot-products-list.vue:93–148` 的“智能手表 Pro 销量 423 / 智能音箱 652”；`top-products.vue:75–80` 的“智能手机 / 笔记本电脑 / 平板电脑”销量全为 `'100'`；`target-vs-reality.vue:51` 的营收数组）。
- 关键核查：`src/router/modules/dashboard.ts` 只注册了 `console / todos / opsStudio` 三个子路由，**`ecommerce` 与 `analysis` 未注册路由，菜单无入口**，属死代码。建议去 AI 味第二批时直接删除这两个目录（删前确认无其他 import，`src/views/admin` 与 `src/views/dashboard` 内无 `from '@/mock'` 引用；`src/mock/` 仅剩 `json/` 与 `upgrade/changeLog.ts` 升级日志，无业务 mock）。
- 另：`index.html` 的 `<title>Art Design Pro</title>` 与 description（“A modern admin dashboard template…”）仍是模板原文，建议改为“Class Memory 管理后台”。

---

## 10. 总览样板页逐卡分析（精读结论）

| 卡片 | 文件 | 数据来源 | 文案定性 | 第一批改什么（只建议） |
|---|---|---|---|---|
| 核心统计 4 卡 | `modules/card-list.vue` | 真实：`loadMemberStats()`（`profiles / posts feed+ daily / album_photos` 计数） | 真实业务；副文案 2 处重复 | 副文案补口径（卡 2/卡 3 去重）；数字加千分位；图标区 `bg-theme/10` 保留单主色 |
| 新增成员柱状图 | `modules/active-user.vue` | 真实：同上 + RPC `admin_presence_summary`（在线数，15 秒轮询） | 真实业务；“数据库延迟” 1 处非业务 | 删“数据库延迟”格或移到系统页；`new30` 去重；在线数失败态 `—` 改“待接通” |
| 成员增长折线图 | `modules/sales-overview.vue` | 真实：`loadMemberStats().cumulative`（近 30 天累计曲线） | 真实业务；副文案与上卡重复 | 副文案改为累计值/环比；文件名重命名 `member-growth.vue` |
| 最近加入 | `modules/new-user.vue` | 真实：`loadRecentMembers()`（最近 5 名） | 真实业务 | 只修列宽截断（`min-width="110"` 放宽）；其余不动 |
| 最近操作 | `modules/dynamic-stats.vue` | 真实：`loadRecentLogs()`（最近 5 条审计日志） | 真实业务 | 补操作人字段；文件名重命名 `recent-logs.vue` |
| 待处理 | `modules/todo-list.vue` | 真实：`loadTodoCounts()`（5 队列计数） | 真实业务；“五个”写死 | 副文案去数字；徽标色 `#b0404f` 收进 token |

共同问题（6 卡通用）：

1. 间距不统一：`active-user.vue:2` 用 `p-4`，其余 5 卡用 `p-5`；`gutter="20"` 两处；卡片高 `h-105 / h-128`（Tailwind 4 动态间距值，26.25rem / 32rem）建议收进 token。
2. 数字无千分位：`ArtCountTo` 默认 `separator: ''`；`active-user.vue` 小格数字直接 `String(n)`；建议全局默认 `separator: ','` + `tabular-nums`（`art-count-to` 已有 `tabular-nums`，其余数字无）。
3. 失败态不统一：5 卡用 `（读取失败）`，`card-list.vue` 另有整行 `核心统计读取失败，请刷新页面重试。`；建议统一为一种失败态 + 刷新按钮。
4. 图表轴线已弱化（两图均 `showAxisLine: false`），网格线已是虚线，图表侧第一批只需做配色收敛与数字格式，不用大改。

---

## 11. 字体结论：Plus Jakarta Sans 能否本地打包离线用

### 结论：目前不能直接用；需新装字体包后才能本地打包离线用（本次审计未联网、未安装）

核查结果（逐项）：

| 核查项 | 结果 |
|---|---|
| `package.json` 是否有字体依赖 | **无**。无 `@fontsource/*`、无 `plus-jakarta-sans`、无任何字体包；`pnpm-lock.yaml` 同样无 |
| `node_modules/` 是否存在 | **本工作区无 `node_modules`**（未安装依赖），无法实查已装包；但 `package.json` + lock 已证明字体包不在依赖清单里 |
| `index.html` 是否有 Google Fonts 外链 | **无**。无 `fonts.googleapis.com` / `fonts.gstatic.com`；`<head>` 只有 favicon、内联防白屏样式与主题初始化脚本 |
| `src/main.ts` 是否 import 字体 | **无**。只 import 了 `tailwind.css` 与 `index.scss` |
| 是否有 `@font-face` | **无**（全仓 grep 0 命中） |
| 现有字体栈 | **未定义**。全仓无全局 `font-family`（见 §7 f1），实际渲染靠 Tailwind preflight 默认系统栈 |

### 实施建议

1. 首选方案（本地打包离线可用）：`pnpm add @fontsource/plus-jakarta-sans`（字体本身为 OFL-1.1 开源许可，可商用、可再分发），在 `main.ts` 里 `import '@fontsource/plus-jakarta-sans/400.css'` 等按需引入字重，并在 Tailwind `@theme` 里声明 `--font-sans: 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif`；同时把等宽数字交给 `tabular-nums`（该字体支持 `tnum` 特性，需在 CSS 里开 `font-variant-numeric: tabular-nums`）。
2. 兜底方案（不装包）：直接用系统无衬线栈 `--font-sans: ui-sans-serif, system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif`，英文与数字仍可做到干净，但拿不到 Plus Jakarta Sans 的字形。
3. 注意：`@fontsource` 安装需联网下载，本次审计按约束未执行；实施时由执行方在联网环境安装并核实包体积（建议只装 400 / 500 / 600 / 700 四个字重，勿全量引入）。
4. 中文仍走系统字体（Plus Jakarta Sans 无中文），字体栈必须中英分开写，勿把中文交给西文字体回落链末端。

---

## 12. 图标复用清单

### 12.1 `@element-plus/icons-vue`（已装 `^2.3.2`，7 个文件在用）

| 文件 | 用法示例 |
|---|---|
| `src/components/core/forms/art-search-bar/index.vue:106` | `import { ArrowUpBold, ArrowDownBold } from '@element-plus/icons-vue'` |
| `src/components/core/forms/art-excel-export/index.vue:25` | `import { Loading } from '@element-plus/icons-vue'` |
| `src/components/core/layouts/art-screen-lock/index.vue:129` | `import { Lock, Unlock } from '@element-plus/icons-vue'`（可直接替换该页 `🔒`） |
| `src/components/core/layouts/art-menus/art-mixed-menu/index.vue:57` | `import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'` |
| `src/views/admin/accounts/index.vue:681` | `import { ArrowDown } from '@element-plus/icons-vue'` |
| `src/components/core/cards/art-image-card/index.vue:51` | `import { Picture, View, ChatLineRound } from '@element-plus/icons-vue'` |
| `src/components/core/layouts/art-global-search/index.vue:299` | `import { Search } from '@element-plus/icons-vue'` |

可直接复用的线性图标候选（同库，按 emoji/符号替换需求）：`Check`（替 `✓`）、`Star` / `StarFilled`（替 `★ ☆`）、`ArrowUp` / `ArrowDown` / `ArrowRight`（替 `↑ ↓ →`）、`Top` / `Bottom`（排序）、`Link` / `Promotion`（外链，替 `↗`）、`Lock`（替 `🔒`）、`Search`、`Refresh`、`User`、`Bell`、`Setting`。该库为线性描边风格，与“极简单色线性图标”要求一致，且已打包进 bundle、离线可用。

### 12.2 `@iconify/vue`（已装 `^5.0.0`，`ArtSvgIcon` 封装，全站主力）

- 封装：`src/components/core/base/art-svg-icon/index.vue:3–7`，`<Icon :icon="icon" />`，`import { Icon } from '@iconify/vue'`；用法示例：总览 `card-list.vue:24` `<ArtSvgIcon :icon="item.icon" class="text-xl text-theme" />`，图标名 `ri:group-line / ri:pie-chart-line / ri:progress-2-line / ri:image-line`。
- 使用规模：`ri:*` 图标名共 **152 处**，约 60+ 个不同图标；高频：`ri:shield-check-line` 6 次、`ri:check-fill` 6 次、`ri:settings-line` 5 次、`ri:money-cny-circle-line` 5 次、`ri:heart-3-line` 5 次、`ri:volume-down-line` 4 次、`ri:close-fill` 4 次、`ri:arrow-right-up-line` 4 次等；另有 1 处 `ix:*` 前缀。
- **关键风险（离线可用性）**：`package.json` 与 `pnpm-lock.yaml` 里**没有任何 `@iconify-json/*` 图标集包**；`src/utils/ui/iconify-loader.ts` 的离线加载代码**全部被注释掉**（`addCollection` 与三行 `import … from '@iconify-json/…'` 均为注释），且该文件未被 `main.ts` 引用。现状是运行时向 Iconify CDN（`api.iconify.design`）按需取图，**弱网/离线下图标会缺失**。改造时如要求离线可用，需 `pnpm add -D @iconify-json/ri` 并取消 `iconify-loader.ts` 的注释、注册集合。
- 可直接复用的线性图标候选（Remix Icon `ri:*-line`，总览/待办/审批类）：`ri:user-line / ri:group-line`（成员）、`ri:pie-chart-line / ri:bar-chart-line / ri:line-chart-line`（统计）、`ri:image-line`（相册）、`ri:message-3-line / ri:message-2-line`（反馈）、`ri:notification-3-line`（广播/公告）、`ri:flag-line / ri:spam-line`（举报）、`ri:check-line / ri:close-line`（审批通过/驳回）、`ri:search-line`（搜索）、`ri:refresh-line`（刷新）、`ri:star-line / ri:star-fill`（收藏）、`ri:external-link-line`（外链）、`ri:arrow-up-line / ri:arrow-down-line / ri:arrow-right-line`（排序/流程）、`ri:lock-line`（锁屏）、`ri:download-line / ri:upload-line`（导入导出）、`ri:time-line`（时间）、`ri:eye-line`（查看）。

### 12.3 备注

- `src/utils/ui/emojo.ts`（含 11 枚 emoji 的注释数组）疑似死代码，全仓未见引用方，建议随 emoji 清理一并删除或确认后删除。
- 图标选型建议：正文/按钮内优先 `@element-plus/icons-vue`（已打包、离线）；菜单与卡片装饰图标沿用 `ri:*-line`（需先落实离线包）；同一含义只用一种来源，不要两套混用。

---

## 13. 实施优先级建议

### 第一批：全局 token + 总览页（先做，改动集中、验证面小）

1. **Spacing token**：`tailwind.css` 的 `@theme` 里加 `--spacing-*`（4 / 8 / 16 / 24 / 32），`admin-consistency.scss` 的 `--admin-action-gap` 并入同一套；总览 `gutter="20"` → 16，`p-5`（20px）→ `p-4`（16px），`active-user.vue` 的 `p-4` 与其余卡对齐。
2. **颜色 token 收敛**：主色二选一固化为默认（建议粉紫 `#B48DF3` 或 `#ec4899`，同步改 `systemMainColor[0]` 与 `--art-primary`）；错误文字二选一（留 `#be123c`，删 `#b0404f` 35 处）；状态色只留 Element Plus 覆盖的一套；中性灰强制走 `--art-gray-*`；核查 `#38291` 疑似笔误。
3. **圆角收敛**：定 2 档（卡片 8px / 控件 6px / 胶囊 999px 保留），`--custom-radius` 默认 12px → 8px，删 11px / 13px / 14px / 20px / 22px 长尾。
4. **字体**：装 `@fontsource/plus-jakarta-sans`（400/500/600/700）并声明 `--font-sans`；全局开 `tabular-nums`；`ArtCountTo` 默认 `separator: ','`；收敛半像素字号（12.5/13.5/11.5/14.5 → 12/13/14）。
5. **总览页 6 卡**：按 §10 表格改 5 条文案（副文案去重 ×2、“五个”去数字、“数据库延迟”移出、首屏假零改加载态）；补环比口径（`overview.ts` 已有 `week / since30` 时间窗，环比只需再取一窗，拿不到的写“待接通”）；`sales-overview.vue` / `dynamic-stats.vue` 重命名；`index.html` 标题改为“Class Memory 管理后台”。
6. **Emoji 第一批**：锁屏 `🔒` → `Lock` 图标；`console.ts` 删 `💯` 与模板彩蛋文案；`★ ☆ / ✓ / ↗` 在总览与高频页先换图标（`opsStudio` 收藏星标 2 处、`release / backups` 外链箭头 6 处）。
7. **图表第一批**：`useChart.ts` 配色去重（删重复 `#FFAF20`）、图例 `itemGap: 20` → 16、轴标签色 `#999` → `text-g-600`；数字加千分位与“人”单位（ECharts tooltip formatter + `ArtCountTo`）。

### 第二批：其余 43 页分组清单（按 V2 九组，每组先 token 后文案）

| 组 | 页签（路由数） | 重点 |
|---|---|---|
| 工作台 | 总览、待办中心、运营指挥台（3 页） | 第一批已覆盖总览；`todos/index.vue` 的 `#b0404f`（2 处）与 `opsStudio/index.vue` 的 `★ ☆ / ↑↓` 符号、`gap: 7px`（`admin-consistency.scss:205`）随第一批收尾 |
| 成员管理 | 成员、账号、角色、分组等（约 6 页） | `accounts/index.vue` 的 `border` 21 处、`#be123c` 分布；成员头像圆角统一 8px |
| 内容管理 | 表白墙、歌声墙、段位、公告、活动、相册等（约 8 页） | `board / songWall / events / loveWall` 的 `border: 1px solid var(--el-border-color)` 收敛为无描边卡片；`events/index.vue:80` 的 `✓` 换图标 |
| 消息与通知 | 广播、沟通中心、通知、邮件等（约 6 页） | `broadcast/index.vue` 的 `border` 26 处、`#ec4899` 粉描边 `rgba(236,72,153,0.12)`（`guestAccess:643 / release:500` 同款）收进 token；`notifications/index.vue:342` 排序箭头换图标 |
| 数据中心 | 数据分析、成员活跃分析、数据变更历史等（约 5 页） | `analytics/` 手写 SVG 图表（`DonutChart / LineChart`）配色与 ECharts 统一；`analytics/index.vue:1308` 的 `font-family: inherit` 清理 |
| 安全与审批 | 审批、举报、审核中心、安全等（约 6 页） | `security/index.vue` 的 `#be123c` 9 处（全仓最多）、`✓` 标记；`reviewCenter / approvals` 的 `✓ 只看…` 系列换图标；`#b0404f` 集中清理 |
| 系统运维 | 系统、备份、定时任务、日志、存储等（约 6 页） | `backups/index.vue` 空态文案已是真实业务、保留；`system/index.vue` 的 `#b0404f`（2 处）与技术指标文案（“数据库延迟”同款）核查 |
| 应用与版本 | 应用中心、原生 App、音乐下载、发布等（约 5 页） | `appCenter/index.vue` 的 `border` 29 处、`tabular-nums` 已有 1 处可作样板；`release/index.vue` 的 `↗` 外链箭头换图标 |
| 系统设置 | 设置、功能开关、邀请码、我的安全等（约 5 页） | `settings/index.vue` 的 `border` 40 处（全仓最多）、`#be123c` 的 `.text-danger` 定义处（:1273）、`#202632` 深色描边（:1297）；`invite/index.vue` 的流程箭头 `→` 统一处理 |

第二批通用收尾项：删 `ecommerce / analysis` 死代码目录（模板假数据，路由已下线）；删 `emojo.ts`（如确认无引用）；`iconify-loader.ts` 取消注释并装 `@iconify-json/ri`（落实图标离线）；全仓 `✓ ★ → ↑ ↓ ↗` 符号字形按 §2 a3 表格分批换图标；`index.html` 标题与 description 改为真实产品名。

---

## 附录：审计方法与可复现命令

- emoji：`rg -P '[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}]' -g '*.vue' -g '*.ts' -g '*.json' -g '*.md' src/`（严格）与宽松符号统计 `rg -o '→|↑|↓|✓|★|☆|↗|⌘|…' src/`。
- 颜色：`rg -o -P '#[0-9a-fA-F]{3,8}\b' -g '*.vue' -g '*.ts' -g '*.scss' -g '*.css' src/` 后归一化去重（大小写统一、3 位展开）。
- 间距：CSS 侧 `rg -o -P '(padding|margin|gap)(-(top|bottom|left|right|x|y))?:\s*[^;}]+' src/` 取 px 数值判 8 整除；Tailwind 侧提取 `(p|m|gap|space-*)-[0-9.]+` 类名 ×4px 判 8 整除。
- 字体：`rg -n 'font-family' src/`；`rg -n 'tabular-nums|font-variant-numeric' src/`；`rg -o -P 'font-size:\s*[^;}]+' src/`。
- 图表：`rg -l 'echarts' -g '*.vue' -g '*.ts' src/` + 精读 `src/hooks/core/useChart.ts`。
- 数据来源：精读 `src/utils/overview.ts`（208 行）与 6 个 console 模块，逐一核对 `supabase.from / supabase.rpc` 调用。
