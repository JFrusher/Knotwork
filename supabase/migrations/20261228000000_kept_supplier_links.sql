-- A business that was sent a supplier's link can keep it in their own account.
-- Only which account kept which link: nothing from the wedding. Taking the link
-- down deletes the row with it.
create table if not exists public.kept_supplier_links (
  owner   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token   text not null references public.supplier_links (token) on delete cascade,
  primary key (owner, token)
);
create index if not exists kept_supplier_links_token on public.kept_supplier_links (token);

alter table public.kept_supplier_links enable row level security;
revoke all on public.kept_supplier_links from anon, authenticated;
-- No insert: keeping goes through the function, which wants the link's key.
grant select, delete on public.kept_supplier_links to authenticated;

drop policy if exists "owners see and remove what they kept" on public.kept_supplier_links;
create policy "owners see and remove what they kept"
  on public.kept_supplier_links for all
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

-- A link given a new token (someone was removed from the wedding) is a new
-- link: whoever kept the old one lets go of it. Without this the foreign key
-- would refuse the renewal, and with it the removal.
create or replace function public.forget_kept_supplier_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.kept_supplier_links where token = old.token;
  return new;
end;
$$;
revoke all on function public.forget_kept_supplier_link() from public, anon, authenticated;

drop trigger if exists forget_kept_supplier_link on public.supplier_links;
create trigger forget_kept_supplier_link
  before update of token on public.supplier_links
  for each row when (old.token is distinct from new.token)
  execute function public.forget_kept_supplier_link();

/** Keep a link. False for no such link, or a key that is not its own. */
create or replace function public.keep_supplier_link(p_token text, p_key text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not exists (select 1 from public.supplier_links where token = p_token and share_key = p_key) then
    return false;
  end if;
  insert into public.kept_supplier_links (owner, token) values (auth.uid(), p_token) on conflict do nothing;
  return true;
end;
$$;

/** What this account has kept, each with what is needed to open it. */
create or replace function public.read_kept_supplier_links()
returns table (token text, share_key text, ciphertext text, iv text, published_at timestamptz, confirmed_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select l.token, l.share_key, l.ciphertext, l.iv, l.published_at, l.confirmed_at
  from public.kept_supplier_links k
  join public.supplier_links l on l.token = k.token
  where k.owner = auth.uid();
$$;

revoke all on function public.keep_supplier_link(text, text) from public, anon;
revoke all on function public.read_kept_supplier_links() from public, anon;
grant execute on function public.keep_supplier_link(text, text) to authenticated;
grant execute on function public.read_kept_supplier_links() to authenticated;
