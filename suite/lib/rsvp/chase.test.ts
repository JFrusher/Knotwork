import { expect, test } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { newGuest } from "@/lib/model/factories";
import { stillToReply } from "./chase";
import { responseKey } from "./form";

const guest = (id: string, rest: object = {}) => ({ ...newGuest({ id, firstName: id, lastName: "Example" }), ...rest });
const doc = migrate({
  rsvp: { secret: "s".repeat(32) },
  guests: {
    ada: guest("ada", { familyId: "f1" }),
    bo: guest("bo", { familyId: "f1" }),
    said: guest("said", { familyId: "f1", rsvpStatus: "confirmed" }),
    maybe: guest("maybe", { rsvpAt: "2026-12-01T00:00:00Z" }),
    sent: guest("sent"),
    solo: guest("solo"),
    plus: guest("plus", { plusOneOf: "solo" }),
  },
});

test("a household's waiting members share one reminder; anyone heard from is left alone", async () => {
  const secret = "s".repeat(32);
  const rows = await stillToReply(doc, { kind: "all" }, [await responseKey(secret, "sent")]);
  expect(rows.map((r) => [r.household, r.person, r.guests.map((g) => g.id)])).toEqual([
    ["f1", null, ["ada", "bo"]],
    [null, await responseKey(secret, "solo"), ["solo"]],
  ]);
});

test("a link for one household chases only that household", async () => {
  const rows = await stillToReply(doc, { kind: "household", id: "f1" }, []);
  expect(rows.flatMap((r) => r.guests.map((g) => g.id))).toEqual(["ada", "bo"]);
});
