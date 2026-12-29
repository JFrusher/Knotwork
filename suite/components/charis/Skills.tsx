"use client";

import { motion } from "framer-motion";
import { Armchair, Banknote, CalendarHeart, CalendarPlus, CircleCheck, ClipboardList, Clock, FileText, Heart, ListChecks, MessageCircle, Palette, PanelsTopLeft, PenLine, Send, Sparkles, Share, Users, Utensils, Waves, X, type LucideIcon } from "lucide-react";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { SKILLS, skillsFor, type SkillId } from "@/lib/assistant/skills";

/**
 * The couple's way to steer Charis: pick the skill for the job and she goes
 * straight to it, with the right part of the wedding and her instructions for
 * it, rather than working out what they meant. Faster, sharper, and it saves
 * their questions for the day.
 */
export const SKILL_ICON: Record<SkillId, LucideIcon> = {
  talk: MessageCircle,
  guests: Users,
  seating: Armchair,
  laying: Utensils,
  wishes: Sparkles,
  plan: ListChecks,
  do: CircleCheck,
  together: CalendarHeart,
  whatif: Waves,
  chase: Send,
  send: Share,
  money: Banknote,
  quote: FileText,
  day: Clock,
  timeline: CalendarPlus,
  jobs: ClipboardList,
  write: PenLine,
  breathe: Heart,
  website: PanelsTopLeft,
  style: Palette,
  // Never in the picker: the Binder asks for this one itself.
  binder: Clock,
};

/** Whether the wedding has the Tables tool, and so her skill for it. */
export const useLaysTables = () => useKnotworkStore((s) => !hiddenToolIds(s.doc).has("tables"));

/** Every skill but plain asking, which needs no picking. */
const pickable = (laysTables: boolean) => skillsFor(laysTables).filter((id) => id !== "talk");

/** A row of skills to start from. */
export function SkillChips({ onPick }: { onPick: (skill: SkillId) => void }) {
  const laysTables = useLaysTables();
  return (
    <div className="flex flex-wrap gap-1.5">
      {pickable(laysTables).map((id, i) => {
        const Icon = SKILL_ICON[id];
        return (
          <motion.button
            key={id}
            type="button"
            title={SKILLS[id].hint}
            onClick={() => onPick(id)}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.35 + i * 0.04, duration: 0.35 } }}
            whileHover={{ y: -1 }}
            className="flex items-center gap-1.5 rounded-xl border border-gold/30 bg-gradient-to-b from-white to-parchment px-2.5 py-1.5 text-xs text-charcoal transition-colors hover:border-gold"
          >
            <Icon size={13} className="text-gold" aria-hidden />
            {SKILLS[id].label}
          </motion.button>
        );
      })}
    </div>
  );
}

/** The skills a "/" in the composer could mean, as typed so far. */
export function slashMatches(draft: string, laysTables: boolean): SkillId[] {
  const typed = /^\/(\S*)$/.exec(draft)?.[1]?.toLowerCase();
  if (typed === undefined) return [];
  return pickable(laysTables).filter((id) => id.startsWith(typed) || SKILLS[id].label.toLowerCase().startsWith(typed));
}

/** "/" in the composer: the skills, to pick with a click, or Enter for the first. */
export function SlashMenu({ matches, onPick }: { matches: SkillId[]; onPick: (skill: SkillId) => void }) {
  if (matches.length === 0) return null;
  return (
    <motion.ul
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      role="listbox"
      aria-label="Skills"
      className="mb-2 max-h-64 overflow-y-auto rounded-2xl border border-charcoal/10 bg-white p-1 shadow-[0_12px_32px_-12px_rgb(28_25_23/0.35)]"
    >
      {matches.map((id, i) => {
        const Icon = SKILL_ICON[id];
        return (
          <li key={id} role="option" aria-selected={i === 0}>
            <button
              type="button"
              onClick={() => onPick(id)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left hover:bg-stone ${i === 0 ? "bg-stone/70" : ""}`}
            >
              <Icon size={15} className="shrink-0 text-gold" aria-hidden />
              <span className="text-sm text-charcoal">{SKILLS[id].label}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-slate">{SKILLS[id].hint}</span>
            </button>
          </li>
        );
      })}
    </motion.ul>
  );
}

/** The skill picked, in the composer, with a way to drop it. */
export function SkillPill({ skill, onClear }: { skill: SkillId; onClear: () => void }) {
  const Icon = SKILL_ICON[skill];
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mb-1.5 flex shrink-0 items-center gap-1 self-end rounded-full bg-gold/15 py-1 pr-1 pl-2 text-xs text-charcoal"
    >
      <Icon size={12} className="text-gold" aria-hidden />
      {SKILLS[skill].label}
      <button type="button" onClick={onClear} aria-label={`Stop using ${SKILLS[skill].label}`} className="grid size-4 place-items-center rounded-full hover:bg-gold/30">
        <X size={10} />
      </button>
    </motion.span>
  );
}

/** What she did on the way to an answer: done steps ticked, the current one alive. */
export function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="space-y-1" aria-live="polite">
      {steps.map((step, i) => {
        const current = i === steps.length - 1;
        return (
          <motion.li key={step} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 text-sm">
            <span
              aria-hidden
              className={`size-1.5 rounded-full ${current ? "animate-pulse bg-gold shadow-[0_0_8px_rgb(212_175_55/0.9)]" : "bg-gold/40"}`}
            />
            <span className={current ? "text-charcoal" : "text-slate/70"}>
              {step}
              {current ? "…" : ""}
            </span>
          </motion.li>
        );
      })}
    </ol>
  );
}
