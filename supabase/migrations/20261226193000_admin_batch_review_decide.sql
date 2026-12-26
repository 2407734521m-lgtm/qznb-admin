-- gap1-1：审核中心批量通过 / 驳回走服务端 RPC。
-- 批量驳回理由必填：后端在更新任何一行之前先校验，理由为空直接报错、整批不执行；
-- 前端拦截只是第一道，后端这道拦不住绕过前端的直接调用。
-- 审计日志由本函数在服务端逐条写（admin_audit_logs），动作名 / 明细形状与前端
-- log_admin_action 保持一致（love_approve / love_reject / song_approve / song_reject /
-- game_approve / game_reject / report_handle，明细含 id / pid、batch: true，驳回含 reason）。
-- 单条驳回路径不动（loveSetStatus / songSetStatus / gameReview / reportHandle 仍走原路，
-- 各自已调 logAdminAction 写日志）；批量反馈 / 批量申诉不在本次范围。
--
-- 上线顺序：先执行本 SQL，再部署改调本函数的前端；顺序反了批量通过/驳回会报函数不存在。
-- 只新增一个函数，不改表、不改字段、不动现有数据；回滚：drop function
-- public.admin_batch_review_decide(jsonb, boolean, text)。
-- 写法照抄已应用的 20261219221700：language plpgsql security definer
-- set search_path = ''，函数体内全部表名加 public. 前缀，revoke 后再 grant。

begin;

create or replace function public.admin_batch_review_decide(
  p_items jsonb,
  p_approve boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_reason text := pg_catalog.btrim(coalesce(p_reason, ''));
  v_item jsonb;
  v_kind text;
  v_id text;
  v_detail jsonb;
  v_success int := 0;
  v_fails jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or coalesce(public.my_role(), '') not in ('admin', 'super_admin') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_approve is null then
    raise exception 'approve flag required' using errcode = '22023';
  end if;
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
    or pg_catalog.jsonb_array_length(p_items) = 0 then
    raise exception 'no items' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(p_items) > 500 then
    raise exception 'too many items' using errcode = '22023';
  end if;

  -- 批量驳回理由必填：先校验，再动任何一行。
  if not p_approve then
    if v_reason = '' then
      raise exception 'reject reason required' using errcode = '22023';
    end if;
    if pg_catalog.char_length(v_reason) > 500 then
      raise exception 'reject reason too long' using errcode = '22023';
    end if;
  end if;

  for v_item in select * from pg_catalog.jsonb_array_elements(p_items) loop
    begin
      v_kind := v_item ->> 'kind';
      v_id := v_item ->> 'id';
      if v_kind not in ('love', 'song', 'game', 'report') or v_id is null or v_id = '' then
        raise exception 'invalid item';
      end if;

      if v_kind = 'love' then
        update public.love_wall_posts
          set status = case when p_approve then 'published' else 'rejected' end,
              updated_at = pg_catalog.now()
          where id = v_id::uuid and status = 'pending';
        if not found then raise exception 'not found or not pending'; end if;
        v_detail := pg_catalog.jsonb_build_object('id', v_id, 'batch', true);
      elsif v_kind = 'song' then
        update public.song_posts
          set status = case when p_approve then 'published' else 'rejected' end,
              updated_at = pg_catalog.now()
          where id = v_id::uuid and status = 'pending';
        if not found then raise exception 'not found or not pending'; end if;
        v_detail := pg_catalog.jsonb_build_object('id', v_id, 'batch', true);
      elsif v_kind = 'game' then
        -- 复用已有的 review_game_profile（只改 pending 行、内置管理员校验）。
        perform public.review_game_profile(v_id::uuid, p_approve);
        v_detail := pg_catalog.jsonb_build_object('pid', v_id, 'batch', true);
      else -- report
        update public.reports
          set status = case when p_approve then 'done' else 'rejected' end,
              handle_note = case when p_approve then handle_note else v_reason end,
              handled_by = auth.uid(),
              handled_at = pg_catalog.now()
          where id = v_id::bigint and status = 'pending';
        if not found then raise exception 'not found or not pending'; end if;
        v_detail := pg_catalog.jsonb_build_object(
          'id', v_id::bigint, 'result', case when p_approve then 'done' else 'rejected' end, 'batch', true);
      end if;

      if not p_approve then
        v_detail := v_detail || pg_catalog.jsonb_build_object(
          case when v_kind = 'report' then 'note' else 'reason' end, v_reason);
      end if;
      v_detail := v_detail || pg_catalog.jsonb_build_object(
        '_by', auth.uid()::text, '_at', pg_catalog.now()::text);
      insert into public.admin_audit_logs (actor, action, detail)
        values (
          auth.uid(),
          case v_kind
            when 'love' then case when p_approve then 'love_approve' else 'love_reject' end
            when 'song' then case when p_approve then 'song_approve' else 'song_reject' end
            when 'game' then case when p_approve then 'game_approve' else 'game_reject' end
            else 'report_handle'
          end,
          v_detail
        );
      v_success := v_success + 1;
    exception when others then
      -- 单条失败只记入 fails，不中断整批（与前端旧行为一致）。
      v_fails := v_fails || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'kind', coalesce(v_kind, '?'), 'id', coalesce(v_id, '?'), 'error', coalesce(sqlerrm, 'failed')));
    end;
  end loop;

  return pg_catalog.jsonb_build_object('success', v_success, 'fails', v_fails);
end;
$function$;

revoke all on function public.admin_batch_review_decide(jsonb, boolean, text) from public, anon;
grant execute on function public.admin_batch_review_decide(jsonb, boolean, text) to authenticated;

commit;
