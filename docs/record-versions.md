# 审计时间线：前后值对比 + 一键还原（工单 #55 新后台大功能第 6 批，wo55-454~463）

概念来源：PaperTrail（MIT），只借“每次改动记改前 / 改后快照 + 可还原”的概念，前端全部自写，没有照搬 PaperTrail 的代码。详见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 前端做了什么

- 操作日志页签内「版本记录」区（`src/views/admin/logs/index.vue`，默认收起，不新增路由 / 页签）：
  - wo55-458 展开对比：每行可展开，左右两列「改前 / 改后」，按后端 `diff` 字段标红绿——改了的字段行改前值红底、改后值绿底；未改字段只列字段名、灰字。值渲染复用敏感字段打码（密码 / 密钥 / token 类打码）。对照组件 `src/views/admin/logs/RecordVersionCompare.vue`。
  - wo55-459 还原按钮：展开对比视图内「还原到这次改动之前」，仅超管可见（前端只做隐藏，后端 RPC 再校验一次）。
  - wo55-460 还原确认：点还原 → `ElMessageBox.confirm`（写清目标表 / 目标 id / 改动时间）→ 确认后调还原 RPC → 成功 `ElMessage.success` + `logAdminAction('record_version_restore', …)` 写审计 + 刷新版本列表。
  - wo55-461 筛选区：目标表（ElSelect，选项从已加载版本记录派生，不硬编码表名）/ 操作人（ElSelect，操作人名走后端返回的 `actor_display_name`，缺失时走 profiles 解析）/ 时间（复用现有 timeOptions：全部 / 今天 / 近 7 天 / 近 30 天）。三项都走服务端参数（`p_target_table` / `p_actor` / `p_from` / `p_to`）。
  - wo55-462 还原失败：`rpcErrMsg` 原样显示后端文案（如“关联数据已被删除，无法还原”），不自己编成功态、不写“已还原”；失败时不刷新列表、不清展开态。
  - wo55-463 活动改动：同一版本列表，目标表 = 活动表（events）时同样可展开对比与还原，不另建页面；筛选下拉里活动表与其他表并列。
- 共享封装：`src/utils/recordVersions.ts`（类型、目标表 / 操作中文名、diff 条目提取、未改字段、对比值渲染与打码、2 个 RPC 封装）。

## 后端契约（以生产库已落地的迁移为准，前端已按落库后端对齐）

后端以迁移 `20261220040000_record_versions.sql` 落库：表 `record_versions` 与 5 个函数均已在生产库存在。前端按以下真实签名实现：

| RPC | 参数 | 返回 |
| --- | --- | --- |
| `admin_list_record_versions` | `p_target_table=null, p_actor=null, p_from=null, p_to=null, p_limit=50, p_offset=0` | `{"total":总数,"rows":[...],"limit":..,"offset":..}`；rows 每行 `id, target_table, target_id, operation, before_data, after_data, diff, actor, actor_display_name, created_at`，按 created_at desc, id desc；`p_to` 为开区间上界；`p_limit` 夹在 1~200 |
| `restore_record_version` | `p_version_id` | `{"ok":true,"version_id":..,"target_table":..,"target_id":..,"operation":..,"restored":true,"audit_id":..}` |

字段约定：

- `record_versions`：`id`（bigint）, `target_table`（只取 'profiles' / 'board_messages' / 'app_announcements' / 'events'）, `target_id`（text）, `operation`（'update' / 'delete' / 'restore'）, `before_data` / `after_data`（jsonb）, `diff`（jsonb，形状 `{字段名: {"before": 值, "after": 值}}`）, `actor`（uuid）, `created_at`。RLS 仅超管可读。
- 还原只改 diff 里的字段（排除 id / created_at / role / username / joined 身份类字段）；删过的记录按快照整行插回；还原本身记一版 operation='restore'，可反悔。
- 还原常见错误：42501 非超管；P0002 版本不存在 / 记录已被删；22023 无可还原内容；23503 关联数据缺失（后端明文，原样显示）；P0001 记录已存在（可能已还原过）。
- 埋点口径（与任务原假设的两处出入）：改公告、改活动没有 SECURITY DEFINER 函数，前端直连表改，故公告板与活动走 AFTER UPDATE OR DELETE 触发器记版本；App 公告上下架走 `admin_set_app_announcement_status` 函数内埋点；成员资料走 `admin_update_profile` 函数内埋点；删成员账号走两条删号函数删前快照。成员自改资料（profiles 直连）不在本次埋点内。只记“真改动”（diff 为空不写行）。

## 错误处理

后端已部署上线，不再做“后端未部署”降级判定：调用失败只意味着调用写错了或后端报错，页面直接展示后端返回的文案。版本记录仅超管可见，非超管打开本区只显示提示、不调列表 RPC。

## 未验证

- 未做真实会话验证：前端只做了 vue-tsc 与 vite build；超管真机验证（真实管理员登录、端到端改资料 → 记版本 → 对比 → 还原）等 PR 合并部署后由用户在手机上验。
- 未伪造会话、未绕过二级 PIN 门做验证。
- 表里目前 0 行：版本数据要等真实改动发生后才有，线上核对只能看到空态与筛选区。
