import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  // The browser's answer is read once, so each case starts from a fresh module.
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.restoreAllMocks());
  const wordsFor = async (language: string, timeZone: string) => {
    vi.spyOn(navigator, "language", "get").mockReturnValue(language);
    const resolved = vi
      .spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions")
      .mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);
    const { wordsOf: fresh } = await import("./words");
    return { words: fresh({ words: null }), again: () => fresh({ words: null }), resolved };
  };

  it("is US for an American browser in an American time zone", async () => {
    expect((await wordsFor("en-US", "America/Chicago")).words).toBe("us");
  });

  it("stays UK for a UK browser left on en-US", async () => {
    expect((await wordsFor("en-US", "Europe/London")).words).toBe("uk");
  });

  it("stays UK for en-GB anywhere", async () => {
    expect((await wordsFor("en-GB", "America/New_York")).words).toBe("uk");
  });

  // A drag writes the store every frame and every subscriber's selector asks again.
  it("asks the browser once, not on every call", async () => {
    const { again, resolved } = await wordsFor("en-US", "America/Chicago");
    again();
    again();
    expect(resolved).toHaveBeenCalledTimes(1);
  });
});
