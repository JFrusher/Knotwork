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

# The version and changelog belong to main's next release: live keeps its own.
version_from() {
  REF="$1" node -e '
    const fs = require("fs"), { execFileSync } = require("child_process")
    const entries = { "suite/package.json": (json) => json, "package-lock.json": (json) => json.packages.suite }
    for (const [file, entry] of Object.entries(entries)) {
      const now = JSON.parse(fs.readFileSync(file))
      const then = JSON.parse(execFileSync("git", ["show", `${process.env.REF}:${file}`], { maxBuffer: 1e8 }))
      entry(now).version = entry(then).version
      fs.writeFileSync(file, JSON.stringify(now, null, 2) + "\n")
    }'
  git add suite/package.json package-lock.json
}

# Start from the version the fix was written against, so its version lines cannot clash.
version_from "$sha^"
# Only a clash may stop the pick half way: it is reported below.
git cherry-pick --no-commit "$sha" || [ -n "$(git diff --name-only --diff-filter=U)" ]
git checkout HEAD -- CHANGELOG.md
clashes="$(git diff --name-only --diff-filter=U)"
[ -z "$clashes" ] || { echo "The fix clashes with what is live: $clashes"; exit 1; }
version_from HEAD
# Nothing left to add: an earlier run already put it live, so there is only the release to finish.
if git diff --cached --quiet; then echo "Already in the live code"; exit 0; fi
git commit -C "$sha"
