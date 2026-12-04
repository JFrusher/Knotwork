import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The person a connected app acts for, from its bearer token, or null.
 *
 * Supabase checks the token is real and its sign-in not revoked. Then it must
 * carry the `connected_app` role our access-token hook gives every app token
 * (20261204000003_connected_apps.sql): a person's own sign-in is refused here,
 * and so is every app token if the hook is ever switched off, rather than
 * the app quietly getting a person's full reach into the database.
 */
export async function appUser(admin: SupabaseClient, authorization: string | null): Promise<string | null> {
  const token = authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return isAppToken(token) ? data.user.id : null;
}

/** Only after Supabase has verified the token: its claims, unverified, say what it is. */
export function isAppToken(token: string): boolean {
  const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString() || "{}") as Record<string, unknown>;
  return claims["role"] === "connected_app" && typeof claims["client_id"] === "string";
}
