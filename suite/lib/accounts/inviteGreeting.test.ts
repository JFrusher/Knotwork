import { expect, test } from "vitest";
import { readGreeting, withGreeting } from "./inviteGreeting";

test("an invite's greeting survives the link, and a part of one is not shown", () => {
  const greeting = { names: "Priya & Tom", date: "2027-02-14", from: "Rowan Lane Weddings" };
  const link = new URL(withGreeting("https://example.com/invite/abc", greeting));
  expect(link.pathname).toBe("/invite/abc");
  expect(readGreeting(link.hash)).toEqual(greeting);
  expect(readGreeting("#names=Priya")).toBeNull();
  expect(readGreeting("")).toBeNull();
});
