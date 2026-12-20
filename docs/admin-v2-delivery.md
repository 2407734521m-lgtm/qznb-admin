# 管理后台 V2 结构整合与功能升级 — 交付报告

> 分支：`feat/admin-v2-restructure`（基底 `origin/main` bf5cfa7，PR #34 + PR #35 已合并；推送前由 cd616f0 变基到 bf5cfa7，零冲突）
> 范围：纯前端重组 + 只读新页。未动任何后端 RPC、数据库表、RLS、Edge Function，未产生任何迁移文件，未碰生产数据库。只做本地提交，未 push、未开 PR。

## 一、改了什么

### 1. 路由重组（9 个一级菜单）

- `src/router/modules/dashboard.ts`：“仪表盘”组改名“工作台”，子页为总览（路径不变）+ 新建待办中心 `/dashboard/todos` + 运营指挥台（组件不变，路径由 `/admin/workbench/opsStudio` 改为 `/dashboard/opsStudio`）。
- `src/router/modules/admin.ts`：整文件按新分组重写，引入 `page()` / `group()` 两个本地小工厂（只为少写重复字面量，不改任何路由语义）。新组：成员管理、内容管理、消息与通知、数据中心、安全与审批、系统运维、应用与版本、系统设置；旧「待处理 / 工作台 / 系统与发布」三组整组隐藏保留。
- `src/router/modules/index.ts`：`routeModules` 顺序改为工作台 → 成员管理 → 内容管理 → 消息与通知 → 数据中心 → 安全与审批 → 系统运维 → 应用与版本 → 系统设置，末尾挂三组旧路径保留（隐藏）。
- `src/locales/langs/zh.json`：`menus.dashboard.title` 改为“工作台”；`members` / `messaging` / `content` 三个分组文案改为“成员管理 / 消息与通知 / 内容管理”；新增 `todos`、`data`、`memberActivity`、`securityGroup`、`ops`、`diagnostics`、`files`、`scheduled`、`changes`、`apps`、`settingsGroup`、`featureFlags` 12 个文案 key。
- 每个被移动的页保留一条旧路径隐藏路由（同组件、`isHide:true`、路由名加 `Legacy` 后缀、roles 不变）。`test` 页只保留旧隐藏路由，不进新菜单。个人中心路由（`/system/user-center`）不动。
- `coupleQuiz` 从消息组移到内容管理组（内容型产品后台）；`mySecurity` 从成员组移到安全与审批组；`zhiOrders` 留在消息与通知组内，路径不变。

### 2. 新建 5 页（全部真实数据，不写死假数；失败显示“读取失败”，不把失败当成 0）

| 页 | 路径 | 真实数据来源 |
|---|---|---|
| 统一待办中心 `src/views/admin/todos/index.vue` | `/dashboard/todos` | `loadTodoCounts()` 5 项 + `admin_sensitive_action_requests`（pending 计数）+ `authorized_request_queue`（pending 计数）+ `admin_list_login_anomalies`（pending 总数）+ `zhi_work_orders`（awaiting_confirm / confirmed / in_progress 计数）+ `admin_backup_overview`（最近一次人工备份登记；取不到显示“未统计”）。各行独立读取，某一行失败只标“读取失败”。每行点按跳对应新路径 |
| 成员活跃分析 `src/views/admin/memberActivity/index.vue` | `/admin/data/memberActivity` | `loadMemberStats()`（总成员 / 近 7 日 / 近 30 日新增、30 天每日新增 + 累计曲线，用 analytics 页现成的 `LineChart` 画）+ `admin_member_accounts` 的 `last_sign_in_at` 算沉寂（超 30 天未登录前 20 名；从未登录单独列前 20 名）。表格只显示用户名 / 显示名与最后上线文案，不展示邮箱 |
| 定时任务中心 `src/views/admin/scheduled/index.vue` | `/admin/ops/scheduled` | `listReportSubscriptions` / `listReportSendLogs`（`src/utils/reportSubscriptions.ts`，与报表订阅页同款）+ site_settings 的 `maintenance` 与 `maintenance_schedule` 键（与设置页同款读法）。只汇总展示 + 跳转来源页，页顶写明不新建定时任务 |
| 数据变更历史 `src/views/admin/changes/index.vue` | `/admin/ops/changes` | `listRecordVersions` + `RecordVersionCompare.vue` + `restoreRecordVersion`（与日志页同款，含二次确认与 `logAdminAction('record_version_restore')` 审计）。只展示 `record_versions` 已有数据 |
| 功能开关中心 `src/views/admin/featureFlags/index.vue` | `/admin/settings/featureFlags` | 与设置页共用 `src/utils/featureFlags.ts` 的 12 个开关定义；读 site_settings 的 `feature_<key>` 键；切换复用设置页同款 upsert + 暂停前二次确认 + `logAdminAction('feature_flag_changed')`；维护模式与维护计划只展示状态并链接回设置页 |

### 3. 共享抽取与组件

- `src/utils/featureFlags.ts`（新建）：12 个 `FEATURE_FLAGS` 的 key / 文案从 `settings/index.vue` 内联定义抽成共享常量；`settings/index.vue` 改为 import，行为一字不改。
- `src/components/admin/AdminPageHeader.vue`（新建）：统一标题区（标题 + 说明 + 右侧操作区 slot），5 个新页全部使用；主操作按钮放标题区右侧、ElButton 默认尺寸。
- 新页统一规范：根节点用 `admin-*-page` 类名（吃 `admin-consistency.scss` 的统一排版）；根节点加 `min-width:0`，表格包一层 `overflow-x:auto` 的 div，不许横向溢出；延续现有简洁白色视觉，无深色背景、无廉价 AI 渐变风。
- `diagnostics` 与 `files` 两条新路径只做同组件路由复用，未复制页面文件。

## 二、检查结果

- `npx vue-tsc --noEmit`：通过（0 错误；revert 自动生成的 `components.d.ts`  churn 后重跑仍通过）。
- `npx vite build`：通过（built in 2m 4s；`dist/` 已忽略，不进提交）。
- 路由自查脚本（一次性，`/tmp/admin-v2-route-check.mjs`，不进仓库）：**全部通过**。输出如下：

```text
旧路径共 43 条
PASS  旧路径清单为 43 条
PASS  43 个旧路径全部仍存在于路由表
其中旧路径隐藏保留 24 条，可见保留 19 条
PASS  可见一级分组为 9 个（实测 9：/admin/members, /admin/content, /admin/messaging, /admin/data, /admin/security, /admin/ops, /admin/apps, /admin/settings, /dashboard)
PASS  新分组存在：/dashboard
PASS  新分组存在：/admin/members
PASS  新分组存在：/admin/content
PASS  新分组存在：/admin/messaging
PASS  新分组存在：/admin/data
PASS  新分组存在：/admin/security
PASS  新分组存在：/admin/ops
PASS  新分组存在：/admin/apps
PASS  新分组存在：/admin/settings
PASS  无重名路由名
PASS  无重复子路由路径
PASS  无重复可见菜单项（可见页 47 个）
PASS  新路径 28 条全部可见存在
PASS  全部菜单文案 key 存在于 zh.json
PASS  routeModules 包含 9 个新分组
PASS  routeModules 一级菜单顺序为工作台→成员→内容→消息→数据→安全→运维→应用→设置

路由总数：83（组 12 + 页 71），可见页 47 个，隐藏页 24 个

路由自查全部通过
```

- 权限检查：所有页的 `meta.roles` 与原值逐项一致（映射表 `docs/admin-v2-mapping.md` 第二节逐页列出）；新页角色：待办中心管理员/超管，其余 4 页仅超管（成员活跃分析与数据变更历史依赖仅超管可读的后端；定时任务中心含订阅邮箱隐私数据；功能开关中心与设置页同级）。
- 未动生产数据库，未产生迁移文件，未改任何后端 RPC / 表 / RLS / Edge Function。

## 三、未完成事项

1. **线上核对与真机验证待主代理做**：本次验证边界为构建 + 类型检查 + 路由自查，未启动 dev 服务器做人工点按。需在 admin.qianzhi.pw 上核对：9 组菜单显示、28 条新路径可打开、24 条旧路径仍可打开、普通管理员看不到仅超管页、新 5 页真实数据正常显示、手机端（Android WebView）无横向溢出与布局错位。
2. **网站部署状态**：已核实 release 页内已有 GitHub Actions 部署历史入口（见映射表第四节），故未新建部署状态页，不算未完成，只记在此备查。
3. **`components.d.ts` 自动生成 churn**：构建时会改写 `src/types/import/components.d.ts`（本次除新增 `AdminPageHeader` 一行外其余均为无关删减），已 revert，未进提交；该文件由构建时自动生成。
4. **待办中心里仅超管可见的行**：普通管理员打开时，审批、工单、备份行会因后端权限返回失败而显示“读取失败”（符合“失败明说、不编造”的要求），属于预期表现，不是 bug；如需普通管理员也看到这些数，需后端另给聚合口径，本次未动后端。
5. **沉寂成员口径**：以 `admin_member_accounts` 的 `last_sign_in_at` 为准；该 RPC 需二级 PIN 验证，未验证时沉寂名单区会显示读取失败并提示重验 PIN。
6. **`record_versions` 表目前可能 0 行**：数据变更历史页在无真实改动时显示空态文案，属正常（后端注释亦说明“版本数据要等真实改动发生后才有”）。

## 四、改动文件清单

```text
M  src/locales/langs/zh.json
M  src/router/modules/admin.ts
M  src/router/modules/dashboard.ts
M  src/router/modules/index.ts
M  src/views/admin/settings/index.vue
?? src/components/admin/AdminPageHeader.vue
?? src/utils/featureFlags.ts
?? src/views/admin/todos/index.vue
?? src/views/admin/memberActivity/index.vue
?? src/views/admin/scheduled/index.vue
?? src/views/admin/changes/index.vue
?? src/views/admin/featureFlags/index.vue
?? docs/admin-v2-mapping.md
?? docs/admin-v2-delivery.md
```
