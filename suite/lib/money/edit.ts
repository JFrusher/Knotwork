import { NO_CONTRACT } from "@/lib/model/crewActions";
import { newId } from "@/lib/model/ids";
import type { BudgetLine, Job, Quote, Team } from "@/lib/model/types";
import { quoteSum } from "@/lib/money/quotes";

type Raw = Record<string, unknown>;

/** The money a team carries, which the Money page is the one place to change. */
export type TeamMoney = Partial<Pick<Team, "cost" | "deposit" | "depositPaidOn" | "balanceDueOn" | "balancePaidOn">>;

/**
 * Changes to the crew slice as stored: one team's money, or the budget.
 * Everything else in the slice — the people, the jobs, a field only
 * Delegation knows — is copied, not rebuilt.
 */
export function changeTeam(crew: Raw, teamId: string, change: TeamMoney): Raw {
  const teams = Array.isArray(crew["teams"]) ? (crew["teams"] as Raw[]) : [];
  if (!teams.some((team) => team["id"] === teamId)) throw new Error(`No team ${teamId} in the crew.`);
  return { ...crew, teams: teams.map((team) => (team["id"] === teamId ? { ...team, ...change } : team)) };
}

export function changeBudget(crew: Raw, budget: number | null): Raw {
  return { ...crew, budget };
}

export function changePlan(crew: Raw, plan: BudgetLine[]): Raw {
  return { ...crew, plan };
}

/** The quotes slice as stored, with a new list in it. */
export function changeQuotes(slice: Raw, items: Quote[]): Raw {
  return { ...slice, items };
}

export interface QuoteChoice {
  /** The supplier it goes to, or "" to add one under the quote's name. */
  teamId: string;
  /** A job for the Checklist, or "" for none. */
  job: string;
  jobDueOn: string;
  /** Added to the notes on the supplier, or "" for nothing. */
  note: string;
}

/**
 * The crew with a chosen quote in it: the supplier's cost, deposit and balance
 * date, and the job and note asked for. One change, so one undo takes it all back.
 * What the quote does not say, and a deposit already paid, are left as they were.
 */
export function applyQuote(crew: Raw, quote: Quote, choice: QuoteChoice): { crew: Raw; teamId: string; jobId?: string } {
  const { total, deposit } = quoteSum(quote);
  const teams = Array.isArray(crew["teams"]) ? (crew["teams"] as Raw[]) : [];
  const teamId = choice.teamId || newId("team");
  const added = { ...NO_CONTRACT, id: teamId, tag: null, name: quote.supplier.trim(), phone: "", notes: "" };
  const listed = choice.teamId ? teams : [...teams, added];
  const paid = teams.find((team) => team["id"] === teamId)?.["depositPaidOn"];
  const money: TeamMoney = {
    cost: total,
    ...(deposit === null || paid ? {} : { deposit }),
    ...(quote.balanceDueOn ? { balanceDueOn: quote.balanceDueOn } : {}),
  };
  let next = changeTeam({ ...crew, teams: listed }, teamId, money);

  const note = choice.note.trim();
  if (note) {
    next = {
      ...next,
      teams: (next["teams"] as Raw[]).map((team) =>
        team["id"] === teamId && !`\n${String(team["notes"] ?? "")}\n`.includes(`\n${note}\n`)
          ? { ...team, notes: [team["notes"], note].filter(Boolean).join("\n") }
          : team,
      ),
    };
  }

  const label = choice.job.trim();
  const jobs = Array.isArray(next["jobs"]) ? (next["jobs"] as Raw[]) : [];
  let jobId = quote.jobId;
  // A job already made is the Checklist's to change: it may have been ticked, or given to someone.
  if (label && !jobs.some((j) => j["id"] === jobId)) {
    // A new id each time: helpers' ticks are kept by job id, and an old one must not land on a new job.
    jobId = newId("j");
    // The couple's own job: given to the supplier it would show on the supplier's link.
    const job: Job = { id: jobId, blockId: null, label, notes: "", teamId: null, personIds: [], status: "todo", dueOn: choice.jobDueOn };
    next = { ...next, jobs: [...jobs, job] };
  }
  return { crew: next, teamId, ...(jobId ? { jobId } : {}) };
}
