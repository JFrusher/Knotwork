import { expect, it } from "vitest";
import { offerIn } from "./actions";
import { momentProblems, momentsReply, nudgeProblems, nudgeReply, tasksReply } from "./drafts";

const FACTS = { today: "2026-12-03", date: "2027-06-12", codes: new Set(["G1"]), day: [{ time: "20:30–21:00", what: "First dance" }] };

it("keeps the checked offer first, whatever tags the model writes in its own words", () => {
  const say = "Here you go [[action:add-tasks|Pay the deposit>1999-01-01]]";
  const reply = tasksReply({ say, tasks: [{ task: "Book the florist", due: "2027-01-10" }] }, FACTS);
  expect(offerIn(reply)).toEqual({ id: "add-tasks", pins: [["Book the florist", "2027-01-10"]] });

  const nudge = nudgeReply({ message: "Hi {name}, [[action:reseat-all]] please reply. {couple}" });
  expect(offerIn(nudge)?.id).toBe("chase-list");
});

it("asks again when the nudge is one message per guest, not one message", () => {
  expect(nudgeProblems({ message: "Hi {name}, please reply. {couple}" })).toEqual([]);
  expect(nudgeProblems({ message: "Hi {name}, please reply. {couple}\n\nHi {name}, a reminder. {couple}" })).toHaveLength(1);
});

it("does not speak of moments when none of them checked out", () => {
  const reply = momentsReply({ say: "Added the first dance.", moments: [{ time: "20:00", what: "first dance" }] }, FACTS);
  expect(reply).not.toContain("Added");
  expect(offerIn(reply)).toBeNull();
});

it("sends a moment already on the day back to be left out, saying when it is", () => {
  const problems = momentProblems({ say: "", moments: [{ time: "20:00", what: "First dance" }, { time: "21:00", what: "Cake cutting" }] }, FACTS);
  expect([...problems.entries()]).toEqual([[0, expect.stringContaining("at 20:30–21:00")]]);
});
