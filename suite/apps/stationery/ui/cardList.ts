import type { Artefact } from "../core/data/artefacts";

export type CardStatus = "ok" | "shrunk" | "overflow" | "unseated";
export type CardFilter = "all" | "unseated" | "shrunk" | "edited";

/** One card's state for the list and the heatmap. Unseated wins: it is the one that needs a person. */
export function cardStatus(artefact: Artefact, headroom: number | undefined): CardStatus {
  const row = artefact.row;
  if (artefact.rows.length === 1 && "Table" in row && !row.Table?.trim()) return "unseated";
  const h = headroom ?? 1;
  return h <= 0 ? "overflow" : h < 1 ? "shrunk" : "ok";
}

export function matchesFilter(filter: CardFilter, status: CardStatus, edited: boolean): boolean {
  if (filter === "unseated") return status === "unseated";
  if (filter === "shrunk") return status === "shrunk" || status === "overflow";
  if (filter === "edited") return edited;
  return true;
}

export function matchesQuery(query: string, artefact: Artefact): boolean {
  const q = query.trim().toLowerCase();
  return q === "" || `${artefact.label} ${artefact.row.Table ?? ""}`.toLowerCase().includes(q);
}
