-- How a planner is paid: copied onto each new invoice. Theirs alone, and kept
-- apart from their brand, which couples and suppliers are shown.
create table if not exists public.planner_payment (
  owner   uuid primary key references auth.users (id) on delete cascade,
  content jsonb not null,
  constraint planner_payment_size check (pg_column_size(content) < 16384)
);

alter table public.planner_payment enable row level security;

revoke all on public.planner_payment from anon;
grant select, insert, update, delete on public.planner_payment to authenticated;

drop policy if exists "planners keep their own payment details" on public.planner_payment;
create policy "planners keep their own payment details"
  on public.planner_payment for all
  using (owner = auth.uid())
  with check (owner = auth.uid());
