import { z } from "zod";
import { offerIn } from "./actions";
import { nextIn } from "./next";
import { briefSchema, briefProblems, briefReply, MOMENTS, momentProblems, momentsReply, JOBS, jobProblems, jobsReply, type JobsDraft, NUDGE, nudgeProblems, nudgeReply, QUOTE, quoteProblems, quoteReply, type QuoteDraft, TASKS, taskProblems, tasksReply, type BriefDraft, type Facts, type MomentsDraft, type NudgeDraft, type TasksDraft } from "./drafts";
import { routerPrompt, systemPrompt } from "./prompt";
import { complete, ProviderError, stream, type Ask, type Key, type Message, type Schema, type Usage } from "./provider";
import { focus, SKILLS, skillsFor, type SkillId, type Wedding } from "./skills";
import { SITE, siteProblems, siteReply, siteSentSchema, siteWords, type SiteDraft, type SiteFacts } from "./site";
import { STYLES, styleProblems, styleReply, styleSentSchema, type StyleDraft, type StyleFacts } from "./style";
import { ripple, rippleLines } from "./ripple";
import { showsIn } from "./show";

/**
 * One turn of Charis, from question to answer, as a chain of small steps:
 *
 * 1. Route: unless the couple picked a skill, the small model picks one from
 *    the conversation alone (no wedding data), into a fixed list.
 * 2. Focus: the skill's part of the wedding and its own instructions.
 * 3. Answer: words streamed as they come, or for a plan, a JSON draft the code
 *    checks, sends back once with what is wrong, and turns into the offer.
 * 4. Guard: an offer in streamed words is held until it is whole and kept only
 *    if the app has that offer to make, with guests and tables that exist.
 *
 * What happens is sent as it happens, one JSON event per line, so the person
 * watches her work rather than a spinner.
 */
export type HarnessEvent = { step: string } | { skill: SkillId } | { text: string } | { error: string };

/** The parts of the wedding the harness itself reads. The rest goes to the model as sent. */
export const weddingSchema = z.looseObject({
  date: z.string(),
  venue: z.string(),
  couple: z.array(z.string()),
  site: siteSentSchema,
  style: styleSentSchema,
  now: z.object({ date: z.string(), time: z.string() }),
  counts: z.looseObject({ waiting: z.number(), yes: z.number(), dietary: z.record(z.string(), z.number()) }),
  guests: z.looseObject({ rows: z.array(z.array(z.string().nullable())) }),
  tables: z.array(z.looseObject({ label: z.string(), capacity: z.number(), seated: z.number() })),
  money: z.looseObject({
    budget: z.number().nullable(),
    committed: z.number(),
    left: z.number().nullable(),
    drinksEstimate: z.number().nullable(),
    suppliers: z.array(z.looseObject({ code: z.string() })),
  }),
  laid: z.looseObject({ setups: z.array(z.looseObject({ code: z.string() })), readyMade: z.array(z.looseObject({ id: z.string() })) }).nullable(),
  actions: z.array(z.object({ id: z.string(), does: z.string() })),
  day: z.array(z.looseObject({ time: z.string(), what: z.string(), jobs: z.array(z.looseObject({ code: z.string() })) })),
  helpers: z.array(z.string()),
  boxes: z.array(z.looseObject({ number: z.number() })),
  ceremony: z.array(z.looseObject({ group: z.string() })),
  plan: z.looseObject({ zones: z.array(z.string()) }),
  checklist: z.looseObject({
    overdue: z.array(z.looseObject({ task: z.string() })),
    comingUp: z.array(z.looseObject({ task: z.string() })),
    later: z.array(z.looseObject({ task: z.string() })),
    undated: z.array(z.looseObject({ task: z.string() })),
  }),
  photos: z.array(z.looseObject({ photo: z.string() })),
});
type Sent = z.infer<typeof weddingSchema>;

export interface Turn {
  /** Whose key each call goes out on. */
  key: Key;
  wedding: Sent;
  page: string;
  messages: Message[];
  /** Asked by the wedding's planner or their assistant, not one of the couple. */
  planner?: boolean;
  /** Their wedding has the new seating, so seating wishes can be of the later kinds. */
  richer?: boolean;
  /** The skill the couple chose, if they did. */
  skill?: SkillId;
  /** Told what each call to the provider cost: `call` is the skill, or the step ("route", "money:change"). */
  meter: (call: string, usage: Usage) => void;
  /** Told when a call waits out the provider's short pause. */
  pause: (seconds: number) => void;
}

/** How many of the latest messages the router reads, and how much of each. */
const ROUTER_MESSAGES = 4;
const ROUTER_CHARS = 600;

/**
 * The latest messages as one quoted transcript, for the small model to read about.
 * Given them as a live chat, it took "can you do the first one?" as its own to do and
 * called a tool it does not have: about one pick in three failed, in the eval; quoted, none did.
 */
function transcript(turn: Turn): Message {
  const said = turn.messages.slice(-ROUTER_MESSAGES).map((m) => `${m.role === "user" ? "Person" : "Charis"}: ${m.content.slice(0, ROUTER_CHARS)}`);
  // What they opened with, where a session's aim usually is ("tonight, only the music"), once it is past the latest few.
  const opening = turn.messages.slice(0, -ROUTER_MESSAGES).find((m) => m.role === "user");
  return { role: "user", content: [...(opening ? [`Person, at the start: ${opening.content.slice(0, ROUTER_CHARS)}`, "…"] : []), ...said].join("\n\n") };
}

/** The most a small model's pick may cost, thinking included: a word of JSON. */
const PICK_MAX = 512;
/** The most a checked plan may cost, thinking included. */
const DRAFT_MAX = 4096;

/** A call to the provider, its cost told to the turn's meter as `call`. */
const asking = (turn: Turn, call: string, model: Ask["model"], effort: Ask["effort"], max: number): Ask => ({
  model,
  effort,
  max,
  meter: (usage) => turn.meter(call, usage),
  pause: turn.pause,
});

export function answer(turn: Omit<Turn, "pause">, log: (error: unknown) => void): ReadableStream<string> {
  return events((send, pause) => run({ ...turn, pause }, send), log);
}

/** `work` as a stream of events, one a line, with its failures said in words. */
export function events(
  work: (send: (event: HarnessEvent) => void, pause: (seconds: number) => void) => Promise<void>,
  log: (error: unknown) => void,
): ReadableStream<string> {
  // The reader has gone (Stop, or the tab closed): stop asking the provider for words nobody will read.
  let gone = false;
  return new ReadableStream<string>({
    cancel() {
      gone = true;
    },
    async start(controller) {
      const send = (event: HarnessEvent) => {
        if (gone) throw new Error("The reader left");
        controller.enqueue(`${JSON.stringify(event)}\n`);
      };
      try {
        await work(send, (seconds) => send({ step: `Catching my breath, back in ${seconds} seconds` }));
      } catch (error) {
        if (gone) return;
        const resting = error instanceof ProviderError && error.resting;
        const keyRefused = error instanceof ProviderError && (error.status === 401 || error.status === 403);
        if (!resting) log(error);
        send({
          error: resting
            ? "Charis is resting. Try again in a few minutes."
            : keyRefused
              ? "The AI service refused the key. If it is your own, check it in Settings, under Charis."
              : "Something went wrong. Please try again.",
        });
      }
      controller.close();
    },
  });
}

async function run(turn: Turn, send: (event: HarnessEvent) => void) {
  let skill = turn.skill;
  if (!skill) {
    send({ step: "Working out how best to help" });
    skill = await route(turn);
  }
  send({ skill });
  const spec = SKILLS[skill];
  send({ step: spec.steps[0]! });

  // The page and the time go with the question, after all that stays the same, so the provider can reuse the rest.
  const question = turn.messages.at(-1)!;
  const chat: Message[] = [
    { role: "system", content: systemPrompt(skill, JSON.stringify(focus(turn.wedding as unknown as Wedding, skill)), turn.planner, turn.richer) },
    ...turn.messages.slice(0, -1),
    { ...question, content: `[${turn.page} page · ${turn.wedding.now.date} ${turn.wedding.now.time}]\n${question.content}` },
  ];
  const facts: Facts = {
    today: turn.wedding.now.date,
    date: turn.wedding.date,
    day: turn.wedding.day,
    zones: turn.wedding.plan.zones,
    tables: turn.wedding.tables.map((t) => t.label),
    codes: new Set(turn.wedding.guests.rows.map((row) => row[0]!).concat(codesIn(JSON.stringify(turn.wedding)))),
  };

  if (spec.draft === "tasks") {
    send({ step: spec.steps[1]! });
    const draft = await drafted<TasksDraft>(turn, skill, chat, TASKS, (d) => [...taskProblems(d, facts).values()], send);
    send({ step: spec.steps[2]! });
    send({ text: tasksReply(draft, facts) });
  } else if (spec.draft === "moments") {
    send({ step: spec.steps[1]! });
    const draft = await drafted<MomentsDraft>(turn, skill, chat, MOMENTS, (d) => [...momentProblems(d, facts).values()], send);
    send({ step: spec.steps[2]! });
    send({ text: momentsReply(draft, facts) });
  } else if (spec.draft === "jobs") {
    send({ step: spec.steps[1]! });
    const draft = await drafted<JobsDraft>(turn, skill, chat, JOBS, (d) => [...jobProblems(d, facts).values()], send);
    send({ step: spec.steps[2]! });
    send({ text: jobsReply(draft, facts) });
  } else if (spec.draft === "brief") {
    send({ step: spec.steps[1]! });
    const draft = await drafted<BriefDraft>(turn, skill, chat, briefSchema(turn.richer ?? false), (d) => [...briefProblems(d, facts, turn.richer).values()], send);
    send({ step: spec.steps[2]! });
    send({ text: briefReply(draft, facts, turn.richer) });
  } else if (spec.draft === "quote") {
    send({ step: spec.steps[1]! });
    const draft = await drafted<QuoteDraft>(turn, skill, chat, QUOTE, quoteProblems, send);
    send({ step: spec.steps[2]! });
    send({ text: quoteReply(draft) });
  } else if (spec.draft === "site") {
    const { site, couple, date, venue } = turn.wedding;
    const off = { text: "Changing your website is turned off for me. You can turn it on in Settings, under Charis." };
    // With reading it turned off too, there is nothing to answer from.
    if (!site.mayChange && site.sections.length === 0) return send(off);
    // Only the couple's words, never her own from earlier: a fact she made up once would pass the second time.
    const known: SiteFacts = { site, couple, date, said: [venue, ...siteWords(site), ...turn.messages.flatMap((m) => (m.role === "user" ? [m.content] : []))] };
    send({ step: spec.steps[1]! });
    const draft = await drafted<SiteDraft>(turn, skill, chat, SITE, (d) => [...siteProblems(d, known).values()], send);
    send({ step: spec.steps[2]! });
    // Off for changes only: a question about it still gets its answer.
    send(!site.mayChange && draft.changes.length > 0 ? off : { text: siteReply(draft, known) });
  } else if (spec.draft === "style") {
    const { style, couple, date, venue } = turn.wedding;
    const off = { text: "Offering you styles is turned off for me. You can turn it on in Settings, under Charis." };
    // With reading it turned off too, or none saved, there is nothing to answer from.
    if (!style.mayChange && !style.now) return send(off);
    // Only the couple's words, as for the website.
    const known: StyleFacts = { style, couple, date, said: [venue, ...turn.messages.flatMap((m) => (m.role === "user" ? [m.content] : []))] };
    send({ step: spec.steps[1]! });
    const draft = await drafted<StyleDraft>(turn, skill, chat, STYLES, (d) => [...styleProblems(d, known).values()], send);
    send({ step: spec.steps[2]! });
    // Off for offers only: a question about the style they have still gets its answer.
    send(!style.mayChange && draft.styles.length > 0 ? off : { text: styleReply(draft, known) });
  } else if (spec.draft === "nudge") {
    if (turn.wedding.counts.waiting === 0) {
      send({ text: "Everyone has replied, so there is nobody to chase. That is a lovely place to be." });
      return;
    }
    send({ step: spec.steps[1]! });
    const draft = await drafted<NudgeDraft>(turn, skill, chat, NUDGE, nudgeProblems, send);
    send({ step: spec.steps[2]! });
    send({ text: nudgeReply(draft) });
  } else {
    // A what-if: the small model reads the change asked about, the app works out what follows, she says it.
    const change = spec.facts === "ripple" ? await guestChange(turn, send, spec.steps[1]!) : 0;
    if (change !== 0) {
      send({ step: spec.steps[2]! });
      chat[0] = { role: "system", content: `${chat[0]!.content}\n\n## The ripple of ${change > 0 ? "+" : ""}${change} guests, worked out by the app\n${rippleLines(ripple(turn.wedding, change), (amount) => amount.toLocaleString("en-GB")).map((line) => `- ${line}`).join("\n")}` };
    }
    const words = (await stream(turn.key, chat, asking(turn, skill, spec.model, spec.effort, spec.max))).pipeThrough(offerGuard(spec.readOnly ? { ...turn.wedding, actions: [] } : turn.wedding)).getReader();
    try {
      for (;;) {
        const { done, value } = await words.read();
        if (done) break;
        send({ text: value });
      }
    } finally {
      // Closes the provider's connection if we stopped early; a finished stream ignores it.
      void words.cancel();
    }
    // The card to turn the number up and down, from the app, not the model.
    if (change !== 0) send({ text: `\n[[ripple:${change}]]` });
  }
}

/** How many guests the latest message adds (or, below 0, removes): 0 when it names no number. */
async function guestChange(turn: Turn, send: (event: HarnessEvent) => void, step: string): Promise<number> {
  send({ step });
  const schema: Schema = {
    name: "change",
    schema: { type: "object", additionalProperties: false, required: ["guests"], properties: { guests: { type: "integer" } } },
  };
  const { guests } = await complete<{ guests: number }>(
    turn.key,
    [
      {
        role: "system",
        content:
          'How many guests would the person\'s latest message, in the conversation below, add to the wedding? A positive number to add, negative to remove, 0 if it names no number. "Invite 10 more" is 10; "cut 15 from the list" is -15; "what if it was smaller?" is 0.',
      },
      transcript(turn),
    ],
    asking(turn, "whatif:change", "small", "low", PICK_MAX),
    schema,
  );
  return Number.isInteger(guests) ? Math.max(-MAX_CHANGE, Math.min(MAX_CHANGE, guests)) : 0;
}

/** The most a what-if moves the list by: past it is a different wedding. */
const MAX_CHANGE = 500;

/** The small model's pick of skill, from the conversation alone. Strict mode keeps it to the list. */
export async function route(turn: Turn): Promise<SkillId> {
  const schema: Schema = {
    name: "route",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["skill"],
      properties: { skill: { type: "string", enum: skillsFor(turn.wedding.laid !== null) } },
    },
  };
  const { skill } = await complete<{ skill: SkillId }>(
    turn.key,
    [{ role: "system", content: routerPrompt(turn.wedding.now.date === turn.wedding.date, turn.wedding.laid !== null) }, transcript(turn)],
    asking(turn, "route", "small", "low", PICK_MAX),
    schema,
  );
  return skill;
}

/** A draft, and if it does not check out, once more with what is wrong. */
async function drafted<T>(
  turn: Turn,
  skill: SkillId,
  chat: Message[],
  schema: Schema,
  problems: (draft: T) => string[],
  send: (event: HarnessEvent) => void,
): Promise<T> {
  const first = await complete<T>(turn.key, chat, asking(turn, `${skill}:draft`, "big", "medium", DRAFT_MAX), schema);
  const wrong = problems(first);
  if (wrong.length === 0) return first;
  send({ step: "Putting right what didn't check out" });
  return complete<T>(
    turn.key,
    [
      ...chat,
      { role: "assistant", content: JSON.stringify(first) },
      { role: "user", content: `Some of that does not check out:\n- ${wrong.join("\n- ")}\nSend the whole answer again, put right.` },
    ],
    asking(turn, `${skill}:repair`, "big", "medium", DRAFT_MAX),
    schema,
  );
}

function codesIn(text: string): string[] {
  return text.match(/\b[GPCS]\d+\b/g) ?? [];
}

/** How a tag begins. Ripple and style are the app's own, never hers: they are listed so the check drops them. */
const TAGS = ["[[action:", "[[show:", "[[next:", "[[ripple:", "[[style:"];

/**
 * Tags in streamed words, held back until whole and checked: an action the
 * app is offering now, with only the guests and tables that exist, or a part
 * of the wedding to show, a table by its label as the app has it, a guest's seat, a supplier or a helper by a code that exists, a box by its
 * number, a way of laying tables by its code, a dietary need someone has, or the ceremony when there is one. Any other
 * tag is dropped. A "[[" that does not begin one is just words.
 */
export function offerGuard(wedding: Sent): TransformStream<string, string> {
  const offered = new Set(wedding.actions.map((action) => action.id));
  const guests = new Set(wedding.guests.rows.map((row) => row[0]));
  const suppliers = new Set(wedding.money.suppliers.map((supplier) => supplier.code));
  const helpers = new Set(wedding.helpers);
  const boxes = new Set(wedding.boxes.map((box) => box.number));
  const jobs = new Set(wedding.day.flatMap((part) => part.jobs.map((job) => job.code)));
  const diets = new Set(Object.keys(wedding.counts.dietary));
  const labels = new Map(wedding.tables.map((table) => [table.label.trim().toLowerCase(), table.label]));
  const tables = new Set(labels.keys());
  const setups = new Set(wedding.laid?.setups.map((setup) => setup.code));
  const ways = new Set([...setups, ...(wedding.laid?.readyMade.map((way) => way.id) ?? [])]);
  const { checklist } = wedding;
  const tasks = new Set([...checklist.overdue, ...checklist.comingUp, ...checklist.later, ...checklist.undated].map((t) => t.task).map((t) => t.toLowerCase()));
  const checked = (tag: string) => {
    // A follow-up for the box: only about people who exist.
    if (tag.startsWith("[[next:")) {
      const next = nextIn(tag);
      return next && codesIn(next).every((code) => guests.has(code)) ? `[[next:${next}]]` : "";
    }
    const [show] = showsIn(tag);
    if (show) {
      if (show.kind === "seat") return guests.has(show.code) ? `[[show:seat:${show.code}]]` : "";
      if (show.kind === "supplier") return suppliers.has(show.code) ? `[[show:supplier:${show.code}]]` : "";
      if (show.kind === "helper") return helpers.has(show.code) ? `[[show:helper:${show.code}]]` : "";
      if (show.kind === "box") return boxes.has(show.number) ? `[[show:box:${show.number}]]` : "";
      if (show.kind === "diet") return diets.has(show.key) ? `[[show:diet:${show.key}]]` : "";
      if (show.kind === "household") return guests.has(show.code) ? `[[show:household:${show.code}]]` : "";
      if (show.kind === "job") return jobs.has(show.code) ? `[[show:job:${show.code}]]` : "";
      if (show.kind === "setup") return setups.has(show.code) ? `[[show:setup:${show.code}]]` : "";
      if (show.kind === "guide") return `[[show:guide:${show.id}]]`;
      if (show.kind === "photos") return wedding.photos.length ? "[[show:photos]]" : "";
      // Nothing to walk, nothing to show.
      if (show.kind === "ceremony") return wedding.ceremony.length ? "[[show:ceremony]]" : "";
      if (show.kind !== "table") return `[[show:${show.kind}]]`;
      const label = labels.get(show.label.toLowerCase());
      return label ? `[[show:table:${label}]]` : "";
    }
    const offer = offerIn(tag);
    if (!offer || !offered.has(offer.id)) return "";
    if (offer.id === "tick-tasks") {
      const named = offer.pins.filter(([task]) => tasks.has(task.toLowerCase())).map(([task]) => `|${task}`);
      return named.length ? `[[action:tick-tasks${named.join("")}]]` : "";
    }
    if (offer.id === "lay-tables") {
      const lays = offer.pins.filter(([way, table]) => ways.has(way) && (table === "" || tables.has(table.toLowerCase())));
      // All or nothing: "every table formal" without its "but the kids' one" is not what was asked.
      return lays.length && lays.length === offer.pins.length ? `[[action:lay-tables${lays.map(([way, table]) => `|${way}${table && `>${table}`}`).join("")}]]` : "";
    }
    const pins = offer.pins.filter(([code, table]) => guests.has(code) && tables.has(table.toLowerCase()));
    return `[[action:${offer.id}${pins.map(([code, table]) => `|${code}>${table}`).join("")}]]`;
  };

  let held = "";
  return new TransformStream({
    transform(chunk, out) {
      held += chunk;
      for (;;) {
        const start = held.indexOf("[[");
        if (start === -1) {
          // A lone "[" at the end may be the start of one.
          const keep = held.endsWith("[") ? 1 : 0;
          if (held.length > keep) out.enqueue(held.slice(0, held.length - keep));
          held = held.slice(held.length - keep);
          return;
        }
        if (start > 0) out.enqueue(held.slice(0, start));
        held = held.slice(start);
        if (!TAGS.some((tag) => held.startsWith(tag))) {
          // Too short to tell yet: wait for more. Otherwise it is not a tag, and holding it would swallow the rest of the answer.
          if (held.length < 9 && TAGS.some((tag) => tag.startsWith(held))) return;
          // One bracket only: the next may begin a real tag, which must still be checked.
          out.enqueue("[");
          held = held.slice(1);
          continue;
        }
        const end = held.indexOf("]]");
        if (end === -1) return;
        const tag = checked(held.slice(0, end + 2));
        if (tag) out.enqueue(tag);
        held = held.slice(end + 2);
      }
    },
    flush(out) {
      // An offer cut off mid-way is no offer; a "[[" that never became one is words.
      if (held && !TAGS.some((tag) => held.startsWith(tag))) out.enqueue(held);
    },
  });
}
