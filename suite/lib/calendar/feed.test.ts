import { expect, test } from "vitest";
import { feedFile } from "./feed";

test("an id cannot start a new line of the file", () => {
  expect(feedFile([{ id: "a\r\nBEGIN:VEVENT", day: "2027-01-01", text: "x" }], new Date(0))).toContain("UID:a\\nBEGIN:VEVENT@knotwork\r\n");
});
