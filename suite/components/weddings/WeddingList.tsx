import type { WeddingListingWithState as WeddingListing } from "@/lib/accounts/handlers";
import { daysUntil, longDate, savedStamp, todayIso } from "@/lib/dates";
import { useWords } from "@/lib/words/useWords";
import { cashIn } from "@/lib/money/pounds";
import { NEARNESS, nearness } from "@/lib/planner/couples";
import { Reach } from "./Reach";

/**
 * The order a planner works through them: soonest to come first, then undated,
 * then those already married, latest first.
 */
function soonestFirst(weddings: WeddingListing[]) {
  const today = todayIso();
  const group = (w: WeddingListing) => (w.date === "" ? 1 : w.date < today ? 2 : 0);
  return [...weddings].sort((a, b) => group(a) - group(b) || (group(a) === 2 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
}

export function daysToGo(iso: string): string {
  if (!iso) return "";
  const days = daysUntil(iso, todayIso());
  if (days < 0) return "Been and gone";
  if (days === 0) return "Today";
  return days === 1 ? "Tomorrow" : `${days} days to go`;
}

/**
 * A planner's clients, soonest first, each with how it stands: the next thing
 * to do, what is still to pay, and when it was last saved.
 */
export function WeddingList({
  weddings,
  open,
  onLeave,
  onDetails,
  onEmail,
  contacts,
}: {
  weddings: WeddingListing[];
  open: string | null;
  onLeave?: (wedding: WeddingListing) => void;
  /** Open the planner's own record of a client. */
  onDetails?: (wedding: WeddingListing) => void;
  /** Start an email to the couple of a wedding the account plans. */
  onEmail?: (wedding: WeddingListing) => void;
  /** How to reach each client, from the planner's records. */
  contacts?: Map<string, string>;
}) {
  const words = useWords();
  return (
    <ul className="divide-y divide-charcoal/10 rounded-lg border border-charcoal/10">
      {soonestFirst(weddings).map((wedding) => (
        <li key={wedding.weddingId} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-48 flex-1">
            <p className="text-charcoal">
              {nearness(wedding.date, todayIso()) ? <span aria-hidden className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${NEARNESS[nearness(wedding.date, todayIso())!]}`} /> : null}
              {wedding.names || "A wedding with no names yet"}
            </p>
            <p className="text-sm text-slate">
              {[
                longDate(wedding.date, words),
                daysToGo(wedding.date),
                wedding.role !== "partner" ? "Client" : "Yours",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className={`mt-1 text-sm ${wedding.state.blocking > 0 ? "text-danger" : "text-charcoal"}`}>
              {wedding.state.next === null
                ? "Nothing left that spans the tools."
                : `Next: ${wedding.state.next}${wedding.state.left > 1 ? ` (and ${wedding.state.left - 1} more)` : ""}`}
            </p>
            <p className="text-xs text-slate">
              {[
                wedding.state.owed > 0 ? `${cashIn(wedding.state)(wedding.state.owed)} still to pay` : "",
                wedding.savedAt
                  ? `Last saved ${savedStamp(wedding.savedAt, words)}`
                  : "Nothing saved yet",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <Reach contact={contacts?.get(wedding.weddingId) ?? ""} name={wedding.names || "this couple"} />
          {onDetails && wedding.role === "planner" ? (
            <button
              type="button"
              onClick={() => onDetails(wedding)}
              className="rounded border border-charcoal/15 px-3 py-1.5 text-sm text-charcoal transition hover:border-gold"
            >
              Client record
            </button>
          ) : null}
          {onEmail && wedding.role !== "partner" ? (
            <button
              type="button"
              onClick={() => onEmail(wedding)}
              className="rounded border border-charcoal/15 px-3 py-1.5 text-sm text-charcoal transition hover:border-gold"
            >
              Email the couple
            </button>
          ) : null}
          {wedding.weddingId === open ? (
            <span className="text-sm text-slate">Open here</span>
          ) : (
            <span className="flex items-center gap-2">
              {/* A full load, never a client-side one — see `/open`. */}
              <a
                href={`/open/${wedding.weddingId}`}
                className="rounded border border-charcoal/15 px-3 py-1.5 text-sm text-charcoal transition hover:border-gold"
              >
                Open
              </a>
              {onLeave ? (
                <button
                  type="button"
                  onClick={() => onLeave(wedding)}
                  className="rounded border border-charcoal/15 px-3 py-1.5 text-sm text-slate transition hover:border-danger hover:text-danger"
                >
                  Leave
                </button>
              ) : null}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
