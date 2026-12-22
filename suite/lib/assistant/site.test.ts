import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { readSections } from "@/lib/site/site";
import { offerIn, offers, planAction } from "./actions";
import { DEFAULT_ALLOW, within } from "./allow";
import { assistantContext } from "./context";
import { contactDetails } from "./guard";
import { editSite, siteChangesFrom, siteProblems, siteReply, siteSent, siteWith, siteWords, type SiteChange, type SiteFacts } from "./site";
import { focus } from "./skills";

const raw = {
  ...emptyKnotwork(),
  event: { date: "2027-06-12", coupleNames: "Alex & Sam", partners: ["Alex", "Sam"], venueName: "The Old Barn" },
  guests: { g1: { id: "g1", firstName: "Robin", lastName: "Okafor", rsvpStatus: "confirmed" } },
  site: {
    sections: {
      gifts: { text: "Ring Robin Okafor on 07700 900123.", link: "https://gifts.example/alex" },
      travel: { address: "SW1A 1AA", items: [{ id: "e1", title: "By car", text: "Park by the gate from 1pm." }] },
      ask: { on: true, items: [{ id: "a1", title: "Robin Okafor", text: "robin@example.com" }] },
    },
  },
};
const doc = migrate(raw);
const { wedding } = assistantContext(doc, raw, "2027-01-01");
const facts = (...said: string[]): SiteFacts => ({ site: wedding.site, couple: wedding.couple, date: wedding.date, said: [wedding.venue, ...siteWords(wedding.site), ...said] });
const change = (patch: Partial<SiteChange>): SiteChange => ({ do: "words", section: "gifts", entry: "", heading: "", text: "", to: "", ...patch });
const know = (text: string, heading = "What to wear") => change({ do: "entry", section: "know", heading, text });
const wrong = (draft: SiteChange, ...said: string[]) => siteProblems({ say: "", changes: [draft] }, facts(...said)).get(0) ?? null;

describe("what she is told of the site", () => {
  it("holds no name, contact detail, link or address, and only how many people to ask", () => {
    const sent = JSON.stringify(wedding.site);
    for (const secret of ["Robin", "Okafor", "07700", "gifts.example", "SW1A", "robin@"]) expect(sent).not.toContain(secret);
    expect(contactDetails(sent)).toBeNull();
    expect(wedding.site.sections.find((s) => s.id === "ask")).toMatchObject({ people: 1 });
    expect(wedding.site.sections.find((s) => s.id === "gifts")).toMatchObject({ link: "set" });
  });

  it("is all her website skill reads, beside the date, the venue and the two of them", () => {
    expect(Object.keys(focus(wedding, "website")).sort()).toEqual(["couple", "date", "english", "site", "venue"]);
  });

  it("goes when the website is off in Settings, and its day when the day is", () => {
    const off = (area: "website" | "day") => within({ ...wedding, site: { ...wedding.site, day: [{ time: "13:00", what: "Ceremony", where: "" }] } }, { ...DEFAULT_ALLOW, reads: { ...DEFAULT_ALLOW.reads, [area]: false } }).site;
    expect(off("website").sections).toEqual([]);
    expect(off("day").day).toEqual([]);
    expect(off("day").sections).toHaveLength(9);
  });
});

describe("the checks", () => {
  it.each([
    ["a hotel nobody mentioned", change({ do: "entry", section: "stay", heading: "Claridge's", text: "" })],
    ["a place inside a sentence", know("Stay at the Grand Hotel.")],
    ["a time", know("Please arrive by 2pm.")],
    ["a number in words", know("Children over twelve are welcome.")],
    ["a guest", know("Ask G1 if you are stuck.")],
    ["a phone number", know("Ring 07700 900456.")],
    ["a contact detail it only saw removed", know("Ring us on (removed).")],
    ["words that are too long", know("very ".repeat(200))],
    ["words on a section with none", change({ section: "travel", text: "Come by train." })],
    ["who to ask", change({ do: "entry", section: "ask", heading: "Us" })],
    ["an entry that is not there", change({ do: "entry", section: "travel", entry: "e9", text: "By the gate." })],
    ["taking the reply form off", change({ do: "remove", section: "reply" })],
    ["a design there is not", change({ do: "look", section: "", to: "gothic" })],
    ["words on an add, which would be lost", change({ do: "add", section: "story", text: "We met at work." })],
    ["a section only an object has", change({ do: "remove", section: "toString" as never })],
    ["words for a section that is off", change({ section: "story", text: "We met at work." })],
  ])("refuses %s", (_, draft) => {
    const added = draft.section === "stay" ? [change({ do: "add", section: "stay" })] : [];
    expect(siteProblems({ say: "", changes: [draft, ...added] }, facts()).get(0)).toBeTruthy();
  });

  it("sends back words that claim it is done already", () => {
    expect(siteProblems({ say: "We’ve turned on Places to stay.", changes: [] }, facts()).size).toBe(1);
    expect(siteProblems({ say: "Ready to look at. Where can guests park?", changes: [] }, facts()).size).toBe(0);
  });

  it("refuses a place to stay with no name, even in the couple's own words", () => {
    const stay = (heading: string) => siteProblems({ say: "", changes: [change({ do: "entry", section: "stay", heading }), change({ do: "add", section: "stay" })] }, facts("put a nice hotel near the venue, or the Barn Hotel")).get(0);
    expect(stay("Hotel")).toContain("placeholder");
    expect(stay("Nice hotel near the venue")).toContain("placeholder");
    expect(stay("The Barn Hotel")).toBeUndefined();
  });

  it("takes what the couple said, however the time is written", () => {
    expect(wrong(know("Stay at the Grand Hotel, two miles away."), "we've booked rooms at the grand hotel, 2 miles off")).toBeNull();
    expect(wrong(know("Please arrive by 2pm."), "tell them to be there for 14:00")).toBeNull();
    expect(wrong(know("Please arrive by 2:30pm."), "arrive at 14.30")).toBeNull();
    expect(wrong(know("Please arrive by 2am."), "tell them to be there for 14:00")).toBeTruthy();
  });

  it("is not taken in by a person's code, or by another date", () => {
    expect(wrong(know("Please arrive by 2pm."), "write something about C2")).toBeTruthy();
    expect(wrong(know("Reply by 1.4.2030."), "reply by 1.3.2027")).toBeTruthy();
    expect(wrong(know("Reply by 1.3.2027."), "reply by 1.3.2027")).toBeNull();
  });

  it("takes the wedding's own venue, date and couple", () => {
    expect(wrong(know("Join C1 and C2 at The Old Barn on Saturday 12 June 2027. It means a lot to the two of us."))).toBeNull();
    expect(wrong(know("Join us on 13 June."))).toBeTruthy();
  });
});

describe("the card", () => {
  const draft = [
    change({ text: "Being there | is [plenty] > gifts.\nC1 and C2" }),
    change({ do: "add", section: "stay" }),
    change({ do: "entry", section: "stay", heading: "The Old Barn", text: "Rooms on site." }),
    change({ do: "move", section: "stay", to: "first" }),
    change({ do: "look", section: "", to: "script" }),
  ];

  it("carries every change through the tag as it was, new lines and brackets too", () => {
    const back = siteChangesFrom(offerIn(siteReply({ say: "Ready.", changes: draft }, facts("a \\n in it")))!.pins, (text) => text.replace("C1", "Alex").replace("C2", "Sam"));
    expect(back).toEqual([{ ...draft[0]!, text: "Being there | is [plenty] > gifts.\nAlex and Sam" }, ...draft.slice(1)]);
    const slash = [change({ text: "a\\nb" })];
    expect(siteChangesFrom(offerIn(siteReply({ say: "", changes: slash }, facts()))!.pins, (text) => text)).toEqual(slash);
  });

  it("leaves out what does not check out and says so, and offers nothing when nothing does", () => {
    const some = siteReply({ say: "Ready.", changes: [draft[0]!, know("Arrive by 2pm.")] }, facts());
    expect(some).toContain("I left out one change");
    expect(offerIn(some)!.pins).toHaveLength(1);
    const none = siteReply({ say: "I've added the time.", changes: [know("Arrive by 2pm.")] }, facts());
    expect(none).not.toContain("[[");
    expect(none).not.toContain("added the time");
  });

  it("says so when the site is that way already, rather than promise a card", () => {
    for (const same of [change({ do: "look", section: "", to: "classic" }), change({ do: "add" }), change({ do: "remove", section: "story" }), change({ do: "layout", section: "day", to: "full" }), change({ do: "move", section: "day", to: "first" })]) {
      const reply = siteReply({ say: "Ready.", changes: [same] }, facts());
      expect(reply).toContain("already like that");
      expect(reply).not.toContain("[[");
    }
  });

  it("takes the site off the couple's own style, even back to the design it had before", () => {
    const doc = migrate({ ...raw, tools: { shown: ["website"] }, style: { colours: "navy", lettering: "bold", layout: "modern" }, site: { ...(raw as { site?: object }).site, look: "classic", ours: true } });
    const plan = editSite(doc, [change({ do: "look", section: "", to: "classic" })], new Set())!;
    expect(plan.steps.map(({ name, to }) => [name, to])).toEqual([["The design", "Classic"]]);
    expect(siteSent(doc, (text) => text).look).toBe("our style");
    // Asked for, but the style since undone: it is drawn in Classic already.
    const undone = { ...doc, style: {} };
    expect(siteSent(undone, (text) => text).look).toBe("classic");
    expect(editSite(undone, [change({ do: "look", section: "", to: "classic" })], new Set())).toBeNull();
    expect(plan.kind === "write" && Object.fromEntries(plan.slices(doc)).site).toMatchObject({ look: "classic", ours: false });
  });

  it("writes only the site, one step per change, and leaves out what was unticked", () => {
    const doc = migrate({ ...raw, tools: { shown: ["website"] } });
    const plan = editSite(doc, draft, new Set())!;
    expect(plan.steps.map(({ name, to }) => [name, to])).toEqual([
      ["Places to stay", "On the site"],
      ["Gifts", "New words"],
      ["The Old Barn", "Places to stay"],
      ["Places to stay", "First"],
      ["The design", "Script"],
    ]);
    if (plan.kind !== "write") throw new Error("not a write");
    const [[name, slice], ...rest] = plan.slices(raw) as [[string, unknown]];
    expect([name, rest]).toEqual(["site", []]);
    const sections = readSections(slice);
    expect(sections[0]).toMatchObject({ id: "stay", on: true, items: [{ title: "The Old Barn", text: "Rooms on site." }] });
    // The link the couple typed is theirs still.
    expect(sections.find((s) => s.id === "gifts")!.link).toBe("https://gifts.example/alex");

    // Without the section, nothing is put in it.
    expect(siteWith(doc, draft, new Set(["1:add"])).steps.map((step) => step.name)).toEqual(["Gifts", "The design"]);
  });

  it("adds the Website tool with the change when it is not there, so the couple can find it", () => {
    const without = { ...doc, tools: { shown: ["seating"] } } as typeof doc;
    const plan = editSite(without, draft, new Set())!;
    expect(plan.title).toContain("add Website to your tools");
    if (plan.kind !== "write") throw new Error("not a write");
    expect(plan.slices({ ...raw, tools: { shown: ["seating"] } })[1]).toEqual(["tools", { shown: ["seating", "website"] }]);
  });

  it("warns when her words would replace a phone number she never saw", () => {
    expect(editSite(doc, [draft[0]!], new Set())!.steps[0]!.why).toContain("which this leaves out");
  });

  it("offers nothing again once it is in, and nothing unasked", () => {
    const { slice } = siteWith(doc, draft, new Set());
    expect(editSite({ ...doc, site: slice }, draft, new Set())).toBeNull();
    expect(planAction("edit-site", doc)).toBeNull();
    expect(offers(doc).map((offer) => offer.id)).not.toContain("edit-site");
  });
});
