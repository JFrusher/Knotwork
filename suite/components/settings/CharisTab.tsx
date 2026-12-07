"use client";

import { Panel, Check } from "@/components/ui/controls";
import { Remembered } from "@/components/charis/Remembered";
import { AREAS, LEVELS, type Area, type Allow } from "@/lib/assistant/allow";
import { setAllow, useAllow } from "@/lib/assistant/useAllow";

/**
 * How far Charis comes into this person's planning: her level, what she reads
 * and may change in each area, and whether she remembers. Each person's own,
 * kept in this browser: a partner on another device chooses for themselves.
 */
export function CharisTab() {
  const allow = useAllow();
  const set = (patch: Partial<Allow>) => setAllow({ ...allow, ...patch });
  const setArea = (key: "reads" | "changes", area: Area, on: boolean) => set({ [key]: { ...allow[key], [area]: on } });
  const changing = allow.level === "nudges" || allow.level === "full";

  return (
    <div className="space-y-8">
      <p className="max-w-2xl text-sm text-slate">
        These are yours, on this device. Whoever you plan with chooses their own. Guests and helpers are always sent to Charis as codes, never by name or contact
        details.
      </p>

      <Panel title="How much Charis does">
        <fieldset>
          <legend className="sr-only">How much Charis does</legend>
          <div className="space-y-2">
            {LEVELS.map((level) => (
              <label
                key={level.id}
                className={`flex cursor-pointer items-start gap-3 rounded border p-3 transition ${
                  allow.level === level.id ? "border-gold bg-gold/10" : "border-charcoal/10 hover:border-charcoal/25"
                }`}
              >
                <input
                  type="radio"
                  name="charis-level"
                  value={level.id}
                  checked={allow.level === level.id}
                  onChange={() => set({ level: level.id })}
                  className="mt-1 accent-[var(--color-gold)]"
                />
                <span>
                  <span className="block text-sm text-charcoal">{level.title}</span>
                  <span className="block text-xs text-slate">{level.says}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </Panel>

      {allow.level === "off" ? null : (
        <>
          <Panel title="What she reads and may change">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate">
                  <th scope="col" className="py-2 font-normal">Area</th>
                  <th scope="col" className="w-24 py-2 text-center font-normal">Reads</th>
                  <th scope="col" className="w-24 py-2 text-center font-normal">May change</th>
                </tr>
              </thead>
              <tbody>
                {AREAS.map((area) => (
                  <tr key={area.id} className="border-t border-charcoal/10">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">
                      <span className="block text-charcoal">{area.title}</span>
                      <span className="block text-xs text-slate">{area.reads}</span>
                    </th>
                    <td className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`Charis reads ${area.title}`}
                        checked={allow.reads[area.id]}
                        onChange={(e) => setArea("reads", area.id, e.target.checked)}
                        className="accent-[var(--color-gold)]"
                      />
                    </td>
                    <td className="text-center">
                      {/* She cannot change what she cannot see. */}
                      <input
                        type="checkbox"
                        aria-label={`Charis may change ${area.title}`}
                        checked={changing && allow.reads[area.id] && allow.changes[area.id]}
                        disabled={!changing || !allow.reads[area.id]}
                        onChange={(e) => setArea("changes", area.id, e.target.checked)}
                        className="accent-[var(--color-gold)] disabled:opacity-40"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-slate">
              {changing
                ? "Every change she offers is shown first. Nothing changes until you press Apply, and one undo takes it back."
                : "At Chat only she changes nothing, whatever is ticked here."}
            </p>
          </Panel>

          <Panel title="Remembering">
            <Check
              label="Keep what I ask her to remember, and use it in every answer"
              checked={allow.remember}
              onChange={(remember) => set({ remember })}
            />
            <p className="mt-2 text-xs text-slate">What she remembers is kept in the wedding, so both of you see it here and can forget any of it.</p>
            <Remembered />
          </Panel>
        </>
      )}
    </div>
  );
}
