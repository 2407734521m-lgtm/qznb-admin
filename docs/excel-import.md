# 全站通用 Excel 导入导出（工单 #55 第 8 批，473~480）

后端已上线（主站 qznb 仓 PR #1171，合并 e1d6f817，迁移
`supabase/migrations/20261220093000_excel_import.sql`）。新后台本仓只做前端。

## 字段清单（473）

`get_excel_import_spec(p_kind)`：`event_registration`（活动报名，2 字段：
成员用户名必填、显示名称选填）或 `recruit_application`（招聘申请，6 字段：
应聘职位、姓名、QQ 邮箱必填，电话、自我介绍、相关经历选填）。字段清单与校验
规则从这个接口拿，与导入 RPC 用同一份。

## 前端文件

- `src/utils/excelImport.ts`：RPC 封装（4 个，名与参数逐字按契约）、ExcelJS
  模板生成（表头、列宽、必填标色、下拉校验、填写说明页）、`.xlsx` 解析（按表头
  拼行对象，最多 500 行）、失败行 CSV 导出。
- `src/views/admin/ExcelImportDialog.vue`：活动报名与招聘申请共用的导入弹窗。
- 活动页签（`src/views/admin/events/index.vue`）：每行“导入报名”按钮 + 报名名单
  展开区“下载模板 / 导入报名”；导入须传 `event_id`。
- 招聘页签（`src/views/admin/recruit/index.vue`）：顶部工具栏“下载模板 / 导入申请”。

## 流程（474~476，复用成员导入 081 同款）

默认干跑校验 → 上传 `.xlsx` 后前端用 ExcelJS 逐行解析 → 调
`validate_import_rows` → 渲染逐行校验结果列表（Excel 行号 = row_no + 1、
通过/失败、失败原因）→ 用户切“正式导入”二次确认 → 传 `p_dry_run: false` →
展示 inserted / skipped / failed 与 `audit_log_id`。干跑只校验不入库、不写审计。

## 失败明细导出（479）

不另建导出 RPC：校验/导入返回里失败行带完整原始 row 与失败原因，前端据此出
CSV 再改再传。校验结果区与导入结果区各有“导出失败行 CSV”按钮。

## 权限（480）

活动导入 admin/超管可见，招聘导入仅超管可见；入口权限走 `my_role()`，未完成
二级 PIN 的管理员会话返回 member，入口置灰，后端再校验一次。无权限调 RPC 一律
`42501`。

## 第三方来源

模板生成与文件解析用 ExcelJS（MIT，4.4.0），只借工作簿读写做法；页面文案与
`THIRD_PARTY_NOTICES.md` 均已标明来源。
