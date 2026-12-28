## What changed for the user?
<!-- Describe the behaviour change in plain English. -->

Linked issue: #<!-- Required for bug fixes and features -->

## What could break, and how would you notice?
<!-- The likeliest way this goes wrong for users, and what would show it: a test, a Sentry error, a failed job. -->

## Architectural invariants check
Confirm that this PR respects Knotwork's core rules:
- [ ] **Slice isolation:** Any modified tool writes only its own slice of the wedding document and preserves unknown keys untouched.
- [ ] **One editor per fact:** No duplicated state or secondary editors introduced.
- [ ] **Fail loudly:** Missing config or failed saves surface errors explicitly (no silent fallbacks).
- [ ] **Privacy:** No guest data sent to external analytics/error services; Privacy Policy updated if data handling changed.
- [ ] **Joined up:** a new feature has been through "A feature that is not a tool" in `docs/BUILDING-A-TOOL.md`.
- [ ] **Changelog:** a change couples would notice has a line in `CHANGELOG.md` and a version bump in `suite/package.json`.

## Verification
Paste the output or confirm you ran the local checks from `CONTRIBUTING.md`:
- [ ] `npm run build` (root contract package)
- [ ] `npm run typecheck && npm run typecheck -w suite`
- [ ] `npm test && npm run test -w suite`
- [ ] `GROQ_API_KEY=e2e npm run build -w suite && npm run e2e -w suite` (if UI/routes changed)

<!-- For bug fixes: briefly describe the test you added that failed before your fix. -->