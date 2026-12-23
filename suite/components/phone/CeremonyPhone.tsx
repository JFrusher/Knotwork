"use client";

import { ToolUndo } from "@/components/shell/ToolUndo";
import { patchMoment } from "@/lib/ceremony/actions";
import { readCeremony } from "@/lib/model/slices";
import { useWriters } from "@/lib/model/useSuite";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

const FIELD = "w-full rounded border border-charcoal/15 bg-parchment px-2 py-2 text-base text-charcoal focus:border-gold";

/** The ceremony on a phone: the order of service, each part's words to read and change. */
export function CeremonyPhone() {
  const ceremony = useKnotworkStore((s) => readCeremony(s.doc));
  const { setCeremony } = useWriters();
  const latest = () => readCeremony(useKnotworkStore.getState().doc);

  return (
    <div className="mx-auto max-w-xl px-4 pt-6 pb-28">
      <ToolUndo />
      <h1 className="text-2xl">The ceremony</h1>
      <p className="mt-1 text-sm text-slate">The order of service and its words. The processional, music and printing are on a wider screen.</p>
      {ceremony.order.length === 0 ? <p className="mt-5 text-sm text-slate">No order of service yet. Start it on a wider screen.</p> : null}
      <ol className="mt-5 space-y-3">
        {ceremony.order.map((moment, index) => {
          const name = moment.title || `Part ${index + 1}`;
          return (
            <li key={moment.id}>
              <details className="rounded-xl border border-charcoal/10 bg-white p-3" open={index === 0}>
                <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-charcoal">
                  <span className="text-sm text-slate">{index + 1}.</span>
                  <span className="min-w-0 flex-1 truncate font-display text-lg">{name}</span>
                  {moment.words ? <span className="text-xs text-slate">has words</span> : null}
                </summary>
                <div className="mt-2 space-y-2">
                  <input
                    aria-label="What this part is called"
                    value={moment.title}
                    onChange={(event) => setCeremony(patchMoment(latest(), moment.id, { title: event.target.value }), { label: "a part's name" })}
                    className={FIELD}
                  />
                  <input
                    aria-label={`Whose words ${name} are`}
                    placeholder="Whose words, e.g. William Shakespeare"
                    value={moment.author}
                    onChange={(event) => setCeremony(patchMoment(latest(), moment.id, { author: event.target.value }), { label: "whose words" })}
                    className={FIELD}
                  />
                  <textarea
                    aria-label={`The words of ${name}`}
                    placeholder="The words: a reading, the vows"
                    rows={8}
                    value={moment.words}
                    onChange={(event) => setCeremony(patchMoment(latest(), moment.id, { words: event.target.value }), { label: "the words" })}
                    className={`${FIELD} font-display leading-relaxed`}
                  />
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
