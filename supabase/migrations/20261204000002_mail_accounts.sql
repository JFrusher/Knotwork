-- The Gmail or Outlook account a person sends from, one per person.
-- Only the server reads this (service role): the refresh token, encrypted
-- with MAIL_TOKEN_KEY, never reaches a browser.
create table public.mail_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  email text not null,
  token text not null,
  created_at timestamptz not null default now()
);

alter table public.mail_accounts enable row level security;
revoke all on public.mail_accounts from anon, authenticated;
