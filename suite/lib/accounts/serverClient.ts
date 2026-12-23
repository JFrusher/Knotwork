import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { accountsConfigured, env } from "@/lib/env";

/**
 * A Supabase client carrying the calling request's own session, for use in
 * Route Handlers and Server Components. Returns null when accounts aren't
 * configured on this deployment — every caller must handle that the same way:
 * the feature is simply unavailable, not an error.
 *
 * A page (a Server Component) passes `inPage`: Next refuses a cookie written
 * while a page renders, and Supabase writes from a callback nothing awaits, so
 * the refusal was an unhandled rejection. The next API call writes them.
 */
export async function serverClient({ inPage = false } = {}): Promise<SupabaseClient | null> {
  if (!accountsConfigured()) return null;
  const { SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = env();
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL as string, NEXT_PUBLIC_SUPABASE_ANON_KEY as string, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        if (inPage) return;
        for (const { name, value, options } of toSet) {
          cookieStore.set(name, value, options);
        }
      },
    },
  });
}

/** The signed-in user for this request, or null if there isn't one. */
export async function currentUser(where?: { inPage: boolean }): Promise<{ id: string; email: string | null } | null> {
  const client = await serverClient(where);
  if (!client) return null;
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  // Null for an account made without signing up, until an email is added to it.
  return { id: data.user.id, email: data.user.email || null };
}

/**
 * The signed-in user, proven from the session token's signature alone — no
 * round trip to Auth. For the hot document routes only: a session revoked
 * elsewhere still passes here until its token expires (at most an hour),
 * whereas `currentUser` asks Auth and so sees a revoke at once. Anything that
 * changes accounts, membership or mail keeps `currentUser`. The database
 * checks the same token again on every query.
 */
export async function verifiedUser(): Promise<{ id: string; email: string | null } | null> {
  const client = await serverClient();
  if (!client) return null;
  const { data } = await client.auth.getClaims();
  // An anon-key token verifies too but has no `sub`: that is not a signed-in user.
  if (!data?.claims.sub) return null;
  return { id: data.claims.sub, email: (data.claims.email as string | undefined) || null };
}
