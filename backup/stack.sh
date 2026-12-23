#!/usr/bin/env bash
# A throwaway local Supabase with this checkout's migrations. Needs Docker.
#   source backup/stack.sh   # starts it, sets DB_URL and friends, stops it on exit
stack=$(mktemp -d)
cp -r "$(dirname "${BASH_SOURCE[0]}")/../supabase" "$stack/"
npx --yes supabase@3.8.0 init --force --workdir "$stack" > /dev/null
trap 'npx --yes supabase@3.8.0 stop --no-backup --workdir "$stack" > /dev/null' EXIT
npx --yes supabase@3.8.0 start --workdir "$stack" \
  -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,postgres-meta > /dev/null
eval "$(npx --yes supabase@3.8.0 status -o env --workdir "$stack")"
export DB_URL SUPABASE_URL=$API_URL SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY
