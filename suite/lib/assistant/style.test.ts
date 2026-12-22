import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { COLOUR_IDS, LETTERING_IDS } from "@/lib/style/kit";
import { LOOKS } from "@/lib/site/site";
import { DEFAULT_ALLOW, within } from "./allow";
import { assistantContext } from "./context";
import { contactDetails } from "./guard";
import { SKILLS, focus } from "./skills";
import { styleProblems, styleReply, stylesIn, stylesTold, type StyleFacts } from "./style";

// The first of these colours reads as a postcode, and would have the server refuse the question.
const OWN = { main: "#ab12cd", second: "#e1a2b3" };
const weddingWith = (style?: unknown) => {
  const raw = { ...emptyKnotwork(), event: { date: "2027-06-12", coupleNames: "Alex & Sam", partners: ["Alex", "Sam"], venueName: "The Old Barn" }, ...(style ? { style } : {}) };
  return assistantContext(migrate(raw), raw, "2027-01-01").wedding;
};
const navy = weddingWith({ colours: "navy", lettering: "bold", layout: "script" });
const facts = (wedding = navy, ...said: string[]): StyleFacts => ({ style: wedding.style, couple: wedding.couple, date: wedding.date, said: [wedding.venue, ...said] });
const offer = (patch = {}) => ({ colours: "sage", lettering: "elegant", layout: "modern", why: "Soft greens for a June day.", ...patch }) as Parameters<typeof styleReply>[0]["styles"][number];

describe("what she is told of their style", () => {
  it("is which parts they have, and never the codes of their own colours", () => {
    expect(navy.style).toEqual({ now: { colours: "navy", lettering: "bold", layout: "script" }, mayChange: true });
    expect(weddingWith().style.now).toBeNull();
    const own = weddingWith({ colours: OWN, lettering: "bold", layout: "script" });
    expect(own.style.now!.colours).toBe("own");
    expect(contactDetails(JSON.stringify(own))).toBeNull();
    expect(Object.keys(focus(navy, "style")).sort()).toEqual(["couple", "date", "english", "style", "venue"]);
  });

  it("goes when it is off in Settings, and she may offer nothing at Chat only", () => {
    expect(within(navy, { ...DEFAULT_ALLOW, reads: { ...DEFAULT_ALLOW.reads, style: false } }).style).toEqual({ now: null, mayChange: false });
    expect(within(navy, { ...DEFAULT_ALLOW, level: "chat" }).style).toEqual({ ...navy.style, mayChange: false });
  });

  it("names every part of the kit in her instructions", () => {
    const guide = SKILLS.style.guide.join("\n");
    for (const id of [...COLOUR_IDS, ...LETTERING_IDS, ...LOOKS]) expect(guide).toContain(`${id} (`);
  });
});

describe("the checks", () => {
  it.each([
    ["a colour set there is not", offer({ colours: "forest" })],
    ["colours of their own they never put in", offer({ colours: "own" })],
    ["the style they have", offer({ colours: "navy", lettering: "bold", layout: "script" })],
    ["no reason", offer({ why: " " })],
    ["a place nobody mentioned", offer({ why: "It suits a day at Claridge's." })],
    ["a number nobody mentioned", offer({ why: "It suits a day for 90 people." })],
    ["a guest", offer({ why: "It would please G1." })],
    ["a link", offer({ why: "See https://example.com/sage for more." })],
    ["a reason that is too long", offer({ why: "soft ".repeat(40) })],
  ])("refuse %s", (_, wrong) => {
    expect(styleProblems({ say: "", styles: [wrong] }, facts()).get(0)).toBeTruthy();
    expect(styleReply({ say: "Here.", styles: [wrong] }, facts())).not.toContain("[[");
  });

  it("refuse the same one twice, and more than three", () => {
    const four = [offer(), offer(), offer({ layout: "classic" }), offer({ layout: "script" })];
    expect([...styleProblems({ say: "", styles: four }, facts()).keys()]).toEqual([-1, 1]);
  });

  it("take the venue, the season, the couple and what they said", () => {
    const why = "Dusty blue for C1 and C2 at The Old Barn, like the Cornwall sea.";
    expect(styleProblems({ say: "", styles: [offer({ why })] }, facts(navy, "we met in cornwall")).size).toBe(0);
  });
});

describe("her answer", () => {
  it("carries each style through the tag, and drops a tag of her own making", () => {
    const text = styleReply({ say: "Here [[style:{}]] you are.", styles: [offer({ why: "Soft [and] calm | for\nC1." }), offer({ layout: "script" })] }, facts());
    expect(text.match(/\[\[/g)).toHaveLength(1);
    const [first, second] = stylesIn(text, "navy", (words) => words.replace("C1", "Alex"));
    expect(first).toEqual({ style: { colours: "sage", lettering: "elegant", layout: "modern" }, title: "Sage, elegant lettering, Modern layout", why: "Soft [and] calm | for Alex." });
    expect(second!.style.layout).toBe("script");
    expect(stylesTold(text)).toBe("sage elegant modern; sage elegant script");
  });

  it("gives them back their own colours, as they were when she was asked", () => {
    const own = weddingWith({ colours: OWN, lettering: "bold", layout: "script" });
    const text = styleReply({ say: "Softer.", styles: [offer({ colours: "own", layout: "script" })] }, facts(own));
    expect(stylesIn(text, OWN, String)[0]).toMatchObject({ style: { colours: OWN, lettering: "elegant" }, title: "Your own colours, elegant lettering, Script layout" });
  });

  it("skips a tag it did not write, such as one inside a table's name", () => {
    expect(stylesIn("[[show:table:[[style:x]]", "navy", String)).toEqual([]);
  });

  it("is only words when she has something to ask first", () => {
    expect(styleReply({ say: "What feel are you after?", styles: [] }, facts())).toBe("What feel are you after?");
  });
});
