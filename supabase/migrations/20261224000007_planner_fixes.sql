-- Two quotes, or two invoices, of one planner never share a number.
create unique index if not exists planner_bills_number
  on public.planner_bills (owner, (content->>'kind'), (content->>'number'));

/**
 * Who said yes, by the name on their account, so no email address is shown.
 * Read when asked for, never copied, so it goes when the account or the
 * membership does. Null for an account with no name, as an email sign-up has none.
 */
create or replace function public.signoff_names(p_wedding_id uuid)
returns table (item text, name text)
language sql stable
security definer
set search_path = public
as $$
  select s.item, nullif(btrim(left(u.raw_user_meta_data->>'full_name', 200)), '')
    from public.wedding_signoffs s
    join public.wedding_members m on m.wedding_id = s.wedding_id and m.user_id = s.approved_by
    join auth.users u on u.id = s.approved_by
   where s.wedding_id = p_wedding_id and public.is_wedding_member(p_wedding_id)
$$;
revoke all on function public.signoff_names(uuid) from public, anon;
grant execute on function public.signoff_names(uuid) to authenticated;
