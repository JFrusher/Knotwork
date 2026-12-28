-- A couple can name the address a supplier signs in with, and that account
-- finds the link under its bookings without being sent it again.
alter table public.supplier_links
  add column if not exists shared_email text check (char_length(shared_email) <= 200);
create index if not exists supplier_links_shared_email on public.supplier_links (lower(shared_email)) where shared_email is not null;

-- Removing a link from a list has to be remembered, or an email match would put
-- it straight back.
alter table public.kept_supplier_links add column if not exists removed boolean not null default false;

/** Set or clear (null) the address one supplier's link is shared with. */
create or replace function public.set_supplier_link_email(p_wedding_id uuid, p_team_id text, p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  update public.supplier_links set shared_email = lower(p_email) where wedding_id = p_wedding_id and team_id = p_team_id;
end;
$$;

/**
 * A renewed link (someone was removed from the wedding) is shared with nobody:
 * whoever was removed could have named their own address beforehand.
 */
create or replace function public.forget_kept_supplier_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.kept_supplier_links where token = old.token;
  new.shared_email := null;
  return new;
end;
$$;

/** What this account has: kept by hand, or shared with its confirmed address. */
create or replace function public.read_kept_supplier_links()
returns table (token text, share_key text, ciphertext text, iv text, published_at timestamptz, confirmed_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select l.token, l.share_key, l.ciphertext, l.iv, l.published_at, l.confirmed_at
  from public.supplier_links l
  left join public.kept_supplier_links k on k.token = l.token and k.owner = auth.uid()
  where k.removed = false
     or (k.token is null and l.shared_email = (
          select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null));
$$;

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
  insert into public.kept_supplier_links (owner, token) values (auth.uid(), p_token)
    on conflict (owner, token) do update set removed = false;
  return true;
end;
$$;

/** Take one off this account's list. Nothing happens for a link that was never on it. */
create or replace function public.drop_kept_supplier_link(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.kept_supplier_links (owner, token, removed)
  select auth.uid(), r.token, true from public.read_kept_supplier_links() r where r.token = p_token
  on conflict (owner, token) do update set removed = true;
$$;

revoke all on function public.set_supplier_link_email(uuid, text, text) from public, anon;
revoke all on function public.drop_kept_supplier_link(text) from public, anon;
grant execute on function public.set_supplier_link_email(uuid, text, text) to authenticated;
grant execute on function public.drop_kept_supplier_link(text) to authenticated;
