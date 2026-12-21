-- RSVP links, second round of review follow-ups (20261221000002 and 20261221000003 are applied or waiting, so neither is edited):
--   * Sending an answer now needs proof of the whole link, not just its path. The path token travels in
--     server logs and referrers; the key after the `#` never does. The guest's browser sends
--     sha256(key || ':' || token) and the server, which holds the key, checks it. Someone who has only
--     the token is refused as if the link did not exist.
--   * Each link has its own ceilings under the wedding's: 600 answers and 60 a minute, so one leaked
--     link cannot use up the whole inbox or its burst allowance.

drop function if exists public.submit_rsvp(text, text, text, text);

/**
 * A guest's answer, sealed, with proof of the link's key. One row per `response_key`: a second answer
 * replaces the first and pushes it onto `previous`. Refused once the link has run out or the proof is wrong
 * (42501), or closed (55000), or the link or wedding holds too many answers (54000), or is receiving them
 * too fast (53400).
 */
create or replace function public.submit_rsvp(p_token text, p_response_key text, p_ciphertext text, p_iv text, p_proof text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.rsvp_links;
  v_late boolean;
  v_known boolean;
begin
  select * into v_link from public.rsvp_links l
   where l.token = p_token and not public.helper_links_expired(l.wedding_id);
  if not found or p_proof is distinct from encode(sha256(convert_to(v_link.share_key || ':' || p_token, 'UTF8')), 'hex') then
    raise exception 'this link is not live' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_link.wedding_id::text, 0));
  v_late := v_link.closes_at is not null and now() >= v_link.closes_at;
  if v_late and not v_link.accepts_late then
    raise exception 'this link is closed' using errcode = '55000';
  end if;
  if (select count(*) from public.rsvp_responses r where r.wedding_id = v_link.wedding_id and r.submitted_at > now() - interval '1 minute') >= 120
     or (select count(*) from public.rsvp_responses r where r.wedding_id = v_link.wedding_id and r.link_id = v_link.link_id and r.submitted_at > now() - interval '1 minute') >= 60 then
    raise exception 'slow down' using errcode = '53400';
  end if;
  v_known := exists (select 1 from public.rsvp_responses r where r.wedding_id = v_link.wedding_id and r.response_key = p_response_key);
  if not v_known
     and ((select count(*) from public.rsvp_responses r where r.wedding_id = v_link.wedding_id) >= 1500
          or (select count(*) from public.rsvp_responses r where r.wedding_id = v_link.wedding_id and r.link_id = v_link.link_id) >= 600) then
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
revoke all on function public.submit_rsvp(text, text, text, text, text) from public;
grant execute on function public.submit_rsvp(text, text, text, text, text) to anon, authenticated;
