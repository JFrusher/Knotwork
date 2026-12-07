-- Ticks from the day: a helper marks one of their jobs or group shots done,
-- and every helper's link and the couple's app see it.
--
-- A tick holds only the id of the job or shot, which is random and says
-- nothing; the sheet itself stays sealed. Anyone holding a live helper's link
-- may tick or untick within that wedding, as anyone holding the paper sheet
-- could. They run out with the links and go in the same sweep.
create table if not exists public.helper_ticks (
  wedding_id uuid not null references public.account_weddings (id) on delete cascade,
  item_id    text not null check (char_length(item_id) between 1 and 100),
  -- Whose link it was ticked from: a crew person's id in the document.
  ticked_by  text not null,
  ticked_at  timestamptz not null default now(),
  primary key (wedding_id, item_id)
);

alter table public.helper_ticks enable row level security;
grant select on public.helper_ticks to authenticated;
revoke insert, update, delete on public.helper_ticks from authenticated;
revoke all on public.helper_ticks from anon;

drop policy if exists "members can read their wedding's ticks" on public.helper_ticks;
create policy "members can read their wedding's ticks"
  on public.helper_ticks for select
  using (public.is_wedding_member(wedding_id));

/** Tick or untick one job or shot from a live helper's link. Refused once the link has run out. */
create or replace function public.tick_helper_item(p_token text, p_item_id text, p_done boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.helper_links;
begin
  select * into v_link from public.helper_links l
   where l.token = p_token and not public.helper_links_expired(l.wedding_id);
  if not found then
    raise exception 'this link is not live' using errcode = '42501';
  end if;
  if not p_done then
    delete from public.helper_ticks where wedding_id = v_link.wedding_id and item_id = p_item_id;
    return;
  end if;
  -- A ceiling, not a target: a wedding's jobs and shots are a few hundred at most.
  if (select count(*) from public.helper_ticks where wedding_id = v_link.wedding_id) >= 2000 then
    raise exception 'too many ticks' using errcode = '54000';
  end if;
  insert into public.helper_ticks (wedding_id, item_id, ticked_by)
  values (v_link.wedding_id, p_item_id, v_link.person_id)
  on conflict (wedding_id, item_id) do nothing;
end;
$$;
revoke all on function public.tick_helper_item(text, text, boolean) from public;
grant execute on function public.tick_helper_item(text, text, boolean) to anon, authenticated;

/** The ticked ids of a live helper's link's wedding. Nothing once it has run out. */
create or replace function public.read_helper_ticks(p_token text)
returns table (item_id text)
language sql
stable
security definer
set search_path = public
as $$
  select t.item_id
    from public.helper_ticks t
    join public.helper_links l on l.wedding_id = t.wedding_id
   where l.token = p_token and not public.helper_links_expired(l.wedding_id);
$$;
revoke all on function public.read_helper_ticks(text) from public;
grant execute on function public.read_helper_ticks(text) to anon, authenticated;

/** The daily sweep: run-out links, and the ticks of weddings whose links have run out. */
create or replace function public.sweep_helper_links()
returns integer
language sql
security definer
set search_path = public
as $$
  with ticks as (
    delete from public.helper_ticks t where public.helper_links_expired(t.wedding_id) returning 1
  ), gone as (
    delete from public.helper_links l where public.helper_links_expired(l.wedding_id) returning 1
  )
  select count(*)::integer from gone;
$$;
revoke all on function public.sweep_helper_links() from public, anon, authenticated;
