"use client";

// A guest reads the page in their own browser's English.
import { say, wordsOf } from "@/lib/words/words";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { importShareKey, unseal } from "@/lib/share/crypto";
import { keptFetch } from "@/lib/share/keptFetch";
import { keepForOffline } from "@/lib/offline";
import { isEveryone } from "@/lib/ceremony/guestCopy";
import { findSeat, type ShareSnapshot, type SharedGuest, type SharedPart } from "@/lib/share/snapshot";
import { GuestRoom } from "./GuestRoom";
import { EYEBROW } from "@/components/ui/eyebrow";
import { reportError, reportProblem } from "@/lib/sentry/report";

/**
 * The guest-facing page.
 *
 * The key is in the URL fragment, which the browser never sends to a server, so
 * the host holding the ciphertext cannot read what it is serving. Everything
 * here happens after that: fetch the bytes, decrypt them locally, answer one
 * question.
 */
export function FindMySeat({ token }: { token: string }) {
  const [key, setKey] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    // `location.hash` is the only place this key ever exists.
    const held = new URLSearchParams(window.location.hash.slice(1)).get("k");
    setKey(held);
    setMissing(!held);
  }, []);

  if (missing) return <NotThisLink>This link is missing the part after the # that unlocks it. Copy the whole link.</NotThisLink>;
  return key ? <SeatFinder token={token} linkKey={key} /> : <Opening />;
}

const NotThisLink = ({ children }: { children: string }) => (
  <main className="mx-auto max-w-md px-4 py-24 text-center">
    <h1 className="mb-3 text-2xl">Not this link</h1>
    <p className="text-slate">{children}</p>
  </main>
);

const Opening = () => (
  <main className="mx-auto max-w-md px-4 py-24 text-center">
    <p className="text-slate">Opening…</p>
  </main>
);

/**
 * The search itself: a seat link's own page, or `embedded` as a section of the
 * couple's website, which brings its own heading and names them already.
 */
export function SeatFinder({ token, linkKey, embedded = false }: { token: string; linkKey: string; embedded?: boolean }) {
  const [snapshot, setSnapshot] = useState<ShareSnapshot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;

    void (async () => {
      try {
        const response = await keptFetch(`/api/share/${token}`);
        if (!response.ok) {
          reportProblem(`seat link not live: ${response.status}`);
          setProblem(embedded ? "The seat finder is not available just now. Ask the couple where you are sitting." : "This link is not live. Ask the couple for a new one.");
          return;
        }
        const sealed = (await response.json()) as { ciphertext: string; iv: string };
        const opened = (await unseal(await importShareKey(linkKey), sealed)) as ShareSnapshot;
        if (live) setSnapshot(opened);
        // On the website, the website keeps itself.
        if (!embedded) void keepForOffline("/seat/");
      } catch (cause) {
        reportError(cause, "opening a seat link");
        if (live) setProblem("This link could not be opened. Copy the whole link and try again.");
      }
    })();

    return () => {
      live = false;
    };
  }, [token, linkKey, embedded]);

  if (problem) return embedded ? <p role="alert" className="text-center text-slate">{problem}</p> : <NotThisLink>{problem}</NotThisLink>;
  if (!snapshot) return embedded ? <p className="text-center text-slate">Opening…</p> : <Opening />;
  return <SeatSearch snapshot={snapshot} embedded={embedded} />;
}

/** The search over an opened seat plan. */
export function SeatSearch({ snapshot, embedded = false }: { snapshot: ShareSnapshot; embedded?: boolean }) {
  const [query, setQuery] = useState("");
  const matches = useMemo(() => findSeat(snapshot, query), [snapshot, query]);

  const Frame = embedded ? "div" : "main";
  return (
    <Frame className={embedded ? "guest text-left font-body" : "guest mx-auto max-w-2xl px-4 py-12 sm:py-20"}>
      {embedded ? null : (
        <header className="mb-8 text-center">
          <h1 className="font-display text-3xl text-charcoal sm:text-4xl">
            {snapshot.coupleNames || "The wedding"}
          </h1>
          <p className="mt-2 text-slate">
            {[snapshot.venueName, formatDate(snapshot.date)].filter(Boolean).join(" · ")}
          </p>
        </header>
      )}

      <label className="mx-auto flex max-w-sm items-center gap-2 rounded border border-charcoal/55 bg-parchment px-3 py-2.5">
        <Search size={17} className="shrink-0 text-slate" />
        <input
          // On the website it is one section among many, and must not pull the page down to itself.
          autoFocus={!embedded}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Your name"
          className="min-w-0 flex-1 bg-transparent"
          aria-label="Your name"
        />
      </label>

      <div aria-live="polite" className="mx-auto mt-6 max-w-sm">
        {query.trim().length < 2 ? (
          <p className="text-center text-sm text-slate">
            Type a couple of letters of your name.
          </p>
        ) : matches.length === 0 ? (
          <p className="text-center text-sm text-slate">
            Nothing under that name. Try your surname, or the name on the invitation.
          </p>
        ) : (
          <ul className="space-y-2">
            {matches.map((guest) => (
              <Match key={`${guest.name}-${guest.table}`} guest={guest} />
            ))}
          </ul>
        )}
      </div>

      {snapshot.tables ? <GuestRoom snapshot={snapshot} highlight={matches[0] ?? null} heading={embedded ? "h3" : "h2"} sitting={snapshot.sittings ? "First sitting" : undefined} /> : null}
      {snapshot.sittings?.map((sitting, i) => (
        <GuestRoom
          key={i}
          snapshot={sitting}
          highlight={matches[0] ? { ...matches[0], table: null, tableId: null, seat: null, ...matches[0].at?.[i] } : null}
          heading={embedded ? "h3" : "h2"}
          sitting={sitting.name}
        />
      ))}

      {/* Absent from a link published before it could carry one. */}
      {snapshot.ceremony ? <OrderOfService parts={snapshot.ceremony} embedded={embedded} /> : null}

      <footer className={`${embedded ? "mt-8" : "mt-16"} text-center text-xs text-slate`}>
        {embedded ? "The seat finder" : "This page"} holds names and table numbers{snapshot.ceremony ? say(" and the order of service", wordsOf({ words: null })) : ""}, and nothing else. It was
        published {formatDate(snapshot.publishedAt.slice(0, 10))}.
      </footer>
    </Frame>
  );
}

function Match({ guest }: { guest: SharedGuest }) {
  return (
    <li className="rounded border border-charcoal/10 bg-stone/60 px-4 py-3 text-center">
      <span className="block text-lg text-charcoal">{guest.name}</span>
      {guest.table ? (
        <>
          <span className="mt-1 block text-2xl text-charcoal tabular-nums">{guest.table}</span>
          {guest.seat !== null ? (
            <span className="block text-sm text-slate">Seat {guest.seat}</span>
          ) : null}
        </>
      ) : guest.also ? null : (
        <span className="mt-1 block text-sm text-slate">
          No table yet — do ask on the day.
        </span>
      )}
      {typeof guest.also === "string" ? <span className="mt-1 block text-sm text-charcoal">{guest.also}</span> : null}
    </li>
  );
}

/** The order of service, as the guests' booklet prints it, for a guest following along on their phone. */
function OrderOfService({ parts, embedded }: { parts: SharedPart[]; embedded: boolean }) {
  const Heading = embedded ? "h3" : "h2";
  const Title = embedded ? "h4" : "h3";
  return (
    <section aria-labelledby="order-of-service" className="mt-14 text-center">
      <Heading id="order-of-service" className={`mb-6 text-slate ${EYEBROW}`}>
        The ceremony
      </Heading>
      <ol className="space-y-6">
        {parts.map((part, index) => (
          <li key={index}>
            {part.title && <Title className="font-display text-xl text-charcoal">{part.title}</Title>}
            {[part.author, part.note, part.people.join(" and "), ...part.music, ...part.lines].filter(Boolean).map((line, n) => (
              <p key={n} className="text-sm text-slate">
                {line}
              </p>
            ))}
            {part.passages.map((passage, n) => (
              <div key={n} className={`mt-2 whitespace-pre-line text-charcoal ${passage.layout === "poem" ? "" : "text-left"}`}>
                {passage.layout === "responses"
                  ? passage.text.split("\n").map((line, l) => (
                      <p key={l} className={isEveryone(line) ? "font-semibold" : ""}>
                        {line}
                      </p>
                    ))
                  : passage.text}
              </div>
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}

function formatDate(iso: string): string {
  if (!iso) return "";
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}
