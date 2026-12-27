-- A supplier's card: their business and what they need on the day, which anyone
-- with the link can read and add to a wedding. One per account. Nothing about
-- any wedding or guest is kept here.
create table if not exists public.supplier_cards (
  owner      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  content    jsonb not null,
  updated_at timestamptz not null default now(),
  constraint supplier_cards_size check (pg_column_size(content) < 16384)
);

alter table public.supplier_cards enable row level security;

revoke all on public.supplier_cards from anon, authenticated;
-- The token is the database's to choose and never changes.
grant select, delete on public.supplier_cards to authenticated;
grant insert (owner, content, updated_at), update (content, updated_at) on public.supplier_cards to authenticated;

drop policy if exists "owners keep their supplier card" on public.supplier_cards;
create policy "owners keep their supplier card"
  on public.supplier_cards for all
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

/** What the link shows: the card, never whose account it is. */
create or replace function public.read_supplier_card(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select content from public.supplier_cards where token = p_token;
$$;

revoke all on function public.read_supplier_card(text) from public;
grant execute on function public.read_supplier_card(text) to anon, authenticated;
