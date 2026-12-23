import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { fortnight } from "./fortnight";
import { nextSteps } from "./nextSteps";

const raw = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
const doc = migrate(raw);

describe("nextSteps", () => {
  it("keeps the fortnight card's items out of the front page, not out of what is first", () => {
    const listed = fortnight(doc, raw, "2028-05-19")!.open.map((item) => item.id);
    const { items, all } = nextSteps(doc, raw, "2028-05-19");
    expect(items.map((item) => item.id).filter((id) => listed.includes(id))).toEqual([]);
    expect(all.map((item) => item.id)).toEqual(expect.arrayContaining(listed));
    expect(listed.length).toBeGreaterThan(0);
  });
});

it("reads what is left as of the day it was given", () => {
  const undated = { ...emptyKnotwork(), event: { date: "2001-06-01" } };
  expect(nextSteps(migrate(undated), undated, "2001-01-01").all.map((item) => item.id)).toContain("no-guests");
});
