-- A claim is made before the email goes and marked sent once the provider
-- takes it. A claim not marked sent is one in flight, or one whose outcome
-- was lost (a timeout): neither is reported as sent, and neither is sent again.
alter table public.mail_sends add column sent boolean not null default false;
