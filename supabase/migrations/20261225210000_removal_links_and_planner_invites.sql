/**
 * Removing someone can take their copy of the private links with it: they could
 * read every link while they were on the wedding. New tokens, same keys, in one
 * transaction with the removal. `remove_member` still decides who may.
 */
create or replace function public.remove_member_and_renew_links(p_wedding_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.remove_member(p_wedding_id, p_user_id);
  update public.wedding_shares set token = replace(gen_random_uuid()::text, '-', '') where wedding_id = p_wedding_id;
  update public.supplier_links set token = replace(gen_random_uuid()::text, '-', '') where wedding_id = p_wedding_id;
  update public.helper_links set token = replace(gen_random_uuid()::text, '-', '') where wedding_id = p_wedding_id;
  update public.rsvp_links set token = replace(gen_random_uuid()::text, '-', '') where wedding_id = p_wedding_id;
  update public.site_links set token = replace(gen_random_uuid()::text, '-', '') where wedding_id = p_wedding_id;
end;
$$;
revoke all on function public.remove_member_and_renew_links(uuid, uuid) from public, anon;
grant execute on function public.remove_member_and_renew_links(uuid, uuid) to authenticated;

/**
 * A planner invites the first of the couple only; that person invites the other.
 * A partner cannot be removed, so a planner must not be able to add one beside
 * a couple who are already there.
 */
create or replace function public.create_invite(p_wedding_id uuid, p_invited_email text, p_role text default 'partner')
returns table (id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mine text;
  v_id uuid;
  v_token text;
  v_expires timestamptz;
begin
  v_mine := public.my_wedding_role(p_wedding_id);
  if v_mine is null then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  if v_mine = 'assistant' then
    raise exception 'an assistant cannot invite anyone' using errcode = '42501';
  end if;
  if p_role = 'assistant' and v_mine <> 'planner' then
    raise exception 'only the planner can invite an assistant' using errcode = '42501';
  end if;

  perform 1 from public.account_weddings where account_weddings.id = p_wedding_id for update;
  if p_role = 'partner' and public.wedding_role_count(p_wedding_id, 'partner') >= 2 then
    raise exception 'wedding already has two partners' using errcode = 'P0001';
  end if;
  if p_role = 'planner' and public.wedding_role_count(p_wedding_id, 'planner') >= 1 then
    raise exception 'wedding already has a planner' using errcode = 'P0001';
  end if;
  if p_role = 'partner' and v_mine = 'planner' and public.wedding_role_count(p_wedding_id, 'partner') >= 1 then
    raise exception 'one of the couple has joined: they invite their partner' using errcode = '42501';
  end if;

  -- See 20260902000001_accounts.sql for why two stripped UUIDs.
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires := now() + interval '14 days';

  insert into public.invites (wedding_id, invited_email, token, created_by, expires_at, role)
  values (p_wedding_id, lower(p_invited_email), v_token, auth.uid(), v_expires, p_role)
  returning invites.id, invites.token, invites.expires_at into v_id, v_token, v_expires;

  return query select v_id, v_token, v_expires;
end;
$$;
