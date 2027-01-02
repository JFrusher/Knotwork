-- Which accounts are a business's, and of what kind. Until now this was worked
-- out each time from what the account had published, or from a flag the account
-- could write itself. An account can be more than one kind. Any account can
-- give itself a kind, so it must never decide who may read or write anything.
create table if not exists public.business_accounts (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind    text not null check (kind in ('venue', 'supplier', 'planner')),
  primary key (user_id, kind)
);

alter table public.business_accounts enable row level security;

-- Read your own. Rows are only ever written by the functions below.
revoke all on public.business_accounts from anon, authenticated;
grant select on public.business_accounts to authenticated;

drop policy if exists "accounts read their kinds" on public.business_accounts;
create policy "accounts read their kinds"
  on public.business_accounts for select
  using (user_id = (select auth.uid()));

create or replace function public.add_business_kind(p_user uuid, p_kind text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.business_accounts (user_id, kind) values (p_user, p_kind) on conflict do nothing;
$$;
revoke all on function public.add_business_kind(uuid, text) from public, anon, authenticated;

/** Publishing a venue page, a supplier card, a planner page or a client. The kind is the trigger's argument. */
create or replace function public.business_kind_from_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.add_business_kind(new.owner, tg_argv[0]);
  return new;
end;
$$;

create or replace trigger business_kind after insert on public.venue_pages
  for each row execute function public.business_kind_from_owner('venue');
create or replace trigger business_kind after insert on public.supplier_cards
  for each row execute function public.business_kind_from_owner('supplier');
create or replace trigger business_kind after insert on public.planner_pages
  for each row execute function public.business_kind_from_owner('planner');
create or replace trigger business_kind after insert on public.planner_clients
  for each row execute function public.business_kind_from_owner('planner');

/** A planner's or an assistant's place on a wedding. */
create or replace function public.business_kind_from_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role in ('planner', 'assistant') then
    perform public.add_business_kind(new.user_id, 'planner');
  end if;
  return new;
end;
$$;

create or replace trigger business_kind after insert on public.wedding_members
  for each row execute function public.business_kind_from_member();

/**
 * Keeping a supplier link makes a supplier of an account that is nothing else:
 * a venue keeps links too, and so may a friend of the couple who is planning
 * their own wedding.
 */
create or replace function public.business_kind_from_kept_link()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.removed
    and not exists (select 1 from public.business_accounts where user_id = new.owner)
    and not exists (select 1 from public.wedding_members where user_id = new.owner and role = 'partner')
  then
    perform public.add_business_kind(new.owner, 'supplier');
  end if;
  return new;
end;
$$;

create or replace trigger business_kind after insert or update on public.kept_supplier_links
  for each row execute function public.business_kind_from_kept_link();

/** For someone signing up as a business who has published nothing yet. */
create or replace function public.claim_business_kind(p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from public.business_accounts where user_id = auth.uid())
    and exists (select 1 from public.wedding_members where user_id = auth.uid() and role = 'partner')
  then
    raise exception 'this account is one of a couple' using errcode = 'P0001';
  end if;
  perform public.add_business_kind(auth.uid(), p_kind);
end;
$$;
revoke all on function public.claim_business_kind(text) from public, anon;
grant execute on function public.claim_business_kind(text) to authenticated;

-- The accounts made before this table, by the same rules, and by the flags
-- signing up has set on an account until now. Kept links come last, since they
-- count only for an account that is nothing else.
insert into public.business_accounts (user_id, kind)
  select owner, 'venue' from public.venue_pages
  union select owner, 'supplier' from public.supplier_cards
  union select owner, 'planner' from public.planner_pages
  union select owner, 'planner' from public.planner_clients
  union select user_id, 'planner' from public.wedding_members where role in ('planner', 'assistant')
  union select id, 'venue' from auth.users where raw_user_meta_data ->> 'venue' = 'true'
  union select id, 'supplier' from auth.users where raw_user_meta_data ->> 'supplier' = 'true'
on conflict do nothing;

insert into public.business_accounts (user_id, kind)
  select k.owner, 'supplier' from public.kept_supplier_links k
  where not k.removed
    and not exists (select 1 from public.business_accounts b where b.user_id = k.owner)
    and not exists (select 1 from public.wedding_members m where m.user_id = k.owner and m.role = 'partner')
on conflict do nothing;
