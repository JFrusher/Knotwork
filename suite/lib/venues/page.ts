import { z } from "zod";

/**
 * A venue's page: what anyone with its link sees. The venue's own words and
 * rooms — nothing of any wedding.
 */

export const TABLE_KINDS = ["round", "rect", "banquet", "top-table", "sweetheart", "cabaret", "kids"] as const;
export const TABLE_KIND_NAMES: Record<(typeof TABLE_KINDS)[number], string> = {
  round: "Round",
  rect: "Rectangle",
  banquet: "Trestle",
  "top-table": "Top table",
  sweetheart: "Sweetheart",
  cabaret: "Cabaret",
  kids: "Children's",
};

/*
 * A layout, field by field: the page is public and written by a stranger, so
 * zod drops everything not named here, and the numbers that decide how much is
 * drawn are bounded.
 */
const id = z.string().max(80);
const label = z.string().max(200);
const colour = z.string().max(40);
const n = z.number();
const point = z.object({ x: n, y: n });
const up = (max: number) => z.number().int().min(0).max(max);
const few = <T extends z.ZodType>(value: T, max: number) =>
  z.record(id, value).refine((held) => Object.keys(held).length <= max, "That layout has too much in it.");

const table = z
  .object({
    id,
    label,
    type: id,
    capacity: up(100),
    x: n,
    y: n,
    rotation: n,
    seatMode: z.enum(["table", "seat"]),
    assignedGuestIds: z.array(z.unknown()).max(100),
    sizeUnits: z.union([z.object({ shape: z.enum(["circle", "half-circle"]), diameter: n }), z.object({ shape: z.literal("rect"), width: n, height: n })]),
    perSideSeats: z.object({ top: up(40), bottom: up(40), left: up(40), right: up(40) }).nullable(),
    seatArcRange: z.object({ start: n, total: n }).nullable(),
    designation: z.enum(["top-table", "vip", "kids", "band-bar"]).nullable(),
    colour: colour.nullable(),
  })
  .partial()
  // Every chair empty, whatever was sent.
  .transform((held) => ({ ...held, assignedGuestIds: held.seatMode === "seat" ? (held.assignedGuestIds ?? []).map(() => null) : [] }));

const spaceBase = { id, label: label.optional(), x: n, y: n, backgroundColour: colour.optional() };

const layoutSchema = z.object({
  tables: few(table, 200).refine((held) => Object.keys(held).length > 0, "A layout with no tables cannot be published."),
  zones: few(z.object({ id, label, x: n, y: n, width: n, height: n, colour }).partial(), 50).optional(),
  room: z
    .object({
      widthUnits: n,
      heightUnits: n,
      width: n,
      height: n,
      backgroundColour: colour,
      spaces: z
        .array(
          z.union([
            z.object({ ...spaceBase, shape: z.literal("polygon"), vertices: z.array(point).max(100) }),
            z.object({ ...spaceBase, shape: z.literal("rect").optional(), width: n, height: n }),
          ]),
        )
        .max(20),
      joins: z.array(z.object({ a: id, b: id })).max(40),
    })
    .partial()
    .optional(),
  wallElements: few(
    z.object({ id, spaceId: id, wallIndex: up(100), position: n, type: z.enum(["door", "opening"]), widthUnits: n, swingInward: z.boolean(), swingSide: z.enum(["left", "right"]) }).nullable(),
    100,
  ).optional(),
  pillars: few(z.object({ id, x: n, y: n, radiusUnits: n }).nullable(), 100).optional(),
  settings: z.object({ pixelsPerUnit: n.positive() }).partial().optional(),
});

export const venuePageSchema = z.strictObject({
  name: z.string().trim().min(1, "Give the venue a name.").max(120, "That name is too long."),
  maxGuests: z.number().int().min(1).max(5000).nullable(),
  /** How a couple reaches the venue. Public, like the rest of the page. */
  email: z.email("Give a full email address.").max(200).optional(),
  phone: z.string().trim().max(40).optional(),
  stock: z
    .array(
      z.strictObject({
        type: z.enum(TABLE_KINDS),
        size: z.string().trim().max(40),
        seats: z.number().int().min(1).max(40),
        quantity: z.number().int().min(1).max(500),
      }),
    )
    .max(30, "That is more table sizes than a page holds."),
  /** `room` is the shape of the library's own "room": the tables and floor. */
  layouts: z
    .array(z.strictObject({ name: z.string().trim().min(1).max(120), room: layoutSchema }))
    .max(6, "Six layouts is the most a page holds."),
});

export type VenuePage = z.infer<typeof venuePageSchema>;

/** What a couple's plan is checked against, kept in their `seating` slice. */
export interface VenueStock {
  venue: string;
  stock: VenuePage["stock"];
  /** The most guests the venue seats, when its page says. */
  maxGuests?: number;
}
