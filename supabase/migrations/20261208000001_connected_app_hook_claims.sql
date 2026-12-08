-- Supabase Auth gives the custom access token hook an OAuth client's id
-- inside the claims (event.claims.client_id), not beside them. The hook in
-- 20261204000003_connected_apps.sql read it from the top of the event, so it
-- never matched: Claude's tokens kept the role `authenticated`, and the
-- connector, which accepts only `connected_app`, refused every one.

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
as $$
begin
  if event->'claims'->>'client_id' is null then
    return event;
  end if;
  return jsonb_set(event, '{claims,role}', '"connected_app"');
end;
$$;
