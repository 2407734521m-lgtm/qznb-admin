# 工单 SLA 与自动升级 — 后台接线文档（工单 #55，wo55-574~581）

来源：FreeScout（freescout-help-desk/freescout，AGPL-3.0），只抄 SLA 模型，不搬 PHP 代码。见 THIRD_PARTY_NOTICES.md。

适用范围（用户 2026-12-26 09:04 确认）：SLA 只针对网站后台「给栀的工单」（`zhi_work_orders`），时限、提醒、升级都只针对这些工单。SLA 只管提醒与升级，不自动改工单内容、不自动结单；超时升级只改工单优先级字段。

## 本仓做的事（前端）

| 编号 | 位置 | 内容 |
| --- | --- | --- |
| 577 | `src/views/admin/zhiOrders/index.vue` | 每张工单卡片直接显示 SLA 行：首次响应剩余时间 · 解决剩余时间 / 已超时时长与种类 · 已升级次数；有升级记录的工单在行下直接列出明细（最多 5 条）。列表结构不动。 |
| 578 | 同上（页底「SLA 配置」卡） | 规则列表（类型 / 优先级 / 首次响应时限 / 解决时限）+ 新增 / 编辑 / 删除表单；只有超管能改，非超管只看并有说明。默认普通 24 小时、紧急 4 小时。 |
| 579 | `src/views/admin/todos/index.vue` | 待办中心置顶第一行「SLA 超时工单」（超时条数，红色），点进去跳工单页。 |
| 580 | `src/views/admin/zhiOrders/index.vue`（页底「SLA 达成统计」卡） | 总体与各类型的平均处理时长、SLA 达成率。 |
| 581 | `src/views/admin/notifications/index.vue` | 类型标签新增 `sla_escalation`（工单 SLA 升级）、`sla_reminder`（工单 SLA 提醒）；升级提醒由后端写通知，通知中心直接显示。 |

RPC 封装：`src/utils/workOrderSla.ts`（防御式解析返回值）。

## 后端未上线时的表现

SLA 后端尚未合并时，7 个 RPC 一律报 PGRST202（函数不存在）。前端据此显示「SLA 后端未上线，待后端合并后可用」，不刷报错、不影响工单页、待办中心其余行正常：

- 工单卡片：无 SLA 行。
- SLA 配置区 / 统计区：显示待上线提示。
- 待办中心：SLA 超时行显示「待上线」。

## 对齐结果（2026-12-26 回读生产库 information_schema 与 pg_get_functiondef 核对，无差异）

1. **规则键**：与后端契约 §1.1 一致，`(order_type='zhi_work_order', priority='normal' | 'urgent')`；`zhi_work_orders.priority` 列已由后端新增（默认 `'normal'`）。
2. **7 个 RPC 的名字与参数名**：与生产库一致，全部 `SECURITY DEFINER`：`admin_list_work_order_slas()`、`admin_upsert_work_order_sla(p_id, p_order_type, p_priority, p_first_response_minutes, p_resolve_minutes)`、`admin_delete_work_order_sla(p_id)`、`admin_list_work_order_sla_status(p_order_ids bigint[])`、`admin_list_work_order_sla_overdue(p_limit)`、`admin_list_work_order_sla_stats()`、`admin_list_work_order_sla_events(p_order_id, p_limit, p_offset)`。
3. **返回形状**：与 pg_get_functiondef 回读一致；状态行含 `remaining_first_response_seconds / remaining_resolve_seconds / first_response_deadline / resolve_deadline / escalations_count / last_escalation_at`；超时与事件返回 `{total, rows}`；统计返回 `{by_type, total_orders, resolved_orders, avg_resolve_seconds, achievement_rate}`。事件行含 `deadline_kind`（前端未在界面上单独显示，`detail` 文案已含时限说明）。
4. **提醒阈值**：剩余时间在 `(0, 时限的 25%]` 时提醒（普通 24 小时即截止前 6 小时，紧急 4 小时即截止前 1 小时）；截止一过只走升级，不再补提醒。
5. **通知类型名**：升级提醒写通知时用的 `type` 为 `sla_escalation` / `sla_reminder`，link 为 `'/admin/zhiOrders'`，与前端标签一致。
6. **权限口径**：配置读写只许超管；状态 / 超时列表 / 事件 / 统计 admin / 超管（`my_role()` 含二级 PIN 门），与前端置灰口径一致。

另：迁移登记 234 条；种子行普通 1440/1440、紧急 240/240（分钟）。

## 用户否决记录（2026-12-26）

工单页每条工单可展开（默认收起、点展开看全文）用户看了说丑、令以后不要弄了；工单列表按原来正常的样子渲染，不加展开/收起按钮、不改列表结构。SLA 行直接显示在卡片里，不折叠。长回复的可展开卡片同样不要，直接发短文本（见 MEMORY.md 沟通条目）。
