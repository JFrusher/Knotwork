# Contributing to Knotwork

Thank you for thinking about it. Knotwork is used by real couples planning
real weddings, so a fix here can save someone a bad evening with a
spreadsheet. Bug reports, fixes, documentation and whole new tools are all
welcome.

**The one rule that matters most:** never paste a real guest list, real names,
emails or dietary requirements into an issue, a pull request, a test fixture
or a screenshot. Use the guided tour's example wedding, or invent people.

---

## Ways to help

| You have… | Do this |
| --- | --- |
| Ten minutes | Try the [hosted app](https://knotwork.frusher.co.uk), and open an issue for anything confusing. Confusion is a bug. |
| An hour | Pick an issue labelled `good first issue`, or fix a doc that was wrong for you. |
| A weekend | Take a tool proposal from [ROADMAP.md](ROADMAP.md). |
| A job nothing does | Build a tool. Read [docs/BUILDING-A-TOOL.md](docs/BUILDING-A-TOOL.md) first. |

---

## Reporting a bug

**New issue** offers a form for a bug, a form for an idea, and links for a
security report or a question by email. Open the bug form with:

1. **What you did.** The steps, starting from which page.
2. **What happened.** Include the exact error text if there was one.
3. **What you expected.**
4. **Where.** The hosted site or your own copy, and your browser.
5. **A screenshot** if it is visual, with names blurred.

"Not sure how to reproduce it; it happened while I was moving tables" is still
a useful report. Leave the rest blank if you don't know it.

**Security problems** (one account reading another's wedding, a guest link
revealing more than one seat, anything touching row-level security): do not
open a public issue. Use GitHub's **Report a vulnerability** button on the
Security tab (also linked from **New issue**), so it can be fixed before it
is public.

## Suggesting a feature

Open an issue with the idea form, starting from the job, not the solution:
"I needed to know who was bringing the cake stand" beats "add a cake stand
field". Then:

- Check [ROADMAP.md](ROADMAP.md). It may already be planned, or explicitly
  ruled out with a reason.
- Check `docs/design/specs/`. Design decisions are written down there
  rather than living in anyone's head.
- If it could be a whole tool, [docs/BUILDING-A-TOOL.md](docs/BUILDING-A-TOOL.md)
  has five questions to answer first. Most ideas turn out to be a feature of
  an existing tool, and that is a good outcome.

Some things are ruled out on purpose and will be closed with a pointer to the
reason. These include a paid tier of any kind, and an admin panel that can
browse weddings.

---

## Local setup

### Prerequisites

- **Node.js 20 or newer.** CI runs Node 22, so that is the safest choice.
- **npm 10 or newer.**
- Nothing else for local development: no database, no account, no Docker.

Or install nothing: on GitHub choose **Code → Codespaces → Create codespace**,
which sets all of this up and starts the app in your browser.

### Install and run

```sh
git clone https://github.com/JFrusher/Knotwork.git Knotwork
cd Knotwork

npm ci                 # installs the root package and the suite workspace
npm run build          # builds the contract package into dist/
npm run dev -w suite   # http://localhost:3000
```

**Do not skip `npm run build`.** The suite depends on the contract package via
`"@jfrusher/knotwork": "file:.."`, which resolves to the root `dist/`. A
fresh clone has no `dist/`, and the install succeeds anyway. The failure
turns up later as:

```
Module not found: Can't resolve '@jfrusher/knotwork'
```

If you see that, run `npm run build` at the root and try again.

To work on accounts, sync or guest links you need a Supabase project. See
[docs/SELF-HOSTING.md](docs/SELF-HOSTING.md).

### Trying it as couple, planner, venue and supplier at once

With [Docker](https://docs.docker.com/get-docker/) running:

```sh
npm ci
npx playwright install chromium   # once
npm run roles -w suite
```

Four browser windows open on one made-up wedding, each signed in as someone
else, against a throwaway database on your own machine. The first run downloads
the database and takes a while. Closing all four, or Ctrl+C, throws the data
away. Windows, not tabs: tabs share one sign-in.

`npm run e2e:roles -w suite` checks the same four on a database of the same
kind, without windows: what one of them sends, the others get, and nobody else
does. It runs on every pull request. A test there is named for the promise it
holds. One marked `test.fail` is a promise Knotwork does not keep yet: the run
stays green, and goes red once it is kept, so the fix changes it to `test`.

### Where things live

```text
src/                     the data contract and the seating engine (MIT)
suite/                   the Next.js application (AGPL-3.0-or-later)
  apps/                  seating, stationery, timeline, delegation
  lib/                   the shared document, sync, accounts, and newer tools
  components/            the shell, and the newer tools' panels
  app/                   routes and API
  e2e/                   Playwright specs, run against a production build
supabase/migrations/     database migrations, applied in filename order
docs/                    self-hosting, building a tool, specs and plans
```

---

## The rules every change keeps

These are why the tools never disagree. A PR that breaks one will be asked to
change, however good the rest is.

1. **A tool writes only its own slice** of the wedding document, and copies
   every other key untouched, including keys it does not recognise.
2. **One editor per fact.** A guest's name is corrected in one place, and
   everything else reads it.
3. **Fail loudly.** A missing configuration refuses to start, and a save that
   failed says so. Nothing silently falls back.
4. **No guest data to advertising, analytics or error-reporting services.** Account sync may send it only to the configured storage backend described in the Privacy Policy.
5. **Privacy text matches the code.** If you change what the app collects or
   sends, change the Privacy Policy in the same PR.
6. **Shared code does not depend on tools.** `suite/lib/` never imports from
   `apps/` or `components/` (types are fine). Lint stops new ones. The disabled
   lines are from before the rule: move the code into `lib/` when you touch it, in its own PR.

---

## Checks to run before a pull request

These checks cover the validations CI runs (`.github/workflows/ci.yml`). Build the contract
package first; everything else needs it.

| Check | Command |
| --- | --- |
| Build the contract package | `npm run build` |
| Typecheck the contract | `npm run typecheck` |
| Typecheck the suite | `npm run typecheck -w suite` |
| Test the contract | `npm test` |
| Test the suite | `npm run test -w suite` |
| Build the suite | `npm run build -w suite` |
| End-to-end, with axe | `npm run e2e -w suite` (after a suite build made with `GROQ_API_KEY` set to any value; needs Playwright's Chromium) |
| Dependency audit | `npm audit --audit-level=high` |

If `tsc` in the suite reports `Cannot find name 'LayoutProps'`, it is not a
real error. Next generates that type into `.next/types` during a build. Run
`npm run build -w suite` once and check again.

---

## Showing a new feature to a few people first

For a big or risky feature only: each switch is extra code to delete later.

1. Add the name to `Switch` in `suite/lib/switches.ts`.
2. In the Vercel dashboard (project, Flags) create a boolean flag of the same name, off by default, **before** the code is merged: a missing flag is an error.
3. Ask `switchedOn(name, user)` on the server and keep the old behaviour for `false`.
4. Turn it on in the dashboard for chosen emails (`user.email`, in lower case), then for everyone.
5. Once everyone has had it for a while, delete the switch from the code and the dashboard.

Switching off hides a feature. It does not undo what people saved with it, or a database change. Away from Vercel every switch is off unless `SWITCHES_ON` names it (comma separated).

---

## Before you write code

- **Comment on the issue first.** Do not open unrequested PRs for open issues. Leave a short comment explaining which files/slices you plan to touch and how you will verify the fix, and wait for a maintainer to assign the issue to you. Unassigned drive-by PRs may be closed without review.
- **No unverified AI dumps.** You are welcome to use AI tools as an editor, but you must personally read, run, and verify every line of your diff against the five architectural rules below.

## Pull requests

1. **One change per PR.** A bug fix, or a feature, not both.
2. **Branch names** say what kind of work it is: `fix/…`, `feat/…`, `docs/…`,
   `refactor/…`.
3. **Commit messages** say what changed for the person using it, in plain
   English: "Clocks nobody set stay unset, everywhere", not "fix: null check".
4. **Test the behaviour, not the implementation.** A bug fix comes with a test
   that failed before the fix. New UI gets a Playwright spec if it can be
   reached from the keyboard.
5. **Accessibility is checked.** The e2e run includes axe on every page, so a
   new page or dialog must pass it.
6. **Open against `main`** and describe what a user would notice. Screenshots
   help, with made-up names.
7. **Version and changelog.** A change a couple would notice adds one line
   under "Unreleased" in `CHANGELOG.md`, and bumps `suite/package.json` in the
   same PR: patch for a fix, minor for something new. Docs, tests and
   refactors need neither.
8. **CI must be green.** If a failure looks unrelated, say so in the PR rather
   than re-running until it passes.

### Releasing

Merging to `main` does not change the live site at once. The live site is
built from the `production` branch, and the `Weekly release` workflow merges
`main` into it early on Monday UK time, so **anything on `main` goes live on
Monday**. GitHub often starts it hours late.

It releases only if `typecheck`, `lint`, `test`, `build-suite` and the staging
database migration passed on that commit, and Vercel built it. Then it applies
the migrations to the live database, merges, waits for the live site to serve
the new commit and tags `v<version>`. A failure at any step fails the run and opens an
issue assigned to the maintainer. If it failed after changing the live database,
fix the cause and release `main` again before running any hotfix.

At 1am, every day but Monday, `Dependency updates` merges Dependabot's grouped minor and patch npm
update if every check on it is green, so it goes out with the next release. A
security update that cannot wait goes through `Hotfix release`.
Major versions and action updates are merged by hand.

- **Everything on `main` now:** run `Weekly release` from the Actions tab. After
  a failed Monday release nothing goes out until you do, or until next Monday.
- **After every release** `Release` changes a test account's made-up wedding on
  the live site and checks the change was saved. It needs the
  `LIVE_CHECK_EMAIL` and `LIVE_CHECK_PASSWORD` repository secrets. If it fails,
  the release is already live: re-run the failed job once, and if it fails
  again treat it as a bad release.
- **One urgent fix, without the rest of `main`:** merge it into `main` as
  usual, then run `Hotfix release` from the Actions tab (a phone browser works)
  with its PR number (the fix must be squash-merged). It copies that one commit
  onto `production`, runs CI there, merges, applies migrations (after the merge,
  unlike a weekly release) and checks the live site. It keeps the live version
  number and changelog, so no tag is made. It stops if the fix clashes with what
  is live, or if its migration would jump one still waiting on `main`: release
  `main` instead. Should a later weekly release report a conflict, merge
  `production` into `main` through a PR. It opens its pull request with the
  `HOTFIX_TOKEN` secret, a fine-grained token for this repository with
  **Pull requests: read and write** only: replace it before it expires.
- **To check `Hotfix release` still works,** merge a one-line change to this
  guide into `main` and run it with that PR's number: only that line should
  reach `production`.
- **Hold releases back:** disable `Weekly release` in the Actions tab.
- **A bad release:** roll back in Vercel, disable the workflow, then revert on
  `main`.

Write changelog lines under a version heading in the PR that bumps the version.

Vercel deploys only `main`, `production` and branches named `preview/…`. Name
a branch that way when you need to see it before it merges.

### Changing the database

Add a new, timestamped file to `supabase/migrations/`. Never edit one that
has already been applied. Every table gets row-level security, and a change to
a `security definer` function needs a test. Read the
[database review](docs/design/specs/2026-09-29-database-review.md) first.
Supabase's Security Advisor suggests "fixes" that would lock every couple out
of their own wedding.

Do not apply migrations by hand. The `Database` workflow applies them to the
staging database on a merge to `main`, and to the live one on a release, before
the new code goes out. Nothing else may apply them: in the live Supabase
project's GitHub integration, **Deploy to production** stays off
([why](docs/incidents/2027-01-02-live-database-changed-before-release.md)).
The old app meets the new schema,
so add to it; never rename or remove. A test fails a new migration that
does; once the old app no longer uses what goes, say so in the file with
`-- old-app-safe: <reason>`. A new file must sort after the
newest one on `main`, or `db push` refuses it: rename it if another merged first.

### Changing the contract package

`src/` is the package `@jfrusher/knotwork`. It is not on npm yet, but it is
meant for other tools to depend on. Changes must be additive: a new optional
field, never a renamed or removed one. `npm run verify` checks that the
published build still imports cleanly.

To publish it, raise `version` in the root `package.json`, merge, and run the
`Publish contract` workflow. npm signs where each release was built from, and
`sbom.cdx.json` inside the package lists what it is made of. Anyone can check
the signature with `npm audit signatures`.

Once only, before the first run: publish the package by hand from a laptop
(`npm publish --workspaces=false --access public`; that one is unsigned), then
on npmjs.com open the package's settings and add a GitHub Actions trusted
publisher for `JFrusher/Knotwork`, workflow `publish-contract.yml`, with direct
`npm publish` allowed.

---

## Code of conduct

Be kind, be patient, and assume good faith. Many people here are planning
their own wedding and are already stressed. Harassment or personal attacks
of any kind will get you removed from the project. The full text is in
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Licence

By contributing, you agree that your contribution is licensed under the
licence of the part you changed: **AGPL-3.0-or-later** for `suite/`, and
**MIT** for the contract package at the root. See [LICENSE](LICENSE).
