import { expect, test } from "vitest";
import type { Crew, Team } from "@/lib/model/types";
import { supplierCardSchema, teamsWithCard } from "./card";

const card = { name: "Petal & Co", work: "Florist", phone: "01632 960001", email: "hello@petal.example", website: "https://petal.example", needs: "A table by the door" };
const crew = (...teams: Partial<Team>[]) => ({ teams, people: [], jobs: [] }) as unknown as Crew;

test("a new supplier is added with their trade and needs", () => {
  const [team] = teamsWithCard(crew(), card);
  expect(team).toMatchObject({ name: "Petal & Co", tag: "florist", phone: "01632 960001", email: "hello@petal.example", cost: null });
  expect(team!.notes).toBe("Needs on the day: A table by the door\nWebsite: https://petal.example");
});

test("a supplier the couple typed in only has its gaps filled", () => {
  const typed = { id: "t1", tag: "florist", name: "Petal and co", email: "HELLO@petal.example", phone: "07700 900000", notes: "" };
  const teams = teamsWithCard(crew(typed), card);
  expect(teams).toHaveLength(1);
  expect(teams[0]).toMatchObject({ name: "Petal and co", phone: "07700 900000", email: "HELLO@petal.example" });
  expect(teams[0]!.notes).toContain("A table by the door");
});

test("a trade somebody else already has is not taken twice", () => {
  const teams = teamsWithCard(crew({ id: "t1", tag: "florist", name: "Other", email: "" }), card);
  expect(teams[1]!.tag).toBeNull();
});

test("a card takes only web addresses as its website", () => {
  expect(supplierCardSchema.safeParse({ ...card, website: "javascript:alert(1)" }).success).toBe(false);
  expect(supplierCardSchema.safeParse({ ...card, extra: 1 }).success).toBe(false);
  expect(supplierCardSchema.safeParse({ ...card, website: "", email: "" }).success).toBe(true);
});

test("their needs go after notes the couple typed, once", () => {
  const typed = { id: "t1", tag: null, name: "Petal & Co", email: "", phone: "", notes: "paid deposit" };
  const [once] = teamsWithCard(crew(typed), card);
  expect(once!.notes).toBe("paid deposit\nNeeds on the day: A table by the door\nWebsite: https://petal.example");
  expect(teamsWithCard(crew(once!), card)[0]!.notes).toBe(once!.notes);
});

test("the stand-in made from the running order's tag becomes the supplier", () => {
  const standIn = { id: "t1", tag: "florist", name: "florist", email: "", phone: "", notes: "" };
  const teams = teamsWithCard(crew(standIn), card);
  expect(teams).toHaveLength(1);
  expect(teams[0]).toMatchObject({ id: "t1", tag: "florist", name: "Petal & Co" });
});

test("the supplier with the card's email wins over an earlier one with its name", () => {
  const namesake = { id: "t1", tag: null, name: "Petal & Co", email: "", phone: "", notes: "" };
  const byEmail = { id: "t2", tag: "DJ", name: "DJ", email: card.email, phone: "", notes: "" };
  const teams = teamsWithCard(crew(namesake, byEmail), card);
  expect(teams[0]).toEqual(namesake);
  // A name the couple gave an address to is theirs, even when it matches the tag.
  expect(teams[1]).toMatchObject({ name: "DJ", phone: card.phone });
});

test("a longer website already in the notes does not count as the card's", () => {
  const typed = { id: "t1", tag: null, name: "Petal & Co", email: "", phone: "", notes: "Website: https://petal.example/old" };
  expect(teamsWithCard(crew(typed), card)[0]!.notes.split("\n")).toContain("Website: https://petal.example");
});
