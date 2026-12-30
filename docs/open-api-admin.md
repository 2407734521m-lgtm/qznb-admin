# 开放 API 后台前端接线（工单 #55 第 15 批，wo55-538~546）

> 契约唯一依据：后端契约 docs/wo55-big15-openapi-contract.md（qznb 主仓，后端 PR
> 待合并，迁移 20261231020000_wo55_big15_openapi_recycle）。
> 本页不自拟 RPC 名、参数名、返回值形状或表名。

## 入口

- 菜单：「消息与通知」分组 → 「开放 API」，路由 `/admin/messaging/openApi`，
  组件 `src/views/admin/openApi/index.vue`。
- 路由注册只改 `src/router/modules/admin.ts` 一行（`adminMessagingRoutes` 内，
  紧跟「Webhook 订阅」），菜单由路由自动生成；另加中英文菜单文案
  `menus.admin.openApi`（`src/locales/langs/zh.json` / `en.json`）。

## 两个页签

### 1. 消费者与 Key（538 / 542 / 543 / 545）

- 消费者列表：`admin_list_api_consumers()`，返回消费者行
  `{id, name, purpose, key_count, created_by, created_at, updated_at}`。
  **仅超管**。
- 新建消费者：`admin_create_api_consumer(p_name, p_purpose)`，名称去空白后
  1~100 字、用途 ≤ 500 字。**仅超管**。
- 发 Key：`admin_issue_api_key(p_consumer_id, p_scopes, p_per_minute_limit=60, p_expires_at=null)`，
  权限范围多选 posts.read（公开动态列表）/ members.stats（成员统计），
  至少选一个；每分钟限额 1~1000，默认 60；过期时间留空不过期。
  **仅超管**。
- 发 Key 成功页（542）：发放响应里的 `key` 明文只在成功后本页内存里显示一次，
  卡片写明“Key 已发放，只显示一次，请立即复制保存”，附复制按钮；
  切页签或点“知道了”即清掉，刷新页面自然消失；**绝不写文件、不留存、不记日志**。
  丢了只能吊销重发。列表里永远不显示明文与完整哈希，只有前缀与指纹。
- Key 列表：`admin_list_api_keys(p_consumer_id=null)`，返回 Key 行
  `{id, consumer_id, key_prefix, key_fingerprint, scopes, per_minute_limit,
  expires_at, revoked_at, created_by, created_at, updated_at}`。
  **仅超管**。状态按 revoked_at / expires_at 显示有效 / 已吊销 / 已过期。
- 吊销（545）：确认后调 `admin_revoke_api_key(p_key_id)`，吊销立即生效，
  正在用这把 Key 的调用会立刻收到 401。**仅超管**。

### 2. 用量统计（544）

- 列表：`admin_list_api_key_usage(p_key_id=null, p_days=7)`，按 Key、按天汇总，
  行含 `{day, key_id, endpoint, calls, ok, rate_limited}`（429 次数单列）；
  按 Key 筛选下拉框（全部 = 不传过滤值），天数 7 / 30 / 90 天。**仅超管**。
- 超限的调用在用量区标红；超限的 Key 可考虑调高每分钟限额（重新发 Key）或吊销。
- 页顶显示公开接口地址（`{VITE_SUPABASE_URL}/functions/v1/public-api`，部署后填入，
  供调用方复制）：GET /posts、GET /members/stats、POST /verify；Key 放
  X-API-Key 头或 apikey 查询参数。

## 权限

- 页面全部操作只许超管：`my_role()` 含二级 PIN 门，未完成二级 PIN 的超管会话返回
  `member`，页面只显示提示、不发任何 RPC（后端再校验一次）。
- Key 能读全站公开数据，与改邮件发件域同级风险；发 Key / 吊销 / 用量统计
  都只许超管，普通管理员连列表都看不到。

## 来源与许可证

开放 API 模型照抄 kong/kong（Apache-2.0，实查与清单一致），key-auth +
rate-limiting 插件模型，已由后端移植成 SQL + Edge Function public-api，
本仓只调 RPC。详见 `THIRD_PARTY_NOTICES.md`。

## 已对齐项（2026-12-31 按后端契约最终版 + 迁移 SQL 核实）

1. 6 个 RPC 的参数名与返回形状：发 Key 响应里明文键名是 `key`（另有
   `key_fingerprint`，hash 前 12 位；本仓仍三键兼容 `key` / `secret` /
   `api_key`）；用量返回按 Key、按天汇总的行数组。
2. 权限范围集合：后端是 posts.read / members.stats 两项，无写接口；
   scopes 子集约束在表级与 RPC 内双重校验。
3. 权限口径：消费者与 Key 的全部操作只许超管；普通管理员看不到本页任何数据。
   前端超管专属按钮按 `my_role()` 置灰并说明原因。
4. 后端迁移：`supabase/migrations/20261231020000_wo55_big15_openapi_recycle.sql`；
   后端 PR 待合并；Edge Function public-api 待部署（`supabase functions deploy
   public-api --no-verify-jwt`）；用量统计与 429 行为须在部署后实测。
