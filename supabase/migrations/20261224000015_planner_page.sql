-- A planner's own public page, its photos, and the enquiries sent from it.
create table if not exists public.planner_pages (
  owner     uuid primary key references auth.users (id) on delete cascade,
  slug      text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  content   jsonb not null check (pg_column_size(content) < 16384),
  published boolean not null default false
);

create table if not exists public.planner_page_photos (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users (id) on delete cascade,
  image      text not null check (length(image) <= 500000 and image like 'data:image/jpeg;base64,%'),
  alt        text not null check (length(alt) <= 200),
  created_at timestamptz not null default now()
);

create index if not exists planner_page_photos_owner on public.planner_page_photos (owner);

-- Kept apart from the client records: a stranger sends these, so they never
-- write into a record. The planner adds the ones they want.
create table if not exists public.planner_enquiries (
  id      uuid primary key default gen_random_uuid(),
  owner   uuid not null references auth.users (id) on delete cascade,
  names   text not null check (length(names) between 1 and 200),
  date    text not null check (date = '' or date ~ '^\d{4}-\d{2}-\d{2}$'),
  venue   text not null check (length(venue) <= 200),
  contact text not null check (length(contact) between 1 and 200),
  message text not null check (length(message) <= 2000),
  sent_at timestamptz not null default now()
);

create index if not exists planner_enquiries_owner on public.planner_enquiries (owner);

alter table public.planner_pages enable row level security;
alter table public.planner_page_photos enable row level security;
alter table public.planner_enquiries enable row level security;

revoke all on public.planner_pages, public.planner_page_photos, public.planner_enquiries from anon, authenticated;
grant select, insert, update on public.planner_pages to authenticated;
grant select, insert, delete on public.planner_page_photos to authenticated;
grant select, delete on public.planner_enquiries to authenticated;

drop policy if exists "planners keep their own page" on public.planner_pages;
create policy "planners keep their own page"
  on public.planner_pages for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists "planners keep their own photos" on public.planner_page_photos;
create policy "planners keep their own photos"
  on public.planner_page_photos for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists "planners read their own enquiries" on public.planner_enquiries;
create policy "planners read their own enquiries"
  on public.planner_enquiries for all
  using (owner = auth.uid());

create or replace function public.cap_planner_photos()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.owner::text, 0));
  if (select count(*) from public.planner_page_photos p where p.owner = new.owner) >= 6 then
    raise exception 'A page holds six photos.';
  end if;
  return new;
end
$$;

drop trigger if exists cap_planner_photos on public.planner_page_photos;
create trigger cap_planner_photos before insert on public.planner_page_photos
  for each row execute function public.cap_planner_photos();

/** A published page, with who it is from. Null for none. */
create or replace function public.read_planner_page(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'brand', b.content,
    'page', p.content,
    'photos', coalesce((select jsonb_agg(jsonb_build_object('image', f.image, 'alt', f.alt) order by f.created_at)
                          from public.planner_page_photos f where f.owner = p.owner), '[]'::jsonb)
  )
    from public.planner_pages p
    join public.planner_brands b on b.owner = p.owner
   where p.slug = p_slug and p.published;
$$;

-- Server only: called with the public key, it would skip the route's rate limit and fill the inbox.
/** An enquiry from a published page. False for no such page, or one holding a hundred unread. */
create or replace function public.send_enquiry(p_slug text, p_names text, p_date text, p_venue text, p_contact text, p_message text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select p.owner into v_owner from public.planner_pages p where p.slug = p_slug and p.published;
  if v_owner is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_owner::text, 0));
  if (select count(*) from public.planner_enquiries e where e.owner = v_owner) >= 100 then
    return false;
  end if;
  insert into public.planner_enquiries (owner, names, date, venue, contact, message)
  values (v_owner, p_names, p_date, p_venue, p_contact, p_message);
  return true;
end
$$;

revoke all on function public.read_planner_page(text) from public;
revoke all on function public.send_enquiry(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.read_planner_page(text) to anon, authenticated;
grant execute on function public.send_enquiry(text, text, text, text, text, text) to service_role;
