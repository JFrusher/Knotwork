-- An invite works only while whoever made it is still on the wedding, since
-- before they made it. Before this, only an assistant's invite was checked.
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
  -- Removing someone ends their access, so it ends the invites they made too.
  -- An assistant's also needs its maker to still be the planner.
  if not exists (
    select 1 from public.wedding_members m
     where m.wedding_id = v_invite.wedding_id and m.user_id = v_invite.created_by
       -- Joined before making it: coming back does not revive old links.
       and m.joined_at <= v_invite.created_at
       and (v_invite.role <> 'assistant' or m.role = 'planner')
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
