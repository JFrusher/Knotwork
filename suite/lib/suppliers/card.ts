import { z } from "zod";
import { NO_CONTRACT } from "@/lib/model/crewActions";
import { newId } from "@/lib/model/ids";
import type { Crew, Team } from "@/lib/model/types";

/** A supplier's card: what anyone with its link sees. Written by a stranger, so every field is bounded. */
export const supplierCardSchema = z.strictObject({
  name: z.string().trim().min(1, "Give your business a name.").max(120, "That name is too long."),
  work: z.string().trim().max(60, "Say what you do in a few words."),
  phone: z.string().trim().max(40, "That phone number is too long."),
  email: z.union([z.literal(""), z.email("That does not look like an email address.").max(254, "That email address is too long.")]),
  website: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Write the whole web address, starting https://" }).max(300)]),
  needs: z.string().trim().max(1000, "Keep what you need to a short list."),
});

export type SupplierCard = z.infer<typeof supplierCardSchema>;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The team Delegation made from a running order's tag, with nothing typed on it. */
const isStandIn = (team: Team) => team.tag !== null && same(team.name, team.tag) && !team.email && !team.phone;

/** The supplier the couple already has that this card is for: by email, then name, then the stand-in for their trade. */
export const heldFor = (crew: Crew, card: SupplierCard): Team | undefined =>
  crew.teams.find((team) => card.email !== "" && same(team.email, card.email)) ??
  crew.teams.find((team) => same(team.name, card.name)) ??
  crew.teams.find((team) => card.work !== "" && isStandIn(team) && same(team.tag!, card.work));

/**
 * The couple's suppliers with this card among them. Nothing the couple typed is
 * written over: empty fields are filled, and the card's notes go after theirs.
 */
export function teamsWithCard(crew: Crew, card: SupplierCard): Team[] {
  const lines = [card.needs && `Needs on the day: ${card.needs}`, card.website && `Website: ${card.website}`].filter((line) => line !== "");
  const held = heldFor(crew, card);
  if (held) {
    const notes = [held.notes, ...lines.filter((line) => !`\n${held.notes}\n`.includes(`\n${line}\n`))].filter(Boolean).join("\n");
    // A stand-in is named for its tag: the card's name is the first real one it has had.
    const name = !held.name.trim() || isStandIn(held) ? card.name : held.name;
    const filled = { ...held, name, phone: held.phone || card.phone, email: held.email || card.email, notes };
    return crew.teams.map((team) => (team === held ? filled : team));
  }
  // Their trade is the tag the running order knows them by, unless another supplier has it.
  const tag = card.work.toLowerCase();
  const team: Team = {
    ...NO_CONTRACT,
    id: newId("team"),
    tag: tag && !crew.teams.some((other) => other.tag === tag) ? tag : null,
    name: card.name,
    phone: card.phone,
    email: card.email,
    notes: lines.join("\n"),
  };
  return [...crew.teams, team];
}
