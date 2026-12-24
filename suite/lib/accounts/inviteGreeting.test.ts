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

test("over-long details are cut to fit, so the greeting still reads", () => {
  const link = withGreeting("https://x.example/invite/t", { names: "a".repeat(300), date: "", from: "b".repeat(300) });
  expect(readGreeting(new URL(link).hash)).toEqual({ names: "a".repeat(200), date: "", from: "b".repeat(100) });
});
