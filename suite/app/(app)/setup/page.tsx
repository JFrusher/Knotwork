"use client";

import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ClipboardPaste, FileUp, Link2 } from "lucide-react";
import { browserClient } from "@/lib/accounts/browserClient";
import { eventChange } from "@/lib/model/useSuite";
import { readGuests } from "@/lib/model/slices";
import type { Guest } from "@/lib/model/types";
import { pastedHints, startingRoom, SEATS, tablesFor, withPasted, type StartingTable } from "@/lib/setup/draft";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { fingerprintParts, isExampleWedding, mergeCloudDocument } from "@/lib/documents/mergeCloudDocument";
import { reportError } from "@/lib/sentry/report";
import { startYourOwnWedding } from "@/lib/tour/exampleWedding";
import { Button, SelectField, TextField } from "@/components/ui/controls";
import { wordsOf, type Words } from "@/lib/words/words";
import { useGuestImport, type ImportTarget } from "@/components/shell/guestImportPanel";
import { WeddingPeople } from "@/components/shell/WeddingPeople";
import { RsvpButton, RsvpSetup } from "@/components/guests/RsvpSetup";
import { EYEBROW } from "@/components/ui/eyebrow";

const STEPS = [
  { id: "you", title: "The two of you" },
  { id: "guests", title: "Your guests" },
  { id: "room", title: "The room" },
  { id: "together", title: "Planning together" },
] as const;
type Step = (typeof STEPS)[number]["id"];

interface Draft {
  partners: [string, string];
  date: string;
  venue: string;
  words: Words;
  guests: Record<string, Guest>;
  seating: Record<string, unknown>;
}

/**
 * Setting the wedding up, in the order a couple would: who, then who is
 * coming, then where they sit, then who else plans it.
 *
 * Nothing is written until the room step: the first three are a draft,
 * committed as one change — one undo step, one push. The last step can leave
 * the page to sign in, so it comes after the commit, never before.
 */
export default function SetupPage() {
  const status = useKnotworkStore((s) => s.status);
  if (status !== "ready") return <div className="mx-auto mt-16 h-40 max-w-xl animate-pulse rounded-lg bg-stone" />;
  return <FromExample />;
}

/** Setup over the example would file its invented guests under the couple's names, so it asks first. */
function FromExample() {
  const [kept, setKept] = useState(() => !isExampleWedding(useKnotworkStore.getState().raw));
  const [problem, setProblem] = useState<string | null>(null);
  if (kept) return <Setup />;
  return (
    <div className="mx-auto max-w-xl px-6 py-12 sm:py-16">
      <h1 className="font-display text-3xl text-charcoal">You are looking at the example wedding</h1>
      <p className="mt-3 text-sm text-slate">Start your own from empty, and the example is kept in Settings. Or keep its invented guests and tables to build on.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          onClick={() =>
            void startYourOwnWedding().then(
              () => setKept(true),
              (cause) => {
                reportError(cause, "replacing the example wedding");
                setProblem(`The example could not be kept, so it is still here. ${cause instanceof Error ? cause.message : ""}`.trim());
              },
            )
          }
        >
          Start empty
        </Button>
        <Button onClick={() => setKept(true)}>Keep the example guests</Button>
      </div>
      {problem ? (
        <p role="alert" className="mt-4 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

interface Held {
  weddingId: string | null;
  /** The wedding as it was when the draft began, so saving adds only what was changed here. */
  base: Record<string, unknown>;
  start: Draft;
  draft: Draft;
  step: Step;
  replyLink: boolean;
}

// Unsaved entries outlive the page, so tapping away and back loses nothing. A reload still asks first.
let held: Held | null = null;

function begin(): Held {
  const { doc, raw, weddingId } = useKnotworkStore.getState();
  // One begun before the account had answered is for the same wedding: it is saved as changes onto it.
  if (held && (held.weddingId === weddingId || held.weddingId === null)) return held;
  const seating = raw["seating"];
  // From the wedding as it is: running setup again adds to it.
  const start: Draft = {
    partners: doc.event.partners,
    date: doc.event.date,
    venue: doc.event.venueName,
    words: wordsOf(doc.event),
    guests: readGuests(doc),
    seating: typeof seating === "object" && seating !== null ? (seating as Record<string, unknown>) : {},
  };
  return { weddingId, base: raw, start, draft: start, step: "you", replyLink: false };
}

function Setup() {
  const [from, setFrom] = useState(begin);
  const [draft, setDraft] = useState<Draft>(from.draft);
  const raw = useKnotworkStore((s) => s.raw);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [step, setStep] = useState<Step>(from.step);
  // Asked for on the guests step, opened once the draft is saved: the link is made from the saved guest list.
  const [replyLink, setReplyLink] = useState(from.replyLink);
  const at = STEPS.findIndex((s) => s.id === step);
  const next = () => setStep(STEPS[at + 1]!.id);
  // Until something is entered the form follows the wedding: the account's copy can arrive after the page.
  if (draft === from.start && raw !== from.base) {
    const fresh = begin();
    setFrom(fresh);
    setDraft(fresh.draft);
  }
  // The draft is written only at the room step: until then a reload or a
  // closed tab loses it, so the browser asks first.
  const unsaved = step !== "together" && draft !== from.start;
  useWarnBeforeLeaving(unsaved);
  useEffect(() => {
    // Pinned to the first account wedding it sees, so it is never offered to another.
    held = unsaved ? { ...from, weddingId: from.weddingId ?? weddingId, draft, step, replyLink } : null;
  }, [from, weddingId, draft, step, replyLink, unsaved]);

  return (
    <div className="mx-auto max-w-xl px-6 py-12 sm:py-16">
      <p className={`text-slate ${EYEBROW}`}>Setting up</p>
      <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.id} aria-current={s.id === step ? "step" : undefined} className={i === at ? "text-charcoal" : "text-slate"}>
            {i + 1}. {s.title}
          </li>
        ))}
      </ol>
      <h1 className="mt-6 font-display text-3xl text-charcoal">{STEPS[at]!.title}</h1>

      <div className="mt-6">
        {step === "you" ? <You draft={draft} setDraft={setDraft} onNext={next} /> : null}
        {step === "guests" ? <Guests draft={draft} setDraft={setDraft} onNext={next} replyLink={replyLink} setReplyLink={setReplyLink} /> : null}
        {step === "room" ? <Room draft={draft} base={from.base} start={from.start} onDone={next} /> : null}
        {step === "together" ? <Together replyLink={replyLink} /> : null}
      </div>
    </div>
  );
}

interface StepProps {
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  onNext: () => void;
}

function You({ draft, setDraft, onNext }: StepProps) {
  const [a, b] = draft.partners;
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onNext();
      }}
    >
      <p className="text-sm text-slate">Every side of the family and every group shot is named after you.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="One of you" value={a} placeholder="Alex" onChange={(name) => setDraft((d) => ({ ...d, partners: [name, b] }))} />
        <TextField label="The other" value={b} placeholder="Sam" onChange={(name) => setDraft((d) => ({ ...d, partners: [a, name] }))} />
        <TextField label="Date" type="date" value={draft.date} onChange={(date) => setDraft((d) => ({ ...d, date }))} />
        <TextField label="Venue" value={draft.venue} placeholder="The barn" onChange={(venue) => setDraft((d) => ({ ...d, venue }))} />
        <SelectField<Words>
          label="Words"
          value={draft.words}
          onChange={(words) => setDraft((d) => ({ ...d, words }))}
          options={[
            { value: "uk", label: "UK: order of service, colour" },
            { value: "us", label: "US: program, color" },
          ]}
        />
      </div>
      <p className="text-sm text-slate">Any of these can wait — they are all in Settings later.</p>
      <Button tone="primary" icon={ArrowRight} onClick={onNext}>
        Next
      </Button>
    </form>
  );
}

function Guests({ draft, setDraft, onNext, replyLink, setReplyLink }: StepProps & { replyLink: boolean; setReplyLink: (on: boolean) => void }) {
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [hints, setHints] = useState<ReturnType<typeof pastedHints> | null>(null);
  const showImport = useGuestImport((s) => s.showInto);
  const count = Object.keys(draft.guests).length;
  // Read at the moment the importer asks, so it always sees the draft as it is.
  const current = useRef(draft);
  current.current = draft;

  const intoDraft: ImportTarget = {
    read: () => ({
      event: { ...useKnotworkStore.getState().doc.event, partners: current.current.partners },
      guests: current.current.guests,
      seating: current.current.seating,
    }),
    commit: ({ guests, seating }) =>
      setDraft((d) => ({ ...d, guests: guests as Record<string, Guest>, seating: seating ?? d.seating })),
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate">
        {count > 0
          ? `${count} ${count === 1 ? "guest" : "guests"} so far.`
          : "A list from wherever the replies arrive — Bridebook, Hitched, a spreadsheet — or just names."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button icon={FileUp} onClick={() => showImport(intoDraft)}>
          Import a file
        </Button>
        <Button icon={ClipboardPaste} onClick={() => setPasting(true)}>
          Paste names
        </Button>
        <Button icon={Link2} onClick={() => setReplyLink(!replyLink)}>
          {replyLink ? "Not a reply link yet" : "Ask guests to reply"}
        </Button>
      </div>
      {replyLink ? (
        <p role="status" className="text-sm text-slate">
          Good. Your reply link opens right after you save, so guests can find their name and answer from their phone. No email needed.
        </p>
      ) : null}
      {pasting ? (
        <div className="space-y-2">
          <label className="block text-sm text-slate" htmlFor="pasted-names">
            One name per line
          </label>
          <textarea
            id="pasted-names"
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={8}
            className="w-full rounded border border-charcoal/15 bg-parchment p-2 text-sm text-charcoal"
          />
          <Button
            disabled={!text.trim()}
            onClick={() => {
              setDraft((d) => ({ ...d, guests: withPasted(text, d.guests, d.seating) as Record<string, Guest> }));
              setHints(pastedHints(text));
              setText("");
              setPasting(false);
            }}
          >
            Add them
          </Button>
        </div>
      ) : null}
      {hints ? <PasteHints {...hints} /> : null}
      <Button tone="primary" icon={ArrowRight} onClick={onNext}>
        {count > 0 ? "Next" : "Later — next"}
      </Button>
    </div>
  );
}

/** Worth a look after a paste; everything went in as typed. Fix them in Guests. */
function PasteHints({ repeated, several }: { repeated: string[]; several: string[] }) {
  if (repeated.length === 0 && several.length === 0) return null;
  const quoted = (names: string[]) => names.map((name) => `“${name}”`).join(" ");
  return (
    <div role="status" className="space-y-1 rounded border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-charcoal">
      {repeated.length > 0 ? <p>On the list more than once: {quoted(repeated)}.</p> : null}
      {several.length > 0 ? (
        <p>One guest and one seat each, though they may be more than one person: {quoted(several)}.</p>
      ) : null}
      <p className="text-slate">All added as typed. Change them in Guests.</p>
    </div>
  );
}

function Room({ draft, base, start, onDone }: { draft: Draft; base: Record<string, unknown>; start: Draft; onDone: () => void }) {
  const existing = Object.keys((draft.seating["tables"] as object | undefined) ?? {}).length;
  const guests = Object.keys(draft.guests).length;
  const [choice, setChoice] = useState<StartingTable | "later">(existing > 0 ? "later" : "round");

  function commit() {
    const { doc, raw, setSlices } = useKnotworkStore.getState();
    const seating = choice === "later" ? draft.seating : startingRoom(draft.seating, choice, tablesFor(guests, choice));
    // Onto the wedding as it is now: a partner, or another page, may have added to it since the draft began.
    const merged = mergeCloudDocument({ ...base, guests: draft.guests, seating }, raw, fingerprintParts(base), () => raw["day"]).raw;
    // Only the details changed here, for the same reason.
    const details = { partners: draft.partners, date: draft.date, venue: draft.venue, words: draft.words };
    const changed = (key: keyof typeof details) => JSON.stringify(details[key]) !== JSON.stringify(start[key]);
    // Name by name: the form may have been blank when only one of them was typed.
    const partners = details.partners.map((name, i) => (name === start.partners[i] ? doc.event.partners[i]! : name)) as Draft["partners"];
    setSlices(
      [
        ...eventChange(doc, {
          ...(changed("partners") ? { partners } : {}),
          ...(changed("date") ? { date: details.date } : {}),
          ...(changed("venue") ? { venueName: details.venue } : {}),
          ...(changed("words") ? { words: details.words } : {}),
        }),
        ["guests", merged["guests"]],
        ["seating", merged["seating"]],
      ],
      { label: "setting up the wedding" },
    );
    held = null;
    onDone();
  }

  return (
    <div className="space-y-4">
      {existing > 0 ? (
        <p className="text-sm text-slate">
          The room already has {existing} {existing === 1 ? "table" : "tables"}. Seating is where they move.
        </p>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm text-slate">
            A room to start from — every table can be moved, resized or removed in Seating.
          </legend>
          {(["round", "banquet"] as const).map((type) => (
            <label key={type} className="flex items-center gap-2 text-sm text-charcoal">
              <input type="radio" name="room" checked={choice === type} onChange={() => setChoice(type)} />
              {tablesFor(guests, type)} {type === "round" ? "round" : "long"} {tablesFor(guests, type) === 1 ? "table" : "tables"} of {SEATS[type]}
              {guests > 0 ? ` for ${guests} guests` : ""}
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm text-charcoal">
            <input type="radio" name="room" checked={choice === "later"} onChange={() => setChoice("later")} />
            Not yet
          </label>
        </fieldset>
      )}
      <p className="text-sm text-slate">This saves everything from these steps, as one change you can undo.</p>
      <Button tone="primary" icon={ArrowRight} onClick={commit}>
        Save and continue
      </Button>
    </div>
  );
}

function Together({ replyLink }: { replyLink: boolean }) {
  const [replyOpen, setReplyOpen] = useState(replyLink);
  const client = browserClient();
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  useEffect(() => {
    if (!client) {
      setMe(null);
      return;
    }
    void client.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null));
  }, [client]);

  const next = { href: "/seating", label: "Open Seating" };
  const done = (
    <div className="flex flex-wrap gap-2">
      <RsvpButton onOpen={() => setReplyOpen(true)} />
      <Link
        href="/"
        className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm text-charcoal transition hover:bg-gold/25"
      >
        See where things stand
      </Link>
      <Link href={next.href} className="inline-flex min-h-11 items-center rounded border border-charcoal/15 px-4 py-2 text-sm text-charcoal transition hover:border-gold">
        {next.label}
      </Link>
    </div>
  );

  if (me === undefined) return <p className="text-slate">One moment…</p>;

  return (
    <div className="space-y-6">
      <RsvpSetup open={replyOpen} onClose={() => setReplyOpen(false)} />
      <p role="status" className="rounded border border-ok/40 bg-ok-soft px-3 py-2 text-sm text-charcoal">
        Saved on this device.
      </p>
      {!client ? null : me === null ? (
        <div className="space-y-3">
          <p className="text-sm text-slate">
            To plan it with your partner, or your planner, sign in: the wedding is kept on your
            account and on each of your devices. Nobody else reads it.
          </p>
          <Link
            href={`/login?next=${encodeURIComponent("/settings?tab=account")}`}
            className="inline-flex min-h-11 items-center rounded border border-charcoal/15 px-4 py-2 text-sm text-charcoal transition hover:border-gold"
          >
            Sign in to share it
          </Link>
        </div>
      ) : weddingId ? (
        <div className="space-y-4">
          {notice ? (
            <p className={`rounded border px-3 py-2 text-sm text-charcoal ${notice.tone === "ok" ? "border-ok/40 bg-ok-soft" : "border-danger/40 bg-danger-soft"}`}>
              {notice.text}
            </p>
          ) : null}
          <WeddingPeople weddingId={weddingId} me={me} onNotice={(text, tone) => setNotice({ text, tone })} />
        </div>
      ) : null}
      {done}
    </div>
  );
}
