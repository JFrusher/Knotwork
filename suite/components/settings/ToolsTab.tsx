"use client";

import { useSay } from "@/lib/words/useWords";
import { Plus } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { shownTools, withTool } from "@/lib/model/toolbox";
import { TOOLS, type Tool } from "@/lib/tools";
import { Button, Check, Panel, SelectField } from "@/components/ui/controls";
import { useSiteLink } from "@/lib/site/link";
import { useStore as useSeatingStore } from "@/apps/seating/store/useStore";
import { toDisplay } from "@/apps/seating/utils/units";
import { DEFAULT_CHAIR_CM } from "@/apps/seating/utils/seatPositions";

/**
 * The tools this wedding uses, each with what it is for, and Add or Remove.
 *
 * The choice is kept in the wedding, so whoever it is planned with sees the
 * same tools. Removing one hides it and nothing more: what was made in it is
 * kept, and is there again when it is added back. Either is one step on the
 * wedding's history.
 */
export function ToolsTab({ previews }: { previews: string[] }) {
  const say = useSay();
  const shown = useKnotworkStore((s) => shownTools(s.doc));
  // The store refuses a write before the wedding is read; say so by being off.
  const ready = useKnotworkStore((s) => s.status === "ready");
  const setSlice = useKnotworkStore((s) => s.setSlice);
  const live = useSiteLink((s) => Boolean(s.link));

  const choose = (tool: Tool, show: boolean) =>
    setSlice("tools", withTool(useKnotworkStore.getState().raw, tool.id, show), {
      label: `${show ? "adding" : "removing"} ${tool.name}`,
    });

  return (
    <div className="space-y-8">
      <Panel title="Tools">
    <p className="text-sm text-slate">The tools this wedding uses. Whoever you plan it with sees the same ones.</p>
    <ul className="mt-4 space-y-3">
      {TOOLS.filter((tool) => !tool.preview || previews.includes(tool.id) || shown.includes(tool)).map((tool) => {
        const on = shown.includes(tool);
        return (
          <li key={tool.id} className={`${tool.tokens} flex items-center gap-3 rounded border border-charcoal/10 bg-stone/40 p-3`}>
            <tool.icon size={18} aria-hidden className="shrink-0 text-[var(--accent-bright)]" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-charcoal">
                {tool.name}
                {tool.isNew && !on ? <span className="ml-2 rounded-full bg-charcoal px-2 py-0.5 text-xs text-parchment">New</span> : null}
              </p>
              <p className="text-xs text-slate">{say(tool.tagline)}</p>
              {tool.id === "website" && live ? (
                <p className="mt-1 text-xs text-charcoal">Guests can open your website now, and removing the tool leaves it up. To stop that, take it down on the Website page first.</p>
              ) : null}
            </div>
            {on ? (
              <Button onClick={() => choose(tool, false)} disabled={!ready}>
                Remove<span className="sr-only"> {tool.name}</span>
              </Button>
            ) : (
              <Button tone="primary" icon={Plus} onClick={() => choose(tool, true)} disabled={!ready}>
                Add<span className="sr-only"> {tool.name}</span>
              </Button>
            )}
          </li>
        );
      })}
    </ul>
    <p className="mt-4 text-xs text-slate">
      Removing a tool only hides it. Everything made in it is kept, and is there again when you add it back.
    </p>
      </Panel>
      <SeatingChoices />
    </div>
  );
}

/**
 * Seating's plain choices. The grid and the scale stay on Seating's own
 * toolbar: they need the plan on screen.
 */
function SeatingChoices() {
  const settings = useSeatingStore((s) => s.settings);
  const updateSettings = useSeatingStore((s) => s.updateSettings);
  const say = useSay();
  const units = settings.unitSystem || "metric";
  const chair = settings.chairSizeUnits || DEFAULT_CHAIR_CM;
  return (
    <Panel title="Seating">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField<"metric" | "imperial">
          label="Measurement units"
          value={units}
          onChange={(unitSystem) => updateSettings({ unitSystem })}
          options={[
            { value: "metric", label: "Metric (m, cm)" },
            { value: "imperial", label: "Imperial (ft, in)" },
          ]}
        />
        <SelectField<"table" | "seat">
          label="New tables default to"
          value={settings.defaultSeatMode}
          onChange={(defaultSeatMode) => updateSettings({ defaultSeatMode })}
          options={[
            { value: "table", label: "Guests by table" },
            { value: "seat", label: "Guests by seat" },
          ]}
        />
        <SelectField<string>
          label="Chair size"
          value={String(chair)}
          onChange={(cm) => updateSettings({ chairSizeUnits: Number(cm) })}
          options={CHAIR_SIZES.map((cm) => ({ value: String(cm), label: toDisplay(cm, units).label }))}
        />
      </div>
      <div className="mt-4 space-y-2">
        <Check label="Show chairs around tables" checked={settings.showChairs ?? true} onChange={(showChairs) => updateSettings({ showChairs })} />
        <Check label="Show dietary badges" checked={settings.showDietaryBadges} onChange={(showDietaryBadges) => updateSettings({ showDietaryBadges })} />
        <Check label={say("Show group colours")} checked={settings.showGroupColours} onChange={(showGroupColours) => updateSettings({ showGroupColours })} />
      </div>
    </Panel>
  );
}

/** 25 cm to 90 cm, as Seating's stepper had them. */
const CHAIR_SIZES = Array.from({ length: 14 }, (_, i) => 25 + i * 5);
