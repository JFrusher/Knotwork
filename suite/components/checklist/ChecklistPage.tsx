"use client";

import { useWords } from "@/lib/words/useWords";
import { say } from "@/lib/words/words";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, ListPlus, Plus, Trash2 } from "lucide-react";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { personName, readCrew, readGuests } from "@/lib/model/slices";
import { useHelperLinks } from "@/lib/helpers/links";
import { addTask, assigneeNames, patchJob, removeJob, setJobStatus, toggleAssignment } from "@/lib/model/crewActions";
import type { Crew, Job } from "@/lib/model/types";
import { checklist, isTask, USUAL_TASKS, withUsualTasks } from "@/lib/checklist/checklist";
import { barErrands, withErrandDone, type Errand } from "@/lib/checklist/barErrands";
import { longDate, todayIso } from "@/lib/dates";
import { Button, Empty } from "@/components/ui/controls";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { JobLinksField, JobLinksLine } from "@/components/jobs/JobLinks";
import { EYEBROW } from "@/components/ui/eyebrow";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";

/** Every change starts from the wedding as it is now, not as it was at the last render. */
function write(change: (crew: Crew) => Crew, label: string) {
  const { doc, setSlice } = useKnotworkStore.getState();
  setSlice("crew", change(readCrew(doc)), { label });
}

/**
 * What to have done before the day: the crew's jobs with no block, each with
 * a date to be done by and, if not the couple's own, who is doing it. The jobs
 * on the day are Delegation's, and so are the people and teams themselves.
 */
export function ChecklistPage() {
  const status = useKnotworkStore((s) => s.status);
  const doc = useKnotworkStore((s) => s.doc);
  const today = todayIso();
  const words = useWords();
  const ticks = useHelperLinks((s) => s.ticks);
  // Held here, not in the row: a new date or a tick moves a row to another section, which remounts it.
  const [openIds, setOpenIds] = useState<string[]>([]);

  const stored = readCrew(doc);
  // Someone who is also a guest goes by the guest list's spelling, as in Delegation.
  const guests = readGuests(doc);
  const crew = { ...stored, people: stored.people.map((person) => ({ ...person, name: personName(person, guests) })) };
  const list = useMemo(() => checklist(readCrew(doc), today), [doc, today]);
  const errands = useMemo(() => barErrands(doc), [doc]);
  const missing = useMemo(() => {
    const have = new Set(readCrew(doc).jobs.filter(isTask).map((task) => task.label.trim().toLowerCase()));
    return USUAL_TASKS.filter((task) => !have.has(say(task.label, words).toLowerCase())).length;
  }, [doc, words]);

  if (status !== "ready") return <div className="mx-auto mt-10 h-40 max-w-4xl animate-pulse rounded-lg bg-stone" />;

  const date = doc.event.date;
  const total = list.overdue.length + list.comingUp.length + list.later.length + list.undated.length + list.done.length;
  const sections: Array<{ title: string; tasks: Job[]; late?: boolean }> = [
    { title: "Late", tasks: list.overdue, late: true },
    { title: "In the next 30 days", tasks: list.comingUp },
    { title: "Later", tasks: list.later },
    { title: "No date", tasks: list.undated },
  ];

  const rowProps = (task: Job) => ({
    task,
    crew,
    tickedBy: ticks[task.id],
    open: openIds.includes(task.id),
    toggle: () => setOpenIds((ids) => (ids.includes(task.id) ? ids.filter((id) => id !== task.id) : [...ids, task.id])),
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <ToolUndo />

      <h1 className="font-display text-3xl text-charcoal">Checklist</h1>
      <p className="mt-1 text-sm text-slate">
        What to have done before the day, and who is doing it. The jobs on the day itself are in{" "}
        <Link href="/delegation" className="underline">
          Delegation
        </Link>
        .
      </p>

      <NewTask />

      {missing > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate">
          <Button icon={ListPlus} onClick={() => write(() => withUsualTasks(useKnotworkStore.getState().doc, words, today), "the usual tasks")}>
            Add the usual tasks
          </Button>
          <span>
            {missing} things most weddings have to do,{" "}
            {date ? `dated back from ${longDate(date)}. Any date already gone becomes two weeks from today` : "undated until the wedding has a date"}.
          </span>
        </div>
      ) : null}

      {total === 0 ? (
        <div className="mt-10">
          <Empty>No tasks yet. Add one above, or start from the usual ones.</Empty>
        </div>
      ) : (
        <div data-tour="checklist.list" className="mt-8 space-y-8">
          {sections
            .filter((section) => section.tasks.length > 0)
            .map((section) => (
              <section key={section.title} aria-labelledby={`tasks-${section.title}`}>
                <h2
                  id={`tasks-${section.title}`}
                  className={`mb-2 ${section.late ? "text-danger" : "text-slate"} ${EYEBROW}`}
                >
                  {section.title}
                </h2>
                <ul className="divide-y divide-charcoal/10 rounded-lg border border-charcoal/10 bg-parchment">
                  {section.tasks.map((task) => (
                    <TaskRow key={task.id} {...rowProps(task)} />
                  ))}
                </ul>
              </section>
            ))}
          {list.done.length > 0 ? (
            <details>
              <summary className={`cursor-pointer text-slate ${EYEBROW}`}>
                Done ({list.done.length})
              </summary>
              <ul className="mt-2 divide-y divide-charcoal/10 rounded-lg border border-charcoal/10 bg-parchment">
                {list.done.map((task) => (
                  <TaskRow key={task.id} {...rowProps(task)} />
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      )}

      {errands.length > 0 ? (
        <section aria-labelledby="tasks-bar" className="mt-8">
          <h2 id="tasks-bar" className={`mb-2 text-slate ${EYEBROW}`}>
            From the Bar
          </h2>
          <ul className="divide-y divide-charcoal/10 rounded-lg border border-charcoal/10 bg-parchment">
            {errands.map((errand) => (
              <ErrandRow key={errand.id} errand={errand} />
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate">
            Worked out from the{" "}
            <Link href="/bar" className="underline">
              Bar
            </Link>
            &rsquo;s shopping list, so they change when it does.
          </p>
        </section>
      ) : null}
    </div>
  );
}

/** One of the Bar's errands: ticked here, worked out there. */
function ErrandRow({ errand }: { errand: Errand }) {
  const toggle = () => {
    const { doc } = useKnotworkStore.getState();
    write((crew) => withErrandDone(crew, errand.id, !errand.done, barErrands(doc)), errand.done ? "an errand undone" : "an errand done");
  };
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-2">
      <input type="checkbox" aria-label={`${errand.label}: done`} checked={errand.done} onChange={toggle} />
      <span className={`min-w-48 flex-1 text-sm ${errand.done ? "text-slate line-through" : "text-charcoal"}`}>{errand.label}</span>
      <span className="text-sm text-slate">{errand.dueOn ? `By ${longDate(errand.dueOn)}` : "No date yet"}</span>
    </li>
  );
}

function NewTask() {
  const [label, setLabel] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [open, setOpen] = useState(false);
  const add = () => {
    if (!label.trim()) return;
    write((crew) => addTask(crew, label, dueOn), "a task");
    setLabel("");
    setDueOn("");
  };
  if (!open) {
    return (
      <div className="mt-6">
        <Button icon={Plus} onClick={() => setOpen(true)}>
          Add a task
        </Button>
      </div>
    );
  }
  return (
    <form
      aria-label="Add a task"
      className="mt-6 flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <label className="flex flex-col gap-1 text-xs text-slate">
        Task
        <input autoFocus value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Book the cake tasting" className={`${CONTROL} w-72`} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-slate">
        Done by
        <input type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} className={CONTROL} />
      </label>
      <button
        type="submit"
        disabled={!label.trim()}
        className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal hover:bg-gold/25 disabled:opacity-40"
      >
        Add
      </button>
    </form>
  );
}

/** One line to read; opened by its name to change who, what, where and when. */
function TaskRow({ task, crew, tickedBy, open, toggle }: { task: Job; crew: Crew; tickedBy: string | undefined; open: boolean; toggle: () => void }) {
  const done = task.status === "done";
  const names = assigneeNames(crew, task);
  return (
    <li data-charis={`job:${task.id}`} className="flex flex-wrap items-center gap-x-3 px-4">
      <input
        type="checkbox"
        aria-label={`${task.label}: done`}
        checked={done}
        onChange={() => write((crew) => setJobStatus(crew, task.id, done ? "todo" : "done"), done ? "a task undone" : "a task done")}
      />
      <button type="button" aria-expanded={open} onClick={toggle} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 text-left">
        <span className="min-w-0 flex-1">
          <span className={`block text-sm ${done ? "text-slate line-through" : "text-charcoal"}`}>{task.label}</span>
          <span className="block text-xs text-slate">{[task.dueOn ? `By ${longDate(task.dueOn)}` : "No date", ...names].join(" · ")}</span>
        </span>
        {open ? <ChevronDown size={16} aria-hidden className="shrink-0 text-slate" /> : <ChevronRight size={16} aria-hidden className="shrink-0 text-slate" />}
      </button>
      <div className="w-full">
        <JobLinksLine links={task.links} />
      </div>
      {tickedBy !== undefined ? (
        <p className="w-full pb-2 text-xs text-slate">
          ✓ Ticked done on their link by {crew.people.find((person) => person.id === tickedBy)?.name ?? "a helper"}
        </p>
      ) : null}
      {open ? (
        <div className="w-full space-y-3 pb-3 text-xs text-slate">
          <div className="flex flex-wrap items-center gap-3">
            <input
              // Keyed on the stored label, so an undo shows through.
              key={task.label}
              aria-label="Task"
              defaultValue={task.label}
              onBlur={(event) => {
                const label = event.target.value.trim();
                if (label && label !== task.label) write((crew) => patchJob(crew, task.id, { label }), "a task");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className={`${CONTROL} min-w-48 flex-1`}
            />
            <input
              // Written on leaving, as the name is: a half-typed year is a date too, and would move the row.
              key={task.dueOn}
              type="date"
              aria-label={`${task.label}: done by`}
              defaultValue={task.dueOn}
              onBlur={(event) => {
                const dueOn = event.target.value;
                if (dueOn !== task.dueOn) write((crew) => patchJob(crew, task.id, { dueOn }), "a task's date");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className={CONTROL}
            />
            <button
              type="button"
              aria-label={`Remove “${task.label}”`}
              title="Remove. Undo brings it back."
              onClick={() => write((crew) => removeJob(crew, task.id), "removing a task")}
              className="rounded p-1.5 text-slate transition hover:bg-stone hover:text-danger"
            >
              <Trash2 size={15} aria-hidden />
            </button>
          </div>
          <Who task={task} crew={crew} />
          <JobLinksField links={task.links} onChange={(links) => write((current) => patchJob(current, task.id, { links }), "what and where")} />
        </div>
      ) : null}
    </li>
  );
}

/** Who is doing a task: a team, people, or both. Nobody is the couple's own. */
function Who({ task, crew }: { task: Job; crew: Crew }) {
  return (
    <fieldset className="w-full">
      <legend>
        Who<span className="sr-only"> is doing “{task.label}”</span>
      </legend>
      {crew.teams.length === 0 && crew.people.length === 0 ? (
        <p className="mt-2">
          Nobody to pick yet.{" "}
          <Link href="/delegation" className="underline">
            Add people in Delegation
          </Link>
          .
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          {crew.teams.length > 0 ? (
            <label className="flex items-center gap-2">
              Team
              <select
                value={task.teamId ?? ""}
                onChange={(event) => write((current) => patchJob(current, task.id, { teamId: event.target.value || null }), "who is on a task")}
                className={CONTROL}
              >
                <option value="">No team</option>
                {crew.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {crew.people.map((person) => (
            <label key={person.id} className="flex min-h-6 items-center gap-1.5 text-sm text-charcoal">
              <input
                type="checkbox"
                checked={task.personIds.includes(person.id)}
                onChange={() => write((current) => toggleAssignment(current, task.id, person.id), "who is on a task")}
              />
              {person.name}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
