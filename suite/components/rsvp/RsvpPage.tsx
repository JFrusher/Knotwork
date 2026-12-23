"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { localDay, longDate } from "@/lib/dates";
import { answerSchema, formSchema, overall, type RsvpFormView } from "@/lib/rsvp/answer";
import { MAX_ANSWER, proofOf } from "@/lib/rsvp/schemas";
import { importShareKey, seal, unseal } from "@/lib/share/crypto";
import { useLinkHash } from "@/lib/share/useLinkHash";
import { reportError, reportProblem } from "@/lib/sentry/report";

/** A form filled in faster than this was not filled in by a person. */
const MIN_FILL_MS = 2500;

export interface Opened {
  form: RsvpFormView;
  /** Past the reply-by date and no longer taking answers. */
  closed: boolean;
  /** Past it, but the couple still take answers, marked late. */
  late: boolean;
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Kept on this phone so the same person answering again replaces their answer rather than adding one. */
const meKey = (token: string) => `knotwork.rsvp.${token}.me`;
// shortcut: with storage blocked (private browsing) a reload makes a second answer instead of replacing the first; upgrade only if couples report doubles.
const thisVisit = new Map<string, string>();
function myKey(token: string): string {
  try {
    const held = localStorage.getItem(meKey(token));
    if (held) return held;
  } catch {
    // Storage blocked: the key lasts for this visit.
  }
  const made = thisVisit.get(token) ?? base64Url(crypto.getRandomValues(new Uint8Array(16)));
  thisVisit.set(token, made);
  try {
    localStorage.setItem(meKey(token), made);
  } catch {
    // As above.
  }
  return made;
}

/** Why a form did not open: its link is gone, the server would not say, or what came back could not be read. */
type Shut = "gone" | "refused" | "unreadable";

/** Fetches an RSVP link's sealed form and opens it here, with its key. */
function useReplyForm(token: string, linkKey: string | null): { opened: Opened | null; shut: Shut | null } {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [shut, setShut] = useState<Shut | null>(null);
  useEffect(() => {
    if (!linkKey) return;
    if (!/^[0-9a-f]{32}$/.test(token)) return setShut("gone");
    let live = true;
    void (async () => {
      try {
        const response = await fetch(`/api/rsvp/${token}`);
        if (!response.ok) {
          reportProblem(`reply link not live: ${response.status}`);
          if (live) setShut(response.status === 404 ? "gone" : "refused");
          return;
        }
        const sealed = (await response.json()) as { ciphertext: string; iv: string; closed: boolean };
        const form = formSchema.parse(await unseal(await importShareKey(linkKey), sealed));
        // The server says "closed" only when it has stopped taking answers; a late one it still takes is worked out here.
        const late = !sealed.closed && form.acceptsLate && form.closesAt !== null && Date.parse(form.closesAt) < Date.now();
        if (!live) return;
        setOpened({ form, closed: sealed.closed, late });
        setShut(null);
      } catch (cause) {
        reportError(cause, "opening a reply link");
        if (live) setShut("unreadable");
      }
    })();
    return () => {
      live = false;
    };
  }, [token, linkKey]);
  return { opened, shut };
}

/**
 * What a guest's RSVP link opens: find your name, say whether you are
 * coming, add what you eat. The answer is sealed here, in the browser, under
 * the key after the `#`, before it is sent: the server keeps it but cannot
 * read it, and the couple's own browser opens it.
 */
export function RsvpPage({ token }: { token: string }) {
  const hash = useLinkHash();
  const { opened, shut } = useReplyForm(token, hash?.key ?? null);
  const problem =
    hash && !hash.key
      ? "This link is missing the part after the # that unlocks it. Copy the whole link."
      : shut === "unreadable"
        ? "This link could not be opened. Copy the whole link and try again."
        : shut
          ? "This link is not live. Ask whoever sent it for a new one."
          : null;

  if (problem) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="mb-3 text-2xl">Not this link</h1>
        <p className="text-slate">{problem}</p>
      </main>
    );
  }
  if (!opened || !hash?.key) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-slate">Opening…</p>
      </main>
    );
  }
  const { form } = opened;

  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:py-16">
      <header className="mb-8">
        <p className="text-sm text-slate">You are invited to</p>
        <h1 className="font-display text-3xl text-charcoal sm:text-4xl">{form.names || "the wedding"}</h1>
        <p className="mt-1 text-slate">{[form.venue, form.date ? longDate(form.date) : ""].filter(Boolean).join(" · ")}</p>
        {form.intro ? <p className="mt-3 whitespace-pre-line text-charcoal">{form.intro}</p> : null}
      </header>
      <Reply token={token} opened={opened} linkKey={hash.key} household={hash.household} person={hash.person} />
    </main>
  );
}

/** The same form as one section of the couple's website, which has said whose wedding it is already. */
export function SiteReply({ token, linkKey, household, person }: { token: string; linkKey: string; household: string | null; person: string | null }) {
  const { opened, shut } = useReplyForm(token, linkKey);
  // The site stays up for a month after the form has run out with the day.
  if (shut === "gone") return <Closed />;
  if (shut) return <p role="alert" className="text-charcoal">The reply form could not be opened. Reload the page to try again.</p>;
  if (!opened) return <p className="text-slate">Opening…</p>;
  return (
    <>
      {opened.form.intro ? <p className="mb-4 whitespace-pre-line text-charcoal">{opened.form.intro}</p> : null}
      <Reply token={token} opened={opened} linkKey={linkKey} household={household} person={person} />
    </>
  );
}

/** The website's form for the couple to try: everything a guest does, and nothing is sent. */
export function SiteReplyTrial({ opened }: { opened: Opened }) {
  return (
    <>
      {opened.form.intro ? <p className="mb-4 whitespace-pre-line text-charcoal">{opened.form.intro}</p> : null}
      <Reply token="practice" opened={opened} linkKey="" household={null} person={null} practice />
    </>
  );
}

const Closed = () => (
  <p role="status" className="rounded border border-charcoal/10 bg-stone/60 p-4 text-charcoal">
    Replies have closed. Please ask the couple.
  </p>
);

/** The form, until it is sent. `household` shows that household's people instead of a search; `person` opens on one guest, and "Not you?" still leaves. */
function Reply({ token, opened, linkKey, household, person: named, practice = false }: { token: string; opened: Opened; linkKey: string; household: string | null; person: string | null; practice?: boolean }) {
  const { form, closed, late } = opened;
  const [sent, setSent] = useState<string | null>(null);
  const [person, setPerson] = useState(named);
  if (sent) {
    return (
      <section aria-live="polite" className="rounded border border-charcoal/10 bg-stone/60 p-4">
        <h2 className="text-lg text-charcoal">Thank you, {sent}</h2>
        <p className="mt-1 text-sm text-slate">{practice ? "This was a practice, so nothing was sent." : "Your answer is sent. Open this link again to change it."}</p>
        {household ? (
          <button type="button" className="mt-3 rounded border border-charcoal/20 px-3 py-2 text-sm text-charcoal" onClick={() => {
              setPerson(null);
              setSent(null);
            }}>
            Answer for someone else in your household
          </button>
        ) : null}
      </section>
    );
  }
  if (closed) return <Closed />;
  return (
    <>
      {late ? (
        <p role="status" className="mb-4 rounded border border-charcoal/10 bg-stone/60 p-3 text-sm text-charcoal">
          The reply-by date has passed. You can still answer, and it will be marked late.
        </p>
      ) : form.closesAt ? (
        <p className="mb-4 text-sm text-slate">Please reply by {longDate(localDay(new Date(form.closesAt)))}.</p>
      ) : null}
      <AnswerForm token={token} form={form} linkKey={linkKey} household={household} person={person} practice={practice} onSent={setSent} />
    </>
  );
}

const FIELD = "w-full rounded border border-charcoal/20 bg-white px-3 py-2 text-charcoal focus:border-gold";

type Who = { name: string; key: string; asked: boolean; events?: string[]; questions?: string[]; plusOnes?: number };

const whoOf = (p: RsvpFormView["people"][number]): Who => ({
  name: p.name,
  key: p.key,
  asked: false,
  ...(p.events ? { events: p.events } : {}),
  ...(p.questions ? { questions: p.questions } : {}),
  ...(p.plusOnes !== undefined ? { plusOnes: p.plusOnes } : {}),
});

function AnswerForm({ token, form, linkKey, household, person, practice, onSent }: { token: string; form: RsvpFormView; linkKey: string; household: string | null; person: string | null; practice: boolean; onSent: (name: string) => void }) {
  const id = useId();
  const opened = useRef(0);
  // From the moment someone is chosen: the clock measures filling in the answer, not reading the page.
  const [search, setSearch] = useState("");
  const [who, setWho] = useState<Who | null>(() => {
    const named = person ? form.people.find((p) => p.key === person) : undefined;
    return named ? whoOf(named) : null;
  });
  const [replies, setReplies] = useState<Record<string, string | string[]>>({});
  const [byEvent, setByEvent] = useState<Record<string, "yes" | "no" | "maybe">>({});
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<"yes" | "no" | "maybe" | null>(null);
  const [diet, setDiet] = useState("");
  const [message, setMessage] = useState("");
  const [plusOnes, setPlusOnes] = useState<Array<{ name: string; diet: string }>>([]);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    opened.current = Date.now();
  }, [who]);

  const listed = form.mode !== "open";
  const members = useMemo(() => (household ? form.people.filter((p) => p.household === household) : []), [household, form.people]);
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q.length < 2 ? [] : form.people.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8);
  }, [search, form.people]);

  // Only the events this person is invited to; a single one is just the whole day.
  const mine = form.events.filter((e) => !who?.events || who.events.includes(e.id));
  const perEvent = mine.length > 1;
  // One answer for the day, or what the per-event answers add up to once each is given.
  const answered = perEvent ? (mine.every((e) => byEvent[e.id]) ? overall(byEvent) : null) : status;

  // The couple's questions this person is asked, and of those the ones an earlier answer has opened up.
  const shown = form.questions.filter((q) => (who?.questions ? who.questions.includes(q.id) : q.everyone));
  // A condition on a question the couple has since removed is dropped, so the question shows instead of hiding for ever.
  const visible = shown.filter((q) => !q.showIf || !form.questions.some((e) => e.id === q.showIf?.questionId) || [replies[q.showIf.questionId]].flat().includes(q.showIf.equals));
  const unanswered = visible.filter((q) => q.required && ![replies[q.id]].flat().some((v) => v && v.trim()));

  const choose = (p: RsvpFormView["people"][number]) => setWho(whoOf(p));
  // Whoever answers next starts clean: nothing typed for one person is sent as another's.
  const clear = () => {
    setWho(null);
    setStatus(null);
    setByEvent({});
    setReplies({});
    setDiet("");
    setMessage("");
    setPlusOnes([]);
    setSearch("");
    setTyped("");
    setProblem(null);
  };
  // This person's own allowance when the couple set one, else the link's.
  const allowed = who?.plusOnes ?? form.plusOnes.allowed;

  const pickOpen = () => setWho({ name: typed.trim(), key: myKey(token), asked: form.mode === "named-or-ask" });

  const send = async () => {
    if (!who || !answered) return;
    if (answered !== "no" && unanswered.length) return setProblem("Please answer the questions marked required.");
    // One event is still an event: its answer is sent by id, as with several.
    const sent = perEvent ? Object.fromEntries(mine.map((e) => [e.id, byEvent[e.id]!])) : mine.length === 1 ? { [mine[0]!.id]: answered } : undefined;
    setProblem(null);
    // A script fills the hidden box, or answers in a blink. A person with autofill can hit it too, so it is told, never thanked.
    if (trap || Date.now() - opened.current < MIN_FILL_MS) {
      setTrap("");
      return setProblem("That went too fast to send. Check your answer and press Send again.");
    }
    setBusy(true);
    try {
      const answer = answerSchema.parse({
        v: 1,
        name: who.name,
        status: answered,
        ...(sent ? { events: sent } : {}),
        ...(answered !== "no" && visible.length ? { answers: Object.fromEntries(visible.flatMap((q) => (replies[q.id] && replies[q.id]!.length ? [[q.id, replies[q.id]!]] : []))) } : {}),
        // Only what is on screen for a yes: a need or a guest typed before changing their mind is not sent.
        ...(answered === "yes" && form.fields.diet && diet.trim() ? { diet } : {}),
        ...(form.fields.message && message.trim() ? { message } : {}),
        ...(answered === "yes" && plusOnes.length ? { plusOnes: plusOnes.map((p) => ({ name: p.name, ...(p.diet.trim() ? { diet: p.diet } : {}) })) } : {}),
        ...(who.asked ? { asked: true } : {}),
        at: new Date().toISOString(),
      });
      if (practice) return onSent(who.name);
      const sealed = await seal(await importShareKey(linkKey), answer);
      if (sealed.ciphertext.length > MAX_ANSWER) throw new Error("Your answer is too long to send. Shorten the longer answers and send again.");
      const response = await fetch(`/api/rsvp/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ responseKey: who.key, ...sealed, proof: await proofOf(linkKey, token) }),
      });
      if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "Your answer did not send. Please try again.");
      onSent(who.name);
    } catch (cause) {
      reportError(cause, "sending a reply");
      setProblem(cause instanceof Error ? cause.message : "Your answer did not send. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!who) {
    return (
      <section aria-labelledby={`${id}-who`} className="space-y-3">
        <h2 id={`${id}-who`} className="text-lg text-charcoal">{members.length > 0 ? "Who is answering? Each person answers for themselves." : listed ? "Who is answering?" : "Your name"}</h2>
        {members.length > 0 ? (
          <ul className="divide-y divide-charcoal/10 rounded border border-charcoal/10">
            {members.map((p) => (
              <li key={p.key}>
                <button type="button" onClick={() => choose(p)} className="w-full px-3 py-2 text-left text-charcoal hover:bg-stone/60">
                  {p.name}
                  {p.hint ? <span className="ml-2 text-sm text-slate">{p.hint}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {listed && members.length === 0 ? (
          <>
            <label className="block text-sm text-slate">
              Start typing your name
              <input type="search" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            {matches.length > 0 ? (
              <ul className="divide-y divide-charcoal/10 rounded border border-charcoal/10">
                {matches.map((p) => (
                  <li key={p.key}>
                    <button type="button" onClick={() => choose(p)} className="w-full px-3 py-2 text-left text-charcoal hover:bg-stone/60">
                      {p.name}
                      {p.hint ? <span className="ml-2 text-sm text-slate">{p.hint}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : search.trim().length >= 2 && form.mode === "named" ? (
              <p className="text-sm text-slate">No one by that name. Try the name on your invitation, or ask the couple.</p>
            ) : null}
          </>
        ) : null}
        {form.mode !== "named" && members.length === 0 ? (
          <div className="space-y-2">
            {form.mode === "named-or-ask" ? <p className="text-sm text-slate">Not on the list? Type your name and the couple will check it.</p> : null}
            <label className="block text-sm text-slate">
              {form.mode === "open" ? "Your full name" : "Your name, if not listed"}
              <input value={typed} onChange={(e) => setTyped(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            <button type="button" disabled={typed.trim().length < 2} onClick={pickOpen} className="rounded border border-charcoal bg-charcoal px-4 py-2 text-parchment disabled:opacity-40">
              Continue
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  const choices: Array<{ value: "yes" | "no" | "maybe"; label: string }> = [
    { value: "yes", label: "Yes, I will be there" },
    { value: "no", label: "No, I can’t make it" },
    ...(form.fields.cantSay ? [{ value: "maybe" as const, label: "I can’t say yet" }] : []),
  ];

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <p className="text-charcoal">
        Answering as <strong>{who.name}</strong>{" "}
        <button type="button" className="text-sm text-slate underline underline-offset-2" onClick={clear}>Not you?</button>
      </p>
      {perEvent ? (
        mine.map((event) => (
          <fieldset key={event.id} className="space-y-2">
            <legend className="text-lg text-charcoal">
              {event.name}
              {event.when ? <span className="block text-sm text-slate">{event.when}</span> : null}
            </legend>
            {choices.map((c) => (
              <label key={c.value} className="flex items-center gap-3 rounded border border-charcoal/15 px-3 py-3 text-charcoal has-[:checked]:border-gold has-[:checked]:bg-gold/10">
                <input type="radio" name={`${id}-${event.id}`} value={c.value} checked={byEvent[event.id] === c.value} onChange={() => setByEvent({ ...byEvent, [event.id]: c.value })} required className="size-5 accent-charcoal" />
                {c.label}
              </label>
            ))}
          </fieldset>
        ))
      ) : (
      <fieldset className="space-y-2">
        <legend className="text-lg text-charcoal">Will you be there?{mine[0] ? ` (${mine[0].name})` : ""}</legend>
        {choices.map((c) => (
          <label key={c.value} className="flex items-center gap-3 rounded border border-charcoal/15 px-3 py-3 text-charcoal has-[:checked]:border-gold has-[:checked]:bg-gold/10">
            <input type="radio" name={`${id}-status`} value={c.value} checked={status === c.value} onChange={() => setStatus(c.value)} required className="size-5 accent-charcoal" />
            {c.label}
          </label>
        ))}
      </fieldset>
      )}
      {answered === "yes" && form.fields.diet ? (
        <label className="block text-sm text-slate">
          Anything we should know about what you eat? (optional)
          <textarea rows={2} value={diet} onChange={(e) => setDiet(e.target.value)} className={`${FIELD} mt-1`} />
        </label>
      ) : null}
      {answered === "yes" && allowed > 0 ? (
        <fieldset className="space-y-3">
          <legend className="text-charcoal">{form.adultsOnly ? "Bringing an adult guest?" : "Bringing someone?"}</legend>
          {plusOnes.map((p, i) => (
            <div key={i} className="space-y-2 rounded border border-charcoal/10 p-3">
              <label className="block text-sm text-slate">
                Their name
                <input value={p.name} onChange={(e) => setPlusOnes(plusOnes.map((q, j) => (j === i ? { ...q, name: e.target.value } : q)))} className={`${FIELD} mt-1`} />
              </label>
              {form.fields.diet ? (
                <label className="block text-sm text-slate">
                  What they eat (optional)
                  <input value={p.diet} onChange={(e) => setPlusOnes(plusOnes.map((q, j) => (j === i ? { ...q, diet: e.target.value } : q)))} className={`${FIELD} mt-1`} />
                </label>
              ) : null}
              <button type="button" className="text-sm text-slate underline underline-offset-2" onClick={() => setPlusOnes(plusOnes.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          {plusOnes.length < allowed ? (
            <button type="button" className="rounded border border-charcoal/20 px-3 py-2 text-sm text-charcoal" onClick={() => setPlusOnes([...plusOnes, { name: "", diet: "" }])}>
              Add a guest
            </button>
          ) : null}
        </fieldset>
      ) : null}
      {answered && answered !== "no"
        ? visible.map((q) => <Question key={q.id} q={q} value={replies[q.id]} onChange={(v) => setReplies({ ...replies, [q.id]: v })} />)
        : null}
      {form.fields.message ? (
        <label className="block text-sm text-slate">
          A message for the couple (optional)
          <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={`${FIELD} mt-1`} />
        </label>
      ) : null}
      {/* Off screen and out of the tab order: a person never sees it, a script fills every box. */}
      <div aria-hidden className="absolute -left-[9999px]">
        <label>Leave this empty<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
      </div>
      {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
      <p className="text-xs text-slate">Your answer is sealed on this device before it is sent. Only the couple, and Knotwork's hosting, can open it.</p>
      <button type="submit" disabled={busy || !answered || (answered !== "no" && unanswered.length > 0) || (answered === "yes" && plusOnes.some((p) => p.name.trim().length === 0))} className="rounded border border-charcoal bg-charcoal px-5 py-2.5 text-parchment disabled:opacity-40">
        {busy ? "Sending…" : "Send my answer"}
      </button>
    </form>
  );
}


/** One of the couple's own questions, as the type they chose asks it. */
function Question({ q, value, onChange }: { q: RsvpFormView["questions"][number]; value: string | string[] | undefined; onChange: (v: string | string[]) => void }) {
  const id = useId();
  const label = `${q.text}${q.required ? "" : " (optional)"}`;
  const help = q.help ? <span className="block text-xs text-slate">{q.help}</span> : null;
  if (q.type === "text" || q.type === "long") {
    const props = { value: typeof value === "string" ? value : "", onChange: (e: { target: { value: string } }) => onChange(e.target.value), required: q.required, className: `${FIELD} mt-1` };
    return (
      <label className="block text-sm text-slate">
        {label}
        {help}
        {q.type === "long" ? <textarea rows={3} {...props} /> : <input {...props} />}
      </label>
    );
  }
  const options = q.type === "yesno" ? ["Yes", "No"] : q.options;
  const chosen = [value].flat().filter((v): v is string => Boolean(v));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm text-charcoal">
        {label}
        {help}
      </legend>
      {options.map((option) => (
        <label key={option} className="flex items-center gap-3 rounded border border-charcoal/15 px-3 py-2 text-charcoal has-[:checked]:border-gold has-[:checked]:bg-gold/10">
          <input
            type={q.type === "many" ? "checkbox" : "radio"}
            name={`${id}-q`}
            checked={chosen.includes(option)}
            required={q.required && q.type !== "many"}
            onChange={() => onChange(q.type === "many" ? (chosen.includes(option) ? chosen.filter((c) => c !== option) : [...chosen, option]) : option)}
            className="size-5 accent-charcoal"
          />
          {option}
        </label>
      ))}
    </fieldset>
  );
}
