// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

/**
 * The `Database` workflow changes the schema while the previous app is still
 * serving, and a rollback in Vercel leaves it changed. So a migration adds; it
 * does not remove or rename (CONTRIBUTING.md, "Changing the database").
 *
 * When the old app really no longer uses what goes, say why in the file:
 * `-- old-app-safe: <reason>`.
 */

const folder = join(process.cwd(), "..", "supabase", "migrations");
/** The newest migration that was live before this check existed. */
const CHECKED_AFTER = "20261222000001";
// The word COLUMN is optional in Postgres, so any DROP counts unless it names something the app never reads.
const BREAKING =
  /\b(drop\s+(?!(constraint|default|not\s+null|policy|trigger|index|identity|expression)\b)|rename\b|set\s+not\s+null\b|alter\s+(column\s+)?\S+\s+(set\s+data\s+)?type\b)|(^|;)\s*truncate\b/im;

function breaks(sql: string): boolean {
  if (/^--\s*old-app-safe:\s*\S/m.test(sql)) return false;
  return BREAKING.test(sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""));
}

test("new migrations keep the previous app working", () => {
  const broken = readdirSync(folder).filter(
    (file) => file.slice(0, 14) > CHECKED_AFTER && breaks(readFileSync(join(folder, file), "utf8")),
  );
  expect(broken).toEqual([]);
});

test("the check catches removals and renames, and not comments or additions", () => {
  expect(breaks("alter table public.a drop column b;")).toBe(true);
  expect(breaks("DROP FUNCTION if exists public.f(text);")).toBe(true);
  expect(breaks("alter table public.a rename to c;")).toBe(true);
  expect(breaks("alter table public.a drop b;")).toBe(true);
  expect(breaks("alter table public.a rename b to c;")).toBe(true);
  expect(breaks("alter table public.a alter b type bigint;")).toBe(true);
  expect(breaks("truncate public.a;")).toBe(true);
  expect(breaks("drop policy if exists p on public.a; alter table public.a drop constraint c;")).toBe(false);
  expect(breaks("alter type public.role add value 'x';")).toBe(false);
  expect(breaks("alter table public.a alter column b type bigint;")).toBe(true);
  expect(breaks("-- we never drop table here\nalter table public.a add column b text;")).toBe(false);
  expect(breaks("-- old-app-safe: unused since 0.30.0\ndrop table public.a;")).toBe(false);
});
