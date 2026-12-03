import { describe, expect, it } from "vitest";
import { chosen, matcher, redact } from "./mentions";

const people = matcher([
  { code: "G1", full: "Zainab Thistlewood", first: "Zainab", last: "Thistlewood" },
  { code: "G2", full: "Zainab Okafor", first: "Zainab", last: "Okafor", knownAs: "Zee" },
  { code: "G3", full: "Tobias Okafor", first: "Tobias", last: "Okafor" },
  { code: "G4", full: "Bartholomew Pemberton-Blythe", first: "Bartholomew", last: "Pemberton-Blythe", knownAs: "Barty" },
  { code: "G5", full: "Zoë Hall", first: "Zoë", last: "Hall" },
  { code: "G6", full: "Will Grant", first: "Will", last: "Grant" },
  { code: "P1", full: "Niamh Byrne", first: "Niamh", last: "Byrne" },
]);
const said = (text: string) => redact(text, people);

describe("every way a person is written", () => {
  it.each([
    ["Where is Zainab Thistlewood?", "Where is G1?"],
    ["where is zainab thistlewood", "where is G1"],
    ["move bartholomew pemberton blythe", "move G4"],
    ["move Pemberton-Blythe", "move G4"],
    ["is barty coming", "is G4 coming"], // on file as the name he goes by
    ["seat Zoe by the bar", "seat G5 by the bar"],
    ["niamh's job", "P1's job"],
    ["what does Tobias eat", "what does G3 eat"],
    ["THISTLEWOOD", "G1"],
    ["Zee and Tobias", "G2 and G3"],
  ])("%j", (text, expected) => expect(said(text)).toBe(expected));

  it("a family by surname is all of them", () => {
    expect(said("seat the Okafors together")).toBe("seat the G2 or G3 together");
    expect(people.find("the okafors")[0]!.plural).toBe(true);
  });

  it("a shared first name is everyone with it, until someone is picked", () => {
    expect(said("zainab on 1")).toBe("G1 or G2 on 1");
    expect(redact("zainab on 1", people, { zainab: "G1" })).toBe("G1 on 1");
  });

  it("takes the one Charis just spoke about, but not for a whole family", () => {
    const [zainab, okafors] = people.find("Zainab and the Okafors");
    expect(chosen(zainab!, {}, new Set(["G2", "G9"]))).toEqual(["G2"]);
    expect(chosen(okafors!, {}, new Set(["G3"]))).toEqual(["G2", "G3"]);
  });

  it("catches a one-letter slip, and leaves it alone if told it is not a guest", () => {
    expect(said("put Zaynab on 1")).toBe("put G1 or G2 on 1");
    expect(said("Bartholemew is late")).toBe("G4 is late");
    expect(people.find("Zaynab")[0]!.guess).toBe(true);
    expect(said("Bart and Tobi")).toBe("G4 and G3");
    expect(redact("Zaynab", people, { zaynab: null })).toBe("Zaynab");
  });

  it("leaves names that are also words alone unless written as names", () => {
    expect(said("Will will sit in the hall, Ms Hall too")).toBe("G6 will sit in the hall, Ms G5 too");
  });

  it("does not take an everyday word at the start of a label for a short name", () => {
    // The example wedding's "Call to dinner" went to Charis as four Callums going to dinner.
    const callum = matcher([{ code: "G1", full: "Callum Whitlock", first: "Callum", last: "Whitlock" }]);
    expect(redact("Call to dinner", callum)).toBe("Call to dinner");
    expect(redact("Cally and Callum", callum)).toBe("G1 and G1");
  });

  it("leaves ordinary words, tables and codes alone", () => {
    for (const text of ["Where are the tables?", "Table 12 is full", "Seat G12 at Table 4", "Saturday weather", "Thanks! Dinner is Tomorrow", "Who has Zero replies?"]) expect(said(text)).toBe(text);
  });
});
