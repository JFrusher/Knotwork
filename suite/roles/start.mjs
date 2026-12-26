/*
 * Couple, planner, supplier and venue, each signed in as themselves in their own
 * window, on one made-up wedding in a throwaway local database.
 * `npm run roles -w suite`; needs Docker running. Every run starts from scratch.
 *
 * Windows, not tabs: tabs share cookies, so they can only hold one sign-in.
 */
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const suite = fileURLToPath(new URL("..", import.meta.url));
const workdir = `${suite}.roles`;
const APP = "http://localhost:3200";
const PASSWORD = "roles-local-only";

// npm's own file under Node, so this runs the same on Windows.
const npm = (args, options = { stdio: "inherit" }) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd: suite, ...options });
const supabaseArgs = (...args) => ["exec", "--yes", "supabase@3.8.0", "--", ...args, "--workdir", workdir];
const supabase = (...args) => npm(supabaseArgs(...args));

/* A database with every migration and nothing in it. */
rmSync(workdir, { recursive: true, force: true });
mkdirSync(workdir, { recursive: true });
supabase("init");
mkdirSync(`${workdir}/supabase/migrations`, { recursive: true });
for (const file of readdirSync(`${suite}../supabase/migrations`)) {
  copyFileSync(`${suite}../supabase/migrations/${file}`, `${workdir}/supabase/migrations/${file}`);
}
supabase("stop", "--no-backup");
process.on("exit", () => supabase("stop", "--no-backup"));
// Without this Ctrl+C skips the line above, and the database keeps running.
process.on("SIGINT", () => process.exit(130));
supabase("start", "-x", "studio,imgproxy,edge-runtime,logflare,vector,postgres-meta,supavisor");

const status = npm(supabaseArgs("status", "-o", "env"), { encoding: "utf8" });
const local = (name) => {
  const found = new RegExp(`^${name}="?([^"\n]+)`, "m").exec(status);
  if (!found) throw new Error(`supabase status gave no ${name}`);
  return found[1];
};

/* The app, built against it. Set over anything in .env files, so no real database is ever reached. */
const env = {
  ...process.env,
  SUPABASE_URL: local("API_URL"),
  NEXT_PUBLIC_SUPABASE_URL: local("API_URL"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: local("ANON_KEY"),
  SUPABASE_SERVICE_ROLE_KEY: local("SERVICE_ROLE_KEY"),
  NEXT_PUBLIC_SENTRY_DSN: "",
  NTFY_TOPIC: "",
  RESEND_API_KEY: "",
  COUNTDOWN_FROM: "",
};
npm(["run", "build"], { stdio: "inherit", env });
if (await fetch(APP).then(() => true, () => false)) throw new Error(`Something is already running at ${APP}. Stop it first.`);
// Node on Next's own file, not npx, so that stopping this stops the app too.
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const server = spawn(process.execPath, [next, "start", "-p", "3200"], { cwd: suite, env, stdio: "inherit" });
process.on("exit", () => server.kill());
await expect(async () => expect((await fetch(APP)).ok).toBe(true)).toPass({ timeout: 60_000 });

/* The people. A supplier has no account: their link is the whole of it. */
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const browser = await chromium.launch({ headless: false });
const window = () => browser.newContext({ baseURL: APP, viewport: null });

async function signedIn(role) {
  const email = `${role}@roles.test`;
  const made = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (made.error) throw made.error;
  const jar = new Map();
  const client = createServerClient(env.SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (toSet) => toSet.forEach(({ name, value }) => jar.set(name, value)),
    },
  });
  const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signIn.error) throw signIn.error;
  const context = await window();
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, url: APP })));
  return context;
}

async function call(context, method, path, data) {
  const response = await context.request.fetch(path, { method, data });
  if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
  return response.json();
}

/* The couple: first sign-in starts their wedding, then the example goes into it, marked as a real one. */
const couple = await signedIn("couple");
const couplePage = await couple.newPage();
await couplePage.goto("/auth/callback");
const [{ weddingId }] = (await call(couple, "GET", "/api/accounts/weddings")).weddings;
const document = JSON.parse(readFileSync(`${suite}public/fixtures/example-wedding.knotwork.json`, "utf8"));
delete document.exampleWedding;
await call(couple, "PUT", `/api/documents?wedding=${weddingId}`, { document, expectedVersion: 0 });

/* The planner, invited by the couple. */
const planner = await signedIn("planner");
const invite = await call(couple, "POST", "/api/accounts/invite", { weddingId, role: "planner" });
await call(planner, "POST", `/api/accounts/invite/${invite.token}`);

/* The venue, with a page holding the couple's own room as its suggested layout. */
const venue = await signedIn("venue");
const { token: venueToken } = await call(venue, "PUT", "/api/venues", {
  name: "The Old Granary",
  maxGuests: 110,
  stock: [{ type: "round", size: "1.5 m", seats: 8, quantity: 12 }],
  layouts: [{ name: "Dinner", room: { tables: document.seating.tables } }],
});

/* The supplier's link is sealed by the couple's browser, so the couple's page makes it. */
const SUPPLIER = "Eleanor Vane Photography";
await couplePage.goto(`/open/${weddingId}`);
await couplePage.waitForURL((url) => !url.pathname.startsWith("/open/"));
await couplePage.goto("/delegation");
const make = couplePage.getByRole("button", { name: `Make ${SUPPLIER} a link`, includeHidden: true });
// The button is folded under the supplier's name, and already open for some.
await make.waitFor({ state: "attached" });
await couplePage.locator("details").filter({ has: make }).evaluate((fold) => (fold.open = true));
await make.click();
let link;
await expect(async () => {
  [link] = (await call(couple, "GET", `/api/suppliers?wedding=${weddingId}`)).links;
  expect(link).toBeTruthy();
}).toPass({ timeout: 30_000 });

const supplier = await window();
await (await supplier.newPage()).goto(`/supplier/${link.token}#k=${link.key}`);
await (await planner.newPage()).goto("/weddings");
await (await venue.newPage()).goto("/library");
await couplePage.goto("/");

console.log(`
Four windows are open: couple (${APP}), planner, venue and supplier.
The venue's link, to open in the couple's window: ${APP}/venue/${venueToken}
Close all four windows, or press Ctrl+C, to stop and throw the data away.
`);

await new Promise((done) => {
  const contexts = [couple, planner, venue, supplier];
  let open = contexts.length;
  for (const context of contexts) context.pages()[0].once("close", () => --open === 0 && done());
});
await browser.close();
process.exit(0);
