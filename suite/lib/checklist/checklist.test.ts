// @vitest-environment node
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import type { Crew, Job } from "@/lib/model/types";
import { checklist, nextTask, USUAL_TASKS, withUsualTasks } from "./checklist";

const task = (label: string, over: Partial<Job> = {}): Job => ({
  id: label,
  blockId: null,
  label,
  notes: "",
  teamId: null,
  personIds: [],
  status: "todo",
  dueOn: "",
  ...over,
});
const crew = (jobs: Job[]): Crew => ({ teams: [], people: [], jobs, budget: null, errandsDone: [], plan: [] });

describe("the checklist", () => {
  it("sorts open tasks by when they are due, and keeps the day's jobs out of it", () => {
    const found = checklist(
      crew([
        task("Late", { dueOn: "2028-04-01" }),
        task("Soon", { dueOn: "2028-05-20" }),
        task("Far", { dueOn: "2028-09-01" }),
        task("Whenever"),
        task("Booked", { status: "done", dueOn: "2027-01-01" }),
        task("Rings", { blockId: "blk-rings" }),
      ]),
      "2028-05-01",
    );
    const labels = (jobs: Job[]) => jobs.map((job) => job.label);
    expect(labels(found.overdue)).toEqual(["Late"]);
    expect(labels(found.comingUp)).toEqual(["Soon"]);
    expect(labels(found.later)).toEqual(["Far"]);
    expect(labels(found.undated)).toEqual(["Whenever"]);
    expect(labels(found.done)).toEqual(["Booked"]);
  });
});

describe("the usual tasks", () => {
  const wedding = (date: string, jobs: Job[] = [], over: { venueName?: string; budget?: number } = {}) =>
    migrate({ event: { date, venueName: over.venueName ?? "" }, crew: { ...crew(jobs), budget: over.budget ?? null } });
  const add = (doc: ReturnType<typeof wedding>, today = "2026-01-01") => withUsualTasks(doc, "uk", today).jobs;
  const named = (jobs: Job[], label: string) => jobs.find((job) => job.label === label);

  it("dates each from the wedding's day", () => {
    const added = add(wedding("2028-06-01"));
    expect(added).toHaveLength(USUAL_TASKS.length);
    expect(named(added, "Book the venue")).toMatchObject({ blockId: null, dueOn: "2027-06-02", status: "todo" });
    expect(named(added, "Print the place cards")?.dueOn).toBe("2028-05-25");
  });

  it("starts none of them late: a date already gone becomes a fortnight from today", () => {
    const added = add(wedding("2027-06-23"), "2026-12-23");
    expect(checklist(crew(added), "2026-12-23").overdue).toEqual([]);
    expect(named(added, "Set the budget")?.dueOn).toBe("2027-01-06");
  });

  it("never dates a catch-up task after the day", () => {
    expect(named(add(wedding("2027-01-02"), "2026-12-30"), "Set the budget")?.dueOn).toBe("2027-01-02");
  });

  it("ticks the ones the wedding already answers", () => {
    const added = add(wedding("2028-06-01", [], { venueName: "The Barn", budget: 20000 }));
    expect(added.filter((job) => job.status === "done").map((job) => job.label)).toEqual(["Set the budget", "Book the venue"]);
  });

  it("adds only what is not there yet, however it was written", () => {
    const added = add(wedding("2028-06-01", [task("final numbers to the caterer")]));
    expect(added.filter((job) => job.label.toLowerCase() === "final numbers to the caterer")).toHaveLength(1);
    expect(add(wedding("2028-06-01", added))).toHaveLength(added.length);
  });

  it("leaves them undated while there is no day", () => {
    expect(add(wedding("")).every((job) => job.dueOn === "")).toBe(true);
  });
});

describe("the next task", () => {
  it("is the most overdue, else the soonest due, else the first with no date; none once all are done", () => {
    const today = "2027-01-10";
    expect(nextTask(crew([task("Undated"), task("Later", { dueOn: "2027-05-01" }), task("Late", { dueOn: "2027-01-01" })]), today)).toBe("Late");
    expect(nextTask(crew([task("Undated"), task("Later", { dueOn: "2027-05-01" })]), today)).toBe("Later");
    expect(nextTask(crew([task("Undated")]), today)).toBe("Undated");
    expect(nextTask(crew([task("Done", { status: "done" })]), today)).toBeNull();
  });
});
