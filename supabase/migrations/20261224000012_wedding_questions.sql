-- A planner's questions to the couple, and their answers. Kept apart from the
-- wedding document, like sign-off, so that only one of the couple can answer.
create table if not exists public.wedding_questions (
  id          uuid primary key default gen_random_uuid(),
  wedding_id  uuid not null references public.account_weddings (id) on delete cascade,
  question    text not null check (length(question) between 1 and 300),
  asked_at    timestamptz not null default now(),
  answer      text check (length(answer) <= 2000),
  answered_at timestamptz
);

create index if not exists wedding_questions_wedding on public.wedding_questions (wedding_id);

alter table public.wedding_questions enable row level security;

revoke all on public.wedding_questions from anon, authenticated;
grant select, delete on public.wedding_questions to authenticated;
grant insert (wedding_id, question) on public.wedding_questions to authenticated;

drop policy if exists "members see their wedding's questions" on public.wedding_questions;
create policy "members see their wedding's questions"
  on public.wedding_questions for select
  using (public.is_wedding_member(wedding_id));

drop policy if exists "the planner asks" on public.wedding_questions;
create policy "the planner asks"
  on public.wedding_questions for insert
  with check (exists (select 1 from public.wedding_members m
                       where m.wedding_id = wedding_questions.wedding_id and m.user_id = auth.uid() and m.role in ('planner', 'assistant')));

drop policy if exists "the planner takes a question back" on public.wedding_questions;
create policy "the planner takes a question back"
  on public.wedding_questions for delete
  using (exists (select 1 from public.wedding_members m
                  where m.wedding_id = wedding_questions.wedding_id and m.user_id = auth.uid() and m.role in ('planner', 'assistant')));

/** One of the couple answers, or changes their answer. */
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
     and exists (select 1 from public.wedding_members m
                  where m.wedding_id = q.wedding_id and m.user_id = auth.uid() and m.role = 'partner');
  if not found then
    raise exception 'Only the couple can answer.';
  end if;
end
$$;
revoke all on function public.answer_question(uuid, text) from public, anon;
grant execute on function public.answer_question(uuid, text) to authenticated;
