-- RSVP links, follow-ups from review of 20261221000002_rsvp.sql (already applied, so not edited):
--   * An answer may be up to 60,000 characters sealed, not 20,000: ten questions of
--     1,000 characters each, in a script that takes three bytes a character, did not fit.
--   * A link cannot be taken down while answers sent through it have not been added to the
--     couple's guest list. Taking it down deletes its key, and with the key the couple's
--     browser cannot open those answers.
--   * Deleting an answer names the version the couple was looking at, as marking one applied
--     does, so a guest's newer answer that arrived meanwhile is not deleted unseen.

do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.rsvp_responses'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%char_length(ciphertext) <= 20000%'
  loop
    execute format('alter table public.rsvp_responses drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.rsvp_responses
  add constraint rsvp_responses_ciphertext_shape
  check (char_length(ciphertext) <= 60000 and ciphertext ~ '^[A-Za-z0-9+/]*={0,2}$');

/** Take one link down. Its copy stops working at once; its answers stay, and must have been added to the guest list first (55006). */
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
  if exists (
    select 1 from public.rsvp_responses r
     where r.wedding_id = p_wedding_id and r.link_id = p_link_id and r.applied_at is null
  ) then
    raise exception 'answers are waiting' using errcode = '55006';
  end if;
  delete from public.rsvp_links where wedding_id = p_wedding_id and link_id = p_link_id;
end;
$$;

drop function if exists public.clear_rsvp_answers(uuid, text[]);

/** Delete answers the couple does not want. Each is named with the moment it was read; a replaced one stays. Says how many went. Members only. */
create or replace function public.clear_rsvp_answers(p_wedding_id uuid, p_keys text[], p_submitted timestamptz[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  if not public.is_wedding_member(p_wedding_id) then
    raise exception 'not a member of that wedding' using errcode = '42501';
  end if;
  delete from public.rsvp_responses r
   using unnest(p_keys, p_submitted) as k(response_key, submitted_at)
   where r.wedding_id = p_wedding_id and r.response_key = k.response_key
     and date_trunc('milliseconds', r.submitted_at) = date_trunc('milliseconds', k.submitted_at);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function public.clear_rsvp_answers(uuid, text[], timestamptz[]) from public, anon;
grant execute on function public.clear_rsvp_answers(uuid, text[], timestamptz[]) to authenticated;
