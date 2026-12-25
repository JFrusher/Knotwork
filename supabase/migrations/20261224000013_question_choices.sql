-- A question can offer choices with prices; the couple's answer is then one of them.
alter table public.wedding_questions
  add column if not exists options jsonb check (jsonb_typeof(options) = 'array' and pg_column_size(options) < 2048);

grant insert (options) on public.wedding_questions to authenticated;

create or replace function public.answer_question(p_id uuid, p_answer text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.wedding_questions q
     set answer = p_answer, answered_at = now()
   where q.id = p_id
     and (q.options is null or exists (select 1 from jsonb_array_elements(q.options) o where o ->> 'label' = p_answer))
     and exists (select 1 from public.wedding_members m
                  where m.wedding_id = q.wedding_id and m.user_id = auth.uid() and m.role = 'partner');
  if not found then
    raise exception 'Only the couple can answer, and only with what is offered.';
  end if;
end
$$;
