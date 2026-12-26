# 事件 Webhook 对外推送后台前端接线（工单 #55 第 14 批，wo55-529~537）

> 契约唯一依据：后端契约 docs/wo55-big14-webhook-contract.md（qznb 主仓，后端 PR #1198
> 已合并 3c4df3a868e05259bf16663c1ee366168a234b1e，迁移
> 20261226080000_wo55_big14_webhook，生产登记 version 20261226002556、总数 231 条）。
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
  **仅超管**；管理员不调该 RPC（页内提示说明）。
- 新建：`admin_create_webhook_subscription(p_event_types, p_target_url, p_is_enabled)`，
  目标地址须 `https://`、≤2000 字，至少订阅一个事件类型；事件多选
  member_joined（新成员加入）/ report_upheld（举报成立）/ event_full（活动满员）/
  broadcast_published（广播发布）。
- 创建成功页（537）：创建响应里的 `secret` 明文只在成功后本页内存里显示一次，
  卡片写明“订阅已创建，签名密钥只显示一次，请立即复制保存”，附复制按钮；
  切页签或点“知道了”即清掉，刷新页面自然消失；**绝不写文件、不留存、不记日志**。
  丢了只能删掉订阅重建。列表里永远不显示密钥。
- 编辑：点订阅行的“编辑”把该行载入同一表单，保存调
  `admin_update_webhook_subscription(p_id, p_event_types, p_target_url, p_is_enabled)`。
  **仅超管**。
- 开关：行内开关只改 `is_enabled`，调同一 update RPC。**仅超管**。
- 删除：确认后调 `admin_delete_webhook_subscription(p_id)`，删后该订阅不再收事件。
  **仅超管**。
- 测试推送（535）：行内“测试推送”先调 `admin_test_webhook_subscription(p_id)`，
  后端只建一条 pending 测试投递（返回 `{delivery_id, event_type, status: 'pending'}`）；
  前端随后调 emit-webhook 的 `send` 动作立即发出一次，行内当场显示“通（响应码 2xx）”
  或“不通（原因，响应码）”；发送失败但可重试时注明将按退避自动重试。

### 2. 投递记录（536）

- 列表：`admin_list_webhook_deliveries(p_subscription_id=null, p_limit=50, p_offset=0, p_status=null)`，
  返回 `{total, rows}`（数组返回也兼容）；订阅与状态筛选为下拉框
  （全部 = 不传过滤值），分页 50 条。行含 `retry_count`（重试次数）、
  `http_status`（响应码）、`response_summary`（失败原因原文，截断 500 字）。
- 状态：pending 待处理 / sending 发送中 / sent 已送达 / failed 失败（后端无
  success、skipped；筛选传 sent）。
- 重推：失败行点“重推”调 `admin_retry_webhook_delivery(p_id)` 重置回 pending，
  再调 emit-webhook 的 `send` 动作立即发出一次；非失败行后端返回 `{retried:false}`，不重推。

## 权限

- 页面仅 admin / 超管：`my_role()` 含二级 PIN 门，未完成二级 PIN 的管理员会话返回
  `member`，页面只显示提示、不发任何 RPC（后端再校验一次）。
- 订阅的新建 / 改动 / 删除 / 测试推送 / 重推与订阅列表**只许超管**（后端契约 §5，
  2026-12-26 按生产库 information_schema 核实）；管理员只能看投递记录，超管专属
  按钮按 `my_role()` 置灰并说明原因。
- 创建 / 改动把事件引向外部地址，与改邮件发件域同级风险。

## 来源与许可证

Webhook 模型照抄 svix/svix-webhooks（MIT，实查与清单一致；旧路径 `svix/svix` 已 404，
live 仓是 `svix-webhooks`），已由后端移植成 SQL，本仓只调 RPC。
详见 `THIRD_PARTY_NOTICES.md`。

## 已对齐项（2026-12-26 按后端契约最终版 + 生产库 information_schema 核实）

1. 7 个 RPC 的参数名与返回形状：创建响应里密钥字段名是 `secret`（另有
   `secret_fingerprint`，hash 前 12 位；本仓仍三键兼容）；测试推送 RPC 只返回
   `{delivery_id, event_type, status: 'pending'}`，前端随后调 emit-webhook 的 `send`
   动作立即发出，通 / 不通按发送结果显示；投递列表返回 `{total, rows}`。
2. 投递状态值集合：后端是 pending / sending / sent / failed，无 success、skipped；
   筛选传 `sent`，标签“已送达”。（初版写的 success / skipped 已改掉。）
3. 权限口径：创建 / 改动 / 删除 / 测试 / 重推与订阅列表只许超管；投递列表
   admin / 超管。前端超管专属按钮按 `my_role()` 置灰并说明原因。
4. 后端迁移：`supabase/migrations/20261226080000_wo55_big14_webhook.sql`，生产登记
   version 20261226002556、总数 231 条；后端 PR：qznb #1198（已合并
   3c4df3a868e05259bf16663c1ee366168a234b1e）；Edge Function emit-webhook ACTIVE v1；
   排空 cron webhook-emit-1m 每分钟在跑。
5. 本线 PR：qznb-admin #63（分支 feat/wo55-big14-webhook-admin）；后端已合并，
   本线可合并；合并后等 Pages 部署 success 再用 `?v=63` 核对线上。
