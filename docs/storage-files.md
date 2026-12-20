# 附件 / 图片管理（工单 #55 新后台大功能第 7 批，wo55-464~472）

概念来源：FileBrowser Quantum（Apache-2.0），只借文件管理界面的思路与交互做法（目录树浏览、按大小 / 时间 / 类型筛选、预览、批量操作、分享链接），前端全部自写，没有照搬 FileBrowser Quantum 的代码；后端是我们自己的 Supabase RPC。详见仓库根目录 `THIRD_PARTY_NOTICES.md`。

## 前端做了什么

- 新后台「附件管理」页签（`src/views/admin/storageFiles/index.vue`，路由 `/admin/system/storageFiles`，归「系统与发布」，仅超管）：
  - wo55-470 页签顶部用量区：调 `get_storage_usage`，总文件数、总大小、各桶文件数与大小（0 对象桶也显示一行）。
  - wo55-464 文件列表：按桶列文件（路径、大小、上传人、上传时间），调 `list_storage_files`，服务端分页（每页 50）。
  - wo55-471 目录树浏览 + 预览 + 批量操作：面包屑 + 子目录 chips（后端无“列子目录” RPC，子目录从当前页文件路径的第一段派生）+ 目录前缀跳转；图片直接预览、视频 / 音频给播放控件、其他类型只显示文件信息（不编造预览能力）；分享链接未做——本站附件不对外分享，只做站内预览。
  - wo55-465 文件行“被引用 / 孤儿”标识：调 `check_file_references`，列表页只对当前页批量并行查，不对整桶 N+1 循环；单行也可点“查引用”。
  - wo55-467 “孤儿文件”区：调 `list_orphan_files`（直接调它，不自己循环 464+465），可预览 + 按大小 / 时间 / 类型筛选。
  - wo55-468 孤儿列表批量删除 + 确认：确认弹窗前先把待删清单下载成 JSON 备份文件；确认后先调 `delete_storage_files`（后端复核，被引用的拒绝并逐个返回原因），再对已删的调 Storage API `remove` 清 S3 实体；S3 清理失败如实提示，不谎称删干净了；失败原样显示后端文案。
  - wo55-466 重复文件分组列表：调 `find_duplicate_files`，分组展示（重复 / 疑似重复、eTag、派生小图标记、被引用标记）。
  - wo55-469 重复分组“保留这份”：先逐个调 `reassign_file_reference` 把其他份的引用改到保留的这份，改引用失败的那份不删；再调 468 删其余份（数据库记录 + S3 实体）。
  - wo55-472 删除记录可在日志页签查看：日志页签 `ACTION_LABELS` 已补 `delete_storage_files`（删除附件文件）与 `reassign_file_reference`（改引用到保留文件）的中文名；删除审计由后端 RPC 内写（`log_admin_action_id`），前端不再重复记一条。操作种类 chips 与操作筛选从已加载记录派生，新动作出现后自动可筛。
- 路由与导航：路由注册在 `src/router/modules/admin.ts` 的 `adminSystemRoutes`（侧栏与全局搜索均由路由驱动，注册即有入口）；`src/views/admin/opsStudio/index.vue` 的 `TABS_ALL` 与 `TAB_ROUTES` 也已补 `storageFiles`（角色自检与功能清单工具用这张表）。
- 共享封装：`src/utils/storageFiles.ts`（类型、8 个桶、大小格式化、类型判定、7 个 RPC 封装 + `rpcErrMsg` 原样返回后端 message + `rpcErrCode` 取 PostgREST 错误码）。

## 后端契约（以生产库已落地的迁移为准，前端已按落库后端对齐）

后端以迁移 `20261220090000_storage_files.sql` 落库：7 个 RPC 均已在生产库存在（任务方逐个回读验证全在）。前端按以下真实签名实现：

| RPC | 参数 | 返回 |
| --- | --- | --- |
| `list_storage_files` | `p_bucket, p_prefix=null, p_limit=50, p_offset=0` | `{"total","rows","limit","offset"}`；行含 `bucket/path/name/size/mimetype/owner/uploader/created_at`；`p_limit` 夹在 1~200 |
| `check_file_references` | `p_bucket, p_path` | `{"bucket","path","referenced","references":[{"table","column","row_id","value"}]}`；无引用为空数组 + `referenced=false`；传入完整 API 地址也可 |
| `find_duplicate_files` | `p_bucket=null`（null 查全部桶） | `{"groups":[...],"group_count":n}`；每组含 `bucket/kind/etag/size/file_count/files[{path,size,created_at,is_derived,referenced}]`；`kind=duplicate`（同桶同 eTag）或 `suspected`（eTag 为空时按桶+大小+后缀）；`is_derived=true` 的是 `_128/_480` 派生小图 |
| `list_orphan_files` | `p_bucket, p_limit=50, p_offset=0` | `{"total","rows","limit","offset"}`，行结构与 `list_storage_files` 一致 |
| `delete_storage_files` | `p_bucket, p_paths text[]` | `{"deleted":[...],"rejected":[{"path","reason","referenced_by"?}],"audit_id":...}`；`reason` 为 `referenced`（附 `referenced_by` 如 `["posts.image_url"]`）/`not_found`/`not_a_storage_path_for_bucket` |
| `reassign_file_reference` | `p_bucket, p_old_path, p_new_path` | `{"updated":[{"table","column","row_id"}],"audit_id":...}`；新路径必须已在该桶存在；改后值存为桶内相对路径规范形式 |
| `get_storage_usage` | 无 | `{"buckets":[{"bucket","file_count","total_bytes"}],"total_files","total_bytes"}`；0 对象桶（videos）也返回一行 |

约定：

- 8 个桶：avatars、chat-media、db-backups、media、site-assets、song-audio、videos（0 对象）、x-media。
- 全部只许超管，未完成二级 PIN 的会话会报 42501，前端提示去完成二级验证，不伪造会话、不绕门验证。
- 诚实说明：`delete_storage_files` 只删 `storage.objects` 行，S3 实体字节仍在，前端随后调 Storage API `remove` 才算删干净；S3 清理失败时页面如实说，不谎称删干净了。
- 常见错误：42501 非超管 / 未完成二级验证；22023 桶名不在 8 个实查桶内。

## 错误处理

后端已部署上线，不再做“后端未部署”降级判定：调用失败只意味着调用写错了或后端报错，页面直接展示后端返回的文案。非超管打开本页只显示提示、不调列表 RPC；42501 时显示二级验证提示。

## 未验证

- 未做真实会话验证：前端只做了 vue-tsc 与 vite build；超管真机验证（真实管理员登录、端到端删孤儿文件与改引用）等 PR 合并部署后由用户在手机上验。
- 未伪造会话、未绕过二级 PIN 门做验证。
- 删除 / 改引用按钮只看得到、不要真点：线上核对不做破坏性操作。
