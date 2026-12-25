-- A link a planner sends a client so they can accept a quote by typing their
-- name. Kept apart from the quote, so editing the quote cannot change what was
-- accepted. The planner holds the link too: this is a simple yes, not proof of who.
create table if not exists public.quote_links (
  bill_id          uuid primary key references public.planner_bills (id) on delete cascade,
  owner            uuid not null references auth.users (id) on delete cascade,
  token            text not null unique default replace(gen_random_uuid()::text, '-', ''),
  accepted_name    text check (length(accepted_name) <= 100),
  accepted_at      timestamptz,
  -- The quote exactly as it stood when they accepted it.
  accepted_content jsonb,
  accepted_version integer
);

create index if not exists quote_links_owner on public.quote_links (owner);

alter table public.quote_links enable row level security;

revoke all on public.quote_links from anon, authenticated;
grant select, delete on public.quote_links to authenticated;
grant insert (bill_id, owner) on public.quote_links to authenticated;

drop policy if exists "planners see their quote links" on public.quote_links;
create policy "planners see their quote links"
  on public.quote_links for select
  using (owner = auth.uid());

drop policy if exists "planners share their own quotes" on public.quote_links;
create policy "planners share their own quotes"
  on public.quote_links for insert
  with check (
    owner = auth.uid()
    and exists (select 1 from public.planner_bills b where b.id = bill_id and b.owner = auth.uid() and b.content ->> 'kind' = 'quote')
  );

-- An accepted link is the record of the yes, so it stays while the quote does.
drop policy if exists "planners withdraw a link nobody has accepted" on public.quote_links;
create policy "planners withdraw a link nobody has accepted"
  on public.quote_links for delete
  using (owner = auth.uid() and accepted_at is null);

/** What the link shows: the quote as accepted, or as it stands, and who it is from. */
create or replace function public.read_quote(p_token text)
returns table (content jsonb, version integer, brand jsonb, accepted_name text, accepted_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(l.accepted_content, b.content), coalesce(l.accepted_version, b.version), p.content, l.accepted_name, l.accepted_at
    from public.quote_links l
    join public.planner_bills b on b.id = l.bill_id
    left join public.planner_brands p on p.owner = l.owner
   where l.token = p_token;
$$;

/** Accepts the version that was on screen, once. False when it has changed, gone, run out, or was already accepted. */
create or replace function public.accept_quote(p_token text, p_name text, p_version integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_name is null or length(btrim(p_name)) not between 1 and 100 then
    raise exception 'A name is needed.';
  end if;
  update public.quote_links l
     set accepted_name = btrim(p_name), accepted_at = now(), accepted_content = b.content, accepted_version = b.version
    from public.planner_bills b
   where l.token = p_token and b.id = l.bill_id and b.version = p_version and l.accepted_at is null
     -- Past its "good until" date the price no longer stands.
     and (coalesce(b.content ->> 'due', '') = '' or (b.content ->> 'due')::date >= (now() at time zone 'Europe/London')::date);
  return found;
end
$$;

revoke all on function public.read_quote(text) from public;
revoke all on function public.accept_quote(text, text, integer) from public;
grant execute on function public.read_quote(text) to anon, authenticated;
grant execute on function public.accept_quote(text, text, integer) to anon, authenticated;
