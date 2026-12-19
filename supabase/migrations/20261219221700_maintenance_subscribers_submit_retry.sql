-- 工单 #55 新后台大功能第 1 批：维护模式邮箱订阅（wo55-408/413/415）
-- 提交 RPC + 订阅列表 counts + 发送记录 subscriber_id。
-- 写法照抄已应用的 20261219214500：language plpgsql security definer
-- set search_path = ''，函数体内全部表名加 public. 前缀，revoke 后再 grant。
-- 不动已应用的迁移文件，不删数据。

begin;

-- wo55-408：公开提交订阅 ---------------------------------------------------
-- 限流只在真正要发确认邮件的路径（新插入 / 重新激活）上判定；
-- 已存在未退订的行直接回 already，不发邮件，也不受限流影响。
create or replace function public.submit_maintenance_subscription(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_row public.maintenance_notify_emails%rowtype;
  v_count bigint;
  v_last timestamptz;
begin
  if v_email = '' or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    return jsonb_build_object('ok', false, 'error', '邮箱格式不正确');
  end if;

  select * into v_row
    from public.maintenance_notify_emails
   where email = v_email
   order by id
   limit 1;

  if found and v_row.unsubscribed_at is null then
    return jsonb_build_object('ok', true, 'already', true);
  end if;

  select count(*), max(l.created_at)
    into v_count, v_last
    from public.maintenance_notification_logs l
   where l.subscriber_email = v_email
     and l.kind = 'confirm'
     and l.created_at >= pg_catalog.now() - interval '24 hours';

  if v_count >= 5
     or (v_last is not null and v_last >= pg_catalog.now() - interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', '请求太频繁，请稍后再试');
  end if;

  if found then
    update public.maintenance_notify_emails
       set token = pg_catalog.gen_random_uuid()::text,
           confirmed_at = null,
           unsubscribed_at = null,
           created_at = pg_catalog.now()
     where id = v_row.id;
    return jsonb_build_object('ok', true, 'reactivated', true);
  end if;

  insert into public.maintenance_notify_emails (email, token)
  values (v_email, pg_catalog.gen_random_uuid()::text);

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.submit_maintenance_subscription(text)
  from public, anon, authenticated;
grant execute on function public.submit_maintenance_subscription(text)
  to anon, authenticated;

-- wo55-413：订阅列表加上 counts --------------------------------------------
-- counts 按全表算，只受 p_search 影响、不受 p_status 影响；
-- total/rows 形状一字不动。toNotify = 已确认且未退订（可收恢复通知的人数）。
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
  v_counts jsonb;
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

  select jsonb_build_object(
      'toNotify', count(*) filter (where s.confirmed_at is not null and s.unsubscribed_at is null),
      'confirmed', count(*) filter (where s.confirmed_at is not null and s.unsubscribed_at is null),
      'pending', count(*) filter (where s.confirmed_at is null and s.unsubscribed_at is null),
      'unsubscribed', count(*) filter (where s.unsubscribed_at is not null)
    )
    into v_counts
    from public.maintenance_notify_emails s
   where (p_search is null or p_search = '' or s.email ilike '%' || p_search || '%');

  return jsonb_build_object('total', v_total, 'rows', v_rows, 'counts', v_counts);
end;
$function$;

revoke all on function public.admin_list_maintenance_subscribers(text, text, int, int)
  from public, anon;
grant execute on function public.admin_list_maintenance_subscribers(text, text, int, int)
  to authenticated;

-- wo55-415：发送记录加 subscriber_id ----------------------------------------
alter table public.maintenance_notification_logs
  add column if not exists subscriber_id bigint;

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
          'subscriber_id', l.subscriber_id,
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
