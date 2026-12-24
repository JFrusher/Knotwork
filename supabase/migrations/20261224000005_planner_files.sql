-- A planner's contracts and other files about a client, seen by nobody else.
-- Object paths are "{owner}/{client id}/{file name}".
insert into storage.buckets (id, name, public, file_size_limit)
values ('planner-files', 'planner-files', false, 10485760)
on conflict (id) do nothing;

-- A policy on storage.objects cannot count storage.objects itself (it recurses),
-- so this does. 100 files an account keeps one planner from filling the storage.
create or replace function public.planner_file_room()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) < 100 from storage.objects
  where bucket_id = 'planner-files' and (storage.foldername(name))[1] = auth.uid()::text
$$;

revoke execute on function public.planner_file_room() from public, anon;
grant execute on function public.planner_file_room() to authenticated;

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
    and public.planner_file_room()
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

create or replace function public.wedding_file_room(p_wedding text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) < 100 from storage.objects
  where bucket_id = 'wedding-files' and (storage.foldername(name))[1] = p_wedding
$$;

revoke execute on function public.wedding_file_room(text) from public, anon;
grant execute on function public.wedding_file_room(text) to authenticated;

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
    and public.wedding_file_room((storage.foldername(name))[1])
  );

drop policy if exists "members delete their wedding-files" on storage.objects;
create policy "members delete their wedding-files"
  on storage.objects for delete
  using (
    bucket_id = 'wedding-files'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and public.is_wedding_member((storage.foldername(name))[1]::uuid)
  );
