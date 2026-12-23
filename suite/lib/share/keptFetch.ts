const KEPT = "knotwork.kept:";

/**
 * A guest's sealed page, kept in their browser each time it is read, so it
 * opens with no signal at the venue. What is kept is as sealed as what the
 * server holds: without the key in the link it cannot be read. A link taken
 * down removes the copy the next time it is opened with signal.
 */
export async function keptFetch(url: string): Promise<Response> {
  const at = KEPT + url;
  const held = () => stored(() => localStorage.getItem(at));
  try {
    const response = await fetch(url);
    if (response.ok) {
      const body = await response.clone().text();
      stored(() => localStorage.setItem(at, body));
    } else if (response.status === 404) forgetKept(url);
    // Busy or broken is not taken down: a venue's one Wi-Fi can be rate limited.
    else if (response.status === 429 || response.status >= 500) {
      const copy = held();
      if (copy) return new Response(copy);
    }
    return response;
  } catch (cause) {
    const copy = held();
    if (!copy) throw cause;
    return new Response(copy);
  }
}

/** Drops every copy whose address starts so: a page taken down takes its parts with it. */
export function forgetKept(start: string): void {
  stored(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(KEPT + start)) localStorage.removeItem(key);
  });
}

/** Private browsing, or storage full: the page still opens while there is signal. */
function stored<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}
