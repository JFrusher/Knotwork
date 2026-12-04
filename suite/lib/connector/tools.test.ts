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
    expect(TOOLS.map((t) => t.name)).toEqual(["list_weddings", "read_wedding", "edit_wedding", "draft_message"]);
  });

  it("reads without contact details, and only weddings this person is on", async () => {
    const read = await call("read_wedding", { wedding_id: weddingId, part: "guests" });
    expect(read.value).toEqual({ version: 1, guests: { g1: { id: "g1", first: "Ana", last: "Lee", notes: "" } } });
    ctx.userId = "stranger";
    expect((await call("read_wedding", { wedding_id: weddingId })).isError).toBe(true);
  });

  it("edits around contact details, and refuses a stale version", async () => {
    const edit = await call("edit_wedding", { wedding_id: weddingId, part: "guests", version: 1, value: { g1: { id: "g1", first: "Ana", last: "Lee-Hart", notes: HIDDEN } } });
    expect(edit.value).toMatchObject({ saved: true, version: 2 });
    const saved = (await ctx.documents.getDocument(weddingId))!.document as { guests: typeof guests };
    expect(saved.guests.g1).toMatchObject({ last: "Lee-Hart", email: "ana@example.com" });
    expect((await call("edit_wedding", { wedding_id: weddingId, part: "guests", version: 1, value: {} })).text).toMatch(/Someone saved/);
    expect((await call("edit_wedding", { wedding_id: weddingId, part: "outbox", version: 2, value: {} })).isError).toBe(true);
  });

  it("drafts into To send for someone in the wedding, from Claude, never sent", async () => {
    const draft = await call("draft_message", { wedding_id: weddingId, to: { kind: "guest", id: "g1" }, subject: "Hi", body: "Can you come at two?" });
    expect(draft.value).toMatchObject({ inToSend: true });
    const saved = (await ctx.documents.getDocument(weddingId))!.document as { outbox: { messages: unknown[] } };
    expect(saved.outbox.messages).toEqual([expect.objectContaining({ to: { kind: "guest", id: "g1" }, from: "claude", body: "Can you come at two?" })]);
    expect((await call("draft_message", { wedding_id: weddingId, to: { kind: "guest", id: "nobody" }, subject: "", body: "x" })).isError).toBe(true);
  });
});
