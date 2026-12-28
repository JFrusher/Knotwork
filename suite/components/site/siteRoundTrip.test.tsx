// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { migrate } from "@jfrusher/knotwork";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConfirmProvider } from "@/components/ui/Confirm";
import { newGuest } from "@/lib/model/factories";

const kept = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({ get: async (key: string) => kept.get(key), set: async (key: string, value: unknown) => void kept.set(key, value), del: async () => undefined, keys: async () => [...kept.keys()] }));
vi.mock("@/lib/accounts/browserClient", () => ({ browserClient: () => ({}) }));
vi.mock("@/lib/documents/assets", () => ({ syncAssets: async () => ({ uploaded: 0, downloaded: 0 }), uploadAsset: (...args: unknown[]) => uploadAsset(...args) }));
const { memoryStore } = await import("@/lib/site/store");
const { useKnotworkStore } = await import("@/lib/store/useKnotworkStore");
const { useRsvpLinks } = await import("@/lib/rsvp/links");
const { newLink } = await import("@/lib/rsvp/settings");
const { siteUrl, useSiteLink } = await import("@/lib/site/link");
const { siteSchema } = await import("@/lib/site/snapshot");
const { importShareKey, newShareKey, seal, unseal } = await import("@/lib/share/crypto");
const { useGuestLink } = await import("@/lib/share/guestLink");
const { SiteBuilder } = await import("./SiteBuilder");
const { SiteLinkKeeper } = await import("@/components/shell/SiteLinkKeeper");
const { GuestSite } = await import("./GuestSite");

const RSVP = "1".repeat(32);
const PHOTO = "site.photo-0011";
const SEATS = "2".repeat(32);
let seats: { link: object; sealed: { ciphertext: string; iv: string } } | null = null;
let store = memoryStore();
let rsvp: { ciphertext: string; iv: string; link: object } | null = null;
const uploadAsset = vi.fn();
vi.mock("@/lib/site/photo", async (original) => ({ ...(await original<typeof import("@/lib/site/photo")>()), keepPhoto: async () => { kept.set("site.photo-0033", new Uint8Array([3])); return "site.photo-0033"; } }));

/** What a partner does while this device is part way through publishing. */
let beforePublish: (() => Promise<void>) | null = null;

/** The website's routes over the in-memory store, and the RSVP ones it needs. */
async function server(url: string, init?: RequestInit) {
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  if (url.startsWith("/api/site?")) return Response.json({ link: await store.linkOf("w1") });
  if (url === "/api/site" && init?.method === "PUT") {
    const { weddingId, ...input } = body;
    await beforePublish?.();
    const published = await store.publish(weddingId, input);
    return published ? Response.json(published) : Response.json({ error: "Try again." }, { status: 409 });
  }
  if (url === "/api/site") return Response.json(await store.takeDown("w1") ?? {});
  if (url === `/api/rsvp/${RSVP}`) return Response.json({ ciphertext: rsvp!.ciphertext, iv: rsvp!.iv, closed: false });
  if (url.startsWith("/api/rsvp?")) return Response.json({ links: rsvp ? [rsvp.link] : [], answers: [] });
  if (url === "/api/rsvp") {
    const { ciphertext, iv, weddingId: _, ...link } = body;
    rsvp = { ciphertext, iv, link: { ...link, token: RSVP, publishedAt: "2026-12-22T09:00:00Z" } };
    return Response.json({ token: RSVP, publishedAt: "2026-12-22T09:00:00Z" });
  }
  if (url.startsWith("/api/share?")) return Response.json({ link: seats?.link ?? null });
  if (url === `/api/share/${SEATS}`) return seats ? Response.json(seats.sealed) : Response.json({}, { status: 404 });
  const [, token, photo] = /^\/api\/site\/([^/]+)(\/photo)?$/.exec(url) ?? [];
  if (!token) throw new Error(`Not a route here: ${url}`);
  const sealed = photo ? await store.readPhoto(token) : await store.read(token);
  return sealed ? Response.json(sealed) : Response.json({ error: "This link is not live." }, { status: 404 });
}

const doc = migrate({
  event: { coupleNames: "Alex & Sam", date: "2099-06-01", venueName: "The Old Granary", notes: "Private note" },
  guests: { ada: newGuest({ id: "ada", firstName: "Ada", lastName: "Example", dietaryRaw: "nut allergy", familyId: "fam" }) },
  rsvp: { secret: "s".repeat(43), links: { all: { ...newLink("all"), intro: "Do say yes." } } },
  site: { photo: PHOTO, sections: { gifts: { text: "Your company is plenty." }, story: { on: false, text: "Not ready to share" } } },
});

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  URL.createObjectURL = () => "blob:photo";
  URL.revokeObjectURL = () => undefined;
  store = memoryStore();
  rsvp = null;
  seats = null;
  beforePublish = null;
  uploadAsset.mockReset();
  kept.clear();
  vi.stubGlobal("fetch", vi.fn(server));
  useKnotworkStore.setState({ status: "ready", cloudStatus: "idle", cloudError: null, weddingId: "w1", doc, raw: doc as unknown as Record<string, unknown> });
  useRsvpLinks.setState({ weddingId: "w1", links: [], answers: [], problem: null });
  useSiteLink.setState({ weddingId: "w1", link: null, problem: null });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const builder = () => render(<ConfirmProvider><SiteBuilder /></ConfirmProvider>);
const edit = (site: unknown) => act(async () => useKnotworkStore.setState((s) => ({ doc: { ...s.doc, site: site as typeof doc.site } })));

test("the couple publish, and a guest's phone opens the page, the photo and the reply form", async () => {
  kept.set(PHOTO, new Uint8Array([1, 2, 3]));
  await act(() => useRsvpLinks.getState().publish("all"));
  const couple = builder();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  const url = ((await screen.findByRole("textbox", { name: "Website link" })) as HTMLInputElement).value;
  couple.unmount();

  const link = useSiteLink.getState().link!;
  expect(url).toBe(siteUrl(link, window.location.origin));
  // What went to the server: nothing of the wedding in the open, and only what guests may read inside the seal.
  const sent = (await store.read(link.token))!;
  const inside = JSON.stringify(siteSchema.strict().parse(await unseal(await importShareKey(link.key), sent)));
  expect(inside).toContain("Your company is plenty.");
  expect(inside).not.toMatch(/Ada|nut allergy|Private note|Not ready to share|Good to know/);

  window.location.hash = new URL(siteUrl(link, "https://example.com", { household: "fam" })).hash;
  render(<GuestSite token={link.token} />);
  expect(await screen.findByRole("heading", { name: "Alex & Sam", level: 1 })).toBeTruthy();
  expect(await screen.findByRole("img", { name: "Cover photo" })).toBeTruthy();
  expect(await screen.findByText("Do say yes.")).toBeTruthy();
  expect(screen.getByText("Ada Example")).toBeTruthy();
});

test("with no reply form the site is published without one, and gains it once there is one", async () => {
  await edit({});
  await act(() => useSiteLink.getState().publish());
  const { token, key } = useSiteLink.getState().link!;
  const open = async () => siteSchema.parse(await unseal(await importShareKey(key), (await store.read(token))!));
  expect((await open()).reply).toBeNull();
  expect((await open()).sections.map((s) => s.id)).not.toContain("reply");

  await act(() => useRsvpLinks.getState().publish("all"));
  // A partner's device, which last looked before there was a form.
  useRsvpLinks.setState({ links: [] });
  await act(() => useSiteLink.getState().keepCurrent());
  expect((await open()).reply?.token).toBe(RSVP);
  expect(useSiteLink.getState().link!.token).toBe(token);
});

test("a device without the photo says so rather than publish without it, and never takes the published one off", async () => {
  builder();
  expect(await screen.findByText(/cover photo is not on this device/)).toBeTruthy();
  await act(() => useSiteLink.getState().publish());
  expect(useSiteLink.getState().problem).toMatch(/has not reached this device/);
  expect(await store.linkOf("w1")).toBeNull();

  kept.set(PHOTO, new Uint8Array([1, 2, 3]));
  await act(() => useSiteLink.getState().publish());
  expect(useSiteLink.getState()).toMatchObject({ problem: null, link: { photoId: PHOTO } });
  // A partner picks another photo: this device has the words, not the new bytes.
  await edit({ photo: "site.photo-0022", sections: { gifts: { text: "Changed" } } });
  await act(() => useSiteLink.getState().keepCurrent());
  expect(useSiteLink.getState()).toMatchObject({ problem: null, link: { photoId: PHOTO } });
  await edit({ photo: null });
  await act(() => useSiteLink.getState().keepCurrent());
  expect(await store.linkOf("w1")).toMatchObject({ photoId: null });
});

test("a refresh asked for before the site was taken down does not bring it back", async () => {
  await edit({});
  await act(() => useSiteLink.getState().publish());
  await act(async () => {
    const down = useSiteLink.getState().takeDown();
    const refresh = useSiteLink.getState().keepCurrent();
    await Promise.all([down, refresh]);
  });
  expect(await store.linkOf("w1")).toBeNull();
  expect(useSiteLink.getState().link).toBeNull();
});

test("nor does a refresh under way when a partner takes it down", async () => {
  await edit({});
  await act(() => useSiteLink.getState().publish());
  await edit({ sections: { gifts: { text: "Changed" } } });
  beforePublish = () => store.takeDown("w1");
  await act(() => useSiteLink.getState().keepCurrent());
  expect(await store.linkOf("w1")).toBeNull();
  expect(useSiteLink.getState()).toMatchObject({ link: null, problem: null });
});

test("a site whose first read failed is still kept current after the next edit", async () => {
  await edit({});
  await act(() => useSiteLink.getState().publish());
  const { fingerprint } = (await store.linkOf("w1"))!;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    // The read on opening and the one straight after it; the next try is a minute off.
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    useSiteLink.setState({ link: undefined });
    render(<SiteLinkKeeper />);
    await vi.waitFor(() => expect(useSiteLink.getState().problem).toBe("offline"));
    await edit({ sections: { gifts: { text: "Changed" } } });
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await vi.waitFor(async () => expect((await store.linkOf("w1"))!.fingerprint).not.toBe(fingerprint));
  } finally {
    vi.useRealTimers();
  }
});

test("a device open since before the site was published still sends its own edits to guests", async () => {
  await edit({});
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    render(<SiteLinkKeeper />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(useSiteLink.getState().link).toBeNull();
    // Published from the partner's device: only the account hears of it, and this one still thinks there is no site.
    await act(() => useSiteLink.getState().publish());
    const { fingerprint } = (await store.linkOf("w1"))!;
    useSiteLink.setState({ link: null });
    await edit({ sections: { gifts: { text: "Changed" } } });
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await vi.waitFor(async () => expect((await store.linkOf("w1"))!.fingerprint).not.toBe(fingerprint));
  } finally {
    vi.useRealTimers();
  }
});

/** The seat link a couple publish from Settings, holding one seated guest. */
async function publishSeats() {
  const { key, encoded } = await newShareKey();
  const sealed = await seal(key, { coupleNames: "Alex & Sam", venueName: "", date: "", publishedAt: "2026-12-22T09:00:00Z", tables: null, guests: [{ name: "Ada Example", table: "Table 3", seat: 2 }] });
  seats = { sealed, link: { token: SEATS, key: encoded, showPlan: false, fingerprint: "x", publishedAt: "2026-12-22T09:00:00Z" } };
}

test("with a seat link, a guest finds their table on the website itself, and taking the section off takes its key off", async () => {
  await edit({});
  await publishSeats();
  await act(() => useSiteLink.getState().publish());
  // Nobody's name goes on a website the couple have not added the finder to.
  const bare = useSiteLink.getState().link!;
  expect(siteSchema.parse(await unseal(await importShareKey(bare.key), (await store.read(bare.token))!)).seats).toBeNull();
  await edit({ sections: { seats: { on: true } } });
  await act(() => useSiteLink.getState().keepCurrent());
  const { token, key } = useSiteLink.getState().link!;
  window.location.hash = `#k=${key}`;
  const guest = render(<GuestSite token={token} />);
  fireEvent.change(await screen.findByRole("textbox", { name: "Your name" }), { target: { value: "ada" } });
  expect(screen.getByText("Table 3")).toBeTruthy();
  expect(document.activeElement).not.toBe(screen.getByRole("textbox", { name: "Your name" }));
  guest.unmount();

  await edit({ sections: { seats: { on: false } } });
  await act(() => useSiteLink.getState().keepCurrent());
  const page = siteSchema.parse(await unseal(await importShareKey(key), (await store.read(token))!));
  expect(page.seats).toBeNull();
  expect(page.sections.map((section) => section.id)).not.toContain("seats");
});

test("a seat link made after the finder was added appears on the website by itself", async () => {
  await edit({ sections: { seats: { on: true } } });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    await act(() => useSiteLink.getState().publish());
    const { fingerprint } = (await store.linkOf("w1"))!;
    render(<SiteLinkKeeper />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    await publishSeats();
    await act(async () => useGuestLink.setState({ link: seats!.link as never }));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await vi.waitFor(async () => expect((await store.linkOf("w1"))!.fingerprint).not.toBe(fingerprint));
  } finally {
    vi.useRealTimers();
  }
});

test("a photo that cannot reach the account is not kept, and says so", async () => {
  await edit({});
  builder();
  const choose = () => fireEvent.change(screen.getByLabelText("Cover photo file"), { target: { files: [new File(["x"], "us.jpg")] } });
  uploadAsset.mockRejectedValueOnce(new Error("That picture could not be saved to your account."));
  choose();
  expect(await screen.findByText(/could not be saved to your account/)).toBeTruthy();
  expect(useKnotworkStore.getState().doc.site).not.toHaveProperty("photo");
  // On the account first, and only then in the wedding a partner receives.
  uploadAsset.mockImplementationOnce(async () => expect(useKnotworkStore.getState().doc.site).not.toHaveProperty("photo"));
  choose();
  await vi.waitFor(() => expect(useKnotworkStore.getState().doc.site).toMatchObject({ photo: "site.photo-0033" }));
});

test("a guest with half a link, or one taken down, is told so", async () => {
  window.location.hash = "";
  const half = render(<GuestSite token={"0".repeat(32)} />);
  expect(await screen.findByText(/missing the part after the #/)).toBeTruthy();
  half.unmount();
  window.location.hash = `#k=${"a".repeat(43)}`;
  render(<GuestSite token={"0".repeat(32)} />);
  expect(await screen.findByText(/This link is not live/)).toBeTruthy();
});
