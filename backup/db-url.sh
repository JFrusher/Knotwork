# psql cuts a password at its first @, which the Supabase CLI does not, so one
# pasted as it is exports the data and then fails. Write those @ as %40.
#   source backup/db-url.sh   # rewrites DB_URL in place
DB_URL=$(sed -E ':a; s#^([^:]+://[^:/]+:[^/]*)@([^/]*@)#\1%40\2#; ta' <<< "$DB_URL")
