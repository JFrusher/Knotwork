"use client";

import { useEffect } from "react";
import { Panel, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { useWriters } from "@/lib/model/useSuite";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { wordsOf, type Words } from "@/lib/words/words";
import { CURRENCIES } from "@jfrusher/knotwork";
import { symbolOf } from "@/lib/money/pounds";

/** Who, when, where, and which English: the facts every tool reads. */
export function WeddingTab() {
  const event = useKnotworkStore((s) => s.doc.event);
  const { setEvent } = useWriters();
  const ready = useKnotworkStore((s) => s.status === "ready");
  // "Set the date" and "Add the venue" arrive naming the box they mean.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (ready && id) document.getElementById(`wedding-${id}`)?.focus();
  }, [ready]);
  if (!ready) return <div className="h-40 animate-pulse rounded-lg bg-stone" />;
  return (
      <Panel title="The wedding">
        <div className="grid gap-3 sm:grid-cols-2">
          {/* Each side of the family and every group shot is named after these. */}
          <TextField
            label="One of you"
            value={event.partners[0]}
            placeholder="Alex"
            onChange={(name) => setEvent({ partners: [name, event.partners[1]] })}
          />
          <TextField
            label="The other"
            value={event.partners[1]}
            placeholder="Sam"
            onChange={(name) => setEvent({ partners: [event.partners[0], name] })}
          />
          <TextField
            id="wedding-date"
            label="Date"
            type="date"
            value={event.date}
            onChange={(date) => setEvent({ date })}
          />
          <TextField
            id="wedding-venue"
            label="Venue"
            value={event.venueName}
            placeholder="The barn"
            onChange={(venueName) => setEvent({ venueName })}
          />
          <TextArea
            label="Its rooms and spaces, one a line: the Timeline and Seating offer them"
            value={event.rooms.join("\n")}
            onChange={(text) => setEvent({ rooms: text.split("\n") })}
          />
          <SelectField<Words>
            label="Words"
            value={wordsOf(event)}
            onChange={(words) => setEvent({ words })}
            options={[
              { value: "uk", label: "UK: order of service, colour" },
              { value: "us", label: "US: program, color" },
            ]}
          />
          <SelectField<NonNullable<typeof event.currency>>
            label="Money"
            value={event.currency ?? "GBP"}
            onChange={(currency) => setEvent({ currency })}
            options={CURRENCIES.map((code) => ({ value: code, label: `${symbolOf({ currency: code })} ${new Intl.DisplayNames(["en-GB"], { type: "currency" }).of(code)}` }))}
          />
        </div>
      </Panel>
  );
}
