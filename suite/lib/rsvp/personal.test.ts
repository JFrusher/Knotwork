import { migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { newGuest } from "@/lib/model/factories";
import { keyId, personalLink } from "./personal";
import { newLink, readSecret, withLink, withSecret } from "./settings";
import type { RsvpLink } from "./store";

const published = (linkId: string, publishedAt: string): RsvpLink => ({ linkId, token: `tok-${linkId}`, key: `key-${linkId}`, fingerprint: "f", closesAt: null, acceptsLate: false, publishedAt });
const guests = {
  ada: newGuest({ id: "ada", firstName: "Ada", lastName: "Example", side: "a", familyId: "fam" }),
  bo: newGuest({ id: "bo", firstName: "Bo", lastName: "Example", side: "a", familyId: "fam" }),
  cy: newGuest({ id: "cy", firstName: "Cy", lastName: "Dent", side: "b", familyId: "other" }),
};
const sideA = { ...newLink("a"), scope: { kind: "side" as const, side: "a" as const } };
const everyone = { ...newLink("all"), scope: { kind: "all" as const } };
const doc = migrate({ guests, rsvp: withLink(withLink(withSecret({}), sideA), everyone) });
const links = [published("all", "2026-12-02T00:00:00Z"), published("a", "2026-12-01T00:00:00Z")];
const secret = readSecret(doc)!;
const keys = new Map([[keyId(secret, "ada"), "adakey"], [keyId(secret, "cy"), "cykey"]]);

test("a guest gets the oldest link that is for them, opening on their household and name", () => {
  expect(personalLink(doc, ["ada"], links, keys, "https://k.test")).toBe("https://k.test/rsvp/tok-a#k=key-a&h=fam&p=adakey");
});

test("a guest the first link is not for gets the next one that is", () => {
  expect(personalLink(doc, ["cy"], links, keys, "https://k.test")).toBe("https://k.test/rsvp/tok-all#k=key-all&h=other&p=cykey");
});

test("a card for a whole household opens on the household, not on one of them", () => {
  expect(personalLink(doc, ["ada", "bo"], links, keys, "https://k.test")).toBe("https://k.test/rsvp/tok-a#k=key-a&h=fam");
});

test("no link for the guest, or a guest not on the list, prints nothing", () => {
  expect(personalLink(doc, ["ada"], [], keys, "https://k.test")).toBe("");
  expect(personalLink(doc, ["gone"], links, keys, "https://k.test")).toBe("");
});

test("a plus-one's card carries their host's household link, and does not open on the host's name", () => {
  const withPlus = migrate({ guests: { ...guests, pl: newGuest({ id: "pl", firstName: "Pat", lastName: "Example", side: "a", plusOneOf: "ada" }) }, rsvp: withLink({}, sideA) });
  expect(personalLink(withPlus, ["pl"], links, keys, "https://k.test")).toBe("https://k.test/rsvp/tok-a#k=key-a&h=fam");
});

test("a host and their plus-one share a card that opens on the host, who answers for both", () => {
  const withPlus = migrate({ guests: { ...guests, pl: newGuest({ id: "pl", firstName: "Pat", lastName: "Example", side: "b", plusOneOf: "cy" }) }, rsvp: withLink(withSecret({}), everyone) });
  const own = new Map([[keyId(readSecret(withPlus)!, "cy"), "cykey"]]);
  expect(personalLink(withPlus, ["cy", "pl"], links, own, "https://k.test")).toBe("https://k.test/rsvp/tok-all#k=key-all&h=other&p=cykey");
});

test("a link that has stopped taking answers is passed over for one that still does", () => {
  const closed = { ...links[1]!, closesAt: "2020-01-01T00:00:00Z" };
  expect(personalLink(doc, ["ada"], [closed, links[0]!], keys, "https://k.test")).toBe("https://k.test/rsvp/tok-all#k=key-all&h=fam&p=adakey");
});
