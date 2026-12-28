import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parseCsv } from "./csv";
import { guessMapping } from "./guestImport";

test("every column of the guest list template we give away is one the import reads", () => {
  const { headers } = parseCsv(readFileSync("public/templates/guest-list.csv", "utf8"));
  const mapped = Object.values(guessMapping(headers)).filter(Boolean);
  expect(mapped).toEqual(expect.arrayContaining(headers));
});
