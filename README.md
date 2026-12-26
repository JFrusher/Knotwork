<!-- landing:start -->
<p align="center"><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/1-table.svg" alt="Knotwork. Plan the whole wedding once. Every name lands on every table. Open Knotwork. A place setting with a name card for Priya at table 4 and a menu for Robin and Sasha."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/2-spreadsheet.svg" alt="Seating plans weren't meant for spreadsheets. Knotwork started because doing a seating plan in Excel was painful and I couldn't visualise it. See the room. Drag people in. Keep the right people apart."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/3-one-change.svg" alt="Move it once. Everything follows. Change a seat and the place card changes too. Move the ceremony and the day moves with it."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/4-charis.svg" alt="Charis, your assistant. Stuck? Ask. She spots who still needs a seat, shows her plan, and waits for your yes."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/5-guests.svg" alt="Send one link. Replies fill the list. One invitation and reply link per household. Your wedding website tells guests where they sit."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/6-style.svg" alt="Pick a look: Classic, Modern, Script, or one of your own, on your website and your printed cards."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/7-evening.svg" alt="Evening falls."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/8-on-the-day.svg" alt="On the day. In your pocket, signal or not. What is on now, who to ring, where a guest sits, and which group shot is next."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/9-afterwards.svg" alt="Afterwards. Your wedding, in big numbers. Pictures to share, counted from your own planning."></a><br><a href="https://knotwork-suite.vercel.app"><img align="top" width="520" src="docs/readme/10-open.svg" alt="Free, private, open source. The whole wedding, in one place. No ads, no paid tier, no sign-up to start. Open Knotwork."></a></p>
<!-- landing:end -->

<div align="center">

[**Open Knotwork →**](https://knotwork-suite.vercel.app) &nbsp;·&nbsp;
[Get started](docs/HOW-IT-WORKS.md#get-started-in-two-minutes) &nbsp;·&nbsp;
[Free calculators](https://knotwork-suite.vercel.app/calculators) &nbsp;·&nbsp;
[How it works](docs/HOW-IT-WORKS.md) &nbsp;·&nbsp;
[Run your own copy](#run-your-own-copy) &nbsp;·&nbsp;
[Roadmap](ROADMAP.md) &nbsp;·&nbsp;
[Contribute](CONTRIBUTING.md)

</div>

**Knotwork** is a free, open source wedding planner: guest list, seating plan,
place cards and invitations, timeline, who is doing what, group shots, RSVP
link, wedding website, budget, bar and checklist, all sharing one wedding. No
paid tier, no ads, no sign-up to start. <sub>Formerly Trousseau.</sub>

---

## Your data

- **No account, no upload.** The app saves to your browser, and nothing from
  your wedding leaves the device. The hosted site counts visits to its pages,
  with no cookie and nothing from the wedding in it. Every address is cut to
  its route first. The [Privacy Policy](https://knotwork-suite.vercel.app/privacy)
  says exactly what is counted.
- **With an account**, your wedding syncs between you, your partner and your
  planner. It is stored encrypted at rest, and database-level rules mean no
  other account can read it.
- **Guest links** show a guest their own seat and nothing else. The server
  stores the page encrypted and serves only ciphertext. The key travels after
  the `#` in the link, which browsers never send to a server. Members of the
  wedding hold the key so they can republish as seats change.
- **You can always take it out.** *Download my wedding* gives you the whole
  thing as one `.knotwork.json` file. That is the same format the app uses,
  so it opens straight back into Knotwork, hosted or on your own copy.
- **Deleting your account deletes your data.** If your partner is still on the
  wedding, it stays with them. If you were the last one, it goes.

> [!IMPORTANT]
> There is no admin panel and no support login, so nobody browses weddings.
> The database is encrypted at rest, **not end to end**: whoever runs an
> instance administers its database and could read what is in it, and the
> Privacy Policy says so plainly. That is why support is "send us a
> screenshot" rather than "let me look at your account", why the app works
> in full without an account, and why you can run your own.

---

## Run your own copy

Self-hosting is a supported path, not a theoretical one. The hosted instance
is the easy option; your own copy gives you your own domain and, with sync,
your own database. Deployments hosted off Vercel have no page analytics;
error reporting only runs if you set a Sentry DSN.

### Local only: no backend, no account

```sh
git clone https://github.com/JFrusher/Knotwork.git Knotwork
cd Knotwork
npm ci             # installs the contract package and the suite together
npm run build      # builds the shared contract package; do not skip this
npm run dev -w suite
```

Open <http://localhost:3000>. Every tool works, and the wedding lives in your
browser's IndexedDB.

### With accounts and sync

Accounts, syncing and guest links need a [Supabase](https://supabase.com)
project. Its free tier is enough for a wedding. In outline:

1. `cp suite/.env.example suite/.env.local` and fill in the four Supabase
   variables.
2. Apply every file in `supabase/migrations/` in filename order. The
   row-level security policies are what keep one couple's wedding from
   another's.
3. `npm run build -w suite && npm start -w suite`, or deploy anywhere that
   runs Next.js.

**On Vercel:** import this repository as a new project, set **Root
Directory** to `suite`, and add the same environment variables. That is how
the hosted instance runs.

**[docs/SELF-HOSTING.md](docs/SELF-HOSTING.md)** covers every environment
variable, the migration order, the two mistakes that catch everyone out, and
how to check your instance actually works rather than merely starting.

> [!NOTE]
> There is no Docker image. That is deliberate: the setup is one Node app and
> an optional Supabase project, and a container would be a second thing to
> maintain rather than a simplification. If you need one, open a discussion
> and say what it would make easier.

---

## Contributing

Issues and pull requests are welcome. **[CONTRIBUTING.md](CONTRIBUTING.md)**
has the setup, the checks CI runs, and how to report a bug without sharing
anyone's personal details.

- **Found a bug?** Open an issue with what you did and what happened.
  **Never paste your guest list.** A screenshot with names blurred is plenty.
- **Want to change something?** Design decisions are written down in
  `docs/design/specs/`, so you can tell whether an idea fits before
  writing code.
- **Want to build a tool?** A job nothing in Knotwork does for you yet is the
  best reason to. **[docs/BUILDING-A-TOOL.md](docs/BUILDING-A-TOOL.md)** walks
  through the whole journey.

## Roadmap

Everything in the plan up to now is built: eleven tools, accounts, real-time
sync, planner mode and the Binder. Next come tools feeding each other. Boxes
will appear on job sheets, Bar spend will count against the budget, and
Ceremony will show on the Binder. **[ROADMAP.md](ROADMAP.md)** has the
milestones and the issues to pick up.

---

## Licence

Two licences, because this repository holds two different things.

- The **application**, everything in `suite/`, is
  **[AGPL-3.0-or-later](LICENSE-AGPL)**. Run it, change it, host it for
  friends. If you host a modified version for other people, they are entitled
  to your source too.
- The **contract package**, `@jfrusher/knotwork`, is **[MIT](LICENSE-MIT)**.
  It holds the schemas, the file format and the seating engine, kept permissive on purpose so that
  a tool nobody has written yet can depend on it.

Fonts are under the SIL Open Font Licence; see the `OFL-*.txt` files beside
them.

There is no paid tier and there never will be. That is the reason this exists.

<div align="center">

[![Licence: AGPL-3.0 app, MIT contract](https://img.shields.io/badge/licence-AGPL--3.0%20app%20%C2%B7%20MIT%20contract-5b4bd5)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/JFrusher/Knotwork?style=flat&logo=github&label=stars)](https://github.com/JFrusher/Knotwork/stargazers)
[![CI](https://github.com/JFrusher/Knotwork/actions/workflows/ci.yml/badge.svg)](https://github.com/JFrusher/Knotwork/actions/workflows/ci.yml)
[![Self-hostable](https://img.shields.io/badge/self--hostable-Next.js%20%2B%20optional%20Supabase-2f855a)](docs/SELF-HOSTING.md)
[![No account needed](https://img.shields.io/badge/account-not%20needed-2f855a)](https://knotwork-suite.vercel.app)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-e05d44)](CONTRIBUTING.md)
<a href="https://www.opensourcealternatives.to"><img src="https://www.opensourcealternatives.to/badge-osa.svg" alt="As seen on Open Source Alternatives"></a>

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FJFrusher%2FKnotwork&root-directory=suite&project-name=knotwork)

**If Knotwork saves you an evening with a spreadsheet, a ⭐ helps other couples find it.**

</div>
