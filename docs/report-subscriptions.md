# 定时 / 周期报表邮件（工单 #55 新后台大功能第 5 批，wo55-445~453）

概念来源：Metabase 定时订阅（AGPL-3.0），只借概念与产品形态，前端全部自写，没有照搬 Metabase 的代码。详见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 前端做了什么

- 新后台「报表订阅」页签（`src/views/admin/reportSubscriptions/index.vue`，仅超管，归「消息触达」）：
  - wo55-446 订阅管理页「预览本次报表」按钮：调 `admin_preview_report`，弹窗展示本次报表内容（日报 / 周报 / 月报三档口径由后端出）。
  - wo55-447 订阅列表「最近发送」状态：最近发送时间与成功 / 失败（按 `admin_list_report_sends` 实时汇总）。
  - wo55-448 订阅配置区阈值规则设置：指标（今日新增成员 / 今日动态数 / 今日举报与反馈 / 今日活跃成员）+ 比较方式（大于 / 低于均值 × 倍数）+ 倍数。
  - wo55-450 订阅区失败记录「重试」按钮：调 `admin_retry_report_send`。
  - wo55-451 订阅表单订阅人选择：只许超管本人或指定管理员邮箱（下拉候选 = 当前登录用户邮箱 + `admin_member_accounts` 里 role 为 admin / super_admin 的邮箱；无自由输入入口，后端再校验一次）。
  - wo55-452 订阅表单报表类型选择：日报 / 周报 / 月报三档。
  - wo55-453 邮件底部退订链接（文案由后端邮件模板出，前端不写退订文案）+ 订阅区停用开关：调 `admin_set_report_subscription_enabled`。
- 数据分析页「报表订阅」区（wo55-449，`src/views/admin/analytics/index.vue`）：订阅列表、新增（跳页签）/ 停用开关、最近发送记录与打开情况。
- 共享封装：`src/utils/reportSubscriptions.ts`（类型、阈值规则描述、7 个 RPC 封装、后端未部署降级判定）。

## 后端契约（前端按此实现，后端线落地时以此对齐）

后端线并行在做：`report_subscriptions` 表 + 发送记录表、报表生成 RPC、定时发送 Edge Function、阈值加急、失败重试 RPC、退订 token、停用 RPC。**截至本批前端开 PR 时，后端 PR / 迁移尚未落地**（qznb 仓 open PR 里无报表相关项），前端按以下约定先行实现；接口名对不上时以对方最终落地的为准，协调员合 PR 前复核一次。

| RPC | 参数 | 返回 |
| --- | --- | --- |
| `admin_list_report_subscriptions` | 无 | `{ rows: ReportSubscription[], total: number }`（rows 数组本身也可） |
| `admin_create_report_subscription` | `p_recipient_email, p_report_type, p_threshold_rules, p_enabled` | 任意成功体 |
| `admin_update_report_subscription` | `p_id, p_recipient_email, p_report_type, p_threshold_rules` | 任意成功体 |
| `admin_set_report_subscription_enabled` | `p_id, p_enabled` | 任意成功体 |
| `admin_preview_report` | `p_subscription_id` | `{ subject, text, html?, period_label, generated_at }` |
| `admin_list_report_sends` | `p_subscription_id`（null = 全部）, `p_limit` | `{ rows: ReportSend[] }`（rows 数组本身也可） |
| `admin_retry_report_send` | `p_send_id` | `{ ok: boolean, error?: string }` |

字段约定：

- `ReportSubscription`：`id, recipient_email, report_type ('daily' | 'weekly' | 'monthly'), threshold_rules (ThresholdRule[] | null), is_enabled, created_at, updated_at`。
- `ThresholdRule`：`{ metric: 'new_members' | 'posts' | 'reports_feedback' | 'active_members', op: 'gt_avg_multiple' | 'lt_avg_multiple', multiple: number }`。
- `ReportSend`：`id, subscription_id, recipient_email, report_type, status ('sent' | 'failed' | 'pending'), sent_at, opened_at, opens_count, error_message`。
- 打开情况按邮件打开回传统计：`opened_at` 为空即「未打开」。

## 降级行为

后端函数未部署时（PostgREST 42883 / function does not exist），页面顶部显示「后端报表接口尚未部署」提示，列表与发送记录为空，不崩溃；新增 / 预览 / 重试 / 停用会报「后端接口尚未部署」，等后端落库后即可用，无需改前端。

## 未验证

- 全部 8 项均未做真实会话验证：后端未落库，前端只做了 vue-tsc 与 vite build；超管真机验证（新建订阅、预览、阈值编辑、停用、失败重试、数据看板区）等后端落地、PR 合并部署后由用户在手机上验。
- 未伪造会话、未绕过二级 PIN 门做验证。
