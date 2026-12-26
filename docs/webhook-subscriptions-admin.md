# 事件 Webhook 对外推送后台前端接线（工单 #55 第 14 批，wo55-529~537）

> 契约唯一依据：与后端线共用的任务书契约（RPC 名、事件类型、订阅字段）。
> 后端第一版在写；本页先按契约名做，开 PR 前用 GitHub API 核对后端 PR /
> 契约，有改名按后端最终版对齐再推；后端未合并前不要合并本线 PR。
> 本页不自拟 RPC 名、参数名、返回值形状或表名。

## 入口

- 菜单：「消息与通知」分组 → 「Webhook 订阅」，路由 `/admin/messaging/webhookSubscriptions`，
  组件 `src/views/admin/webhookSubscriptions/index.vue`。
- 路由注册只改 `src/router/modules/admin.ts` 一行（`adminMessagingRoutes` 内，
  紧跟「渠道与路由」），菜单由路由自动生成；另加中英文菜单文案
  `menus.admin.webhookSubscriptions`（`src/locales/langs/zh.json` / `en.json`）。

## 两个页签

### 1. 订阅管理（534 / 535 / 537）

- 列表：`admin_list_webhook_subscriptions()`，返回订阅行
  `{id, event_types, target_url, is_enabled, created_at, updated_at}`（列表不含密钥）。
- 新建：`admin_create_webhook_subscription(p_event_types, p_target_url, p_is_enabled)`，
  目标地址须 `https://`、≤2000 字，至少订阅一个事件类型；事件多选
  member_joined（新成员加入）/ report_upheld（举报成立）/ event_full（活动满员）/
  broadcast_published（广播发布）。
- 创建成功页（537）：创建响应里的 `secret` 明文只在成功后本页内存里显示一次，
  卡片写明“订阅已创建，签名密钥只显示一次，请立即复制保存”，附复制按钮；
  切页签或点“知道了”即清掉，刷新页面自然消失；**绝不写文件、不留存、不记日志**。
  丢了只能删掉订阅重建。列表里永远不显示密钥。
- 编辑：点订阅行的“编辑”把该行载入同一表单，保存调
  `admin_update_webhook_subscription(p_subscription_id, p_event_types, p_target_url, p_is_enabled)`。
- 开关：行内开关只改 `is_enabled`，调同一 update RPC。
- 删除：确认后调 `admin_delete_webhook_subscription(p_subscription_id)`，删后该订阅不再收事件。
- 测试推送（535）：行内“测试推送”调 `admin_test_webhook_subscription(p_subscription_id)`，
  给该订阅发一条测试事件，行内当场显示“通（响应码 2xx）”或“不通（原因，响应码）”。

### 2. 投递记录（536）

- 列表：`admin_list_webhook_deliveries(p_subscription_id=null, p_limit=50, p_offset=0, p_status=null)`，
  返回 `{total, rows, limit, offset}`（数组返回也兼容）；订阅与状态筛选为下拉框
  （全部 = 不传过滤值），分页 50 条。
- 状态：pending 待处理 / sending 发送中 / success（或 sent）已送达 / failed 失败 /
  skipped 已跳过；失败原因 `error` 字段原文显示。
- 重推：失败行点“重推”调 `admin_retry_webhook_delivery(p_delivery_id)`，用原事件
  重新投递一次；非失败行后端返回 `{retried:false}`，不重推。

## 权限

- 页面仅 admin / 超管：`my_role()` 含二级 PIN 门，未完成二级 PIN 的管理员会话返回
  `member`，页面只显示提示、不发任何 RPC（后端再校验一次）。
- 创建 / 改动把事件引向外部地址，与改邮件发件域同级风险；权限口径以后端契约
  最终版为准（待对齐项见下）。

## 来源与许可证

Webhook 模型照抄 svix/svix-webhooks（MIT，实查与清单一致；旧路径 `svix/svix` 已 404，
live 仓是 `svix-webhooks`），已由后端移植成 SQL，本仓只调 RPC。
详见 `THIRD_PARTY_NOTICES.md`。

## 待对齐项（开 PR 前逐项核对后端 PR / 契约，改名就改代码再推）

1. 7 个 RPC 的参数名与返回形状：创建响应里密钥字段名（`secret` / `signing_secret` /
   `webhook_secret`，本仓三键兼容）；测试推送返回（`ok` / `success` / `status_code`，
   本仓多键兼容）；投递列表返回（`{total, rows}` 或数组，本仓两者兼容）。
2. 投递状态值集合：本仓状态筛选传 `pending` / `sending` / `success` / `failed` /
   `skipped`，若后端用 `sent` 代替 `success`，筛选值与标签一并改。
3. 权限口径：创建 / 改动 / 删除是否只许超管（后端定）；若只许超管，前端按钮按
   `my_role()` 置灰并说明原因。
4. 后端迁移号与后端 PR 号：核对后补进本文件与 `THIRD_PARTY_NOTICES.md` 的 Svix 条目
   （迁移文件名、后端 PR 号两处占位）。
5. 后端未合并前不要合并本线 PR；合并后等 Pages 部署 success 再用 `?v=<PR号>` 核对线上。
