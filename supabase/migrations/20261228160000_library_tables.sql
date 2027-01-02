-- The library keeps how tables are laid too: what goes at each place and in the
-- middle, without which tables, which the application strips before it is saved.
--
-- Widened in place, as the bar settings were: every saved item is one of the
-- kinds already allowed, and dropping by name lets the migration run twice.
alter table public.library_items drop constraint if exists library_items_kind_check;
alter table public.library_items
  add constraint library_items_kind_check
  check (kind in ('cards', 'day', 'room', 'checklist', 'processional', 'boxes', 'bar', 'tables'));
