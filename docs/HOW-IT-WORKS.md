# How Knotwork works

The longer tour: what each tool does, how they share one wedding, and why it was built.

## Why we built this

Wedding software is rarely free. The planning apps are paid for some other
way: vendor marketplaces, registry commissions, adverts, and upsells to the
printed stationery you were about to buy. Your guest list is the asset. It
holds names, emails, family relationships, and dietary needs that are
sometimes medical.

The tools also don't talk to each other. The seating chart, the place cards
and the run sheet end up as three copies of one guest list, drifting apart.
When this project began, two apps disagreed about **what day the wedding
was**.

Knotwork is the opposite of that:

- **Free forever.** Not a trial, not freemium. There is no paid version to be
  upsold to, and the AGPL stops anyone building a closed, paid fork of the
  hosted service.
- **Private by default.** Open it and plan. With no account, your wedding
  stays in your browser and nothing leaves the device.
- **One wedding, many tools.** Every tool reads and writes the same document,
  so a change in one shows up correctly in all the others.

---

## Get started in two minutes

1. Open **[knotwork-suite.vercel.app](https://knotwork-suite.vercel.app)**.
   There is no sign-up.
2. Open **Settings** (the gear), and put in your names, your venue and the date.
3. Import your guest list as a CSV.
4. Open **Seating** and drag a few tables onto the canvas.

That is enough to be useful. Everything else builds on it. If you would rather
look around first, press **Explore the example wedding** on the front page: 100
guests, seated, and a full day.

Not ready to start? The [free calculators](https://knotwork-suite.vercel.app/calculators)
are the real tools with one starter question each: budget, drinks, tables, a
day timeline and a family photo list. What you work out there is already the
start of your wedding, saved in your browser.

> [!NOTE]
> An account only adds syncing between devices and planning with your partner
> or planner. Sign in with your email and you get a link: no password.

---

## What it does

Seat your guests, and one click puts every table number on the place cards.
Move the ceremony by ten minutes and every job hanging off it moves too.
Nothing is retyped.

### The tools

| | Tool | What it does |
| --- | --- | --- |
| 👥 | **Guests** | The one guest list everything builds on. Import a CSV from Joy, Zola, The Knot or your own spreadsheet. The column mapper guesses what it can and asks about the rest. |
| 🪑 | **Seating** | Draw the room to scale in real units, then put people in it. Keep-together and keep-apart rules, and a live dietary breakdown. |
| 💌 | **Stationery** | Print-ready place cards, table signs and seating boards with table numbers filled in from the room, and the order of service as a folded booklet. |
| 🕒 | **Timeline** | The running order of the day. It shows what collides, what runs past curfew, and what can't be reached in time. |
| 📋 | **Delegation** | The jobs, and who is doing them, hung off each part of the day. |
| 📷 | **Group shots** | The family photo list, built from who is related to whom. |

The six above are there from the start. Add these from the **toolbox** when
your wedding needs them:

| | Tool | What it does |
| --- | --- | --- |
| 💍 | **Ceremony** | Who walks down the aisle, in what order, and to what. The order of service, music and readings, with cues on the Timeline. |
| 📦 | **Boxes** | What is packed in which box, and where each box has to be, by when. |
| 🍷 | **Bar** | How much drink to buy, in bottles and cases, and roughly what it costs. |
| 💷 | **Money** | What each supplier costs, what is paid, and what falls due, against your budget. |
| ✅ | **Checklist** | What to have done before the day, each item with a date. |
| 📱 | **Binder** | The day on your phone: what's on now and next, who to ring, and where a guest sits. Works without signal. |

Removing a tool only hides it. What you made in it stays, and comes back when
you add the tool again.

### Around the tools

- 🖨️ **One PDF pack.** The floor plan, run sheet, job list and group shot list,
  printed from the wedding as it stands.
- 🔗 **Guest and supplier links.** A guest sees their own seat and nothing
  else. A supplier sees their part of the day and can confirm it.
- 🤝 **Plan together.** Two partners and a planner, signing in with a
  six-digit code by email, or with Google or Apple (no passwords). Real-time sync, version history with restore, and conflicts
  are shown, never silently resolved.
- 🗂️ **Planner mode.** Many weddings per account, and a library of reusable
  processionals, box sets and bar settings.
- 🧭 **A guided tour** with a complete example wedding, and a ⌘/Ctrl-K command
  palette.

![Every tool, one wedding: the front page, the guest list and every desktop tool](images/tools-grid.png)

**Seat a guest, and her place card has her table.** Drag Zainab onto Table 13,
open Stationery, and her card already reads "Table 13".

![Seating a guest, then opening her place card with the table filled in](images/seat-to-card.gif)

**Move the ceremony, and the day follows.** Pinned at 13:30, moved to 14:00:
drinks, photos and dinner all move with it. Later still, and it tells you what
no longer fits.

![Moving the ceremony in Timeline: every block after it moves, then a collision is flagged](images/ceremony-moves.gif)

**The Binder, on the day.** What is on now, who to ring, where a guest sits,
and the shot list to tick off, on a phone, with or without signal.

<p align="center"><img src="images/binder.gif" width="420" alt="The Binder on a phone: now, the running order, who to ring, find a guest, the shot list"></p>

### Charis, the assistant

Ask about the whole wedding, typed or spoken, and when there is work in the
answer, **Charis offers to do it**. Ask who still needs a table: she names
them, shows where she would seat each one and why, and lights those tables in
gold on the floor plan. Say "put them all on Table 12 instead", and the plan
changes. Say yes, and they drop into their seats. One Undo puts it back.

![Asking Charis who still needs a table, steering her plan to Table 12, and the guests landing in their seats](images/charis.gif)

- 🪑 **She seats from your answers.** She asks a few seating questions, keeps
  families and groups together, honours the pins you set and the people you
  keep apart, and explains the plan with a one-tap "try another". When she
  only seats new guests, nobody already seated is moved.
- ✨ **She offers, you decide.** Seat the unseated, sort seating clashes, put
  people on unstaffed jobs, the caterer's dietary list, and warm RSVP nudges
  with each guest's name filled in and their email ready.
- 🔔 **She notices first.** A gold count on her mark when something needs
  doing, worked out on your device without asking the AI.
- 🔒 **She never sees a name.** Guests become codes before anything leaves
  your browser, a server check refuses contact details, and "What Charis saw"
  shows exactly what was sent.
- 🧠 **The model chooses, code decides.** The AI only picks from what the app
  can do. Who goes where is worked out by tested code, so the same wedding
  always gives the same plan.

Try her on the example wedding with no account. The full write-up is at
[`/charis`](../suite/app/charis/page.tsx) in the app.

---

## How it works

### One document, one owner per slice

The rule everything rests on:

> A tool rewrites **only its own slice**, and copies every other key
> byte-for-byte, including keys belonging to tools that do not exist yet.

```mermaid
flowchart LR
  S["Seating<br/>the room"]
  P["Stationery<br/>cards, signs, booklet"]
  T["Timeline<br/>the day"]
  D["Delegation<br/>the crew"]
  G["Group shots<br/>the photo list"]

  DOC[("one wedding document")]

  S -->|guests, seating| DOC
  P -->|stationery| DOC
  T -->|timeline, day| DOC
  D -->|crew| DOC
  G -->|shots| DOC

  DOC -.->|table numbers| P
  DOC -.->|the resolved day| D
  DOC -.->|the guest list| D
  DOC -.->|room spaces| T
  DOC -.->|who is related| G
```

Solid lines are what a tool writes. Dotted lines are what it reads from the
others, and those are the whole point.

`timeline` holds the source of the day: which block is pinned to a time, and
which follows after a gap. `day` holds the clock times those work out to.
Delegation reads the second and never runs a scheduler of its own. That is
why moving the ceremony by ten minutes moves every job hanging off it,
without anything else recalculating.

The merge is enforced in one place, and it works on *raw stored data* rather
than a parsed document. A bug in a schema should at worst refuse a read, never
destroy a write. Unknown keys survive at every level, which is how a new tool
can be added without releasing a new version of the others.

### The day is resolved, not typed

Timeline's resolver is one pure function that the screen and every PDF read.
In each lane, a pinned block starts at its time and a following block starts
where its predecessor ends, plus its gap. When a chain of following blocks
overruns the next pinned time, the overrun is taken out of blocks you marked
as squeezable. Whatever cannot be absorbed is reported as the collision it
is. Travel time between places is checked, and sunset and golden hour are
computed offline, with no network and no timezone database.

### The seating engine

Charis never decides who sits where. A small, deterministic engine does, and
she only explains what it found. The same wedding, the same answers and the
same pins always give the same plan.

```mermaid
flowchart LR
  B["Your answers<br/>and pins"] --> F["Freeze<br/>who is already placed"]
  F --> P["Packed start<br/>families whole, then groups"]
  P --> I["Improve<br/>seeded swaps and moves"]
  I --> R["Plan<br/>a reason for every guest"]
  R --> C["One card<br/>Apply, one Undo"]
```

**What a good plan is, as one number.** Every plan gets a score, and a change
is kept only when the whole plan scores higher. Pairs sharing a table earn
points; the weights live in one place,
[`lib/seating/score.ts`](../suite/lib/seating/score.ts).

| | Worth | Why |
| --- | --- | --- |
| 💑 A guest with their plus-one | 50 | The pair always sit together |
| 🤝 A pair the couple want together | 40 | Your own rule |
| 👨‍👩‍👧 Family | 8 (16 if "families stay together") | Relatives share a table |
| 🧩 Subgroup, then group | 5, then 3 | Friends from the same corner of life |
| ↔️ Sides of the family | 1.5 | Mix or keep apart, as you answered |
| 🧒 Children and the top table | 20 to 30 | What the brief asked for |
| 📍 Near or away from a zone | 6 | A door, the toilets, the band |
| ⚖️ Evenly filled tables | 5 | Used when nothing else decides |

**Four things it never breaks:** a table's capacity, a keep-apart rule, a
guest you pinned, and a guest who has declined. A pin it cannot honour, to a
full table or one holding someone the guest must avoid, is not forced. That
guest is left unseated with the reason said plainly.

**How it searches.** It starts from a packed plan: families whole first, then
subgroups, then groups, the largest first, each at the table that suits it
best. Then it tries random swaps and moves, with a fixed seed so the result
repeats, and two restarts. The work budget scales with the guest list
(`min(4000, 30 × guests)` steps), which is comfortable to about 200 guests.

**Two modes, never mixed.** *Seat the unseated* freezes everyone already at a
table and places only the new guests around them. *Seat everyone again* starts
from an empty room, with your pins kept. Both write one undo step.

**Looking after lonely guests.** Search alone cannot move a pair, so a guest
left among strangers is repaired in a second pass: move them to a table with
people they know, and where that table is full, swap them with someone who
would be better off at theirs. Each guest appears in one step only, and pinned
guests are never touched. On the example wedding this takes the guests who
know nobody at their table from 2 to 0.

**The nudge only fires when it can help.** The count on Charis's mark is
worked out on your device by asking the same planner whether it could move
anyone. If nothing can be fixed, it stays quiet instead of nagging.

**Proved on a whole wedding.** [`scorecard.test.ts`](../suite/lib/seating/scorecard.test.ts)
seats the example wedding and checks that everyone coming has a seat and no
table is over capacity, then that the repair pass leaves nobody among strangers.

### Checks no single tool can run

Each tool sees only its own slice, so the interesting problems live between
them.

| | |
| --- | --- |
| 🔴 error | two parts of the wedding claiming different dates |
| 🔴 error | one seat holding two people |
| 🔴 error | a table holding a guest who does not exist |
| 🔴 error | a table over its own capacity |
| 🔴 error | a guest and their table disagreeing about where they sit |
| 🔴 error | a day block in a lane that does not exist |
| 🟡 warning | confirmed guests with no table, or no dietary answer |

The front page runs its own version and shows what is left to do.

### The stack

**Next.js 16** (App Router) · **React 19** · **TypeScript** · **Zustand** ·
**zod 4** · **Tailwind CSS 4** · **Supabase** (Postgres with row-level
security, email-code auth) · **pdf-lib / jsPDF** for print · **Vitest**,
**Playwright** and **axe** for tests.

```text
suite/           the web application (AGPL-3.0-or-later)
  apps/          Seating, Stationery, Timeline, Delegation
  lib/           the shared document, sync, accounts, and the newer tools
  components/    the shell around the tools, and the newer tools' panels
  app/           routes, API, account, guest and supplier pages
src/             the data contract, published as @jfrusher/knotwork (MIT)
supabase/        database migrations
docs/            self-hosting, building a tool, and dated specs and plans
```

---

## Where this came from

Knotwork was built for one specific wedding. That is the only reason its
constraints were ever honest: real guest names and dietary requirements,
tools that genuinely must not overwrite each other, and a date that does not
move.

That wedding has happened. Knotwork is now being built for other couples,
which is why it grew accounts, real cloud storage and a self-hosting story.
The design did not change, because the design was the part that was working.
