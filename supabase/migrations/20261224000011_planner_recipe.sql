-- The jobs a planner does for every couple, dated from each wedding day. Theirs alone.
create table if not exists public.planner_recipe (
  owner   uuid primary key references auth.users (id) on delete cascade,
  content jsonb not null,
  constraint planner_recipe_size check (pg_column_size(content) < 131072)
);

alter table public.planner_recipe enable row level security;

revoke all on public.planner_recipe from anon;
grant select, insert, update, delete on public.planner_recipe to authenticated;

drop policy if exists "planners keep their own recipe" on public.planner_recipe;
create policy "planners keep their own recipe"
  on public.planner_recipe for all
  using (owner = auth.uid())
  with check (owner = auth.uid());
