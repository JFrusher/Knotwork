import type { Role } from "@/lib/accounts/store";

type Raw = Record<string, unknown>;

export interface Option {
  label: string;
  price: number | null;
}

export interface Question {
  id: string;
  question: string;
  answer: string | null;
  options: Option[] | null;
}

export interface Questions {
  role: Role;
  planned: boolean;
  questions: Question[];
}

/** The timeline slice with a line added to one moment's notes; everything else is copied. */
export function addToNotes(timeline: Raw, blockId: string, line: string): Raw {
  const blocks = Array.isArray(timeline["blocks"]) ? (timeline["blocks"] as Raw[]) : [];
  if (!blocks.some((block) => block["id"] === blockId)) throw new Error("That moment is no longer on the running order.");
  return {
    ...timeline,
    blocks: blocks.map((block) => {
      if (block["id"] !== blockId) return block;
      const held = typeof block["notes"] === "string" ? block["notes"] : "";
      return { ...block, notes: held ? `${held}\n${line}` : line };
    }),
  };
}

const teamsOf = (crew: Raw) => (Array.isArray(crew["teams"]) ? (crew["teams"] as Raw[]) : []);

export const supplierNamed = (crew: Raw, name: string) => teamsOf(crew).find((team) => team["name"] === name);

/** The crew slice with the chosen option as a supplier and its price as the agreed cost; everything else is copied. */
export function addToBudget(crew: Raw, id: string, { label, price }: Option): Raw {
  const team = { id, tag: null, name: label, phone: "", notes: "", email: "", cost: price, deposit: null, depositPaidOn: "", balanceDueOn: "", balancePaidOn: "", confirmedOn: "" };
  return { ...crew, teams: [...teamsOf(crew), team] };
}
