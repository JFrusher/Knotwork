# Knotwork

Wedding-planning suite. Next.js app in `suite/` (AGPL), zod data contract in `src/` (MIT, not yet published to npm).
Hosting: Vercel. Data/auth/realtime: Supabase. Errors: Sentry. Full human guide: `CONTRIBUTING.md`.

## Commands (run from repo root)

| Job | Command |
| --- | --- |
| Build contract (needed before anything in `suite/`) | `npm run build` |
| Typecheck contract / suite | `npm run typecheck` / `npm run typecheck -w suite` |
| Lint (oxlint, config `.oxlintrc.json`) | `npm run lint` |
| Test contract / suite | `npm test` / `npm run test -w suite` |
| Build suite | `npm run build -w suite` |
| E2E + axe (after suite build with `GROQ_API_KEY` set to anything) | `npm run e2e -w suite` |
| Four roles against a real local database (needs Docker) | `npm run e2e:roles -w suite` |
| Dev server | `npm run dev -w suite` |

Merge gate on `main`: `typecheck`, `test`, `build-suite`, `lint`. Run the relevant ones before saying done.
A fresh clone fails with `Can't resolve '@jfrusher/knotwork'` until `npm run build` has run at the root.

## Layout

- `src/` contract: zod schemas, file format, and the seating engine (`src/seating`, `@jfrusher/knotwork/seating`). Changes are additive only (optional fields; never rename/remove). `npm run verify` checks the published build.
- `suite/app/` routes and `api/`; `suite/apps/{seating,stationery,timeline,delegation}` tools; `suite/lib/` shared document, sync, accounts, newer tools; `suite/components/` shell and panels; `suite/e2e/` Playwright.
- `suite/lib/` never imports from `apps/` or `components/` (types are fine). Lint enforces it; don't add new disables.
- `supabase/migrations/` timestamped SQL, applied in filename order. Never edit an applied one. Every table gets RLS. Add only: the old app meets the new schema during a release and after a rollback, so never remove or rename (`suite/lib/migrations.additive.test.ts`).
- `docs/` specs and plans (`docs/design/specs/`), `docs/BUG-BACKLOG.md` (`/work-backlog`).

## Hard invariants (a PR breaking one is rejected)

1. A tool writes only its own slice of the wedding document; copy every other key untouched, including unknown ones.
2. One editor per fact. Others read it.
3. Fail loudly. Missing config refuses to start; a failed save says so. No silent fallbacks.
4. No guest data to advertising, analytics or error-reporting services (Sentry included).
5. Privacy Policy text matches the code; change both in the same PR.

Never paste real guest names, emails or dietary needs into code, fixtures, tests, issues or screenshots.
Passkey RP ID and auth origins live in Supabase settings, not in code.
Preview builds on Vercel lack some Production env vars; say so when a preview cannot prove a fix.

## Working rules

- Debug evidence-first: theory, proof (logs, git history, headers), then fix. Fix root causes, smallest diff.
- Bug fix ships with a test that failed before the fix. Test behaviour, not implementation.
- New UI reachable by keyboard gets a Playwright spec; every page/dialog must pass axe. A new front-page button must be added to the a11y spec's opacity wait.
- One change per PR. Branches `fix/`, `feat/`, `docs/`, `refactor/`. Commit messages say what changed for the user, in plain English (not `fix: null check`).
- PRs are drafts, with auto-merge on (needs non-draft; mark ready first). Label each `bug`, `enhancement` or `documentation`: release notes are grouped by label. Ask before pushing, or touching Vercel, Supabase or Sentry settings.
- `main` is staging; the live site is built from `production`, and `weekly.yml` releases `main` early on Monday UK. Don't open release PRs or merge into `production` unless Jacob asks for a release sooner ("Releasing" in `CONTRIBUTING.md`). One urgent fix goes through `Hotfix release`.
- Don't apply migrations by hand (Supabase MCP included): the `Database` workflow does it, and a hand-applied one stops the history matching `supabase/migrations/`. `.claude/settings.json` refuses `apply_migration`, `merge_branch` and the remote CLI commands; the rule still covers `execute_sql` and `psql`.
- Review: before marking a PR ready, a fresh agent that didn't write it (not a fork) reviews the diff for design, behaviour, complexity, tests, names, comments and docs. Fix real findings. Save `@coderabbitai review` for PRs over ~200 changed lines.
- When something breaks for users (outage, data lost or wrong, failed release, rollback), write it up in `docs/incidents/` in the fix PR (its own PR if there is none, or if it is a security hole not yet fixed live).
- When an agent gets the same thing wrong twice, turn it into a test or lint rule whose error says how to fix it.
- Tidy as you go, in a separate PR: if you change a `suite/lib` file that has a `no-restricted-imports` disable, move what it needs into `suite/lib` and drop the disable; if you add to a non-test file over 800 lines, split out the part you're working on.

## ECC plugin defaults overridden here

ECC is a plugin, not copied in. Where its rules differ, this file wins:

- Planner/TDD/80% coverage are not mandatory. Plan when a change is large or unclear; test per the rules above. No coverage gate exists.
- No Prettier. Formatting and lint are oxlint only.
- No repository pattern or `ApiResponse<T>` wrapper; follow the surrounding code.
- Use the existing `pino` logger, never `console.log`.

## Run these ECC workflows when the trigger happens

- New or changed file in `supabase/migrations/`: `/plan`, then the `database-reviewer` agent, then `/code-review`. Check RLS and `security definer` membership checks.
- Change under `suite/lib/accounts`, `suite/app/api`, auth, `proxy.ts` or Charis prompts: `security-reviewer` agent before the PR.
- Change under `src/` (contract): additive only; run `npm run verify` and `/code-review`.
- New page, dialog or front-page button: `e2e-runner` for a Playwright spec, and keep axe green.
- New feature, or a new slice, table or page: work through "A feature that is not a tool" in `docs/BUILDING-A-TOOL.md`. When `suite/lib/model/integration.test.ts` fails, decide the answer; do not just write a reason to get green.
- Entry appears under **Open** in `docs/BUG-BACKLOG.md`: `/work-backlog`.
