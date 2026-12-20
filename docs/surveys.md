# 问卷调查 / 投票系统（工单 #55 第 9 批，wo55-481~490）

## 后端（主站 qznb 仓，不在本仓）

- 契约：`docs/wo55-big9-survey-contract.md`（主站仓），前端按契约写，不自拟 RPC 名、参数名、返回值形状或错误码。
- 迁移 `20261220130000_wo55_big9_surveys.sql`（后端 PR #1176，已落生产库）：`create_survey` / `update_survey` /
  `list_surveys` / `get_survey` / `submit_survey_response` / `survey_results` / `close_expired_surveys`。
- 补丁迁移 `20261220140000_wo55_big9_admin_list_surveys.sql`（后端 PR #1177）：新增 `admin_list_surveys()`——
  契约的 `list_surveys` 只返 open/closed，不返草稿，管理员在页签里看不到草稿、没法发布。
  仅 admin/super_admin（走 `my_role()`，含二级 PIN 门），返回全部状态含草稿（草稿在前），
  字段与 `list_surveys` 一致另加 `created_by`，绝不返 `member_id` / `dedup_key`。

## 前端（本仓）

- `src/views/admin/surveys/index.vue`：「问卷调查」页签。问卷列表（全部状态，草稿 / 进行中 / 已截止，
  含 `response_count`）+ 新建问卷 / 投票 + 问题编辑器（单选 / 多选 / 填空 / 评分 / 排序，
  选项编辑，单选题 jumps 跳转规则编辑）+ 状态操作（发布 draft→open、截止 open→closed，
  有提交后问题编辑区置灰并提示后端会拒绝）+ 统计页（单选 / 多选计数、评分均分、排序平均名次、
  填空只显作答数不显原文）。
- `src/utils/surveys.ts`：RPC 封装与类型、问题校验（与后端同款口径，前端先拦一遍，后端再校验一次）、
  错误码分流（42501 看 message：`not logged in` 登录失效、`not authorized` 非管理员或未完成二级 PIN、
  `results not published` 结果未公示；22023 为业务校验失败）。
- 投票（`kind='vote'`）与问卷同一套组件，只换文案与展示样式。
- 匿名问卷结果页绝不显示提交人；统计只返聚合，前端也不从别处拼提交人。

## 导航注册（照第 7 批附件管理页签的做法）

- 路由：`src/router/modules/admin.ts`，`adminContentRoutes`（「内容与活动」分组）下新增 `surveys` 子路由，
  角色 `R_SUPER` / `R_ADMIN`。侧栏与命令面板（全局搜索）都从路由菜单派生，路由一加即有入口。
- 文案：`src/locales/langs/zh.json` / `en.json`，`menus.admin.surveys`。
- 运营指挥台：`src/views/admin/opsStudio/index.vue`，`TABS_ALL` 与 `TAB_ROUTES` 各加一行。

## 来源声明

思路只借 Formbricks 的问卷模型（AGPL-3.0），未抄一行代码。详见 `THIRD_PARTY_NOTICES.md`。
页面文案同样注明来源。

## 未验项

真实管理员登录、端到端新建问卷→发布→统计须用户真机验。核对只到页面渲染为止，
不要在生产库建任何真实问卷做核对。
