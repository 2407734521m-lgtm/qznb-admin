# 积分与徽章后台（工单 #55 第 11 批，wo55-501~510）

新后台「成员管理」分组新增「积分与徽章」页签（`/admin/points`），只做前端；
后端在主站 qznb 仓（PR #1186，迁移 `supabase/migrations/20261220160000_wo55_big11_points.sql` 已执行生产库）。
契约唯一依据：主站 `docs/wo55-big11-points-contract.md`。

## 页签内容（4 个子页签）

| 子页签 | 数据口径 |
| --- | --- |
| 账本流水 | 按成员查。自己的账本走 `get_my_ledger(p_limit, p_offset)`；他人账本走 `point_ledger` 表直读（RLS `pl_sel` 放行 PIN 已验证的管理员读全部）；等级与总分读 `member_level` 视图。 |
| 排行榜 | `get_points_leaderboard(p_limit)`，只含累计积分 > 0 的成员。 |
| 徽章规则 | `list_badges()`（全部徽章 + 本人解锁状态）；所选他人的已解锁徽章走 `get_member_badges(p_profile_id)`；「重新核算我的徽章」走 `recheck_my_badges()`。只做展示与说明，不提供改规则的入口。 |
| 手动加 / 扣分 | `award_points(p_profile_id, p_points, p_ref_type?, p_ref_id?)`，仅超管。 |

## 权限

- 页签本身管理员与超管均可见（路由 roles 为 ALL）。
- 手动加 / 扣分只许超管：前端按 `my_role()` 置灰（未完成二级 PIN 的管理员返回 member，入口置灰并说明原因），后端 `award_points` 再校验一次。
- 未完成二级 PIN 的管理员查他人账本时，本页不发查询、直接提示先完成 PIN 验证（避免空表误导）。

## 缺口（实查后定，不要编接口去填）

1. **读他人账本没有现成 RPC**：契约只给了 `get_my_ledger`（只能读自己）。本页按契约 §1.1 用 `point_ledger` 表直读补齐（RLS `pl_sel` 明确放行管理员读全部），不是自拟 RPC。
2. **改徽章规则没有后端 RPC**：契约 §1.2 明确“本批不提供徽章增删改 RPC，徽章定义由迁移播种”。本页只展示徽章与解锁条件 JSON，不画改规则的按钮（不做假按钮）。

## 分值与等级（照抄上游，见契约 §4 / §5）

- 发动态 +20、被点赞 +10、活动签到 +10；手动发分超管指定，[-10000, 10000] 内非 0。
- 徽章规则 JSON：`{"kind": "total_points" | "post_count" | "like_count" | "checkin_count", "op": "=" | ">=", "min": 正整数}`。
- 成员等级 = 已解锁徽章的最高 level（无徽章默认 Lv1 beginner）；等级分段照抄上游 `config/gamify.php` 的 `badge_levels`：beginner=1 / intermediate=2 / advanced=3。
- 种子徽章 2 行：First Contribution（初露锋芒，`post_count = 1`）与 First Thousand Points（千分达成，`total_points >= 1000`），level 均为 1。
- 总分格式化按上游 `short_number()`：1000+ 显示 `1K+`、1000000+ 显示 `1M+`。

## 来源与许可证

规则照抄 qcod/laravel-gamify（https://github.com/qcod/laravel-gamify，**MIT**——
清单记的 GPL-3.0 是错的，以根 LICENSE.md 与 GitHub API 实查的 MIT 为准）。
PHP 包无法原样跑在本站 TypeScript + Supabase 架构上，记账与徽章判定已由后端
按原样逐行移植成 SQL；本仓只调 RPC / 读表，不抄上游代码。详见 THIRD_PARTY_NOTICES.md。

## 文件

- `src/views/admin/points/index.vue`：页签（4 个子页签）。
- `src/utils/points.ts`：RPC 封装、类型、原因 / 规则 / 等级文案、`short_number`。
- `src/router/modules/admin.ts`：成员管理分组新增 `points` 页（路由 roles ALL）。
- `src/locales/langs/zh.json` / `en.json`：`menus.admin.points`。

## 未验项

- 真实管理员登录后的渲染与数据（本机无后台会话，无法登录实测）。
- 端到端手动加分 → 账本 → 排行榜：须用户真机验；核对只到渲染为止，不往生产库写任何测试积分。
