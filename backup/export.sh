#!/usr/bin/env bash
# Copy the data and uploaded files of one Supabase project into an empty folder.
# Schema is not copied: it is supabase/migrations/.
set -euo pipefail
out=${1:?usage: export.sh FOLDER}
: "${DB_URL:?}" "${SUPABASE_URL:?}" "${SUPABASE_SERVICE_ROLE_KEY:?}"
source "$(dirname "$0")/db-url.sh"
mkdir -p "$out/files"

# Left out: sign-in sessions, one-time codes and IP logs. Nobody needs them back.
skip=$(printf 'auth.%s,' audit_log_entries sessions refresh_tokens flow_state one_time_tokens \
  mfa_amr_claims mfa_challenges webauthn_challenges oauth_authorizations oauth_client_states saml_relay_states)
npx --yes supabase@3.8.0 db dump --remote="$DB_URL" --data-only --use-copy \
  --schema public,auth -x "${skip%,}" -f "$out/data.sql"

query() { psql "$DB_URL" -At -v ON_ERROR_STOP=1 -c "$1"; }
# Anything new that this script would leave behind stops the backup.
tables=$(query "select string_agg(distinct schemaname, ' ') from pg_tables where schemaname not in
  ('pg_catalog','information_schema','public','auth','storage','realtime','_realtime','vault','supabase_migrations','supabase_functions')")
[ -z "$tables" ] || { echo "Tables in schemas this backup does not copy: $tables"; exit 1; }
other=$(query "select count(*) from storage.objects where bucket_id not in ('wedding-assets','planner-files','wedding-files')")
[ "$other" = 0 ] || { echo "$other files are in a bucket this backup does not copy"; exit 1; }

query "select json_build_object('bucket', bucket_id, 'name', name, 'type', metadata->>'mimetype')
       from storage.objects order by bucket_id, name" > "$out/files.jsonl"
n=0
while IFS= read -r file; do
  n=$((n + 1))
  path=$(jq -r '.name | split("/") | map(@uri) | join("/")' <<< "$file")
  curl -sSf -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
    -o "$out/files/$n" "$SUPABASE_URL/storage/v1/object/$(jq -r .bucket <<< "$file")/$path"
done < "$out/files.jsonl"
echo "Exported $n files and $(wc -c < "$out/data.sql") bytes of data"
