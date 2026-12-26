"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { calendar, mapLink } from "@/lib/assistant/reach";
import { localDay, longDate } from "@/lib/dates";
import { answerSchema, formSchema, overall, type RsvpAnswer, type RsvpFormView } from "@/lib/rsvp/answer";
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
    <main className="guest mx-auto max-w-xl px-4 py-12 sm:py-16">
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

type Person = RsvpFormView["people"][number];
type Status = "yes" | "no" | "maybe";
type Who = Pick<Person, "name" | "key" | "household" | "events" | "questions" | "plusOnes"> & { asked: boolean };

/** What has been filled in for one person. */
interface Draft {
  status: Status | null;
  byEvent: Record<string, Status>;
  replies: Record<string, string | string[]>;
  diet: string;
  plusOnes: Array<{ name: string; diet: string }>;
}

const BLANK: Draft = { status: null, byEvent: {}, replies: {}, diet: "", plusOnes: [] };

const draftOf = (sent: RsvpAnswer | undefined): Draft =>
  sent
    ? { status: sent.status, byEvent: sent.events ?? {}, replies: sent.answers ?? {}, diet: sent.diet ?? "", plusOnes: (sent.plusOnes ?? []).map((p) => ({ name: p.name, diet: p.diet ?? "" })) }
    : BLANK;

/** What this phone has sent, by answer key, so coming back shows it rather than a blank form. */
const sentKey = (token: string) => `knotwork.rsvp.${token}.sent`;
function readSent(token: string): Record<string, RsvpAnswer> {
  try {
    const held = JSON.parse(localStorage.getItem(sentKey(token)) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(held).flatMap(([key, value]) => {
        const answer = answerSchema.safeParse(value);
        return answer.success ? [[key, answer.data]] : [];
      }),
    );
  } catch {
    // Storage blocked or damaged: the form starts blank, as on a new phone.
    return {};
  }
}
function keepSent(token: string, sent: Record<string, RsvpAnswer>) {
  try {
    localStorage.setItem(sentKey(token), JSON.stringify(sent));
  } catch {
    // Storage blocked: remembered for this visit only.
  }
}

/** The same answer, whenever it was sent. */
const sameAnswer = (typed: RsvpAnswer, sent: RsvpAnswer | undefined) => {
  if (!sent) return false;
  // As it would be sent, so a stray space is not a change.
  const answer = answerSchema.safeParse(typed).data ?? typed;
  return JSON.stringify({ ...answer, at: "" }) === JSON.stringify({ ...sent, at: "" });
};

/** One person's side of the form: which events and questions are theirs, and whether what they filled in can be sent. */
function sheet(form: RsvpFormView, who: Who, draft: Draft) {
  // Only the events this person is invited to; a single one is just the whole day.
  const mine = form.events.filter((e) => !who.events || who.events.includes(e.id));
  const perEvent = mine.length > 1;
  // One answer for the day, or what the per-event answers add up to once each is given.
  const answered = perEvent ? (mine.every((e) => draft.byEvent[e.id]) ? overall(draft.byEvent) : null) : draft.status;
  const started = perEvent ? mine.some((e) => draft.byEvent[e.id]) : draft.status !== null;
  // The couple's questions this person is asked, and of those the ones an earlier answer has opened up.
  const shown = form.questions.filter((q) => (who.questions ? who.questions.includes(q.id) : q.everyone));
  // A condition on a question the couple has since removed is dropped, so the question shows instead of hiding for ever.
  const visible = shown.filter((q) => !q.showIf || !form.questions.some((e) => e.id === q.showIf?.questionId) || [draft.replies[q.showIf.questionId]].flat().includes(q.showIf.equals));
  const unanswered = visible.some((q) => q.required && ![draft.replies[q.id]].flat().some((v) => v && v.trim()));
  // Begun but not finished: it holds back the send, so nobody's half answer is dropped without them knowing.
  const unfinished = started && (!answered || (answered !== "no" && unanswered) || (answered === "yes" && draft.plusOnes.some((p) => !p.name.trim())));
  // This person's own allowance when the couple set one, else the link's.
  const allowed = who.plusOnes ?? form.plusOnes.allowed;
  return { mine, perEvent, answered, visible, unfinished, allowed };
}

/** Not yet checked against the schema: this runs while they type, and a half-typed answer must not break the page. */
function answerOf(form: RsvpFormView, who: Who, draft: Draft, { message = "", address = "" }: { message?: string; address?: string }): RsvpAnswer | null {
  const { mine, perEvent, answered, visible } = sheet(form, who, draft);
  if (!answered) return null;
  // One event is still an event: its answer is sent by id, as with several.
  const events = perEvent ? Object.fromEntries(mine.map((e) => [e.id, draft.byEvent[e.id]!])) : mine.length === 1 ? { [mine[0]!.id]: answered } : undefined;
  return {
    v: 1,
    name: who.name,
    status: answered,
    ...(events ? { events } : {}),
    ...(answered !== "no" && visible.length ? { answers: Object.fromEntries(visible.flatMap((q) => (draft.replies[q.id]?.length ? [[q.id, draft.replies[q.id]!]] : []))) } : {}),
    // Only what is on screen for a yes: a need or a guest typed before changing their mind is not sent.
    ...(answered === "yes" && form.fields.diet && draft.diet.trim() ? { diet: draft.diet } : {}),
    ...(form.fields.message && message.trim() ? { message } : {}),
    ...(form.fields.address && address.trim() ? { address } : {}),
    ...(answered === "yes" && draft.plusOnes.length ? { plusOnes: draft.plusOnes.map((p) => ({ name: p.name, ...(p.diet.trim() ? { diet: p.diet } : {}) })) } : {}),
    ...(who.asked ? { asked: true } : {}),
    at: new Date().toISOString(),
  };
}

/** The form, until it is sent. `household` opens on that household's people; `person` on one guest and theirs, and "Not you?" still leaves. */
function Reply({ token, opened, linkKey, household, person, practice = false }: { token: string; opened: Opened; linkKey: string; household: string | null; person: string | null; practice?: boolean }) {
  const { form, closed, late } = opened;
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
      <AnswerForm key={`${household}|${person}`} token={token} form={form} linkKey={linkKey} household={household} person={person} practice={practice} />
    </>
  );
}

const FIELD = "w-full rounded border border-charcoal/55 bg-white px-3 py-2 text-charcoal focus:border-gold";
const CHOICE = "flex items-center gap-3 rounded border border-charcoal/55 px-3 py-3 text-charcoal has-[:checked]:border-gold has-[:checked]:bg-gold/10";
const PLAIN = "rounded border border-charcoal/55 px-3 py-2 text-sm text-charcoal";
const LINK = "text-sm text-slate underline underline-offset-2";

function AnswerForm({ token, form, linkKey, household, person, practice }: { token: string; form: RsvpFormView; linkKey: string; household: string | null; person: string | null; practice: boolean }) {
  const id = useId();
  const opened = useRef(0);
  const [sent, setSent] = useState<Record<string, RsvpAnswer>>(() => (practice ? {} : readSent(token)));
  const whoOf = (p: Person): Who => ({ ...p, asked: false });
  const [picked, setPicked] = useState<Who | null>(() => {
    const named = person ? form.people.find((p) => p.key === person) : undefined;
    return named ? whoOf(named) : null;
  });
  const [home, setHome] = useState(household);
  // Whoever is picked brings their household with them, so one phone answers for everyone in it.
  const group = useMemo(() => {
    const family = picked ? picked.household : home;
    const members = family ? form.people.filter((p) => p.household === family && p.key !== picked?.key).map(whoOf) : [];
    return picked ? [picked, ...members] : members;
  }, [picked, home, form.people]);
  const [search, setSearch] = useState("");
  const [typed, setTyped] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [typedMessage, setMessage] = useState<string | null>(null);
  const [typedAddress, setAddress] = useState<string | null>(null);
  const [done, setDone] = useState<string[] | null>(null);
  const [trap, setTrap] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // From the moment someone is chosen: the clock measures filling in the answer, not reading the page.
  useEffect(() => {
    opened.current = Date.now();
  }, [group]);

  // Each step replaces the last, taking the control just pressed with it: focus moves to what took its place,
  // and only after a press, so opening the page never jumps.
  const moved = useRef(false);
  const arrive = useCallback((el: HTMLElement | null) => {
    if (!el || !moved.current) return;
    moved.current = false;
    el.focus();
  }, []);

  const listed = form.mode !== "open";
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q.length < 2 ? [] : form.people.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8);
  }, [search, form.people]);

  // Under this name only: a typed name shares the phone's one key, and the next person must not see the last one's answer.
  const held = (who: Who) => (sent[who.key]?.name === who.name ? sent[who.key] : undefined);
  const draft = (who: Who) => drafts[who.key] ?? draftOf(held(who));
  // One message for the group, kept with whoever sent it before, so changing another's answer does not repeat it.
  // A new message goes with whoever is being answered for now.
  const changed = (w: Who) => {
    const answer = answerOf(form, w, draft(w), held(w) ?? {});
    return answer !== null && !sameAnswer(answer, held(w));
  };
  const author = group.find((w) => held(w)?.message || held(w)?.address) ?? group.find(changed) ?? group.find((w) => sheet(form, w, draft(w)).answered);
  const message = typedMessage ?? (author ? (held(author)?.message ?? "") : "");
  const address = typedAddress ?? (author ? (held(author)?.address ?? "") : "");
  const toSend = group.flatMap((who) => {
    const answer = answerOf(form, who, draft(who), who.key === author?.key ? { message, address } : {});
    return answer && !sameAnswer(answer, held(who)) ? [{ who, answer }] : [];
  });
  const unfinished = group.filter((who) => sheet(form, who, draft(who)).unfinished).map((who) => who.name);

  // Whoever answers next starts clean: nothing typed for one person is sent as another's.
  const clear = () => {
    moved.current = true;
    setPicked(null);
    setHome(null);
    setDrafts({});
    setMessage(null);
    setAddress(null);
    setSearch("");
    setTyped("");
    setProblem(null);
  };

  const send = async () => {
    if (!toSend.length || unfinished.length) return;
    setProblem(null);
    // A script fills the hidden box, or answers in a blink. A person with autofill can hit it too, so it is told, never thanked.
    if (trap || Date.now() - opened.current < MIN_FILL_MS) {
      setTrap("");
      return setProblem("That went too fast to send. Check your answer and press Send again.");
    }
    setBusy(true);
    let kept = sent;
    let at = toSend[0]!.who.name;
    try {
      for (const { who, answer: raw } of toSend) {
        at = who.name;
        const answer = answerSchema.parse(raw);
        if (!practice) {
          const sealed = await seal(await importShareKey(linkKey), answer);
          if (sealed.ciphertext.length > MAX_ANSWER) throw new Error("This answer is too long to send. Shorten the longer answers and send again.");
          const response = await fetch(`/api/rsvp/${token}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ responseKey: who.key, ...sealed, proof: await proofOf(linkKey, token) }),
          });
          if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "Please try again.");
        }
        // Kept one at a time, so sending again after a failure does not repeat the ones that arrived.
        kept = { ...kept, [who.key]: answer };
        setSent(kept);
        if (!practice) keepSent(token, kept);
      }
      moved.current = true;
      setDone(toSend.map(({ who }) => who.name));
    } catch (cause) {
      reportError(cause, "sending a reply");
      setProblem(`The answer for ${at} did not send. ${cause instanceof Error ? cause.message : "Please try again."}`);
    } finally {
      setBusy(false);
    }
  };

  const coming = group.some((w) => held(w)?.status === "yes");

  if (done) {
    const waiting = group.filter((w) => !held(w)).map((w) => w.name);
    return (
      <section className="rounded border border-charcoal/10 bg-stone/60 p-4">
        <h2 ref={arrive} tabIndex={-1} className="text-lg text-charcoal">Thank you, {listOf(done)}</h2>
        <p className="mt-1 text-sm text-slate">{practice ? "This was a practice, so nothing was sent." : "Your answer is sent. Open this link again to see or change it."}</p>
        {waiting.length ? <p className="mt-1 text-sm text-slate">Still to answer: {listOf(waiting)}.</p> : null}
        {coming ? <NextSteps form={form} /> : null}
        <button type="button" className={`mt-3 ${PLAIN}`} onClick={() => {
            moved.current = true;
            setDone(null);
            setDrafts({});
            setMessage(null);
            setAddress(null);
          }}>
          {waiting.length ? "Answer for the others" : "Change an answer"}
        </button>
      </section>
    );
  }

  const pick = (who: Who) => {
    moved.current = true;
    setPicked(who);
  };
  const pickOpen = () => pick({ name: typed.trim(), key: myKey(token), asked: form.mode === "named-or-ask" });

  if (!group.length) {
    return (
      <section aria-labelledby={`${id}-who`} className="space-y-3">
        <h2 ref={arrive} tabIndex={-1} id={`${id}-who`} className="text-lg text-charcoal">{listed ? "Who is answering?" : "Your name"}</h2>
        {listed ? (
          <>
            <label className="block text-sm text-slate">
              Start typing your name
              <input type="search" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            <p role="status" className="sr-only">
              {matches.length > 0 ? `${matches.length} ${matches.length === 1 ? "name" : "names"} found` : ""}
            </p>
            {matches.length > 0 ? (
              <ul className="divide-y divide-charcoal/10 rounded border border-charcoal/10">
                {matches.map((p) => (
                  <li key={p.key}>
                    <button type="button" onClick={() => pick(whoOf(p))} className="w-full px-3 py-2 text-left text-charcoal hover:bg-stone/60">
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
        {form.mode !== "named" ? (
          <div className="space-y-2">
            {form.mode === "named-or-ask" ? <p className="text-sm text-slate">Not on the list? Type your name and the couple will check it.</p> : null}
            <label className="block text-sm text-slate">
              {form.mode === "open" ? "Your full name" : "Your name, if not listed"}
              <input autoComplete="name" value={typed} onChange={(e) => setTyped(e.target.value)} className={`${FIELD} mt-1`} />
            </label>
            <button type="button" disabled={typed.trim().length < 2} onClick={pickOpen} className="rounded border border-charcoal bg-charcoal px-4 py-2 text-parchment disabled:opacity-40">
              Continue
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  const fields = (who: Who) => (
    <PersonFields form={form} who={who} draft={draft(who)} onChange={(next) => setDrafts({ ...drafts, [who.key]: next })} />
  );
  const before = group.some(held);

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {group.length === 1 ? (
        <>
          <p ref={arrive} tabIndex={-1} className="text-charcoal">
            Answering as <strong>{group[0]!.name}</strong>{" "}
            <button type="button" className={LINK} onClick={clear}>Not you?</button>
          </p>
          {before ? <p className="text-sm text-slate">This is what you sent. Change anything and send again.</p> : null}
          {fields(group[0]!)}
        </>
      ) : (
        <>
          <p ref={arrive} tabIndex={-1} className="text-charcoal">
            Answer for everyone here, or leave someone blank to do later.{" "}
            {listed ? <button type="button" className={LINK} onClick={clear}>Not your household?</button> : null}
          </p>
          {before ? <p className="text-sm text-slate">This is what you sent. Change anything and send again.</p> : null}
          {group.map((who) => (
            <fieldset key={who.key} className="space-y-4 rounded border border-charcoal/55 p-3">
              <legend className="px-1 font-medium text-charcoal">{who.name}</legend>
              {fields(who)}
            </fieldset>
          ))}
        </>
      )}
      {coming ? <NextSteps form={form} /> : null}
      {form.fields.address ? (
        <label className="block text-sm text-slate">
          Your postal address (optional)
          <textarea rows={3} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} className={`${FIELD} mt-1`} />
        </label>
      ) : null}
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
      {unfinished.length ? (
        <p role="status" className="text-sm text-charcoal">
          To send, finish the answer for {listOf(unfinished)}: every part of the day, anything marked required, and the name of any guest added.
        </p>
      ) : null}
      <p className="text-xs text-slate">Your answer is sealed on this device before it is sent. Only the couple, and Knotwork&rsquo;s hosting, can open it. A copy stays on this device, so you can see it when you come back.</p>
      <button type="submit" disabled={busy || unfinished.length > 0 || !toSend.length} className="rounded border border-charcoal bg-charcoal px-5 py-2.5 text-parchment disabled:opacity-40">
        {busy ? "Sending…" : group.length > 1 ? "Send our answers" : "Send my answer"}
      </button>
    </form>
  );
}

const listOf = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** What a guest who is coming wants next: the day in their calendar, and the way there. */
function NextSteps({ form }: { form: RsvpFormView }) {
  const day = form.date ? calendar([{ title: form.names ? `${form.names}: wedding` : "Wedding", date: form.date, location: form.venue }], "wedding.ics") : null;
  if (!day && !form.venue) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {day ? (
        <a className={PLAIN} href={day.href} download={day.file}>
          Add to calendar
        </a>
      ) : null}
      {form.venue ? (
        <a className={PLAIN} href={mapLink(form.venue)} target="_blank" rel="noreferrer">
          Directions
        </a>
      ) : null}
    </div>
  );
}

/** Whether one person is coming, and what goes with a yes. */
function PersonFields({ form, who, draft, onChange }: { form: RsvpFormView; who: Who; draft: Draft; onChange: (next: Draft) => void }) {
  const id = useId();
  const { mine, perEvent, answered, visible, allowed } = sheet(form, who, draft);
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const { plusOnes } = draft;
  const choices: Array<{ value: Status; label: string }> = [
    { value: "yes", label: "Yes, I will be there" },
    { value: "no", label: "No, I can’t make it" },
    ...(form.fields.cantSay ? [{ value: "maybe" as const, label: "I can’t say yet" }] : []),
  ];
  const radios = (name: string, value: Status | null | undefined, pick: (value: Status) => void) =>
    choices.map((c) => (
      <label key={c.value} className={CHOICE}>
        <input type="radio" name={name} value={c.value} checked={value === c.value} onChange={() => pick(c.value)} className="size-5 accent-charcoal" />
        {c.label}
      </label>
    ));

  return (
    <>
      {perEvent ? (
        mine.map((event) => (
          <fieldset key={event.id} className="space-y-2">
            <legend className="text-lg text-charcoal">
              {event.name}
              {event.when ? <span className="block text-sm text-slate">{event.when}</span> : null}
            </legend>
            {radios(`${id}-${event.id}`, draft.byEvent[event.id], (value) => set({ byEvent: { ...draft.byEvent, [event.id]: value } }))}
          </fieldset>
        ))
      ) : (
        <fieldset className="space-y-2">
          <legend className="text-lg text-charcoal">Will you be there?{mine[0] ? ` (${mine[0].name})` : ""}</legend>
          {radios(`${id}-status`, draft.status, (status) => set({ status }))}
        </fieldset>
      )}
      {answered === "yes" && form.fields.diet ? (
        <label className="block text-sm text-slate">
          Anything we should know about what you eat? (optional)
          <textarea rows={2} value={draft.diet} onChange={(e) => set({ diet: e.target.value })} className={`${FIELD} mt-1`} />
        </label>
      ) : null}
      {answered === "yes" && allowed > 0 ? (
        <fieldset className="space-y-3">
          <legend className="text-charcoal">{form.adultsOnly ? "Bringing an adult guest?" : "Bringing someone?"}</legend>
          {plusOnes.map((p, i) => (
            <div key={i} className="space-y-2 rounded border border-charcoal/55 p-3">
              <label className="block text-sm text-slate">
                Their name
                <input value={p.name} onChange={(e) => set({ plusOnes: plusOnes.map((q, j) => (j === i ? { ...q, name: e.target.value } : q)) })} className={`${FIELD} mt-1`} />
              </label>
              {form.fields.diet ? (
                <label className="block text-sm text-slate">
                  What they eat (optional)
                  <input value={p.diet} onChange={(e) => set({ plusOnes: plusOnes.map((q, j) => (j === i ? { ...q, diet: e.target.value } : q)) })} className={`${FIELD} mt-1`} />
                </label>
              ) : null}
              <button type="button" className={LINK} onClick={() => set({ plusOnes: plusOnes.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          {plusOnes.length < allowed ? (
            <button type="button" className={PLAIN} onClick={() => set({ plusOnes: [...plusOnes, { name: "", diet: "" }] })}>
              Add a guest
            </button>
          ) : null}
        </fieldset>
      ) : null}
      {answered && answered !== "no"
        ? visible.map((q) => <Question key={q.id} q={q} value={draft.replies[q.id]} onChange={(v) => set({ replies: { ...draft.replies, [q.id]: v } })} />)
        : null}
    </>
  );
}

/** One of the couple's own questions, as the type they chose asks it. */
function Question({ q, value, onChange }: { q: RsvpFormView["questions"][number]; value: string | string[] | undefined; onChange: (v: string | string[]) => void }) {
  const id = useId();
  const label = `${q.text} (${q.required ? "required" : "optional"})`;
  const help = q.help ? <span className="block text-xs text-slate">{q.help}</span> : null;
  if (q.type === "text" || q.type === "long") {
    const props = { value: typeof value === "string" ? value : "", onChange: (e: { target: { value: string } }) => onChange(e.target.value), "aria-required": q.required, className: `${FIELD} mt-1` };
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
        <label key={option} className="flex items-center gap-3 rounded border border-charcoal/55 px-3 py-2 text-charcoal has-[:checked]:border-gold has-[:checked]:bg-gold/10">
          <input
            type={q.type === "many" ? "checkbox" : "radio"}
            name={`${id}-q`}
            checked={chosen.includes(option)}
            onChange={() => onChange(q.type === "many" ? (chosen.includes(option) ? chosen.filter((c) => c !== option) : [...chosen, option]) : option)}
            className="size-5 accent-charcoal"
          />
          {option}
        </label>
      ))}
    </fieldset>
  );
}
