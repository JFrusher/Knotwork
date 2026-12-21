-- Anonymous usage counts: once a night (GET /api/cron/usage runs snapshot_usage()), one row per wedding of how much has
-- been built (numbers only, never a name, note, email or dietary need), so the
-- owner can see where couples stall. A wedding is keyed here by `ref`, a random
-- id that is not the account's; `usage_refs` is the only bridge back to the
-- wedding and the page never reads it. Deleting a wedding deletes
-- its `usage_refs` row, which leaves its old `usage_daily` rows with nobody to
-- belong to. Pseudonymous, not anonymous, while the wedding exists: `ref` maps
-- back to the wedding through `usage_refs`, and `day` with `days_to_wedding`
-- gives the wedding date. Only the server reads this (service role).
create table public.usage_refs (
  wedding_id uuid primary key references public.account_weddings (id) on delete cascade,
  ref uuid not null unique default gen_random_uuid()
);

create table public.usage_daily (
  ref uuid not null,
  day date not null,
  guests integer not null,
  seated integer not null,
  tables integer not null,
  timeline_blocks integer not null,
  tools_on integer,
  stationery_started boolean not null,
  -- Saved versions that day: history keeps one per ten-minute sitting.
  sittings integer not null,
  helper_links integer not null,
  guest_link boolean not null,
  feedback integer not null,
  problems integer not null,
  days_to_wedding integer,
  primary key (ref, day)
);

alter table public.usage_refs enable row level security;
alter table public.usage_daily enable row level security;
revoke all on public.usage_refs, public.usage_daily from anon, authenticated;

-- A wedding date typed as 2026-02-31 must not stop every other wedding's snapshot.
create function public.usage_date(value text) returns date
  language plpgsql immutable set search_path = ''
  as $$
begin
  return value::date;
exception when others then
  return null;
end $$;

create function public.snapshot_usage() returns integer
  language plpgsql security definer set search_path = ''
  as $$
declare
  written integer;
begin
  insert into public.usage_refs (wedding_id) select id from public.account_weddings on conflict do nothing;

  insert into public.usage_daily
  select r.ref, current_date,
         (select count(*) from jsonb_object_keys(g.guests)),
         (select count(*) from jsonb_each(g.guests) e where e.value->>'assignedTableId' is not null),
         (select count(*) from jsonb_object_keys(g.tables)),
         case when jsonb_typeof(g.d#>'{timeline,blocks}') = 'array' then jsonb_array_length(g.d#>'{timeline,blocks}') else 0 end,
         case when jsonb_typeof(g.d#>'{tools,shown}') = 'array' then jsonb_array_length(g.d#>'{tools,shown}') end,
         coalesce(g.d->'stationery', '{}'::jsonb) <> '{}'::jsonb,
         (select count(*) from public.wedding_document_history h where h.wedding_id = r.wedding_id and h.saved_at >= current_date),
         (select count(*) from public.helper_links l where l.wedding_id = r.wedding_id),
         exists (select 1 from public.wedding_shares s where s.wedding_id = r.wedding_id),
         (select count(*) from public.feedback f join public.wedding_members m on m.user_id = f.user_id where m.wedding_id = r.wedding_id),
         (select count(*) from public.feedback f join public.wedding_members m on m.user_id = f.user_id where m.wedding_id = r.wedding_id and f.topic = 'problem'),
         public.usage_date(g.d#>>'{event,date}') - current_date
    from public.usage_refs r
    left join public.wedding_documents w on w.wedding_id = r.wedding_id
    cross join lateral (
      select d.d,
             case when jsonb_typeof(d.d->'guests') = 'object' then d.d->'guests' else '{}'::jsonb end as guests,
             case when jsonb_typeof(d.d#>'{seating,tables}') = 'object' then d.d#>'{seating,tables}' else '{}'::jsonb end as tables
        from (select coalesce(w.document, '{}'::jsonb) as d) d
    ) g
  on conflict (ref, day) do update set
    guests = excluded.guests, seated = excluded.seated, tables = excluded.tables,
    timeline_blocks = excluded.timeline_blocks, tools_on = excluded.tools_on,
    stationery_started = excluded.stationery_started, sittings = excluded.sittings,
    helper_links = excluded.helper_links, guest_link = excluded.guest_link,
    feedback = excluded.feedback, problems = excluded.problems,
    days_to_wedding = excluded.days_to_wedding;
  get diagnostics written = row_count;
  return written;
end $$;

revoke execute on function public.snapshot_usage() from public, anon, authenticated;
grant execute on function public.snapshot_usage() to service_role;
