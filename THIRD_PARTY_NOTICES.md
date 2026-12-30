# 第三方声明（Third-Party Notices）

本文件记录本仓库中引用、借鉴或改编的第三方项目。按项目规矩：每个来源都要注明**有没有许可证**以及许可证名称；没有许可证的来源一行代码也不抄（用户 2026-12-19 21:23 改定：有没有许可证都抄，但抄时标明每个来源有没有许可证——本文件即执行该规矩）。

本仓库自有代码的许可证见仓库根目录 `LICENSE`（MIT）。

---

## Cachet — 维护模式邮箱订阅（工单 #55 新后台大功能第 1 批，wo55-407~415）

- **来源**：CachetHQ/Cachet，https://github.com/CachetHQ/Cachet
- **有没有许可证**：有，**BSD-3-Clause**（以 v2.4.1 发布版为准）。
- **抄的内容**：v2.4.1 的“邮件订阅者”模型——订阅表 + 邮箱确认 + 退订 + 按确认列表群发。只抄了这个模型与关键设计，已按本站的 Postgres / Vue 适配实现，**没有照搬 Cachet 的 PHP 代码**。
- **实际做法（与原计划的出入）**：生产库里已有本站自建的 `maintenance_notify_emails` 表（2026-10-31 建）与群发函数 `maintenance-notify`（已部署），本批没有新建第二张订阅表，而是在现有表上扩展 `token` / `confirmed_at` / `unsubscribed_at` 三列，并新增发送记录表 `maintenance_notification_logs`、公开 RPC（提交 `submit_maintenance_subscription`、确认 `public_confirm_maintenance_subscription`、退订 `public_unsubscribe_maintenance`）、管理员列表 RPC `admin_list_maintenance_subscribers`（含服务端全量 `counts`）与发送记录 RPC `admin_list_maintenance_send_logs`，以及 Edge Function `maintenance-subscribe`（订阅登记 + 发确认邮件）、`maintenance-notify`（群发，只发已确认且未退订）与 `maintenance-notify-single`（单发），还有新后台「维护订阅」页签（含失败筛选与重试）。详见 `docs/maintenance-subscribers.md`。
- **明确声明未使用的版本**：本批**没有使用 Cachet 3.x 的任何代码**。当前主分支 3.x 使用自定义 Cachet License（source-available，禁止作为独立产品分发），与 v2.4.1 的 BSD-3-Clause 不同，本批与 3.x 无关。
- **许可证原文**：见 Cachet 仓库 v2.4.1 标签下的 LICENSE 文件（BSD-3-Clause）。

### 与 Cachet 无关的本站自有代码

以下均为本站自有代码，与 Cachet 无关，不属于第三方引用：

- `maintenance_notify_emails` 表（2026-10-31 建，本批仅扩展三列）；
- 发送记录表 `maintenance_notification_logs`（本批新建）与公开/管理员 RPC（提交、确认、退订、管理员列表、发送记录）；
- Edge Function `maintenance-notify`（已有，群发）与 `email-dispatch`（本站统一邮件发送函数），以及本批新增的 `maintenance-subscribe`（订阅 + 确认邮件）与 `maintenance-notify-single`（单发）；
- 新后台「维护订阅」页签的前端代码。

---

## PhoenixKit — 登录异常提醒（工单 #55 新后台大功能第 2 批，wo55-416~424）

- **来源**：PhoenixKit（Elixir 包 `phoenix_kit`，Hex），https://hex.pm/packages/phoenix_kit/2.22.9/files/lib/phoenix_kit/users/login_alerts.ex
- **有没有许可证**：有，**MIT**。
- **抄的内容**：新设备登录提醒的模型——登录后做设备指纹比对、新设备发邮件提醒、给管理员写异常提醒、一键下线全部会话。只借了这个模型与关键设计，已按本站的 Postgres / Supabase / Vue 适配实现，**没有照搬 PhoenixKit 的代码**。
- **实际做法（与原计划的出入）**：设备比对与提醒触发在 Edge Function `report-login-device` 里做（它能从请求头读到真实 IP 算网段，PostgREST 调的 RPC 拿不到客户端 IP）；一键下线不调 Supabase Admin API，由 SECURITY DEFINER 的 RPC 直接删 `auth.sessions`；迁移与 Edge Function 在主站 qznb 仓（迁移历史只留一份），新后台本仓只做前端与本文档。详见 `docs/login-anomaly-alerts.md`。
- **明确声明本站自有代码**：`known_devices` / `login_device_events` / `login_revoke_tokens` 三张表、5 个 RPC（异常列表、成员设备、一键下线、处理事件、token 兑换）、Edge Function `report-login-device`、主站登录钩子与 `/revoke-sessions` 落地页、新后台安全防护页签异常列表与成员详情常用设备区，均为本站自有代码；`email-dispatch` 白名单加 `login-alert` 一行与 `email_delivery_logs` 约束补齐（顺带修了 `admin-account` 与 `maintenance-subscribe` 两路邮件一直在日志落库那步 503 失败的缺口）亦属本站自有改动。

---

## PostHog — 成员分群 + 分群消息（工单 #55 新后台大功能第 3 批，wo55-425~434）

- **来源**：PostHog/posthog，https://github.com/posthog/posthog
- **有没有许可证**：有，**MIT（核心，`ee/` 目录商业许可）**。
- **抄的内容**：PostHog Cohorts（分群）的概念与规则组合方式——按字段 + 运算符 + 值的条件行、AND / OR 组合、规则实时算人、不存静态名单。只借了这个概念与规则组合方式，已按本站的 Postgres / Supabase / Vue 适配实现，**没有照搬 PostHog 的代码，不碰 `ee/` 目录**。
- **实际做法（与原计划的出入）**：分群表、8 个 RPC（匹配、按 id 匹配、列表、新建、更新、删除、分群发通知、分群邮件收件人解析）与三条预置种子、发送记录表在主站 qznb 仓（迁移 `supabase/migrations/20261220000000_member_segments.sql`，已应用生产库并验证通过；迁移历史只留一份），新后台本仓只做前端（成员分群页签：分群列表、规则编辑器、实时预览、预置分群区；发通知 / 发邮件选分群见 notifications / bulkEmail 页签）与本文档。详见 `docs/member-segments.md`。
- **明确声明本站自有代码**：`member_segments` 表、`segment_send_logs` 表、8 个分群 RPC（`match_member_segment`、`match_member_segment_by_id`、`admin_list_member_segments`、`admin_create_member_segment`、`admin_update_member_segment`、`admin_delete_member_segment`、`admin_send_notification_to_segment`、`admin_resolve_segment_email_recipients`）、三条预置分群种子、新后台「成员分群」页签与发通知 / 发邮件选分群的前端代码，均为本站自有代码。

---

## Vue Flow — 审批流可视化编辑器（工单 #55 新后台大功能第 4 批，wo55-435~444）

- **来源**：bcakmakoglu/vue-flow，https://github.com/bcakmakoglu/vue-flow
- **有没有许可证**：有，**MIT**。
- **用的内容**：npm 包 `@vue-flow/core`（1.48.2），Vue 3 版画布库：节点拖拽、连线、缩放平移由 core 提供；只引 core，不另加 controls / minimap / background 包（1.48.2 的 core 不再导出 Background，画布背景用 CSS 纯色）。画布、节点面板、属性编辑、列表、校验与保存均为本站自有代码，只按契约格式与 Vue Flow 的节点 / 边格式互转。
- **实际做法（与原计划的出入）**：契约的节点 `type` 是业务类型（submitter / approver / condition / action），Vue Flow 的节点 `type` 是节点组件类型，两者同名不同义：画布里节点组件类型一律用 `default`（默认节点只渲染 `data.label`），业务类型存在 `data.nodeType` 里、颜色用 class 区分，存表前再转回契约格式；`approval_flows` 表与 8 个 RPC 在主站 qznb 仓（后端线），新后台本仓只做前端（审批中心「流程图」页签：画布 + 节点面板 + 属性编辑 + 列表 + 启用开关 + 审批行当前节点）与本文档。

---

## Metabase — 定时 / 周期报表邮件（工单 #55 新后台大功能第 5 批，wo55-445~453）

- **来源**：metabase/metabase，https://github.com/metabase/metabase
- **有没有许可证**：有，**AGPL-3.0**。
- **抄的内容**：Metabase 定时订阅（Subscriptions）的概念与产品形态——按日报 / 周报 / 月报把报表定时发到指定邮箱、阈值命中时加急、失败重试、退订链接。只借了这个概念与产品形态，已按本站的 Postgres / Supabase / Vue 适配实现，**没有照搬 Metabase 的代码**。
- **实际做法（与原计划的出入）**：`report_subscriptions` 表与发送记录表、报表生成 RPC、定时发送 Edge Function、阈值加急、失败重试 RPC、退订 token、停用 RPC 在主站 qznb 仓（后端线并行在做，尚未落库）；新后台本仓只做前端（「报表订阅」页签：订阅列表与最近发送状态、预览本次报表、阈值规则编辑、订阅人 / 报表类型选择、失败重试、停用开关；数据分析页「报表订阅」区）与本文档。前端先行实现：后端函数未部署时页面显示降级提示、不崩溃。详见 `docs/report-subscriptions.md`。
- **明确声明本站自有代码**：新后台「报表订阅」页签与数据分析页「报表订阅」区的前端代码、`src/utils/reportSubscriptions.ts`（RPC 封装与阈值规则描述），均为本站自有代码。

---

## PaperTrail — 审计时间线：前后值对比 + 一键还原（工单 #55 新后台大功能第 6 批，wo55-454~463）

- **来源**：airblade/paper_trail，https://github.com/airblade/paper_trail
- **有没有许可证**：有，**MIT**。
- **抄的内容**：PaperTrail 的“每次改动记改前 / 改后快照 + 可还原”概念——改动时存一份版本（改前值、改后值、字段 diff、操作人、时间），之后可按版本把记录还原到改动之前。只借了这个概念与产品形态，已按本站的 Postgres / Supabase / Vue 适配实现，**没有照搬 PaperTrail 的 Ruby 代码**。
- **实际做法（与原计划的出入）**：生产库实查发现改公告、改活动没有 SECURITY DEFINER 函数（前端直连表改），触发器是唯一能覆盖全部写路径又不改前端调用方式的做法，故公告板（board_messages）与活动（events）走 AFTER UPDATE OR DELETE 触发器记版本，App 公告上下架走 `admin_set_app_announcement_status` 函数内埋点，成员资料走 `admin_update_profile` 函数内埋点，删成员账号走两条删号函数删前快照；成员自改资料（profiles 直连）不在本次埋点内。`record_versions` 表、字段级 diff 函数、还原 RPC（`restore_record_version`，只许超管，关联检查 + 还原本身记一版 + 复用 `log_admin_action_id` 写审计）、列表 RPC（`admin_list_record_versions`，服务端筛选 + 分页）在主站 qznb 仓（迁移 `supabase/migrations/20261220040000_record_versions.sql`，已应用生产库并验证通过；迁移历史只留一份），新后台本仓只做前端（操作日志页签内「版本记录」区：展开对照改前 / 改后、仅超管可见的还原按钮 + 确认弹窗、目标表 / 操作人 / 时间筛选、还原失败原样显示后端文案）与本文档。详见 `docs/record-versions.md`。
- **明确声明本站自有代码**：`record_versions` 表、触发器与埋点、`record_version_diff` / `record_version_insert` / `restore_record_version` / `admin_list_record_versions`、新后台「版本记录」区的前端代码、`src/utils/recordVersions.ts`（RPC 封装与对比值渲染）与 `src/views/admin/logs/RecordVersionCompare.vue`（改前 / 改后对照组件），均为本站自有代码。

---

## FileBrowser Quantum — 附件 / 图片管理（工单 #55 新后台大功能第 7 批，wo55-464~472）

- **来源**：gtsteffaniak/filebrowser，https://github.com/gtsteffaniak/filebrowser
- **有没有许可证**：有，**Apache-2.0**。
- **抄的内容**：FileBrowser Quantum 的文件管理界面思路与交互做法——目录树浏览、按大小 / 时间 / 类型筛选、预览、批量操作、分享链接。只借了这个思路与产品形态，已按本站的 Postgres / Supabase / Vue 适配实现，**没有照搬 FileBrowser Quantum 的 Go 后端与前端代码**。
- **实际做法（与原计划的出入）**：后端是本站自己的 Supabase RPC（主站 qznb 仓迁移 `supabase/migrations/20261220090000_storage_files.sql`，已应用生产库并验证通过）：`list_storage_files`（按桶列文件）、`check_file_references`（查单个文件引用）、`find_duplicate_files`（重复分组）、`list_orphan_files`（孤儿列表）、`delete_storage_files`（删 storage.objects 行，后端复核、被引用的拒绝）、`reassign_file_reference`（改引用到保留文件）、`get_storage_usage`（各桶用量）；新后台本仓只做前端（「附件管理」页签：用量区、文件浏览、孤儿文件、重复文件、预览、批量删除、保留这份）与本文档。目录树说明：后端没有“列子目录” RPC，子目录从当前页文件路径的第一段派生，面包屑 + 子目录 chips 即本页的目录树浏览；分享链接未做——本站附件不对外分享，只做站内预览。详见 `docs/storage-files.md`。
- **明确声明本站自有代码**：7 个存储文件 RPC 与迁移、新后台「附件管理」页签的前端代码、`src/utils/storageFiles.ts`（RPC 封装与类型、大小格式化、预览地址）与 `src/views/admin/storageFiles/index.vue`，均为本站自有代码。

---

## ExcelJS — 全站通用 Excel 导入导出（工单 #55 新后台大功能第 8 批，wo55-473~480）

- **来源**：exceljs/exceljs，https://github.com/exceljs/exceljs
- **有没有许可证**：有，**MIT**（4.4.0，现行稳定版，用 npm 装，不追未发版的 master）。
- **抄的内容**：只借工作簿读写做法——用 ExcelJS 生成带样式的 .xlsx 模板（表头、列宽、必填标色、下拉校验）与解析用户上传的 .xlsx；没有照搬 ExcelJS 仓库的应用代码。
- **实际做法**：后端是本站自己的 Supabase RPC（主站 qznb 仓迁移 `supabase/migrations/20261220093000_excel_import.sql`，已应用生产库并验证通过）：`get_excel_import_spec`（字段清单）、`validate_import_rows`（逐行校验）、`import_event_registrations`（活动报名导入，干跑/正式）、`import_recruit_applications`（招聘申请导入，干跑/正式）；失败明细导出不另建 RPC，前端用校验/导入返回里的失败行出 CSV。新后台本仓只做前端（`src/utils/excelImport.ts`：RPC 封装、ExcelJS 模板生成与解析、失败行 CSV 导出；`src/views/admin/ExcelImportDialog.vue`：活动报名与招聘申请共用的导入弹窗，干跑/正式两段式切换；活动页签与招聘页签的“下载模板 / 导入”入口）。权限：活动导入 admin/超管可见，招聘导入仅超管可见，未完成二级 PIN 的管理员会话 my_role() 返回 member，入口置灰，后端再校验一次。详见 `docs/excel-import.md`。
- **明确声明本站自有代码**：4 个 Excel 导入 RPC 与迁移、新后台导入弹窗与两页签入口的前端代码、`src/utils/excelImport.ts`，均为本站自有代码。

---

## Formbricks — 问卷调查 / 投票系统（工单 #55 新后台大功能第 9 批，wo55-481~490）

- **来源**：formbricks/formbricks，https://github.com/formbricks/formbricks
- **有没有许可证**：有，**AGPL-3.0**。
- **抄的内容**：只借 Formbricks 的问卷模型思路——问题列表（单选 / 多选 / 填空 / 评分 / 排序五种题型）+ 跳转规则 + 匿名限答一次 + 聚合统计。**没有照搬 Formbricks 的任何代码**（一行 AGPL 代码都没抄）。
- **实际做法**：后端是本站自己的 Supabase RPC（主站 qznb 仓迁移 `supabase/migrations/20261220130000_wo55_big9_surveys.sql`，已应用生产库并验证通过；管理员列表补丁迁移 `supabase/migrations/20261220140000_wo55_big9_admin_list_surveys.sql`，后端 PR #1177）：`create_survey`（建问卷 / 投票）、`update_survey`（改问卷，状态只许 draft→open、draft→closed、open→closed）、`admin_list_surveys`（管理员列表，含草稿）、`list_surveys` / `get_survey`（成员读列表与详情）、`submit_survey_response`（提交答案）、`survey_results`（聚合统计，绝不返成员 id）、`close_expired_surveys`（到期自动截止，仅 service_role）；新后台本仓只做前端（「问卷调查」页签：全部状态列表 + 新建问卷 / 投票 + 问题编辑器 + 发布 / 截止 + 统计页，`src/utils/surveys.ts`：RPC 封装与类型、问题校验；`src/views/admin/surveys/index.vue`）。权限：建 / 改 / 列表仅 admin / 超管（走 `my_role()`，含二级 PIN 门，未完成二级 PIN 的管理员会话按成员处理，入口置灰、后端再校验一次）；统计进行中只许管理员与创建人看，其他成员报 42501 results not published，前端文案“结果将于截止后公示”。详见 `docs/surveys.md`。
- **明确声明本站自有代码**：7 个问卷 RPC 与迁移、新后台「问卷调查」页签的前端代码、`src/utils/surveys.ts` 与 `src/views/admin/surveys/index.vue`，均为本站自有代码。

---

## laravel-gamify — 积分 / 徽章 / 等级成长体系（工单 #55 第 11 批，wo55-501~510）

- **来源**：qcod/laravel-gamify，https://github.com/qcod/laravel-gamify
- **有没有许可证**：有，**MIT**（仓库根 `LICENSE.md` 实查与 GitHub API 的 license 字段均为 MIT；**清单里记的 GPL-3.0 是错的，以实查为准**）。
- **抄的内容**：积分账本模型（`reputations` → `point_ledger`）、分值规则（发动态 +20、被点赞 +10、活动签到 +10）、徽章判定（`BadgeType::qualifier()` → 规则 JSON）、徽章同步（通过即解锁、不通过即收回）、等级分段（`config/gamify.php` 的 `badge_levels`：beginner=1 / intermediate=2 / advanced=3）。PHP/Laravel 包无法原样跑在本站 TypeScript + Supabase 架构上，**没有照搬上游的 PHP 代码**，记账与徽章判定已由后端按原样逐行移植成 SQL（主站 qznb 仓迁移 `supabase/migrations/20261220160000_wo55_big11_points.sql`，后端 PR #1186）。
- **实际做法**：新后台本仓只做前端（「成员管理」分组「积分与徽章」页签：账本流水、排行榜、徽章规则展示、仅超管的手动加 / 扣分，`src/utils/points.ts`：RPC 封装与类型；`src/views/admin/points/index.vue`）。读他人账本没有现成 RPC，走 `point_ledger` 表直读（RLS `pl_sel`，按契约 §1.1 放行 PIN 已验证的管理员读全部）；改徽章规则没有后端 RPC，不提供编辑入口。详见 `docs/points-badges.md`。
- **明确声明本站自有代码**：6 个积分 RPC（`award_points`、`recheck_my_badges`、`get_my_ledger`、`list_badges`、`get_member_badges`、`get_points_leaderboard`）与迁移、`member_level` 视图、新后台「积分与徽章」页签的前端代码、`src/utils/points.ts` 与 `src/views/admin/points/index.vue`，均为本站自有代码。

---

## Discourse — 成员信用分 / 信任等级（工单 #55 新后台大功能第 12 批，wo55-511~519）

- **来源**：discourse/discourse，https://github.com/discourse/discourse
- **有没有许可证**：有，**GPL-2.0**（仓库根 `LICENSE.txt` 实查与 GitHub API 的 license 字段均为 GPL-2.0；**清单记的 GPL-2.0 与实查一致**）。
- **抄的内容**：信任等级 0~4 模型（`TrustLevel.levels`：newuser / basic / member / regular / leader）、新人沙盒（新用户默认 0 级）、举报扣分（`SpamRule::AutoSilence` 的举报联动思想）、每日回分（连续无违规加分）、低于阈值自动限制（`UserSilencer` 的禁言思想）、申诉通道（纪律处理可申诉）、3 级宽恕期（近 6 个月无处罚才可到 3 级）。Discourse 是 Ruby on Rails + Ember 栈，无法原样跑在本站 TypeScript + Supabase 架构上，**没有照搬上游的 Ruby / Ember 代码**，模型已由后端按原样逐行移植成 SQL（主站 qznb 仓迁移 `supabase/migrations/20261220170000_wo55_big12_credit.sql`，后端 PR #1188）。Discourse 本身没有数字信用分，分数与阈值（初始 100、举报成立 -10、禁言 -15、每日回分 +2、限制 <60、恢复 ≥70）是本站适配层，数值只进 `credit_settings` 配置表、不进代码。
- **实际做法**：新后台本仓只做前端（「安全与审批」分组「信用分与信任等级」页签：按分数升序的信用分列表、成员变动明细、仅超管的手动调分与锁定等级、配置读值展示，`src/utils/credit.ts`：RPC 封装与类型；`src/views/admin/credit/index.vue`）。改信用配置数值没有后端 RPC，不提供编辑入口。详见 `docs/credit-trust-levels.md`。
- **明确声明本站自有代码**：8 个信用 RPC（`apply_credit_event`、`admin_adjust_credit`、`admin_set_credit_level`、`get_my_credit`、`get_member_credit`、`admin_list_credit`、`member_credit_allows`、`credit_daily_recovery`）与迁移、每日回分 Edge Function、新后台「信用分与信任等级」页签的前端代码、`src/utils/credit.ts` 与 `src/views/admin/credit/index.vue`，均为本站自有代码。

---

## Novu — 多渠道通知路由（工单 #55 新后台大功能第 13 批，wo55-520~528）

- **来源**：novuhq/novu，https://github.com/novuhq/novu
- **有没有许可证**：有，**MIT（核心）**（仓库根 `LICENSE-MIT` 原文即 MIT 全文，Copyright (c) 2019 Noti-fire Apps Ltd.；GitHub API 的 license 字段为 NOASSERTION；仓库另有 `LICENSE-ENTERPRISE` 与 `EE-PACKAGES-LICENSE`，企业包另有许可证，**本批不碰**；**清单记的 MIT（核心）与实查一致**）。
- **抄的内容**：通知路由模型（通知 = 模板 + 收件人 + 渠道优先级，先推 A、失败 fallback 到 B；每个渠道一个 Provider；发送记录统一记）。Novu 是 TypeScript 栈，无法原样跑在本站 Supabase 架构上，**没有照搬上游的应用代码**，模型已由后端按原样逐行移植成 SQL + Edge Function（主站 qznb 仓迁移 `supabase/migrations/20261220180000_wo55_big13_notify.sql`，后端 PR #1190；Edge Function `dispatch-notification`）。默认路由 wechat(1) → qq(2) → email(3) → in_app(4)、渠道启用状态、成员默认偏好是本站适配层，数值只进种子行 / 配置，不进代码。
- **实际做法**：新后台本仓只做前端（「消息与通知」分组「渠道与路由」页：渠道开关、wechat / qq 的 webhook 配置（只许超管）、路由优先级拖拽、发送记录按渠道 / 状态筛选与失败重试，`src/utils/notificationChannels.ts`：RPC 封装与类型；`src/views/admin/notificationChannels/index.vue`；通知中心页加入口链接）。权限：页面仅 admin / 超管（走 `my_role()`，含二级 PIN 门）；wechat / qq 的配置改动只许超管，后端再校验一次。详见 `docs/notify-channels-admin.md`。
- **明确声明本站自有代码**：5 个通知路由 RPC（`admin_list_notification_channels`、`admin_upsert_notification_channel`、`admin_list_notification_routes`、`admin_set_notification_route`、`admin_list_notification_deliveries`）与迁移、分发 Edge Function、新后台「渠道与路由」页的前端代码、`src/utils/notificationChannels.ts` 与 `src/views/admin/notificationChannels/index.vue`，均为本站自有代码。

---

## Svix — 事件 Webhook 对外推送（工单 #55 新后台大功能第 14 批，wo55-529~537）

- **来源**：svix/svix-webhooks，https://github.com/svix/svix-webhooks
- **有没有许可证**：有，**MIT**（GitHub API 的 license 字段为 MIT；注意旧路径 `svix/svix` 已 404，live 仓是 `svix-webhooks`；**清单记的 MIT 与实查一致**）。
- **抄的内容**：Webhook 模型（订阅 = 目标地址 + 订阅事件类型 + 签名密钥；事件发生即投递；每次投递记状态、响应码、失败原因与重试次数；失败可手动重推；测试推送发一条示例事件）。Svix 服务端是 Rust / Go 栈，无法原样跑在本站 Supabase 架构上，**没有照搬上游的服务端代码**，模型已由后端按原样逐行移植成 SQL（主站 qznb 仓迁移 `supabase/migrations/20261226080000_wo55_big14_webhook.sql`，生产登记 version 20261226002556，后端 PR qznb #1198 已合并 3c4df3a8；Edge Function emit-webhook ACTIVE v1）。事件类型集合（member_joined / report_upheld / event_full / broadcast_published）与订阅字段（event_types / target_url / is_enabled）是本站适配层。
- **实际做法**：新后台本仓只做前端（「消息与通知」分组「Webhook 订阅」页：订阅新建 / 编辑 / 开关 / 删除、测试推送（通 / 不通当场显示）、投递记录按订阅与状态筛选与失败重推、创建成功页签名密钥只显示一次，`src/utils/webhookSubscriptions.ts`：RPC 封装与类型；`src/views/admin/webhookSubscriptions/index.vue`）。权限：页面仅 admin / 超管（走 `my_role()`，含二级 PIN 门），后端再校验一次。详见 `docs/webhook-subscriptions-admin.md`。
- **明确声明本站自有代码**：7 个 Webhook RPC（`admin_create_webhook_subscription`、`admin_list_webhook_subscriptions`、`admin_update_webhook_subscription`、`admin_delete_webhook_subscription`、`admin_test_webhook_subscription`、`admin_list_webhook_deliveries`、`admin_retry_webhook_delivery`）与迁移、新后台「Webhook 订阅」页的前端代码、`src/utils/webhookSubscriptions.ts` 与 `src/views/admin/webhookSubscriptions/index.vue`，均为本站自有代码。

---

## Kong — 开放 API（工单 #55 新后台大功能第 15 批，wo55-538~546）

- **来源**：kong/kong，https://github.com/Kong/kong
- **有没有许可证**：有，**Apache-2.0**（仓库根 `LICENSE` 原文即 Apache License 2.0 全文，Copyright 2016-2026 Kong Inc.；GitHub API 的 license 字段为 Apache-2.0；**清单记的 Apache-2.0 与实查一致**）。
- **抄的内容**：开放 API 模型（Consumer 消费者 + key-auth credential 一行 = 一个 Key + rate-limiting 每分钟限额、超限 429 + `RateLimit-Limit` / `RateLimit-Remaining` / `RateLimit-Reset` 头；Key 认 `X-API-Key` 头或 `apikey` 查询参数）。Kong 是 OpenResty/Nginx 网关 + Lua 插件，无法原样跑在本站 Supabase 架构上，**没有照搬上游的网关代码**，模型已由后端按原样逐行移植成 SQL + Edge Function public-api（主站 qznb 仓迁移 `supabase/migrations/20261231020000_wo55_big15_openapi_recycle.sql`，后端 PR 待合并；Edge Function public-api 待部署）。权限范围集合（先只读两项：posts.read 公开动态列表、members.stats 成员统计）与 Key 格式（`cm_live_` + 24 字节随机 hex）是本站适配层；库里只存 SHA-256 哈希（按 539 规格收紧 Kong 的明文存库）。
- **实际做法**：新后台本仓只做前端（「消息与通知」分组「开放 API」页：消费者新建 / 列表、发 Key 表单含权限范围勾选 + 每分钟限额 + 过期时间、Key 明文只显示一次 + 复制、Key 列表 + 吊销、用量按天表 + 429 单列，`src/utils/openApi.ts`：RPC 封装与类型；`src/views/admin/openApi/index.vue`）。权限：页面全部操作只许超管（走 `my_role()`，含二级 PIN 门），后端再校验一次。详见 `docs/open-api-admin.md`。
- **明确声明本站自有代码**：6 个开放 API RPC（`admin_create_api_consumer`、`admin_list_api_consumers`、`admin_issue_api_key`、`admin_list_api_keys`、`admin_revoke_api_key`、`admin_list_api_key_usage`）与迁移、开放 API Edge Function、新后台「开放 API」页的前端代码、`src/utils/openApi.ts` 与 `src/views/admin/openApi/index.vue`，均为本站自有代码。

---

## Directus — 回收站（工单 #55 新后台大功能第 16 批，wo55-547~555）

- **来源**：directus/directus，https://github.com/directus/directus
- **有没有许可证**：有，**MSCL-1.0-GPL**（自 v12.0.0（2026-06-10）起 Monospace Sustainable Core License，source-available、非 OSI 开源、四周年后转 GPL-3.0；**清单记的 MSCL-1.0-GPL 与实查一致**）。MSCL 全文见 https://github.com/directus/directus/blob/main/LICENSE.md。
- **抄的内容**：修订快照模型（每次内容变动记一条快照，删改可按快照恢复）。Directus 是 Node 服务 + 自有 schema，无法原样跑在本站 Supabase 架构上，**没有照搬上游的服务端代码**，模型已由后端按原样逐行移植成 SQL + Edge Function trash-cleanup（主站 qznb 仓迁移 `supabase/migrations/20261231020000_wo55_big15_openapi_recycle.sql`，后端 PR 待合并；Edge Function trash-cleanup 待部署）。Directus 本身没有回收站页，本批的恢复 RPC / 每日清理 / 后台页签 / 成员端找回是清单 550~553 的本站实现；回收站类型集合（动态 / 表白 / 公告 / 照片）与 30 天保留期是本站适配层。
- **实际做法**：新后台本仓只做前端（「内容管理」分组「回收站」页：按类型 / 状态筛选、删除人 / 时间、超期倒计时、单条恢复、批量清空，`src/utils/recycleBin.ts`：RPC 封装与类型；`src/views/admin/recycleBin/index.vue`；另在「应用与版本」分组「应用管理」页的软件公告记录上补了删除按钮，调 trash_delete_content('announcement', id) 进回收站）。权限：列表 admin / 超管，恢复只许删除本人或超管（前端按当前用户 id 比对 deleted_by 置灰），彻底删除与批量清空只许超管，后端再校验一次。详见 `docs/recycle-bin-admin.md`。
- **明确声明本站自有代码**：6 个回收站 RPC（`trash_delete_content`、`restore_trash_item`、`list_my_trash_items`、`admin_list_trash_items`、`admin_purge_trash_item`、`admin_purge_trash_items`）与迁移、每日清理 Edge Function、新后台「回收站」页的前端代码、`src/utils/recycleBin.ts` 与 `src/views/admin/recycleBin/index.vue`，均为本站自有代码。

---

## FreeScout — 工单 SLA 与自动升级（工单 #55 新后台大功能，wo55-574~581）

- **来源**：freescout-help-desk/freescout，https://github.com/freescout-help-desk/freescout
- **有没有许可证**：有，**AGPL-3.0**（GitHub API 的 license 字段为 AGPL-3.0；仓库路径经 API 核实，`freescout-helpdesk/freescout` 为 404；**清单记的 AGPL-3.0 与实查一致**）。
- **抄的内容**：SLA 模型（工单按类型 / 优先级配时限：首次响应、解决；超时前提醒、超时后升级；SLA 达成率进统计）。FreeScout 是 PHP 栈，无法原样跑在本站 TypeScript + Supabase 架构上，**没有照搬上游的 PHP 代码**，模型由后端按原样逐行移植成 SQL + Edge Function（主站 qznb 仓迁移与后端 PR 待后端合并后补）。适用范围经用户 2026-12-26 09:04 确认：SLA 只针对网站后台「给栀的工单」（`zhi_work_orders`），时限、提醒、升级都只针对这些工单；SLA 只管提醒与升级，不自动改工单内容、不自动结单。默认时限普通 24 小时、紧急 4 小时是本站适配层，数值只进配置表、不进代码。
- **实际做法**：新后台本仓只做前端（「给栀的工单」页：每张卡片直接显示的 SLA 行——剩余时间 / 是否超时 / 升级次数与升级记录明细，SLA 配置区，SLA 达成统计区；待办中心 SLA 超时工单置顶行；通知中心新增「工单 SLA 升级」「工单 SLA 提醒」类型标签；`src/utils/workOrderSla.ts`：RPC 封装与类型；`src/views/admin/zhiOrders/index.vue`、`src/views/admin/todos/index.vue`、`src/views/admin/notifications/index.vue`）。权限：页面仅超管（走 `my_role()`，含二级 PIN 门）；SLA 配置改动只许超管，后端再校验一次。详见 `docs/work-order-sla-admin.md`。
- **明确声明本站自有代码**：7 个工单 SLA RPC（`admin_list_work_order_slas`、`admin_upsert_work_order_sla`、`admin_delete_work_order_sla`、`admin_list_work_order_sla_status`、`admin_list_work_order_sla_overdue`、`admin_list_work_order_sla_stats`、`admin_list_work_order_sla_events`，RPC 名待后端契约对齐）与迁移、定时 Edge Function、新后台工单 SLA 相关前端代码、`src/utils/workOrderSla.ts`，均为本站自有代码。
- **用户否决记录（2026-12-26）**：工单页每条工单可展开（默认收起、点展开看全文）用户看了说丑、令以后不要弄了；工单列表按原来正常的样子渲染，不加展开/收起按钮、不改列表结构。本批 SLA 行直接显示在卡片里，不折叠。
