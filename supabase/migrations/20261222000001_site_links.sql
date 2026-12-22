-- The couple's website, as guests open it: one sealed page per wedding, its
-- cover photo sealed beside it, and a private link that opens both.
--
-- Same shape as wedding_shares and rsvp_links (20261221000002): a sealed
-- snapshot readable only with the key after the link's `#`, the key kept with
-- the wedding so any member can republish, token and key fixed at the first
-- publish. Nothing comes back through it: the reply form inside the page is the
-- wedding's own RSVP link, with that link's rules.
--
-- The photo is a column, not a file in Storage, so taking the site down, the
-- sweep and deleting the wedding each remove it with the row.
--
-- A site stays up until one month after the wedding, read from the wedding's
-- own date. With no date it stays until it is taken down or the wedding goes.

create table if not exists public.site_links (
  wedding_id    uuid primary key references public.account_weddings (id) on delete cascade,
  token         text not null unique,
  share_key     text not null check (char_length(share_key) <= 100),
  ciphertext    text not null check (char_length(ciphertext) <= 400000),
  iv            text not null check (char_length(iv) <= 32),
  fingerprint   text not null check (char_length(fingerprint) <= 64),
  -- Which of the couple's photos `photo` is, so a device can tell whether to send another.
  photo_id      text check (char_length(photo_id) between 1 and 100),
  photo         text check (char_length(photo) <= 700000),
  photo_iv      text check (char_length(photo_iv) <= 32),
  published_at  timestamptz not null default now(),
  published_by  uuid references auth.users (id) on delete set null,
  check (num_nulls(photo_id, photo, photo_iv) in (0, 3))
);

create index if not exists site_links_published_by_idx on public.site_links (published_by);

alter table public.site_links enable row level security;
grant select on public.site_links to authenticated;
revoke insert, update, delete on public.site_links from authenticated;
revoke all on public.site_links from anon;

drop policy if exists "members can read their wedding's site link" on public.site_links;
create policy "members can read their wedding's site link"
  on public.site_links for select
  using (public.is_wedding_member(wedding_id));

/** Whether a wedding's website has run out: one month after the day, once that date has ended everywhere. False with no date. */
create or replace function public.site_link_expired(p_wedding_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select now() >= public.helper_links_end((public.helper_link_date(d.document -> 'event' ->> 'date') + interval '1 month')::date)
      from public.wedding_documents d
     where d.wedding_id = p_wedding_id
       and d.document -> 'event' ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$'
  ), false);
$$;
revoke all on function public.site_link_expired(uuid) from public, anon, authenticated;

/**
 * Publish or republish the site. Under another key it changes nothing and
 * returns no row, and the caller reads the link again.
 *
 * No photo id: no photo. An id with its bytes: that photo. An id alone keeps
 * the photo already here, and is refused (22023) when it is not that one.
 *
 * With a token, only the site already out under it is refreshed: a device
 * keeping it current must not bring back one a partner has just taken down.
 */
create or replace function public.publish_site_link(
  p_wedding_id  uuid,
  p_share_key   text,
  p_ciphertext  text,
  p_iv          text,
  p_fingerprint text,
  p_photo_id    text,
  p_photo       text,
  p_photo_iv    text,
  p_token       text
)
returns table (token text, published_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_photo    text := p_photo;
  v_photo_iv text := p_photo_iv;
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  -- One at a time, so the photo read here is still the one there when the row is written.
  perform pg_advisory_xact_lock(hashtextextended(p_wedding_id::text, 0));
  if p_token is not null then
    -- Held until the end, so a take-down under way waits and then wins.
    perform 1 from public.site_links l where l.wedding_id = p_wedding_id and l.token = p_token for update;
    if not found then
      return;
    end if;
  end if;
  if p_photo_id is not null and p_photo is null then
    select l.photo, l.photo_iv into v_photo, v_photo_iv
      from public.site_links l
     where l.wedding_id = p_wedding_id and l.photo_id = p_photo_id;
    if not found then
      raise exception 'that photo is not here' using errcode = '22023';
    end if;
  end if;

  return query
    insert into public.site_links as l
      (wedding_id, token, share_key, ciphertext, iv, fingerprint, photo_id, photo, photo_iv, published_at, published_by)
    values (
      p_wedding_id, replace(gen_random_uuid()::text, '-', ''),
      p_share_key, p_ciphertext, p_iv, p_fingerprint, p_photo_id, v_photo, v_photo_iv, now(), auth.uid()
    )
    on conflict (wedding_id) do update
      set ciphertext   = excluded.ciphertext,
          iv           = excluded.iv,
          fingerprint  = excluded.fingerprint,
          photo_id     = excluded.photo_id,
          photo        = excluded.photo,
          photo_iv     = excluded.photo_iv,
          published_at = excluded.published_at,
          published_by = excluded.published_by
      where l.share_key = excluded.share_key
    returning l.token, l.published_at;
end;
$$;
revoke all on function public.publish_site_link(uuid, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.publish_site_link(uuid, text, text, text, text, text, text, text, text) to authenticated;

/** Take the site down: every copy of its link stops, and its photo goes. */
create or replace function public.take_down_site_link(p_wedding_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  delete from public.site_links where wedding_id = p_wedding_id;
end;
$$;
revoke all on function public.take_down_site_link(uuid) from public, anon;
grant execute on function public.take_down_site_link(uuid) to authenticated;

/** What a guest's link fetches first: the sealed page, and whether there is a photo to ask for. */
create or replace function public.read_site_link(p_token text)
returns table (ciphertext text, iv text, has_photo boolean)
language sql
stable
security definer
set search_path = public
as $$
  select l.ciphertext, l.iv, l.photo_id is not null
    from public.site_links l
   where l.token = p_token and not public.site_link_expired(l.wedding_id);
$$;
revoke all on function public.read_site_link(text) from public;
grant execute on function public.read_site_link(text) to anon, authenticated;

/** The sealed cover photo, asked for on its own so the words are not kept waiting for it. */
create or replace function public.read_site_photo(p_token text)
returns table (ciphertext text, iv text)
language sql
stable
security definer
set search_path = public
as $$
  select l.photo, l.photo_iv
    from public.site_links l
   where l.token = p_token and l.photo is not null and not public.site_link_expired(l.wedding_id);
$$;
revoke all on function public.read_site_photo(text) from public;
grant execute on function public.read_site_photo(text) to anon, authenticated;

/** Deletes the sites that have run out, and says how many. For the daily sweep, never a client. */
create or replace function public.sweep_site_links()
returns integer
language sql
security definer
set search_path = public
as $$
  with gone as (
    delete from public.site_links l where public.site_link_expired(l.wedding_id) returning 1
  )
  select count(*)::integer from gone;
$$;
revoke all on function public.sweep_site_links() from public, anon, authenticated;
