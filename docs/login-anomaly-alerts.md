# 登录异常提醒 — 接口说明

工单 #55 新后台大功能第 2 批（wo55-416~424）。来源思路：PhoenixKit 的新设备登录提醒模型（Hex 包 `phoenix_kit`，MIT），许可证 MIT；只借模型与关键设计，已按本站 Postgres / Vue 适配，没有照搬 PhoenixKit 的代码。第三方声明见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 与原计划的出入（本批实际做法）

- 迁移与 Edge Function 在主站 qznb 仓（`supabase/migrations/20261219230000_login_anomaly_alerts.sql`、`supabase/functions/report-login-device/`、`supabase/functions/email-dispatch/` 白名单 +1 行）；新后台本仓只做前端（安全防护页签异常列表、成员详情常用设备、管理后台登录钩子）与本文档。第 1 批是反过来的（迁移与函数在本仓），本批改回 qznb 仓是为了让迁移历史只留在主站仓一份，不再两边漂移。
- 417 的埋点不在 RPC 里做，而在 Edge Function `report-login-device` 里做：前端调 PostgREST 的 RPC 拿不到客户端 IP，只有 Edge Function 能从请求头（`cf-connecting-ip` / `x-forwarded-for`）算 /24 网段。
- 418 的邮件不走新函数，直接复用现有 `email-dispatch`（category `security_notice`，source 本批新增 `login-alert`）；一键下线链接指向主站落地页 `/revoke-sessions?token=…`，点一下按钮才吊销（不用 GET 直接吊销，避免邮件预取误触发）。
- 420 不调 Supabase Admin API：SECURITY DEFINER 的 RPC 直接删 `auth.sessions`（即吊销全部 refresh token；access token 最长残留到本身过期，一般 1 小时内失效，与 Admin API signOut 同语义），同时吊销 username-login 的受信设备。

## 隐私口径

- 只存 UA 的 SHA-256 哈希 + IP 网段（IPv4 取 /24，IPv6 取 /64）；**不存原始 IP 全文与原始 UA 全文**。
- 安全防护页签只向超管显示成员名与 /24 网段；成员详情的“常用设备”同样只向超管显示。
- 上报是 fire-and-forget：登录成功后调 `report-login-device`，任何失败都静默丢弃，绝不能让登录变慢或失败。

## 表

### `public.known_devices`（wo55-416，已知设备）

| 列 | 类型 | 含义 |
| --- | --- | --- |
| `id` | uuid 主键 | 设备编号 |
| `user_id` | uuid，外键 auth.users | 所属成员 |
| `ip_network` | text，可空 | 网段，如 `203.0.113.0/24` |
| `ua_hash` | text | UA 的 SHA-256 hex |
| `device_type` | text，只能是 desktop / mobile / tablet / other | 设备类型 |
| `first_seen_at` / `last_seen_at` | timestamptz | 首次 / 最后出现 |
| `muted` | boolean，默认 false | 424：点一键下线后同设备不再提醒 |

唯一键：`(user_id, ua_hash, coalesce(ip_network, ''))`。RLS：本人只读自己、超管读全部；写操作只走 Edge Function（service role）。

### `public.login_device_events`（wo55-419/421，新设备事件）

| 列 | 类型 | 含义 |
| --- | --- | --- |
| `id` | bigint 自增主键 | 事件编号 |
| `user_id` / `device_id` | uuid / uuid | 成员 / 设备 |
| `ua_hash` / `ip_network` / `device_type` | 同上 | 事件发生时的设备快照 |
| `status` | text，只能是 pending / handled / dismissed，默认 pending | 处理状态（424 前端“已处理”即 handled） |
| `handled_by` / `handled_at` / `handled_note` | uuid / timestamptz / text | 处理人 / 时间 / 备注（`revoked`、`revoked_by_email_link`、`first_login_window`、`dedup_7d`） |
| `email_sent` | boolean，默认 false | 新设备邮件是否已发 |
| `created_at` | timestamptz | 事件时间 |

RLS：只超管可读；写操作只走 Edge Function 与管理员 RPC。

### `public.login_revoke_tokens`（wo55-418/420，一键下线 token）

| 列 | 类型 | 含义 |
| --- | --- | --- |
| `id` | uuid 主键 | token 记录编号 |
| `token_hash` | text，唯一 | token 的 SHA-256 hex；token 明文只在邮件链接里出现一次 |
| `user_id` / `event_id` | uuid / bigint | 所属成员 / 触发事件 |
| `expires_at` | timestamptz | 24 小时过期 |
| `used_at` | timestamptz，可空 | 兑换时间；非空表示已用过 |
| `created_at` | timestamptz | 创建时间 |

RLS 已开，但 `public` / `anon` / `authenticated` 全部被 revoke——任何人不许直读直写，只有 service role 的 Edge Function 写入、公开 RPC 兑换。

## Edge Function

### `report-login-device`（wo55-417/418/419/423/424，主站 qznb 仓，verify_jwt 开）

- **谁能调**：登录后的成员（主站 `Login.tsx` 登录成功后与注册成功后、后台登录页 `finishAdminLogin` 后，各调一次；fire-and-forget）。
- **入参**：`{ ua_hash, device_type }`，ua_hash 必须是 64 位 hex。
- **行为**：
  1. 识别到的设备只更新 `last_seen_at`，返回 `{ ok: true, is_new_device: false }`。
  2. 新设备先插 `known_devices`，再按顺序过三道门：
     - **423**：`profiles.created_at` 在 24 小时内 → 只记事件（status handled，备注 `first_login_window`），不提醒、不发邮件。
     - **424**：同一 UA 哈希 7 天内已有事件 → 只记事件（备注 `dedup_7d`），不提醒、不发邮件。
     - 否则记 pending 事件 → 向全部超管插 `notifications` 行（type `login_anomaly`，link `/admin/security`）→ 给成员本人发新设备邮件（附一键下线链接）→ 记审计 `login_new_device_detected`。
  3. 滥用兜底：同一账号 1 小时内新设备事件 ≥ 10 条返回 429。
- **邮件**：走 `email-dispatch`（category `security_notice`，source `login-alert`，eventKey `login-new-device:<event_id>`）。文案写清“换设备属正常”，附一键下线链接（24 小时有效，只能用一次）。

## RPC

全部是 `SECURITY DEFINER`、`set search_path = ''`、函数体内表名带 `public.` 前缀，照抄 qznb 仓现有公开 RPC 的授权写法。管理员类先 `revoke` 再 `grant`。

### `admin_list_login_anomalies(p_status, p_limit, p_offset)` → jsonb（wo55-421）

- **谁能调**：超管（`my_role()` 不是 super_admin 报 42501）。
- **返回值**：`{ total, rows: [{ id, user_id, member_name, username, device_type, ip_network, ua_hash, status, email_sent, created_at, handled_by, handled_at }] }`，按时间倒序。

### `admin_list_member_devices(p_target, p_current_ua_hash)` → jsonb（wo55-422）

- **谁能调**：本人或超管；其他人调报 42501。
- **返回值**：`{ rows: [{ id, device_type, ip_network, first_seen_at, last_seen_at, muted, is_current }] }`，按最后出现倒序；`is_current` 表示与调用方当前浏览器 UA 哈希相同（本机标识）。

### `revoke_all_sessions(p_target, p_event_id)` → jsonb（wo55-420）

- **谁能调**：本人或超管；其他人调报 42501。
- **行为**：删 `auth.sessions`（吊销该账号全部 refresh token）+ 吊销 username-login 受信设备 + 记审计 `revoke_all_sessions`。`p_event_id` 有值时只处理该事件并把对应设备 mute（424）；无值时把该成员全部待处理事件标为已处理。
- **返回值**：`{ ok: true, revoked_sessions, revoked_username_devices }`。

### `admin_handle_login_anomaly(p_event_id, p_status)` → jsonb（wo55-424）

- **谁能调**：超管。`p_status` 只能是 `handled` / `dismissed`，不存在的事件返回 `{ ok: false, error: 'not_found' }`。
- **行为**：改事件状态 + 记审计 `handle_login_anomaly`。

### `public_revoke_sessions_with_token(p_token)` → jsonb（wo55-418/420，公开）

- **谁能调**：任何人（`anon` 与 `authenticated` 均有 EXECUTE 权限）。主站 `/revoke-sessions?token=…` 落地页点按钮时调它。
- **行为**：token 校验（不存在 / 已用 / 已过期一律返回 `{ ok: false, error: 'invalid_token' }`，不区分原因防枚举）→ 吊销该账号全部会话 → 对应事件标已处理、对应设备 mute → token 记已用 → 记审计 `revoke_all_sessions_by_email_link`。

## 前端

- **安全防护页签**（`src/views/admin/security/index.vue`，wo55-421/420/424）：在“登录异常监控”区后新增“登录异常提醒”区——状态筛选（全部 / 待处理 / 已处理 / 已忽略）+ 明细表（成员 / 设备 / 网络 / 时间 / 状态）+ 行内“一键下线”（`ElMessageBox.confirm` 确认后调 `revoke_all_sessions`）与“标为已处理”按钮。页头提示与“风险事件摘要”的“异地登录”行已同步改成真实待处理数；“单会话独立吊销暂无服务端接口”一句已改成“一键下线走服务端 revoke_all_sessions”。
- **成员详情弹窗**（`src/views/admin/accounts/MemberDetailDialog.vue`，wo55-422/420）：仅超管可见的“常用设备”区——设备类型 / 网络 / 最后出现 + “本机”标识（与当前浏览器 UA 哈希比对）+ “下线全部会话”按钮（确认后调 `revoke_all_sessions`，不带 event_id）。
- **管理后台登录页**（`src/views/auth/login/index.vue`，wo55-417）：`finishAdminLogin` 里记 `admin_login_success` 审计后 fire-and-forget 调 `report-login-device`。
- **主站登录页**（qznb 仓 `src/pages/Login.tsx`，wo55-417）：登录成功后与注册成功后（`finishJoin`）各调一次 `reportLoginDevice()`。
- **主站一键下线落地页**（qznb 仓 `src/App.tsx`，wo55-418/420）：`/revoke-sessions?token=…`，点按钮才兑换 token；维护模式与未登录态都能打开。
- **指纹工具**：两仓各一份同一算法（主站 `src/lib/deviceFingerprint.ts`、后台 `src/utils/deviceFingerprint.ts`）：UA 的 SHA-256 hex（`crypto.subtle` 不可用时回退 FNV-1a 拼 8 轮凑 64 位 hex）+ 设备类型判定。

## 顺带修的邮件网关缺口（本批 418 必须过它）

`email-dispatch` 的白名单有 7 个 source、9 个 category，但 `email_delivery_logs` 的 check 约束只放行 5 个 source、8 个 category。其中 `admin-account`（后台账号安全通知）与 `maintenance-subscribe`（第 1 批维护订阅确认邮件，category `maintenance_confirm`）从未成功写过一条日志（生产库 group by 验证：只有 recruit-notify / friend-request-email / admin-bulk-email / maintenance-notify 四种 source 有 accepted 行），即这两路邮件一直在 `email-dispatch` 的日志落库那步 503 失败。本批迁移把约束补齐到与白名单一致（source +`login-alert`、`admin-account`、`maintenance-subscribe`；category +`maintenance_confirm`），并给 `email-dispatch` 白名单加了 `login-alert`（已重部署为 v15）。

## 验证结果（2026-12-19，生产库实测）

- 迁移 `20261219230000_login_anomaly_alerts.sql` 已执行：3 张表、5 个 RPC、两条放宽后的约束均已回读确认。
- RPC 实测（模拟超管会话 + 二级 PIN 验证行，事后已删干净）：
  - `revoke_all_sessions`（0 会话成员）→ `{ ok: true, revoked_sessions: 0, revoked_username_devices: 0 }`，审计行已落库；
  - `admin_list_login_anomalies` → `{ total: 0, rows: [] }`；
  - `admin_list_member_devices` → `{ rows: [] }`；
  - `admin_handle_login_anomaly`（不存在的事件）→ `{ ok: false, error: 'not_found' }`；
  - 普通成员调他人 `revoke_all_sessions` → 42501；
  - `public_revoke_sessions_with_token('not-a-real-token')` → `{ ok: false, error: 'invalid_token' }`。
- Edge Function：`report-login-device` v1（ACTIVE，verify_jwt 开；未带 JWT 的 GET 返回 401，网关鉴权生效）、`email-dispatch` v15（ACTIVE，verify_jwt 关保持不变；部署内容与仓库文件逐字节一致）。
- 待验证（无用户账号密码，做不了真实登录触发）：端到端真实登录 → 新设备事件 → 超管提醒 + 成员邮件 → 点邮件链接一键下线。待站长本人换设备登录一次验证。
