-- As 20261007000001, with the caller's role never null.
create or replace function public.remove_member(p_wedding_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_role text;
  v_mine text;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  select m.role into v_target_role from public.wedding_members m
   where m.wedding_id = p_wedding_id and m.user_id = p_user_id;
  if v_target_role is null then
    raise exception 'not a member of that wedding' using errcode = 'P0002';
  end if;

  -- Never null: `not (null)` is null, which an `if` does not take.
  v_mine := coalesce(public.my_wedding_role(p_wedding_id), '');
  if p_user_id <> auth.uid() and not (
    (v_target_role = 'planner' and v_mine = 'partner')
    or (v_target_role = 'assistant' and v_mine in ('partner', 'planner'))
  ) then
    raise exception 'only the couple can remove their planner, and only the couple or the planner an assistant'
      using errcode = '42501';
  end if;

  perform 1 from public.account_weddings where id = p_wedding_id for update;
  delete from public.wedding_members m where m.wedding_id = p_wedding_id and m.user_id = p_user_id;
  perform public.retire_wedding_if_unheld(p_wedding_id);
end;
$$;
