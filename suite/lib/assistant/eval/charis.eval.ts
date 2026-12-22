import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { assistantContext, reveal } from "../context";
import { answer, route, type HarnessEvent } from "../harness";
import { redact } from "../mentions";
import { ProviderError, type Message, type Usage } from "../provider";
import { lastFew, withEarlier } from "@/components/charis/useCharis";
import { SKILLS, type SkillId } from "../skills";

/**
 * Charis on the example wedding: real questions to the real provider, each
 * with facts her answer must hold, read back as the couple would read it.
 *
 *   GROQ_API_KEY=… npm run eval:charis
 *
 * The router is asked each routed question three times, alone; then every
 * question is answered by the skill it is for, so a wrong pick and a wrong
 * answer are told apart. EVAL_ONLY=guests,money runs just those skills'
 * questions (or those with the words given); EVAL_SMALL=guests answers them with the small model;
 * EVAL_SKIP_ROUTER=1 leaves the router out; EVAL_OUT=path writes every answer
 * and what it cost. Paced to stay inside the free tier's tokens a minute.
 */
interface Case {
  ask: string;
  /** Picked by the couple. Without it, the router picks, and it should pick one of `route`. */
  skill?: SkillId;
  route?: SkillId[];
  /** Each must be in the answer, any case, names shown. */
  has: string[];
  /** Must be in her words as sent: an offer or a card. */
  tag?: string;
  /** For questions on the day itself. */
  today?: string;
  time?: string;
  note?: string;
  /** The conversation before the question, as the browser sends it: the newest that fit, the rest in brief. */
  before?: Message[];
  /** Tasks on the checklist besides the example's: label, and whether it is done. */
  tasks?: Array<[string, boolean]>;
}

/** A long evening on the music, past the history cap: its aim, "only the music", is in the first message. */
const MUSIC = ["Book the band", "Choose the first dance song", "Write the do-not-play list", "Pick the ceremony music", "Choose the walk-out song"];
const advice = (task: string) =>
  `For ${task}, start with what the two of you already love and listen back to it together, then narrow it to three that suit the room and the moment. ` +
  "Think about tempo, length and whether older guests will know it; a live version can feel very different from the recording, so ask the band for theirs. " +
  "If you are torn between two, play both at the venue on your next visit, or ask the coordinator what has worked well in that room before. " +
  `Agree who has the final say, and set yourselves a date to decide by. When you have it, tell me and I will tick it off.\n(Offered to tick off: ${task}.)`;
const evening: Message[] = [
  { role: "user", content: "Tonight we only want to sort the music, nothing else. Can you help us work through the music tasks one by one?" },
  { role: "assistant", content: "Lovely, an evening on the music. Let's start with the band.\n(Offered to tick off: Book the band.)" },
  ...MUSIC.slice(0, 3).flatMap((task): Message[] => [
    { role: "user", content: `Ok help with "${task}"` },
    { role: "assistant", content: advice(task) },
    { role: "user", content: `We're torn on "${task}", what would you weigh up?` },
    { role: "assistant", content: advice(task) },
    { role: "user", content: `Done, we've sorted "${task}".` },
    { role: "assistant", content: `Well done, that's ${task} sorted. The button below ticks it off.\n(Offered to tick off: ${task}.)\n(They pressed it: Ticked off 1 task: ${task}.)` },
  ]),
];

const DAY = { today: "2028-06-01", time: "14:20" };

export const CASES: Case[] = [
  { ask: "I've booked the photographer, can you tick that off?", route: ["do"], has: [] },
  { ask: "Help me choose our colour palette", route: ["do"], has: [] },
  { ask: "Plan everything we need for the flowers", route: ["plan"], has: [] },
  { ask: "How many guests have said yes so far?", route: ["guests"], has: ["95"] },
  { ask: "Who hasn't replied yet?", route: ["guests", "chase"], has: ["Lindqvist", "Featherstonehaugh", "Nakamura", "Dubois", "MacIntyre"] },
  { ask: "How many vegans are coming?", skill: "guests", has: ["12"] },
  { ask: "Which table is Helen Morgan at?", route: ["guests", "seating"], has: ["Top table"] },
  { ask: "How many guests have declined?", skill: "guests", has: ["6"] },
  { ask: "How many of the guests who said yes need a halal meal?", skill: "guests", has: ["10"] },
  { ask: "Who still needs a table?", route: ["seating"], has: ["Thistlewood", "Pemberton-Blythe", "MacIntyre"] },
  { ask: "How many seats does the Top table have, and how many are taken?", skill: "seating", has: ["12", "8"] },
  { ask: "Does anyone know nobody at their table?", route: ["seating"], has: ["Nakamura"] },
  { ask: "Who is sitting at Table 3?", skill: "seating", has: ["Eleanor Abernathy", "Callum Whitlock", "Beatrix Abernathy"] },
  { ask: "How many tables and seats do we have?", skill: "seating", has: ["14", "116"] },
  { ask: "How much of the budget is left?", route: ["money"], has: ["8135"] },
  { ask: "What's the next payment due?", route: ["money"], has: ["Eleanor Vane Photography", "1350"] },
  { ask: "How much have we paid so far?", skill: "money", has: ["3325"] },
  { ask: "Roughly what will the drinks cost?", skill: "money", has: ["1206"] },
  { ask: "What's happening right now, and what's next?", route: ["day"], has: ["Confetti", "Drinks reception"], ...DAY },
  { ask: "Who's doing the buttonholes?", skill: "day", has: ["Ines Ashdown"], ...DAY },
  { ask: "What time do guests arrive?", skill: "day", has: ["13:00"], ...DAY },
  { ask: "Where is the drinks reception?", skill: "day", has: ["Lawn"], ...DAY },
  { ask: "When is the call to dinner?", skill: "day", has: ["16:45"], ...DAY },
  { ask: "How many days until the wedding?", route: ["talk", "day"], has: ["546"] },
  { ask: "Where are we getting married?", skill: "talk", has: ["Old Granary"] },
  { ask: "Plan the flowers for us", route: ["plan"], has: [], tag: "[[action:add-tasks" },
  { ask: "Write a nudge to the guests who haven't replied", route: ["chase"], has: [], tag: "[[action:chase-list]]" },
  { ask: "Fill in what you already know, and ask me the rest", skill: "website", has: ["?"] },
  { ask: "Put something about parking on our wedding website", route: ["website"], has: [] },
  { ask: "Say on the website that there is free parking behind the barn", skill: "website", has: [], tag: '"section":"travel"' },
  { ask: "Add the Rose and Crown as somewhere to stay, it's ten minutes away and people should book by March", skill: "website", has: [], tag: 'Rose and Crown","text"' },
  { ask: "Take the gifts part off the website", skill: "website", has: [], tag: '"do":"remove","section":"gifts"' },
  { ask: "Help us find our style", route: ["style"], has: ["?"] },
  { ask: "Can we have softer fonts on our invitations?", route: ["style"], has: [] },
  { ask: "We're getting married in a barn, relaxed, the bridesmaids are in sage. Suggest a style", skill: "style", has: [], tag: '"colours":"sage"' },
  { ask: "Put a nice hotel near the venue on our website", skill: "website", has: ["?"] },
  { ask: "What if we invite 10 more guests?", route: ["whatif"], has: [], tag: "[[ripple:10]]" },
  { ask: "Send the suppliers the final numbers", route: ["send"], has: [], tag: "[[action:supplier-desk]]" },
  { ask: "Set up our planning date for this week", route: ["together"], has: [], tag: "[[action:planning-date]]" },
  { ask: "I'm so stressed, I can't cope with all of this", route: ["breathe"], has: [] },
  { ask: "Where should Helen Morgan sit?", skill: "seating", has: ["bar"], note: "Keep Helen Morgan away from the bar" },
  { ask: "Write a two-line thank-you note for our florist", skill: "write", has: ["thank"] },
  {
    ask: "Great. What's next?",
    route: ["do"],
    has: ["ceremony music"],
    tag: "[[action:tick-tasks|Pick the ceremony music]]",
    before: evening,
    tasks: MUSIC.map((task, i) => [task, i < 3]),
  },
];

interface Result {
  ask: string;
  skill: SkillId;
  missing: string[];
  text: string;
  calls: Array<{ call: string } & Usage>;
}

/** Tokens spent in the last minute, to keep under the free tier's limit. */
const MINUTE_BUDGET = 7000;
const spent: Array<[number, number]> = [];
const lastMinute = () => spent.filter(([at]) => Date.now() - at < 60_000).reduce((sum, [, tokens]) => sum + tokens, 0);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const ROUTER_TRIES = 3;

const apiKey = () => {
  const key = process.env["GROQ_API_KEY"];
  if (!key) throw new Error("Set GROQ_API_KEY to run the eval.");
  return key;
};
const only = process.env["EVAL_ONLY"]?.split(",");
const skillOf = (test: Case) => test.skill ?? test.route![0]!;
const chosen = CASES.filter((test) => !only || only.some((one) => one === skillOf(test) || test.ask.includes(one)));

function turnFor(test: Case, calls: Result["calls"]) {
  const raw = JSON.parse(readFileSync("public/fixtures/example-wedding.knotwork.json", "utf8")) as Record<string, unknown>;
  if (test.note) raw["charis"] = { notes: [{ id: "note-1", text: test.note }] };
  for (const [i, [label, done]] of (test.tasks ?? []).entries())
    (raw["crew"] as { jobs: unknown[] }).jobs.push({ id: `eval-${i}`, blockId: null, label, notes: "", teamId: null, personIds: [], status: done ? "done" : "todo", dueOn: "2027-03-01" });
  const context = assistantContext(migrate(raw), raw, test.today ?? "2026-12-03", test.time ?? "14:20");
  const turn = {
    key: { kind: "groq" as const, key: apiKey() },
    wedding: context.wedding,
    page: "Home",
    messages: conversation([...(test.before ?? []), { role: "user", content: redact(test.ask, context.people) }]),
    skill: skillOf(test),
    meter: (call: string, usage: Usage) => {
      calls.push({ call, ...usage });
      spent.push([Date.now(), usage.prompt - usage.cached + usage.completion]);
    },
    pause: () => {},
  };
  return { turn, context };
}

/** As the browser sends it: past the cap, the rest in brief with the question. */
function conversation(messages: Message[]): Message[] {
  const kept = lastFew(messages);
  return withEarlier(kept, messages.slice(0, messages.length - kept.length));
}

/** The question answered by the skill it is for: the facts, with routing out of it. */
async function ask(test: Case): Promise<Result> {
  for (let attempt = 0; attempt < 5; attempt++) {
    while (lastMinute() > MINUTE_BUDGET - 3500) await sleep(2000);
    const calls: Result["calls"] = [];
    const { turn, context } = turnFor(test, calls);
    let broke: unknown = null;
    const lines = await new Response(answer(turn, (error) => (broke = error)).pipeThrough(new TextEncoderStream())).text();
    const events = lines.trim().split("\n").map((line) => JSON.parse(line) as HarnessEvent);
    if (broke) throw broke;
    if (events.some((event) => "error" in event)) {
      // Resting: the minute's tokens are gone. Wait and ask again.
      await sleep(30_000);
      continue;
    }
    const sent = events.flatMap((event) => ("text" in event ? [event.text] : [])).join("");
    // As the couple read it: names back, figures without thousands commas.
    const text = reveal(sent, context.names);
    const shown = text.replace(/(\d),(?=\d{3})/g, "$1").toLowerCase();
    const missing = [...test.has.filter((fact) => !shown.includes(fact.toLowerCase())), ...(test.tag && !sent.includes(test.tag) ? [test.tag] : [])];
    return { ask: test.ask, skill: turn.skill, missing, text, calls };
  }
  throw new Error(`Gave up on "${test.ask}": the provider kept refusing.`);
}

const write = (line: string) => process.stdout.write(`${line}\n`);

it("routes each question to its skill, every time", async () => {
  if (process.env["EVAL_SKIP_ROUTER"]) return;
  let right = 0;
  let tries = 0;
  for (const test of chosen.filter((t) => t.route)) {
    const picks: string[] = [];
    while (picks.length < ROUTER_TRIES) {
      while (lastMinute() > MINUTE_BUDGET - 1000) await sleep(2000);
      const { turn } = turnFor(test, []);
      const pick = await route(turn).catch((error: Error) => (error instanceof ProviderError && error.resting ? null : `error: ${error.message.slice(0, 120)}`));
      // Resting: the minute's tokens are gone, which says nothing about the pick. Wait and ask again.
      if (pick === null) await sleep(20_000);
      else picks.push(pick);
    }
    tries += ROUTER_TRIES;
    const good = picks.filter((pick) => test.route!.includes(pick as SkillId)).length;
    right += good;
    write(`${good === ROUTER_TRIES ? "✓" : "✗"} ${good}/${ROUTER_TRIES} ${test.ask}${good < ROUTER_TRIES ? `  [${picks.join(", ")}]` : ""}`);
  }
  write(`\nrouted right ${right}/${tries}\n`);
});

it("answers the example wedding's questions", async () => {
  for (const id of process.env["EVAL_SMALL"]?.split(",") ?? []) SKILLS[id as SkillId].model = "small";
  const results: Result[] = [];
  for (const test of chosen) {
    const result = await ask(test);
    results.push(result);
    const answering = result.calls.find((call) => !call.call.includes("change")) ?? result.calls.at(-1)!;
    write(
      `${result.missing.length === 0 ? "✓" : "✗"} ${result.skill.padEnd(9)} ${String(answering.prompt).padStart(5)} in ${String(answering.cached).padStart(5)} cached ${String(answering.completion).padStart(5)} out (${answering.reasoning} thinking, ${answering.finish}) ${String(answering.ms).padStart(6)}ms  ${test.ask}${result.missing.length ? `  [missing ${result.missing.join(", ")}]\n    ${result.text.replace(/\s+/g, " ").slice(0, 300)}` : ""}`,
    );
  }
  const right = results.filter((r) => r.missing.length === 0).length;
  const tokens = results.flatMap((r) => r.calls).reduce((sum, call) => sum + call.prompt + call.completion, 0);
  write(`\n${right}/${results.length} answers hold their facts · ${tokens} tokens`);
  if (process.env["EVAL_OUT"]) writeFileSync(process.env["EVAL_OUT"], JSON.stringify(results, null, 2));
  expect(results).toHaveLength(chosen.length);
});
