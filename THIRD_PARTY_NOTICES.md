# 第三方声明（Third-Party Notices）

本文件记录本仓库中引用、借鉴或改编的第三方项目。按项目规矩：每个来源都要注明**有没有许可证**以及许可证名称；没有许可证的来源一行代码也不抄（用户 2026-12-19 21:23 改定：有没有许可证都抄，但抄时标明每个来源有没有许可证——本文件即执行该规矩）。

本仓库自有代码的许可证见仓库根目录 `LICENSE`（MIT）。

---

## Cachet — 维护模式邮箱订阅（工单 #55 新后台大功能第 1 批，wo55-407~415）

- **来源**：CachetHQ/Cachet，https://github.com/CachetHQ/Cachet
- **有没有许可证**：有，**BSD-3-Clause**（以 v2.4.1 发布版为准）。
- **抄的内容**：v2.4.1 的“邮件订阅者”模型——订阅表 + 邮箱确认 + 退订 + 按确认列表群发。只抄了这个模型与关键设计，已按本站的 Postgres / Vue 适配实现，**没有照搬 Cachet 的 PHP 代码**。
- **实际做法（与原计划的出入）**：生产库里已有本站自建的 `maintenance_notify_emails` 表（2026-10-31 建）与群发函数 `maintenance-notify`（已部署），本批没有新建第二张订阅表，而是在现有表上扩展 `token` / `confirmed_at` / `unsubscribed_at` 三列，并新增发送记录表 `maintenance_notification_logs`、公开 RPC（提交 `submit_maintenance_subscription`、确认 `public_confirm_maintenance_subscription`、退订 `public_unsubscribe_maintenance`）、管理员列表 RPC `admin_list_maintenance_subscribers`（含服务端全量 `counts`）与发送记录 RPC `admin_list_maintenance_send_logs`，以及 Edge Function `maintenance-subscribe`（订阅登记 + 发确认邮件）、`maintenance-notify`（群发，只发已确认且未退订）与 `maintenance-notify-single`（单发），还有新后台「维护订阅」页签（含失败筛选与重试）。详见 `docs/maintenance-subscribers.md`。
- **明确声明未使用的版本**：本批**没有使用 Cachet 3.x 的任何代码**。当前主分支 3.x 使用自定义 Cachet License（source-available，禁止作为独立产品分发），与 v2.4.1 的 BSD-3-Clause 不同，本批与 3.x 无关。
- **许可证原文**：见 Cachet 仓库 v2.4.1 标签下的 LICENSE 文件（BSD-3-Clause）。

### 与 Cachet 无关的本站自有代码

以下均为本站自有代码，与 Cachet 无关，不属于第三方引用：

- `maintenance_notify_emails` 表（2026-10-31 建，本批仅扩展三列）；
- 发送记录表 `maintenance_notification_logs`（本批新建）与公开/管理员 RPC（提交、确认、退订、管理员列表、发送记录）；
- Edge Function `maintenance-notify`（已有，群发）与 `email-dispatch`（本站统一邮件发送函数），以及本批新增的 `maintenance-subscribe`（订阅 + 确认邮件）与 `maintenance-notify-single`（单发）；
- 新后台「维护订阅」页签的前端代码。
