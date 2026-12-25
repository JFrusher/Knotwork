import { expect, test } from "vitest";
import { newClient } from "./clients";
import { weeklyUpdate } from "./update";

test("the update says what was done this week, what is due soon and what is owed", () => {
  const todo = (text: string, due: string, done: boolean, doneOn: string) => ({ id: crypto.randomUUID(), text, due, done, doneOn });
  const content = {
    ...newClient(null, "Gus and Hal").content,
    contact: "gus@example.com",
    todos: [todo("Book the florist", "", true, "2027-03-09"), todo("Old job", "", true, "2027-03-01"), todo("Chase menus", "2027-03-20", false, ""), todo("Far off", "2027-06-01", false, "")],
    deposit: { amount: 500, due: "2027-03-12", paid: false },
  };
  const href = weeklyUpdate(content, "2027-03-10");
  expect(href).toMatch(/^mailto:gus@example\.com\?/);
  const body = decodeURIComponent(href.split("&body=")[1]!);
  expect(body).toContain("Done\r\n- Book the florist");
  expect(body).toContain("Coming up\r\n- Chase menus (by");
  expect(body).toContain("Deposit of £500.00");
  expect(body).not.toMatch(/Old job|Far off/);
});
