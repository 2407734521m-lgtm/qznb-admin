# 成员分群 — 接口说明

工单 #55 新后台大功能第 3 批（wo55-425~434）。来源思路：PostHog Cohorts（分群）概念（PostHog/posthog，**MIT 核心**，`ee/` 目录另有商业许可证；只借“按规则实时匹配成员分群”的思路，**没有抄上游代码**，已按本站 Postgres / Supabase / Vue 适配实现）。第三方声明见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 分群是什么

分群是规则实时算人，不存静态名单：每次打开分群页、预览或发送时都按当前规则重新算一遍人数。成员入班、换头像、上线后会自动进出分群；发送时按发送那一刻重新算人数，不存发送时的静态名单。

## 迁移与实际做法

- 分群表、8 个 RPC、三条预置种子、发送记录表都在主站 qznb 仓，迁移 `supabase/migrations/20261220000000_member_segments.sql`（692 行），**已应用生产库并验证通过**；新后台本仓只做前端（成员分群页签、发通知 / 发邮件选分群）与本文档。迁移历史只留在主站仓一份，不再两边漂移。
- 注意：另有一份未提交、未应用生产库的迁移 `20261219235500_member_segments_posthog.sql`（规则用 `op` / `operator`、list 返回 `{rows}`、create/update/delete 返回 `{ok}`、参数 `p_id`、预置不可改删），契约是错的，**不要用它**；生产库契约以本文为准。

## 表

### `public.member_segments`（wo55-425）

| 列 | 类型 | 含义 |
| --- | --- | --- |
| `id` | uuid 主键，默认 gen_random_uuid() | 分群编号 |
| `name` | text，非空，1~60 字 | 分群名称；**无唯一约束**，同名不报错 |
| `rules` | jsonb，非空 | 规则 JSON（见下） |
| `is_preset` | boolean，非空，默认 false | 是否预置；预置分群**可以改名、改规则、改启用态，不可删除**（后端删除接口本身不禁预置，前端把预置的删除按钮置灰并拦截） |
| `is_enabled` | boolean，非空，默认 true | 是否启用；停用的分群不出现在发通知 / 发邮件的选分群下拉里 |
| `created_by` | uuid，可空 | 创建人；预置分群为 NULL |
| `created_at` / `updated_at` | timestamptz，非空，默认 now() | 创建 / 更新时间；`updated_at` 由 update 函数显式置 `now()`（**没有触发器**） |

RLS 已开：select 认 admin / super_admin；insert / update / delete 只认 super_admin（`my_role()` 判定）。显式 grant：REVOKE ALL FROM PUBLIC, anon, authenticated；GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated（行级权限由 RLS 与函数内校验把关）。

### `public.segment_send_logs`（wo55-433）

| 列 | 类型 | 含义 |
| --- | --- | --- |
| `id` | bigint，自增主键 | 记录编号 |
| `segment_id` | uuid，可空（分群删后置空） | 分群 |
| `channel` | text，`notification` / `email` | 发送渠道 |
| `recipient_count` | integer，≥ 0 | 实发人数 |
| `sent_by` | uuid，可空 | 发送人 |
| `created_at` | timestamptz，非空，默认 now() | 发送时间 |

RLS 已开：select 只认 super_admin；前端详情区直读该表（`eq segment_id`，按 `created_at` 倒序取 10 条），读不到时静默隐藏该区。

## 规则 JSON

```json
{"logic": "and", "conditions": [{"field": "last_active_days_ago", "op": "gt", "value": 30}]}
```

- 顶层须为对象，`logic` 只能是 `and` / `or`，`conditions` 为数组 1~10 项；条件形状是 `{"field", "op", "value"}`（`value` 只在 `is_null` / `is_not_null` 时省略）。
- 匹配只算 `joined = true` 的成员。
- `last_active_days_ago` 的数值比较遇 NULL 结果为 NULL，**不命中**；「从未上线」必须用 `op = 'is_null'` 显式表达。
- 最后上线口径：`max(auth.users.last_sign_in_at, public.member_presence.updated_at)`，两者都空 = 从未上线（NULL）。

### 规则字段表

| 字段 | 中文 | 含义 |
| --- | --- | --- |
| `created_days_ago` | 入班天数 | 距 `profiles.created_at` 的天数（整数） |
| `last_active_days_ago` | 最后上线天数 | 距最后上线的天数（整数）；NULL = 从未上线 |
| `role` | 角色 | `profiles.role` |
| `has_avatar` | 有无头像 | `avatar_path` 是否非空 |
| `joined` | 是否入班 | 是否已入班 |
| `age` | 年龄 | `profiles.age`（整数） |

### 运算符表

| 字段 | 运算符 | 值 | 含义 |
| --- | --- | --- | --- |
| `created_days_ago` / `age` | `eq` / `ne` / `lt` / `lte` / `gt` / `gte` | 整数 | 等于 / 不等于 / 少于 / 不超过 / 超过 / 不少于 |
| `last_active_days_ago` | `eq` / `ne` / `lt` / `lte` / `gt` / `gte` | 整数 | 同上；NULL 不命中 |
| `last_active_days_ago` | `is_null` / `is_not_null` | 无（省略 value） | 从未上线 / 上线过 |
| `role` | `eq` / `ne` | `member` / `admin` / `super_admin` | 角色等于 / 不等于 |
| `has_avatar` / `joined` | `eq` / `ne` | 布尔值 | 等于 / 不等于（是 / 否） |

非法规则服务端**直接 raise exception**（PostgREST 返回错误，`error.message` 即原文如 `invalid segment rules: …`），前端把原文显示出来，不显示人数。

## RPC

全部是 `SECURITY DEFINER`、`SET search_path = ''`、函数内用 `public.my_role()` 校验。匹配逻辑只写一份（`_segment_matched_members`，match 与 list 共用，不各写一套）。

### `match_member_segment(p_rules jsonb)` → jsonb（wo55-426）

- **谁能调**：admin / super_admin。
- **返回值**：`{count: int, members: [{id, username, display_name}]}`，members 为命中者按 `created_at` 倒序的前 5 名。
- **非法规则**：直接 raise，前端显示服务端报错原文。

### `match_member_segment_by_id(p_segment_id uuid)` → jsonb（wo55-426）

- **谁能调**：admin / super_admin。
- **返回值**：同上（按分群 id 取规则再算人；本页预览用 `match_member_segment` 即可，不必调这个）。
- **分群不存在**：raise `segment not found`。

### `admin_list_member_segments()` → 数组行（wo55-428）

- **谁能调**：admin / super_admin。
- **返回值**：直接返回**数组行** `[{id, name, rules, is_preset, is_enabled, created_by, created_at, updated_at, member_count}]`（不是 `{rows}` 包一层）；`member_count` 是调用时实时算的（每条分群跑一次匹配逻辑）。按 `is_preset` 倒序、`created_at` 正序。

### `admin_create_member_segment(p_name text, p_rules jsonb)` → uuid（wo55-427）

- **谁能调**：只认 super_admin（否则 42501）。
- **行为**：name 须 1~60 字（前后去空格后计）；非法规则 raise。新建默认 `is_enabled=true`、`is_preset=false`。
- **返回值**：新分群 id（uuid 字符串）。

### `admin_update_member_segment(p_segment_id uuid, p_name text, p_rules jsonb, p_is_enabled boolean)` → boolean（wo55-427/432）

- **谁能调**：只认 super_admin。
- **行为**：**四参必填**，无默认值、null 不代表保持原值；启用 / 停用时须把当前 name + rules 原样传回。name 须 1~60 字；非法规则 raise。**预置分群也可以改名、改规则、改启用态**（没有 preset 只读限制）。分群不存在返回 `false`。
- **返回值**：`true` / `false`（不是 `{ok}`）。

### `admin_delete_member_segment(p_segment_id uuid)` → boolean（wo55-428）

- **谁能调**：只认 super_admin。
- **行为**：**预置分群不可删**——后端删除接口本身不禁预置，前端把预置分群的删除按钮置灰并在 `deleteSegment` 里拦截。分群不存在返回 `false`。
- **返回值**：`true` / `false`（不是 `{ok}`）。

### `admin_send_notification_to_segment(p_segment_id uuid, p_title text, p_body text, p_link text default null)` → integer（wo55-434）

- **谁能调**：admin / super_admin。
- **行为**：分群不存在 raise `segment not found`；未启用 raise `segment is disabled`；标题 1~120 字、正文 1~2000 字、link 以 `/` 开头且 ≤ 300 字；每小时每人 `notification_campaign_sent` 审计 ≤ 20 次（超了 raise）；0 人时 raise `no eligible recipients`。直接插 `notifications` 行（type=`notice`），同时写 `admin_audit_logs`（scope=`segment`）与 `segment_send_logs`。
- **返回值**：实发人数（整数）。

### `admin_resolve_segment_email_recipients(p_segment_id uuid)` → jsonb（wo55-434）

- **谁能调**：admin / super_admin。
- **行为**：分群不存在 raise `segment not found`；未启用 raise `segment is disabled`。
- **返回值**：`{user_ids: [...], total: N, with_email: M, no_email: K}`；`user_ids` 是命中且 `auth.users.email` 非空的成员 id（按 `created_at` 倒序，最多 100 个）；`total` / `with_email` 按全部命中算。

## 预置分群三条（wo55-432，种子数据，`is_enabled=false`、`is_preset=true`、`created_by` NULL）

| 名称 | 规则 | 前端文案口径 |
| --- | --- | --- |
| 30 天没上线 | `{"logic":"and","conditions":[{"field":"last_active_days_ago","op":"gt","value":30}]}` | 最后上线超过 30 天前；**从未上线的不算在内**（数值比较遇 NULL 不命中），见「从未上线」分群 |
| 没填头像的新成员 | `{"logic":"and","conditions":[{"field":"has_avatar","op":"eq","value":false},{"field":"created_days_ago","op":"lte","value":30}]}` | 没头像，且入班 30 天内 |
| 从未上线 | `{"logic":"and","conditions":[{"field":"last_active_days_ago","op":"is_null"}]}` | 最后上线为空，即从未上线 |

种子用 `INSERT ... SELECT ... WHERE NOT EXISTS (按 name 判存在)`（重跑迁移不报错、不重复）。

## 权限矩阵（wo55-434）

| 动作 | 超管 | 普通管理员 |
| --- | --- | --- |
| 查看分群列表 / 规则（只读） | 可 | 可 |
| 实时预览（调 match） | 可 | 可 |
| 新建 / 编辑分群（含预置） | 可 | 不可（RPC 报 42501；前端按钮置灰只是提示，权限只认后端） |
| 删除自建分群 | 可 | 不可（同上）；预置分群任何人都不可删（前端拦住） |
| 启用 / 停用分群（含预置） | 可 | 不可（同上） |
| 用分群发通知 / 发邮件 | 可 | 可（调 match 算人数 / 解析收件人） |

## 前端

- **成员分群页签**（`src/views/admin/segments/index.vue`，wo55-427/428/429/432/434）：顶部说明卡（规则实时算人、不存静态名单 + PostHog 来源一行）；预置分群区（三条单独一区，规则中文描述 + 实时命中人数 + 启用 / 停用 / 编辑按钮，预置可编辑、不可删除，删除按钮已置灰）；新建 / 编辑器（条件行：字段下拉 + 比较下拉 + 值输入，字段切换时比较与值联动清空；AND / OR 切换；天数 / 年龄用数字输入、角色用站内下拉、是否用“是 / 否”下拉、`is_null` / `is_not_null` 不显示值输入；条件 1~10 条；名称 1~60 字）；实时预览（规则每改一次防抖 400ms 调 `match_member_segment`，右侧显示命中人数 + 前 5 名成员；规则非法时显示服务端报错原文）；分群列表（名称、命中人数、更新时间、启用徽标，点开看规则只读展示，删除走站内确认弹窗，超管 only，自建分群才能删）；详情区直读 `segment_send_logs` 显示最近 10 条发送记录（读不到静默隐藏）；非超管时新建 / 编辑 / 删除 / 启用按钮置灰并写清原因。isSuper 判定照抄 accounts/index.vue（`supabase.rpc('my_role')`）。时间按 Asia/Shanghai 显示。
- **发通知 / 发邮件选分群**（wo55-430/431/433）：见 notifications / bulkEmail 页签；发送时重新算人数，确认弹窗显示本次人数；邮件分群只取 resolve 返回的 `user_ids`（对方契约上限 100 人），`with_email` 超 100 人时界面如实说明只发前 100 人；两处分群下拉下方都有真链接「去成员分群页新建」指向 `/admin/members/segments`（路由已注册）。

## 验证结果

- 生产库：迁移 `20261220000000_member_segments.sql` 已应用两次并验证通过，10 个函数签名与本文契约一致，三条预置种子已在库里（均为 `is_enabled=false`）。
- 前端：`npm run build`（vue-tsc --noEmit + vite build）通过；真实会话验证（登录后台点分群页签全流程、预置启用/编辑/删除、非法规则报错原文）待用户真机验，未验前不称可用。
