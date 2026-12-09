# Charis auto-seater: design

Status: draft for approval, 2026-12-09. Decisions are the couple-owner's unless marked **(my call)**.

## Intent

Seating is the part of a wedding couples dread most. Charis's current seater (`seatUnseated` / `reseatAll` in `suite/lib/assistant/actions.ts`) is "a bit dumb": it places one guest at a time at whichever table scores best at that moment, so the result depends on list order, a group bigger than the room left at a table splits wherever it falls, and it never uses where tables stand on the floor or asks the couple anything.

The couple groups their guests (group, subgroup, family). Charis checks that grouping is done, asks a few boilerplate and targeted questions, then seats everyone in a plan that keeps groups and families together and nearby, and is easy to adjust.

## Goals

- A better plan from the same data: groups and families kept whole where they fit, kept on neighbouring tables where they do not.
- Charis interviews the couple (boilerplate plus questions drawn from their own data) and keeps the answers as proper rules in the wedding JSON, so she never asks twice.
- Charis nags about incomplete grouping; she does not do the grouping herself.
- The result is ordinary table assignments: every existing Seating tool (drag, swap, snapshots, warnings, exports) works on it unchanged.
- Pinning: a guest, or a whole group, can be locked to a table. Pins are shown in a Charis panel and on the floor plan.
- Charis explains the plan ("I put the Okafors together and the band-side table is all under-30s; want me to swap them?") and each offer is one tap.
- After the plan exists, new RSVPs get a nudge to seat them; nobody already seated moves.
- Realistic size: up to about 200 guests.

## Non-goals

- Seating chairs within a table (table-level only).
- Charis grouping guests herself, or guessing groups from names.
- Any model deciding where a guest sits.
- Several rooms or events at once.

## Anti-goals (a failure even if it technically works)

- Moving a seated guest without being asked.
- Breaking an "apart" rule to fit someone in. If a rule cannot be met, say so and leave that guest unseated.
- A different plan on every click of the same button.
- A guest's name, diet notes or contact details reaching the provider.

## Constraints

- **Privacy (`docs/ASSISTANT-SPEC.md`):** the provider sees pseudonyms and categories only. The solver is plain code and sees real data; the model sees only its output, pseudonymised.
- **Quota:** the provider's free allowance is shared and small, so the model is used a handful of times per session (phrase a question, parse a free-text answer, narrate), never per guest.
- **Reuse, do not fork:** the solver replaces `bestTable` inside the existing `seat-unseated` and `reseat-all` actions and keeps their surface: preview card of steps, one confirm, one undo per turn, writes through `seatingWrites`.
- **Contract change:** a new slice in `src/slices.ts` (the repo's wedding file contract). `src/preservation.test.ts` and `src/no-strict-object.test.ts` must keep passing, so an older app reading a newer file keeps the slice.
- **Model output is untrusted:** a parsed answer goes through a zod schema and the existing draft-checking pattern in `lib/assistant/drafts.ts` before it becomes a rule.

## Approaches considered

- **A. Fix the greedy seater** (biggest groups first, whole groups where they fit). Small, but still cannot undo an early bad choice or weigh floor distance against family.
- **B. Cluster, then place.** Pack table-sized clusters down the group tree, then assign clusters to tables by distance. Close to the original description, but two stages: a bad cluster cannot be repaired once placement shows it is wrong.
- **C. One score, searched. (Chosen.)** One objective, hard limits for capacity, apart rules and pins, a quick packed start, then swap search. Pins, the brief, variants and "why" are all terms or inputs of the one score, with no special cases. Cost: weights need tuning, done against fixture weddings.

## Design

### 1. The seating brief (new slice)

A new slice, `seatingBrief` **(my call: name)**, in the wedding JSON:

- `answers`: one entry per question id: the choice the couple made. A question already answered is not asked again.
- `rules`: the parsed, typed result of those answers. Kinds in v1 **(my call: this list is the minimum the agreed questions need)**:
  - `topTable`: who sits at the couple's table.
  - `kids`: `with-parents` | `kids-table` | `either`.
  - `sides`: `mix` | `keep`.
  - `nearZone` / `awayFromZone`: a guest or group wants to be near, or away from, a labelled floor zone or a door (the band, the dance floor, an exit, step-free access). Uses the Seating `zones` and room doors that already exist.
  - Feuds and "must sit together" pairs go into the existing `seating.constraints`, not into the brief, so the Seating app's own warnings keep working.
- `emphasis`: `families-tight` (default) | `mix-sides` | `even-tables`.
- `pins`: `{ guestId: tableId }`.

### 2. Grouping check

A pure function `groupingReport(doc)` returns findings, most important first: coming guests with no group; a group larger than the largest table; a group of one; a subgroup with no parent. Charis raises them through the existing nudge card and offers to open the guest panel. She never edits groups. Seating can still be run with findings open; ungrouped guests are treated as individuals and the preview says how many **(my call)**.

### 3. The engine

A pure module (`lib/seating/solve.ts`) **(my call: location)**. Input: coming guests, tables (capacity, centre, designation), constraints, brief, pins, a seed. Output: assignment, a score breakdown per table, and a short reason per guest.

- **Hard:** capacity; apart pairs; pins; guests flagged to leave alone.
- **Score (soft):** pairwise reward for sharing a table, starting at the current weights (partner 50, "should sit with" 40, family 8, subgroup 5, group 3) so existing behaviour is the floor; a reward for a group's tables being near each other on the floor; side mixing or keeping per the brief; kids and top-table rules; zone and door preferences; a penalty for uneven fill (a table left half-empty by accident). Exact weights are the builder's to tune against fixtures.
- **Search:** a packed start (clusters down the group tree, largest first, placed next to their relatives), then swaps and moves, keeping each that raises the score, run to a fixed iteration budget under a seeded random source. Same input and seed, same plan. If hill-climbing proves to get stuck on fixtures, upgrade to annealing; do not start there.
- **Modes:** *unseated only* (everyone already seated is frozen: the nudge path) and *everyone except pins* (the re-seat path).
- **Infeasible:** a guest who cannot be seated without breaking a hard rule stays unseated with the reason shown.

Pins can only be set to a table with room; a group pinned across more tables than it fits is refused at pin time, with the reason.

### 4. Charis: the conversation

1. Grouping check; nag until done or dismissed.
2. Questions, one card at a time with tappable choices:
   - *Boilerplate, fixed list written by hand:* who is on the top table; kids with parents or on their own table; mix the two sides or keep them; who needs step-free access or an exit close; older guests away from the band; any feuds or exes.
   - *Targeted, found by code from the couple's data:* a group bigger than any table; a guest who would know nobody at their table; a diet that clusters. The model may phrase these; code finds them.
   - Free-text answers go to a new draft kind `brief`, checked like `tasks` and `nudge` are, then shown for confirmation before they become rules.
3. Run the engine; show the existing preview card, plus the best plan and a "try another" that re-runs with a different emphasis.
4. Narration: the app turns the score breakdown into facts; the model puts them into words and ends with offers ("I put X and Y together and left the band-side table to the under-30s; swap them?"). Each offer is an `[[action:…]]` that re-solves with one change (a pin, an emphasis, a rule), reusing the existing offer syntax.

### 5. Pins

- Pin a guest, a family or a group from the guest panel, the floor plan, or Charis's pin box.
- The **pin box** is a card in Charis's panel listing who is locked where, with unpin and "pin a group to a table"; a pin icon shows on the guest row and the table on the floor plan.
- A pinned guest moved by hand takes their pin with them **(my call)**: pins constrain the engine, never the person.

### 6. After the plan

A new "yes" RSVP, or someone moved off a table by a decline, produces one nudge: "3 new yeses with no seat: seat them?" Running it is *unseated only*. Nobody seated moves.

### 7. Adjustability and undo

The engine writes table assignments through the existing `seatingWrites`, so drag, swap, snapshots, warnings, place cards and exports all work. One undo step per run. A snapshot is taken automatically before a full re-seat **(my call)**.

## Testing

- **Properties, on fixture weddings:** capacity never exceeded; no apart pair shares a table; pins never move; frozen guests never move; same seed, same plan.
- **Quality:** on each fixture the engine's score is at least the current greedy seater's, and a whole group that fits a table is on one table.
- **Privacy:** the existing outgoing-payload test is extended to cover the brief and the narration facts.
- **Eval set:** scripted interview scenarios with expected rules.

## Build stages **(my call)**

1. Brief slice and contract change, with preservation tests.
2. `groupingReport` and its nudge.
3. Engine, with the property tests; swap it in for `bestTable`.
4. Pins: model, pin box, floor-plan icon.
5. Interview cards and the `brief` draft kind.
6. Variants, narration and offers; the new-RSVP nudge.

## Left to the builder

Exact weights; the iteration budget and restart count; where distance between tables is measured from (centre to centre, scaled by the room); the card layouts; the wording of the boilerplate questions; how a zone or door is named in a rule.
