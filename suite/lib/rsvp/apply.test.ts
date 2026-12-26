import { describe, expect, it } from "vitest";
import { newGuest } from "@/lib/model/factories";
import type { GuestSlices } from "@/lib/guests/edit";
import { applyItem, guestsByKey, sortAnswers, type Item, type Opened } from "./apply";
import { newLink, withSecret, type RsvpLinkSettings, type RsvpQuestion } from "./settings";
import { migrate } from "@jfrusher/knotwork";

const ada = newGuest({ id: "ada", firstName: "Ada", lastName: "Example", assignedTableId: "t1", side: "a" });
const slices = (): GuestSlices => ({ guests: { ada: ada as unknown as Record<string, unknown> }, seating: {} });
const opened = (answer: object, key = "k-ada"): Opened => ({
  responseKey: key, linkId: "l", submittedAt: "2026-12-21T10:00:00.000Z", late: false,
  answer: { v: 1, name: "Ada Example", status: "yes", at: "2026-12-21T10:00:00.000Z", ...answer } as Opened["answer"],
});
const sort = (o: Opened, apply: "straight" | "check" = "straight", guest = ada) =>
  sortAnswers([o], () => new Map([["k-ada", guest]]), () => ({ ...newLink("l"), apply }))[0]!;
const guestsOf = (s: GuestSlices) => Object.values(s.guests) as Array<Record<string, unknown>>;

describe("sorting answers", () => {
  it("a named guest's first answer can go straight in, only when the link says so", () => {
    expect(sort(opened({}))).toMatchObject({ kind: "reply", straight: true, guestId: "ada" });
    expect(sort(opened({}), "check").straight).toBe(false);
  });
  it("an answer from a guest who already answered, one with plus-ones, and a stranger are never straight", () => {
    expect(sort(opened({}), "straight", { ...ada, rsvpAt: "2026-12-01T00:00:00Z" })).toMatchObject({ kind: "changed", straight: false });
    expect(sort(opened({ plusOnes: [{ name: "Sam Guest" }] }))).toMatchObject({ kind: "plus-ones", straight: false });
    expect(sort(opened({}, "other"))).toMatchObject({ kind: "new", guestId: null, straight: false });
  });
  it("an answer that differs from what the couple set by hand waits for them, one that agrees does not", () => {
    expect(sort(opened({ status: "no" }), "straight", { ...ada, rsvpStatus: "confirmed" })).toMatchObject({ kind: "changed", straight: false });
    expect(sort(opened({ status: "maybe" }), "straight", { ...ada, rsvpStatus: "declined" }).straight).toBe(false);
    expect(sort(opened({}), "straight", { ...ada, rsvpStatus: "confirmed" }).straight).toBe(true);
  });
  it("a no from a seated guest is marked, so the couple is told a chair is coming free", () => {
    expect(sort(opened({ status: "no" })).seated).toBe(true);
  });
});

describe("applying an answer", () => {
  it("sets the reply, what they eat, when, and their message", () => {
    const out = guestsOf(applyItem(slices(), sort(opened({ diet: "vegan", message: "Can't wait" })), newLink("l")))[0]!;
    expect(out).toMatchObject({ rsvpStatus: "confirmed", dietaryRaw: "vegan", rsvpAt: "2026-12-21T10:00:00.000Z", notes: "RSVP message: Can't wait" });
  });
  it("keeps the answer for each event on the guest", () => {
    const events = { cer: "yes", eve: "no" };
    expect(guestsOf(applyItem(slices(), sort(opened({ events })), newLink("l")))[0]).toMatchObject({ rsvpStatus: "confirmed", rsvpEvents: events });
  });
  it("keeps the answers to the couple's questions on the guest", () => {
    const out = guestsOf(applyItem(slices(), sort(opened({ answers: { song: "Dancing Queen", bus: ["Yes"] } })), newLink("l")))[0]!;
    expect(out).toMatchObject({ rsvpAnswers: { song: "Dancing Queen", bus: ["Yes"] } });
  });
  it("puts a guest with no group into the one their answer leads to, but never moves one who has a group", () => {
    const question = { id: "how", text: "How do you know us?", groups: { School: "g1", Work: "gone" } } as unknown as RsvpQuestion;
    const withGroups = (guest: object): GuestSlices => ({ guests: { ada: guest }, seating: { groups: { g1: { id: "g1", name: "School" } } } });
    const go = (guest: object, how: string) => applyItem(withGroups(guest), sort(opened({ answers: { how } })), newLink("l"), [question]);
    expect(go(ada, "School").guests["ada"]).toMatchObject({ groupId: "g1" });
    expect(go({ ...ada, groupId: "g9" }, "School").guests["ada"]).toMatchObject({ groupId: "g9" });
    expect((go(ada, "Work").guests["ada"] as { groupId: unknown }).groupId).toBeNull();
  });
  it("a group answer groups the guest and leaves their household as it is", () => {
    const question = { id: "how", text: "How do you know us?", groups: { School: "g1" } } as unknown as RsvpQuestion;
    const room: GuestSlices = {
      guests: { ada: { ...ada, familyId: "f" }, bo: { ...ada, id: "bo", familyId: "f", assignedTableId: null } },
      seating: { groups: { g1: { id: "g1", name: "School", memberIds: [] } }, families: { f: { id: "f", name: "Example", memberIds: ["ada", "bo"] } } },
    };
    const out = applyItem(room, sort(opened({ answers: { how: "School" } })), newLink("l"), [question]);
    expect(out.guests["ada"]).toMatchObject({ groupId: "g1", familyId: "f" });
    expect(out.guests["bo"]).toMatchObject({ familyId: "f", groupId: null });
  });
  it("a no empties the chair", () => {
    expect(guestsOf(applyItem(slices(), sort(opened({ status: "no" })), newLink("l")))[0]).toMatchObject({ rsvpStatus: "declined", assignedTableId: null });
  });
  it("a stranger is added with the link's side, group and tags, and flagged to check", () => {
    const link = { ...newLink("l"), preset: { side: "b" as const, groupId: "g1", subgroupId: null, tags: ["Work"] } };
    const seated = { ...slices(), seating: { groups: { g1: { id: "g1", name: "Work", memberIds: [] } } } };
    const done = applyItem(seated, sort(opened({ name: "Cy New Person", diet: "vegan" }, "other")), link);
    const out = guestsOf(done).find((g) => g["firstName"] === "Cy")!;
    expect(out).toMatchObject({ lastName: "New Person", side: "b", groupId: "g1", tags: ["Work", "RSVP: new, check"], rsvpStatus: "confirmed", dietaryRaw: "vegan" });
    expect(out["dietary"]).toBeTruthy();
    expect((done.seating["groups"] as Record<string, { memberIds: string[] }>)["g1"]!.memberIds).toEqual([out["id"]]);
  });
  it("a stranger on a link set only to a subgroup joins its parent group too", () => {
    const link = { ...newLink("l"), preset: { side: "" as const, groupId: null, subgroupId: "s1", tags: [] } };
    const seated = { ...slices(), seating: { groups: { g1: { id: "g1", name: "Work", memberIds: [] } }, subgroups: { s1: { id: "s1", name: "Office", parentGroupId: "g1", memberIds: [] } } } };
    const out = guestsOf(applyItem(seated, sort(opened({ name: "Cy New" }, "other")), link)).find((g) => g["firstName"] === "Cy")!;
    expect(out).toMatchObject({ groupId: "g1", subgroupId: "s1" });
  });
  it("a plus-one joins their host's household when it exists, and none is made when it does not", () => {
    const host = { ...ada, familyId: "f1" };
    const withFamily: GuestSlices = { guests: { ada: host }, seating: { families: { f1: { id: "f1", memberIds: ["ada"] } } } };
    const done = applyItem(withFamily, sort(opened({ plusOnes: [{ name: "Sam Guest" }] }), "straight", host as typeof ada), newLink("l"));
    const sam = guestsOf(done).find((g) => g["firstName"] === "Sam")!;
    expect(sam["familyId"]).toBe("f1");
    expect((done.seating["families"] as Record<string, { memberIds: string[] }>)["f1"]!.memberIds).toEqual(["ada", sam["id"]]);
    const none = applyItem(slices(), sort(opened({ plusOnes: [{ name: "Sam Guest" }] })), newLink("l"));
    expect(none.seating["families"]).toBeUndefined();
  });
  it("a replaced answer is checked even when the guest was never marked as having replied", () => {
    expect(sort({ ...opened({}), replaced: true })).toMatchObject({ kind: "changed", straight: false });
  });
  it("a host who says no and does not mention plus-ones keeps the ones they brought, flagged", () => {
    const first = applyItem(slices(), sort(opened({ plusOnes: [{ name: "Sam Guest" }] })), newLink("l"));
    const out = guestsOf(applyItem(first, sort(opened({ status: "no" })), newLink("l"))).find((g) => g["firstName"] === "Sam")!;
    expect(out).toMatchObject({ plusOneOf: "ada", tags: ["RSVP: new, check", "RSVP: host declined, check"] });
  });
  it("plus-ones become guests of the host, in their group, flagged to check", () => {
    const out = guestsOf(applyItem(slices(), sort(opened({ plusOnes: [{ name: "Sam Guest", diet: "no nuts" }] })), newLink("l")));
    expect(out.find((g) => g["firstName"] === "Sam")).toMatchObject({ plusOneOf: "ada", side: "a", dietaryRaw: "no nuts", tags: ["RSVP: new, check"] });
  });
  it("a host who says no leaves a plus-one still down as coming flagged, not changed", () => {
    const s = slices();
    s.guests["sam"] = newGuest({ id: "sam", firstName: "Sam", plusOneOf: "ada", rsvpStatus: "confirmed" }) as unknown as Record<string, unknown>;
    const out = applyItem(s, sort(opened({ status: "no" })), newLink("l")).guests["sam"] as Record<string, unknown>;
    expect(out).toMatchObject({ rsvpStatus: "confirmed", tags: ["RSVP: host declined, check"] });
  });
  it("a late answer is tagged late", () => {
    const item: Item = { ...sort(opened({})), late: true };
    expect(guestsOf(applyItem(slices(), item, newLink("l")))[0]!["tags"]).toContain("RSVP: late");
  });
});

describe("answering again", () => {
  it("someone added from an answer is found by their key, so the second answer updates them", async () => {
    const first = applyItem(slices(), sort(opened({ name: "Cy New" }, "dev-key")), newLink("l"));
    const doc = migrate({ guests: first.guests, rsvp: withSecret({}) });
    const found = (await guestsByKey(doc)).get("dev-key");
    expect(found).toMatchObject({ firstName: "Cy", rsvpKey: "dev-key" });
    expect(sortAnswers([opened({ name: "Cy New", status: "no" }, "dev-key")], () => new Map([["dev-key", found!]]), () => newLink("l"))[0]!.kind).toBe("changed");
  });
  it("a corrected answer updates the plus-one it brought, drops one it no longer names, and never doubles one", () => {
    const withTwo = opened({ plusOnes: [{ name: "Sam Guest" }, { name: "Kim Guest" }] });
    const once = applyItem(slices(), sort(withTwo), newLink("l"));
    const corrected = opened({ plusOnes: [{ name: "sam guest", diet: "no nuts" }] });
    const twice = applyItem(once, sort(corrected), newLink("l"));
    const plus = guestsOf(twice).filter((g) => g["plusOneOf"] === "ada");
    expect(plus).toHaveLength(1);
    expect(plus[0]).toMatchObject({ firstName: "Sam", dietaryRaw: "no nuts" });
  });
  it("an answer from a guest taken off the list since is added as someone new, not as a blank row", () => {
    const item = sort(opened({}));
    const out = guestsOf(applyItem({ guests: {}, seating: {} }, item, newLink("l")));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ firstName: "Ada", lastName: "Example", tags: ["RSVP: new, check"] });
  });
});

describe("a postal address in an answer", () => {
  it("is the whole household's, and nobody else's", () => {
    const guests = {
      ada: { ...ada, familyId: "f" },
      tom: newGuest({ id: "tom", firstName: "Tom", familyId: "f" }),
      jo: newGuest({ id: "jo", firstName: "Jo" }),
    } as unknown as GuestSlices["guests"];
    const item = sort(opened({ address: "14 Mill Lane\nLudlow" }));
    const asks = { fields: { address: true } } as unknown as RsvpLinkSettings;
    const after = applyItem({ guests, seating: {} }, item, asks);
    expect(guestsOf(after).map((g) => g["postalAddress"])).toEqual(["14 Mill Lane\nLudlow", "14 Mill Lane\nLudlow", undefined]);
  });

  const posted = (over: object = {}) =>
    ({
      ada: { ...ada, familyId: "f", postalAddress: "1 Old Road", ...over },
      kit: newGuest({ id: "kit", firstName: "Kit", familyId: "f", postalAddress: "9 Own Flat" }),
    }) as unknown as GuestSlices["guests"];
  const asks = { fields: { address: true } } as unknown as RsvpLinkSettings;

  it("leaves a relative their own flat", () => {
    const item = sort(opened({ address: "2 New Road" }));
    const after = applyItem({ guests: posted(), seating: {} }, item, asks);
    expect(guestsOf(after).map((g) => g["postalAddress"])).toEqual(["2 New Road", "9 Own Flat"]);
  });

  it("waits for the couple before writing over an address they have", () => {
    const item = sort(opened({ address: "2 New Road" }), "straight", (posted() as unknown as Record<string, typeof ada>)["ada"]!);
    expect([item.kind, item.straight]).toEqual(["changed", false]);
  });

  it("is ignored from a link that does not ask", () => {
    const item = sort(opened({ address: "2 New Road" }));
    const after = applyItem({ guests: posted(), seating: {} }, item, { fields: { address: false } } as unknown as RsvpLinkSettings);
    expect(guestsOf(after)[0]!["postalAddress"]).toBe("1 Old Road");
  });
});

