/**
 * Take the secrets out of an error report before it leaves the browser.
 *
 * This is the one piece of the Sentry integration that is not optional, and the
 * reason is specific to this app rather than general caution.
 *
 * A guest link is `/seat/{token}#k={key}`. The fragment holds the key that
 * decrypts the plan, and it is in the fragment precisely because browsers never
 * send fragments to a server — that is the whole design. But `location.href`
 * includes it, and `location.href` is exactly what an error reporter attaches
 * to every event. Reporting an error from a guest page with default settings
 * would hand a third party the ability to decrypt the wedding it was published
 * from, defeating the encryption completely and silently.
 *
 * So every URL leaving here loses its fragment, wherever it appears.
 */
import { WORDS } from "./words";

/** The part after `#`, which is where every key in this app lives. */
export function stripFragment(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : `${url.slice(0, hash)}#redacted`;
}

/** An RSVP token lets its holder send answers, an invite's lets them join, a supplier card's shows their contacts, a quote's lets them accept it and a calendar's lets them read it, so unlike the others they stay out of reports. */
export function redactToken(url: string): string {
  // The separator is `%2F` where the path travels as `?next=`, and `%252F` where that address is sent on again.
  // A planner's file name can be a couple's names.
  const named = url.replace(/((?:planner|wedding)-files(?:\/|%(?:25)*2F))[^?#\s]+/gi, "$1redacted");
  return named.replace(/((?:\/|%(?:25)*2F)(?:rsvp|invite|calendar|quote|suppliers?(?:\/|%(?:25)*2F)card)(?:\/|%(?:25)*2F))[^/?#&]+/gi, "$1redacted");
}

/**
 * A message with everything that could be about a person cut out. Only the
 * words of `WORDS` and short numbers stay, so this needs no list of who is in
 * which wedding, and works the same on a guest's page and on the server.
 */
function sanitise(text: string): string {
  return (
    redactToken(text)
      // A phone number written in groups would otherwise pass as short numbers.
      .replace(/\+?\d(?:[ ().]?\d){8,}/g, "…")
      .replace(/[\p{L}\p{M}\p{N}]+/gu, (chunk) => {
        if (/^\d{1,5}$/.test(chunk) || WORDS.has(chunk.toLowerCase())) return chunk;
        if (/\d/.test(chunk)) return "…";
        // A name in code, such as `weddingId`, is kept word by word.
        return chunk.replace(/\p{Lu}?\p{Ll}+|\p{Lu}+(?!\p{Ll})|[^\p{Lu}\p{Ll}]+/gu, (word) => (WORDS.has(word.toLowerCase()) ? word : "…"));
      })
      .replace(/…(?:[ '’.-]?…)+/g, "…")
  );
}

function sanitiseDeep(value: unknown): unknown {
  if (typeof value === "string") return sanitise(value);
  if (Array.isArray(value)) return value.map(sanitiseDeep);
  // A key can be a name or an address too, in an object filed by one.
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, inner]) => [sanitise(key), sanitiseDeep(inner)]));
  return value;
}

interface Breadcrumb {
  category?: string | undefined;
  message?: string | undefined;
  data?: Record<string, unknown> | undefined;
}

interface ScrubbableEvent {
  message?: string | undefined;
  request?: { url?: string | undefined; headers?: Record<string, string> | undefined } | undefined;
  breadcrumbs?: Breadcrumb[] | undefined;
  extra?: Record<string, unknown> | undefined;
  exception?: { values?: Array<{ type?: string | undefined; value?: string | undefined }> | undefined } | undefined;
  tags?: Record<string, unknown> | undefined;
  contexts?: Record<string, Record<string, unknown> | undefined> | undefined;
}

const URL_KEYS = ["url", "to", "from", "href", "Referer", "referer"];

function scrubRecord(record: Record<string, unknown>): void {
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (typeof value === "string" && URL_KEYS.includes(key)) {
      record[key] = redactToken(stripFragment(value));
    }
  }
}

/**
 * Mutates and returns the event, which is the shape Sentry's `beforeSend`
 * expects — returning null would drop the report entirely, and an error worth
 * reporting is still worth reporting once its secrets are gone.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  if (event.request?.url) event.request.url = redactToken(stripFragment(event.request.url));

  // Navigation breadcrumbs carry the previous and next URL, and a guest
  // arriving on a link is precisely a navigation.
  for (const crumb of event.breadcrumbs ?? []) {
    if (crumb.data) {
      scrubRecord(crumb.data);
      // What the server asked the database for, which can be an email address.
      delete crumb.data["http.query"];
    }
    // A click is recorded as the element's selector, labels and all, and a
    // label is often "Remove Alex". Which element it was is enough.
    if (crumb.category?.startsWith("ui.") && crumb.message) crumb.message = crumb.message.replace(/\[[\s\S]*\]/, "[…]");
  }

  // `reportProblem` sends fixed words, which the SDK repeats as an exception
  // with no type, and Sentry then titles the report "<anonymous>".
  if (event.tags?.["problem"] !== undefined) delete event.exception;
  else if (event.message) event.message = sanitise(event.message);

  for (const error of event.exception?.values ?? []) {
    if (error.value) error.value = sanitise(error.value);
  }

  if (event.extra) {
    scrubRecord(event.extra);
    // A thrown object that is not an Error, such as a database's, written out whole.
    if ("__serialized__" in event.extra) event.extra["__serialized__"] = sanitiseDeep(event.extra["__serialized__"]);
  }

  const path = event.contexts?.["nextjs"]?.["request_path"];
  if (typeof path === "string") event.contexts!["nextjs"]!["request_path"] = redactToken(stripFragment(path));

  // The Referer can carry a fragment when a page links to itself, and costs
  // nothing to remove.
  if (event.request?.headers) scrubRecord(event.request.headers);

  return event;
}

interface ScrubbableReplayEvent extends ScrubbableEvent {
  urls?: string[] | undefined;
  initialUrl?: string | undefined;
}

/**
 * Strips `#k=` fragments and tokens from `replay_event` items before they
 * leave the browser (`beforeSend` does not run on replay events).
 */
export function scrubReplayEvent<T extends ScrubbableReplayEvent>(event: T): T {
  scrubEvent(event);
  if (Array.isArray(event.urls)) {
    event.urls = event.urls.map((url) => (typeof url === "string" ? redactToken(stripFragment(url)) : url));
  }
  if (typeof event.initialUrl === "string") {
    event.initialUrl = redactToken(stripFragment(event.initialUrl));
  }
  return event;
}

interface ScrubbableRecordingPayload {
  category?: string | undefined;
  message?: string | undefined;
  description?: string | undefined;
  data?: Record<string, unknown> | undefined;
}

interface ScrubbableRecordingEvent {
  data?: {
    tag?: string | undefined;
    payload?: unknown;
  } | undefined;
}

/**
 * Strips `#k=` fragments, tokens, UI labels, and console breadcrumbs from
 * Session Replay recording events before they are added to the replay buffer.
 */
export function scrubReplayRecordingEvent<T extends ScrubbableRecordingEvent>(event: T): T | null {
  const tag = event.data?.tag;
  const rawPayload = event.data?.payload;
  if (!rawPayload || typeof rawPayload !== "object") return event;
  const payload = rawPayload as ScrubbableRecordingPayload;

  if (tag === "breadcrumb") {
    if (payload.category === "console") return null;
    if (payload.data) {
      scrubRecord(payload.data);
      delete payload.data["http.query"];
    }
    if (payload.category?.startsWith("ui.") && typeof payload.message === "string") {
      payload.message = payload.message.replace(/\[[\s\S]*\]/, "[…]");
    }
  } else if (tag === "performanceSpan") {
    if (typeof payload.description === "string") {
      payload.description = redactToken(stripFragment(payload.description));
    }
    if (payload.data) scrubRecord(payload.data);
  }

  return event;
}
