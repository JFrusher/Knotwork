/**
 * A fixed-window rate limiter, in memory.
 *
 * This is a public URL that anyone who finds the domain can reach. Without a
 * limit, a signed-in stranger could create weddings, send invites and write
 * documents as fast as the network allows, and every one costs the server.
 * Keyed by account, so two couples behind one office network never share a
 * budget.
 *
 * ponytail: in memory, so the window is per serverless instance rather than
 * global, and a determined attacker gets one window per instance Vercel happens
 * to spin up. That is a genuine ceiling, not a pretence: it turns an
 * unthrottled attack into a slow one. If this ever needs to be exact, move the
 * counter into Postgres — the table and the transaction are the easy part.
 */

interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();

/** Stop the map growing without bound on a long-lived instance. */
function sweep(now: number): void {
  if (windows.size < 5000) return;
  for (const [key, window] of windows) {
    if (window.resetAt <= now) windows.delete(key);
  }
}

export interface Limit {
  /** How many requests are allowed in the window. */
  max: number;
  windowMs: number;
}

/** Creating weddings: rare, and the most expensive thing a stranger can do. */
export const CREATE_LIMIT: Limit = { max: 5, windowMs: 60 * 60 * 1000 };

/** Sending an invite email. Same budget shape as CREATE_LIMIT, named for what it guards: an outbound email send, not "creating unlimited weddings." */
export const INVITE_LIMIT: Limit = { max: 5, windowMs: 60 * 60 * 1000 };

/**
 * Failed unlock attempts. Generous enough never to bite a real typo.
 *
 * Also spent by `POST /api/accounts/invite/[token]` on every accept-invite
 * attempt, success included — there, every attempt counts, not only failures.
 */
export const AUTH_LIMIT: Limit = { max: 20, windowMs: 15 * 60 * 1000 };

/** Ordinary document writes by a signed-in member. */
export const WRITE_LIMIT: Limit = { max: 600, windowMs: 60 * 1000 };

/**
 * Downloading the whole wedding. The largest single response the API serves,
 * so it gets its own ceiling rather than sharing the write budget — but
 * generous enough that a person clicking "download" a few times, or a script
 * taking periodic backups, never notices it.
 */
export const EXPORT_LIMIT: Limit = { max: 20, windowMs: 60 * 60 * 1000 };

/**
 * Publishing the guest link. It republishes itself as seats change, a few
 * seconds after the last edit, so an evening of seating is dozens — not
 * thousands.
 */
export const SHARE_LIMIT: Limit = { max: 300, windowMs: 60 * 60 * 1000 };

/** Guests answering one RSVP link: a whole guest list in a day, a burst on the day invitations go out. */
export const RSVP_LINK_LIMIT: Limit = { max: 3000, windowMs: 60 * 60 * 1000 };

/** Opening an RSVP link's form, per address: every opening of a website reads it too, so as many as `SITE_READ_LIMIT`. */
export const RSVP_READ_LIMIT: Limit = { max: 1200, windowMs: 60 * 60 * 1000 };

/** Per device across every token, so looping random tokens costs the caller, not the database. */
export const RSVP_DEVICE_LIMIT: Limit = { max: 300, windowMs: 60 * 60 * 1000 };

/** Opening a wedding website, per address: the page and its photo are two reads, and a venue's guests share one. */
export const SITE_READ_LIMIT: Limit = { max: 1200, windowMs: 60 * 60 * 1000 };

/** One guest's device on an RSVP link: a few tries and corrections, not a flood. */
export const RSVP_GUEST_LIMIT: Limit = { max: 60, windowMs: 60 * 60 * 1000 };

/** A supplier confirming through their link: they do it once, perhaps again after a change. */
export const CONFIRM_LIMIT: Limit = { max: 20, windowMs: 60 * 60 * 1000 };

/** Saving to a planner's library: a working day's worth, not a flood. */
export const LIBRARY_LIMIT: Limit = { max: 60, windowMs: 60 * 60 * 1000 };

/** Asking the assistant: each one spends the deployment's shared free quota. */
export const ASSISTANT_LIMIT: Limit = { max: 50, windowMs: 24 * 60 * 60 * 1000 };

/** Someone using their own AI key: they pay for it, so no daily cap, only enough to stop the server being used as a relay. */
export const OWN_KEY_LIMIT: Limit = { max: 30, windowMs: 60 * 1000 };

/** A visitor trying Charis on the example wedding, without an account: a taste, by IP. */
export const VISITOR_LIMIT: Limit = { max: 8, windowMs: 24 * 60 * 60 * 1000 };

/** Every visitor together, so strangers can never spend the whole free quota: about 90 answers a day, and accounts need the rest. */
export const VISITORS_LIMIT: Limit = { max: 60, windowMs: 24 * 60 * 60 * 1000 };

/** Whether the window is used up, without counting anything. */
export function spent(key: string, limit: Limit): boolean {
  const found = windows.get(key);
  return found !== undefined && found.resetAt > Date.now() && found.count >= limit.max;
}

export function allow(key: string, limit: Limit): boolean {
  const now = Date.now();
  sweep(now);

  const found = windows.get(key);
  if (!found || found.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + limit.windowMs });
    return true;
  }

  if (found.count >= limit.max) return false;
  found.count += 1;
  return true;
}

/** Pages of quote read from a picture on the shared key, per person or address: its provider allows 100 a day between everyone. */
export const PHOTO_LIMIT: Limit = { max: 5, windowMs: 24 * 60 * 60 * 1000 };

/** Email sent from a connected Gmail or Outlook, per person: a wedding's worth in a day, not a mailing list. */
export const MAIL_LIMIT: Limit = { max: 200, windowMs: 24 * 60 * 60 * 1000 };

/** The public calculators over MCP: anyone, no sign-in, so per address; a chat's worth, not a scraper's. */
export const CALCULATOR_LIMIT: Limit = { max: 60, windowMs: 60 * 1000 };

/** The feedback box, per address: a few thoughts, not a flood. */
export const FEEDBACK_LIMIT: Limit = { max: 5, windowMs: 60 * 60 * 1000 };

/** Looking a venue's postcode up, per address: a few venues and some typos. It is another service's free quota. */
export const POSTCODE_LIMIT: Limit = { max: 30, windowMs: 60 * 60 * 1000 };

/** Visit counts, per address: a long look round by a few people behind one address, not a script. */
export const VISIT_LIMIT: Limit = { max: 300, windowMs: 60 * 60 * 1000 };
