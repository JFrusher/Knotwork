-- Opt-in countdown emails ("90 days to go, 3 things left"). A row is the
-- consent: no row, no email, and every account starts with none. Turning it off
-- deletes the row. `token` is the one-click unsubscribe key in every email, so
-- it works without signing in. `last_milestone` is the countdown step already
-- sent (90, 60, 30, 14 or 7), so each step goes once; `last_scope` is the
-- wedding and date it was sent for, so a new date or a new wedding starts over. Only the server reads or
-- writes this (service role); a signed-in browser reaches it through the API.
create table public.countdown_emails (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  last_milestone integer,
  last_scope text,
  created_at timestamptz not null default now()
);

alter table public.countdown_emails enable row level security;
revoke all on public.countdown_emails from anon, authenticated;
