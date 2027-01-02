import { z } from "zod";

/**
 * The slices whose interior shape belongs entirely to their owning app.
 *
 * This package validates that they are objects and nothing more. Tableaux owns
 * what a guest is; Plaque owns what a card looks like. Encoding those shapes
 * here would mean a Tableaux feature could not ship without a release of this
 * package, which is the coupling the whole design exists to avoid.
 *
 * `Tableaux/server/lib/planSchema.js` already takes exactly this position, in
 * its own words: "The client owns the rich per-entity shape; the server
 * enforces types and ceilings."
 */
// Every default is a factory, never a literal. A literal default is one object
// shared by every parse, and a caller who mutates what they were given would
// silently change the default for everyone else in the process.
export const guestsSchema = z.record(z.string(), z.unknown()).default(() => ({}));
export const seatingSchema = z.record(z.string(), z.unknown()).default(() => ({}));
export const crewSchema = z.looseObject({}).default(() => ({}));
export const stationerySchema = z.looseObject({}).default(() => ({}));
export const shotsSchema = z.looseObject({}).default(() => ({}));
export const timelineSchema = z.looseObject({}).default(() => ({}));
/**
 * Who is who — the couple, their families, their wedding parties — shared by
 * every tool that names people by what they are to the couple rather than by
 * name. Its own slice because more than one tool edits it.
 */
export const castSchema = z.looseObject({}).default(() => ({}));
/** The ceremony: the processional, in the order it walks. Ceremony's own. */
export const ceremonySchema = z.looseObject({}).default(() => ({}));
/** What is packed in which box, and the part of the day each is needed for. Boxes' own. */
export const boxesSchema = z.looseObject({}).default(() => ({}));
/** What the couple chose for the drinks they buy: the kind of bar and every figure they changed. Bar's own. */
export const barSchema = z.looseObject({}).default(() => ({}));
/** How each table is laid: what goes at every place and on the table, and which tables use it. Tables' own. */
export const tableSetupsSchema = z.looseObject({}).default(() => ({}));
/** Further sittings of the same guests, such as dinner in another room: each with its own room and tables. The first sitting is `seating`. Seating's own. */
export const sittingsSchema = z.looseObject({}).default(() => ({}));
/** What the couple asked Charis, the suite's assistant, to remember. The suite's own. */
export const charisSchema = z.looseObject({}).default(() => ({}));
/** Messages waiting for the couple to send: drafted by them, Charis or Claude, never sent without them. The suite's own. */
export const outboxSchema = z.looseObject({}).default(() => ({}));
/**
 * How the couple asked guests to reply: the RSVP links and what each asks. The
 * suite's own. Holds settings only; a link's key lives with its link on the
 * server, and a guest's answer is applied to `guests`, never kept here.
 */
export const rsvpSchema = z.looseObject({}).default(() => ({}));
/** The couple's website: its look, and its sections in order with their own words. Facts such as the date stay in `event` and `timeline`. The suite's own. */
export const siteSchema = z.looseObject({}).default(() => ({}));
/** "Our style": the colours, lettering and layout the couple chose for their website and stationery to share. The suite's own. */
export const styleSchema = z.looseObject({}).default(() => ({}));
/** What suppliers have quoted, to compare before choosing. Money's own; a slice of its own so that no other tool's write can touch it. */
export const quotesSchema = z.looseObject({}).default(() => ({}));
/** What the couple told Charis about their seating, the rules made of it, and who is pinned where. The suite's own. */
export const seatingBriefSchema = z.looseObject({}).default(() => ({}));
/**
 * What the couple's own use of Knotwork adds up to, for their Wrapped: minutes and
 * edits per tool, undos, how often seated guests changed table (by id, never a
 * name). Counts only. The suite's own.
 */
export const tallySchema = z.looseObject({}).default(() => ({}));
/**
 * Which tools the wedding shows. Owned by the launcher rather than any tool,
 * as `event` is, and its own slice so that adding a tool never conflicts with
 * a partner changing the date.
 */
export const toolsSchema = z.looseObject({}).default(() => ({}));

export type Guests = z.infer<typeof guestsSchema>;
export type Seating = z.infer<typeof seatingSchema>;
export type Crew = z.infer<typeof crewSchema>;
export type Stationery = z.infer<typeof stationerySchema>;
export type Shots = z.infer<typeof shotsSchema>;
export type TimelineSlice = z.infer<typeof timelineSchema>;
export type CastSlice = z.infer<typeof castSchema>;
export type CeremonySlice = z.infer<typeof ceremonySchema>;
export type BoxesSlice = z.infer<typeof boxesSchema>;
export type TableSetupsSlice = z.infer<typeof tableSetupsSchema>;
export type BarSlice = z.infer<typeof barSchema>;
export type SittingsSlice = z.infer<typeof sittingsSchema>;
export type CharisSlice = z.infer<typeof charisSchema>;
export type OutboxSlice = z.infer<typeof outboxSchema>;
export type SeatingBriefSlice = z.infer<typeof seatingBriefSchema>;
export type RsvpSlice = z.infer<typeof rsvpSchema>;
export type SiteSlice = z.infer<typeof siteSchema>;
export type StyleSlice = z.infer<typeof styleSchema>;
export type QuotesSlice = z.infer<typeof quotesSchema>;
export type TallySlice = z.infer<typeof tallySchema>;
export type Tools = z.infer<typeof toolsSchema>;
