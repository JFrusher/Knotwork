// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { expect, test } from "vitest";
import { migrate, SLICE_NAMES, type Knotwork, type SliceName } from "@jfrusher/knotwork";
import { assistantContext } from "@/lib/assistant/context";
import { readiness } from "@/lib/model/readiness";

/**
 * Where each part of the wedding reaches the rest of Knotwork: `true`, or why
 * it does not. A new slice fails the typecheck until every question here has an
 * answer, and each answer is held to what the code does. See "A feature that is
 * not a tool" in docs/BUILDING-A-TOOL.md.
 */
interface Reaches {
  /** Charis is told about it (lib/assistant/context.ts). */
  charis: true | string;
  /** What is left checks it (lib/model/readiness.ts). */
  whatIsLeft: true | string;
  /** The nightly counts have a figure from it (the latest snapshot_usage migration). */
  usage: true | string;
  /** The example wedding shows it. */
  example: true | string;
}

const NOT_COUNTED = "Not counted yet.";
const APP_OWN = "The app's own record, not something the couple plan.";

const REACHES: Record<SliceName, Reaches> = {
  event: { charis: true, whatIsLeft: true, usage: true, example: true },
  guests: { charis: true, whatIsLeft: true, usage: true, example: true },
  seating: { charis: true, whatIsLeft: true, usage: true, example: true },
  day: { charis: "Reads the timeline it is worked out from.", whatIsLeft: "Reads the timeline it is worked out from.", usage: "Counted from the timeline.", example: true },
  crew: { charis: true, whatIsLeft: true, usage: NOT_COUNTED, example: true },
  stationery: { charis: true, whatIsLeft: true, usage: true, example: true },
  shots: { charis: true, whatIsLeft: true, usage: NOT_COUNTED, example: true },
  timeline: { charis: true, whatIsLeft: true, usage: true, example: true },
  tools: { charis: true, whatIsLeft: true, usage: true, example: true },
  cast: { charis: true, whatIsLeft: true, usage: NOT_COUNTED, example: true },
  ceremony: { charis: true, whatIsLeft: true, usage: NOT_COUNTED, example: true },
  boxes: { charis: true, whatIsLeft: true, usage: NOT_COUNTED, example: true },
  bar: { charis: true, whatIsLeft: "Its figures are worked out from the guest list, so nothing in it can go wrong between tools.", usage: NOT_COUNTED, example: true },
  charis: { charis: true, whatIsLeft: "What she remembers is nothing to finish.", usage: NOT_COUNTED, example: "Notes are added by asking her." },
  outbox: { charis: "Messages carry names and contact details.", whatIsLeft: "The To send tray shows what is waiting.", usage: NOT_COUNTED, example: "A message waiting to go to somebody made up helps nobody." },
  seatingBrief: { charis: true, whatIsLeft: "Seating asks its own questions.", usage: NOT_COUNTED, example: "Answers are given by asking Charis." },
  rsvp: { charis: true, whatIsLeft: true, usage: NOT_COUNTED, example: "A reply link needs an account, which the example has not." },
  style: { charis: true, whatIsLeft: "A style is a choice, not a task.", usage: NOT_COUNTED, example: "A couple starts with no style, so the example does too." },
  quotes: { charis: "Not told yet: Charis sees no quotes.", whatIsLeft: "Comparing quotes is a choice, not a task.", usage: NOT_COUNTED, example: "A couple starts with no quotes." },
  tally: { charis: APP_OWN, whatIsLeft: APP_OWN, usage: NOT_COUNTED, example: true },
  tableSetups: { charis: true, whatIsLeft: true, usage: NOT_COUNTED, example: "The tool is still behind its switch, and anybody can open the example." },
  sittings: { charis: "Not told yet: she works on the first sitting.", whatIsLeft: "Seating warns about the sitting in view.", usage: NOT_COUNTED, example: "The example keeps to one room; a sitting is added in Seating." },
  site: { charis: true, whatIsLeft: "Not checked yet.", usage: NOT_COUNTED, example: true },
};

const raw = JSON.parse(readFileSync(join("public", "fixtures", "example-wedding.knotwork.json"), "utf8")) as Record<string, unknown>;

/** The slices `read` looks at, on a wedding that has all the example has. */
function looksAt(read: (doc: Knotwork, raw: Record<string, unknown>) => unknown): Set<string> {
  const seen = new Set<string>();
  const watched = <T extends object>(wedding: T) =>
    new Proxy(wedding, {
      get(target, key, receiver) {
        if (typeof key === "string") seen.add(key);
        return Reflect.get(target, key, receiver);
      },
    });
  read(watched(migrate(raw)), watched(raw));
  return seen;
}

const answers = (question: keyof Reaches) => SLICE_NAMES.filter((slice) => REACHES[slice][question] === true);
const among = (found: Set<string>) => SLICE_NAMES.filter((slice) => found.has(slice));

test("Charis is told about exactly the slices that say so", () => {
  expect(among(looksAt(assistantContext))).toEqual(answers("charis"));
});

test("What is left checks exactly the slices that say so", () => {
  expect(among(looksAt(readiness))).toEqual(answers("whatIsLeft"));
});

test("the nightly counts read exactly the slices that say so", () => {
  const dir = join("..", "supabase", "migrations");
  const latest = readdirSync(dir)
    .sort()
    .map((file) => readFileSync(join(dir, file), "utf8"))
    .filter((sql) => /create (or replace )?function public\.snapshot_usage/.test(sql))
    .at(-1)!;
  // `d->'guests'` or `d#>'{seating,tables}'`: a path into the document.
  const found = new Set([...latest.matchAll(/>>?\s*'\{?(\w+)/g)].map((match) => match[1]!));
  expect(among(found)).toEqual(answers("usage"));
});

test("the example wedding shows exactly the slices that say so", () => {
  const shown = SLICE_NAMES.filter((slice) => Object.keys((raw[slice] ?? {}) as object).length > 0);
  expect(shown).toEqual(answers("example"));
});

/** Pages no browser test can open, and why. Every other page is opened by a spec that runs axe. */
const NOT_OPENED: Record<string, string> = {
  "/account": "Sends you on to Settings.",
  "/oauth/consent": "Needs an account, which the test build has not.",
  "/open/[wedding]": "Opens a wedding on an account and sends you on.",
  "/usage": "The owner's alone; everyone else gets the 404 page.",
};

test("every page is opened by a browser test that runs axe, or says why not", () => {
  const specs = readdirSync("e2e")
    .filter((file) => file.endsWith(".spec.ts"))
    .map((file) => readFileSync(join("e2e", file), "utf8"))
    .filter((source) => source.includes("AxeBuilder"))
    .join("\n");
  const opened = (page: string) => {
    const [fixed, token] = page.split("[");
    return new RegExp(`["'\`]${fixed}${token === undefined ? "[\"'`?#]" : "[^\"'`]"}`).test(specs);
  };
  // Route groups, "(app)", are not in the address.
  const pages = readdirSync("app", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("page.tsx"))
    .map((file) => `/${file.split(sep).filter((part) => !part.startsWith("(")).slice(0, -1).join("/")}`);
  expect(pages.filter((page) => !opened(page)).sort()).toEqual(Object.keys(NOT_OPENED).sort());
});
