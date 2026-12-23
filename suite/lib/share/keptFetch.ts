/**
 * A guest's sealed page, kept in their browser each time it is read, so it
 * opens with no signal at the venue. What is kept is as sealed as what the
 * server holds: without the key in the link it cannot be read. A link taken
 * down removes the copy the next time it is opened with signal.
 */
export async function keptFetch(url: string): Promise<Response> {
  const at = `knotwork.kept:${url}`;
  let response: Response;
  try {
    response = await fetch(url);
  } catch (cause) {
    const held = stored(() => localStorage.getItem(at));
    if (!held) throw cause;
    return new Response(held);
  }
  if (response.ok) {
    const body = await response.clone().text();
    stored(() => localStorage.setItem(at, body));
  } else if (response.status === 404) stored(() => localStorage.removeItem(at));
  return response;
}

/** Private browsing, or storage full: the page still opens while there is signal. */
function stored<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}
