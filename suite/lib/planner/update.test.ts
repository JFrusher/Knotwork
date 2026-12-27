import { expect, test } from "vitest";
import { newClient, todosFrom } from "./clients";
import { weeklyUpdate } from "./update";

test("the update says what was done this week, what is due soon and what is owed", () => {
  const todo = (text: string, due: string, done: boolean, doneOn: string) => ({ id: crypto.randomUUID(), text, due, done, doneOn, theirs: false });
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

test("what is theirs to do is asked for, not listed as the planner's", () => {
  const content = { ...newClient(null, "Gus and Hal").content, todos: todosFrom("Choose the menu", "", true) };
  const body = decodeURIComponent(weeklyUpdate(content, "2027-03-10").split("&body=")[1]!);
  expect(body).toContain("What I need from you:\r\n- Choose the menu");
  expect(body).not.toContain("Coming up");
});

test("with no address in the record it goes to the couple who joined, and the record's own address wins", () => {
  const content = newClient(null, "Gus and Hal").content;
  expect(weeklyUpdate(content, "2027-03-10", "gus@example.com,hal@example.com")).toMatch(/^mailto:gus@example\.com,hal@example\.com\?/);
  expect(weeklyUpdate({ ...content, contact: "work@example.com" }, "2027-03-10", "gus@example.com")).toMatch(/^mailto:work@example\.com\?/);
});
