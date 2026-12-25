-- A planner's quotes and invoices to a client. Theirs alone, like the client record.
create table if not exists public.planner_bills (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users (id) on delete cascade,
  client_id  uuid not null references public.planner_clients (id) on delete cascade,
  content    jsonb not null,
  -- Goes up with each save, so an older tab cannot write over a newer one.
  version    integer not null default 1,
  created_at timestamptz not null default now(),
  constraint planner_bills_size check (pg_column_size(content) < 65536)
);

create index if not exists planner_bills_client on public.planner_bills (client_id);
create index if not exists planner_bills_owner on public.planner_bills (owner);

alter table public.planner_bills enable row level security;

revoke all on public.planner_bills from anon;
grant select, insert, update, delete on public.planner_bills to authenticated;

drop policy if exists "planners keep their own bills" on public.planner_bills;
create policy "planners keep their own bills"
  on public.planner_bills for all
  using (owner = auth.uid())
  with check (
    owner = auth.uid()
    -- Only under a client record of theirs.
    and exists (select 1 from public.planner_clients c where c.id = client_id and c.owner = auth.uid())
  );
