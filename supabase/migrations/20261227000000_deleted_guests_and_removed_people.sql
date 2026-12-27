-- A guest taken off by mistake can be got back, and someone taken off a wedding stops following it.
--
-- 1. A person's saves within ten minutes are one history entry, brought up to
--    date in place. So a guest deleted a minute after another edit was gone
--    from the only entry that had held them, and once the page was closed there
--    was no way back. A save that drops a guest whom no other recent entry holds
--    as they were now opens an entry of its own and leaves that one as it was. Deleting a run
--    of guests saved earlier costs one extra entry, not one each; adding a guest
--    and then deleting them costs one each time. Past 30 days, one a day is kept.
--
-- 2. The database checks who may follow a wedding's channel when they join it,
--    not while they stay. A person removed with the page open went on seeing who
--    else was there. Removing them now announces "moved", as a save does: their
--    page asks for the wedding, is refused, and closes it. The version is null, so
--    it matches nobody's and every open page looks. Someone who leaves is not
--    announced: their own page is busy removing its copy.
--
-- 3. A planner the couple remove takes with them the assistants who joined since
--    they did: only the planner could have invited those, and the couple may not
--    know who they are.
--    A planner who leaves of their own accord leaves the assistants on it.
--
-- To undo: redefine save_wedding_document_as from
-- 20261210000002_history_without_snapshots.sql and remove_member from
-- 20261225203000_remove_member_check.sql, and drop the trigger below.

create or replace function public.save_wedding_document_as(
  p_user_id          uuid,
  p_wedding_id       uuid,
  p_document         jsonb,
  p_expected_version integer
)
returns table (accepted boolean, version integer, document jsonb, updated_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_written record;
  v_current record;
begin
  if p_user_id is null or not exists (
    select 1 from public.wedding_members m where m.wedding_id = p_wedding_id and m.user_id = p_user_id
  ) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;

  update public.wedding_documents d
     set document   = p_document,
         version    = d.version + 1,
         updated_at = now(),
         updated_by = p_user_id
   where d.wedding_id = p_wedding_id
     and d.version = p_expected_version
  returning d.document, d.version, d.updated_at
       into v_written;

  if v_written is null and p_expected_version = 0 then
    insert into public.wedding_documents as d (wedding_id, document, version, updated_at, updated_by)
    values (p_wedding_id, p_document, 1, now(), p_user_id)
    on conflict (wedding_id) do nothing
    returning d.document, d.version, d.updated_at
         into v_written;
  end if;

  if v_written is not null then
    -- This person's sitting, if the wedding's latest entry is theirs and was
    -- opened less than ten minutes ago: brought up to date, not added to.
    update public.wedding_document_history h
       set document = v_written.document #- '{seating,snapshots}',
           saved_at = v_written.updated_at
     where h.id = (
             select latest.id from public.wedding_document_history latest
              where latest.wedding_id = p_wedding_id
              order by latest.saved_at desc
              limit 1
           )
       and h.saved_by = p_user_id
       and h.opened_at > now() - interval '10 minutes'
       and not exists (
             select 1
               from jsonb_each(case when jsonb_typeof(h.document -> 'guests') = 'object' then h.document -> 'guests' else '{}'::jsonb end) as guest(id, details)
              where not coalesce(v_written.document -> 'guests', '{}'::jsonb) ? guest.id
                and not exists (
                      select 1 from public.wedding_document_history kept
                       where kept.wedding_id = p_wedding_id
                         and kept.id <> h.id
                         and kept.saved_at > h.opened_at - interval '10 minutes'
                         and kept.document -> 'guests' -> guest.id = guest.details
                    )
           );

    if not found then
      insert into public.wedding_document_history (wedding_id, document, saved_at, saved_by, opened_at)
      values (p_wedding_id, v_written.document #- '{seating,snapshots}', v_written.updated_at, p_user_id, now());

      -- A new sitting: this wedding's history past 30 days is thinned to the
      -- last entry of each day.
      delete from public.wedding_document_history h
       using (
         select old.id,
                row_number() over (partition by old.saved_at::date order by old.saved_at desc) as nth
           from public.wedding_document_history old
          where old.wedding_id = p_wedding_id
            and old.saved_at < now() - interval '30 days'
       ) ranked
       where h.id = ranked.id
         and ranked.nth > 1;
    end if;

    return query select true, v_written.version, v_written.document, v_written.updated_at;
    return;
  end if;

  select d.document, d.version, d.updated_at
    into v_current
    from public.wedding_documents d
   where d.wedding_id = p_wedding_id;

  if v_current is not null then
    return query select false, v_current.version, v_current.document, v_current.updated_at;
  else
    return query select false, 0, null::jsonb, null::timestamptz;
  end if;
end;
$$;

create or replace function public.announce_member_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('version', null),
    'moved',
    'wedding:' || old.wedding_id::text,
    true
  );
  return null;
end;
$$;

revoke all on function public.announce_member_gone() from public, anon, authenticated;

drop trigger if exists announce_member_gone on public.wedding_members;
create trigger announce_member_gone
  after delete on public.wedding_members
  for each row when (old.user_id <> auth.uid()) execute function public.announce_member_gone();

create or replace function public.remove_member(p_wedding_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_role text;
  v_joined timestamptz;
  v_mine text;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;

  -- Locked before it is read: a planner who left while this waited is gone, and takes no assistants.
  perform 1 from public.account_weddings where id = p_wedding_id for update;
  select m.role, m.joined_at into v_target_role, v_joined from public.wedding_members m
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

  delete from public.wedding_members m
   where m.wedding_id = p_wedding_id
     and (m.user_id = p_user_id
          -- One who joined before this planner came with an earlier one, and stays.
          or (v_target_role = 'planner' and v_mine = 'partner' and m.role = 'assistant' and m.joined_at >= v_joined));
  perform public.retire_wedding_if_unheld(p_wedding_id);
end;
$$;
