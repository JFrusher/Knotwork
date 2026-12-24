-- Wording a planner keeps to start messages to couples. Theirs alone.
create table if not exists public.planner_messages (
  owner   uuid primary key references auth.users (id) on delete cascade,
  content jsonb not null,
  constraint planner_messages_size check (pg_column_size(content) < 131072)
);

alter table public.planner_messages enable row level security;

revoke all on public.planner_messages from anon;
grant select, insert, update, delete on public.planner_messages to authenticated;

drop policy if exists "planners keep their own messages" on public.planner_messages;
create policy "planners keep their own messages"
  on public.planner_messages for all
  using (owner = auth.uid())
  with check (owner = auth.uid());
