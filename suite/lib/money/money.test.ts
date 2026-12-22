// @vitest-environment node
import { pounds } from "./pounds";
import { describe, expect, it } from "vitest";
import type { Crew, Team } from "@/lib/model/types";
import { money } from "./money";

const team = (id: string, over: Partial<Team>): Team => ({
  id,
  tag: null,
  name: id,
  phone: "",
  notes: "",
  email: "",
  cost: null,
  deposit: null,
  depositPaidOn: "",
  balanceDueOn: "",
  balancePaidOn: "",
  confirmedOn: "",
  ...over,
});

const crew = (teams: Team[], budget: number | null = null): Crew => ({ teams, people: [], jobs: [], budget, errandsDone: [], plan: [] });

describe("money", () => {
  it("is exactly on budget when pence add up to it", () => {
    expect(money(crew([team("a", { cost: 0.1 }), team("b", { cost: 0.2 })], 0.3)).left).toBe(0);
  });

  it("adds up what is committed, paid and still to pay", () => {
    const found = money(
      crew(
        [
          team("Caterer", { cost: 9400, deposit: 2000, depositPaidOn: "2027-10-02", balanceDueOn: "2028-05-18" }),
          team("Registrar", { cost: 575, deposit: 575, depositPaidOn: "2027-08-01" }),
          team("Band", { cost: 2200, deposit: 500, balanceDueOn: "2028-05-30", balancePaidOn: "2028-05-01" }),
          team("Ushers", {}),
        ],
        24000,
      ),
    );
    expect(found).toMatchObject({ committed: 12175, paid: 2000 + 575 + 1700, owed: 12175 - 4275, left: 11825 });
    // Friends doing a job, with no money agreed, are not suppliers.
    expect(found.suppliers.map((s) => s.team.name)).toEqual(["Caterer", "Registrar", "Band"]);
    expect(found.suppliers[0]).toMatchObject({ balance: 7400, paid: 2000, owed: 7400 });
  });

  it("lists what is still to pay, soonest first, and a deposit with no date last", () => {
    const found = money(
      crew([
        team("Band", { cost: 2200, deposit: 500, balanceDueOn: "2028-05-30" }),
        team("Caterer", { cost: 9400, deposit: 2000, depositPaidOn: "2027-10-02", balanceDueOn: "2028-05-18" }),
        team("Registrar", { cost: 575, deposit: 575, depositPaidOn: "2027-08-01" }),
      ]),
    );
    expect(found.toPay.map((p) => `${p.team} ${p.kind} ${p.amount} ${p.dueOn}`)).toEqual([
      "Caterer balance 7400 2028-05-18",
      "Band balance 1700 2028-05-30",
      "Band deposit 500 ",
    ]);
  });

  it("says a budget is overspent as a negative left", () => {
    expect(money(crew([team("Band", { cost: 1400 })], 1000)).left).toBe(-400);
  });
});

describe("a deposit larger than the cost", () => {
  it("never makes the balance or what is still to pay go below nothing", () => {
    const team = { id: "t", name: "Band", cost: 100, deposit: 187, depositPaidOn: "2026-01-01", balancePaidOn: "", balanceDueOn: "" };
    const accounts = money({ budget: null, teams: [team] } as never);
    expect(accounts.suppliers[0]!.balance).toBe(0);
    expect(accounts.owed).toBe(0);
  });

  it("is written in pounds, with pence only where there are some", () => {
    expect([pounds(0.5), pounds(24000), pounds(-12.34)]).toEqual(["£0.50", "£24,000", "-£12.34"]);
  });
});
