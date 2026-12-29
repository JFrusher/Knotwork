import type { Knotwork } from "@jfrusher/knotwork";
import { cached } from "@/lib/model/slices";
import { planFrom } from "@/apps/seating/store/plan";
import { layoutFloorPlan, tableOutline } from "@/apps/seating/utils/floorPlanSvg";
import { getWallSegments } from "@/lib/seating/walls";
import { SEAT_RADIUS, type TableGeometry } from "@/apps/seating/utils/seatPositions";
import { getTableInterior } from "@/apps/seating/utils/tableGrid";
import type { GuestRow } from "../core/data/rows";
import type { RoomScene, RoomTable } from "../core/types";
import { roomRows } from "./fromRoom";

/**
 * The seating plan as a room element draws it, once per document.
 *
 * Read through Seating's own geometry pass — the one its editor, its printed
 * chart and the guest link's plan all use — so a table on the board is where it
 * is on the screen, chairs and all. Core gets plain numbers and knows nothing of
 * Seating.
 */
export function roomScene(doc: Knotwork): RoomScene {
  return cached(doc, "stationery.roomScene", () => build(doc));
}

function build(doc: Knotwork): RoomScene {
  const layout = layoutFloorPlan(planFrom({ guests: doc.guests, seating: doc.seating }, doc.event));
  // Each sitter as their own card reads them, so a chair can be named with any
  // token a card can use.
  const room = roomRows(doc);
  const rowOf = new Map<string, GuestRow>(room.rowIds.map((id, i) => [id, room.rows[i]!]));

  const tables: RoomTable[] = layout.geoms.map(({ t, g }) => ({
    label: t.label,
    x: t.x,
    y: t.y,
    rotationDeg: t.rotation || 0,
    ...tableOutline(g),
    numbered: t.seatMode === "seat",
    interior: interiorOf(g),
    seats: layout.seats
      .filter((seat) => seat.table.id === t.id)
      .sort((a, b) => a.index - b.index)
      .map((seat) => ({
        x: seat.x,
        y: seat.y,
        out: { x: seat.nx, y: seat.ny },
        number: seat.index + 1,
        row: (seat.guest && rowOf.get(seat.guest.id)) ?? null,
      })),
  }));

  return {
    bounds: { x: layout.minX, y: layout.minY, w: layout.width, h: layout.height },
    walls: layout.spaces.flatMap(getWallSegments).map((wall) => [
      { x: wall.x1, y: wall.y1 },
      { x: wall.x2, y: wall.y2 },
    ]),
    seatRadius: SEAT_RADIUS,
    tables,
  };
}

/** The largest box inside a table, about its own centre: where a free-seating table's names go. */
function interiorOf(g: TableGeometry): RoomTable["interior"] {
  const inside = getTableInterior(g);
  return { x: -inside.width / 2, y: inside.offsetY - inside.height / 2, w: inside.width, h: inside.height };
}
