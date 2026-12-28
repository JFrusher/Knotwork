-- How often a venue page or a supplier card was opened and used, one row per
-- day, and nothing about who did. Keyed by the account that publishes it, so
-- the counts outlast a link taken down and made again, and go with the account.
create table if not exists public.partner_counts (
  owner  uuid not null references auth.users (id) on delete cascade,
  page   text not null check (page in ('venue', 'card')),
  day    date not null,
  opened integer not null default 0,
  used   integer not null default 0,
  primary key (owner, page, day)
);

alter table public.partner_counts enable row level security;

revoke all on public.partner_counts from anon, authenticated;
grant select on public.partner_counts to authenticated;

drop policy if exists "owners read their counts" on public.partner_counts;
create policy "owners read their counts"
  on public.partner_counts for select
  using (owner = (select auth.uid()));

/**
 * One more on today's row for whoever published what this link shows. The owner
 * looking at their own is not counted: p_viewer is compared and not kept.
 * Only the server calls it (service role).
 */
create or replace function public.count_partner(p_page text, p_token text, p_used boolean, p_viewer uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.partner_counts as c (owner, page, day, opened, used)
  select found.owner, p_page, (now() at time zone 'utc')::date, (not p_used)::int, p_used::int
  from (
    select owner from public.venue_pages where p_page = 'venue' and token = p_token and not hidden
    union all
    select owner from public.supplier_cards where p_page = 'card' and token = p_token
  ) as found
  where found.owner is distinct from p_viewer
  on conflict (owner, page, day) do update set
    opened = c.opened + excluded.opened,
    used = c.used + excluded.used;
$$;

revoke all on function public.count_partner(text, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.count_partner(text, text, boolean, uuid) to service_role;
