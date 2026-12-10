// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { countdownEmail, countdownScope, dueMilestone } from "./email";

const example = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
const date = example.event.date as string;
const daysBefore = (n: number) => new Date(Date.parse(`${date}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const email = (n: number, last: number | null = null) => countdownEmail(example, daysBefore(n), last, "https://k.example", "https://k.example/u");

test("each step is due once, from the day it is reached", () => {
  expect(dueMilestone(120, null)).toBeNull();
  expect(dueMilestone(90, null)).toBe(90);
  expect(dueMilestone(75, null)).toBe(90);
  expect(dueMilestone(75, 90)).toBeNull();
  expect(dueMilestone(60, 90)).toBe(60);
  expect(dueMilestone(20, 60)).toBe(30);
  expect(dueMilestone(7, 14)).toBe(7);
  expect(dueMilestone(1, 7)).toBeNull();
  expect(dueMilestone(0, 7)).toBeNull();
  expect(dueMilestone(-1, null)).toBeNull();
});

test("the email says days and what is left, links the next steps, and can be stopped in one click", () => {
  const sent = email(30)!;
  expect(sent.milestone).toBe(30);
  expect(sent.subject).toMatch(/^30 days to go, \d+ things left$/);
  expect(sent.text).toMatch(/^- .+: https:\/\/k\.example\/\w/m);
  expect(sent.text).toContain("https://k.example/u");
  expect(sent.html).toContain('href="https://k.example/u"');
});

test("it carries no words the couple wrote", () => {
  const sent = email(30)!;
  const written = JSON.stringify(example).match(/"(?:name|first|last)":"([^"]{3,})"/g) ?? [];
  for (const field of written) expect(sent.text).not.toContain(field.split(":")[1]!.replaceAll('"', ""));
});

test("nothing goes out with no date, outside the steps, or when already sent", () => {
  expect(countdownEmail({}, "2026-09-28", null, "https://k.example", "u")).toBeNull();
  expect(email(120)).toBeNull();
  expect(email(30, 30)).toBeNull();
});

test("progress is kept per wedding and date, so a moved date starts the steps again", () => {
  expect(countdownScope("w1", example)).toBe(`w1:${date}`);
  expect(countdownScope("w1", { ...example, event: { ...example.event, date: "2029-01-01" } })).toBe("w1:2029-01-01");
});
