import { describe, expect, it } from "vitest";
import * as timeline from "@/apps/timeline/state/syncAssets";
import * as stationery from "@/apps/stationery/state/syncAssets";
import * as site from "@/lib/site/photo";

/**
 * Ids are routed home by prefix, which is the kind of agreement that breaks
 * quietly: a clash sends one tool's monogram to another tool's font store, and
 * a gap drops it on the floor. Neither shows up as a failure until someone
 * opens the wedding on a second machine and finds a hole in their run sheet.
 */

const SOURCES = { stationery, timeline, site };

const IDS = {
  "plaque.font.abc123": "stationery",
  "plaque.image.def456": "stationery",
  "cadence.blob.font-a1b2c3d4e5": "timeline",
  "cadence.blob.logo-99887766": "timeline",
  "site.photo-a1b2c3d4e5f6a7b8c9d0": "site",
} as const;

describe("asset ownership", () => {
  it.each(Object.entries(IDS))("%s belongs to exactly one tool", (id, expected) => {
    const claimants = Object.entries(SOURCES)
      .filter(([, source]) => source.owns(id))
      .map(([name]) => name);

    expect(claimants).toEqual([expected]);
  });

  it("claims nothing it does not recognise", () => {
    // A wedding written by a later version of the suite, carrying a tool this
    // one has never heard of. Better ignored than stored somewhere arbitrary.
    for (const source of Object.values(SOURCES)) {
      expect(source.owns("delegation.badge.0001")).toBe(false);
      expect(source.owns("")).toBe(false);
    }
  });
});
