-- A file in the wedding-assets bucket (a font or a piece of artwork) is capped at 10 MiB: any member can upload to it, and it had no limit.
update storage.buckets set file_size_limit = 10485760 where id = 'wedding-assets';

-- Pin the search path of the three functions Supabase's linter flagged as mutable. Each uses only built-ins, so an empty path changes nothing.
alter function public.helper_link_date(text) set search_path = '';
alter function public.helper_links_end(date) set search_path = '';
alter function public.custom_access_token_hook(jsonb) set search_path = '';
