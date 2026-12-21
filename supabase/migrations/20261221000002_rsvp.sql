-- RSVP links: a couple publishes a sealed form, guests answer through it, and
-- the couple's browser reads the answers back and puts them in Guests.
-- Spec: docs/design/specs/2026-12-21-rsvp-link.md.
--
-- Same shape as helper_links (20261007000002) and helper_ticks
-- (20261207000001): a sealed snapshot readable only with the key after the
-- link's `#`, and a way for an anonymous holder of the link to write back.
-- The difference is that what comes back is sealed too. A guest's browser
-- seals the answer with the link's key, so the server holds names and dietary
-- needs sealed with a key it also holds (rsvp_links.share_key) but never uses.
-- It therefore checks size, deadline, expiry and row caps only; the content is checked by the browsers on both sides.
--
-- Many links per wedding (one per group, side, household, ...). An answer
-- belongs to the wedding, not the link: `response_key` is made from the guest,
-- so one guest is one row however many links they could have used.
--
-- Retention, all enforced by `sweep_rsvp` and stated in the Privacy Policy:
--   * Links and answers stop on the same date as helper links: the day after
--     the wedding has ended everywhere on earth (`helper_links_expired`).
--   * An answer already applied to the couple's document is deleted 30 days
--     after, whatever the wedding's date: the document holds it now.
--   * An answer never applied is deleted 180 days after it was sent, so a
--     wedding with no date, or a couple who never open the app, cannot keep
--     guests' answers indefinitely.
--   * Everything goes with the wedding.

create table if not exists public.rsvp_links (
  wedding_id    uuid not null references public.account_weddings (id) on delete cascade,
  -- Made by the couple's browser. Not a foreign key: links are not in the document.
  link_id       text not null check (char_length(link_id) between 1 and 100),
  token         text not null unique,
  share_key     text not null check (char_length(share_key) <= 100),
  ciphertext    text not null check (char_length(ciphertext) <= 400000),
  iv            text not null check (char_length(iv) <= 32),
  fingerprint   text not null check (char_length(fingerprint) <= 64),
  -- The reply-by moment. The server enforces it, not just the page.
  closes_at     timestamptz,
  -- After closes_at: false refuses answers, true accepts them marked late.
  accepts_late  boolean not null default false,
  published_at  timestamptz not null default now(),
  published_by  uuid references auth.users (id) on delete set null,
  primary key (wedding_id, link_id)
);

create table if not exists public.rsvp_responses (
  wedding_id    uuid not null references public.account_weddings (id) on delete cascade,
  -- Opaque: made from the guest, so a second answer replaces the first.
  response_key  text not null check (char_length(response_key) between 1 and 100),
  -- The link it came through. Not a foreign key: taking a link down keeps its answers.
  link_id       text not null,
  -- The only anonymous writes in the system, and the app's checks can be skipped by
  -- calling the function directly, so the table checks the shape too.
  ciphertext    text not null check (char_length(ciphertext) <= 20000 and ciphertext ~ '^[A-Za-z0-9+/]*={0,2}$'),
  iv            text not null check (char_length(iv) <= 32 and iv ~ '^[A-Za-z0-9+/]*={0,2}$'),
  submitted_at  timestamptz not null default now(),
  -- Set by a member once the couple's document has it. Cleared by a newer answer.
  applied_at    timestamptz,
  late          boolean not null default false,
  -- The last few earlier answers, newest first: [{ciphertext, iv, submitted_at, link_id}].
  previous      jsonb not null default '[]',
  primary key (wedding_id, response_key)
);

alter table public.rsvp_links enable row level security;
alter table public.rsvp_responses enable row level security;
grant select on public.rsvp_links, public.rsvp_responses to authenticated;
revoke insert, update, delete on public.rsvp_links, public.rsvp_responses from authenticated;
revoke all on public.rsvp_links, public.rsvp_responses from anon;

drop policy if exists "members can read their wedding's rsvp links" on public.rsvp_links;
create policy "members can read their wedding's rsvp links"
  on public.rsvp_links for select
  using (public.is_wedding_member(wedding_id));

drop policy if exists "members can read their wedding's rsvp answers" on public.rsvp_responses;
create policy "members can read their wedding's rsvp answers"
  on public.rsvp_responses for select
  using (public.is_wedding_member(wedding_id));

/**
 * Publish or republish one link. The token and key never change once
 * published; a republish under another key changes nothing and returns no
 * row, and the caller reads the link again and seals with its key. The
 * deadline and late rule are the couple's, so a republish may change them.
 */
create or replace function public.publish_rsvp_link(
  p_wedding_id   uuid,
  p_link_id      text,
  p_share_key    text,
  p_ciphertext   text,
  p_iv           text,
  p_fingerprint  text,
  p_closes_at    timestamptz,
  p_accepts_late boolean
)
returns table (token text, published_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  -- One wedding at a time, so two requests cannot both pass a cap that only one fits under.
  perform pg_advisory_xact_lock(hashtextextended(p_wedding_id::text, 0));
  -- A ceiling, not a target.
  if not exists (select 1 from public.rsvp_links l where l.wedding_id = p_wedding_id and l.link_id = p_link_id)
     and (select count(*) from public.rsvp_links l where l.wedding_id = p_wedding_id) >= 20 then
    raise exception 'too many links' using errcode = '54000';
  end if;

  return query
    insert into public.rsvp_links as l
      (wedding_id, link_id, token, share_key, ciphertext, iv, fingerprint, closes_at, accepts_late, published_at, published_by)
    values (
      p_wedding_id, p_link_id,
      replace(gen_random_uuid()::text, '-', ''),
      p_share_key, p_ciphertext, p_iv, p_fingerprint, p_closes_at, p_accepts_late, now(), auth.uid()
    )
    on conflict (wedding_id, link_id) do update
      set ciphertext   = excluded.ciphertext,
          iv           = excluded.iv,
          fingerprint  = excluded.fingerprint,
          closes_at    = excluded.closes_at,
          accepts_late = excluded.accepts_late,
          published_at = excluded.published_at,
          published_by = excluded.published_by
      where l.share_key = excluded.share_key
    returning l.token, l.published_at;
end;
$$;
revoke all on function public.publish_rsvp_link(uuid, text, text, text, text, text, timestamptz, boolean) from public, anon;
grant execute on function public.publish_rsvp_link(uuid, text, text, text, text, text, timestamptz, boolean) to authenticated;

/** Take one link down. Its copy stops working at once; its answers stay. */
create or replace function public.take_down_rsvp_link(p_wedding_id uuid, p_link_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  delete from public.rsvp_links where wedding_id = p_wedding_id and link_id = p_link_id;
end;
$$;
revoke all on function public.take_down_rsvp_link(uuid, text) from public, anon;
grant execute on function public.take_down_rsvp_link(uuid, text) to authenticated;

/**
 * What a guest's link fetches: the sealed form, and whether it has closed.
 * Not the key, not the wedding. Nothing once the wedding's links have run out.
 * A closed link still returns the form so the page can say so by name.
 */
create or replace function public.read_rsvp_link(p_token text)
returns table (ciphertext text, iv text, published_at timestamptz, closes_at timestamptz, accepts_late boolean, closed boolean)
language sql
stable
security definer
set search_path = public
as $$
  select l.ciphertext, l.iv, l.published_at, l.closes_at, l.accepts_late,
         (l.closes_at is not null and now() >= l.closes_at and not l.accepts_late)
    from public.rsvp_links l
   where l.token = p_token and not public.helper_links_expired(l.wedding_id);
$$;
revoke all on function public.read_rsvp_link(text) from public;
grant execute on function public.read_rsvp_link(text) to anon, authenticated;

/**
 * A guest's answer, sealed. One row per `response_key`: a second answer
 * replaces the first and pushes it onto `previous`. Refused once the link has
 * run out (42501), or closed (55000), or the wedding holds too many unapplied
 * answers (54000), or is receiving them too fast (53400).
 */
create or replace function public.submit_rsvp(p_token text, p_response_key text, p_ciphertext text, p_iv text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.rsvp_links;
  v_late boolean;
begin
  select * into v_link from public.rsvp_links l
   where l.token = p_token and not public.helper_links_expired(l.wedding_id);
  if not found then
    raise exception 'this link is not live' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_link.wedding_id::text, 0));
  v_late := v_link.closes_at is not null and now() >= v_link.closes_at;
  if v_late and not v_link.accepts_late then
    raise exception 'this link is closed' using errcode = '55000';
  end if;
  -- A burst ceiling that holds across every server instance, which the app's own
  -- in-memory limiter cannot, and when the function is called directly: a leaked
  -- link cannot fill the inbox quickly. It counts guests, not writes: one guest
  -- answering again is still one row.
  if (select count(*) from public.rsvp_responses r where r.wedding_id = v_link.wedding_id and r.submitted_at > now() - interval '1 minute') >= 120 then
    raise exception 'slow down' using errcode = '53400';
  end if;
  if not exists (select 1 from public.rsvp_responses r where r.wedding_id = v_link.wedding_id and r.response_key = p_response_key)
     and (select count(*) from public.rsvp_responses r where r.wedding_id = v_link.wedding_id) >= 1500 then
    raise exception 'too many answers' using errcode = '54000';
  end if;

  insert into public.rsvp_responses as r (wedding_id, response_key, link_id, ciphertext, iv, submitted_at, late)
  values (v_link.wedding_id, p_response_key, v_link.link_id, p_ciphertext, p_iv, now(), v_late)
  on conflict (wedding_id, response_key) do update
    set link_id      = excluded.link_id,
        ciphertext   = excluded.ciphertext,
        iv           = excluded.iv,
        submitted_at = excluded.submitted_at,
        applied_at   = null,
        late         = excluded.late,
        previous     = (
          select coalesce(jsonb_agg(t.e order by t.n), '[]')
            from jsonb_array_elements(
              jsonb_build_array(jsonb_build_object(
                'ciphertext', r.ciphertext, 'iv', r.iv, 'submitted_at', r.submitted_at, 'link_id', r.link_id
              )) || r.previous
            ) with ordinality as t(e, n)
           where t.n <= 5
        );
end;
$$;
revoke all on function public.submit_rsvp(text, text, text, text) from public;
grant execute on function public.submit_rsvp(text, text, text, text) to anon, authenticated;

/**
 * Mark answers as in the couple's document, and say how many were marked. Each
 * is named with the moment it was read, so one that was replaced in between
 * stays unapplied. Compared to the millisecond: a browser's Date holds no more,
 * and a count short of what was sent is the caller's to treat as an error.
 */
create or replace function public.mark_rsvp_applied(p_wedding_id uuid, p_keys text[], p_submitted timestamptz[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marked integer;
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  update public.rsvp_responses r
     set applied_at = now()
    from unnest(p_keys, p_submitted) as k(response_key, submitted_at)
   where r.wedding_id = p_wedding_id and r.response_key = k.response_key
     and date_trunc('milliseconds', r.submitted_at) = date_trunc('milliseconds', k.submitted_at);
  get diagnostics v_marked = row_count;
  return v_marked;
end;
$$;
revoke all on function public.mark_rsvp_applied(uuid, text[], timestamptz[]) from public, anon;
grant execute on function public.mark_rsvp_applied(uuid, text[], timestamptz[]) to authenticated;

/** Delete answers the couple does not want, by key. Members only. */
create or replace function public.clear_rsvp_answers(p_wedding_id uuid, p_keys text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  delete from public.rsvp_responses where wedding_id = p_wedding_id and response_key = any (p_keys);
end;
$$;
revoke all on function public.clear_rsvp_answers(uuid, text[]) from public, anon;
grant execute on function public.clear_rsvp_answers(uuid, text[]) to authenticated;

/**
 * Tidies away what retention says is gone: links and answers of weddings whose
 * links have run out, answers applied over 30 days ago, answers never applied
 * over 180 days old. Returns how many rows went. For the daily sweep, never a client.
 */
create or replace function public.sweep_rsvp()
returns integer
language sql
security definer
set search_path = public
as $$
  with answers as (
    delete from public.rsvp_responses r
     where public.helper_links_expired(r.wedding_id)
        or r.applied_at < now() - interval '30 days'
        or r.submitted_at < now() - interval '180 days'
    returning 1
  ), links as (
    delete from public.rsvp_links l where public.helper_links_expired(l.wedding_id) returning 1
  )
  select (select count(*) from answers)::integer + (select count(*) from links)::integer;
$$;
revoke all on function public.sweep_rsvp() from public, anon, authenticated;
