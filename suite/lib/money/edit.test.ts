// @vitest-environment node
import { describe, expect, it } from "vitest";
import { changeBudget, changeTeam, applyQuote } from "./edit";
import type { Quote } from "@/lib/model/types";

const crew = {
  teams: [
    { id: "t1", name: "Band", cost: 2200, ownedByDelegation: "kept" },
    { id: "t2", name: "Florist", cost: 1250 },
  ],
  people: [{ id: "p1", name: "Rosa" }],
  jobs: [{ id: "j1", label: "Flowers" }],
  budget: 24000,
};

describe("changing money", () => {
  it("changes one team's money and copies everything else", () => {
    const next = changeTeam(crew, "t1", { balancePaidOn: "2028-05-01" });
    expect(next["teams"]).toEqual([
      { id: "t1", name: "Band", cost: 2200, ownedByDelegation: "kept", balancePaidOn: "2028-05-01" },
      { id: "t2", name: "Florist", cost: 1250 },
    ]);
    expect(next["people"]).toBe(crew.people);
    expect(next["jobs"]).toBe(crew.jobs);
  });

  it("refuses a team that is not there, rather than saving nothing", () => {
    expect(() => changeTeam(crew, "t9", { cost: 1 })).toThrow("No team t9");
  });

  it("sets the budget, or clears it", () => {
    expect(changeBudget(crew, null)).toMatchObject({ budget: null, teams: crew.teams });
  });
});

it("a job deleted and asked for again does not take the old one's id", () => {
  const quote: Quote = { id: "q1", supplier: "Fern", what: "", lines: [], servicePercent: null, vat: "", vatPercent: null, deposit: null, depositIsPercent: true, goodUntil: "", balanceDueOn: "" };
  const choice = { teamId: "", job: "Send numbers", jobDueOn: "", note: "" };
  const first = applyQuote({ teams: [] }, quote, choice);
  const again = applyQuote({ ...first.crew, jobs: [] }, { ...quote, jobId: first.jobId! }, { ...choice, teamId: first.teamId });
  expect(again.jobId).not.toBe(first.jobId);
  expect(again.crew["jobs"]).toMatchObject([{ id: again.jobId, label: "Send numbers" }]);
});

it("a note of two lines is not added again by a second use", () => {
  const quote: Quote = { id: "q1", supplier: "Fern", what: "", lines: [{ id: "l1", text: "", qty: 1, each: 10, service: false }], servicePercent: null, vat: "", vatPercent: null, deposit: null, depositIsPercent: true, goodUntil: "", balanceDueOn: "" };
  const choice = { teamId: "", job: "", jobDueOn: "", note: "Arrives 9am\nNeeds power." };
  const first = applyQuote({ teams: [] }, quote, choice);
  const second = applyQuote(first.crew, quote, { ...choice, teamId: first.teamId });
  expect((second.crew["teams"] as Array<{ notes: string }>)[0]!.notes).toBe("Arrives 9am\nNeeds power.");
});
