import { z } from "zod";
import { NO_CONTRACT } from "@/lib/model/crewActions";
import { newId } from "@/lib/model/ids";
import type { Crew, Team } from "@/lib/model/types";

/** A supplier's card: what anyone with its link sees. Written by a stranger, so every field is bounded. */
export const supplierCardSchema = z.strictObject({
  name: z.string().trim().min(1, "Give your business a name.").max(120, "That name is too long."),
  work: z.string().trim().max(60, "Say what you do in a few words."),
  phone: z.string().trim().max(40, "That phone number is too long."),
  email: z.union([z.literal(""), z.email("That does not look like an email address.")]),
  website: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Write the whole web address, starting https://" }).max(300)]),
  needs: z.string().trim().max(1000, "Keep what you need to a short list."),
});

export type SupplierCard = z.infer<typeof supplierCardSchema>;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The supplier the couple already has that this card is for, by email or name. */
export const heldFor = (crew: Crew, card: SupplierCard): Team | undefined =>
  crew.teams.find((team) => (card.email !== "" && same(team.email, card.email)) || same(team.name, card.name));

/**
 * The couple's suppliers with this card among them. One they already have only
 * has its empty fields filled: what the couple typed is never written over.
 */
export function teamsWithCard(crew: Crew, card: SupplierCard): Team[] {
  const notes = [card.needs && `Needs on the day: ${card.needs}`, card.website && `Website: ${card.website}`].filter(Boolean).join("\n");
  const held = heldFor(crew, card);
  if (held) {
    const filled = { ...held, phone: held.phone || card.phone, email: held.email || card.email, notes: held.notes || notes };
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
    notes,
  };
  return [...crew.teams, team];
}
