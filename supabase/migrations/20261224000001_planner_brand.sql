-- A planner's name, contact, colour and logo, shown to the people on the
-- weddings they plan. One per account.
create table if not exists public.planner_brands (
  owner   uuid primary key references auth.users (id) on delete cascade,
  content jsonb not null,
  constraint planner_brands_size check (pg_column_size(content) < 65536)
);

alter table public.planner_brands enable row level security;

revoke all on public.planner_brands from anon;
grant select, insert, update, delete on public.planner_brands to authenticated;

drop policy if exists "planners keep their own brand" on public.planner_brands;
create policy "planners keep their own brand"
  on public.planner_brands for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

/** The brand of a wedding's planner, for anyone on that wedding; null otherwise. */
create or replace function public.wedding_brand(p_wedding_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select b.content
    from public.wedding_members m
    join public.planner_brands b on b.owner = m.user_id
   where m.wedding_id = p_wedding_id
     and m.role = 'planner'
     and public.is_wedding_member(p_wedding_id);
$$;
revoke all on function public.wedding_brand(uuid) from public, anon;
grant execute on function public.wedding_brand(uuid) to authenticated;
