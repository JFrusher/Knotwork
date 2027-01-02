import { allNeeds, type VenueSheet } from "@/lib/tables/sheet";
import type { Box, Boxes } from "@/lib/model/types";
import { addBox, addItem } from "./actions";

/**
 * What the couple said they bring to the tables, as a box, made once on request
 * and Boxes' own from then on, like the drinks: a change to the tables is said,
 * never applied.
 */

export const TABLE_THINGS = "Things for the tables";

type Tables = Pick<VenueSheet, "setups" | "tables">;

/** What goes in the box: only what is the couple's to bring. */
export const tableThings = (tables: Tables) => allNeeds(tables).filter((need) => need.brings === "us");

/** The box, or the same boxes when there is one already. */
export function withTableThings(boxes: Boxes, tables: Tables): Boxes {
  if (boxes.boxes.some((box) => box.name.trim().toLowerCase() === TABLE_THINGS.toLowerCase())) return boxes;
  const added = addBox(boxes, { name: TABLE_THINGS });
  const box = added.boxes[added.boxes.length - 1]!;
  return tableThings(tables).reduce((next, need) => addItem(next, box.id, need.name, need.total), added);
}

/** Whether the tables now need something other than what is in the box. */
export function tableThingsChanged(box: Box, tables: Tables): boolean {
  const now = tableThings(tables);
  return now.length !== box.items.length || now.some((need, i) => box.items[i]!.label !== need.name || box.items[i]!.quantity !== need.total);
}
