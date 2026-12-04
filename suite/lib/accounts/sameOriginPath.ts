/**
 * A same-site path, or the app itself (`/`) if `next` isn't one.
 *
 * Parse first, then compare the resolved origin — not a prefix check on the
 * raw string. A prefix regex like `/^\/(?!\/)/` looks like it blocks
 * `//evil.com` but not `/\evil.com`: `new URL()` normalises a backslash to a
 * forward slash for http/https before parsing, so that string resolves to
 * `https://evil.com/` regardless of what the raw text started with. Letting
 * the URL parser do the normalising, then checking *its* output, is the only
 * way `next` can't be turned into an open redirect through a variant a regex
 * didn't anticipate.
 */
export function sameOriginPath(next: string | null, origin: string): string {
  if (!next) return "/";
  try {
    const resolved = new URL(next, origin);
    // A path starting `//` is same-origin here but names another host once used as a URL.
    return resolved.origin === origin && !resolved.pathname.startsWith("//")
      ? `${resolved.pathname}${resolved.search}${resolved.hash}`
      : "/";
  } catch {
    return "/";
  }
}
