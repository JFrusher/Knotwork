-- A planner's own rating, notes and files (a price list, insurance) for a supplier in their book.
alter table public.planner_suppliers
  add column if not exists id uuid not null default gen_random_uuid(),
  add column if not exists rating smallint not null default 0 check (rating between 0 and 5),
  add column if not exists notes text not null default '' check (length(notes) <= 2000);

create unique index if not exists planner_suppliers_id on public.planner_suppliers (id);

-- Files may now sit under a supplier's record as well as a client's: "{owner}/{record id}/{file name}".
drop policy if exists "planners add to their planner-files" on storage.objects;
create policy "planners add to their planner-files"
  on storage.objects for insert
  with check (
    bucket_id = 'planner-files'
    and (storage.foldername(name))[1] = auth.uid()::text
    -- Only under a record of theirs, so it can always be reached again.
    and (
      exists (
        select 1 from public.planner_clients c
        where c.owner = auth.uid() and c.id::text = (storage.foldername(name))[2]
      )
      or exists (
        select 1 from public.planner_suppliers s
        -- "objects.name": the book has a name column of its own.
        where s.owner = auth.uid() and s.id::text = (storage.foldername(objects.name))[2]
      )
    )
    and array_length(storage.foldername(name), 1) = 2
  );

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
    union all
    select 1 from public.planner_suppliers s
    where s.owner::text = new.owner_id and folder[1] = new.owner_id and s.id::text = folder[2]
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
