#!/usr/bin/env bash
# Restore an export into a throwaway Supabase. A backup that fails this is not one.
set -euo pipefail
source "$(dirname "$0")/stack.sh"
"$(dirname "$0")/restore.sh" "$1"
