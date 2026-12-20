# 多渠道通知路由后台前端接线（工单 #55 第 13 批，wo55-520~528）

> 契约唯一依据：主站 qznb 仓 `docs/wo55-big13-notify-contract.md`（后端 PR #1190，
> 迁移 `20261220180000_wo55_big13_notify.sql` 已落生产库；Edge Function
> `dispatch-notification` 已部署 v1，`verify_jwt=true`）。
> 本页不自拟 RPC 名、参数名、返回值形状或表名。

## 入口

- 菜单：「消息与通知」分组 → 「渠道与路由」，路由 `/admin/messaging/notificationChannels`，
  组件 `src/views/admin/notificationChannels/index.vue`。
- 通知中心页（`/admin/messaging/notifications`）顶部另有「渠道与路由」按钮，直达本页。

## 三个页签

### 1. 渠道开关

- 列表：`admin_list_notification_channels()`，返回 4 行
  `{channel, display_name, enabled, config, updated_at}`（站内信 / 邮件 / 微信 / QQ）。
- 开关：`admin_upsert_notification_channel(p_channel, p_enabled, p_config=null)`，
  `p_config=null` 时保留旧配置；开关切换只改 `enabled`，不碰配置。
- webhook 配置（仅 wechat / qq 行）：输入框只对超管显示；保存调同一 RPC，
  传 `{webhook_url}`（须 `https://`、≤500 字，后端再校验一次）；清空地址传 `{}`（空对象），
  **不要传 `{webhook_url: ''}`——空串会被后端 `char_length < 1` 校验拒绝**；
  想保留旧地址就不要点保存（或只动开关）。
- 默认状态：in_app / email 启用，wechat / qq 停用（未配 webhook_url）。微信 / QQ 真实送达
  须管理员先填 webhook_url 并由超管打开开关，未配之前这两个渠道分发即跳过，不记失败。

### 2. 路由配置

- 列表：`admin_list_notification_routes()`，按通知类型分组、组内按 `priority` 排序。
- 拖拽：`vue-draggable-plus` 的 `VueDraggable`（仓里已有依赖，`art-table-header` 同款用法），
  每组拖完点「保存此类型路由」调 `admin_set_notification_route(p_notification_type, p_channels)`，
  整型替换该类型的路由行；上移 / 下移按钮是拖拽的等价操作（触屏可用）。
- 新建类型：类型名须 `^[a-z0-9_]{1,64}$`；渠道多选默认含站内信且不可取消——
  路由必须含 `in_app`（保底渠道），不合规后端报 22023。
- 没有该类型路由的通知走 `default` 路由；默认路由 wechat(1) → qq(2) → email(3) → in_app(4)。

### 3. 发送记录

- 列表：`admin_list_notification_deliveries(p_limit=50, p_offset=0, p_channel=null, p_status=null)`，
  返回 `{total, rows, limit, offset}`，行含 `username` / `display_name`；渠道与状态筛选
  为下拉框（全部 = 不传过滤值），分页 50 条。
- 状态四态：pending 待处理 / sent 已送达 / failed 失败 / skipped 已跳过；
  失败原因 `error_code` 文案见 `src/utils/notificationChannels.ts` 的 `errorCodeLabel`。
- 重试：失败行点「重试」调 Edge Function `dispatch-notification` 的 `retry` 动作
  `{action: 'retry', delivery_id}`（`supabase.functions.invoke`，须管理员 JWT），
  用该行存的标题 / 正文 / 链接快照重发同一渠道；非失败行返回 `{retried:false}`，不重发。

## 权限

- 页面仅 admin / 超管：`my_role()` 含二级 PIN 门，未完成二级 PIN 的管理员会话返回
  `member`，页面只显示提示、不发任何 RPC（后端再校验一次）。
- wechat / qq 的 webhook 配置改动只许超管：前端只对超管渲染输入框与保存按钮，
  普通管理员只看到“只许超管配置”与是否已配置。

## 来源与许可证

通知路由模型照抄 novuhq/novu（MIT 核心，实查与清单一致；企业包不碰），
已由后端移植成 SQL + Edge Function，本仓只调 RPC / Edge Function。
详见 `THIRD_PARTY_NOTICES.md`。
