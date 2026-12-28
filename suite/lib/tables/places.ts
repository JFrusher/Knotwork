/** A table's shape and seats as Seating draws them (`getTableGeometry`), in any one unit. */
interface Drawn {
  shape: "circle" | "rect" | "half-circle";
  width: number;
  height: number;
  radius: number;
  cy?: number;
  seats: { x: number; y: number }[];
}

/** Where one place is laid: the point on the table's edge in front of the chair, and the turn that faces it in. */
export interface PlaceAt {
  x: number;
  y: number;
  /** Degrees, clockwise; 0 is a diner sitting below the table. */
  turn: number;
}

const degrees = (inX: number, inY: number) => (Math.atan2(inX, -inY) * 180) / Math.PI;

/**
 * One place for every chair, whatever the table's shape, so that a place
 * designed once is laid at all of them.
 */
export function placesAround(table: Drawn): PlaceAt[] {
  const halfWidth = table.width / 2;
  const halfHeight = table.height / 2;
  // Seating draws no chairs at a sweetheart table, the one round table without any: its two sit side by side, facing the room.
  const seats =
    table.shape === "circle" && table.seats.length === 0
      ? [Math.PI * (7 / 9), Math.PI * (2 / 9)].map((angle) => ({ x: Math.cos(angle) * table.radius, y: Math.sin(angle) * table.radius }))
      : table.seats;
  return seats.map((seat) => {
    if (table.shape === "rect") {
      // A chair stands outside one edge; which one says where its place is.
      if (seat.y < -halfHeight) return { x: seat.x, y: -halfHeight, turn: 180 };
      if (seat.y > halfHeight) return { x: seat.x, y: halfHeight, turn: 0 };
      return seat.x < 0 ? { x: -halfWidth, y: seat.y, turn: 90 } : { x: halfWidth, y: seat.y, turn: -90 };
    }
    const centre = table.shape === "half-circle" ? (table.cy ?? 0) : 0;
    const away = Math.hypot(seat.x, seat.y - centre);
    const outX = seat.x / away;
    const outY = (seat.y - centre) / away;
    return { x: outX * table.radius, y: centre + outY * table.radius, turn: degrees(-outX, -outY) };
  });
}
