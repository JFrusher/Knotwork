"use client";

import { Plus, Trash2, Wand2 } from "lucide-react";
import type { BudgetLine } from "@/lib/model/types";
import { newId } from "@/lib/model/ids";
import { planned, usualPlan } from "@/lib/money/plan";
import { Button } from "@/components/ui/controls";
import { NumberInput } from "@/components/ui/NumberInput";
import { EYEBROW } from "@/components/ui/eyebrow";
import { useCash } from "@/lib/money/useCash";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal tabular-nums focus:border-gold";

/** How the couple mean to split the budget: lines they can change, add and take away. */
export function BudgetPlan({
  plan,
  budget,
  write,
}: {
  plan: readonly BudgetLine[];
  budget: number | null;
  write: (plan: BudgetLine[], label: string) => void;
}) {
  const cash = useCash();
  const total = planned(plan);
  const change = (id: string, edit: Partial<BudgetLine>) => write(plan.map((line) => (line.id === id ? { ...line, ...edit } : line)), "the plan");

  return (
    <section aria-labelledby="plan" className="mt-10">
      <h2 id="plan" className={`mb-3 text-slate ${EYEBROW}`}>
        Plan
      </h2>
      {plan.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate">
          {budget ? (
            <Button icon={Wand2} onClick={() => write(usualPlan(budget), "the usual split")}>
              Split the budget the usual way
            </Button>
          ) : (
            <span>Put in a budget above to split it the usual way, or</span>
          )}
          <Button icon={Plus} onClick={() => write([{ id: newId("line"), what: "", amount: 0 }], "a plan line")}>
            Add a line
          </Button>
        </div>
      ) : (
        <>
          <ul className="flex max-w-xl flex-col gap-2">
            {plan.map((line) => (
              <li key={line.id} className="flex items-center gap-2">
                <input
                  // Keyed on the stored text, so an undo shows through.
                  key={line.what}
                  aria-label="What it is for"
                  defaultValue={line.what}
                  placeholder="What for"
                  onBlur={(event) => event.target.value !== line.what && change(line.id, { what: event.target.value.trim() })}
                  className={`${CONTROL} min-w-0 flex-1`}
                />
                <NumberInput
                  step={0.01}
                  label={`${line.what || "Line"}: amount`}
                  value={line.amount}
                  onCommit={(value) => change(line.id, { amount: value ?? 0 })}
                  className={`${CONTROL} w-28`}
                />
                <button
                  type="button"
                  aria-label={`Remove ${line.what || "this line"}`}
                  onClick={() => write(plan.filter((other) => other.id !== line.id), "a plan line")}
                  className="inline-flex size-11 items-center justify-center rounded text-slate hover:text-charcoal"
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-slate">
            <Button icon={Plus} onClick={() => write([...plan, { id: newId("line"), what: "", amount: 0 }], "a plan line")}>
              Add a line
            </Button>
            <span className="tabular-nums" aria-live="polite">
              Planned {cash(total)}
              {budget === null
                ? "."
                : total > budget
                  ? `, ${cash(total - budget)} more than the budget.`
                  : `, ${cash(budget - total)} of the budget not yet planned.`}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
