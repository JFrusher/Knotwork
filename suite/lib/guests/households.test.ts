import { migrate } from "@jfrusher/knotwork";
import { expect, test } from "vitest";
import { newGuest } from "@/lib/model/factories";
import { readGuests } from "@/lib/model/slices";
import { householdAddress, householdId, householdNames } from "./households";

const guest = (id: string, firstName: string, lastName: string, more = {}) => [id, newGuest({ id, firstName, lastName, ...more })] as const;
const doc = migrate({
  guests: Object.fromEntries([
    guest("ada", "Ada", "Byron", { familyId: "f" }),
    guest("tom", "Tom", "Byron", { familyId: "f" }),
    guest("grace", "Grace", "Byron", { familyId: "f" }),
    guest("pat", "Pat", "Dent", { plusOneOf: "ada" }),
    guest("nan", "Joan", "Byron", { familyId: "f", knownAs: "Granny Jo" }),
    guest("cy", "Cy", "Vane"),
  ]),
  seating: { families: { f: { id: "f", name: "Byron", memberIds: ["ada", "grace", "tom", "nan"] } } },
});
const all = readGuests(doc);
const names = (...ids: string[]) => householdNames(doc, ids.map((id) => all[id]!));

test("a household is a family, a plus-one goes with their host, and someone in no family is their own", () => {
  expect(["ada", "tom", "pat", "cy"].map((id) => householdId(all[id]!, all))).toEqual(["f", "f", "f", "cy"]);
});

test("a shared surname is said once, in the family's own order", () => {
  expect(names("tom", "grace", "ada")).toEqual({ everyone: "Ada, Grace and Tom Byron", family: "The Byron family", both: "The Byron family\nAda, Grace and Tom Byron" });
});

test("other surnames, and a name of their own, are kept whole", () => {
  expect(names("ada", "pat").everyone).toBe("Ada Byron and Pat Dent");
  expect(names("ada", "grace", "nan").everyone).toBe("Ada and Grace Byron and Granny Jo");
});

test("one person is only ever their own name", () => {
  expect(names("cy")).toEqual({ everyone: "Cy Vane", family: "Cy Vane", both: "Cy Vane" });
});

test("a family nobody has named, and a guest with no name yet, leave nothing odd on the card", () => {
  const unnamed = migrate({ ...doc, seating: { families: { f: { id: "f", name: "Family", memberIds: [] } } } });
  expect(householdNames(unnamed, [all["ada"]!, all["tom"]!]).both).toBe("Ada and Tom Byron");
  expect(householdNames(doc, [all["cy"]!, newGuest({ id: "blank" })]).everyone).toBe("Cy Vane");
});

test("a family the couple named in words of their own is named as they wrote it", () => {
  const own = migrate({ ...doc, seating: { families: { f: { id: "f", name: "The Byrons of Kent", memberIds: [] } } } });
  expect(householdNames(own, [all["ada"]!, all["tom"]!]).family).toBe("The Byrons of Kent");
});

test("anyone's address is the household's, their own first", () => {
  const at = (more: Record<string, string>) =>
    readGuests(migrate({ guests: Object.fromEntries(["ada", "tom", "cy"].map((id) => [id, newGuest({ id, familyId: id === "cy" ? null : "f", ...(more[id] ? { postalAddress: more[id] } : {}) })])) }));
  const some = at({ tom: "14 Mill Lane" });
  expect(["ada", "tom", "cy"].map((id) => householdAddress(some[id]!, some))).toEqual(["14 Mill Lane", "14 Mill Lane", ""]);
  const both = at({ ada: "1 The Green", tom: "14 Mill Lane" });
  expect(householdAddress(both["ada"]!, both)).toBe("1 The Green");
});
