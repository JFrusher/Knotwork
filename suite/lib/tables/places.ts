import type { TableShape } from "./shapes";

/** Where one place is laid: the point on the table's edge in front of the chair, and the turn that faces it in. */
export interface PlaceAt {
  x: number;
  y: number;
  /** Degrees, clockwise; 0 is a diner sitting below the table. */
  turn: number;
}

const degrees = (inX: number, inY: number) => (Math.atan2(inX, -inY) * 180) / Math.PI;

/** The point on an oval's edge nearest to somewhere outside it: where a chair there faces. */
export function ovalFoot(rx: number, ry: number, { x, y }: { x: number; y: number }) {
  // Bisection on the quarter the point is in: the distance falls, then rises.
  let low = 0;
  let high = Math.PI / 2;
  for (let i = 0; i < 40; i++) {
    const t = (low + high) / 2;
    const rising = rx * Math.sin(t) * (Math.abs(x) - rx * Math.cos(t)) - ry * Math.cos(t) * (Math.abs(y) - ry * Math.sin(t));
    if (rising > 0) high = t;
    else low = t;
  }
  return { x: Math.sign(x) * rx * Math.cos(low), y: Math.sign(y) * ry * Math.sin(low) };
}

/**
 * One place for every chair, whatever the table's shape, so that a place
 * designed once is laid at all of them.
 */
export function placesAround(table: TableShape): PlaceAt[] {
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
    if (table.shape === "oval") {
      const [rx, ry] = [table.width / 2, table.height / 2];
      const { x, y } = ovalFoot(rx, ry, seat);
      return { x, y, turn: degrees(-x / (rx * rx), -y / (ry * ry)) };
    }
    const centre = table.shape === "half-circle" || table.shape === "arc" ? (table.cy ?? 0) : 0;
    const away = Math.hypot(seat.x, seat.y - centre);
    const outX = seat.x / away;
    const outY = (seat.y - centre) / away;
    return { x: outX * table.radius, y: centre + outY * table.radius, turn: degrees(-outX, -outY) };
  });
}
