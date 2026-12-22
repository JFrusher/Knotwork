import type { Crew, Team } from "@/lib/model/types";

/**
 * What the wedding costs and where the paying has got to, from what the crew
 * slice holds: each supplier's agreed cost, a deposit and when it was paid,
 * and when the rest falls due and was paid.
 *
 * The balance is the cost less the deposit — nobody writes it down twice, so
 * it cannot disagree with them.
 */

interface SupplierMoney {
  team: Team;
  /** What is left after the deposit, or null when no cost is agreed. */
  balance: number | null;
  paid: number;
  /** Still to pay: the cost less whatever has been paid. */
  owed: number;
}

export interface Payment {
  teamId: string;
  team: string;
  kind: "deposit" | "balance";
  amount: number;
  /** ISO date, or "" where nothing says when. */
  dueOn: string;
}

interface Money {
  budget: number | null;
  committed: number;
  paid: number;
  owed: number;
  /** The budget less what is committed; negative when over, null with no budget. */
  left: number | null;
  suppliers: SupplierMoney[];
  /** What is still to be paid, soonest first; anything with no date last. */
  toPay: Payment[];
}

/** Pence added as fractions of a pound leave crumbs: 0.1 + 0.2 is not 0.3. */
const toPence = (amount: number) => Math.round(amount * 100) / 100;

function supplier(team: Team): SupplierMoney {
  const deposit = team.deposit ?? 0;
  const balance = team.cost === null ? null : Math.max(0, team.cost - deposit);
  const paid = (team.depositPaidOn !== "" ? deposit : 0) + (team.balancePaidOn !== "" && balance !== null ? balance : 0);
  return { team, balance, paid, owed: Math.max(0, (team.cost ?? 0) - paid) };
}

export function money(crew: Crew): Money {
  // A team with no money agreed and none paid is friends doing a job, not a supplier.
  const suppliers = crew.teams
    .filter((team) => team.cost !== null || team.deposit !== null)
    .map(supplier);
  const committed = toPence(suppliers.reduce((sum, s) => sum + (s.team.cost ?? 0), 0));
  const paid = suppliers.reduce((sum, s) => sum + s.paid, 0);

  const toPay: Payment[] = [];
  for (const { team, balance } of suppliers) {
    if (team.deposit !== null && team.deposit > 0 && team.depositPaidOn === "") {
      toPay.push({ teamId: team.id, team: team.name, kind: "deposit", amount: team.deposit, dueOn: "" });
    }
    if (balance !== null && balance > 0 && team.balancePaidOn === "") {
      toPay.push({ teamId: team.id, team: team.name, kind: "balance", amount: balance, dueOn: team.balanceDueOn });
    }
  }
  toPay.sort((a, b) => (a.dueOn === "" ? 1 : 0) - (b.dueOn === "" ? 1 : 0) || a.dueOn.localeCompare(b.dueOn));

  return {
    budget: crew.budget,
    committed,
    paid,
    owed: suppliers.reduce((sum, s) => sum + s.owed, 0),
    left: crew.budget === null ? null : toPence(crew.budget - committed),
    suppliers,
    toPay,
  };
}

/** How far ahead a balance counts as due soon, in What is left. */
export const DUE_SOON_DAYS = 30;
