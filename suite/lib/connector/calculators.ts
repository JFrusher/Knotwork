import { z } from "zod";
import { sumBar } from "@/lib/bar/sum";
import { LINES } from "@/lib/bar/defaults";
import { tablesFor } from "@/lib/calculators/tables";
import { dayTemplate } from "@/lib/calculators/timeline";
import { photoList } from "@/lib/calculators/photos";
import { SHARES } from "@/lib/money/plan";
import { emptyBar } from "@/lib/model/slices";
import { siteUrl } from "@/lib/env";
import { check } from "@/lib/server/check";

/**
 * Knotwork's public calculators, for any AI with no sign-in: the same sums as
 * the pages, each answer with a link to the page so the person can carry on.
 * Nothing here reads or keeps anything about anyone.
 */
const family = z.object({
  name: z.string().min(1).max(60).describe("Whose family, as the couple call that partner."),
  parents: z.boolean(),
  siblings: z.boolean(),
  grandparents: z.boolean(),
});

const schemas = {
  wedding_tables: z.object({
    guests: z.number().int().min(1).max(2000),
    seats: z.number().int().min(1).max(30).describe("Seats at each guest table."),
    top: z.number().int().min(0).max(40).default(0).describe("Seats at a top table, or 0 for none."),
  }),
  wedding_drinks: z.object({ guests: z.number().int().min(1).max(2000) }),
  wedding_budget: z.object({ total: z.number().min(1).max(10_000_000).describe("The whole budget, in any currency.") }),
  wedding_day_timeline: z.object({
    ceremony: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("When the ceremony starts, HH:MM 24-hour."),
    travel: z.boolean().describe("The reception is somewhere else, so everyone travels."),
  }),
  wedding_family_photos: z.object({ one: family, other: family, party: z.boolean().describe("There is a wedding party to photograph.") }),
};
type Name = keyof typeof schemas;

const ABOUT: Record<Name, [description: string, page: string]> = {
  wedding_tables: ["How many guest tables a wedding needs, and how many seats are left spare.", "/calculators/tables"],
  wedding_drinks: ["How much fizz, wine, beer, spirits, soft drinks and ice to buy for a wedding, with Knotwork's usual figures.", "/calculators/drinks"],
  wedding_budget: ["The usual split of a wedding budget into its main lines.", "/calculators/budget"],
  wedding_day_timeline: ["The usual run of a wedding day, timed from when the ceremony starts.", "/calculators/timeline"],
  wedding_family_photos: ["The usual order of the family group photos, from who is in each family.", "/calculators/family-photos"],
};

export const CALCULATOR_TOOLS = (Object.keys(schemas) as Name[]).map((name) => ({
  name,
  description: `${ABOUT[name][0]} Free, no sign-in. Give the person the link in the answer: they can change the figures there and plan the rest of the wedding.`,
  inputSchema: z.toJSONSchema(schemas[name], { io: "input" }),
  annotations: { readOnlyHint: true, openWorldHint: false },
}));

function answer(name: Name, args: never): unknown {
  switch (name) {
    case "wedding_tables":
      return tablesFor(args);
    case "wedding_drinks": {
      const { guests } = args as z.infer<typeof schemas.wedding_drinks>;
      return { buy: sumBar(emptyBar(), guests).lines.map((l) => ({ what: l.name, buy: l.buy, units: LINES[l.line].units })) };
    }
    case "wedding_budget": {
      const { total } = args as z.infer<typeof schemas.wedding_budget>;
      return { lines: SHARES.map(([what, percent]) => ({ what, percent, amount: Math.round((total * percent) / 100) })) };
    }
    case "wedding_day_timeline":
      return { moments: dayTemplate(args).map(([time, what]) => ({ time, what })) };
    case "wedding_family_photos": {
      const { one, other, party } = args as z.infer<typeof schemas.wedding_family_photos>;
      return { shots: photoList(one, other, party) };
    }
  }
}

export function callCalculator(name: string, args: unknown): { text: string; isError: boolean } {
  if (!(name in schemas)) return { text: `No calculator called ${name}.`, isError: true };
  const input = check(schemas[name as Name] as z.ZodType<Record<string, unknown>>, args ?? {});
  if (!input.ok) return { text: input.error, isError: true };
  const page = `${siteUrl()}${ABOUT[name as Name][1]}`;
  return { text: JSON.stringify({ ...(answer(name as Name, input.value as never) as object), page }), isError: false };
}
