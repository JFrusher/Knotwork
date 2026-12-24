-- A planner's private calendar link: their weddings, fees and to-dos, for the
-- calendar on their phone to subscribe to. Whoever holds the link can read
-- what planner_calendar_feed returns, and nothing else.

create table if not exists public.planner_calendar (
  owner uuid primary key references auth.users (id) on delete cascade,
  -- Made here and nowhere else: the column grant below leaves it out.
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);

alter table public.planner_calendar enable row level security;

revoke all on public.planner_calendar from anon, authenticated;
grant select, delete on public.planner_calendar to authenticated;
grant insert (owner) on public.planner_calendar to authenticated;

drop policy if exists "planners keep their own calendar link" on public.planner_calendar;
create policy "planners keep their own calendar link"
  on public.planner_calendar for all
  using (owner = auth.uid())
  with check (owner = auth.uid());

/**
 * Every dated thing behind a link, or null for a link that is not live: the
 * weddings its owner plans, then from their own client records the dates of
 * clients with no wedding yet, fees not yet paid and to-dos not yet done.
 * No amounts, contacts or notes.
 */
create or replace function public.planner_calendar_feed(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'day', e.day, 'text', e.text) order by e.day, e.id)
      from (
        select 'wedding-' || m.wedding_id as id,
               d.document -> 'event' ->> 'date' as day,
               'Wedding: ' || coalesce(nullif(d.document -> 'event' ->> 'coupleNames', ''), 'no names yet') as text
          from public.wedding_members m
          join public.wedding_documents d on d.wedding_id = m.wedding_id
         where m.user_id = c.owner and m.role <> 'partner'
        union all
        select 'client-' || p.id,
               p.content ->> 'date',
               case p.content ->> 'stage' when 'enquiry' then 'Enquiry: ' else 'Wedding: ' end
                 || coalesce(nullif(p.content ->> 'name', ''), 'no names yet')
          from public.planner_clients p
         where p.owner = c.owner and p.wedding_id is null and p.content ->> 'stage' <> 'lost'
        union all
        select fee.key || '-' || p.id,
               p.content -> fee.key ->> 'due',
               initcap(fee.key) || ' due: ' || coalesce(nullif(p.content ->> 'name', ''), 'no names yet')
          from public.planner_clients p
         cross join (values ('deposit'), ('balance')) as fee (key)
         where p.owner = c.owner and p.content ->> 'stage' <> 'lost'
           and p.content -> fee.key -> 'paid' = 'false'::jsonb
           -- A CASE, because nothing else promises the type is looked at before the cast.
           and case when jsonb_typeof(p.content -> fee.key -> 'amount') = 'number'
                    then (p.content -> fee.key ->> 'amount')::numeric > 0 end
        union all
        select 'todo-' || p.id || '-' || (t.value ->> 'id'),
               t.value ->> 'due',
               (t.value ->> 'text') || ' (' || coalesce(nullif(p.content ->> 'name', ''), 'no names yet') || ')'
          from public.planner_clients p
         cross join jsonb_array_elements(case when jsonb_typeof(p.content -> 'todos') = 'array' then p.content -> 'todos' else '[]'::jsonb end) as t
         where p.owner = c.owner and p.content ->> 'stage' <> 'lost' and t.value -> 'done' = 'false'::jsonb
           and t.value ->> 'id' is not null and t.value ->> 'text' is not null
      ) e
     where e.day ~ '^\d{4}-\d{2}-\d{2}$'
  ), '[]'::jsonb)
    from public.planner_calendar c
   where c.token = p_token;
$$;

revoke all on function public.planner_calendar_feed(text) from public;
grant execute on function public.planner_calendar_feed(text) to anon, authenticated;
