#!/usr/bin/env bash
# Load an exported folder into a project that has the migrations and no data,
# then prove every row and file arrived. The nightly drill runs this too.
set -euo pipefail
in=${1:?usage: restore.sh FOLDER}
: "${DB_URL:?}" "${SUPABASE_URL:?}" "${SUPABASE_SERVICE_ROLE_KEY:?}"
source "$(dirname "$0")/db-url.sh"
auth=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY")

# terse: a failed load must not print a row of someone's data into a log.
psql "$DB_URL" -q -o /dev/null -v ON_ERROR_STOP=1 -v VERBOSITY=terse --single-transaction -f "$in/data.sql"

# "table rows" for every table in the export.
expected=$(awk '/^COPY /{t=$2; n=0; next} t && $0=="\\."{print t, n; t=""; next} t{n++}' "$in/data.sql")
for table in '"auth"."users"' '"public"."wedding_documents"'; do
  grep -qF "$table " <<< "$expected" || { echo "The export has no $table"; exit 1; }
done
while read -r table rows; do
  got=$(psql "$DB_URL" -At -v ON_ERROR_STOP=1 -c "select count(*) from $table")
  [ "$got" = "$rows" ] || { echo "$table: exported $rows rows, restored $got"; exit 1; }
done <<< "$expected"

back=$(mktemp)
trap 'rm -f "$back"' EXIT
n=0
while IFS= read -r file; do
  n=$((n + 1))
  path=$(jq -r '.name | split("/") | map(@uri) | join("/")' <<< "$file")
  # Copies made before there was a second bucket name none.
  url="$SUPABASE_URL/storage/v1/object/$(jq -r '.bucket // "wedding-assets"' <<< "$file")/$path"
  curl -sSf -o /dev/null "${auth[@]}" -H "content-type: $(jq -r .type <<< "$file")" --data-binary "@$in/files/$n" "$url"
  curl -sSf -o "$back" "${auth[@]}" "$url"
  cmp "$back" "$in/files/$n"
done < "$in/files.jsonl"
echo "Restored and checked $(wc -l <<< "$expected") tables and $n files"
