-- 工单 #55 新后台大功能第 1 批：维护模式邮箱订阅（wo55-407/409/410/413）
-- 在现有表 public.maintenance_notify_emails 上扩展 Cachet v2.4.1（BSD-3-Clause）订阅模型：
-- 订阅表 + 邮箱确认 + 退订 + 按确认列表群发。复用现有表，不新建第二张订阅表。
-- 授权写法照抄 qznb 仓现有公开 RPC：language plpgsql security definer
-- set search_path = ''，函数体内全部表名加 public. 前缀，revoke 后再 grant。
-- 不动 maintenance_notify_emails 的现有策略与触发器，不删数据。

begin;

-- wo55-407：表扩展 ---------------------------------------------------------
alter table public.maintenance_notify_emails
  add column if not exists token text,
  add column if not exists confirmed_at timestamptz,
  add column if not exists unsubscribed_at timestamptz;

-- 现有行是旧表单登记的，视为已确认，保持现有群发行为不变。
update public.maintenance_notify_emails
   set token = pg_catalog.gen_random_uuid()::text
 where token is null;

update public.maintenance_notify_emails
   set confirmed_at = created_at
 where confirmed_at is null;

alter table public.maintenance_notify_emails
  alter column token set not null;

create unique index if not exists maintenance_notify_emails_token_key
  on public.maintenance_notify_emails (token);

create index if not exists maintenance_notify_emails_confirmed_unsub_idx
  on public.maintenance_notify_emails (confirmed_at, unsubscribed_at);

-- wo55-407：发送记录表（单发确认/退订/个别通知；批量恢复群发仍走 email_delivery_logs）
create table if not exists public.maintenance_notification_logs (
  id bigint generated always as identity primary key,
  subscriber_email text not null,
  kind text not null check (kind in ('individual', 'recovery', 'confirm')),
  status text not null,
  provider_message_id text,
  error_code text,
  actor_id uuid,
  created_at timestamptz not null default pg_catalog.now()
);

alter table public.maintenance_notification_logs enable row level security;

revoke all on table public.maintenance_notification_logs
  from public, anon, authenticated;

-- wo55-409：邮箱确认 -------------------------------------------------------
create or replace function public.public_confirm_maintenance_subscription(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row public.maintenance_notify_emails%rowtype;
begin
  if p_token is null or p_token = '' then
    return jsonb_build_object('ok', false, 'error', '链接无效或已退订');
  end if;

  select * into v_row
    from public.maintenance_notify_emails
   where token = p_token;

  if not found or v_row.unsubscribed_at is not null then
    return jsonb_build_object('ok', false, 'error', '链接无效或已退订');
  end if;

  if v_row.confirmed_at is not null then
    return jsonb_build_object('ok', true, 'already', true);
  end if;

  update public.maintenance_notify_emails
     set confirmed_at = pg_catalog.now()
   where id = v_row.id;

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.public_confirm_maintenance_subscription(text)
  from public, anon, authenticated;
grant execute on function public.public_confirm_maintenance_subscription(text)
  to anon, authenticated;

-- wo55-410：退订 -----------------------------------------------------------
create or replace function public.public_unsubscribe_maintenance(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row public.maintenance_notify_emails%rowtype;
begin
  if p_token is null or p_token = '' then
    return jsonb_build_object('ok', false, 'error', '链接无效');
  end if;

  select * into v_row
    from public.maintenance_notify_emails
   where token = p_token;

  if not found then
    return jsonb_build_object('ok', false, 'error', '链接无效');
  end if;

  if v_row.unsubscribed_at is not null then
    return jsonb_build_object('ok', true, 'already', true);
  end if;

  update public.maintenance_notify_emails
     set unsubscribed_at = pg_catalog.now()
   where id = v_row.id;

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.public_unsubscribe_maintenance(text)
  from public, anon, authenticated;
grant execute on function public.public_unsubscribe_maintenance(text)
  to anon, authenticated;

-- wo55-413：管理员订阅列表 -------------------------------------------------
create or replace function public.admin_list_maintenance_subscribers(
  p_search text default null,
  p_status text default 'all',
  p_limit int default 50,
  p_offset int default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_limit int := greatest(1, least(100, coalesce(p_limit, 50)));
  v_offset int := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  if coalesce(public.my_role(), '') not in ('admin', 'super_admin') then
    raise exception using errcode = '42501', message = 'forbidden: admin only';
  end if;

  select count(*) into v_total
    from public.maintenance_notify_emails s
   where (p_search is null or p_search = '' or s.email ilike '%' || p_search || '%')
     and (
       coalesce(p_status, 'all') = 'all'
       or (p_status = 'pending' and s.confirmed_at is null and s.unsubscribed_at is null)
       or (p_status = 'confirmed' and s.confirmed_at is not null and s.unsubscribed_at is null)
       or (p_status = 'unsubscribed' and s.unsubscribed_at is not null)
     );

  select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
    into v_rows
    from (
      select
        jsonb_build_object(
          'id', s.id,
          'email', s.email,
          'subscribed_at', s.created_at,
          'confirmed_at', s.confirmed_at,
          'unsubscribed_at', s.unsubscribed_at
        ) as item,
        s.created_at
      from public.maintenance_notify_emails s
     where (p_search is null or p_search = '' or s.email ilike '%' || p_search || '%')
       and (
         coalesce(p_status, 'all') = 'all'
         or (p_status = 'pending' and s.confirmed_at is null and s.unsubscribed_at is null)
         or (p_status = 'confirmed' and s.confirmed_at is not null and s.unsubscribed_at is null)
         or (p_status = 'unsubscribed' and s.unsubscribed_at is not null)
       )
     order by s.created_at desc
     limit v_limit
     offset v_offset
    ) x;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end;
$function$;

revoke all on function public.admin_list_maintenance_subscribers(text, text, int, int)
  from public, anon;
grant execute on function public.admin_list_maintenance_subscribers(text, text, int, int)
  to authenticated;

-- wo55-413：管理员发送记录 -------------------------------------------------
create or replace function public.admin_list_maintenance_send_logs(
  p_limit int default 50
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_limit int := greatest(1, least(100, coalesce(p_limit, 50)));
  v_dispatch jsonb;
  v_singles jsonb;
begin
  if coalesce(public.my_role(), '') not in ('admin', 'super_admin') then
    raise exception using errcode = '42501', message = 'forbidden: admin only';
  end if;

  select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
    into v_dispatch
    from (
      select
        jsonb_build_object(
          'event_key', l.event_key,
          'status', l.status,
          'provider_message_id', l.provider_message_id,
          'created_at', l.created_at,
          'updated_at', l.updated_at
        ) as item,
        l.created_at
      from public.email_delivery_logs l
     where l.category = 'maintenance_recovery'
     order by l.created_at desc
     limit v_limit
    ) x;

  select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
    into v_singles
    from (
      select
        jsonb_build_object(
          'subscriber_email', l.subscriber_email,
          'kind', l.kind,
          'status', l.status,
          'provider_message_id', l.provider_message_id,
          'error_code', l.error_code,
          'created_at', l.created_at
        ) as item,
        l.created_at
      from public.maintenance_notification_logs l
     order by l.created_at desc
     limit v_limit
    ) x;

  return jsonb_build_object('dispatch', v_dispatch, 'singles', v_singles);
end;
$function$;

revoke all on function public.admin_list_maintenance_send_logs(int)
  from public, anon;
grant execute on function public.admin_list_maintenance_send_logs(int)
  to authenticated;

commit;
