-- A venue can hide its page without losing its link: printed cards and website
-- buttons keep the same address for when it is shown again.
alter table public.venue_pages add column if not exists hidden boolean not null default false;
grant update (hidden) on public.venue_pages to authenticated;

create or replace function public.read_venue_page(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select content from public.venue_pages where token = p_token and not hidden;
$$;
