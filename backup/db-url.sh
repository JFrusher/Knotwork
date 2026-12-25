# psql cuts a password at its first @, which the Supabase CLI does not, so one
# pasted as it is exports the data and then fails. Write those @ as %40.
#   source backup/db-url.sh   # rewrites DB_URL in place
# Separate -e's: BSD sed (macOS) reads ';' as part of a label.
DB_URL=$(sed -E -e ':a' -e 's#^([^:]+://[^:/]+:[^/]*)@([^/]*@)#\1%40\2#' -e 'ta' <<< "$DB_URL")
# The rewritten string no longer matches the secret, so Actions would not mask it.
if [ -n "${GITHUB_ACTIONS:-}" ]; then echo "::add-mask::$DB_URL"; fi
