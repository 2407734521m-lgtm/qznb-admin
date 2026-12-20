# 成员信用分 / 信任等级（工单 #55 第 12 批，wo55-511~519）

> 后端契约唯一依据：主站 qznb 仓 `docs/wo55-big12-credit-contract.md`
> （后端 PR #1188，迁移 `20261220170000_wo55_big12_credit.sql` 已落生产库）。
> 本文件只写新后台前端的接线，不重复后端契约。

## 来源与许可证

信任等级 0~4 模型、新人沙盒、举报扣分、每日回分、低于阈值自动限制、申诉通道
照抄 discourse/discourse（https://github.com/discourse/discourse，**GPL-2.0**，
仓库根 `LICENSE.txt` 与 GitHub API 的 license 字段均为 GPL-2.0；清单记的 GPL-2.0
与实查一致）。Discourse 是 Ruby on Rails + Ember 栈，无法原样跑在本站
TypeScript + Supabase 架构上，没有照搬上游的 Ruby / Ember 代码，模型已由后端
按原样逐行移植成 SQL。Discourse 本身没有数字信用分，分数与阈值是本站适配层。

## 前端文件

| 文件 | 说明 |
| --- | --- |
| `src/utils/credit.ts` | RPC 封装与类型：`admin_list_credit` / `get_member_credit` / `admin_adjust_credit` / `admin_set_credit_level` / `credit_settings` 表直读；等级名与事件类型中文 |
| `src/views/admin/credit/index.vue` | 「安全与审批」分组「信用分与信任等级」页签：信用分列表、成员明细弹窗、仅超管的手动调分与锁定等级、配置说明 |
| `src/router/modules/admin.ts` | `adminSecurityRoutes` 新增 `credit` 页（`/admin/credit`，admin / 超管可见） |
| `src/locales/langs/zh.json` / `en.json` | `menus.admin.credit` 菜单文案 |

## 分数与阈值（展示用，数值只进配置表）

初始分 100；举报成立 -10；禁言 -15；每日回分 +2（须连续 7 天无违规）；
限制 <60 自动限制；恢复 ≥70 自动解除；新人沙盒 7 天；举报权重按等级 1/2/3/5/8。
等级：0 新手 / 1 初级 / 2 成员 / 3 活跃 / 4 领袖；4 级只走手动锁定。

## 权限口径

- 列表仅 admin / 超管（`admin_list_credit` 走 `my_role()`，含二级 PIN 门）；
  未完成二级 PIN 的管理员返回 member，本页提示先完成 PIN 验证。
- 手动调分与锁定等级仅超管（`admin_adjust_credit` 原因 8~500 字必填，
  `admin_set_credit_level` 传 0~4 或 NULL 解锁；后端再校验一次）。
- 改信用配置数值没有后端 RPC：本页只展示 `credit_settings` 的读值，不画编辑按钮。

## 未验项

真实管理员登录、端到端举报成立→扣分→自动限制→申诉→恢复，须用户真机验。
手动调分表单只核对到渲染为止，不真往生产库改任何人的分数。
