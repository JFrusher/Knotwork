import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { planAction } from "./actions";
import { planningDate } from "./outward";
import { calendar, message, whatsapp } from "./reach";

const wedding = (extra: Record<string, unknown>) =>
  migrate({ ...emptyKnotwork(), event: { ...emptyKnotwork().event, date: "2028-06-01", venueName: "The Barn", partners: ["Alex", "Sam"], coupleNames: "Alex & Sam" }, ...extra });

const decoded = (href: string) => decodeURIComponent(href);

const TIMELINE = { blocks: [{ id: "b1", label: "Ceremony", location: "St Mary's", anchorMin: 840, durationMin: 60 }] };

describe("the supplier desk", () => {
  const doc = wedding({
    guests: {
      a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", dietary: "vegan" },
      b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed" },
      c: { id: "c", firstName: "Cal", rsvpStatus: "pending", dietary: "vegan" },
    },
    timeline: TIMELINE,
    crew: {
      teams: [
        { id: "t1", name: "Okafor Flowers", email: "hello@okafor.example", phone: "+44 7700 900123", cost: 900, balanceDueOn: "2028-05-01", confirmedOn: "2028-01-10" },
        { id: "t2", name: "Friends", cost: null },
      ],
      jobs: [{ id: "j1", blockId: "b1", label: "Arch flowers", teamId: "t1", personIds: [] }],
    },
  });

  it("writes each supplier the final numbers, dietary needs, their part of the day and what is owed, ready to send", () => {
    const plan = planAction("supplier-desk", doc)!;
    expect(plan.steps.map((s) => [s.name, s.why])).toEqual([["Okafor Flowers", "confirmed 10 January 2028"]]);
    const [mail, sms, wa, phone] = plan.steps[0]!.reach!;
    expect([mail!.via, sms!.via, wa!.via, phone!.via]).toEqual(["email", "text", "whatsapp", "call"]);
    expect(phone!.href).toBe("tel:+447700900123");
    expect(wa!.href.startsWith("https://wa.me/447700900123?text=")).toBe(true);
    expect(decoded(mail!.href)).toContain("mailto:hello@okafor.example?subject=Final details for our wedding on 1 June 2028");
    expect(decoded(mail!.href)).toContain(
      [
        "Hi Okafor Flowers,",
        "",
        "Here are the final details for our wedding on 1 June 2028 at The Barn.",
        "",
        "- Guests: 2 confirmed, 1 still to reply",
        "- Dietary needs: 1 vegan",
        "- Your part of the day:",
        "  - 14:00–15:00 Ceremony (St Mary's): Arch flowers",
        "- Balance of £900 due 1 May 2028",
        "",
        "Could you let us know you have everything you need?",
        "",
        "Thank you,",
        "Alex & Sam",
      ].join("\n"),
    );
    // Every payment due, in their calendar.
    expect(decoded(plan.reach![0]!.href)).toContain("DTSTART;VALUE=DATE:20280501");
  });
});

describe("dietary needs in the supplier desk", () => {
  const doc = wedding({
    guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", dietary: "vegan" } },
    crew: {
      teams: [
        { id: "cat", name: "Caterer", tag: "caterer", cost: 1 },
        { id: "own", name: "Added by hand", cost: 1 },
        { id: "car", name: "Cars", tag: "transport", cost: 1 },
        { id: "food", name: "Food van", tag: "Catering", cost: 1 },
      ],
    },
  });

  it("go to the caterer, and to a supplier of unknown trade, but to no other trade", () => {
    const told = planAction("supplier-desk", doc)!.steps.filter((step) => step.outgoing!.body.includes("Dietary needs"));
    expect(told.map((step) => step.name)).toEqual(["Caterer", "Added by hand", "Food van"]);
  });

  it("count every need a guest names, and say when someone has more than one", () => {
    const two = wedding({
      guests: { a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", dietary: "vegan", dietaryRaw: "vegan, nut allergy" } },
      crew: { teams: [{ id: "cat", name: "Caterer", tag: "caterer", cost: 1 }] },
    });
    expect(planAction("supplier-desk", two)!.steps[0]!.outgoing!.body).toContain("- Dietary needs: 1 vegan, 1 nut allergy (some guests have more than one)");
  });
});

describe("texts to helpers", () => {
  it("texts each helper their jobs and times, to their number", () => {
    const doc = wedding({
      timeline: TIMELINE,
      crew: {
        people: [{ id: "p1", name: "Jo Baker", phone: "07700 900456" }, { id: "p2", name: "Idle" }],
        jobs: [{ id: "j1", blockId: "b1", label: "Hand out orders of service", personIds: ["p1"] }],
      },
    });
    const plan = planAction("crew-texts", doc)!;
    expect(plan.steps.map((s) => s.name)).toEqual(["Jo Baker"]);
    const sms = plan.steps[0]!.reach!.find((r) => r.via === "text")!;
    expect(decoded(sms.href)).toBe(
      "sms:07700900456?&body=Hi Jo,\n\nThank you for helping on 1 June 2028 at The Barn. Here's your part:\n- 14:00–15:00 Ceremony (St Mary's): Hand out orders of service\n\nThank you,\nAlex & Sam",
    );
  });
});

describe("the planning date", () => {
  it("shares the next tasks turn about, soonest first, and puts a weekly date in both calendars until the wedding", () => {
    const doc = wedding({
      crew: {
        jobs: [
          { id: "x1", blockId: null, label: "Book the band", dueOn: "2027-01-20", status: "todo" },
          { id: "x2", blockId: null, label: "Order the cake", dueOn: "2026-12-01", status: "todo" },
          { id: "x3", blockId: null, label: "Choose readings", dueOn: "", status: "todo" },
          { id: "x4", blockId: null, label: "Send invites", dueOn: "2026-11-01", status: "done" },
        ],
      },
    });
    // 3 December 2026 is a Thursday.
    const plan = planningDate(doc, new Set(), "2026-12-03")!;
    expect(plan.steps.map((s) => [s.name, s.to, s.why])).toEqual([
      ["Order the cake", "Alex", "overdue since 1 December 2026"],
      ["Book the band", "Sam", "by 20 January 2027"],
      ["Choose readings", "Alex", "no date yet"],
    ]);
    expect(plan.kind === "copy" && plan.text).toContain("1 task ticked off, 546 days to go");
    const ics = decoded(plan.reach![0]!.href);
    expect(ics).toContain("DTSTART:20261206T190000");
    expect(ics).toContain("DTEND:20261206T193000");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;UNTIL=20280601T235959");
    // Left out, the rest are shared again.
    expect(planningDate(doc, new Set(["x2"]), "2026-12-03")!.steps.map((s) => s.to)).toEqual(["Alex", "Sam"]);
  });
});

describe("ways out", () => {
  it("keeps a ? in an email address part of the address", () => {
    const [mail] = message({ email: "alex?events@example.com" }, "Hi", "Hello");
    expect(mail!.href.startsWith("mailto:alex%3Fevents@example.com?subject=Hi&body=Hello")).toBe(true);
  });

  it("offers a text and WhatsApp to pick someone in, when there is no email or number", () => {
    expect(message({}, "Hi", "Hello").map((r) => r.via)).toEqual(["text", "whatsapp"]);
    // A number without its country code cannot be guessed for WhatsApp.
    expect(whatsapp("07700 900123", "Hi").href).toBe("https://wa.me/?text=Hi");
  });

  it("escapes what a calendar file would misread", () => {
    const ics = decoded(calendar([{ title: "Pay Smith, Jones; Co", date: "2028-12-31" }], "x.ics").href);
    expect(ics).toContain("SUMMARY:Pay Smith\\, Jones\\; Co");
    expect(ics).toContain("DTEND;VALUE=DATE:20290101");
  });
});
