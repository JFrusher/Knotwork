-- A planner's own record of a client: an enquiry that has no wedding yet, or
-- their private notes, fee, commission and to-dos about one that has.
--
-- Owned by one account and seen by nobody else: the couple, a partner and an
-- assistant on the same wedding cannot read it. A wedding that is deleted
-- leaves the planner their record, with `wedding_id` emptied.
create table if not exists public.planner_clients (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users (id) on delete cascade,
  wedding_id uuid references public.account_weddings (id) on delete set null,
  content    jsonb not null,
  -- Goes up with each save, so an older tab cannot write over a newer one.
  version    integer not null default 1,
  created_at timestamptz not null default now(),
  constraint planner_clients_size check (pg_column_size(content) < 65536),
  constraint planner_clients_one_per_wedding unique (owner, wedding_id)
);

create index if not exists planner_clients_wedding on public.planner_clients (wedding_id);

alter table public.planner_clients enable row level security;

revoke all on public.planner_clients from anon;
grant select, insert, update, delete on public.planner_clients to authenticated;

drop policy if exists "planners keep their own clients" on public.planner_clients;
create policy "planners keep their own clients"
  on public.planner_clients for all
  using (owner = auth.uid())
  with check (owner = auth.uid());
