"use client";

import { householdAddress } from "@/lib/guests/households";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { describe, type Item } from "@/lib/rsvp/apply";
import { acceptAnswers, discardAnswers, openAnswers } from "@/lib/rsvp/inbox";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { readEvents, readQuestions } from "@/lib/rsvp/settings";
import { readGuests } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { reportError } from "@/lib/sentry/report";

const WHY: Record<Item["kind"], string> = {
  reply: "",
  changed: "Already had an answer",
  new: "Not on your list",
  "plus-ones": "Brings guests",
};

/** Answers from guests waiting for the couple to look at, and nothing at all when there are none. */
export function RsvpInbox() {
  const doc = useKnotworkStore((s) => s.doc);
  const links = useRsvpLinks((s) => s.links);
  const answers = useRsvpLinks((s) => s.answers);
  const confirm = useConfirm();
  const [opened, setOpened] = useState<Awaited<ReturnType<typeof openAnswers>>>({ items: [], unreadable: [] });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    if (links) void openAnswers(doc, links, answers).then((result) => live && setOpened(result));
    return () => {
      live = false;
    };
  }, [doc, links, answers]);

  const { items, unreadable } = opened;
  if (items.length === 0 && unreadable.length === 0) return null;
  const guests = readGuests(doc);
  /** The address on file that this answer would write over, or empty. */
  const replaced = (item: Item) => {
    const guest = guests[item.guestId ?? ""];
    const held = guest ? householdAddress(guest, guests) : "";
    return held === item.answer.address ? "" : held.split("\n").join(", ");
  };
  const events = readEvents(doc);
  const questions = readQuestions(doc);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (cause) {
      reportError(cause, "replies inbox");
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };
  const discard = (which: Array<{ responseKey: string; submittedAt: string }>) =>
    void confirm({
      title: which.length === 1 ? "Delete this answer?" : `Delete ${which.length} answers?`,
      body: "They are removed for good. The guest can answer again from the link.",
      action: "Delete",
      tone: "danger",
    }).then((yes) => (yes ? run(() => discardAnswers(which)) : undefined));

  return (
    <section aria-labelledby="rsvp-inbox" className="mt-6 rounded border border-gold/40 bg-gold/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rsvp-inbox" className="text-lg text-charcoal">
          {items.length === 1 ? "1 reply waiting" : `${items.length} replies waiting`}
        </h2>
        {items.length > 1 ? (
          <Button tone="primary" disabled={busy} onClick={() => void run(() => acceptAnswers(items))}>
            Add all to my list
          </Button>
        ) : null}
      </div>
      <ul className="mt-3 divide-y divide-charcoal/10 text-sm">
        {items.map((item) => (
          <li key={`${item.responseKey}-${item.submittedAt}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-charcoal">
              {describe(item, guests)}
              {item.answer.events ? ` (${events.flatMap((e) => (item.answer.events?.[e.id] ? [`${e.name}: ${item.answer.events[e.id]}`] : [])).join(", ")})` : ""}
              {item.answer.plusOnes?.length ? ` and ${item.answer.plusOnes.length === 1 ? "1 guest" : `${item.answer.plusOnes.length} guests`}` : ""}
              {[WHY[item.kind], item.late ? "Late" : "", item.seated ? "Will give up their seat" : ""].filter(Boolean).map((why) => (
                <span key={why} className="ml-2 rounded bg-stone px-1.5 py-0.5 text-xs text-slate">{why}</span>
              ))}
            </span>
            {item.answer.diet || item.answer.message || item.answer.address || item.answer.plusOnes?.length ? (
              <dl className="basis-full text-xs text-slate">
                {item.answer.diet ? <div><dt className="inline">Eats: </dt><dd className="inline text-charcoal">{item.answer.diet}</dd></div> : null}
                {item.answer.plusOnes?.map((p, i) => <div key={i}><dt className="inline">Brings: </dt><dd className="inline text-charcoal">{p.name}{p.diet ? ` (${p.diet})` : ""}</dd></div>)}
                {item.answer.address ? <div><dt className="inline">Address: </dt><dd className="inline whitespace-pre-line text-charcoal">{item.answer.address}</dd>{replaced(item) ? <dd className="block">Replaces: {replaced(item)}</dd> : null}</div> : null}
                {item.answer.message ? <div><dt className="inline">Message: </dt><dd className="inline whitespace-pre-line text-charcoal">{item.answer.message}</dd></div> : null}
              </dl>
            ) : null}
            {item.answer.answers ? (
              <dl className="basis-full text-xs text-slate">
                {questions.flatMap((q) => {
                  const said = item.answer.answers?.[q.id];
                  return said ? [<div key={q.id}><dt className="inline">{q.text}: </dt><dd className="inline text-charcoal">{[said].flat().join(", ")}</dd></div>] : [];
                })}
              </dl>
            ) : null}
            <span className="flex gap-2">
              <Button disabled={busy} onClick={() => void run(() => acceptAnswers([item]))}>Add to my list</Button>
              <Button tone="danger" disabled={busy} onClick={() => discard([item])}>Delete</Button>
            </span>
          </li>
        ))}
      </ul>
      {unreadable.length > 0 ? (
        <p role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-danger">
          {unreadable.length === 1 ? "1 answer" : `${unreadable.length} answers`} could not be opened. They came from a link that has since been taken down or replaced.
          <Button tone="danger" disabled={busy} onClick={() => discard(unreadable)}>Delete {unreadable.length === 1 ? "it" : "them"}</Button>
        </p>
      ) : null}
      {problem ? <p role="alert" className="mt-2 text-xs text-danger">{problem}</p> : null}
    </section>
  );
}
