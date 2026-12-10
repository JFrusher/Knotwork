// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

let user: string | null = "user-1";

vi.mock("@/lib/env", () => ({ env: () => ({ SUPABASE_URL: "https://x.supabase.co" }) }));
vi.mock("@/lib/documents/supabaseStore", () => ({ adminDocumentsClient: () => ({}), documentStore: () => ({}) }));
vi.mock("@/lib/accounts/supabaseStore", () => ({ accountsStore: () => ({}) }));
vi.mock("@/lib/connector/auth", () => ({ appUser: async () => user }));
vi.mock("@/lib/connector/tools", () => ({
  TOOLS: [{ name: "list_weddings" }],
  callTool: async (_who: unknown, name: string) => ({ text: `ran ${name}`, isError: false }),
}));

const { POST, GET } = await import("./route");
const rpc = (body: unknown) =>
  POST(new Request("http://localhost/api/mcp", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify(body) }));

beforeEach(() => {
  user = "user-1";
});

test("without an app token the answer is 401 and says where to sign in", async () => {
  user = null;
  const response = await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  expect(response.status).toBe(401);
  expect(response.headers.get("www-authenticate")).toContain("/.well-known/oauth-protected-resource/api/mcp");
});

test("a body that is not one JSON-RPC request is refused", async () => {
  const bad = await POST(new Request("http://localhost/api/mcp", { method: "POST", headers: { authorization: "Bearer t" }, body: "[]" }));
  expect(bad.status).toBe(400);
  const notJson = await POST(new Request("http://localhost/api/mcp", { method: "POST", headers: { authorization: "Bearer t" }, body: "{" }));
  expect(notJson.status).toBe(400);
});

test("lists tools, calls one, and answers a notification with nothing", async () => {
  expect(await (await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" })).json()).toMatchObject({ result: { tools: [{ name: "list_weddings" }] } });
  const call = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_weddings", arguments: {} } });
  expect(await call.json()).toMatchObject({ result: { content: [{ type: "text", text: "ran list_weddings" }], isError: false } });
  expect((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
});

test("an unknown method is an error, and GET is not allowed", async () => {
  expect(await (await rpc({ jsonrpc: "2.0", id: 3, method: "nope" })).json()).toMatchObject({ error: { code: -32601 } });
  expect(GET().status).toBe(405);
});
