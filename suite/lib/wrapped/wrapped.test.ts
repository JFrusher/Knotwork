import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { wrapped } from "./wrapped";

const raw = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
const doc = migrate(raw);

describe("the wedding wrapped", () => {
  it("opens and closes, with the wedding's counts between", () => {
    const slides = wrapped(doc, false);
    expect(slides[0].big).toBe("We did it");
    expect(slides.at(-1)!.kicker).toBe("Plan yours");
    expect(slides.map((s) => s.kicker)).toEqual(expect.arrayContaining(["The guest list", "The room", "The day"]));
  });

  it("names the couple only when asked, and never a guest", () => {
    expect(wrapped(doc, false)[0].line).toBe("");
    expect(wrapped(doc, true)[0].line).toContain(doc.event.coupleNames);
    const guestNames = Object.values(JSON.parse(JSON.stringify(raw.guests)) as Record<string, { firstName: string }>).map((g) => g.firstName);
    const text = JSON.stringify(wrapped(doc, true));
    for (const name of guestNames.filter((n) => n.length > 3 && !doc.event.coupleNames.includes(n))) expect(text).not.toContain(name);
  });

  it("says nothing for a part the wedding never used", () => {
    const empty = migrate({ ...raw, guests: {}, shots: { sections: [] } });
    const kickers = wrapped(empty, false).map((s) => s.kicker);
    expect(kickers).not.toContain("The guest list");
    expect(kickers).not.toContain("The photos");
  });
});
