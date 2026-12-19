# 定时 / 周期报表邮件（工单 #55 新后台大功能第 5 批，wo55-445~453）

概念来源：Metabase 定时订阅（AGPL-3.0），只借概念与产品形态，前端全部自写，没有照搬 Metabase 的代码。详见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 前端做了什么

- 新后台「报表订阅」页签（`src/views/admin/reportSubscriptions/index.vue`，仅超管，归「消息触达」）：
  - wo55-446 订阅管理页「预览本次报表」按钮：用该订阅的报表类型调 `admin_generate_report`，前端把返回的 metrics / backlog / totals 拼成可读文本弹窗展示（日报 / 周报 / 月报三档口径由后端出）。
  - wo55-447 订阅列表「最近发送」状态：最近发送时间与成功 / 失败（按 `admin_list_report_send_logs` 取最近 50 条后在前端按订阅过滤汇总）；打开情况只看 `opened_at`，有值 = 已打开。
  - wo55-448 订阅配置区阈值加急：单一开关 + 倍数（默认 2，必须 >1），口径固定为「今日举报+反馈 > 前 7 天日均 × 倍数」（wo55-144 口径）。
  - wo55-450 订阅区失败记录「重试」按钮：调 `admin_retry_report_send({ p_log_id })`。
  - wo55-451 订阅表单订阅人选择：只许超管本人或指定管理员邮箱（下拉候选 = 当前登录用户邮箱 + `admin_member_accounts` 里 role 为 admin / super_admin 的邮箱；无自由输入入口，后端再校验一次）。
  - wo55-452 订阅表单报表类型与发送时间：日报 / 周报 / 月报三档；发送时间（默认 08:00，北京时间），周报加 weekday（0=周日 … 6=周六，默认周一），月报加日期（1~28 日，默认 1 日）。
  - wo55-453 邮件底部退订链接（文案由后端邮件模板出，前端不写退订文案）+ 订阅区停用开关：调 `admin_set_report_subscription_enabled`。
- 数据分析页「报表订阅」区（wo55-449，`src/views/admin/analytics/index.vue`）：订阅列表、新增（跳页签）/ 停用开关、最近发送记录与打开情况（只看 `opened_at`）。
- 共享封装：`src/utils/reportSubscriptions.ts`（类型、阈值加急描述、发送时间表述、报表文本拼接、7 个 RPC 封装）。

## 后端契约（以生产库已落地的迁移为准，前端已按落库后端对齐，旧约定作废）

后端以迁移 `20261220020000_report_subscriptions.sql` 落库：表 `report_subscriptions` / `report_send_logs` 与 11 个函数均已在生产库存在。前端按以下真实签名实现：

| RPC | 参数 | 返回 |
| --- | --- | --- |
| `admin_list_report_subscriptions` | 无 | JSON 数组，每项 `id, subscriber_email, report_type, send_time, send_weekday, send_day, threshold_enabled, threshold_multiplier, is_enabled, unsubscribed_at, created_at, updated_at, last_sent_at, last_send_status, last_send_at` |
| `admin_create_report_subscription` | `p_subscriber_email, p_report_type, p_send_time='08:00', p_send_weekday, p_send_day, p_threshold_enabled=true, p_threshold_multiplier=2` | `{ id, unsubscribe_token }`（无 `p_enabled` 参数；新建默认启用，建时选停用需先建再调停用 RPC） |
| `admin_update_report_subscription` | `p_subscription_id, p_subscriber_email, p_report_type, p_send_time, p_send_weekday, p_send_day, p_threshold_enabled, p_threshold_multiplier, p_is_enabled` | `{ ok: true, id }`（null = 不改该项） |
| `admin_set_report_subscription_enabled` | `p_subscription_id, p_enabled` | `{ ok: true, id, is_enabled }` |
| `admin_generate_report` | `p_report_type, p_reference_date=null, p_threshold_multiplier=2` | `{ report_type, period_label, reference_date, period{start,end}, generated_at, metrics, backlog{pending_reports, open_feedbacks}, totals{members, reports}, threshold }`（无 subject / text / html；预览由前端拼文本） |
| `admin_list_report_send_logs` | `p_limit=50` | 数组，每项 `id, subscription_id, subscriber_email, report_type, recipient_email, status, is_urgent, report_date, error_message, retry_count, summary, opened_at, sent_at`（无 subscription 过滤参数、无 opens_count） |
| `admin_retry_report_send` | `p_log_id` | `{ ok, log_id, retry_count }` |

字段约定：

- `ReportSubscription`：`id, subscriber_email, report_type ('daily' | 'weekly' | 'monthly'), send_time, send_weekday, send_day, threshold_enabled, threshold_multiplier, is_enabled, unsubscribed_at, created_at, updated_at, last_sent_at, last_send_status, last_send_at`。
- `ReportSendLog`：`id, subscription_id, subscriber_email, report_type, recipient_email, status ('pending' | 'sent' | 'failed' | 'skipped'), is_urgent, report_date, error_message, retry_count, summary, opened_at, sent_at`。
- 阈值模型：单一开关 `threshold_enabled` + 倍数 `threshold_multiplier`，口径固定为「今日举报+反馈 > 前 7 天日均 × 倍数」；不是多条规则数组。
- 报表 metrics 键名（以迁移各分支的 `jsonb_build_object` 为准）：
  - 日报：`new_members, reports, feedbacks`（昨日窗口）；
  - 周报：`new_members_this_week / _last_week, reports_this_week / _last_week, feedbacks_this_week / _last_week`；
  - 月报：`new_members_mtd, reports_mtd, feedbacks_mtd`。
- 打开情况只按 `opened_at`：有值 = 已打开，空 = 未打开（邮件打开追踪另立项再接）。

## 错误处理

后端已部署上线，不再做“后端未部署”降级判定：调用失败（包括 PostgREST 42883）只意味着调用写错了或后端报错，页面直接展示通用错误提示，不再显示“后端接口暂不可用”横幅、不再把列表置空降级。

## 未验证

- 未做真实会话验证：前端只做了 vue-tsc 与 vite build；超管真机验证（新建订阅、预览、阈值编辑、停用、失败重试、数据看板区）等 PR 合并部署后由用户在手机上验。
- 未伪造会话、未绕过二级 PIN 门做验证。
- 定时发送链路缺口（前端不管，只记现状）：`report-scheduler` Edge Function 源码在 qznb 仓（`supabase/functions/report-scheduler/index.ts`），是否已部署到生产未核实；每小时 POST 该函数的定时触发（cron）在本工作区找不到，未建。
