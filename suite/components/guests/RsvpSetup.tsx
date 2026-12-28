"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Link2, Mail } from "lucide-react";
import { NoSignUp } from "@/components/shell/NoSignUp";
import { useConfirm } from "@/components/ui/Confirm";
import { Button, Check, Segmented, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import { browserClient } from "@/lib/accounts/browserClient";
import { linksRunOut, longDate } from "@/lib/dates";
import { partnerNames, sideLabel } from "@/lib/model/partners";
import { readSeating } from "@/lib/model/slices";
import { RsvpLinkCard } from "./RsvpLinkCard";
import { RsvpQuestionsEditor } from "./RsvpQuestionsEditor";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { draftProblem, newLink, readEvents, readQuestions, readRsvp, withEvents, withLink, withQuestions, withSecret, type RsvpEvent, type RsvpLinkSettings, type RsvpQuestion } from "@/lib/rsvp/settings";
import { saveState } from "@/lib/store/saveState";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useShallow } from "zustand/shallow";

const HOW: Array<[title: string, text: string]> = [
  ["Pick who it is for", "Everyone, or one side. Each guest finds their own name."],
  ["Choose what to ask", "Coming or not, what they eat, a message, and plus-ones if you allow them."],
  ["Set a reply-by date", "After it you either stop answers or keep them, marked late."],
  ["Share one link", "Send it in a message or on a card. Answers are sealed on their way to you. They land in Guests, and you check them first if you like."],
];

const STEPS = ["Who", "Names", "Questions", "Events", "Your questions", "Reply by", "Answers"] as const;

const scopeValue = (scope: RsvpLinkSettings["scope"]) => (scope.kind === "all" ? "all" : scope.kind === "side" ? scope.side : `${scope.kind}:${scope.id}`);

/** A chosen scope, and what strangers arriving through it are given: a group link puts them in that group. */
function withScope(value: string, groups: Record<string, unknown>, subgroups: Record<string, unknown>): Partial<RsvpLinkSettings> {
  const preset = { side: "" as const, groupId: null, subgroupId: null, tags: [] };
  if (value === "all") return { scope: { kind: "all" }, preset };
  if (value === "a" || value === "b") return { scope: { kind: "side", side: value }, preset: { ...preset, side: value } };
  const [kind, id = ""] = value.split(":");
  if (kind === "group" && id in groups) return { scope: { kind: "group", id }, preset: { ...preset, groupId: id } };
  if (kind === "subgroup" && id in subgroups) return { scope: { kind: "subgroup", id }, preset: { ...preset, subgroupId: id } };
  throw new Error(`Unknown link scope: ${value}`);
}

/** The reply-by moment as the date box shows it, and back: the end of that day, where the couple is. */
const dayOf = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const endOfDay = (day: string) => (day ? new Date(`${day}T23:59:59`).toISOString() : null);

/**
 * Asking guests to reply, as a short process like Seating's: what will happen,
 * then one question at a time, then the link. The settings go in the wedding
 * (`rsvp` slice); the link itself is published by the keeper's store.
 */
export function RsvpSetup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const title = useId();
  const doc = useKnotworkStore((s) => s.doc);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  // A font or picture still to upload does not hold back what guests see of the wedding.
  const saved = useKnotworkStore(
    useShallow((s) => saveState({ status: s.status, error: s.error, saveError: s.saveError, savedAt: s.savedAt, cloudStatus: s.cloudStatus, cloudError: s.cloudError, assetsUnsent: false })),
  );
  const links = useRsvpLinks((s) => s.links);
  const problem = useRsvpLinks((s) => s.problem);
  const confirm = useConfirm();
  const all = Object.values(readRsvp(doc).links);
  const [draft, setDraft] = useState<RsvpLinkSettings | null>(null);
  const [events, setEvents] = useState<RsvpEvent[]>([]);
  const [questions, setQuestions] = useState<RsvpQuestion[]>([]);
  const [step, setStep] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState<string | null>(null);

  const [a, b] = partnerNames(doc.event);
  const { groups, subgroups } = readSeating(doc);
  const editing = draft !== null;
  const set = (change: Partial<RsvpLinkSettings>) => setDraft((d) => (d ? { ...d, ...change } : d));
  const start = (link?: RsvpLinkSettings) => {
    setDraft(link ?? { ...newLink(crypto.randomUUID()), name: all.length ? `Link ${all.length + 1}` : "" });
    setEvents(readEvents(doc));
    setQuestions(readQuestions(doc));
    setStep(0);
  };

  const finish = async () => {
    if (!draft) return;
    // What would be dropped on saving is said now, with the editor still open.
    const bad = draftProblem(events, questions);
    setInvalid(bad);
    if (bad) return;
    setBusy(true);
    const { raw, setSlices } = useKnotworkStore.getState();
    setSlices([["rsvp", withSecret(withQuestions(withEvents(withLink(raw["rsvp"], draft), events), questions))]], { label: "RSVP link settings" });
    await useRsvpLinks.getState().publish(draft.id);
    setBusy(false);
    // A failed publish stays on the last step with its reason; the settings are saved, so Make my link tries again.
    if (useRsvpLinks.getState().problem) return;
    setDraft(null);
    setStep(-1);
  };

  const body = () => {
    if (!browserClient()) return <p className="text-sm text-slate">RSVP links need accounts, which this deployment does not have.</p>;
    if (weddingId === null) return <NoSignUp to="ask your guests to reply with a link" />;
    if (links === undefined) {
      return problem ? (
        <div className="space-y-3 text-sm">
          <p role="alert" className="text-danger">{problem}</p>
          <Button onClick={() => void useRsvpLinks.getState().load(weddingId)}>Try again</Button>
        </div>
      ) : (
        <p className="text-sm text-slate">Loading…</p>
      );
    }

    const live = all.flatMap((settings) => {
      const link = links.find((l) => l.linkId === settings.id);
      return link ? [{ settings, link }] : [];
    });
    // Links the server holds that these settings no longer name: still live, so still the couple's to take down.
    const orphans = links.filter((l) => !(l.linkId in readRsvp(doc).links));
    const takeDown = (linkId: string) => {
      // Taking a link down removes its key, and with it the answers nobody has opened yet.
      const waiting = useRsvpLinks.getState().answers.filter((a) => a.linkId === linkId && a.appliedAt === null).length;
      if (waiting > 0) {
        useRsvpLinks.setState({ problem: `${waiting} answer${waiting === 1 ? " sent" : "s sent"} through this link ${waiting === 1 ? "is" : "are"} not in your guest list yet. Add or delete ${waiting === 1 ? "it" : "them"} first, then take the link down.` });
        return;
      }
      return void confirm({
        title: "Take the RSVP link down?",
        body: "Whoever opens it next sees “This link is not live”. Answers already added to Guests stay.",
        action: "Take it down",
        tone: "danger",
      }).then((yes) => (yes ? useRsvpLinks.getState().takeDown(linkId) : undefined));
    };
    // Said before a link is made and beside any there are. A link lives by the date the account holds, so a
    // wedding that is not reaching the account, or whose day has gone, would hand out one that opens to "not live".
    const blocked = saved.tone === "warn" || saved.tone === "danger" ? (
      <p role="alert" className="text-sm text-danger">
        Your wedding is not saving to your account, so guests may not be able to open a reply link. {saved.detail} Press the warning at the top of the page to put it right.
      </p>
    ) : linksRunOut(doc.event.date) ? (
      <p role="alert" className="text-sm text-danger">
        Your wedding date is {longDate(doc.event.date)}, which has passed. Reply links stop working after the day, so guests cannot open one.{" "}
        <Link href="/settings?tab=wedding" className="underline">Change the date in Settings</Link> if it is wrong.
      </p>
    ) : null;
    if (!editing && (live.length > 0 || orphans.length > 0)) {
      return (
        <div className="space-y-3 text-sm">
          {blocked}
          {problem ? <p role="alert" className="text-danger">{problem}</p> : null}
          <p className="text-slate">Your guests can reply here. Each link keeps itself current as your list changes.</p>
          {live.map(({ settings, link }) => (
            <RsvpLinkCard
              key={settings.id}
              settings={settings}
              link={link}
              onChange={() => start(settings)}
              onTakeDown={() => takeDown(settings.id)}
            />
          ))}
          {orphans.map((l) => (
            <div key={l.linkId} className="flex items-center justify-between gap-2 rounded border border-charcoal/10 p-3">
              <span className="text-slate">A link that is live but no longer in your settings.</span>
              <Button onClick={() => takeDown(l.linkId)}>Take it down</Button>
            </div>
          ))}
          {blocked ? null : <Button onClick={() => start()}>Make another link</Button>}
        </div>
      );
    }

    if (!editing && blocked) return blocked;

    if (!editing) {
      return (
        <div className="text-sm">
          <p className="text-slate">I will set up a reply link for your guests. Here are the main parts; it takes a couple of minutes, and nothing is shared until you copy the link.</p>
          <ol className="mt-3 space-y-2.5">
            {HOW.map(([t, text], i) => (
              <li key={t} className="flex gap-2.5">
                <span aria-hidden className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-gold/20 text-xs">{i + 1}</span>
                <span><span className="font-medium text-charcoal">{t}.</span> <span className="text-slate">{text}</span></span>
              </li>
            ))}
          </ol>
          <div className="mt-4"><Button tone="primary" onClick={start}>Start</Button></div>
        </div>
      );
    }

    const d = draft!;
    return (
      <div className="space-y-4 text-sm">
        <p className="text-xs text-slate" aria-live="polite">Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>
        {step === 0 ? (
          <fieldset className="space-y-2">
            <legend className="font-medium text-charcoal">Who is this link for?</legend>
            <SelectField
              label="Who is it for"
              value={scopeValue(d.scope)}
              onChange={(v) => set(withScope(v, groups, subgroups))}
              options={[
                { value: "all", label: "Everyone" },
                { value: "a", label: sideLabel("a", doc.event) },
                { value: "b", label: sideLabel("b", doc.event) },
                ...Object.values(groups).map((g) => ({ value: `group:${g.id}`, label: `Group: ${g.name}` })),
                ...Object.values(subgroups).map((g) => ({ value: `subgroup:${g.id}`, label: `Subgroup: ${g.name}` })),
              ]}
            />
            <TextField label="A name for this link (only you see it)" value={d.name} onChange={(name) => set({ name })} />
            <p className="text-xs text-slate">
              Make one link for everyone, or one for each side or group. {a} and {b} can each send their own.
              {d.scope.kind === "group" || d.scope.kind === "subgroup" ? " Anyone not on your list who answers through it is put in that group." : ""}
            </p>
          </fieldset>
        ) : null}
        {step === 1 ? (
          <fieldset className="space-y-2">
            <legend className="font-medium text-charcoal">How do guests find themselves?</legend>
            <Segmented
              value={d.mode}
              onChange={(mode) => set({ mode })}
              options={[
                { value: "named", label: "Pick their name" },
                { value: "named-or-ask", label: "Name, or ask to be added" },
                { value: "open", label: "Anyone with the link" },
              ]}
            />
            <p className="text-xs text-slate">
              {d.mode === "named" ? "Only people on your list can answer. They search for their name. Anyone with the link could pick someone else’s name, so a changed answer always waits for your check." : d.mode === "open" ? "Anyone can answer and type their own name. Use this when you have no list yet." : "People on your list pick their name. Anyone else can ask to be added, and you check them first."}
            </p>
          </fieldset>
        ) : null}
        {step === 2 ? (
          <fieldset className="space-y-2">
            <legend className="font-medium text-charcoal">What do you want to ask?</legend>
            <Check label="What they eat or can’t eat" checked={d.fields.diet} onChange={(diet) => set({ fields: { ...d.fields, diet } })} />
            <Check label="Their postal address" checked={d.fields.address} onChange={(address) => set({ fields: { ...d.fields, address } })} />
            <Check label="A message to you" checked={d.fields.message} onChange={(message) => set({ fields: { ...d.fields, message } })} />
            <Check label="A “can’t say yet” button" checked={d.fields.cantSay} onChange={(cantSay) => set({ fields: { ...d.fields, cantSay } })} />
            <Check label="Allow a plus-one" checked={d.plusOnes.allowed > 0} onChange={(on) => set({ plusOnes: { ...d.plusOnes, allowed: on ? 1 : 0 } })} />
            <TextArea label="A line to open with (optional)" rows={2} value={d.intro} onChange={(intro) => set({ intro })} />
          </fieldset>
        ) : null}
        {step === 3 ? (
          <fieldset className="space-y-3">
            <legend className="font-medium text-charcoal">Is it more than one part of the day?</legend>
            <p className="text-xs text-slate">Skip this for a single day. Add events, like the ceremony and the evening, and each guest answers for the ones they are invited to. Set who is invited to each here; you can change one guest’s on their own card. Anyone invited only to parts without a meal is not counted for a seat or a plate.</p>
            {events.map((event, i) => (
              <div key={event.id} className="space-y-2 rounded border border-charcoal/10 p-3">
                <TextField label="Event" value={event.name} onChange={(name) => setEvents(events.map((e, j) => (j === i ? { ...e, name } : e)))} />
                <TextField label="When and where (optional)" value={event.when} onChange={(when) => setEvents(events.map((e, j) => (j === i ? { ...e, when } : e)))} />
                <Segmented
                  value={event.invited.kind === "side" ? event.invited.side : "all"}
                  onChange={(v) => setEvents(events.map((e, j) => (j === i ? { ...e, invited: v === "all" ? { kind: "all" } : { kind: "side", side: v } } : e)))}
                  options={[
                    { value: "all", label: "Everyone" },
                    { value: "a", label: sideLabel("a", doc.event) },
                    { value: "b", label: sideLabel("b", doc.event) },
                  ]}
                />
                <Check label="Guests eat a meal at this one" checked={event.meal} onChange={(meal) => setEvents(events.map((e, j) => (j === i ? { ...e, meal } : e)))} />
                <Button tone="danger" onClick={() => setEvents(events.filter((_, j) => j !== i))}>Remove {event.name || "event"}</Button>
              </div>
            ))}
            <Button onClick={() => setEvents([...events, { id: crypto.randomUUID(), name: "", when: "", invited: { kind: "all" }, meal: true }])}>Add an event</Button>
          </fieldset>
        ) : null}
        {step === 4 ? (
          <fieldset className="space-y-2">
            <legend className="font-medium text-charcoal">Any questions of your own?</legend>
            <RsvpQuestionsEditor questions={questions} events={events} onChange={setQuestions} />
          </fieldset>
        ) : null}
        {step === 5 ? (
          <fieldset className="space-y-2">
            <legend className="font-medium text-charcoal">When do you need replies by?</legend>
            <TextField label="Reply by (optional)" type="date" value={dayOf(d.closesAt)} onChange={(day) => set({ closesAt: endOfDay(day) })} />
            {d.closesAt ? (
              <Check label="After that, still accept answers and mark them late" checked={d.acceptsLate} onChange={(acceptsLate) => set({ acceptsLate })} />
            ) : null}
          </fieldset>
        ) : null}
        {step === 6 ? (
          <fieldset className="space-y-2">
            <legend className="font-medium text-charcoal">When answers arrive</legend>
            <Segmented
              value={d.apply}
              onChange={(apply) => set({ apply })}
              options={[
                { value: "check", label: "I check each first" },
                { value: "straight", label: "Add them for me" },
              ]}
            />
            <p className="text-xs text-slate">{d.apply === "check" ? "Nothing changes in Guests until you accept it." : "A first answer from someone on your list goes straight in. Anyone with the link could answer for a guest, so changes, strangers and plus-ones still wait for you."}</p>
          </fieldset>
        ) : null}
        {blocked}
        {problem || invalid ? <p role="alert" className="text-xs text-danger">{invalid ?? problem}</p> : null}
        <div className="flex justify-between gap-2">
          <Button onClick={() => (step === 0 ? (setDraft(null), setStep(-1)) : setStep(step - 1))}>{step === 0 ? "Cancel" : "Back"}</Button>
          {step < STEPS.length - 1 ? (
            <Button tone="primary" disabled={(step === 3 && events.some((e) => !e.name.trim())) || (step === 4 && questions.some((q) => !q.text.trim() || ((q.type === "one" || q.type === "many") && q.options.length < 2)))} onClick={() => setStep(step + 1)}>Next</Button>
          ) : (
            <Button tone="primary" disabled={busy || blocked !== null} onClick={() => void finish()}>{busy ? "Making…" : "Make my link"}</Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <SlideOver open={open} onClose={onClose} labelledBy={title}>
      <div className="flex h-full flex-col overflow-y-auto p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id={title} className="flex items-center gap-1.5 font-display text-xl text-charcoal"><Mail size={16} className="text-gold" aria-hidden /> Ask guests to reply</h2>
          <Button onClick={onClose}>Close</Button>
        </div>
        <div className="mt-4">{body()}</div>
      </div>
    </SlideOver>
  );
}

/** The Guests page's door to it. */
export function RsvpButton({ onOpen }: { onOpen: () => void }) {
  return <Button tone="primary" icon={Link2} onClick={onOpen}>Ask guests to reply</Button>;
}
