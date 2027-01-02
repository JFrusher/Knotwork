import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const firstSignInHandler = vi.fn(async (): Promise<{ status: number; body: { weddingId: string | null } }> => ({
  status: 200,
  body: { weddingId: "w1" },
}));
const owned = new Set<string>();
const from = (table: string) => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: owned.has(table) ? [{}] : [], error: null }) }) }) });
const rpc = vi.fn(async (..._: unknown[]): Promise<{ data: unknown[]; error: null }> => ({ data: [], error: null }));
const updateUser = vi.fn(async (_: unknown) => ({ error: null }));
vi.mock("@/lib/accounts/serverClient", () => ({ serverClient: async () => ({ auth: { getUser, updateUser }, from, rpc }) }));
vi.mock("@/lib/accounts/handlers", () => ({ firstSignInHandler }));
vi.mock("@/lib/accounts/supabaseStore", () => ({ accountsStore: () => ({}) }));

const { GET, startsAWedding } = await import("./route");
const { sameOriginPath } = await import("@/lib/accounts/sameOriginPath");

const origin = "https://good.example";

describe("sameOriginPath", () => {
  it("passes through a normal same-site path unchanged", () => {
    expect(sameOriginPath("/invite/abc123", origin)).toBe("/invite/abc123");
  });

  it("keeps the query and hash of a same-site path", () => {
    expect(sameOriginPath("/account?tab=1#top", origin)).toBe("/account?tab=1#top");
  });

  it("falls back to the app when next is missing", () => {
    expect(sameOriginPath(null, origin)).toBe("/");
  });

  it("rejects a protocol-relative URL", () => {
    expect(sameOriginPath("//evil.com", origin)).toBe("/");
  });

  it("rejects the backslash bypass that a prefix-regex guard would miss", () => {
    // new URL() normalises \ to / for http/https before parsing, so this
    // resolves to https://evil.com/ even though it starts with a single "/".
    expect(sameOriginPath("/\\evil.com", origin)).toBe("/");
    expect(sameOriginPath("/\\/evil.com", origin)).toBe("/");
  });

  it("rejects an absolute URL to a different origin", () => {
    expect(sameOriginPath("https://evil.com/", origin)).toBe("/");
    // Same origin, but the path it leaves is `//evil.com`, another host once followed.
    expect(sameOriginPath(`${origin}//evil.com`, origin)).toBe("/");
  });

  it("rejects an absolute URL to the same origin but a different scheme/port (still an origin mismatch)", () => {
    expect(sameOriginPath("http://good.example", origin)).toBe("/");
  });
});

describe("startsAWedding", () => {
  it("starts one on an ordinary sign-in", () => {
    expect(startsAWedding("/account")).toBe(true);
    expect(startsAWedding("/seating")).toBe(true);
  });

  it("does not on the way to an invite, which would block joining it", () => {
    expect(startsAWedding("/invite/abc123")).toBe(false);
  });

  it("does not for a venue arriving from the venues page", () => {
    expect(startsAWedding("/your-venue")).toBe(false);
    expect(startsAWedding("/supplier/card")).toBe(false);
    expect(startsAWedding("/library")).toBe(true);
  });

  it("does not for an account with a venue page, planner records or a kept link, however it signed in", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    firstSignInHandler.mockClear();
    for (const table of ["venue_pages", "supplier_cards", "planner_clients", "planner_pages", "kept_supplier_links"]) {
      owned.clear();
      owned.add(table);
      await GET(new Request(`${origin}/auth/callback?next=%2F`));
    }
    owned.clear();
    expect(firstSignInHandler).not.toHaveBeenCalled();
  });

  it("marks a supplier who came to make a card, and starts them no wedding later", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: {} } } });
    firstSignInHandler.mockClear();
    updateUser.mockClear();
    await GET(new Request(`${origin}/auth/callback?next=%2Fsupplier%2Fcard`));
    expect(updateUser).toHaveBeenCalledWith({ data: { supplier: true } });
    expect(rpc).toHaveBeenCalledWith("claim_business_kind", { p_kind: "supplier" });
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: { supplier: true } } } });
    await GET(new Request(`${origin}/auth/callback?next=%2F`));
    expect(firstSignInHandler).not.toHaveBeenCalled();
  });

  it("claims the kind again for an account already flagged, in case the first try failed", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: { supplier: true } } } });
    rpc.mockClear();
    updateUser.mockClear();
    await GET(new Request(`${origin}/auth/callback?next=%2Fsupplier%2Fcard`));
    expect(rpc).toHaveBeenCalledWith("claim_business_kind", { p_kind: "supplier" });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("does not mark an account that another site sent here", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: {} } } });
    rpc.mockClear();
    updateUser.mockClear();
    await GET(new Request(`${origin}/auth/callback?next=%2Fsupplier%2Fcard`, { headers: { "sec-fetch-site": "cross-site" } }));
    expect(rpc).not.toHaveBeenCalledWith("claim_business_kind", expect.anything());
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("does not for a business arriving at its bookings", () => {
    expect(startsAWedding("/booked")).toBe(false);
    expect(startsAWedding("/business")).toBe(false);
  });

  it("does not for a supplier a couple shared a link with by email", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    firstSignInHandler.mockClear();
    rpc.mockResolvedValueOnce({ data: [{}], error: null });
    await GET(new Request(`${origin}/auth/callback?next=%2F`));
    expect(firstSignInHandler).not.toHaveBeenCalled();
  });

  it("marks a venue at sign-up, and starts it no wedding however it signs in later", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: {} } } });
    firstSignInHandler.mockClear();
    updateUser.mockClear();
    await GET(new Request(`${origin}/auth/callback?next=%2Fyour-venue`));
    owned.add("wedding_members");
    await GET(new Request(`${origin}/auth/callback?next=%2Fyour-venue%3Ffrom%3Dvenues`));
    owned.clear();
    expect(updateUser).not.toHaveBeenCalled();
    await GET(new Request(`${origin}/auth/callback?next=%2Fyour-venue%3Ffrom%3Dvenues`));
    expect(updateUser).toHaveBeenCalledWith({ data: { venue: true } });
    expect(rpc).toHaveBeenCalledWith("claim_business_kind", { p_kind: "venue" });
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: { venue: true } } } });
    await GET(new Request(`${origin}/auth/callback?next=%2F`));
    expect(firstSignInHandler).not.toHaveBeenCalled();
  });

  it("does not for a planner arriving at their clients' weddings", () => {
    expect(startsAWedding("/weddings")).toBe(false);
  });
});

describe("GET", () => {
  beforeEach(() => {
    getUser.mockReset();
    firstSignInHandler.mockClear();
  });

  it("reports a provider's refusal as a failed sign-in, not a silent return", async () => {
    const response = await GET(
      new Request(`${origin}/auth/callback?error=access_denied&error_description=cancelled&next=%2Fweddings`),
    );
    expect(response.headers.get("location")).toBe(`${origin}/weddings?signin=failed`);
    expect(firstSignInHandler).not.toHaveBeenCalled();
  });

  it("refuses a link that signs in by token hash, which works in any browser and so in a victim's", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const response = await GET(new Request(`${origin}/auth/callback?token_hash=abc&type=email&next=%2Fweddings`));
    expect(response.headers.get("location")).toBe(`${origin}/weddings?signin=failed`);
    expect(firstSignInHandler).not.toHaveBeenCalled();
  });

  it("finishes a sign-in already made in the browser — an emailed code — by starting the wedding", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const response = await GET(new Request(`${origin}/auth/callback`));
    expect(firstSignInHandler).toHaveBeenCalledWith(expect.anything(), "u1");
    expect(response.headers.get("location")).toBe(`${origin}/welcome?next=%2F&new=1`);
  });

  it("someone already on a wedding goes on, past the welcome, to where they were going", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    firstSignInHandler.mockResolvedValueOnce({ status: 200, body: { weddingId: null } });
    const response = await GET(new Request(`${origin}/auth/callback?next=%2Fguests`));
    expect(response.headers.get("location")).toBe(`${origin}/welcome?next=%2Fguests`);
  });

  it("with no session and nothing to exchange, just goes on", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await GET(new Request(`${origin}/auth/callback?next=%2Fguests`));
    expect(firstSignInHandler).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe(`${origin}/guests`);
  });
});
