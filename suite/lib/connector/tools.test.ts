import { beforeEach, describe, expect, it } from "vitest";
import { memoryStore as accountsMemory } from "@/lib/accounts/store";
import { memoryStore as documentsMemory } from "@/lib/documents/store";
import { callTool, TOOLS, type Context } from "./tools";
import { HIDDEN } from "./contacts";

const guests = { g1: { id: "g1", first: "Ana", last: "Lee", email: "ana@example.com", notes: "" } };
let ctx: Context;
let weddingId: string;

beforeEach(async () => {
  const accounts = accountsMemory();
  const documents = documentsMemory();
  weddingId = (await accounts.createWedding("alex", "partner")).id;
  await documents.saveDocument(weddingId, { guests }, 0);
  ctx = { userId: "alex", accounts, documents, today: "2026-12-04", now: "2026-12-04T10:00:00Z" };
});

const call = async (name: string, args: unknown) => {
  const result = await callTool(ctx, name, args);
  return { ...result, value: result.isError ? null : JSON.parse(result.text) };
};

describe("the connector's tools", () => {
  it("has no tool that sends", () => {
    expect(TOOLS.map((t) => t.name)).toEqual(["list_weddings", "read_wedding", "edit_wedding", "draft_message", "plan_change", "make_change"]);
  });

  it("reads without contact details, and only weddings this person is on", async () => {
    const read = await call("read_wedding", { wedding_id: weddingId, part: "guests" });
    expect(read.value).toEqual({ version: 1, guests: { g1: { id: "g1", first: "Ana", last: "Lee", notes: "" } } });
    ctx.userId = "stranger";
    expect((await call("read_wedding", { wedding_id: weddingId })).isError).toBe(true);
  });

  it("reads and edits the RSVP link settings like any other part, keeping what it does not know", async () => {
    const link = { scope: { kind: "all" }, closesAt: null, mine: "kept" };
    await ctx.documents.saveDocument(weddingId, { guests, rsvp: { links: { l1: link } } }, 1);
    const read = await call("read_wedding", { wedding_id: weddingId, part: "rsvp" });
    expect(read.value).toMatchObject({ rsvp: { links: { l1: link } } });
    const edit = await call("edit_wedding", { wedding_id: weddingId, part: "rsvp", version: 2, value: { links: { l1: { ...link, intro: "Hello" } } } });
    expect(edit.value).toMatchObject({ saved: true });
    const saved = (await ctx.documents.getDocument(weddingId))!.document as { rsvp: { links: { l1: unknown } } };
    expect(saved.rsvp.links.l1).toMatchObject({ intro: "Hello", mine: "kept" });
  });

  it("never shows the secret the guests' answer keys are made from, and an edit cannot drop or set it", async () => {
    const secret = "a-secret-of-this-wedding";
    await ctx.documents.saveDocument(weddingId, { guests, rsvp: { links: {}, secret } }, 1);
    expect((await call("read_wedding", { wedding_id: weddingId })).text).not.toContain(secret);
    expect((await call("read_wedding", { wedding_id: weddingId, part: "rsvp" })).text).not.toContain(secret);
    for (const [version, value] of [[2, { links: {} }], [3, { links: {}, secret: "one-made-up-by-the-edit" }]] as const) {
      expect((await call("edit_wedding", { wedding_id: weddingId, part: "rsvp", version, value })).isError).toBe(false);
      expect((await ctx.documents.getDocument(weddingId))!.document).toMatchObject({ rsvp: { secret } });
    }
  });

  it("edits around contact details, and refuses a stale version", async () => {
    const edit = await call("edit_wedding", { wedding_id: weddingId, part: "guests", version: 1, value: { g1: { id: "g1", first: "Ana", last: "Lee-Hart", notes: HIDDEN } } });
    expect(edit.value).toMatchObject({ saved: true, version: 2 });
    const saved = (await ctx.documents.getDocument(weddingId))!.document as { guests: typeof guests };
    expect(saved.guests.g1).toMatchObject({ last: "Lee-Hart", email: "ana@example.com" });
    expect((await call("edit_wedding", { wedding_id: weddingId, part: "guests", version: 1, value: {} })).text).toMatch(/Someone saved/);
    expect((await call("edit_wedding", { wedding_id: weddingId, part: "outbox", version: 2, value: {} })).isError).toBe(true);
  });

  it("empties the chair of a guest it marks as not coming", async () => {
    const seated = { g1: { ...guests.g1, rsvpStatus: "confirmed", assignedTableId: "t1" } };
    const seating = { tables: { t1: { id: "t1", label: "Table 1", capacity: 8, assignedGuestIds: ["g1"] } } };
    await ctx.documents.saveDocument(weddingId, { guests: seated, seating }, 1);
    const edit = await call("edit_wedding", { wedding_id: weddingId, part: "guests", version: 2, value: { g1: { ...seated.g1, email: HIDDEN, rsvpStatus: "declined" } } });
    expect(edit.value).toMatchObject({ saved: true });
    const saved = (await ctx.documents.getDocument(weddingId))!.document;
    expect(saved).toMatchObject({ guests: { g1: { rsvpStatus: "declined", assignedTableId: null, email: "ana@example.com", last: "Lee" } } });
    expect(JSON.stringify(saved)).not.toContain("undefined");
    expect((saved as { seating: typeof seating }).seating.tables.t1.assignedGuestIds).toEqual([]);
  });

  it("drafts into To send for someone in the wedding, from Claude, never sent", async () => {
    const draft = await call("draft_message", { wedding_id: weddingId, to: { kind: "guest", id: "g1" }, subject: "Hi", body: "Can you come at two?" });
    expect(draft.value).toMatchObject({ inToSend: true });
    const saved = (await ctx.documents.getDocument(weddingId))!.document as { outbox: { messages: unknown[] } };
    expect(saved.outbox.messages).toEqual([expect.objectContaining({ to: { kind: "guest", id: "g1" }, from: "claude", body: "Can you come at two?" })]);
    expect((await call("draft_message", { wedding_id: weddingId, to: { kind: "guest", id: "nobody" }, subject: "", body: "x" })).isError).toBe(true);
  });

  it("plans Charis's change without saving, then makes it at that version, leaving out what the couple did not want", async () => {
    const args = { wedding_id: weddingId, change: "add-tasks", tasks: [{ label: "Book the cake", due: "2027-01-10" }, { label: "Order flowers" }] };
    const plan = await call("plan_change", args);
    expect(plan.value).toMatchObject({ version: 1, steps: [expect.objectContaining({ name: "Book the cake" }), expect.objectContaining({ name: "Order flowers" })] });
    expect(JSON.stringify(plan.value)).not.toMatch(/reach|outgoing|example\.com/);
    expect((await ctx.documents.getDocument(weddingId))!.version).toBe(1);
    const leave = [plan.value.steps[1].key];
    const made = await call("make_change", { ...args, version: 1, leave });
    expect(made.value).toMatchObject({ saved: true, version: 2 });
    const saved = (await ctx.documents.getDocument(weddingId))!.document as { guests: typeof guests };
    expect(JSON.stringify(saved)).toContain("Book the cake");
    expect(JSON.stringify(saved)).not.toContain("Order flowers");
    expect(saved.guests.g1.email).toBe("ana@example.com");
    expect((await call("make_change", { ...args, version: 1 })).text).toMatch(/changed since/);
    expect((await call("plan_change", { wedding_id: weddingId, change: "seat-unseated", seat: [{ guest_id: "g1", table: "Table 99" }] })).text).toMatch(/no table called Table 99/);
  });
});
