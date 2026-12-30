/** Where the site lives now, and the addresses it was served from before. */
export const NEW_ORIGIN = "https://knotwork.frusher.co.uk";
export const OLD_HOSTS = ["knotwork-suite.vercel.app", "trousseau-suite.vercel.app"];

const NEW_HOST = new URL(NEW_ORIGIN).host;

/** Origin to put in links meant for someone else; never hand out an old host. */
export function liveOrigin(): string {
  if (typeof window === "undefined") return NEW_ORIGIN;
  return OLD_HOSTS.includes(window.location.hostname) ? NEW_ORIGIN : window.location.origin;
}

/** Hostname (and port, if any) for printed lines and share cards; never an old host. */
export function liveHost(): string {
  if (typeof window === "undefined") return NEW_HOST;
  return OLD_HOSTS.includes(window.location.hostname) ? NEW_HOST : window.location.host;
}
