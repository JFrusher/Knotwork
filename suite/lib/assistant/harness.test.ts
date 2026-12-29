// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderError, type Message } from "./provider";

const complete = vi.fn();
const stream = vi.fn();
vi.mock("./provider", async (original) => ({
  ...(await original<typeof import("./provider")>()),
  complete: (...args: unknown[]) => complete(...args),
  stream: (...args: unknown[]) => stream(...args),
}));
const { answer, offerGuard } = await import("./harness");

const WEDDING = {
  date: "2027-06-12",
  venue: "The Old Barn",
  couple: ["C1", "C2"],
  site: { look: "classic", sections: [{ id: "gifts", on: true, heading: "Gifts", text: "", link: "none yet" }, { id: "stay", on: false, heading: "Places to stay", entries: [] }], day: [], mayChange: true },
  style: { now: { colours: "navy" as const, lettering: "bold" as const, layout: "script" as const }, mayChange: true },
  now: { date: "2027-01-10", time: "10:00" },
  counts: { waiting: 3, yes: 7, dietary: { vegan: 1 } },
  guests: { columns: ["code"], rows: [["G1"], ["G2"]] },
  tables: [{ label: "Table 4", capacity: 8, seated: 8 }],
  actions: [{ id: "seat-unseated", does: "Seat 1 guest" }, { id: "tick-tasks", does: "Tick off checklist tasks they say are done" }],
  money: { budget: 9000, committed: 5000, left: 4000, drinksEstimate: 600, toPay: [{ supplier: "S1", amount: 400 }], suppliers: [{ code: "S1", trade: "florist" }] },
  helpers: ["P1"],
  boxes: [{ number: 3, name: "Rings", where: null, bringers: [] }],
  ceremony: [{ group: "Bridesmaids", cue: "As the quartet begins", song: null }],
  day: [],
  plan: { zones: ["Door"] },
  checklist: { overdue: [], comingUp: [{ task: "Book the florist", due: "2027-02-01", who: [] }], later: [], undated: [{ task: "Choose a colour palette", who: [] }] },
  photos: [],
  laid: null,
};

const words = (...parts: string[]) =>
  new ReadableStream<string>({
    start(controller) {
      parts.forEach((part) => controller.enqueue(part));
      controller.close();
    },
  });

/** Every event of a turn, in order. */
async function events(skill?: string, question = "Are we on budget?") {
  const turn = { key: { kind: "groq" as const, key: "k" }, wedding: WEDDING, page: "money", messages: [{ role: "user" as const, content: question }], skill: skill as never, meter: () => {} };
  const text = await new Response(answer(turn, () => {}).pipeThrough(new TextEncoderStream())).text();
  return text.trim().split("\n").map((line) => JSON.parse(line) as Record<string, string>);
}
const said = (all: Array<Record<string, string>>) => all.flatMap((e) => (e.text ? [e.text] : [])).join("");
const systemOf = (call: unknown[]) => (call[1] as Message[])[0]!.content;

beforeEach(() => {
  complete.mockReset();
  stream.mockReset().mockImplementation(async () => words("You have ", "8600 left."));
});

describe("a turn", () => {
  it("lets the small model pick the skill from the conversation alone, then answers with only that skill's part of the wedding", async () => {
    complete.mockResolvedValueOnce({ skill: "money" });
    const all = await events();
    expect(all.slice(0, 3)).toEqual([{ step: "Working out how best to help" }, { skill: "money" }, { step: "Reading your money" }]);
    expect(said(all)).toBe("You have 8600 left.");

    const [, routed, ask] = complete.mock.calls[0] as [unknown, Message[], { model: string }];
    expect(ask.model).toBe("small");
    expect(JSON.stringify(routed)).not.toContain("S1");
    // The conversation as a quoted transcript to read about, not a chat to answer: so it never reaches for a tool.
    expect(routed.slice(1)).toEqual([{ role: "user", content: "Person: Are we on budget?" }]);
    const system = systemOf(stream.mock.calls[0]!);
    expect(system).toContain('"toPay"');
    expect(system).not.toContain('"rows"');
  });

  it("answers the Binder's skill with no router call, no offers of action, and cards for the day", async () => {
    stream.mockImplementation(async () => words("Table 4. [[show:seat:G2]] [[action:seat-unseated]]"));
    const all = await events("binder", "Where is G2 sitting?");
    expect(complete).not.toHaveBeenCalled();
    expect(said(all)).toBe("Table 4. [[show:seat:G2]] ");
    const system = systemOf(stream.mock.calls[0]!);
    expect(system).toContain("[[show:seat:");
    expect(system).not.toContain("[[action:");
  });

  it("goes straight to the skill the couple chose", async () => {
    await events("guests");
    expect(complete).not.toHaveBeenCalled();
    expect(systemOf(stream.mock.calls[0]!)).toContain('"rows"');
  });

  it("checks a drafted plan, sends back what is wrong once, and offers only tasks that check out", async () => {
    complete
      .mockResolvedValueOnce({ say: "Here's the plan.", tasks: [{ task: "Book the florist", due: "2027-02-30" }, { task: "Call G9", due: "2027-03-01" }] })
      .mockResolvedValueOnce({ say: "Here's the plan.", tasks: [{ task: "Book the florist", due: "2027-02-28" }, { task: "Call G9 | now", due: "2027-03-01" }] });
    const all = await events("plan", "plan the flowers");
    expect(all.map((e) => e.step).filter(Boolean)).toEqual([
      "Reading your checklist",
      "Drafting your plan",
      "Putting right what didn't check out",
      "Checking every date",
    ]);
    const repair = (complete.mock.calls[1]![1] as Message[]).at(-1)!.content;
    expect(repair).toContain('"2027-02-30" is not a date');
    expect(repair).toContain("G9 is nobody in this wedding");
    expect(said(all)).toBe("Here's the plan.\n[[action:add-tasks|Book the florist>2027-02-28]]");
  });

  it("drafts website changes, and a fact only she has said is still made up", async () => {
    const gifts = { do: "words", section: "gifts", entry: "", heading: "", text: "Your company is plenty.", to: "" };
    const late = { do: "words", section: "gifts", entry: "", heading: "", text: "Bring them by 2pm.", to: "" };
    complete.mockResolvedValueOnce({ skill: "website" }).mockResolvedValue({ say: "Here you are.", changes: [gifts, late] });
    const messages = [{ role: "assistant" as const, content: "Shall we say 2pm?" }, { role: "user" as const, content: "write something for gifts" }];
    const turn = { key: { kind: "groq" as const, key: "k" }, wedding: WEDDING, page: "website", messages, meter: () => {} };
    const text = await new Response(answer(turn, () => {}).pipeThrough(new TextEncoderStream())).text();
    expect(JSON.stringify(complete.mock.calls[0]![3])).toContain('"website"');
    // The first draft, then one go at putting it right.
    expect(complete).toHaveBeenCalledTimes(3);
    expect((complete.mock.calls[2]![1] as Message[]).at(-1)!.content).toContain('"2pm" is not in the wedding');
    expect(text).toContain("Your company is plenty.");
    expect(text).not.toContain("Bring them by");
    expect(systemOf(complete.mock.calls[1]!)).not.toContain('"toPay"');
  });

  it("still answers about the website when only changing it is turned off, and refuses a change", async () => {
    const wedding = { ...WEDDING, site: { ...WEDDING.site, mayChange: false } };
    const ask = async (changes: unknown[]) => {
      complete.mockResolvedValue({ say: "It says nothing about parking yet.", changes });
      const turn = { key: { kind: "groq" as const, key: "k" }, wedding, page: "home", messages: [{ role: "user" as const, content: "parking?" }], skill: "website" as const, meter: () => {} };
      return new Response(answer(turn, () => {}).pipeThrough(new TextEncoderStream())).text();
    };
    expect(await ask([])).toContain("nothing about parking yet");
    const refused = await ask([{ do: "remove", section: "gifts", entry: "", heading: "", text: "", to: "" }]);
    expect(refused).toContain("in Settings, under Charis");
    expect(refused).not.toContain("edit-site");
  });

  it("says the website is turned off in Settings, without asking the model, when she may not read it", async () => {
    const wedding = { ...WEDDING, site: { look: "", sections: [], day: [], mayChange: false } };
    const turn = { key: { kind: "groq" as const, key: "k" }, wedding, page: "website", messages: [{ role: "user" as const, content: "take gifts off" }], skill: "website" as const, meter: () => {} };
    expect(await new Response(answer(turn, () => {}).pipeThrough(new TextEncoderStream())).text()).toContain("in Settings, under Charis");
    expect(complete).not.toHaveBeenCalled();
  });

  it("offers styles made of the kit, and none when that is turned off in Settings", async () => {
    const ask = async (wedding: Omit<typeof WEDDING, "style"> & { style: { now: typeof WEDDING.style.now | null; mayChange: boolean } }) => {
      const turn = { key: { kind: "groq" as const, key: "k" }, wedding, page: "our style", messages: [{ role: "user" as const, content: "softer lettering" }], skill: "style" as const, meter: () => {} };
      return new Response(answer(turn, () => {}).pipeThrough(new TextEncoderStream())).text();
    };
    expect(await ask({ ...WEDDING, style: { now: null, mayChange: false } })).toContain("in Settings, under Charis");
    expect(complete).not.toHaveBeenCalled();

    // With a style to read, a question about it is still answered.
    complete.mockResolvedValueOnce({ say: "Yours are navy and silver.", styles: [] });
    expect(await ask({ ...WEDDING, style: { now: WEDDING.style.now, mayChange: false } })).toContain("navy and silver");
    complete.mockReset();

    const softer = { colours: "navy", lettering: "elegant", layout: "script", why: "Thin and tall." };
    complete.mockResolvedValue({ say: "Two softer hands.", styles: [softer, { ...softer, lettering: "gothic" }] });
    const text = await ask(WEDDING);
    expect(complete).toHaveBeenCalledTimes(2);
    expect(text).toContain("[[style:");
    expect(text).toContain("Thin and tall.");
    expect(text).not.toContain("gothic");
    expect(systemOf(complete.mock.calls[0]!)).not.toContain('"toPay"');
  });

  it("writes a nudge that checks out, and does not ask the model when nobody is left to chase", async () => {
    complete.mockResolvedValueOnce({ message: "Hi {name}, we'd love to know if you can come. {couple}" });
    expect(said(await events("chase", "chase them"))).toBe("Hi {name}, we'd love to know if you can come. {couple}\n[[action:chase-list]]");

    complete.mockReset();
    const done = { ...WEDDING, counts: { ...WEDDING.counts, waiting: 0 } };
    const turn = { key: { kind: "groq" as const, key: "k" }, wedding: done, page: "guests", messages: [{ role: "user" as const, content: "chase" }], skill: "chase" as const, meter: () => {} };
    const text = await new Response(answer(turn, () => {}).pipeThrough(new TextEncoderStream())).text();
    expect(text).toContain("Everyone has replied");
    expect(complete).not.toHaveBeenCalled();
  });

  it("asks the small model what changes, works out the ripple in code, and has her say it, with the card to follow", async () => {
    complete.mockResolvedValueOnce({ guests: 10 });
    const all = await events("whatif", "what if we invite 10 more?");
    expect(all.map((e) => e.step).filter(Boolean)).toEqual(["Reading your numbers", "Working out what changes", "Following the ripple"]);
    const system = systemOf(stream.mock.calls[0]!);
    expect(system).toContain("## The ripple of +10 guests, worked out by the app");
    expect(system).toContain("- Guests: 10 expected now, 20 then.");
    expect(system).toContain("- Seats: 12 short then, about 2 more tables of the usual size.");
    expect(system).toContain("up to 5,000 more (estimate)");
    expect(all.at(-1)).toEqual({ text: "\n[[ripple:10]]" });
  });

  it("answers a what-if with no number without a ripple", async () => {
    complete.mockResolvedValueOnce({ guests: 0 });
    const all = await events("whatif", "what if it was smaller?");
    expect(systemOf(stream.mock.calls[0]!)).not.toContain("## The ripple");
    expect(said(all)).toBe("You have 8600 left.");
  });

  it("says she is resting when the provider's allowance is used up", async () => {
    complete.mockRejectedValueOnce(new ProviderError(429, true));
    expect((await events()).at(-1)).toEqual({ error: "Charis is resting. Try again in a few minutes." });
  });
});

describe("the offer guard", () => {
  const guarded = async (...parts: string[]) => new Response(words(...parts).pipeThrough(offerGuard(WEDDING)).pipeThrough(new TextEncoderStream())).text();

  it("keeps an offer the app is making, with only guests and tables that exist, even split across chunks", async () => {
    expect(await guarded("Seat them. [", "[action:seat-unseated|G1>table 4|G7>Table 4|G2>Nowhere", "]] ")).toBe(
      "Seat them. [[action:seat-unseated|G1>table 4]] ",
    );
  });

  it("keeps a stray double bracket as words, rather than swallowing the rest of the answer", async () => {
    expect(await guarded("Use [[ to open. Pay the florist ", "and book the cake.")).toBe("Use [[ to open. Pay the florist and book the cake.");
    expect(await guarded("Use [", "[ to open.")).toBe("Use [[ to open.");
  });

  it("drops a ripple card she writes, which only the app makes, and keeps a closing double bracket", async () => {
    expect(await guarded("Sure. [[ripple:500]]")).toBe("Sure. ");
    expect(await guarded("Press [[")).toBe("Press [[");
  });

  it("still checks a tag that has an extra bracket in front of it, even split across chunks", async () => {
    expect(await guarded("Sure. [[[ripple:500]]")).toBe("Sure. [");
    expect(await guarded("Next. [[[next:visit G99]]")).toBe("Next. [");
    expect(await guarded("Table. [[[show:table:Nowhere]]")).toBe("Table. [");
    expect(await guarded("Next. [", "[[next:visit G99]]")).toBe("Next. [");
  });

  it("drops an offer the app is not making, and a half-written one", async () => {
    expect(await guarded("Done. [[action:crew-jobs]]")).toBe("Done. ");
    expect(await guarded("Done. [[action:seat-")).toBe("Done. ");
  });

  it("keeps a task to tick off only if it is on their checklist", async () => {
    expect(await guarded("Lovely. [[action:tick-tasks|book the florist|Hire a yacht]]")).toBe("Lovely. [[action:tick-tasks|book the florist]]");
    expect(await guarded("Lovely. [[action:tick-tasks|Hire a yacht]]")).toBe("Lovely. ");
  });

  it("keeps a suggested next message, split across chunks, only if it names guests that exist", async () => {
    expect(await guarded("Done. [[ne", "xt:Move G1 to Table 4?]]")).toBe("Done. [[next:Move G1 to Table 4?]]");
    expect(await guarded("Done. [[next:Move G7 to Table 4?]]")).toBe("Done. ");
    expect(await guarded(`Done. [[next:${"x".repeat(81)}]]`)).toBe("Done. ");
  });

  it("drops a suggested next message containing marker delimiters", async () => {
    expect(await guarded("Done. [[next:Ask about [Table 4]]")).toBe("Done. ");
    expect(await guarded("Done. [[next:Ask about G1 | Table 4]]")).toBe("Done. ");
  });

  it("keeps a part of the wedding to show, a table by its label as the app has it, and drops the rest", async () => {
    expect(await guarded("Here. [[show:table:", "table 4]] [[show:money]]")).toBe("Here. [[show:table:Table 4]] [[show:money]]");
    expect(await guarded("Here. [[show:table:Table 9]][[show:guests]]")).toBe("Here. ");
  });

  it("keeps a seat or a supplier to show only for a code that exists", async () => {
    expect(await guarded("Here. [[show:seat:G2]] [[show:supplier:S1]]")).toBe("Here. [[show:seat:G2]] [[show:supplier:S1]]");
    expect(await guarded("Here. [[show:seat:G9]][[show:supplier:S7]]")).toBe("Here. ");
  });

  it("keeps a helper, a box, a dietary need and the ceremony only when the wedding has them", async () => {
    expect(await guarded("Here. [[show:helper:P1]][[show:box:3]]")).toBe("Here. [[show:helper:P1]][[show:box:3]]");
    expect(await guarded("Here. [[show:diet:vegan]][[show:ceremony]]")).toBe("Here. [[show:diet:vegan]][[show:ceremony]]");
    expect(await guarded("Here. [[show:helper:P9]][[show:box:7]][[show:diet:halal]]")).toBe("Here. ");
  });
});

describe("a reader who leaves", () => {
  it("stops the provider's words and logs nothing", async () => {
    const closed = vi.fn();
    let provider!: ReadableStreamDefaultController<string>;
    stream.mockResolvedValue(new ReadableStream<string>({ start: (c) => { provider = c; c.enqueue("hi"); }, cancel: closed }));
    complete.mockResolvedValue({ skill: "money" });
    const log = vi.fn();
    const reader = answer({ key: { kind: "groq", key: "k" }, wedding: WEDDING, page: "p", messages: [{ role: "user", content: "hi" }], meter: () => {} }, log).getReader();
    for (let seen = ""; !seen.includes('"text"'); ) seen += (await reader.read()).value;
    await reader.cancel();
    provider.enqueue(" more");
    await vi.waitFor(() => expect(closed).toHaveBeenCalled());
    expect(log).not.toHaveBeenCalled();
  });
});
