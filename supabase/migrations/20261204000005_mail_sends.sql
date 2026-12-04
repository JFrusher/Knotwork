-- One row per To send message that went by email: claimed before the email
-- goes, so the same message pressed on two devices at once is sent once.
-- Only the server reads or writes this (service role).
create table public.mail_sends (
  wedding_id uuid not null references public.account_weddings (id) on delete cascade,
  message_id text not null,
  sent_by uuid references auth.users (id) on delete set null,
  sent_at timestamptz not null default now(),
  primary key (wedding_id, message_id)
);

alter table public.mail_sends enable row level security;
revoke all on public.mail_sends from anon, authenticated;
