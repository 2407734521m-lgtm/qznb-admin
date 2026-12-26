-- 20261226190000_authorized_request_dual_review.sql
--
-- gap1-3 开盒队列安全三项补齐（第 1 批第 3 项）。
--
-- 核实结论（2026-12-26，生产库 class-youth-archive2 实查 + 基底 e47929f 源码）：
--   1) 披露理由必填：缺失。live 的 admin_resolve_authorized_request(uuid, boolean, text)
--      里 p_note 可空（DEFAULT NULL），只校验超过 500 字；前端两处（开盒队列页、
--      审核中心开盒 tab）备注 prompt 文案都是「可留空」，空备注直接调 RPC。
--   2) 双人复核：缺失。RPC 只校验 my_role() in ('admin','super_admin')，单名管理
--      员点一下即完成披露；表上无复核人/复核时间字段，无待复核状态。
--   3) 日志不可删：已有。admin_audit_logs 已开 RLS，仅一条 SELECT 策略 a_sel
--      （admin/super_admin 可读），authenticated 仅有 SELECT 授权（无 INSERT/
--      UPDATE/DELETE），前端全仓只有 SELECT 调用、无删除入口。本迁移仍把披露两步
--      的审计写进 RPC 体内（不再只靠前端 logAdminAction），与
--      admin_decide_sensitive_action 的库内审计范式一致。
--   4) 过期失效：缺失。表上无 expires_at 列，三个 live 函数均无过期判断，无
--      pg_cron、无相关定时任务；跨日的 selected/pending 行可一直处理。生产现况
--      全表仅 2 行（2026-12-04，closed + completed），无积压，是结构性缺失。
--
-- 改什么：
--   1) authorized_request_queue 新增 resolved_by / resolved_at /
--      confirmed_by / confirmed_at（复核留痕）；status 增加 'pending_confirm'
--      （待复核）与 'expired'（已过期）。
--   2) admin_resolve_authorized_request（3 参签名不变）：p_found=true 时披露理由
--      必填（去空白后至少 3 个字，不足直接报错）；不再直接完成，改为写入
--      pending_confirm + 提交人/提交时间，并写库内审计
--      authorized_request_resolve_submitted；p_found=false（未找到）行为不变，
--      只补一条库内审计。处理前先把跨日的 selected/pending 行整批置为
--      expired（惰性过期，与 admin_decide_sensitive_action 在 decide 时置
--      expired 的范式一致）；被操作行已过期则报错。
--   3) 新增 admin_confirm_authorized_request(p_request_id, p_confirm, p_note)：
--      仅 pending_confirm 行可复核；复核人不得与提交人相同（否则报错）；通过
--      则正式完成（原完成副作用：通知申请人、关闭同日 pending 全移至此），
--      并写库内审计 authorized_request_disclose_confirmed；驳回须填理由
--      （至少 3 个字），行退回 selected、清空提交人，驳回理由写入
--      resolution_note（申请人可见），并写库内审计
--      authorized_request_confirm_rejected。
--   4) submit_authorized_request：pending_confirm 视同处理中（新申请进
--      pending 而非 selected），防止「待复核 + 新 selected」同日出现、绕过
--      每日最多完成一项；其余一字不动（函数体与生产 live 版逐字节一致）。
--   5) 不动 RLS：队列仍只有 SELECT 策略，写操作只走 SECURITY DEFINER RPC；
--      新函数同样 revoke public/anon、只 grant authenticated。
--
-- 是否影响现有数据：
--   - 存量行全部保留：新增列全可空，旧行 resolved_by/confirmed_by 为空；
--     status 旧值都在新 CHECK 范围内；生产现况仅 2 行且均为终态
--     （closed/completed），惰性过期扫不到它们。
--   - 行为变化（有意）：p_found=true 不再直接完成，须第二人复核；跨日未处理
--     的 selected/pending 在下一次处理时变为 expired、不可再处理。
--   - 前端须同步上线（同批 PR）：旧前端没有复核入口，迁移先上、前端后上会
--     让 pending_confirm 行无人可确认；先上前端、迁移后上则仍走旧单人流程
--     （不回归、不 stranded）。顺序：迁移与前端同一发布窗口内先后上线。
--
-- 能否回滚：
--   - 结构可回滚：删 4 列、status CHECK 恢复为
--     ('pending','selected','not_found','completed','closed')、
--     admin_resolve_authorized_request 按 20261213210000 版重建（直接完成）、
--     drop admin_confirm_authorized_request、
--     submit_authorized_request 按 038 版重建。
--   - 数据不可全回滚：回滚后本迁移之后产生的 pending_confirm 行会因 CHECK
--     收窄而失败，须先把 pending_confirm 行人工处理完（确认或退回）再回滚；
--     库内审计行不删除（审计只增不改）。执行前请先备份
--     authorized_request_queue 全表（现仅 2 行）。
--
-- 本迁移只放进 PR，不直接执行生产库；执行走迁移工作流，等协调员/用户确认。
begin;

-- ============ 1) 复核留痕列 ============
alter table public.authorized_request_queue
  add column if not exists resolved_by uuid references public.profiles(id) on delete set null,
  add column if not exists resolved_at timestamptz,
  add column if not exists confirmed_by uuid references public.profiles(id) on delete set null,
  add column if not exists confirmed_at timestamptz;

-- ============ 2) status 增加 pending_confirm / expired ============
do $$
declare
  v_con name;
begin
  select conname into v_con
  from pg_catalog.pg_constraint
  where conrelid = 'public.authorized_request_queue'::regclass
    and contype = 'c'
    and pg_catalog.pg_get_constraintdef(oid) like '%not_found%';
  if v_con is not null then
    execute 'alter table public.authorized_request_queue drop constraint ' || quote_ident(v_con);
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conname = 'authorized_request_queue_status_check'
      and conrelid = 'public.authorized_request_queue'::regclass
  ) then
    alter table public.authorized_request_queue
      add constraint authorized_request_queue_status_check
      check (status in ('pending','selected','pending_confirm','not_found','completed','closed','expired'));
  end if;
end $$;

-- ============ 3) resolve：理由必填 + 提交待复核（不再直接完成） ============
create or replace function public.admin_resolve_authorized_request(p_request_id uuid, p_found boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_day date;
  v_status text;
  v_next uuid;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  v_profile uuid;
begin
  if coalesce(public.my_role(),'') not in ('admin','super_admin') then
    raise exception 'forbidden';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception '备注不能超过 500 字';
  end if;
  -- 披露理由必填：只有真正披露（p_found=true）才强制，至少 3 个字。
  if p_found and (v_note is null or char_length(v_note) < 3) then
    raise exception '请填写披露理由（至少 3 个字）';
  end if;

  -- 过期失效：申请仅当日有效；跨日的 selected/pending 在任何一次处理时整批过期。
  update public.authorized_request_queue
  set status = 'expired', updated_at = now()
  where request_date < timezone('Asia/Shanghai', now())::date
    and status in ('selected', 'pending');

  -- Always acquire the per-day advisory lock before locking queue rows.
  -- This consistent lock order prevents two admins resolving different rows
  -- from deadlocking while one of them attempts to promote the next candidate.
  select request_date into v_day
  from public.authorized_request_queue
  where id = p_request_id;
  if v_day is null then
    raise exception '申请不存在';
  end if;

  perform pg_advisory_xact_lock(hashtext('authorized-request-' || v_day::text));

  -- Re-read and lock only after obtaining the day lock; another resolver may
  -- have changed this row while this transaction was waiting.
  select request_date, status, profile_id into v_day, v_status, v_profile
  from public.authorized_request_queue
  where id = p_request_id
  for update;
  if not found then
    raise exception '申请不存在';
  end if;
  if v_status = 'expired' then
    raise exception '申请已过期';
  end if;

  if p_found then
    -- 披露不再直接完成：先进入待复核，须第二位管理员确认后才正式完成。
    update public.authorized_request_queue
    set status = 'pending_confirm',
        resolution_note = v_note,
        resolved_by = auth.uid(),
        resolved_at = now(),
        updated_at = now()
    where id = p_request_id and status = 'selected';
    if not found then
      raise exception '该申请当前不是处理中状态';
    end if;

    insert into public.admin_audit_logs(actor, action, target, detail)
    values (
      auth.uid(), 'authorized_request_resolve_submitted', v_profile,
      pg_catalog.jsonb_build_object(
        'request_id', p_request_id,
        'resolved_by', auth.uid(),
        'note', v_note
      )
    );

    return jsonb_build_object('ok', true, 'status', 'pending_confirm', 'next_request_id', null);
  end if;

  update public.authorized_request_queue
  set status = 'not_found',
      resolution_note = v_note,
      updated_at = now()
  where id = p_request_id and status = 'selected';
  if not found then
    raise exception '该申请当前不是处理中状态';
  end if;

  insert into public.admin_audit_logs(actor, action, target, detail)
  values (
    auth.uid(), 'authorized_request_not_found', v_profile,
    pg_catalog.jsonb_build_object(
      'request_id', p_request_id,
      'resolved_by', auth.uid(),
      'note', v_note
    )
  );

  insert into public.notifications(profile_id,type,title,body,link)
    select profile_id,'authorized_request','申请结果通知',
      '本次申请未能找到符合条件的结果。你可以在「开盒」查看进度。'
      || case when v_note is not null then ' 处理备注：' || v_note else '' end,
      '/board'
    from public.authorized_request_queue where id = p_request_id;

  select id into v_next
  from public.authorized_request_queue
  where request_date = v_day and status = 'pending'
  order by created_at,id
  limit 1
  for update;

  if v_next is not null then
    update public.authorized_request_queue
    set status = 'selected',updated_at = now()
    where id = v_next;

    insert into public.notifications(profile_id,type,title,body,link)
      select profile_id,'authorized_request','轮到你了','前一项申请未能完成，你已递补为今日优先候选。','/board'
      from public.authorized_request_queue where id = v_next;
  end if;

  return jsonb_build_object('ok',true,'next_request_id',v_next);
end $$;

revoke all on function public.admin_resolve_authorized_request(uuid,boolean,text) from public,anon;
grant execute on function public.admin_resolve_authorized_request(uuid,boolean,text) to authenticated;

-- ============ 4) confirm：第二人复核 ============
create or replace function public.admin_confirm_authorized_request(p_request_id uuid, p_confirm boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_day date;
  v_status text;
  v_resolved_by uuid;
  v_profile uuid;
  v_old_note text;
  v_final_note text;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  if coalesce(public.my_role(),'') not in ('admin','super_admin') then
    raise exception 'forbidden';
  end if;
  if p_confirm is null then
    raise exception '复核决定必填';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception '备注不能超过 500 字';
  end if;
  -- 驳回复核须填理由，至少 3 个字。
  if not p_confirm and (v_note is null or char_length(v_note) < 3) then
    raise exception '请填写驳回理由（至少 3 个字）';
  end if;

  -- 过期失效：与 resolve 同口径，跨日的 selected/pending 在处理时整批过期。
  update public.authorized_request_queue
  set status = 'expired', updated_at = now()
  where request_date < timezone('Asia/Shanghai', now())::date
    and status in ('selected', 'pending');

  select request_date into v_day
  from public.authorized_request_queue
  where id = p_request_id;
  if v_day is null then
    raise exception '申请不存在';
  end if;

  perform pg_advisory_xact_lock(hashtext('authorized-request-' || v_day::text));

  select request_date, status, resolved_by, profile_id, resolution_note
    into v_day, v_status, v_resolved_by, v_profile, v_old_note
  from public.authorized_request_queue
  where id = p_request_id
  for update;
  if not found then
    raise exception '申请不存在';
  end if;
  if v_status = 'expired' then
    raise exception '申请已过期';
  end if;
  if v_status <> 'pending_confirm' then
    raise exception '该申请当前不是待复核状态';
  end if;
  -- 双人复核：复核人不得与提交人相同。
  if v_resolved_by is not null and v_resolved_by = auth.uid() then
    raise exception '复核人不能与提交人相同，需由另一位管理员复核';
  end if;

  if p_confirm then
    v_final_note := coalesce(v_note, v_old_note);
    update public.authorized_request_queue
    set status = 'completed',
        resolution_note = v_final_note,
        confirmed_by = auth.uid(),
        confirmed_at = now(),
        updated_at = now()
    where id = p_request_id and status = 'pending_confirm';
    if not found then
      raise exception '该申请当前不是待复核状态';
    end if;

    insert into public.admin_audit_logs(actor, action, target, detail)
    values (
      auth.uid(), 'authorized_request_disclose_confirmed', v_profile,
      pg_catalog.jsonb_build_object(
        'request_id', p_request_id,
        'resolved_by', v_resolved_by,
        'confirmed_by', auth.uid(),
        'note', v_final_note
      )
    );

    insert into public.notifications(profile_id,type,title,body,link)
      select profile_id,'authorized_request','申请已完成',
        '你的申请已完成处理。'
        || case when v_final_note is not null then ' 处理备注：' || v_final_note else '' end,
        '/board'
      from public.authorized_request_queue where id = p_request_id;

    insert into public.notifications(profile_id,type,title,body,link)
      select profile_id,'authorized_request','今日名额已用完','今日优先名额已完成处理，你的候选申请已结束。','/board'
      from public.authorized_request_queue
      where request_date = v_day and status = 'pending';

    update public.authorized_request_queue
    set status = 'closed', updated_at = now()
    where request_date = v_day and status = 'pending';

    return jsonb_build_object('ok', true, 'status', 'completed');
  end if;

  -- 驳回：退回处理中，清空提交人，驳回理由写入处理备注（申请人可见）。
  update public.authorized_request_queue
  set status = 'selected',
      resolution_note = v_note,
      resolved_by = null,
      resolved_at = null,
      confirmed_by = null,
      confirmed_at = null,
      updated_at = now()
  where id = p_request_id and status = 'pending_confirm';
  if not found then
    raise exception '该申请当前不是待复核状态';
  end if;

  insert into public.admin_audit_logs(actor, action, target, detail)
  values (
    auth.uid(), 'authorized_request_confirm_rejected', v_profile,
    pg_catalog.jsonb_build_object(
      'request_id', p_request_id,
      'resolved_by', v_resolved_by,
      'rejected_by', auth.uid(),
      'note', v_note
    )
  );

  return jsonb_build_object('ok', true, 'status', 'selected');
end $$;

revoke all on function public.admin_confirm_authorized_request(uuid,boolean,text) from public,anon;
grant execute on function public.admin_confirm_authorized_request(uuid,boolean,text) to authenticated;

-- ============ 5) submit：pending_confirm 视同处理中 ============
-- 函数体与生产 live 版一致，只改一处：新申请判「今日已有申请正在处理」时，
-- pending_confirm 也算处理中，防止同日出现「待复核 + 新 selected」、
-- 绕过每日最多完成一项。
create or replace function public.submit_authorized_request(p_request_type text, p_description text, p_contact text default null, p_confirmed boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_lock_day date := timezone('Asia/Shanghai', clock_timestamp())::date;
  v_day date;
  v_status text;
  v_id uuid;
begin
  if v_uid is null then raise exception '请先登录'; end if;
  if p_confirmed is distinct from true then raise exception '请先确认资料归属或授权情况'; end if;
  if p_request_type is null or p_request_type not in ('本人资料核验','授权资料核验','公开资料整理') then raise exception '申请类型无效'; end if;
  if char_length(trim(coalesce(p_description,''))) not between 5 and 500 then raise exception '申请说明长度须为 5 至 500 字'; end if;
  if p_description ~ '([0-9]{11}|[0-9]{15}|[0-9]{17}[0-9Xx])' then raise exception '请勿在申请说明中填写身份证号或完整手机号'; end if;
  if p_contact is not null and char_length(p_contact) > 100 then raise exception '联系方式过长'; end if;

  -- Serialize all submissions and admin resolutions for the same China-local calendar day.
  perform pg_advisory_xact_lock(hashtext('authorized-request-' || v_lock_day::text));
  v_day := timezone('Asia/Shanghai', clock_timestamp())::date;
  if v_day <> v_lock_day then
    perform pg_advisory_xact_lock(hashtext('authorized-request-' || v_day::text));
  end if;

  if exists (select 1 from public.authorized_request_queue where profile_id = v_uid and request_date = v_day) then
    raise exception '你今天已经提交过申请，请查看申请进度';
  end if;

  -- Once a request has completed, the day's queue is closed. Later submissions
  -- are retained as closed (and notified), never left waiting without a resolver.
  if exists (
    select 1 from public.authorized_request_queue
    where request_date = v_day and status = 'completed'
  ) then
    v_status := 'closed';
  elsif exists (
    select 1 from public.authorized_request_queue
    where request_date = v_day and status in ('selected', 'pending_confirm')
  ) then
    v_status := 'pending';
  else
    v_status := 'selected';
  end if;

  insert into public.authorized_request_queue(profile_id, request_date, request_type, description, contact, status, created_at)
  values (v_uid, v_day, p_request_type, trim(p_description), nullif(trim(coalesce(p_contact,'')),''), v_status, clock_timestamp())
  returning id into v_id;

  if v_status = 'closed' then
    insert into public.notifications(profile_id,type,title,body,link)
    values (v_uid,'authorized_request','今日名额已用完','今日优先名额已完成处理，本次申请未进入候选队列。','/board');
  end if;

  return jsonb_build_object(
    'ok',true,
    'id',v_id,
    'status',v_status,
    'message',case
      when v_status = 'selected' then '已获得今日优先处理资格。'
      when v_status = 'pending' then '今日已有申请正在处理，已按提交时间加入候选队列。'
      else '今日名额已完成，本次申请未进入候选队列。'
    end
  );
end $$;

revoke all on function public.submit_authorized_request(text,text,text,boolean) from public,anon;
grant execute on function public.submit_authorized_request(text,text,text,boolean) to authenticated;

commit;
