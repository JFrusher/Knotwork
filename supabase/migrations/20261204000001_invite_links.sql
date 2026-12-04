/**
 * An invite is a link. Whoever opens it, signed in with any account, takes
 * the place: the 64-character token is the secret, single use, for 14 days.
 *
 * An emailed invite is the same link, sent for them. Tying it to that address
 * turned away anyone who signed in another way (Google under a different
 * address, a work inbox), and a shared link has no address at all.
 */
alter table public.invites alter column invited_email drop not null;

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

  -- See 20260902000001_accounts.sql for why two stripped UUIDs.
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_expires := now() + interval '14 days';

  insert into public.invites (wedding_id, invited_email, token, created_by, expires_at, role)
  values (p_wedding_id, lower(p_invited_email), v_token, auth.uid(), v_expires, p_role)
  returning invites.id, invites.token, invites.expires_at into v_id, v_token, v_expires;

  return query select v_id, v_token, v_expires;
end;
$$;

create or replace function public.accept_invite(p_token text)
returns table (accepted boolean, reason text, wedding_id uuid, invited_email text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invites%rowtype;
begin
  -- Locked: with the link as the only key, two accounts opening it at once
  -- must not both see it unused. The second waits, then reads it as used.
  select * into v_invite from public.invites where token = p_token for update;
  if not found then
    return query select false, 'not-found', null::uuid, null::text;
    return;
  end if;

  if v_invite.accepted_at is not null then
    return query select false, 'already-accepted', v_invite.wedding_id, v_invite.invited_email;
    return;
  end if;
  if v_invite.expires_at < now() then
    return query select false, 'expired', v_invite.wedding_id, v_invite.invited_email;
    return;
  end if;

  -- The lock serialises two acceptances racing for the last place.
  perform 1 from public.account_weddings where id = v_invite.wedding_id for update;

  if exists (
    select 1 from public.wedding_members m where m.wedding_id = v_invite.wedding_id and m.user_id = auth.uid()
  ) then
    return query select false, 'already-a-member', v_invite.wedding_id, v_invite.invited_email;
    return;
  end if;
  if (v_invite.role = 'partner' and public.wedding_role_count(v_invite.wedding_id, 'partner') >= 2)
     or (v_invite.role = 'planner' and public.wedding_role_count(v_invite.wedding_id, 'planner') >= 1) then
    return query select false, 'wedding-full', v_invite.wedding_id, v_invite.invited_email;
    return;
  end if;
  if v_invite.role = 'assistant' and not exists (
    select 1 from public.wedding_members m
     where m.wedding_id = v_invite.wedding_id and m.user_id = v_invite.created_by and m.role = 'planner'
  ) then
    return query select false, 'inviter-gone', v_invite.wedding_id, v_invite.invited_email;
    return;
  end if;
  if v_invite.role = 'partner' and exists (
    select 1 from public.wedding_members m where m.user_id = auth.uid() and m.role = 'partner'
  ) then
    return query select false, 'already-in-a-wedding', v_invite.wedding_id, v_invite.invited_email;
    return;
  end if;

  insert into public.wedding_members (user_id, wedding_id, role)
  values (auth.uid(), v_invite.wedding_id, v_invite.role);
  update public.invites set accepted_at = now() where token = p_token;

  return query select true, null::text, v_invite.wedding_id, v_invite.invited_email;
end;
$$;
