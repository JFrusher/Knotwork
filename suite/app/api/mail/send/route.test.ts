// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

type Claim = { wedding_id: string; message_id: string; sent: boolean };
let claims: Claim[] = [];
let sending: () => Promise<string>;

// Just the calls the route makes, over one in-memory mail_sends table.
function table(name: string) {
  const where: Record<string, unknown> = {};
  let action: (rows: Claim[]) => unknown = (rows) => rows;
  const mine = () => claims.filter((c) => Object.entries(where).every(([k, v]) => c[k as keyof Claim] === v));
  const chain = {
    select: () => chain,
    eq: (key: string, value: unknown) => ((where[key] = value), chain),
    maybeSingle: async () =>
      name === "mail_accounts" ? { data: { provider: "google", email: "us@example.com", token: "sealed" }, error: null } : { data: mine()[0] ?? null, error: null },
    insert: async (row: Omit<Claim, "sent">) => {
      if (claims.some((c) => c.wedding_id === row.wedding_id && c.message_id === row.message_id)) return { error: { code: "23505", message: "duplicate key" } };
      claims.push({ wedding_id: row.wedding_id, message_id: row.message_id, sent: false });
      return { error: null };
    },
    delete: () => ((action = () => (claims = claims.filter((c) => !mine().includes(c)))), chain),
    update: (patch: Partial<Claim>) => ((action = () => mine().forEach((c) => Object.assign(c, patch))), chain),
    then: (resolve: (value: { error: null }) => void) => (name === "mail_sends" && action(mine()), resolve({ error: null })),
  };
  return chain;
}

vi.mock("@/lib/accounts/serverClient", () => ({ currentUser: async () => ({ id: "user-1" }) }));
vi.mock("@/lib/accounts/requestedWedding", () => ({ isOnWedding: async () => true }));
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => ({ from: table }) }));
vi.mock("@/lib/server/rateLimit", () => ({ allow: () => true, MAIL_LIMIT: {} }));
vi.mock("@/lib/mail/mail", async (actual) => ({
  ...(await actual<typeof import("@/lib/mail/mail")>()),
  open: () => "refresh",
  seal: () => "sealed",
  send: () => sending(),
}));

const { POST } = await import("./route");
const { MailUnclear } = await import("@/lib/mail/mail");
const WEDDING = "00000000-0000-4000-8000-000000000001";
const press = () =>
  POST(
    new Request("http://localhost/api/mail/send", {
      method: "POST",
      body: JSON.stringify({ wedding: WEDDING, id: "m1", to: "sam@example.com", subject: "Hi", body: "Hello" }),
    }),
  );

beforeEach(() => {
  claims = [];
  sending = async () => "refresh";
});

test("a press while the first is still going is not reported as sent", async () => {
  let finish!: () => void;
  sending = () => new Promise((resolve) => (finish = () => resolve("refresh")));
  const first = press();
  await vi.waitFor(() => expect(claims).toHaveLength(1));
  const second = await press();
  expect(second.status).toBe(409);
  expect((await second.json()).sent).toBeUndefined();
  finish();
  expect((await first).status).toBe(200);
  const third = await press();
  expect((await third.json()).sent).toBe(true);
});

test("no answer from the provider keeps the claim, so a retry does not send again", async () => {
  sending = async () => {
    throw new MailUnclear("timed out");
  };
  expect((await press()).status).toBe(504);
  sending = vi.fn(async () => "refresh");
  const retry = await press();
  expect(retry.status).toBe(409);
  expect((await retry.json()).sent).toBeUndefined();
  expect(sending).not.toHaveBeenCalled();
});

test("a refusal frees the claim, so it can be pressed again", async () => {
  sending = async () => {
    throw new Error("google refused the message (400)");
  };
  expect((await press()).status).toBe(502);
  expect(claims).toHaveLength(0);
  sending = async () => "refresh";
  expect((await press()).status).toBe(200);
});

test("a body that is not JSON is a bad request, not a failed send", async () => {
  const response = await POST(new Request("http://localhost/api/mail/send", { method: "POST", body: "{" }));
  expect(response.status).toBe(400);
  expect(claims).toHaveLength(0);
});
