import { expect, test } from "vitest";
import { todosFrom } from "./clients";

test("meeting notes become one to-do a line, bullets taken off", () => {
  const made = todosFrom("- Ring the florist\n\n2) Send menus\n• Book 2 rooms", "2027-03-01", true);
  expect(made.map((t) => [t.text, t.due, t.theirs])).toEqual([
    ["Ring the florist", "2027-03-01", true],
    ["Send menus", "2027-03-01", true],
    ["Book 2 rooms", "2027-03-01", true],
  ]);
});
