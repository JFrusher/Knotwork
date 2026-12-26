-- A venue's page: the tables it has and the layouts it suggests, which anyone
-- with the link can read. One per account. Nothing about any wedding or guest
-- is kept here; the application keeps only the tables and floor of a room.
create table if not exists public.venue_pages (
  owner      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  content    jsonb not null,
  updated_at timestamptz not null default now(),
  constraint venue_pages_size check (pg_column_size(content) < 524288)
);

alter table public.venue_pages enable row level security;

revoke all on public.venue_pages from anon, authenticated;
-- The token is the database's to choose and never changes.
grant select, delete on public.venue_pages to authenticated;
grant insert (owner, content, updated_at), update (content, updated_at) on public.venue_pages to authenticated;

drop policy if exists "owners keep their venue page" on public.venue_pages;
create policy "owners keep their venue page"
  on public.venue_pages for all
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

/** What the link shows: the page, never whose account it is. */
create or replace function public.read_venue_page(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select content from public.venue_pages where token = p_token;
$$;

revoke all on function public.read_venue_page(text) from public;
grant execute on function public.read_venue_page(text) to anon, authenticated;
