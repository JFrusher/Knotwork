#!/usr/bin/env bash
# Made-up data out of one throwaway Supabase and into another.
set -euo pipefail
here=$(dirname "$0")

# Cleanup takes the old copy, and only the old copy.
tags=$(jq -n --arg new "backup-$(date -u +%Y-%m-%d-%H%M)" '[{tagName:$new},{tagName:"backup-2020-01-01-0241"},{tagName:"v1.0.0"}]')
[ "$(jq -r -f "$here/expired.jq" <<< "$tags")" = backup-2020-01-01-0241 ]

# The kind of key a current age-keygen makes must encrypt and open.
key=$(mktemp -u)
age-keygen -pq -o "$key" 2> /dev/null
[ "$(echo made-up | age -r "$(age-keygen -y "$key")" | age -d -i "$key")" = made-up ]
rm "$key"

# Only the @ inside a password changes.
for url in 'postgresql://u.ref:a@b@c@host:5432/postgres postgresql://u.ref:a%40b%40c@host:5432/postgres' \
  'postgresql://u:plain%40@host/postgres?x=a@b postgresql://u:plain%40@host/postgres?x=a@b'; do
  read -r DB_URL want <<< "$url"
  source "$here/db-url.sh"
  [ "$DB_URL" = "$want" ]
done

export_dir=$(mktemp -d)
(
  source "$here/stack.sh"
  auth=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY")
  user=$(curl -sSf "${auth[@]}" -H 'content-type: application/json' "$SUPABASE_URL/auth/v1/admin/users" \
    -d '{"email":"couple@example.test","password":"made-up-password-1","email_confirm":true}' | jq -r .id)
  wedding=11111111-1111-1111-1111-111111111111
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 <<SQL
insert into account_weddings (id) values ('$wedding');
insert into wedding_members (wedding_id, user_id) values ('$wedding', '$user');
insert into wedding_documents (wedding_id, document) values ('$wedding', '{"note":"Zoë\ttabs\\\\and \\\\. dots"}');
SQL
  head -c 4000 /dev/urandom | curl -sSf -o /dev/null "${auth[@]}" -H 'content-type: font/woff2' \
    --data-binary @- "$SUPABASE_URL/storage/v1/object/wedding-assets/$wedding/a%20font"
  head -c 4000 /dev/urandom | curl -sSf -o /dev/null "${auth[@]}" -H 'content-type: application/pdf' \
    --data-binary @- "$SUPABASE_URL/storage/v1/object/planner-files/$user/$wedding/a%20contract.pdf"
  head -c 4000 /dev/urandom | curl -sSf -o /dev/null "${auth[@]}" -H 'content-type: application/pdf' \
    --data-binary @- "$SUPABASE_URL/storage/v1/object/wedding-files/$wedding/a%20mood%20board.pdf"
  # A password with an @ in it, written as it is: the Supabase CLI reads that, psql does not.
  psql "${DB_URL/postgres:/supabase_admin:}" -q -v ON_ERROR_STOP=1 -c "alter user postgres password 'made@up@password'"
  DB_URL=${DB_URL/:postgres@/:made@up@password@} "$here/export.sh" "$export_dir"
)
"$here/drill.sh" "$export_dir"
echo "selftest passed"
