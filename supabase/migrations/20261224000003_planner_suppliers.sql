-- A planner's own address book of suppliers, to use again on other weddings.
-- Seen by nobody else, and nothing about a wedding goes into it.
create table if not exists public.planner_suppliers (
  owner uuid not null references auth.users (id) on delete cascade,
  name  text not null check (length(name) between 1 and 100),
  tag   text check (length(tag) <= 100),
  phone text not null default '' check (length(phone) <= 100),
  email text not null default '' check (length(email) <= 200),
  primary key (owner, name)
);

alter table public.planner_suppliers enable row level security;

revoke all on public.planner_suppliers from anon;
grant select, insert, update, delete on public.planner_suppliers to authenticated;

drop policy if exists "planners keep their own suppliers" on public.planner_suppliers;
create policy "planners keep their own suppliers"
  on public.planner_suppliers for all
  using (owner = auth.uid())
  with check (owner = auth.uid());
