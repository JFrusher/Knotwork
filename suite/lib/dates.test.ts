// @vitest-environment node
import { describe, expect, it } from "vitest";
import { clockTime, daysUntil, linksRunOut, longDate, savedStamp, siteRunsOut } from "./dates";

it("counts days to a date, negative once passed, across a change of clocks", () => {
  expect(daysUntil("2028-05-18", "2028-05-01")).toBe(17);
  expect(daysUntil("2028-03-26", "2028-03-27")).toBe(-1);
});

it("writes a date out in words", () => {
  expect(longDate("2028-06-01")).toBe("1 June 2028");
});

describe("a US wedding reads dates and clocks the US way", () => {
  const afternoon = new Date(2028, 4, 18, 14, 5).toISOString();
  it("writes the month first", () => {
    expect(longDate("2028-05-18", "us")).toBe("May 18, 2028");
    expect(longDate("2028-05-18", "uk")).toBe("18 May 2028");
  });
  it("uses a 12-hour clock for US and a 24-hour clock for UK", () => {
    expect(clockTime(afternoon, "us")).toBe("2:05 PM");
    expect(clockTime(afternoon, "uk")).toBe("14:05");
    expect(savedStamp(afternoon, "us")).toBe("May 18, 2:05 PM");
    expect(savedStamp(afternoon, "uk")).toBe("18 May, 14:05");
  });
});

it("links run out when the database says they do, and never without a date", () => {
  // The same moment lib/helpers/migrations.test.ts holds helper_links_end to.
  expect(linksRunOut("2028-06-01", Date.parse("2028-06-02T09:59:59Z"))).toBe(false);
  expect(linksRunOut("2028-06-01", Date.parse("2028-06-02T10:00:00Z"))).toBe(true);
  expect(linksRunOut("")).toBe(false);
});

it("a website closes one month after the day, once that date has ended everywhere", () => {
  expect(siteRunsOut("2028-06-01", Date.parse("2028-07-02T09:59:59Z"))).toBe(false);
  expect(siteRunsOut("2028-06-01", Date.parse("2028-07-02T10:00:00Z"))).toBe(true);
  expect(siteRunsOut("2027-01-31", Date.parse("2027-03-01T09:59:59Z"))).toBe(false);
  expect(siteRunsOut("2027-01-31", Date.parse("2027-03-01T10:00:00Z"))).toBe(true);
  expect(siteRunsOut("2027-12-15", Date.parse("2028-01-10T00:00:00Z"))).toBe(false);
  expect(siteRunsOut("")).toBe(false);
});
