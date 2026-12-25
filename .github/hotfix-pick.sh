#!/usr/bin/env bash
# Puts one commit from main on top of the checked-out live code.
set -euo pipefail
sha="$1"

git merge-base --is-ancestor "$sha" origin/main || { echo "$sha is not on main"; exit 1; }
if git merge-base --is-ancestor "$sha" HEAD; then echo "$sha is already live"; exit 1; fi

# A database change that jumps an earlier unreleased one would stop the next release applying it.
for new in $(git diff --diff-filter=A --name-only "$sha^" "$sha" -- supabase/migrations); do
  for waiting in $(git diff --diff-filter=A --name-only HEAD "$sha^" -- supabase/migrations); do
    [[ "$waiting" > "$new" ]] || { echo "$waiting is not live yet and must run before $new. Release main instead."; exit 1; }
  done
done

git cherry-pick --no-commit "$sha" || true
# The version and changelog belong to main's next release. Keep live's, unless the fix changes a dependency.
git checkout HEAD -- CHANGELOG.md
if ! git show "$sha" -U0 -- '*package.json' package-lock.json | grep -E '^[+-] ' | grep -qv '"version":'; then
  git checkout HEAD -- package-lock.json suite/package.json
fi
clashes="$(git diff --name-only --diff-filter=U)"
[ -z "$clashes" ] || { echo "The fix clashes with what is live: $clashes"; exit 1; }
# Nothing left to add: an earlier run already put it live, so there is only the release to finish.
if git diff --cached --quiet; then echo "Already in the live code"; exit 0; fi
git commit -C "$sha"
