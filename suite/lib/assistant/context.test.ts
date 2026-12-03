import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { TOOLS } from "@/lib/tools";
import { assistantContext, redact, reveal } from "./context";
import { contactDetails } from "./guard";

/** A wedding with personal data in every place it can be. None of it may reach the model. */
const SECRETS = [
  "Charis", "Smith", "Granny Jo", "charis@example.com", "07700 900123", "coeliac, carries an EpiPen",
  "sister of the bride", "Tobias", "Okafor", "bob@helper.test", "+44 20 7946 0958", "knows where the keys are",
  "Alex & Sam", "Alex", "Sam", "SW1A 1AA", "argue",
];

const full = {
  ...emptyKnotwork(),
  tools: { shown: TOOLS.map((tool) => tool.id) },
  event: { date: "2027-06-12", coupleNames: "Alex & Sam", partners: ["Alex", "Sam"], venueName: "The Old Barn" },
  guests: {
    g1: {
      id: "g1", firstName: "Charis", lastName: "Smith", knownAs: "Granny Jo", email: "charis@example.com",
      phone: "07700 900123", address: "1 Lane, SW1A 1AA", rsvpStatus: "confirmed", dietary: "gluten-free",
      dietaryRaw: "coeliac, carries an EpiPen", notes: "sister of the bride", tags: ["sister of the bride"],
      assignedTableId: null,
    },
    g2: { id: "g2", firstName: "Tobias", lastName: "Okafor", plusOneOf: "g1", assignedTableId: "t1" },
  },
  seating: {
    tables: { t1: { id: "t1", label: "Table 1", capacity: 8 } },
    constraints: [{ id: "c1", kind: "apart", guestIds: ["g1", "g2"], note: "Granny Jo and Tobias Okafor argue" }],
  },
  crew: {
    people: [{ id: "p1", name: "Bob", phone: "+44 20 7946 0958", email: "bob@helper.test", notes: "knows where the keys are" }],
  },
};

const context = assistantContext(migrate(full), full, "2027-01-01");
const sent = JSON.stringify(context.wedding);

describe("what the assistant is told", () => {
  it.each(SECRETS)("never includes %s", (secret) => {
    expect(sent).not.toContain(secret);
  });

  it("passes the server's contact-detail check", () => {
    expect(contactDetails(sent)).toBeNull();
  });

  it("swaps names in messages it builds for codes", () => {
    // "Charis Smith has no table yet." from readiness(). The constraint's note is left out.
    expect(context.wedding.todo.map((item) => item.message)).toContain("G1 has no table yet.");
    expect(context.wedding.constraints[0]).toEqual({ kind: "apart", guests: ["G1", "G2"] });
  });

  it("keeps what planning needs", () => {
    expect(context.wedding.guests[1]).toEqual({
      code: "G2", rsvp: "pending", dietary: "", side: "", table: "Table 1", group: null, plusOneOf: "G1",
    });
    expect(context.wedding.guests[0]!.dietary).toBe("gluten-free");
    expect(context.wedding.daysUntil).toBe(162);
  });

  it("swaps names in what the person types, too", () => {
    expect(redact("Where is granny jo sitting, and Tobias Okafor?", context.aliases)).toBe("Where is G1 sitting, and G2?");
  });

  it("swaps a first name on its own, in any case, unless it is also a word", () => {
    expect(redact("Where is Tobias sitting? tobias is fine", context.aliases)).toBe("Where is G2 sitting? G2 is fine");
    const will = { ...full, guests: { ...full.guests, g3: { id: "g3", firstName: "Will", lastName: "Reed" } } };
    expect(redact("Will said I will", assistantContext(migrate(will), will, "2027-01-01").aliases)).toBe("G3 said I will");
    const twins = { ...full, guests: { ...full.guests, g3: { id: "g3", firstName: "Tobias", lastName: "Reed" } } };
    expect(redact("Seat Tobias", assistantContext(migrate(twins), twins, "2027-01-01").aliases)).toBe("Seat G2 or G3");
  });

  it("waits for a streaming code to finish arriving", () => {
    expect(reveal("Ask G1", context.names, true)).toBe("Ask G1");
    expect(reveal("Ask G1.", context.names, true)).toBe("Ask Charis Smith.");
  });

  it("gives the browser the key back to the names", () => {
    expect(reveal("Seat G1 away from G2; ask P1.", context.names)).toBe("Seat Charis Smith away from Tobias Okafor; ask Bob.");
  });
});
