import { BUNDLED_ICONS } from "../../assets/icons";
import type { IconRule } from "../types";
import type { GuestRow } from "../data/rows";

function key(value: string): string {
  return value.trim().toLowerCase();
}

/** Every spelling each bundled icon answers to, so "GF" or "Gluten Free" needs no rule. */
const BUNDLED_RULES: IconRule[] = BUNDLED_ICONS.flatMap((icon) =>
  icon.aliases.map((match) => ({ match, iconId: icon.id })),
);

/**
 * Picks the icon for a cell value: the couple's rule, else the bundled spelling.
 * A rule with no icon means "print nothing". Matching is exact once trimmed and
 * lower-cased — deliberately not fuzzy, because "Nut-Free" and "Not Free" are
 * one typo apart and guessing wrong feeds someone the wrong meal.
 */
export function resolveIconId(
  value: string,
  rules: IconRule[],
  fallbackIconId: string | null,
): string | null {
  const wanted = key(value);
  if (!wanted) return fallbackIconId;
  const rule = rules.find((r) => key(r.match) === wanted) ?? BUNDLED_RULES.find((r) => key(r.match) === wanted);
  return rule ? rule.iconId || null : fallbackIconId;
}

export function resolveIconForRow(
  row: GuestRow,
  sourceField: string,
  rules: IconRule[],
  fallbackIconId: string | null,
): string | null {
  return resolveIconId(row[sourceField] ?? "", rules, fallbackIconId);
}

/** Distinct values in a column, for building rules without typing them by hand. */
export function distinctValues(rows: GuestRow[], field: string): string[] {
  const seen = new Map<string, string>();
  for (const row of rows) {
    const raw = (row[field] ?? "").trim();
    if (!raw) continue;
    const k = key(raw);
    if (!seen.has(k)) seen.set(k, raw);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Column values with no rule and no fallback — these guests get no icon. */
export function unmappedValues(
  rows: GuestRow[],
  field: string,
  rules: IconRule[],
  fallbackIconId: string | null,
): string[] {
  if (fallbackIconId !== null) return [];
  return distinctValues(rows, field).filter(
    (value) => resolveIconId(value, rules, null) === null,
  );
}
