import { describe, expect, it, test, vi } from "vitest";
import {
  exportDocumentHandler,
  getDocumentHandler,
  historyDocumentHandler,
  historyHandler,
  saveDocumentHandler,
  sweepAbandonedDocuments,
} from "./handlers";
import { RETENTION_MONTHS } from "./retention";
import { memoryStore } from "./store";

const validDoc = {
  event: { date: "2026-06-20", coupleNames: "Alice & Bob" },
  day: null,
  guests: {},
  seating: { tables: {} },
  sources: {},
};

describe("getDocumentHandler", () => {
  it("returns version 0 and a null document when nothing has been saved yet", async () => {
    const store = memoryStore();
    const reply = await getDocumentHandler(store, "w1");
    expect(reply.status).toBe(200);
    expect(reply.body).toEqual({ weddingId: "w1", document: null, version: 0 });
  });

  it("returns the stored document and version once one exists", async () => {
    const store = memoryStore();
    await saveDocumentHandler(store, "w1", validDoc, 0);
    const reply = await getDocumentHandler(store, "w1");
    expect(reply.status).toBe(200);
    expect((reply.body as { version: number }).version).toBe(1);
  });
});

describe("getDocumentHandler with a known version", () => {
  it("answers unchanged, without the document, while the caller's version is current", async () => {
    const store = memoryStore();
    await saveDocumentHandler(store, "w1", validDoc, 0);
    const reply = await getDocumentHandler(store, "w1", 1);
    expect(reply.body).toEqual({ weddingId: "w1", version: 1, unchanged: true });
  });

  it("sends the document once the version has moved on", async () => {
    const store = memoryStore();
    await saveDocumentHandler(store, "w1", validDoc, 0);
    const reply = await getDocumentHandler(store, "w1", 0 + 5);
    expect((reply.body as { version: number; document: unknown }).version).toBe(1);
    expect((reply.body as { document: unknown }).document).not.toBeNull();
  });
});

describe("saveDocumentHandler", () => {
  it("accepts a valid document at the right expected version", async () => {
    const store = memoryStore();
    const reply = await saveDocumentHandler(store, "w1", validDoc, 0);
    expect(reply.status).toBe(200);
    expect((reply.body as { version: number }).version).toBe(1);
  });

  it("rejects a stale expected version with a 409 and the true current state", async () => {
    const store = memoryStore();
    await saveDocumentHandler(store, "w1", validDoc, 0);

    const reply = await saveDocumentHandler(store, "w1", { ...validDoc, event: { ...validDoc.event, coupleNames: "stale write" } }, 0);
    expect(reply.status).toBe(409);
    const body = reply.body as { version: number; document: unknown };
    expect(body.version).toBe(1);
    expect(body.document).toMatchObject({ event: { coupleNames: "Alice & Bob" } });
  });

  it("rejects an error-level cross-slice violation with a 422, without touching the store", async () => {
    const store = memoryStore();
    const saveSpy = vi.spyOn(store, "saveDocument");
    const invalid = {
      ...validDoc,
      guests: { g1: { id: "g1", fullName: "G1", rsvpStatus: "confirmed", dietaryRaw: "No" } },
      seating: { tables: { t1: { id: "t1", label: "T1", capacity: 8, assignedGuestIds: ["ghost"] } } },
    };
    const reply = await saveDocumentHandler(store, "w1", invalid, 0);
    expect(reply.status).toBe(422);
    expect((reply.body as { errors: string[] }).errors[0]).toContain("ghost");
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("accepts a document with only a warning-level violation, and reports the warning", async () => {
    const store = memoryStore();
    const withUnseated = {
      ...validDoc,
      guests: { g1: { id: "g1", fullName: "G1", rsvpStatus: "confirmed", dietaryRaw: "No" } },
    };
    const reply = await saveDocumentHandler(store, "w1", withUnseated, 0);
    expect(reply.status).toBe(200);
    expect((reply.body as { warnings: string[] }).warnings[0]).toContain("no table");
  });
});

describe("exportDocumentHandler", () => {
  it("returns the stored document, pretty-printed, under a name from the couple", async () => {
    const store = memoryStore();
    const document = { ...validDoc, event: { date: "2026-08-20", coupleNames: "Charis & Jacob" } };
    await store.saveDocument("w1", document, 0);

    const reply = await exportDocumentHandler(store, "w1");
    expect(reply.status).toBe(200);
    if (reply.status !== 200) return;
    expect(reply.file.filename).toBe("charis-and-jacob.knotwork.json");
    expect(JSON.parse(reply.file.text)).toEqual(document);
    // Pretty-printed, so a person opening the file can read it.
    expect(reply.file.text).toContain("\n  ");
  });

  it("exports nothing, and says so, when the wedding has never been saved", async () => {
    const reply = await exportDocumentHandler(memoryStore(), "never-saved");
    expect(reply.status).toBe(404);
  });

  it("still exports a document the schema rejects, byte for byte", async () => {
    // The whole point of the endpoint: a validator must never be the reason
    // somebody cannot get their own wedding out. `guests` as a string is a
    // shape `migrate()` genuinely throws on, so this exercises the fallback
    // rather than merely asserting the default name.
    const store = memoryStore();
    const broken = { ...validDoc, guests: "not an object at all" };
    await store.saveDocument("w2", broken, 0);

    const reply = await exportDocumentHandler(store, "w2");
    expect(reply.status).toBe(200);
    if (reply.status !== 200) return;
    expect(JSON.parse(reply.file.text)).toEqual(broken);
    // migrate() threw, so the name falls back instead of the export failing.
    expect(reply.file.filename).toBe("wedding.knotwork.json");
  });
});

describe("sweepAbandonedDocuments", () => {
  test("a wedding untouched inside the retention period is left alone", async () => {
    const store = memoryStore();
    await store.saveDocument("recent", { a: 1 }, 0);
    expect((await sweepAbandonedDocuments(store)).deleted).toEqual([]);
    expect(await store.getDocument("recent")).not.toBeNull();
  });

  test("a wedding untouched past the retention period is swept", async () => {
    const store = memoryStore();
    await store.saveDocument("old", { a: 1 }, 0);

    const later = new Date();
    later.setMonth(later.getMonth() + RETENTION_MONTHS + 1);

    expect((await sweepAbandonedDocuments(store, later)).deleted).toEqual(["old"]);
    expect(await store.getDocument("old")).toBeNull();
  });
});

describe("sweeping past a failure", () => {
  test("one wedding that will not delete does not hold back the others", async () => {
    const store = memoryStore();
    await store.saveDocument("stuck", { a: 1 }, 0);
    await store.saveDocument("old", { a: 1 }, 0);
    const failing = { ...store, deleteWedding: async (id: string) => (id === "stuck" ? Promise.reject(new Error("no")) : store.deleteWedding(id)) };

    const later = new Date();
    later.setMonth(later.getMonth() + RETENTION_MONTHS + 1);
    const result = await sweepAbandonedDocuments(failing, later);

    expect(result.deleted).toEqual(["old"]);
    expect(result.failures).toHaveLength(1);
    expect(await store.getDocument("stuck")).not.toBeNull();
  });
});

describe("the history", () => {
  it("lists the versions newest first, naming who saved each from the wedding's people now", async () => {
    const store = memoryStore();
    await store.saveDocument("w1", { v: 1 }, 0, "u-ada");
    await store.saveDocument("w1", { v: 2 }, 1, "u-alan");
    await store.saveDocument("w1", { v: 3 }, 2, "u-gone");
    await store.saveDocument("w2", { v: 1 }, 0, "u-ada");

    const reply = await historyHandler(store, [{ userId: "u-ada", email: "ada@example.com" }, { userId: "u-alan", email: "alan@example.com" }], "w1", "u-ada");

    expect(reply.body).toEqual({
      entries: [
        // Someone who has left the wedding is not named.
        { id: "v3", savedAt: expect.any(String), savedBy: null, yours: false },
        { id: "v2", savedAt: expect.any(String), savedBy: "alan@example.com", yours: false },
        { id: "v1", savedAt: expect.any(String), savedBy: "ada@example.com", yours: true },
      ],
    });
  });

  it("keeps one person's saves within ten minutes as one version, holding the latest", async () => {
    const store = memoryStore();
    await store.saveDocument("w1", { v: 1 }, 0, "u-ada");
    await store.saveDocument("w1", { v: 2 }, 1, "u-ada");
    const reply = await historyHandler(store, [{ userId: "u-ada", email: "ada@example.com" }], "w1", "u-ada");
    expect((reply.body as { entries: unknown[] }).entries).toHaveLength(1);
    expect((await historyDocumentHandler(store, "w1", "v1")).body).toEqual({ document: { v: 2 } });
  });

  it("gives one version back, and only from its own wedding", async () => {
    const store = memoryStore();
    await store.saveDocument("w1", { v: 1 }, 0);
    expect((await historyDocumentHandler(store, "w1", "v1")).body).toEqual({ document: { v: 1 } });
    expect((await historyDocumentHandler(store, "w2", "v1")).status).toBe(404);
  });
});
