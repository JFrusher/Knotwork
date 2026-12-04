-- The connector saves a wedding for the person who let Claude in, from the
-- server, under the service role, where auth.uid() is empty. So the save is
-- done as a named person here, and save_wedding_document() is that, as the
-- caller. One body, two ways in; only the server may name someone else.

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
       set document = v_written.document,
           saved_at = v_written.updated_at
     where h.id = (
             select latest.id from public.wedding_document_history latest
              where latest.wedding_id = p_wedding_id
              order by latest.saved_at desc
              limit 1
           )
       and h.saved_by = p_user_id
       and h.opened_at > now() - interval '10 minutes';

    if not found then
      insert into public.wedding_document_history (wedding_id, document, saved_at, saved_by, opened_at)
      values (p_wedding_id, v_written.document, v_written.updated_at, p_user_id, now());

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

revoke all on function public.save_wedding_document_as(uuid, uuid, jsonb, integer) from public, anon, authenticated;
grant execute on function public.save_wedding_document_as(uuid, uuid, jsonb, integer) to service_role;

create or replace function public.save_wedding_document(
  p_wedding_id       uuid,
  p_document         jsonb,
  p_expected_version integer
)
returns table (accepted boolean, version integer, document jsonb, updated_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select * from public.save_wedding_document_as(auth.uid(), p_wedding_id, p_document, p_expected_version);
$$;
