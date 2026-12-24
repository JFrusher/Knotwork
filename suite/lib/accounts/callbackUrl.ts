/** `/auth/callback`, carrying where the person was going. */
export function callbackUrl(next: string | null): string {
  const callback = new URL("/auth/callback", window.location.origin);
  if (next) callback.searchParams.set("next", next);
  return callback.toString();
}
