import type { Knotwork } from "@jfrusher/knotwork";
import { hhmm } from "@/lib/dates";
import { newId } from "@/lib/model/ids";
import { dayPlaces, guestName, isComing, publishDay, readBar, readBoxes, readCrew, readGuests, readSeating, readTimeline } from "@/lib/model/slices";
import type { Place } from "@/lib/model/slices";
import type { BlockSpan, Box } from "@/lib/model/types";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { DEFAULT_BLOCK_OUTPUTS } from "@/apps/timeline/core/model/defaults";
import { addJob } from "@/lib/model/crewActions";
import { addBox, addItem } from "@/lib/boxes/actions";
import { longDate } from "@/lib/dates";
import { changeTeam, type TeamMoney } from "@/lib/money/edit";
import type { ActionPlan, Step } from "./actions";
import { briefWrite, readSeatingBrief, type NewRule, type Rule, WISHES } from "@/lib/seating/brief";
import { fold } from "./mentions";
import { MAX_JOBS } from "./drafts";
import { cashIn } from "@/lib/money/pounds";

/**
 * Charis making things in the other tools: moments on the Timeline, the
 * drinks calculator filled in, boxes for each place on the day. Like every
 * action, worked out here from the wedding as it is; the model only drafts
 * the moments' words and times, and the person sees each step before Apply.
 */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const LAST_MOMENT_MIN = 30;

// ── The Timeline ─────────────────────────────────────────────────────────────

/** Moments Charis drafted, as blocks pinned to their times; each runs until the next one. Ones the day has already are left out. */
export function addMoments(doc: Knotwork, drafted: Array<[time: string, label: string]>, leave: Set<string>): ActionPlan | null {
  const timeline = readTimeline(doc);
  const have = new Set(timeline.blocks.map((block) => fold(block.label.trim())));
  const moments: Array<{ at: number; label: string }> = [];
  for (const [time, written] of drafted) {
    const clock = CLOCK.exec(time.trim());
    const label = written.trim().slice(0, 80);
    if (!clock || !label || have.has(fold(label)) || leave.has(label)) continue;
    have.add(fold(label));
    moments.push({ at: Number(clock[1]) * 60 + Number(clock[2]), label });
  }
  if (moments.length === 0) return null;
  moments.sort((a, b) => a.at - b.at);

  const lane = timeline.lanes[0]!;
  const blocks = moments.map(({ at, label }, i) => ({
    id: newId("blk"),
    label,
    durationMin: Math.max(5, (moments[i + 1]?.at ?? at + LAST_MOMENT_MIN) - at),
    anchorMin: at,
    gapMin: 0,
    bufferMin: 0,
    lane,
    tags: [],
    location: "",
    notes: "",
    outputs: [...DEFAULT_BLOCK_OUTPUTS],
  }));
  const next = { ...timeline, blocks: [...timeline.blocks, ...blocks] };
  return {
    id: "add-moments",
    kind: "write",
    title: `Add ${plural(blocks.length, "moment")} to your Timeline`,
    verb: blocks.length === 1 ? "Add it" : `Add all ${blocks.length}`,
    done: `Added ${plural(blocks.length, "moment")} to the Timeline`,
    steps: blocks.map((block) => ({ key: block.label, name: block.label, to: hhmm(block.anchorMin), why: `${block.durationMin} min, on the Timeline` })),
    slices: () => [
      ["timeline", next],
      ["day", publishDay(doc, next)],
    ],
  };
}

/** Jobs Charis drafted for blocks already on the day, each with nobody on it yet: who does it is the couple's to decide. A block that is not there, or a job the block has already, is left out. */
export function addJobs(doc: Knotwork, drafted: Array<[block: string, label: string]>, leave: Set<string>): ActionPlan | null {
  const blocks = readTimeline(doc).blocks;
  const crew = readCrew(doc);
  const have = new Set(crew.jobs.map((job) => `${job.blockId}>${fold(job.label.trim())}`));
  const added: Array<{ block: string; blockId: string; label: string }> = [];
  for (const [named, written] of drafted) {
    const block = blocks.find((b) => fold(b.label.trim()) === fold(named.trim()));
    const label = written.trim().slice(0, 120);
    const key = block && `${block.id}>${fold(label)}`;
    if (!block || !label || have.has(key!)) continue;
    have.add(key!);
    if (leave.has(`${block.label}>${label}`)) continue;
    added.push({ block: block.label, blockId: block.id, label });
  }
  if (added.length === 0) return null;
  const kept = added.slice(0, MAX_JOBS);
  const next = kept.reduce((sofar, job) => addJob(sofar, job.blockId, job.label), crew);
  return {
    id: "add-jobs",
    kind: "write",
    title: `Add ${plural(kept.length, "job")} to your Delegation`,
    verb: kept.length === 1 ? "Add it" : `Add all ${kept.length}`,
    done: `Added ${plural(kept.length, "job")} to Delegation`,
    steps: kept.map((job) => ({ key: `${job.block}>${job.label}`, name: job.label, to: job.block, why: "nobody on it yet" })),
    slices: () => [["crew", next]],
  };
}

// ── The drinks calculator ────────────────────────────────────────────────────

const RECEPTION = /drinks|reception|cocktail|canap/i;
const MEAL = /dinner|breakfast|meal|supper|banquet/i;
const EVENING = /evening|first dance|party|dancing|disco|band|dj\b/i;

/** The day's blocks in order, by when they start. */
const inOrder = (doc: Knotwork) => [...dayPlaces(doc)].sort(([, a], [, b]) => a.startMin - b.startMin);

/** Where the drinks reception and the evening are on the Timeline, by what the blocks are called. */
function spansFromTheDay(doc: Knotwork): Partial<Record<"reception" | "evening", BlockSpan>> {
  const day = inOrder(doc);
  const found: Partial<Record<"reception" | "evening", BlockSpan>> = {};
  const start = day.findIndex(([, place]) => RECEPTION.test(place.label));
  if (start !== -1) {
    const meal = day.findIndex(([, place], i) => i > start && MEAL.test(place.label));
    found.reception = { from: day[start]![0], to: day[meal === -1 ? start : meal - 1]![0] };
  }
  const evening = day.findIndex(([, place]) => EVENING.test(place.label));
  if (evening !== -1) found.evening = { from: day[evening]![0], to: day.at(-1)![0] };
  return found;
}

/** The drinks calculator from what the wedding knows: the guest list's count, and the reception's and evening's hours from the Timeline. */
export function fillBar(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  const bar = readBar(doc);
  const coming = Object.values(readGuests(doc)).filter(isComing).length;
  const places = dayPlaces(doc);
  const steps: Step[] = [];
  let next = bar;

  if (coming > 0 && bar.people !== null && bar.people !== coming && !leave.has("people")) {
    next = { ...next, people: null };
    steps.push({ key: "people", name: "Guests", to: `${coming} coming`, why: `from your guest list, not the ${bar.people} typed; it follows the list from now on` });
  }
  const spans = spansFromTheDay(doc);
  for (const part of ["reception", "evening"] as const) {
    const span = spans[part];
    if (!span || bar.spans[part] || leave.has(part)) continue;
    const from = places.get(span.from)!;
    const to = places.get(span.to)!;
    next = { ...next, spans: { ...next.spans, [part]: span } };
    steps.push({
      key: part,
      name: part === "reception" ? "Drinks reception" : "Evening",
      to: from === to ? from.label : `${from.label} to ${to.label}`,
      why: `${hours(from, to)} hours, from your Timeline; moving those blocks moves the drinks`,
    });
  }
  if (steps.length === 0) return null;
  return {
    id: "fill-bar",
    kind: "write",
    title: "Fill in the drinks calculator from your wedding",
    verb: steps.length === 1 ? "Fill it in" : `Fill in all ${steps.length}`,
    done: "Filled in the drinks calculator",
    steps,
    slices: () => [["bar", next]],
  };
}

const hours = (from: Place, to: Place) => Math.round(((to.endMin - from.startMin) / 60) * 2) / 2;

// ── Boxes ────────────────────────────────────────────────────────────────────

/** What a place usually needs, by what happens there. */
const PACKS: Array<[RegExp, (tables: number) => string[]]> = [
  [/prep|getting ready|bridal|groom/i, () => ["Emergency kit: plasters, safety pins, painkillers", "Steamer", "Phone chargers", "Snacks and water"]],
  [/ceremony|vows|service|wedding/i, () => ["The rings", "Vows and readings", "Any paperwork the ceremony needs"]],
  [RECEPTION, () => ["Signs", "Guest book and pens"]],
  [MEAL, (tables) => ["Table plan", "Place cards", tables > 0 ? `Table numbers, 1 to ${tables}` : "Table numbers", "Card box"]],
  [/cake/i, () => ["Cake knife and server"]],
  [EVENING, () => ["Favours"]],
];

/** A box for each place on the day that has none, set to its first moment there, with what that place usually needs. */
export function seedBoxes(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  const boxes = readBoxes(doc);
  const places = dayPlaces(doc);
  const tables = Object.keys(readSeating(doc).tables).length;
  const covered = new Set(
    boxes.boxes.flatMap((box: Box) => [fold(box.name.trim()), box.blockId ? fold(places.get(box.blockId)?.location ?? "") : ""]).filter(Boolean),
  );

  const at = new Map<string, { blockId: string; place: Place; labels: string[] }>();
  for (const [blockId, place] of inOrder(doc)) {
    const where = fold(place.location);
    if (!where || covered.has(where)) continue;
    if (!at.has(where)) at.set(where, { blockId, place, labels: [] });
    at.get(where)!.labels.push(place.label);
  }

  let next = boxes;
  const steps: Step[] = [];
  for (const { blockId, place, labels } of at.values()) {
    if (leave.has(place.location)) continue;
    const items = [...new Set(PACKS.filter(([test]) => labels.some((label) => test.test(label))).flatMap(([, list]) => list(tables)))];
    const added = addBox(next, { name: place.location, blockId });
    const box = added.boxes.at(-1)!;
    next = items.reduce((sofar, item) => addItem(sofar, box.id, item), added);
    steps.push({
      key: place.location,
      name: `Box ${box.number}: ${place.location}`,
      to: `${place.label}, ${hhmm(place.startMin)}`,
      why: items.length ? items.join(", ") : "empty, for you to fill",
    });
  }
  if (steps.length === 0) return null;
  return {
    id: "seed-boxes",
    kind: "write",
    title: `Make ${plural(steps.length, "box", "boxes")} for the places on your day`,
    verb: steps.length === 1 ? "Make it" : `Make all ${steps.length}`,
    done: `Made ${plural(steps.length, "box", "boxes")}`,
    steps,
    slices: () => [["boxes", next]],
  };
}

// ── A supplier's quote, into Money ───────────────────────────────────────────

/**
 * The figures Charis read from a quote, onto the supplier's row in Money.
 * The supplier is a team's id, or the name she read: matched to a team by its
 * name, either way round ("florist" finds "Florist", "Bloom Florals" finds
 * "Bloom Florals (flowers)"). No team, or two, and there is nothing to offer.
 */
export function readQuote(doc: Knotwork, quote: Record<string, string>, leave: Set<string>): ActionPlan | null {
  const cash = cashIn(doc.event);
  const teams = readCrew(doc).teams;
  const named = fold((quote["supplier"] ?? "").trim());
  const byName = named.length < 2 ? [] : teams.filter((team) => fold(team.name).includes(named) || named.includes(fold(team.name)));
  const team = teams.find((t) => t.id === quote["supplier"]) ?? (byName.length === 1 ? byName[0] : undefined);
  if (!team) return null;

  const figure = (value: string | undefined) => (value && /^\d+(\.\d{1,2})?$/.test(value) ? Number(value) : null);
  const cost = figure(quote["cost"]);
  const deposit = figure(quote["deposit"]);
  const due = /^\d{4}-\d{2}-\d{2}$/.test(quote["due"] ?? "") ? quote["due"]! : null;
  const change: TeamMoney = {};
  const steps: Step[] = [];
  if (cost !== null && !leave.has("cost")) {
    change.cost = cost;
    steps.push({ key: "cost", name: "Cost", to: cash(cost), why: team.cost === null ? "None agreed yet" : `Was ${cash(team.cost)}` });
  }
  if (deposit !== null && !leave.has("deposit")) {
    change.deposit = deposit;
    steps.push({ key: "deposit", name: "Deposit", to: cash(deposit), why: team.deposit === null ? "None set yet" : `Was ${cash(team.deposit)}` });
  }
  if (due !== null && !leave.has("due")) {
    change.balanceDueOn = due;
    steps.push({ key: "due", name: "Balance due", to: longDate(due), why: team.balanceDueOn ? `Was ${longDate(team.balanceDueOn)}` : "No date yet" });
  }
  if (steps.length === 0) return null;
  return {
    id: "read-quote",
    kind: "write",
    title: `Put ${team.name}'s quote into Money`,
    verb: "Put it in",
    done: `Put ${team.name}'s quote into Money`,
    steps,
    slices: (raw) => [["crew", changeTeam((raw["crew"] ?? {}) as Record<string, unknown>, team.id, change)]],
  };
}

// ── Seating wishes ───────────────────────────────────────────────────────────

const KIDS = { "with-parents": "Children sit with their parents", "kids-table": "Children sit at a kids' table", either: "Children sit wherever works best" } as const;
const SIDES = { mix: "Mix the two sides", keep: "Keep each side together" } as const;

/** What each weighted rule says, after the guests it is about. */
const WISH_WORDS: Record<string, (what: { tables: string; others: string; max: number }) => string> = {
  onTables: ({ tables }) => `on ${tables}`,
  notOnTables: ({ tables }) => `not on ${tables}`,
  nearTables: ({ tables }) => `near ${tables}`,
  sameTable: () => "together",
  spreadOut: () => "spread across different tables",
  nearEachOther: () => "on neighbouring tables",
  nearTopTable: () => "near the top table",
  awayFromTopTable: () => "away from the top table",
  farApart: ({ others }) => `far from ${others}`,
  maxPerTable: ({ max }) => `no more than ${max} to a table`,
  nextTo: () => "next to each other",
  atLeast: ({ others, max }) => `at least ${max} of them with ${others}`,
};

/** How much a wish matters, in words. */
const mattering = (weight: number) => (weight >= 9 ? "very strongly" : weight >= 6 ? "strongly" : weight >= 3 ? "fairly" : "a little");

/** A seating rule in words: who or what, and where to. Shown, never sent. */
export function describeRule(doc: Knotwork, rule: NewRule): { name: string; to: string | null } {
  const guests = readGuests(doc);
  const { zones, tables } = readSeating(doc);
  const names = (ids: string[]) => ids.map((id) => (guests[id] ? guestName(guests[id]!) : "A guest")).join(", ");
  return rule.kind === "kids" ? { name: KIDS[rule.mode], to: null }
    : rule.kind === "sides" ? { name: SIDES[rule.mode], to: null }
    : rule.kind === "topTable" ? { name: names(rule.guestIds), to: "the top table" }
    : rule.kind === "eachFamily" ? { name: "Each family", to: `together${rule.guestIds.length ? `, except ${names(rule.guestIds)}` : ""} (${mattering(rule.weight)})` }
    : "weight" in rule ? { name: names(rule.guestIds), to: `${WISH_WORDS[rule.kind]({ tables: "tableIds" in rule ? rule.tableIds.map((id) => tables[id]?.label ?? "a table").join(", ") : "", others: "otherIds" in rule ? names(rule.otherIds) : "", max: "max" in rule ? rule.max : 0 })} (${mattering(rule.weight)})` }
    : { name: names(rule.guestIds), to: `${rule.kind === "nearZone" ? "near" : "away from"} ${zones[rule.zoneId]?.label ?? "a zone"}` };
}

/** Wishes Charis drafted in the couple's words, added to what the seating plan is told. Ones already there are left out. */
export function saveBrief(doc: Knotwork, drafted: NewRule[], leave: Set<string>): ActionPlan | null {
  const brief = readSeatingBrief(doc);
  const seen = new Set(brief.rules.map((r) => JSON.stringify({ ...r, by: WISHES })));
  // The latest kids or sides rule is the one in force, so only it counts as already there.
  const inForce = new Map<string, string>();
  for (const r of brief.rules) if (r.kind === "kids" || r.kind === "sides") inForce.set(r.kind, r.mode);
  const fresh: Array<{ key: string; rule: Rule }> = [];
  drafted.forEach((rule, i) => {
    const made = { ...rule, by: WISHES } as Rule;
    if (leave.has(String(i))) return;
    if (made.kind === "kids" || made.kind === "sides") {
      if (inForce.get(made.kind) === made.mode) return;
      inForce.set(made.kind, made.mode);
    } else {
      const same = JSON.stringify(made);
      if (seen.has(same)) return;
      seen.add(same);
    }
    fresh.push({ key: String(i), rule: made });
  });
  if (fresh.length === 0) return null;

  const next = { ...brief, rules: [...brief.rules, ...fresh.map((f) => f.rule)] };
  return {
    id: "save-brief",
    kind: "write",
    title: `Tell the seating plan ${plural(fresh.length, "wish", "wishes")}`,
    verb: fresh.length === 1 ? "Save it" : `Save all ${fresh.length}`,
    done: `Saved ${plural(fresh.length, "seating wish", "seating wishes")}`,
    steps: fresh.map(({ key, rule }) => ({ key, ...describeRule(doc, rule), why: "kept in your seating answers" })),
    slices: (raw) => [briefWrite(raw, next)],
  };
}
