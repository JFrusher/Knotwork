# RSVP overhaul: phased implementation plan (2026-12-21)

Spec: `/mnt/project-files/specs/rsvp-link.md` (draft 5). This plan only orders the work.

## Ground rules

- Integration branch `rsvp-overhaul` from `main`. Each phase is one branch `feat/rsvp-<name>` and one draft PR **into `rsvp-overhaul`**. Final PR to `main` only when Jacob says ready, no auto-merge on it.
- Merge `main` into `rsvp-overhaul` at the start of every phase (merge, not rebase).
- Each phase: failing test first, `npm run typecheck`, `npm run lint`, `npm test`, suite tests, `npm run build -w suite` green before the PR. `/code-review` under about 200 lines, `@coderabbitai review` only for large ones.
- Reuse, do not invent: `lib/helpers` (links, schemas, store), `lib/share/crypto`, `lib/server/check`, `lib/server/rateLimit`, `lib/guests/edit`, Seating's add-guest and assign commands, `lib/testing/database` (PGlite runs every migration).
- No guest data in logs, Sentry or fixtures. Fake names only.
- Nothing applied to production Supabase before the final merge. Ask before any push, Supabase or Vercel change.
- Each phase ends with a short note in `docs/` and the spec checked off here.

## Phases

### P0. Branch and scaffolding (tiny)
Create `rsvp-overhaul`. Add `docs/design/specs/2026-12-21-rsvp-link.md` (the spec, copied in) and this plan. Done when the branch exists and CI runs on it.

### P1. Database and API
- Migration `supabase/migrations/2026122100000X_rsvp.sql`: `rsvp_links` (many per wedding, pk `(wedding_id, link_id)`), `rsvp_responses`, RLS on both, functions `publish_rsvp_link`, `take_down_rsvp_link`, `read_rsvp_link`, `submit_rsvp`, `read_rsvp_responses`, `mark_rsvp_applied`, `sweep_rsvp`, expiry reusing the helper-links end rule. Caps: 20 links, 1,500 unapplied answers, size per answer.
- `lib/rsvp/schemas.ts`, `store.ts`, `supabaseStore.ts`. Routes `app/api/rsvp` (members) and `app/api/rsvp/[token]` (guests, GET and POST, rate limited). Add the sweep to the daily cron.
- Tests (PGlite): member publishes, outsider refused, anon reads ciphertext only, submit upserts one row per `response_key`, deadline and expiry refused by the server, caps hold, sweep deletes expired, RLS blocks cross-wedding reads.
- Gates: `/plan`, `database-reviewer`, `security-reviewer`, `/code-review`.
- Done: migration tests green; nothing applied to prod.

### P2. Contract and settings model
- Additive `rsvp` slice in `src/` (links, events, questions, plus-one rules, deadline, apply mode). `npm run verify`, `/code-review`. Round-trip and preservation tests: unknown keys survive.
- Additive guest fields in `lib/model/types.ts` and `slices.ts`: `rsvpAt`, `rsvpAnswers`, `rsvpEvents`, `invitedTo`, `plusOneAllowed`, `partyName`. Defaults so old guests are unchanged.
- Done: old documents load untouched; new fields round-trip.

### P3. Link settings UI
Panel in Guests: create links (scope, mode, preset, deadline, close or late tag), copy, QR, take down, "not in the live link yet" count. Sealed snapshot builder and republish like the guest link. Playwright spec, axe clean, tip card entry.

### P4. Guest form (shared link)
`app/rsvp/[token]`: intro, name search, household, per-person answer, "can't say yet", diet, main course, message, plus-one slot, review, success page with answers and `.ics`. Seal in the browser. Draft saved locally, loud retry. Mobile first. Playwright spec, axe.
Privacy Policy text and `legal.test.ts` land **in this PR** (first PR that collects answers).

### P5. Inbox and apply
Fetch, decrypt, validate, apply through Seating's own commands. Inherit rules (plus-one takes host's side, group, subgroup; child tag; household can upgrade to a family). Apply modes, undo, history, superseded answers, unmatched list, host-declined flag, late tag. Badge on Guests and Overview, Charis nudge. Tests for idempotence, unknown keys preserved, couple edit beats older answer.

### P6. Guests page grows
Columns and filters for group, subgroup, family, party name, link. Households view. Progress by group. Bulk assign and inline group creation through Seating's commands. Reminder text per household with copy and `wa.me`.

### P7. Events
Event definitions, invited-to grid, per-event answers, derived overall status, inbox counts per event.

### P8. Custom questions and self-identification
Up to 10 questions, scopes, types, required, one-level show-if. "How do you know us?" mapping choices to side, group, subgroup or tag (only existing groups, only for ungrouped guests).

### P9. Personal and group-scoped links
Personal household links (`#h=`), "hide other guests' names" switch, scoped links with presets, strangers inherit the preset.

### P10. Family cases and hardening
Step-family answering household, adults-only, lap children, second group as tag. Full edge-case test pass from the spec, load check of caps, security review of every route, e2e on the preview, spec checkbox review.

### P11. Release to main
Merge `main` in, full CI, final `/code-review`, Jacob walks the preview, changelog and minor version bump, apply migrations to production (with Jacob's yes), publish the contract, then the final PR.

## Order and dependencies
P0 then P1 then P2 can run in parallel with P1 once P1's schema is fixed. P3 needs P1 and P2. P4 needs P3. P5 needs P4. P6 to P9 each need P5 and are independent of each other. P10 after all. P11 last.

## Risks
- Long branch drift: merge `main` every phase.
- Migration on shared database: nothing to prod early.
- Seating owns groups: all group writes go through its commands.
- Sealed answers mean the server cannot validate content: validate on both browser sides.
- Previews lack production env vars: say so when a preview cannot prove something.
