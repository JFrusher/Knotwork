-- A link taken down stays down, and a venue is connected only to the sheet the
-- couple just sent. Both matter when two devices are open on one wedding.

/**
 * Send a new sheet to a link that is already published. Unlike
 * publish_supplier_link it never creates one: no row for a link taken down.
 */
create or replace function public.republish_supplier_link(
  p_wedding_id  uuid,
  p_token       text,
  p_share_key   text,
  p_ciphertext  text,
  p_iv          text,
  p_fingerprint text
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

  return query
    update public.supplier_links as l
      set ciphertext = p_ciphertext, iv = p_iv, fingerprint = p_fingerprint, published_at = now(), published_by = auth.uid()
      where l.wedding_id = p_wedding_id and l.token = p_token and l.share_key = p_share_key
    returning l.token, l.published_at;
end;
$$;

revoke all on function public.republish_supplier_link(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.republish_supplier_link(uuid, text, text, text, text, text) to authenticated;

/** connect_venue, but only while the link still holds the sheet the caller published. */
create or replace function public.connect_venue(p_venue text, p_token text, p_key text, p_fingerprint text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  venue uuid;
begin
  -- Locked, so another device cannot change the sheet between this check and the insert.
  perform 1 from public.supplier_links
    where token = p_token and share_key = p_key and fingerprint = p_fingerprint and public.is_wedding_member(wedding_id)
    for update;
  if not found then
    return false;
  end if;
  select owner into venue from public.venue_pages where token = p_venue and not hidden;
  if venue is null then
    return false;
  end if;
  insert into public.kept_supplier_links (owner, token) values (venue, p_token)
    on conflict (owner, token) do update set removed = false;
  return true;
end;
$$;

revoke all on function public.connect_venue(text, text, text, text) from public, anon;
grant execute on function public.connect_venue(text, text, text, text) to authenticated;
