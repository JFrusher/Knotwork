-- A planner's contracts and other files about a client, seen by nobody else.
-- Object paths are "{owner}/{client id}/{file name}".
insert into storage.buckets (id, name, public, file_size_limit)
values ('planner-files', 'planner-files', false, 10485760)
on conflict (id) do nothing;

drop policy if exists "planners read their planner-files" on storage.objects;
create policy "planners read their planner-files"
  on storage.objects for select
  using (bucket_id = 'planner-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "planners add to their planner-files" on storage.objects;
create policy "planners add to their planner-files"
  on storage.objects for insert
  with check (
    bucket_id = 'planner-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    -- Only under a record of theirs, so the panel can always reach it again.
    and exists (
      select 1 from public.planner_clients c
      where c.owner = auth.uid() and c.id::text = (storage.foldername(name))[2]
    )
    and array_length(storage.foldername(name), 1) = 2
  );

drop policy if exists "planners delete their planner-files" on storage.objects;
create policy "planners delete their planner-files"
  on storage.objects for delete
  using (bucket_id = 'planner-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- Files the planner and the couple both see: everyone on the wedding may open,
-- add and remove them. Object paths are "{wedding_id}/{file name}".
insert into storage.buckets (id, name, public, file_size_limit)
values ('wedding-files', 'wedding-files', false, 10485760)
on conflict (id) do nothing;

-- The path's shape is checked before it is cast: a bad one must be refused, not raise.
drop policy if exists "members read their wedding-files" on storage.objects;
create policy "members read their wedding-files"
  on storage.objects for select
  using (
    bucket_id = 'wedding-files'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and public.is_wedding_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "members add to their wedding-files" on storage.objects;
create policy "members add to their wedding-files"
  on storage.objects for insert
  with check (
    bucket_id = 'wedding-files'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and public.is_wedding_member((storage.foldername(name))[1]::uuid)
    and array_length(storage.foldername(name), 1) = 1
  );

drop policy if exists "members delete their wedding-files" on storage.objects;
create policy "members delete their wedding-files"
  on storage.objects for delete
  using (
    bucket_id = 'wedding-files'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and public.is_wedding_member((storage.foldername(name))[1]::uuid)
  );

-- A signed upload link is checked against the policies when it is made, not when
-- the bytes arrive up to two hours later, so what must still hold then is checked
-- on the row itself: the uploader may still add here, and there is room.
-- 100 files an account, or a wedding, keeps one from filling the storage.
create or replace function public.check_file_upload()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  folder text[] := storage.foldername(new.name);
begin
  -- No owner is the service key: a backup being restored.
  if new.bucket_id not in ('planner-files', 'wedding-files') or new.owner_id is null then
    return new;
  end if;
  -- Two uploads at once would otherwise both see the 99th file.
  perform pg_advisory_xact_lock(hashtextextended(new.bucket_id || '/' || folder[1], 0));
  if (new.bucket_id = 'planner-files' and not exists (
    select 1 from public.planner_clients c
    where c.owner::text = new.owner_id and folder[1] = new.owner_id and c.id::text = folder[2]
  )) or (new.bucket_id = 'wedding-files' and not exists (
    select 1 from public.wedding_members m
    where m.wedding_id::text = folder[1] and m.user_id::text = new.owner_id
  )) or (
    select count(*) from storage.objects o
    where o.bucket_id = new.bucket_id and (storage.foldername(o.name))[1] = folder[1]
  ) >= 100 then
    raise insufficient_privilege using message = 'new row violates row-level security policy';
  end if;
  return new;
end
$$;

revoke execute on function public.check_file_upload() from public, anon, authenticated;

drop trigger if exists check_file_upload on storage.objects;
create trigger check_file_upload before insert on storage.objects
  for each row execute function public.check_file_upload();
