// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { newLink, withLink, withSecret } from "@/lib/rsvp/settings";
import { artefactsOf } from "../core/data/parts";

vi.mock("idb-keyval", () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));

const { emptyKnotwork, migrate } = await import("@jfrusher/knotwork");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useRsvpLinks } = await import("@/lib/rsvp/links");
const { useStationery } = await import("./store");
const { initialSuite } = await import("./design");

type Raw = Record<string, any>;
const cards = () => {
  const { template, rows, headers, rowIds } = useStationery.getState();
  return artefactsOf(template, rows, headers, rowIds);
};

beforeEach(() => {
  const raw = {
    ...(emptyKnotwork() as unknown as Raw),
    guests: {
      ada: { id: "ada", firstName: "Ada", lastName: "Byron", familyId: "f" },
      tom: { id: "tom", firstName: "Tom", lastName: "Byron", familyId: "f" },
      no: { id: "no", firstName: "Nell", lastName: "Byron", familyId: "f", rsvpStatus: "declined" },
      zed: { id: "zed", firstName: "Zed", lastName: "Hale" },
      pat: { id: "pat", firstName: "Pat", lastName: "Dent", plusOneOf: "zed" },
      cy: { id: "cy", firstName: "Cy", lastName: "Vane" },
    },
    seating: { families: { f: { id: "f", name: "Byron", memberIds: ["tom", "ada", "no"] } } },
    rsvp: withLink(withSecret({}), { ...newLink("all"), scope: { kind: "all" } }),
    stationery: { version: 3, savedAt: null, ...initialSuite() },
  };
  useKnotworkStore.setState({ status: "ready", weddingId: "w1", raw, doc: migrate(raw), past: [], future: [] });
  useRsvpLinks.setState({ weddingId: "w1", links: [{ linkId: "all", token: "tok", key: "key", fingerprint: "f", closesAt: null, acceptsLate: false, publishedAt: "2026-12-01T00:00:00Z" }], answers: [], problem: null });
  useStationery.getState().openPiece("invitation-household");
});

test("there is one invitation for a household and one for someone on their own, each with its own reply link", async () => {
  expect(cards().map((card) => card.row["Household"])).toEqual(["Tom and Ada Byron", "Cy Vane", "Zed Hale and Pat Dent"]);
  // What the design's own code points at, so it cannot print one person's link for them all.
  expect(useStationery.getState().template.elements).toContainEqual(expect.objectContaining({ kind: "qr", data: "{{Household RSVP Link}}" }));
  expect(cards()[0]!.row["Household RSVP Link"]).toMatch(/\/rsvp\/tok#k=key&h=f$/);
  // Someone alone is opened on, once their answer key is worked out.
  await vi.waitFor(() => expect(cards()[1]!.row["Household RSVP Link"]).toMatch(/\/rsvp\/tok#k=key&p=.+/));
});

test("choosing how households are named changes the words on the design, and back", () => {
  const words = () => useStationery.getState().template.elements.flatMap((el) => (el.id === "household" && el.kind === "text" ? [el.template] : []));
  useStationery.getState().nameHouseholds("Household in Full");
  expect(words()).toEqual(["{{Household in Full}}"]);
  useStationery.getState().nameHouseholds("Household");
  expect(words()).toEqual(["{{Household}}"]);
});

test("the invitation for each guest is still there, one card a person", () => {
  useStationery.getState().openPiece("invitation-classic");
  expect(cards()).toHaveLength(5);
});

test("two households combined get one invitation between them, whoever joins a family afterwards", () => {
  const { rowIds, combineRows } = useStationery.getState();
  combineRows([rowIds.indexOf("ada"), rowIds.indexOf("cy")]);
  expect(cards()).toHaveLength(2);
  expect(cards()[0]!.row["Household"]).toBe("Tom and Ada Byron & Cy Vane");
  expect(cards()[0]!.row["Household in Full"]).toBe("The Byron family & Cy Vane\nTom and Ada Byron & Cy Vane");
  // Two households share no one link, so theirs is the open one.
  expect(cards()[0]!.row["Household RSVP Link"]).toMatch(/\/rsvp\/tok#k=key$/);
});

test("a guest combined with their plus-one is still opened on by their code", async () => {
  useStationery.getState().openPiece("invitation-classic");
  const { rowIds, combineRows } = useStationery.getState();
  combineRows([rowIds.indexOf("zed"), rowIds.indexOf("pat")]);
  // As after a reload: the card is already combined, and nobody's answer key has been worked out.
  const raw = { ...useKnotworkStore.getState().raw, rsvp: withLink(withSecret({}), { ...newLink("all"), scope: { kind: "all" } }) };
  useKnotworkStore.setState({ raw, doc: migrate(raw) });
  useStationery.getState().openPiece("invitation-classic");
  await vi.waitFor(() => expect(cards().find((card) => card.row["First Name"] === "Zed & Pat")!.row["RSVP Link"]).toMatch(/&p=.+/));
});
