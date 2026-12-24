import { expect, test } from "vitest";
import { coupleMailto } from "./coupleMailto";

test("both of the couple are written to, and nobody else", () => {
  const people = [
    { role: "partner" as const, email: "a@example.com" },
    { role: "partner" as const, email: "b?cc=x@example.com" },
    { role: "planner" as const, email: "p@example.com" },
  ];
  expect(coupleMailto(people, "Alex & Sam")).toBe("mailto:a@example.com,b%3Fcc=x@example.com?subject=Your%20wedding%2C%20Alex%20%26%20Sam");
  expect(coupleMailto(people.slice(2), "")).toBeNull();
});
