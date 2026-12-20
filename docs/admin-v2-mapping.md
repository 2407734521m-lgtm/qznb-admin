# 管理后台 V2 菜单映射表

> 基底：`origin/main` bf5cfa7（PR #34 + PR #35 已合并；2026-12-20 推送前由 cd616f0 变基到 bf5cfa7，PR #35 只改 broadcast / communication / opsStudio 三个文件，与本批 14 个文件零重叠，变基零冲突）。分支：`feat/admin-v2-restructure`。
> 规则：路由名、组件路径、`meta.roles` 一字不改，只改父级分组与子路径；每个被移动的页保留一条旧路径隐藏路由（同组件、`isHide:true`、路由名加 `Legacy` 后缀、roles 不变），旧 URL 永远能打开。`test` 页不进任何新菜单，只保留旧隐藏路由。

## 一、新一级菜单（9 组）

| # | 一级菜单 | 路由父路径 | 子页数 |
|---|---|---|---|
| 1 | 工作台 | `/dashboard` | 3（总览、待办中心、运营指挥台） |
| 2 | 成员管理 | `/admin/members` | 3 |
| 3 | 内容管理 | `/admin/content` | 15 |
| 4 | 消息与通知 | `/admin/messaging` | 7 |
| 5 | 数据中心 | `/admin/data` | 3 |
| 6 | 安全与审批 | `/admin/security` | 5 |
| 7 | 系统运维 | `/admin/ops` | 5 |
| 8 | 应用与版本 | `/admin/apps` | 3 |
| 9 | 系统设置 | `/admin/settings` | 3 |

可见页共 47 个 = 旧 43 页（test 除外全部可见）+ 新建 5 页。旧一级分组「待处理 / 工作台 / 系统与发布」整组隐藏保留，不显示在菜单里。

## 二、43 个旧页逐个映射

状态说明：**已迁移** = 新路径可见 + 旧路径隐藏保留；**已保留** = 路径不变、仍在可见菜单；**新建** = V2 新增页；**仅隐藏保留** = 不进新菜单。

### 工作台

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/dashboard/console`（总览） | `/dashboard/console` | 随父组（管理员/超管） | 已保留 |
| `/admin/workbench/opsStudio`（运营指挥台） | `/dashboard/opsStudio` | 管理员/超管 | 已迁移 |

### 成员管理

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/members/accounts`（成员管理） | 不变 | 仅超管 | 已保留 |
| `/admin/members/segments`（成员分群） | 不变 | 管理员/超管 | 已保留 |
| `/admin/members/invite`（邀请码） | 不变 | 管理员/超管 | 已保留 |
| `/admin/members/mySecurity`（账户安全） | `/admin/security/mySecurity` | 管理员/超管 | 已迁移 |

成员导入导出已在 `accounts` 页内（导出当前筛选 CSV / JSON、导出沉寂成员 CSV、导出选中 CSV），经核实不另建页。

### 内容管理

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/pending/reviewCenter`（审核中心） | `/admin/content/reviewCenter` | 管理员/超管 | 已迁移 |
| `/admin/pending/moderate`（审核） | `/admin/content/moderate` | 管理员/超管 | 已迁移 |
| `/admin/pending/loveWall`（表白墙） | `/admin/content/loveWall` | 管理员/超管 | 已迁移 |
| `/admin/pending/songWall`（歌声墙） | `/admin/content/songWall` | 管理员/超管 | 已迁移 |
| `/admin/pending/game`（段位） | `/admin/content/game` | 管理员/超管 | 已迁移 |
| `/admin/pending/feedback`（反馈） | `/admin/content/feedback` | 管理员/超管 | 已迁移 |
| `/admin/content/board`（公告） | 不变 | 管理员/超管 | 已保留 |
| `/admin/content/events`（活动） | 不变 | 管理员/超管 | 已保留 |
| `/admin/content/contentManager`（内容管理） | 不变 | 管理员/超管 | 已保留 |
| `/admin/content/surveys`（问卷调查） | 不变 | 管理员/超管 | 已保留 |
| `/admin/content/recruit`（招聘管理） | 不变 | 仅超管 | 已保留 |
| `/admin/content/cardsAdmin`（圣诞贺卡后台） | 不变 | 仅超管 | 已保留 |
| `/admin/messaging/coupleQuiz`（情侣问答） | `/admin/content/coupleQuiz` | 仅超管 | 已迁移 |
| `/admin/content/musicShared`（音乐共享账号） | 不变 | 管理员/超管 | 已保留 |
| `/admin/content/musicDownloads`（音乐下载记录） | 不变 | 管理员/超管 | 已保留 |

`coupleQuiz` 从消息组移过来：它是内容型产品后台，不是消息。

### 消息与通知

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/messaging/communication`（沟通中心） | 不变 | 管理员/超管 | 已保留 |
| `/admin/messaging/notifications`（通知中心） | 不变 | 管理员/超管 | 已保留 |
| `/admin/messaging/broadcast`（广播） | 不变 | 管理员/超管 | 已保留 |
| `/admin/messaging/bulkEmail`（批量邮件） | 不变 | 管理员/超管 | 已保留 |
| `/admin/messaging/zhiOrders`（给栀的工单） | 不变 | 仅超管 | 已保留 |
| `/admin/messaging/maintenanceSubscribers`（维护订阅） | 不变 | 仅超管 | 已保留 |
| `/admin/messaging/reportSubscriptions`（报表订阅） | 不变 | 仅超管 | 已保留 |

发送历史已在 `notifications`（最近最多 200 条记录）与 `bulkEmail`（`admin_email_campaign_history` 邮件历史）内，经核实不另建页。`zhiOrders` 未在任务原文的消息分组清单里点名，但按“不得因菜单调整造成原有功能丢失”留在消息与通知组内，路径不变。

### 数据中心

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/workbench/analytics`（数据分析） | `/admin/data/analytics` | 仅超管 | 已迁移 |
| `/admin/system/appClickStats`（软件点击统计） | `/admin/data/appClickStats` | 管理员/超管 | 已迁移 |

### 安全与审批

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/pending/approvals`（审批中心） | `/admin/security/approvals` | 仅超管 | 已迁移 |
| `/admin/pending/authorizedRequests`（开盒队列） | `/admin/security/authorizedRequests` | 管理员/超管 | 已迁移 |
| `/admin/system/security`（安全防护） | `/admin/security/security` | 仅超管 | 已迁移 |
| `/admin/system/logs`（日志） | `/admin/security/logs` | 管理员/超管 | 已迁移 |
| `/admin/members/mySecurity`（账户安全） | `/admin/security/mySecurity` | 管理员/超管 | 已迁移 |

### 系统运维

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/system/system`（安全与监控） | `/admin/ops/diagnostics`（故障诊断中心，同组件新路径） | 仅超管 | 已迁移 |
| `/admin/system/backups`（备份与恢复） | `/admin/ops/backups` | 仅超管 | 已迁移 |
| `/admin/system/storageFiles`（附件管理） | `/admin/ops/files`（文件资产管理，同组件新路径） | 仅超管 | 已迁移 |

### 应用与版本

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/system/appCenter`（应用管理） | `/admin/apps/appCenter` | 管理员/超管 | 已迁移 |
| `/admin/system/nativeAppCenter`（原生版发布管理） | `/admin/apps/nativeAppCenter` | 管理员/超管 | 已迁移 |
| `/admin/system/release`（版本发布） | `/admin/apps/release` | 仅超管 | 已迁移 |

### 系统设置

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/system/settings`（设置） | `/admin/settings/settings` | 仅超管 | 已迁移 |
| `/admin/system/guestAccess`（游客管理） | `/admin/settings/guestAccess` | 管理员/超管 | 已迁移 |

### 仅隐藏保留

| 旧路径 | 新路径 | 角色 | 状态 |
|---|---|---|---|
| `/admin/system/test`（测试） | 无（不进新菜单，只保留旧隐藏路由） | 仅超管 | 仅隐藏保留 |

### 新建 5 页

| 新路径 | 角色 | 状态 |
|---|---|---|
| `/dashboard/todos`（待办中心） | 管理员/超管 | 新建 |
| `/admin/data/memberActivity`（成员活跃分析） | 仅超管 | 新建 |
| `/admin/ops/scheduled`（定时任务中心） | 仅超管 | 新建 |
| `/admin/ops/changes`（数据变更历史） | 仅超管 | 新建 |
| `/admin/settings/featureFlags`（功能开关中心） | 仅超管 | 新建 |

## 三、重复页面 / 组件清单——已有能力、只补入口、不重复造轮子

| # | 能力 | 已有位置与证据 | V2 做法 |
|---|---|---|---|
| 1 | 待办聚合 | `src/utils/overview.ts` 的 `loadTodoCounts()`（表白 / 歌曲 / 段位 pending、举报 pending、反馈 open）+ `src/views/dashboard/console/modules/todo-list.vue` | 新建 `/dashboard/todos` 只做聚合，复用 `loadTodoCounts()`，另加审批 / 开盒 / 登录异常 / 工单 / 备份 5 行，各取对应页已有查询办法 |
| 2 | 成员统计 / 沉寂成员 | 同一文件的 `loadMemberStats()`（30 天每日新增分桶 + 累计）；`accounts` 页的 `admin_member_accounts` 数据含 `last_sign_in_at`，且该页已有沉寂成员导出 | 新建 `/admin/data/memberActivity` 复用两者画趋势、算沉寂，不另建统计后端 |
| 3 | 故障诊断 | `src/views/admin/system/index.vue` 已是健康检查页（DB ping、`my_role`、site_settings、`admin_audit_logs`、`admin_presence_summary`、`backup_logs`、`admin_security_overview`、`admin_backup_overview`、`admin_email_campaign_history`、`admin_resource_usage`） | 只补入口：新路径 `/admin/ops/diagnostics` 复用同一组件，菜单文案改为“故障诊断中心”，旧路径保留隐藏；不复制页面文件 |
| 4 | 定时任务 | `reportSubscriptions` 页（定时 / 周期报表邮件，`src/utils/reportSubscriptions.ts`）+ `settings` 页的 `maintenance_schedule`（site_settings 键） | 新建 `/admin/ops/scheduled` 只汇总展示 + 跳转来源页，页顶写明不新建定时任务，不新增任何定时后端 |
| 5 | 数据变更历史 | `src/views/admin/logs/index.vue` 已有 `record_versions`（`src/utils/recordVersions.ts` 的 `listRecordVersions` / `restoreRecordVersion` + `RecordVersionCompare.vue`，含一键恢复 + 审计） | 新建 `/admin/ops/changes` 复用同一套列表、对比与恢复写法，只补独立入口，不另建表 |
| 6 | 文件资产 | `src/views/admin/storageFiles/index.vue` 已有孤儿文件检测、引用检查、重复文件、批量删除（后端复核被引用拒绝） | 只补入口：新路径 `/admin/ops/files` 复用同一组件，菜单文案改为“文件资产管理”，旧路径保留隐藏；不复制页面文件 |
| 7 | 功能开关 | `src/views/admin/settings/index.vue` 已有“全站功能开关中心”（12 个 `FEATURE_FLAGS` 开关 + 维护模式 + 维护计划） | 12 个开关的 key / 文案抽成 `src/utils/featureFlags.ts` 共享常量（settings 页改为 import，行为一字不改）；新建 `/admin/settings/featureFlags` 用同一常量读写，维护计划只展示状态并链接回设置页 |

另：`security` 页已有登录异常监控（`admin_security_overview` + `admin_list_login_anomalies` + `admin_handle_login_anomaly`）；`backups` 页已有自动备份 / 恢复点 / 人工备份登记，并明确写了“自动备份只做数据库导出，Storage 对象需另外导出”——新页面不把数据库备份说成 Storage 备份。

## 四、网站部署状态核实结果

**已核实：网站部署状态入口已存在，不需新建页。** `src/views/admin/release/index.vue` 已有“当前构建版本、GitHub Actions 部署历史与状态”，含最近一次部署（结论 / 状态 / 提交）、当前页面构建与最新部署不一致的提醒横幅。V2 把 `release` 页整体移入“应用与版本”组（`/admin/apps/release`），部署状态随之归入该组。结论：任务原文“先核实 appCenter / release 页内是否已有网站部署状态入口；如果没有，不要凭空编一个部署状态页”——核实结果为已有，故未新建部署状态页。
