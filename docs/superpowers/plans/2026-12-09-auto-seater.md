# Charis auto-seater Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Charis's greedy seater with a seeded, score-searching engine fed by a saved seating brief, a grouping check, pins and a short interview, all adjustable through the existing Seating tools.

**Architecture:** A pure engine (`suite/lib/seating/solve.ts`) takes guests, tables, rules, pins and a seed and returns table assignments with reasons. It replaces `bestTable` inside the existing `seat-unseated` and `reseat-all` planners in `suite/lib/assistant/actions.ts`, so the preview card, confirm and one-step undo are unchanged. The couple's answers and pins live in a new `seatingBrief` slice of the wedding file. The model only phrases and parses; it never places a guest.

**Tech Stack:** TypeScript, Vitest, Zod 4 (contract package), Next.js 16 / React (suite), Zustand store, the existing Charis harness.

**Spec:** `docs/superpowers/specs/2026-12-09-auto-seater-design.md`

## Global Constraints

- The provider sees pseudonyms and categories only; the solver is plain code and no model decides a seat (spec: Privacy, Non-goals).
- Same input and seed give the same plan; a fixed seed, never `Math.random` (spec: Anti-goals).
- Never move a seated guest unasked; never break an "apart" rule; an unplaceable guest stays unseated with a stated reason (spec: Anti-goals).
- Table-level seating only; no chair order (spec: Non-goals).
- Contract slices use `z.looseObject`, and an older reader must keep a slice it does not know (`src/preservation.test.ts`, `src/no-strict-object.test.ts`).
- Model output is untrusted: validated by zod before it becomes a rule (spec: Constraints).
- One undo step per run; a snapshot is taken before a full re-seat (spec: 7).
- Realistic size: up to about 200 guests, a run under one second.
- Run from repo root: `npm test -w suite -- <path>` (Vitest), `npm run typecheck && npm run typecheck -w suite`, `npm test`.

## Review Focus

Inputs the spec implies and no happy-path test covers, most likely first:

1. No tables, or nobody coming: the planners return `null` and nothing throws.
2. More guests than seats: capacity is never exceeded; the overflow is listed unplaced with a reason.
3. An older file with no `seatingBrief`, or one with junk in it (wrong types, pins to a deleted table or guest, a guest who has since declined): the reader returns an empty brief or drops the entry and never throws.
4. Two guests pinned to one table who must be kept apart: the pin is refused at pin time, and if one arrives by an edited file the later one is left unseated with the reason.
5. Tables listed in a different order, or guests inserted in a different order, give the same plan for the same seed.

---

## File Structure

- `src/slices.ts`, `src/envelope.ts`, `src/index.ts`: the new slice in the contract.
- `suite/lib/seating/brief.ts`: brief types, tolerant reader, pure writers.
- `suite/lib/seating/score.ts`: weights, pairwise affinity, the whole-plan score.
- `suite/lib/seating/solve.ts` (+ `start.ts`, `rng.ts`): packed start, seeded search, `solve`.
- `suite/lib/seating/grouping.ts`: `groupingReport`.
- `suite/lib/seating/pins.ts`: pin and unpin, with refusal.
- `suite/lib/seating/questions.ts`: the interview's fixed questions and how an answer becomes a rule.
- `suite/lib/assistant/actions.ts`, `brief.ts`: use the engine; new Charis moments.
- `suite/components/charis/PinBox.tsx`, `SeatingInterview.tsx`; `suite/apps/seating/components/...`: pin icons.

---

## Phase 1: The brief in the wedding file

### Task 1: Contract slice `seatingBrief`

**Files:**
- Modify: `src/slices.ts`, `src/envelope.ts`, `src/index.ts`, `src/envelope.test.ts`, `suite/lib/data/template.ts`
- Test: `src/envelope.test.ts`, `src/preservation.test.ts`

**Interfaces:**
- Produces: `seatingBriefSchema` (`z.looseObject({}).default(() => ({}))`), type `SeatingBriefSlice`, `"seatingBrief"` in `SLICE_NAMES`, and `Knotwork["seatingBrief"]`.

- [ ] **Step 1: Failing tests.** In `src/envelope.test.ts` add `"seatingBrief"` to the expected `SLICE_NAMES` list. In `src/preservation.test.ts` add `migrate({ seatingBrief: { pins: { g1: "t1" }, future: 1 } }).seatingBrief` equals the same object (unknown keys kept).
- [ ] **Step 2: Run** `npm test -- src` and see them fail.
- [ ] **Step 3: Implement** the schema in `src/slices.ts`, exported from `src/index.ts`; add the name to `SLICE_NAMES` and `knotworkSchema` in `src/envelope.ts`, after `outbox`.
- [ ] **Step 4: Template.** In `suite/lib/data/template.ts` add `["seatingBrief", blank.seatingBrief]` beside `charis` and `outbox`, so a new wedding made from a copy carries no pins or rules.
- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run typecheck -w suite` and `npm test -w suite -- lib/data`; fix any test that enumerates slices (`verify/consumer.ts`, `suite/lib/data/template.test.ts`).
- [ ] **Step 6: Commit** `git commit -m "Add the seatingBrief slice to the wedding file"`.

### Task 2: Brief types, reader and writers

**Files:**
- Create: `suite/lib/seating/brief.ts`, `suite/lib/seating/brief.test.ts`

**Interfaces:**
- Produces:
  - `type Emphasis = "families-tight" | "mix-sides" | "even-tables"`
  - `type Rule = { kind: "topTable"; guestIds: string[] } | { kind: "kids"; mode: "with-parents" | "kids-table" | "either" } | { kind: "sides"; mode: "mix" | "keep" } | { kind: "nearZone" | "awayFromZone"; zoneId: string; guestIds: string[] }`
  - `interface SeatingBrief { answers: Record<string, string>; rules: Rule[]; emphasis: Emphasis; pins: Record<string, string> }`
  - `emptySeatingBrief(): SeatingBrief`
  - `readSeatingBrief(doc: Knotwork): SeatingBrief` (tolerant)
  - `answerQuestion(brief: SeatingBrief, questionId: string, choice: string, rules: Rule[]): SeatingBrief` (replaces the rules that question made; keeps others)

- [ ] **Step 1: Failing tests** (names): `an empty document reads as an empty brief`; `junk reads as dropped, not thrown` (pins `{g1: 5}`, rules `[{kind:"nope"}, "x"]`, emphasis `"zzz"` give `pins {}`, `rules []`, emphasis `"families-tight"`); `a valid brief round-trips`; `answering twice replaces that question's rules and keeps another question's`.
- [ ] **Step 2: Run** `npm test -w suite -- lib/seating/brief` and see it fail.
- [ ] **Step 3: Implement.** Reader validates with Zod `safeParse` per rule and per pin, dropping what fails. Each rule records the question id that made it (`by: string`) so `answerQuestion` can replace by `by`; add `by` to `Rule`.
- [ ] **Step 4: Run** the test and `npm run typecheck -w suite`; PASS.
- [ ] **Step 5: Commit** `git commit -m "Read and write the seating brief"`.

---

## Phase 2: The engine

### Task 3: Score

**Files:**
- Create: `suite/lib/seating/score.ts`, `suite/lib/seating/score.test.ts`

**Interfaces:**
- Consumes: `SeatingBrief`, `Guest`, `Table`, `Constraint`, `Zone` from `@/lib/model/types`.
- Produces:
  - `const WEIGHTS = { partner: 50, wanted: 40, family: 8, subgroup: 5, group: 3, side: 0.5, near: 2, kidsOff: 30, topOff: 20, balance: 10, zone: 6 }`
  - `interface Plan { guests: Map<string, Guest>; tables: Table[]; constraints: Constraint[]; zones: Zone[]; brief: SeatingBrief; couple: ReadonlySet<string> }`
  - `pairAffinity(a: Guest, b: Guest, wanted: boolean, brief: SeatingBrief): number`
  - `score(plan: Plan, at: ReadonlyMap<string, string[]>): { total: number; byTable: Record<string, number> }` (`at`: table id to guest ids)
  - `violations(plan: Plan, at): string[]` (capacity, apart pairs)

- [ ] **Step 1: Failing tests:** `a partner pair is worth 50 and a family pair 8`; `subgroup and group stack`; `mix-sides makes same-side pairs worth less than different-side pairs, keep-sides the reverse`; `kids on the kids table score above kids elsewhere when the brief says kids-table`; `a group split across neighbouring tables scores above the same split across far tables` (tables 100px vs 1000px apart); `uneven fill scores below even fill when emphasis is even-tables`; `an apart pair at one table is reported by violations`.
- [ ] **Step 2: Run** and see them fail.
- [ ] **Step 3: Implement** the functions. Table distance is centre to centre divided by the largest pairwise distance between tables. Proximity term: for each group (and family) with members at two tables, add `WEIGHTS.near * (1 - distance) * min(countA, countB)`. Balance term: `-WEIGHTS.balance * variance(fill ratios)`, tripled for `even-tables`. `families-tight` doubles `family`. `topOff`/`kidsOff` mirror `actions.ts` today.
- [ ] **Step 4: Run** the test; PASS.
- [ ] **Step 5: Commit** `git commit -m "Score a seating plan"`.

### Task 4: Packed start, seeded search, `solve`

**Files:**
- Create: `suite/lib/seating/rng.ts`, `suite/lib/seating/start.ts`, `suite/lib/seating/solve.ts`, `suite/lib/seating/solve.test.ts`, `suite/lib/seating/fixtures.ts` (test weddings)

**Interfaces:**
- Consumes: Task 3's `Plan`, `score`, `violations`.
- Produces:
  - `rng(seed: number): () => number` (mulberry32)
  - `packedStart(plan: Plan, frozen: Record<string, string>): Map<string, string[]>` (whole families, then subgroups, then groups, largest first, each placed at the table with room nearest its already-placed relatives)
  - `interface SolveInput extends Plan { frozen: Record<string, string>; seed: number }`
  - `interface SolveResult { assignment: Record<string, string>; unplaced: Array<{ guestId: string; reason: string }>; score: number; byTable: Record<string, number> }`
  - `solve(input: SolveInput): SolveResult`

- [ ] **Step 1: Failing tests** (on `fixtures.ts`: `smallFamilies` 24 guests, 3 tables of 8; `bigWedding` 180 guests, 20 tables; `tight` more guests than seats):
  - `never exceeds a table's capacity` (property over both fixtures)
  - `never seats an apart pair together`
  - `frozen guests keep their table` and `pinned-by-frozen counts toward capacity`
  - `same seed gives the same plan, and shuffled table and guest order do too`
  - `a family that fits one table sits at one table`
  - `a group bigger than a table is on neighbouring tables, not far ones`
  - `beats the greedy baseline`: score of `solve` is at least the score of the old `bestTable` placement (one guest at a time, best table so far) on both fixtures
  - `too many guests: capacity holds, the rest are unplaced with a reason`
  - `an apart guest with nowhere safe is unplaced, not seated`
  - `bigWedding solves in under 1000 ms`
- [ ] **Step 2: Run** and see them fail.
- [ ] **Step 3: Implement.** Search: seeded loop, budget `min(20000, 150 * guests)` iterations, three restarts from different seeds keeping the best; each step proposes a move to a table with room or a swap between two tables, never touching frozen guests or breaking a hard rule, and keeps it only if the whole score rises (shortcut comment: full re-score per step, fine to 200 guests; upgrade to incremental scoring beyond). Process tables and guests in id order so input order cannot matter.
- [ ] **Step 4: Run** the tests; PASS. If `beats the greedy baseline` fails, tune `WEIGHTS` in `score.ts` and re-run Task 3's tests.
- [ ] **Step 5: Commit** `git commit -m "Seat guests by seeded score search"`.

### Task 5: Reasons for each guest

**Files:**
- Modify: `suite/lib/seating/solve.ts`; Test: `suite/lib/seating/solve.test.ts`

**Interfaces:**
- Produces: `SolveResult.why: Record<string, string>` (guest id to a few words, the strongest tie at their table, in today's wording: "with the guest they're coming with", "with someone they should sit with", "with N of their family", "with N from <group>", "has room").

- [ ] **Step 1: Failing test** `each placed guest gets the strongest reason` for a partner, a wanted pair, a family of 3, a group of 2, and a stranger.
- [ ] **Step 2: Run**, fail. **Step 3: Implement** `why` from the final table mates. **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Say why each guest sits where they do"`.

### Task 6: Use the engine in `seat-unseated` and `reseat-all`

**Files:**
- Modify: `suite/lib/assistant/actions.ts` (`seatUnseated`, `reseatAll`, remove `bestTable` once `separateClashes` and `keepCompany` no longer need it, or keep it for them), `suite/lib/seating/brief.ts` import
- Test: `suite/lib/assistant/actions.test.ts`

**Interfaces:**
- Consumes: `solve`, `readSeatingBrief`, `SolveResult.why`.
- Produces: the same `ActionPlan` shape; `seatUnseated` freezes every seated guest, `reseatAll` freezes who stays (chosen tables, the couple's, `leave`) plus the brief's pins; `steer.pins` become frozen for that run with `why: "where you asked"`.

- [ ] **Step 1: Run the existing seating tests first**: `npm test -w suite -- lib/assistant/actions` and note they pass (the safety net).
- [ ] **Step 2: Add failing tests:** `seat-unseated never moves anyone already seated`; `reseat-all keeps a pinned guest at their table`; `a group that fits a table lands on one table after reseat-all`; `a plus-one sits with the guest they came with`.
- [ ] **Step 3: Implement** the swap: build a `SolveInput` from `readGuests`, `readSeating`, `couplesTables`, and the brief; map `assignment` to `placed`, `unplaced` to steps with `to: null`. Keep the "never worse than now" guard in `reseatAll`.
- [ ] **Step 4: Run** `npm test -w suite -- lib/assistant lib/seating`; every old and new test passes. Existing tests that assert the old greedy order may need their expected table updated; change only an assertion the new, better result legitimately changes, and say so in the commit.
- [ ] **Step 5: Commit** `git commit -m "Charis seats by the engine"`.

### Task 7: Snapshot before a full re-seat

**Files:**
- Modify: `suite/lib/assistant/actions.ts` (`reseatAll`'s `slices`); Test: `actions.test.ts`

- [ ] **Step 1: Failing test** `reseat-all adds a snapshot of the plan before it moves anyone` (applied slices: `seating.snapshots` gains one whose `guests` equals the guests before).
- [ ] **Step 2: Run**, fail. **Step 3: Implement** by appending a `Snapshot` (`label: "Before Charis re-seated"`, `at` = now ISO) in the `seating` write. **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Snapshot before a full re-seat"`.

---

## Phase 3: The grouping check

### Task 8: `groupingReport`

**Files:**
- Create: `suite/lib/seating/grouping.ts`, `suite/lib/seating/grouping.test.ts`

**Interfaces:**
- Produces: `type Finding = { kind: "ungrouped"; guestIds: string[] } | { kind: "oversize"; groupId: string; size: number; tableSeats: number } | { kind: "singleton"; groupId: string } | { kind: "orphan-subgroup"; subgroupId: string }`; `groupingReport(doc: Knotwork): Finding[]` (most important first: ungrouped, oversize, orphan, singleton).

- [ ] **Step 1: Failing tests:** `a coming guest with no group, subgroup or family is ungrouped`; `a guest who declined is ignored`; `a group of 13 with a largest table of 10 is oversize`; `a group of one is a singleton`; `a subgroup whose parent group is gone is an orphan`; `no tables means no oversize finding`; `a fully grouped wedding has no findings`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement.** **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Check that guests are grouped"`.

### Task 9: Charis nags in her opening brief

**Files:**
- Modify: `suite/lib/assistant/brief.ts`; Test: `suite/lib/assistant/brief.test.ts`

**Interfaces:**
- Consumes: `groupingReport`.
- Produces: a `Moment` `{ tone: "nudge", text, ask: "Help me finish grouping my guests", skill: "guests" }` when any `ungrouped` finding exists, counting guests; never names a guest in `ask`.

- [ ] **Step 1: Failing test** `with 4 ungrouped guests she says so and asks for the guests skill`; `a fully grouped wedding adds no grouping moment`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement** in `brief()` among the `todo` moments, after overdue tasks. **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Charis nags about ungrouped guests"`.

---

## Phase 4: Pins

### Task 10: Pin and unpin

**Files:**
- Create: `suite/lib/seating/pins.ts`, `suite/lib/seating/pins.test.ts`

**Interfaces:**
- Consumes: `SeatingBrief`, `readSeating`, `readGuests`.
- Produces:
  - `pinGuests(doc: Knotwork, guestIds: string[], tableId: string): { ok: true; brief: SeatingBrief } | { ok: false; reason: string }`
  - `unpinGuests(doc: Knotwork, guestIds: string[]): SeatingBrief`
  - `stalePins(doc: Knotwork): Array<{ guestId: string; why: "declined" | "no such guest" | "no such table" }>`

- [ ] **Step 1: Failing tests:** `pinning a guest records the pin`; `a group pinned to a table with too few seats is refused with how many seats there are`; `two apart guests cannot be pinned to one table`; `pins to a deleted table, or for a guest who declined, are reported stale and ignored by the engine`; `unpin removes only the named guests`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement** (pure; the caller writes the slice). **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Pin guests to tables"`.

### Task 11: Engine honours pins, and a hand move takes the pin along

**Files:**
- Modify: `suite/lib/assistant/actions.ts` (build `frozen` from the brief's live pins), `suite/apps/seating/store/actions.ts` or the bridge write path (a guest moved by hand keeps their pin, now at the new table)
- Test: `actions.test.ts`, `suite/apps/seating/store/*.test.ts`

- [ ] **Step 1: Failing tests:** `a stale pin is ignored when seating`; `moving a pinned guest by hand updates the pin to the new table` (via `writeDoc` / the store action that assigns a guest).
- [ ] **Step 2: Run**, fail. **Step 3: Implement.** Where the Seating store writes (`sliceBridge.writeDoc`), include `seatingBrief` with the moved pins in the same `setSlices` call so it is one undo step. **Step 4: Run** `npm test -w suite -- apps/seating lib/assistant`; PASS. **Step 5: Commit** `git commit -m "Pins follow hand moves and bind the engine"`.

### Task 12: The pin box and pin icons

**Files:**
- Create: `suite/components/charis/PinBox.tsx`, `suite/components/charis/PinBox.test.tsx`
- Modify: `suite/components/charis/ActionCard.tsx` (show `PinBox` on `seat-unseated` and `reseat-all` plans), `suite/apps/seating/components/guestPanel/GuestCard.tsx`, `suite/apps/seating/components/canvas/TableGuestBox.tsx` (a pin icon and a pin/unpin control)

**Interfaces:**
- Consumes: `readSeatingBrief`, `pinGuests`, `unpinGuests`, `stalePins`, `useKnotworkStore().setSlices`.
- Produces: `PinBox({ onChange }: { onChange?: () => void })`: lists who is pinned where with Unpin; "Pin a group" (group, table) with the refusal reason shown; stale pins shown struck through with their reason.

- [ ] **Step 1: Failing tests:** `lists a pin and unpins it`; `shows the refusal reason when a group does not fit`; `shows a stale pin as stale`; the GuestCard shows a pin icon only for a pinned guest.
- [ ] **Step 2: Run**, fail. **Step 3: Implement** following `ActionCard.tsx` styling and its `setSlices` label convention ("Charis: ..."). Controls are real buttons with accessible names that match their visible text (the repo's axe check demands label-in-name). **Step 4: Run** `npm test -w suite -- components/charis apps/seating`; PASS. **Step 5: Commit** `git commit -m "Pin box and pin icons"`.

---

## Phase 5: The interview

### Task 13: Questions and how an answer becomes a rule

**Files:**
- Create: `suite/lib/seating/questions.ts`, `suite/lib/seating/questions.test.ts`

**Interfaces:**
- Produces: `interface Question { id: string; ask: string; choices: Array<{ id: string; label: string }>; pick?: "guests" | "zone-and-guests" }`; `QUESTIONS: Question[]` (`kids`, `sides`, `emphasis`, `topTable`, `access`, `band`); `rulesFor(question: Question, choice: string, picked: { guestIds?: string[]; zoneId?: string }): Rule[]`; `nextQuestion(brief: SeatingBrief): Question | null` (first unanswered).

- [ ] **Step 1: Failing tests:** `kids with-parents becomes a kids rule`; `mix becomes a sides rule`; `topTable with guests becomes a topTable rule and is refused with no guests`; `access near a zone becomes nearZone for those guests`; `nextQuestion skips answered questions and returns null when all are answered`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement.** The `emphasis` answer sets `brief.emphasis` rather than a rule; `rulesFor` returns `[]` for it and `answerQuestion` handles emphasis by choice id. **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "The seating questions"`.

### Task 14: Rules take effect in the score

**Files:**
- Modify: `suite/lib/seating/score.ts`, `suite/lib/seating/solve.ts`; Test: `score.test.ts`, `solve.test.ts`

- [ ] **Step 1: Failing tests:** `topTable guests end up at the top table when it has room`; `a nearZone guest ends up at the table closest to that zone when room allows`; `an awayFromZone guest ends up farther from it than average`; `kids-table puts children (tag "kid" or the kids designation) on the kids table`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement** the zone terms (`WEIGHTS.zone` times closeness, zone centre from its x, y, width, height) and the `topTable` and `kids` terms. **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Brief rules shape the plan"`.

### Task 15: The interview card

**Files:**
- Create: `suite/components/charis/SeatingInterview.tsx`, `suite/components/charis/SeatingInterview.test.tsx`
- Modify: `suite/lib/assistant/brief.ts` (a moment to start it), the Charis entry point that renders local cards (find where `Show.tsx` and `ActionCard.tsx` are mounted in `Answer.tsx` / `Charis.tsx` and add this the same way)

**Interfaces:**
- Consumes: `QUESTIONS`, `nextQuestion`, `rulesFor`, `answerQuestion`, `groupingReport`, `setSlices`.
- Produces: `SeatingInterview({ onDone }: { onDone: () => void })`: shows grouping findings first as "heads up" lines (never questions), then one question at a time with choice buttons (guest and zone pickers where `pick` says), writes each answer to `seatingBrief` immediately (one undo step each, label "Charis: saved your seating answers"), and on the last answer shows `ActionCard` for `seat-unseated` (or `reseat-all` when guests are already seated).

- [ ] **Step 1: Failing tests:** `shows the first unanswered question`; `choosing writes the answer and shows the next`; `an answered brief goes straight to the seat card`; `grouping findings appear as heads-up lines above the questions`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement**; add a Charis moment `{ tone: "nudge", text: "Want me to ask a few seating questions first?", ask: "Ask me the seating questions", skill: "seating" }` when tables exist, guests are coming, and `nextQuestion` is non-null; the ask opens the card locally with no model call. **Step 4: Run** `npm test -w suite -- components/charis lib/assistant`; PASS. **Step 5: Commit** `git commit -m "Charis asks the seating questions"`.

### Task 16: Feuds and exes through the existing rules

**Files:**
- Modify: `suite/lib/guests/edit.ts`, `suite/components/charis/SeatingInterview.tsx`; Test: `suite/lib/guests/edit.test.ts` (create if absent)

**Interfaces:**
- Produces: `pairGuests(slices: GuestSlices, kind: "together" | "apart", a: string, b: string): GuestSlices` (runs Seating's `addConstraint`, so the one-rule-per-pair guard applies).

- [ ] **Step 1: Failing tests:** `an apart pair is added to seating.constraints`; `a second rule for the same pair is refused`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement** via `run(slices, [addConstraint({ kind, guestIds: [a, b] })])`; add a "keep these two apart" step to the interview using it. **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Feuds go through the existing seating rules"`.

---

## Phase 6: Variants, narration and the new-RSVP nudge

### Task 17: Variants

**Files:**
- Modify: `suite/lib/assistant/actions.ts` (`Steer` gains `emphasis?: Emphasis`, `seed?: number`), `suite/components/charis/ActionCard.tsx` ("Try another" on seating plans); Test: `actions.test.ts`, `ActionCard.test.ts`

- [ ] **Step 1: Failing tests:** `steer emphasis overrides the brief's for one run without saving`; `a different seed with the same emphasis can give a different plan but never breaks a hard rule`; `"Try another" cycles families-tight, mix-sides, even-tables and re-plans`.
- [ ] **Step 2: Run**, fail. **Step 3: Implement.** **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Try another seating plan"`.

### Task 18: Narration facts and offers

**Files:**
- Create: `suite/lib/seating/facts.ts`, `suite/lib/seating/facts.test.ts`
- Modify: `suite/lib/assistant/skills.ts` (the `seating` skill reads the facts and may offer one change), `suite/lib/assistant/context.ts`

**Interfaces:**
- Produces: `seatingFacts(doc: Knotwork, codeOf: Map<string, string>): { tables: Array<{ label: string; fill: string; groups: string[]; note: string | null }>; split: string[]; unplaced: string[] }`, pseudonymised through `codeOf`, never a name.

- [ ] **Step 1: Failing tests:** `facts name guests only by code`; `a split group is listed with how many tables it spans`; `a table with a pin says so`; the privacy test (the repo's outgoing-payload pattern in `context.test.ts`) still finds no name or note.
- [ ] **Step 2: Run**, fail. **Step 3: Implement**; add to the `seating` skill's `guide` the instruction to describe the plan from these facts and end with at most one `[[action:...]]` offer. **Step 4: Run** `npm test -w suite -- lib/assistant lib/seating`; PASS. **Step 5: Commit** `git commit -m "Charis explains the plan from facts"`.

### Task 19: New RSVPs nudge

**Files:**
- Modify: `suite/lib/assistant/brief.ts`; Test: `brief.test.ts`

- [ ] **Step 1: Failing test** `with a seated plan and 3 new coming guests she offers to seat them`; and `an empty plan does not nudge` (the interview moment covers it).
- [ ] **Step 2: Run**, fail. **Step 3: Implement** a moment `{ text: "3 new yeses have no seat.", ask: "Seat the new guests", skill: "seating" }` when some guests are seated and some coming guests are not; the ask runs `seat-unseated`, which never moves a seated guest (Task 6). **Step 4: Run**, PASS. **Step 5: Commit** `git commit -m "Nudge to seat new RSVPs"`.

---

## Phase 7: Free-text answers

### Task 20: The `brief` draft kind

**Files:**
- Modify: `suite/lib/assistant/drafts.ts`, `suite/lib/assistant/skills.ts`, `suite/lib/assistant/harness.ts` (find how `tasks` and `nudge` drafts are requested, schema-constrained, checked and replied)
- Test: `suite/lib/assistant/drafts.test.ts`, `harness.test.ts`

**Interfaces:**
- Produces: `interface BriefDraft { say: string; rules: Array<{ kind: "kids" | "sides" | "nearZone" | "awayFromZone" | "topTable"; mode?: string; zone?: string; guests?: string[] }> }`; `briefProblems(draft: BriefDraft, facts): Map<number, string>`; `briefReply(draft, facts): string` that ends in `[[action:save-brief|...]]`.

- [ ] **Step 1: Failing tests:** `a rule naming a guest code that does not exist is dropped with a problem`; `an unknown kind is dropped`; `valid rules produce a reply the app can confirm`; the model is never given a name.
- [ ] **Step 2: Run**, fail. **Step 3: Implement** by copying the shape of the `tasks` draft end to end; the confirmation writes the rules through `answerQuestion` after the person ticks them. **Step 4: Run** `npm test -w suite -- lib/assistant`; PASS. **Step 5: Commit** `git commit -m "Free-text seating answers become checked rules"`.

---

## Finish

- [ ] Run `npm run build && npm run typecheck && npm run typecheck -w suite && npm test && npm run test -w suite` (and `npm run build -w suite` if UI changed); all green.
- [ ] Update `docs/ASSISTANT-SPEC.md` (Powers: seating engine) and `README.md` only where they describe the seater.
- [ ] Push, mark PR #198 ready only when the owner asks.

## Self-review notes

- **Spec coverage:** brief slice (T1-2), grouping check and nag (T8-9), engine with hard/soft terms, determinism, frozen and unseated-only modes, infeasible guests (T3-6), snapshot (T7), pins, pin box, hand-move behaviour (T10-12), interview, rules, feuds via existing constraints (T13-16), variants (T17), narration and offers (T18), new-RSVP nudge (T19), free-text draft (T20).
- **Trimmed from the spec, on purpose:** targeted questions are shown as grouping "heads-up" lines, not new questions with their own rule kinds; doors are not a target for near/away rules in v1 (zones only; draw a zone called "Exit"); the diet-clustering question is not built.
- **Types:** `SeatingBrief`, `Rule`, `Plan`, `SolveInput`, `SolveResult`, `Finding` are defined once (T2, T3, T4, T8) and used by name after.
