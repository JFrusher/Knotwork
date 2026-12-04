import { expect, it } from "vitest";
import { showsIn } from "./show";

it("reads what to show from her words, two at most", () => {
  expect(showsIn("Table 3 is full.\n[[show:table:Table 3]]\n[[show:day]][[show:money]]")).toEqual([{ kind: "table", label: "Table 3" }, { kind: "day" }]);
  expect(showsIn("[[show:guests]] [[action:seat-unseated]]")).toEqual([]);
});
