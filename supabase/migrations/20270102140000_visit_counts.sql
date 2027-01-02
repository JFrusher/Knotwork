-- How often the app's pages and the example wedding are opened by people who are
-- not signed in: one total per day, step, phone or not, and example or not.
-- Nothing about who. The steps are the server's list (lib/usage/steps.ts).
create table if not exists public.visit_counts (
  day     date not null,
  step    text not null,
  phone   boolean not null,
  example boolean not null,
  count   integer not null,
  primary key (day, step, phone, example)
);

alter table public.visit_counts enable row level security;
revoke all on public.visit_counts from anon, authenticated;

/** One more on today's row. Only the server calls it (service role). */
create or replace function public.count_visit(p_step text, p_phone boolean, p_example boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.visit_counts as c (day, step, phone, example, count)
  values ((now() at time zone 'utc')::date, p_step, p_phone, p_example, 1)
  on conflict (day, step, phone, example) do update set count = c.count + 1;
$$;

revoke all on function public.count_visit(text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.count_visit(text, boolean, boolean) to service_role;
