-- Charis's spend, one row per day, call and model: how many calls and how many
-- tokens, and nothing else. No account, no wedding, no words. Read to see how
-- close the day is to the provider's free allowance, which is per deployment.
-- Only the server reads or writes this (service role).
create table public.assistant_usage (
  day date not null,
  call text not null,
  model text not null,
  calls integer not null default 0,
  prompt_tokens bigint not null default 0,
  cached_tokens bigint not null default 0,
  completion_tokens bigint not null default 0,
  primary key (day, call, model)
);

alter table public.assistant_usage enable row level security;
revoke all on public.assistant_usage from anon, authenticated;

-- One call's spend added to today's row, in one statement so two answers at
-- once both count.
create or replace function public.record_assistant_usage(p_call text, p_model text, p_prompt bigint, p_cached bigint, p_completion bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.assistant_usage as u (day, call, model, calls, prompt_tokens, cached_tokens, completion_tokens)
  values ((now() at time zone 'utc')::date, p_call, p_model, 1, p_prompt, p_cached, p_completion)
  on conflict (day, call, model) do update set
    calls = u.calls + 1,
    prompt_tokens = u.prompt_tokens + excluded.prompt_tokens,
    cached_tokens = u.cached_tokens + excluded.cached_tokens,
    completion_tokens = u.completion_tokens + excluded.completion_tokens;
$$;

revoke all on function public.record_assistant_usage(text, text, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.record_assistant_usage(text, text, bigint, bigint, bigint) to service_role;
