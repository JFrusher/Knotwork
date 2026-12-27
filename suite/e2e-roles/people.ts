import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

/*
 * Real accounts on the local database, each in a browser context of its own.
 * `person()` signs someone up and hands back their window; `couple()` also gives
 * them the example wedding, marked as a real one.
 */

const APP = "http://localhost:3200";
const PASSWORD = "roles-local-only";

export interface Person {
  context: BrowserContext;
  email: string;
  /** An API call as this person. Throws unless it succeeds. */
  call: <T = any>(method: string, path: string, data?: unknown, headers?: Record<string, string>) => Promise<T>;
}

export interface Couple extends Person {
  weddingId: string;
}

export function exampleWedding(): Record<string, any> {
  const document = JSON.parse(readFileSync(join(__dirname, "../public/fixtures/example-wedding.knotwork.json"), "utf8"));
  delete document.exampleWedding;
  return document;
}

export const test = base.extend<{ person: (role: string) => Promise<Person>; couple: () => Promise<Couple>; anyone: () => Promise<BrowserContext> }>({
  /** Somebody with no account: a guest, or a supplier with only their link. */
  anyone: async ({ browser }, use) => {
    const made: BrowserContext[] = [];
    await use(async () => {
      const context = await browser.newContext({ baseURL: APP });
      made.push(context);
      return context;
    });
    await Promise.all(made.map((context) => context.close()));
  },
  person: async ({ anyone }, use) => {
    const local = JSON.parse(readFileSync(join(__dirname, "../.roles/env.json"), "utf8"));
    const admin = createClient(local.url, local.serviceKey, { auth: { persistSession: false } });
    await use(async (role) => {
      const email = `${role}-${crypto.randomUUID()}@roles.test`;
      const made = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
      if (made.error) throw made.error;
      const jar = new Map<string, string>();
      const client = createServerClient(local.url, local.anonKey, {
        cookies: {
          getAll: () => [...jar].map(([name, value]) => ({ name, value })),
          setAll: (toSet) => toSet.forEach(({ name, value }) => jar.set(name, value)),
        },
      });
      const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
      if (signIn.error) throw signIn.error;
      const context = await anyone();
      await context.addCookies([...jar].map(([name, value]) => ({ name, value, url: APP })));
      const call: Person["call"] = async (method, path, data, headers) => {
        const response = await context.request.fetch(path, { method, data, headers });
        if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
        return response.json();
      };
      return { context, email, call };
    });
  },
  couple: async ({ person }, use) => {
    await use(async () => {
      const someone = await person("couple");
      // First sign-in starts their wedding.
      await someone.context.request.get("/auth/callback");
      const [{ weddingId }] = (await someone.call("GET", "/api/accounts/weddings")).weddings;
      await someone.call("PUT", `/api/documents?wedding=${weddingId}`, { document: exampleWedding(), expectedVersion: 0 });
      return { ...someone, weddingId };
    });
  },
});

/** Where a promise's screenshot goes: with the test's own output, or together in PROOF_DIR to be looked through. */
export const proofPath = (id: string) => join(process.env.PROOF_DIR ?? base.info().outputDir, `${id}.png`);

export const shot = (page: Page, id: string, options?: { fullPage: boolean }) => page.screenshot({ path: proofPath(id), ...options });

export { expect };
