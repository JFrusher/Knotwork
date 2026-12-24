import { brandSchema } from "@/lib/brand/brand";
import { z } from "zod";
import type { SharedRoom, SharedTable } from "@/lib/share/snapshot";

const base64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** One helper's sheet is small; a ceiling, not a target. */
const MAX_CIPHERTEXT = 200_000;

const personId = z.string().min(1).max(100);

export const publishSchema = z.strictObject({
  weddingId: z.uuid("That is not a wedding."),
  personId,
  // 32 bytes, base64url, unpadded — as the guest link's.
  key: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "That is not a link key."),
  ciphertext: z.string().min(1).max(MAX_CIPHERTEXT).regex(base64, "That is not sealed."),
  iv: z.string().min(1).max(32).regex(base64, "That is not sealed."),
  fingerprint: z.string().min(1).max(64),
});

export const takeDownSchema = z.strictObject({ weddingId: z.uuid("That is not a wedding."), personId });

/** 128 bits, hex: what `publish_helper_link` makes. */
export const tokenSchema = z.string().regex(/^[0-9a-f]{32}$/, "That is not a helper's link.");

const linkedThing = z.object({ slot: z.enum(["with", "at", "nextTo", "also"]), label: z.string(), detail: z.string() });

const sharedTable = z.object({
  id: z.string(), label: z.string(), x: z.number(), y: z.number(), type: z.string(), capacity: z.number(), rotation: z.number(),
  sizeUnits: z.custom<SharedTable["sizeUnits"]>().optional(),
  perSideSeats: z.custom<SharedTable["perSideSeats"]>().optional(),
  seatArcRange: z.custom<SharedTable["seatArcRange"]>().optional(),
});

/** What a job is done with and where, in words, with what the room plan needs to mark it. */
const jobLinks = z.object({
  things: z.array(linkedThing),
  /** Each linked table or chair, for the room to mark. */
  spots: z.array(z.object({ tableId: z.string(), table: z.string(), seat: z.number().nullable() })),
  /** A labelled area of floor is linked: the room is worth showing, with nothing to mark. */
  area: z.boolean(),
});

/** The decrypted sheet, shared by its producer and online/offline readers. */
export const helperSheetSchema = z.object({
  plannedBy: brandSchema.optional(),
  wedding: z.object({ names: z.string(), date: z.union([z.literal(""), z.iso.date()]), venue: z.string() }),
  helper: z.object({ name: z.string(), team: z.string() }),
  day: z.array(z.object({ label: z.string(), when: z.string(), where: z.string() })),
  // Sheets published before ticks have no ids, and show no tick box.
  jobs: z.array(z.object({ id: z.string().default(""), label: z.string(), when: z.string(), where: z.string(), who: z.array(z.string()), links: jobLinks.optional() })),
  /** The tables and floor, only on a sheet with a job linked to them. Never who sits where. */
  room: z.object({ tables: z.array(sharedTable), room: z.custom<SharedRoom>() }).optional(),
  boxes: z.array(z.object({ number: z.number(), name: z.string(), where: z.string(), items: z.array(z.string()), takenBy: z.array(z.string()) })),
  shots: z.array(z.object({ section: z.string(), shots: z.array(z.object({ id: z.string().default(""), label: z.string(), names: z.array(z.string()) })) })),
  crew: z.array(z.object({ name: z.string(), role: z.string(), phone: z.string() })),
});

/** One tick from a helper's link: a job's or shot's id, done or not. */
export const tickSchema = z.strictObject({ item: z.string().min(1).max(100), done: z.boolean() });

export const keptHelperSheetSchema = z.object({
  sheet: helperSheetSchema,
  publishedAt: z.iso.datetime({ offset: true }),
});
