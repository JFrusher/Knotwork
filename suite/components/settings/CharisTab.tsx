"use client";

import { useState } from "react";
import Link from "next/link";
import { Panel, Check, Button, SelectField, TextField } from "@/components/ui/controls";
import { Remembered } from "@/components/charis/Remembered";
import { AREAS, LEVELS, type Area, type Allow } from "@/lib/assistant/allow";
import { setAllow, useAllow } from "@/lib/assistant/useAllow";
import { setOwnKey, useOwnKey, type OwnKey } from "@/lib/assistant/useOwnKey";
import { weddingForAI } from "@/lib/model/forYourAI";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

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

          <OwnKeyPanel />
        </>
      )}

      <YourOwnAIPanel />
    </div>
  );
}

/** The wedding as text for any AI, and the way to connect Claude or ChatGPT. */
function YourOwnAIPanel() {
  const raw = useKnotworkStore((s) => s.raw);
  const [copied, setCopied] = useState(false);
  return (
    <Panel title="Take your wedding to your own AI">
      <p className="text-sm text-slate">
        Copy your wedding as text to paste into any AI: names, replies, tables, the day and your tasks. Contact details, dietary needs and
        notes are left out.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => void navigator.clipboard.writeText(weddingForAI(raw)).then(() => setCopied(true))}>
          {copied ? "Copied" : "Copy my wedding"}
        </Button>
        <Link href="/connect" className="text-sm underline underline-offset-2 hover:text-charcoal">
          Or connect Claude or ChatGPT
        </Link>
      </div>
    </Panel>
  );
}

const SERVICES: Array<{ value: OwnKey["kind"]; label: string }> = [
  { value: "groq", label: "Groq" },
  { value: "anthropic", label: "Anthropic (Claude)" },
  { value: "openai", label: "OpenAI, or any service that works like it" },
];

/** Charis on the person's own account with an AI service: no daily limit, and they choose the model. */
function OwnKeyPanel() {
  const saved = useOwnKey();
  const [kind, setKind] = useState<OwnKey["kind"]>("groq");
  const [key, setKey] = useState("");
  const [base, setBase] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("");
  const draft: OwnKey =
    kind === "groq" ? { kind, key } : kind === "anthropic" ? { kind, key, model: model || "claude-opus-5-5" } : { kind, key, base, model };
  const ready = key.trim() !== "" && (kind !== "openai" || (base.trim() !== "" && model.trim() !== ""));

  return (
    <Panel title="Your own AI key">
      <p className="text-xs text-slate">
        Optional. With your own key Charis has no daily limit, and the service bills you. The key stays in this browser. It goes with each question to
        Knotwork&rsquo;s server, which passes it on to that service and keeps nothing.
      </p>
      {saved ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="text-charcoal">
            Using your {SERVICES.find((service) => service.value === saved.kind)!.label} key, ending {saved.key.slice(-4)}
            {"model" in saved ? `, model ${saved.model}` : ""}.
          </span>
          <Button tone="danger" onClick={() => setOwnKey(null)}>
            Remove key
          </Button>
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <SelectField label="Service" value={kind} onChange={setKind} options={SERVICES} />
          <TextField label="Key" type="password" value={key} onChange={setKey} />
          {kind === "openai" ? <TextField label="Address (https)" value={base} onChange={setBase} /> : null}
          {kind === "groq" ? null : (
            <TextField label="Model" value={model} onChange={setModel} placeholder={kind === "anthropic" ? "claude-opus-5-5" : "gpt-5"} />
          )}
          <div className="sm:col-span-2">
            <Button
              tone="primary"
              disabled={!ready}
              onClick={() => {
                setOwnKey({ ...draft, key: draft.key.trim() });
                setKey("");
              }}
            >
              Use this key
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
