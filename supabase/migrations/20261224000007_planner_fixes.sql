-- Two quotes, or two invoices, of one planner never share a number.
create unique index if not exists planner_bills_number
  on public.planner_bills (owner, (content->>'kind'), (content->>'number'));

-- Who said yes, by the name on their account, so no email address is shown.
alter table public.wedding_signoffs add column if not exists approved_name text;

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
     set approved_at = now(), approved_by = auth.uid(), approved_of = p_of,
         -- Null for an account with no name, as an email sign-up has none.
         approved_name = (select left(raw_user_meta_data->>'full_name', 200) from auth.users where id = auth.uid())
   where wedding_id = p_wedding_id and item = p_item;
  if not found then
    raise exception 'Nobody has asked for a yes to that.';
  end if;
end
$$;
revoke all on function public.approve_signoff(uuid, text, text) from public, anon;
grant execute on function public.approve_signoff(uuid, text, text) to authenticated;
