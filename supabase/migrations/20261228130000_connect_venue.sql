-- A couple presses Connect on a venue's page: the venue's account then has
-- their sheet under its bookings, until the couple take the link down.
create or replace function public.connect_venue(p_venue text, p_token text, p_key text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  venue uuid;
begin
  if not exists (
    select 1 from public.supplier_links
    where token = p_token and share_key = p_key and public.is_wedding_member(wedding_id)
  ) then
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

revoke all on function public.connect_venue(text, text, text) from public, anon;
grant execute on function public.connect_venue(text, text, text) to authenticated;
