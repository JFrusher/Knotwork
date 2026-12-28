import { migrate } from "@jfrusher/knotwork";
import { describe, expect, it } from "vitest";
import { readTableSetups } from "@/lib/model/slices";

const plate = { id: "p", kind: "plate", name: "Plate", x: 0, y: 14, width: 27, height: 27 };

describe("readTableSetups", () => {
  it("reads a wedding that has none as none", () => {
    expect(readTableSetups(migrate({}))).toEqual({ setups: [] });
  });

  it("keeps a thing of a kind it does not know, and drops one that cannot be drawn", () => {
    const doc = migrate({ tableSetups: { setups: [{ id: "s", place: [plate, { ...plate, id: "n", kind: "chopsticks" }, { ...plate, id: "flat", width: 0 }] }] } });
    const [setup] = readTableSetups(doc).setups;
    expect(setup.place.map((item) => item.kind)).toEqual(["plate", "other"]);
    expect(setup).toMatchObject({ name: "", middle: [], tableIds: [] });
  });
});
