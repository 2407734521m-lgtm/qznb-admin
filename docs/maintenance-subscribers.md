# 维护模式邮箱订阅 — 接口说明

工单 #55 新后台大功能第 1 批（wo55-407~415）。来源模型：Cachet v2.4.1 的“邮件订阅者”模型（订阅表 + 邮箱确认 + 退订 + 按确认列表群发），许可证 BSD-3-Clause；只抄模型与关键设计，已按本站 Postgres / Vue 适配，没有照搬 Cachet 的 PHP 代码。第三方声明见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 与原计划的出入（本批实际做法）

- 生产库里已有本站自建的 `maintenance_notify_emails` 表（2026-10-31 建）与群发函数 `maintenance-notify`（已部署），本批**没有新建第二张订阅表**，而是在现有表上扩展 `token` / `confirmed_at` / `unsubscribed_at` 三列。
- 迁移文件：`supabase/migrations/20261219214500_maintenance_subscribers_cachet.sql`（wo55-407/409/410/413：表扩展 + 发送记录表 + 4 个 RPC）；`admin_list_maintenance_subscribers` 的全量 `counts` 键是本批后续补的（见下）。
- 新增 Edge Function：`supabase/functions/maintenance-notify-single/index.ts`（wo55-412：单独发恢复通知）。
- 新后台新增「维护订阅」页签，调下面的管理员 RPC 与 `maintenance-notify-single`；wo55-415 补了服务端全量统计、发送记录「只看失败」筛选与失败重试（单发「重试」按钮、群发「重试失败」按钮）。
- 旧数据处理：迁移时给已有行补 `token`（随机 UUID）并把 `confirmed_at` 回填为 `created_at`，即旧表单登记的邮箱视为已确认，现有群发行为不变。
- 提交 RPC `submit_maintenance_subscription` 在本仓迁移里，Edge Function `maintenance-subscribe` 在本仓 `supabase/functions/`；确认/退订公开页（`/maintenance/confirm`、`/maintenance/unsubscribe`）与订阅表单在主站 qznb 仓；行为见下。

## 表

### `public.maintenance_notify_emails`（订阅表，已有，本批扩展）

| 列 | 类型 | 含义 |
| --- | --- | --- |
| `id` | bigint（自增主键） | 订阅编号；`maintenance-notify-single` 的入参就是它 |
| `email` | text | 订阅邮箱（访客在主站维护页留下的） |
| `created_at` | timestamptz | 登记时间；管理员列表里以 `subscribed_at` 这个名字返回 |
| `token` | text（本批新增，非空，唯一索引） | 确认/退订链接里的凭证；每个订阅者一个随机 UUID |
| `confirmed_at` | timestamptz（本批新增，可空） | 邮箱确认时间；为空表示待确认。旧行迁移时回填为 `created_at` |
| `unsubscribed_at` | timestamptz（本批新增，可空） | 退订时间；非空表示已退订，不再发信 |

索引：`token` 唯一索引；`(confirmed_at, unsubscribed_at)` 复合索引（供按状态筛选）。

### `public.maintenance_notification_logs`（发送记录表，本批新建）

记录单发与个别通知的发送结果。**批量恢复群发不走这张表，仍走 `email_delivery_logs`（`category = 'maintenance_recovery'`）**，见 `admin_list_maintenance_send_logs`。

| 列 | 类型 | 含义 |
| --- | --- | --- |
| `id` | bigint（自增主键） | 记录编号 |
| `subscriber_email` | text | 收件邮箱 |
| `kind` | text，只能是 `individual` / `recovery` / `confirm` | 发送种类：`individual` = 管理员单独发的恢复通知（本批唯一实际写入的值）；`recovery` / `confirm` 预留给以后用 |
| `status` | text | `sent`（已发）或 `failed`（失败） |
| `provider_message_id` | text，可空 | 邮件服务商返回的消息 ID（成功时记，失败时为空） |
| `error_code` | text，可空 | 失败原因码（成功时为空），如 `email_dispatch_http_500` |
| `actor_id` | uuid，可空 | 操作管理员的用户 ID |
| `created_at` | timestamptz，默认当前时间 | 记录时间 |

权限：已开 RLS，但 `public` / `anon` / `authenticated` 全部被 revoke——任何人不许直读直写，只有 service role 的 Edge Function 写入、管理员 RPC 读取。

## RPC

全部是 `SECURITY DEFINER`、`set search_path = ''`、函数体内表名带 `public.` 前缀，照抄 qznb 仓现有公开 RPC 的授权写法。管理员类先 `revoke` 再 `grant`。

### `submit_maintenance_subscription` → jsonb（本仓迁移）

- **谁能调**：任何人（公开 RPC）。访客在主站维护页提交邮箱时调它。
- **行为**：在 `maintenance_notify_emails` 写一行（生成唯一 `token`，`confirmed_at` 为空即待确认），随后由 Edge Function `maintenance-subscribe` 发确认邮件；访客点邮件里的确认链接才算确认，未确认前不会收到恢复通知。

### `public_confirm_maintenance_subscription(p_token text)` → jsonb

- **谁能调**：任何人（`anon` 与 `authenticated` 均有 EXECUTE 权限）。访客点确认邮件里的链接时调它。
- **参数**：`p_token`——订阅者唯一的 token。
- **返回值**：
  - `{ "ok": true }`——确认成功；
  - `{ "ok": true, "already": true }`——已经确认过，重复点链接也返回这个；
  - `{ "ok": false, "error": "链接无效或已退订" }`——token 为空、查不到、或已退订。
- **行为**：把 `confirmed_at` 写成当前时间。已退订的不能再确认。

### `public_unsubscribe_maintenance(p_token text)` → jsonb

- **谁能调**：任何人（`anon` 与 `authenticated` 均有 EXECUTE 权限）。访客点退订链接时调它。
- **参数**：`p_token`——订阅者唯一的 token。
- **返回值**：
  - `{ "ok": true }`——退订成功；
  - `{ "ok": true, "already": true }`——已经退订过；
  - `{ "ok": false, "error": "链接无效" }`——token 为空或查不到。
- **行为**：把 `unsubscribed_at` 写成当前时间。退订后确认链接失效。

### `admin_list_maintenance_subscribers(p_search text, p_status text, p_limit int, p_offset int)` → jsonb

- **谁能调**：仅管理员（`my_role()` 为 `admin` 或 `super_admin`；否则报 `42501 forbidden: admin only`）。`authenticated` 有 EXECUTE 权限，函数内再验角色。
- **参数**（都有默认值，可只传部分）：
  - `p_search text`，默认 `null`——按邮箱模糊搜（`ilike %…%`），空表示不过滤；
  - `p_status text`，默认 `'all'`——`all`（全部）/ `pending`（待确认：`confirmed_at` 为空且未退订）/ `confirmed`（已确认且未退订）/ `unsubscribed`（已退订）；
  - `p_limit int`，默认 `50`——每页条数，强制夹在 1~100 之间；
  - `p_offset int`，默认 `0`——跳过条数。
- **返回值**：`{ "total": <符合条件的总数>, "counts": { "toNotify": <待通知全量>, "confirmed": <已确认全量>, "pending": <待确认全量>, "unsubscribed": <已退订全量> }, "rows": [ { "id", "email", "subscribed_at", "confirmed_at", "unsubscribed_at" } ] }`，按 `created_at` 倒序。注意列表里登记时间叫 `subscribed_at`，对应表里的 `created_at`。
  - `counts` 是**全量计数**，只受 `p_search` 影响，不受 `p_status` / `p_limit` / `p_offset` 影响；其中 `toNotify` = 已确认且未退订的人数（与 `confirmed` 同值，即群发实际可发的人数）。新后台统计卡直接用它；「待通知」筛选与「已确认」筛选是同一批人。
  - 旧版返回值没有 `counts` 键时，新后台退回抽样逻辑（取最近 100 行在前端分状态数），不报错。

### `admin_list_maintenance_send_logs(p_limit int)` → jsonb

- **谁能调**：仅管理员（`my_role()` 为 `admin` 或 `super_admin`；否则报 `42501 forbidden: admin only`）。
- **参数**：`p_limit int`，默认 `50`——每类最多返回条数，强制夹在 1~100 之间。
- **返回值**：`{ "dispatch": […], "singles": […] }`，两类都按时间倒序：
  - `dispatch`——批量恢复群发的记录，取自 `email_delivery_logs`（`category = 'maintenance_recovery'`），每条含 `event_key` / `status` / `provider_message_id` / `created_at` / `updated_at`；
  - `singles`——单发记录，取自 `maintenance_notification_logs`，每条含 `subscriber_id` / `subscriber_email` / `kind` / `status` / `provider_message_id` / `error_code` / `created_at`。其中 `subscriber_id` 是该订阅在 `maintenance_notify_emails` 里的编号；新后台对 `status = 'failed'` 且有 `subscriber_id` 的单发行显示「重试」按钮（见下节）。

## 新后台失败重试（wo55-415）

- **只看失败**：发送记录区一个开关，同时过滤群发与单发两张表，只留 `status = 'failed'` 的行；关掉恢复全部。
- **单发重试**：单发记录里 `status = 'failed'` 且有 `subscriber_id` 的行，操作列有「重试」按钮；点后二次确认（ElMessageBox），调 `maintenance-notify-single`（`{ "subscriber_id": 该行编号 }`），成功与失败都用 ElMessage 提示，成功后刷新列表与记录。失败的单发订阅行仍在名单里（只有成功才删除），所以能再发一次。
- **群发重试失败**：群发记录上方有「重试失败」按钮，点后二次确认，调 `maintenance-notify`（`body: {}`）；服务端只重发给上次失败后仍留在名单里的订阅者。重试次数上限（3 次）由服务端 `maintenance-notify` 强制，前端不计数，按钮文案也不承诺无限重试。

## Edge Function

### `maintenance-notify`（已有，群发）

- 主站维护页订阅表单登记的邮箱都存在 `maintenance_notify_emails`；设置页（`src/views/admin/settings/index.vue`）点发送恢复通知时调它，`body: {}`。
- 只发给已确认订阅者：只发 `confirmed_at` 非空且 `unsubscribed_at` 为空的行；失败的行仍留在名单里，可由新后台「重试失败」按钮重发（见上节）。
- 重试次数上限（3 次）由本函数服务端强制，前端不计数。
- 发送走本站统一邮件函数 `email-dispatch`，群发记录记在 `email_delivery_logs`（`category = 'maintenance_recovery'`）。

### `maintenance-notify-single`（本批新增，单独发）

给某一个订阅者单独发一次恢复通知。新后台「维护订阅」页签的单发按钮调它。

- **调用**：`POST /functions/v1/maintenance-notify-single`，请求头必须带登录用户的 `Authorization: Bearer …`。
- **权限**：登录后调 `my_role()`，仅 `admin` / `super_admin` 能发；非管理员返回 403。
- **入参**：`{ "subscriber_id": <订阅编号，整数> }`（对应 `maintenance_notify_emails.id`）。
- **前置检查**（按顺序，任一不通过即返回错误、不发信）：
  1. 订阅不存在 → 404；
  2. 已退订（`unsubscribed_at` 非空）→ 409；
  3. 网站仍在维护中 → 409。判断口径与 `public_guest_landing_data()` 一致：读 `site_settings` 的 `maintenance` 手动开关与 `maintenance_schedule` 计划开关；计划开关开启时以计划时间段为准（开始 ≤ 现在 < 结束才算维护中）。
- **发信**：经 `email-dispatch` 发，`category = 'maintenance_recovery'`，主题 `Class Memory — 网站已恢复`，正文说明维护已结束、附 `https://qianzhi.pw/`。
- **成功后**：删除该订阅行（只发这一次，不留着反复发），并在 `maintenance_notification_logs` 记一条 `kind = 'individual'`、`status = 'sent'`（带 `provider_message_id` 与操作人 `actor_id`）；返回 `{ "ok": true, "sent": 1 }`。
- **失败时**：在 `maintenance_notification_logs` 记一条 `status = 'failed'`（带 `error_code`），返回 500 与错误原因。
- **注意**：本函数只校验“是否退订”，不校验 `confirmed_at`——单发仍不校验 `confirmed_at` 是有意的：旧行迁移时已全部视为已确认。群发（`maintenance-notify`）则只发 `confirmed_at` 非空且未退订的行。

### `maintenance-subscribe`（本批新增，订阅 + 确认邮件，本仓 `supabase/functions/`）

访客提交邮箱后发确认邮件。主站维护页表单调本函数：它先调 `submit_maintenance_subscription` 写订阅行（已登记的直接回 `already`，不重发邮件），再经 `email-dispatch` 发确认邮件，邮件里含确认链接（主站 `/maintenance/confirm?token=…`，调 `public_confirm_maintenance_subscription`）与退订链接（主站 `/maintenance/unsubscribe?token=…`，调 `public_unsubscribe_maintenance`）。确认邮件本身的发送结果不进新后台的发送记录（发送记录只记恢复通知）。

## 本批已完成（原“下一批待做的事”三件）

以下三件原先列为下一批，本批已落地：

1. **访客确认邮件发送**——访客提交邮箱后，由 Edge Function `maintenance-subscribe` 发确认邮件，含确认链接（调 `public_confirm_maintenance_subscription`）。
2. **确认/退订公开页**——主站 `/maintenance/confirm` 与 `/maintenance/unsubscribe`，访客点邮件里的链接后到这两个页面，分别调上面的确认 / 退订公开 RPC。
3. **`maintenance-notify` 只发已确认订阅者**——只发 `confirmed_at` 非空且 `unsubscribed_at` 为空的行（见上节）；未确认的不发恢复通知。
