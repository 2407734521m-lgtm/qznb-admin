-- gap1 第 2 项（日志覆盖面缺口补写）：admin_audit_logs 加“不可删”兜底约束。
-- 现状（2026-12-26 生产库实测）：
--   * RLS 已开（relrowsecurity=true），仅有一条策略 a_sel（SELECT，admin/super_admin）；
--     PostgREST 侧任何角色都无法 INSERT/UPDATE/DELETE，写入只走 SECURITY DEFINER 的
--     log_admin_action_id 等函数。前端“只追加、不可删除或修改”的说法在 API 层已成立。
--   * 但 RLS 不拦 service_role（relforcerowsecurity=false、无触发器），持 service_role
--     密钥者或 Edge Function 仍可 DELETE。补一条 BEFORE DELETE 触发器把这条旁路堵上。
-- 选择理由（RLS vs 触发器）：不选 FORCE RLS——它会同时约束表属主，SECURITY DEFINER
--   的日志写入函数（log_admin_action_id 等）INSERT 时也会被 RLS 拦（无 INSERT 策略），
--   会直接打断全部审计写入；触发器只拦 DELETE，INSERT/SELECT 原样通过，且与现有写入
--   路径无关。轮转影响：本仓无任何日志轮转/清理任务（全仓 grep 无 admin_audit_logs
--   删除引用），触发器不会拦住正常写入；将来如需 retention 清理，须先在迁移里
--   DROP TRIGGER 再删，不可静默绕过。
-- 本文件只改库结构，不动任何数据；是否应用到生产由协调员/用户确认后执行（见 PR 说明）。

begin;

create or replace function public.prevent_admin_audit_logs_delete()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'admin_audit_logs is append-only and cannot be deleted';
end;
$function$;

drop trigger if exists trg_admin_audit_logs_no_delete on public.admin_audit_logs;
create trigger trg_admin_audit_logs_no_delete
before delete on public.admin_audit_logs
for each row execute function public.prevent_admin_audit_logs_delete();

commit;
