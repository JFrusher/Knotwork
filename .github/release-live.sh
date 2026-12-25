#!/usr/bin/env bash
# Runs what a push to production would: a merge made with the workflow token starts no push workflows.
set -euo pipefail
merged="$1"

for workflow in database.yml release.yml; do
  latest() {
    gh run list --workflow "$workflow" --commit "$merged" --event workflow_dispatch \
      --limit 1 --json databaseId --jq '.[0].databaseId // empty'
  }
  before="$(latest)"
  gh workflow run "$workflow" --ref production
  run="$before"
  for _ in $(seq 30); do
    sleep 5
    run="$(latest)"
    [ "$run" != "$before" ] && break
  done
  [ "$run" != "$before" ] || { echo "$workflow did not start"; exit 1; }
  gh run watch "$run" --exit-status
done
