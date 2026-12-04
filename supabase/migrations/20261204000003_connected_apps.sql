-- Apps a person connects through the OAuth server (Claude, by the Knotwork
-- connector) get no direct way into the database.
--
-- Their access token is an ordinary Supabase JWT, and with role
-- `authenticated` it could call every function the person can:
-- publish_share, create_invite, delete_my_account. This hook gives any token
-- issued to an OAuth client the role `connected_app` instead, which holds no
-- privileges at all. Such an app reaches a wedding only through the
-- connector, which checks the token and allows reading, editing and
-- drafting into To send — never sending.
--
-- Switch it on in the dashboard: Authentication > Hooks > Customize Access
-- Token > public.custom_access_token_hook. The connector refuses any token
-- without this role, so it cannot be forgotten silently.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'connected_app') then
    create role connected_app nologin noinherit;
  end if;
end
$$;
-- PostgREST switches into the token's role, so the API's login role must be able to.
grant connected_app to authenticator;

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
as $$
begin
  if event->>'client_id' is null then
    return event;
  end if;
  return jsonb_set(event, '{claims,role}', '"connected_app"');
end;
$$;

grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
