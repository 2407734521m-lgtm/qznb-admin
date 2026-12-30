# 回收站后台前端接线（工单 #55 第 16 批，wo55-547~555）

> 契约唯一依据：后端契约 docs/wo55-big15-openapi-contract.md（qznb 主仓，后端 PR
> 待合并，迁移 20261231020000_wo55_big15_openapi_recycle）。
> 本页不自拟 RPC 名、参数名、返回值形状或表名。

## 入口

- 菜单：「内容管理」分组 → 「回收站」，路由 `/admin/content/recycleBin`，
  组件 `src/views/admin/recycleBin/index.vue`。
- 路由注册只改 `src/router/modules/admin.ts` 一行（`adminContentRoutes` 内，
  紧跟「内容管理」），菜单由路由自动生成；另加中英文菜单文案
  `menus.admin.recycleBin`（`src/locales/langs/zh.json` / `en.json`）。
- 另在「应用与版本」分组「应用管理」页（`src/views/admin/appCenter/index.vue`）
  的软件公告记录上补了“删除”按钮，调 `trash_delete_content('announcement', id)`，
  公告进回收站、30 天内可恢复（549 的公告埋点；公告此前没有任何删除入口）。

## 列表（552）

- 列表：`admin_list_trash_items(p_kind=null, p_status=null, p_limit=50, p_offset=0)`，
  返回 `{total, rows}`（数组返回也兼容）；类型与状态筛选为下拉框
  （全部 = 不传过滤值），分页 50 条。行含 `id` / `kind` / `original_table` /
  `original_id` / `deleted_by` / `preview`（快照里的标题或正文前 100 字）/
  `status` / `deleted_at` / `expires_at` / `restored_at` / `purged_at`。
- 类型：post 动态 / confession 表白 / announcement 公告 / photo 照片。
- 状态：trashed 回收站中 / restored 已恢复 / purged 已彻底删除。
- 超期倒计时（551）：trashed 的行按 `expires_at` 算“X 天后彻底删除”；
  超过 30 天的由每日定时任务自动清理（清理前快照先备份到工作区）。

## 恢复 / 彻底删除 / 批量清空（550 / 554 / 555）

- 恢复：行内“恢复”调 `restore_trash_item(p_trash_id)`，原行恢复回原表，
  评论 / 点赞 / 附件一并回来。只许删除本人或超管（554）：前端按当前用户 id
  （`supabase.auth.getUser()`）比对 `deleted_by` 置灰恢复按钮，后端再校验一次；
  取不到当前用户 id 时恢复按钮一律置灰，超管除外。
- 关联检查（555）：原行没了 / 作者没了 / 照片的相册没了，恢复失败并给明确提示。
- 彻底删除：行内“彻底删除”调 `admin_purge_trash_item(p_trash_id)`，原行与
  回收站记录都会被真删，无法再恢复。**仅超管**。注意：管理员手动 purge
  清不了 storage 文件（只有每日清理 Edge Function 清），见后端契约 §9。
- 批量清空：勾选多行后调 `admin_purge_trash_items(p_trash_ids)`，逐个彻底删除，
  失败的行跳过并计数（返回 `{purged, skipped}`）。**仅超管**。

## 权限

- 页面仅 admin / 超管：`my_role()` 含二级 PIN 门，未完成二级 PIN 的管理员会话返回
  `member`，页面只显示提示、不发任何 RPC（后端再校验一次）。
- 恢复只许删除本人或超管；彻底删除与批量清空只许超管。前端按 `my_role()` 与
  当前用户 id 置灰并说明原因。
- 成员端找回（553）在主站「我的」→「我的动态」页的回收站区块，不在本仓。

## 来源与许可证

回收站模型照抄 directus/directus（自 v12.0.0 起 MSCL-1.0-GPL，实查与清单一致），
修订快照模型，已由后端移植成 SQL + Edge Function trash-cleanup，本仓只调 RPC。
Directus 本身没有回收站页，本批的恢复 RPC / 每日清理 / 后台页签 / 成员端找回是
清单 550~553 的本站实现。详见 `THIRD_PARTY_NOTICES.md`。

## 已对齐项（2026-12-31 按后端契约最终版 + 迁移 SQL 核实）

1. 6 个 RPC 的参数名与返回形状：列表返回 `{total, rows}`；恢复返回
   `{restored: true}`；单条彻底删除返回 `{purged: true}` 或
   `{purged: false, reason}`；批量清空返回 `{purged, skipped}`。
2. 状态值集合：后端是 trashed / restored / purged 三态；类型值集合是
   post / confession / announcement / photo 四类。
3. 权限口径：列表 admin / 超管；恢复只许本人或超管；彻底删除与批量清空
   只许超管。前端恢复按钮按本人比对置灰，超管专属按钮按 `my_role()` 置灰。
4. 后端迁移：`supabase/migrations/20261231020000_wo55_big15_openapi_recycle.sql`；
   后端 PR 待合并；Edge Function trash-cleanup 待部署；每日清理 cron
   （`~/workspace/tools/trash-cleanup-tick.py`，每天 03:30）待建。
