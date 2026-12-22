-- What people tell us from the feedback box: a star rating, the part of
-- Knotwork it is about, and an optional note. `user_id` is set when the sender
-- was signed in and null otherwise, because nothing in Knotwork needs an
-- account. Only the server reads or writes this (service role); the browser
-- reaches it through POST /api/feedback.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  topic text not null,
  message text not null default '' check (char_length(message) <= 2000),
  page text not null default ''
);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
