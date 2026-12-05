import { afterEach, describe, expect, it, vi } from "vitest";
import { say, wordsOf } from "./words";

describe("say", () => {
  it("leaves UK text as written", () => {
    expect(say("The order of service", "uk")).toBe("The order of service");
  });

  it("speaks American, with the article that fits", () => {
    expect(say("Suggest an order of service", "us")).toBe("Suggest a program");
    expect(say("Civil, with a registrar", "us")).toBe("Civil, with an officiant");
    expect(say("Order of service", "us")).toBe("Program");
    expect(say("Heading colour; Colours; Recolour; favourites", "us")).toBe("Heading color; Colors; Recolor; favorites");
    expect(say("Approved by the registrar's office", "us")).toBe("Approved by the officiant's office");
  });

  it("follows the couple's choice over the browser", () => {
    expect(wordsOf({ words: "us" })).toBe("us");
    expect(wordsOf({ words: "uk" })).toBe("uk");
  });
});

describe("the browser's English, before the couple choose", () => {
  afterEach(() => vi.restoreAllMocks());
  const zone = (timeZone: string) =>
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);

  it("is US for an American browser in an American time zone", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
    zone("America/Chicago");
    expect(wordsOf({ words: null })).toBe("us");
  });

  it("stays UK for a UK browser left on en-US", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
    zone("Europe/London");
    expect(wordsOf({ words: null })).toBe("uk");
  });

  it("stays UK for en-GB anywhere", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-GB");
    zone("America/New_York");
    expect(wordsOf({ words: null })).toBe("uk");
  });
});
