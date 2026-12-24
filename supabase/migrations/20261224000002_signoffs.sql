-- The couple's yes to the running order or the seating plan. Kept apart from
-- the wedding document, which the planner can edit, so that only one of the
-- couple can record it.
create table if not exists public.wedding_signoffs (
  wedding_id  uuid not null references public.account_weddings (id) on delete cascade,
  item        text not null check (item in ('timeline', 'seating')),
  asked_at    timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references auth.users (id) on delete set null,
  -- A fingerprint of what they saw, so a later change shows.
  approved_of text check (length(approved_of) <= 64),
  primary key (wedding_id, item)
);

alter table public.wedding_signoffs enable row level security;

-- Written only through the functions below.
revoke all on public.wedding_signoffs from anon, authenticated;
grant select on public.wedding_signoffs to authenticated;

drop policy if exists "members see their wedding's sign-offs" on public.wedding_signoffs;
create policy "members see their wedding's sign-offs"
  on public.wedding_signoffs for select
  using (public.is_wedding_member(wedding_id));

/** The planner, or their assistant, asks. Asking again keeps the last yes, which still says what it was to. */
create or replace function public.ask_signoff(p_wedding_id uuid, p_item text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.wedding_members
                  where wedding_id = p_wedding_id and user_id = auth.uid() and role in ('planner', 'assistant')) then
    raise exception 'Only the planner can ask for a yes.';
  end if;
  insert into public.wedding_signoffs (wedding_id, item) values (p_wedding_id, p_item)
  on conflict (wedding_id, item) do update set asked_at = now();
end
$$;
revoke all on function public.ask_signoff(uuid, text) from public, anon;
grant execute on function public.ask_signoff(uuid, text) to authenticated;

/** One of the couple says yes to what they were shown. */
create or replace function public.approve_signoff(p_wedding_id uuid, p_item text, p_of text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.wedding_members
                  where wedding_id = p_wedding_id and user_id = auth.uid() and role = 'partner') then
    raise exception 'Only the couple can say yes.';
  end if;
  update public.wedding_signoffs
     set approved_at = now(), approved_by = auth.uid(), approved_of = p_of
   where wedding_id = p_wedding_id and item = p_item;
  if not found then
    raise exception 'Nobody has asked for a yes to that.';
  end if;
end
$$;
revoke all on function public.approve_signoff(uuid, text, text) from public, anon;
grant execute on function public.approve_signoff(uuid, text, text) to authenticated;
