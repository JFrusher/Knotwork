import { expect, test } from "vitest";
import type { Knotwork } from "@jfrusher/knotwork";
import { eveningOnly } from "./dining";

const doc = (events: object[], guests: Record<string, object>) => ({ rsvp: { events }, guests }) as unknown as Knotwork;
const meal = { id: "meal", name: "Meal", invited: { kind: "side", side: "a" } };
const evening = { id: "eve", name: "Evening", meal: false };

test("a guest invited only to parts with no meal is an evening guest", () => {
  const guests = { day: { side: "a" }, ticked: { side: "a", invitedTo: ["eve"] }, other: { side: "b" } };
  expect([...eveningOnly(doc([meal, evening], guests))].sort()).toEqual(["other", "ticked"]);
});

test("with no events, or none without a meal, everyone eats", () => {
  expect(eveningOnly(doc([], { a: {} })).size).toBe(0);
  expect(eveningOnly(doc([meal], { a: { side: "b" } })).size).toBe(0);
});

test("a plus-one comes as their host does", () => {
  const guests = { host: { side: "a", invitedTo: ["eve"] }, plus: { side: "a", plusOneOf: "host" } };
  expect([...eveningOnly(doc([meal, evening], guests))].sort()).toEqual(["host", "plus"]);
});
