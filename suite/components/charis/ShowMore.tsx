"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Burst } from "./Burst";
import { Check, Phone } from "lucide-react";
import type { Knotwork } from "@jfrusher/knotwork";
import { CopyButton } from "@/components/guests/CopyButton";
import { mayChange } from "@/lib/assistant/allow";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { useAllow } from "@/lib/assistant/useAllow";
import { coming, resolveMembers } from "@/lib/cast/resolve";
import { checklist, isTask } from "@/lib/checklist/checklist";
import { longDate, todayIso } from "@/lib/dates";
import { useHelperLinks } from "@/lib/helpers/links";
import { formatClock } from "@/lib/minutes";
import { assigneeNames, patchJob, setJobStatus, toggleAssignment } from "@/lib/model/crewActions";
import { dietaryLabel, dietaryNeeds } from "@/lib/model/dietary";
import { SLOT_LABELS, viewLinks } from "@/lib/model/jobLinks";
import { dayPlaces, guestName, personName, readCast, readCrew, readGuests, readSeating, readShots } from "@/lib/model/slices";
import type { Crew, Guest, Job } from "@/lib/model/types";
import { households, reminder, waitingGuests } from "@/lib/rsvp/chase";
import { useReplies } from "@/lib/rsvp/useReplies";
import { readEvents } from "@/lib/rsvp/settings";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { CHAPTERS, GUIDES, type ChapterId } from "@/lib/tour/steps";
import { useTourIfAny } from "@/lib/tour/useTour";
import { Action, Card } from "./ShowCard";

/** The cards for tasks, replies, a household, a job and the group photos. Drawn here from the wedding, as the others are. */

const listOf = (names: string[]) => new Intl.ListFormat("en-GB").format(names);
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Rows that arrive one after another, divided by a hairline. */
function Rows({ children }: { children: ReactNode }) {
  return (
    <motion.ul initial="hidden" animate="shown" transition={{ staggerChildren: 0.06 }} className="divide-y divide-charcoal/10">
      {children}
    </motion.ul>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <motion.li variants={{ hidden: { opacity: 0, x: -8 }, shown: { opacity: 1, x: 0 } }} className="flex flex-wrap items-center gap-2.5 py-1.5 text-sm text-charcoal">
      {children}
    </motion.li>
  );
}

/** Filled with a little spring when something is done. */
function Ticked({ done }: { done: boolean }) {
  return (
    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border transition ${done ? "border-charcoal bg-charcoal text-parchment" : "border-charcoal/30"}`}>
      {done ? (
        <motion.span initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
          <Check size={12} />
        </motion.span>
      ) : null}
    </span>
  );
}

const Pill = ({ children }: { children: ReactNode }) => <span className="shrink-0 rounded-full bg-stone px-2 py-0.5 text-[0.7rem] text-slate">{children}</span>;

/** Every change starts from the wedding as it is now. */
function write(change: (crew: Crew) => Crew, label: string) {
  const { doc, setSlice } = useKnotworkStore.getState();
  setSlice("crew", change(readCrew(doc)), { label: `Charis: ${label}` });
}

const TASKS_SHOWN = 5;

/** The open tasks, soonest first: tick one off, give it to someone, pick its day. */
export function Tasks({ doc, onGo }: { doc: Knotwork; onGo: () => void }) {
  const may = mayChange(useAllow(), "checklist");
  const list = checklist(readCrew(doc), todayIso());
  const open = [...list.overdue, ...list.comingUp, ...list.later, ...list.undated];
  // Held from when the card arrived, so one ticked here stays to be seen and unticked.
  const [held] = useState(() => open.slice(0, TASKS_SHOWN).map((task) => task.id));
  const crew = readCrew(doc);
  const tasks = held.flatMap((id) => crew.jobs.find((job) => job.id === id && isTask(job)) ?? []);
  const more = open.filter((task) => !held.includes(task.id)).length;
  const detail = [list.overdue.length ? `${list.overdue.length} late` : "", `${open.length} to do`].filter(Boolean).join(", ");
  return (
    <Card href="/checklist" title="Your tasks" detail={detail} onGo={onGo}>
      {open.length === 0 && tasks.length > 0 ? <Burst /> : null}
      {tasks.length === 0 ? <p className="text-sm text-slate">Nothing left to do.</p> : null}
      <Rows>
        {tasks.map((task) => (
          <TaskRow key={task.id} task={task} crew={crew} may={may} late={list.overdue.some((other) => other.id === task.id)} />
        ))}
      </Rows>
      {more > 0 ? <p className="mt-1.5 text-xs text-slate">and {more} more</p> : null}
    </Card>
  );
}

function TaskRow({ task, crew, may, late }: { task: Job; crew: Crew; may: boolean; late: boolean }) {
  const done = task.status === "done";
  const who = assigneeNames(crew, task);
  const due = task.dueOn ? `${late ? "Late, was due" : "By"} ${longDate(task.dueOn)}` : "No date";
  return (
    <Row>
      {may ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`${task.label}: done`}
          onClick={() => write((current) => setJobStatus(current, task.id, done ? "todo" : "done"), done ? "a task undone" : "a task done")}
          className="-m-2 grid min-h-9 min-w-9 place-items-center"
        >
          <Ticked done={done} />
        </button>
      ) : (
        <Ticked done={done} />
      )}
      <span className="min-w-0 flex-1">
        <span className={`block truncate transition ${done ? "text-slate line-through" : ""}`}>{task.label}</span>
        <span className={`block text-xs ${late && !done ? "text-warn" : "text-slate"}`}>{[who.join(", ") || "Nobody yet", due].join(" · ")}</span>
      </span>
      {may && !done ? (
        <span className="flex w-full flex-wrap gap-2 pl-7">
          {who.length === 0 ? (
            <select
              aria-label={`${task.label}: give to`}
              value=""
              onChange={(event) => {
                const id = event.target.value;
                if (crew.teams.some((team) => team.id === id)) write((current) => patchJob(current, task.id, { teamId: id }), "who is on a task");
                else write((current) => toggleAssignment(current, task.id, id), "who is on a task");
              }}
              className="min-h-9 rounded-full border border-charcoal/15 bg-parchment px-2 text-xs"
            >
              <option value="" disabled>
                Give to…
              </option>
              {[...crew.people, ...crew.teams].map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          ) : null}
          <input
            type="date"
            aria-label={`${task.label}: done by`}
            value={task.dueOn}
            onChange={(event) => write((current) => patchJob(current, task.id, { dueOn: event.target.value }), "a task's date")}
            className="min-h-9 rounded-full border border-charcoal/15 bg-parchment px-2 text-xs"
          />
        </span>
      ) : null}
    </Row>
  );
}

/** Who has not replied, a household at a time; with a published reply link, a reminder carrying theirs. */
export function Waiting({ doc, onGo }: { doc: Knotwork; onGo: () => void }) {
  const { heard, replyLink, wait } = useReplies(doc);
  const rows = households(waitingGuests(Object.values(readGuests(doc)), heard)).map((members) => ({ members, url: replyLink(members) }));
  const count = rows.reduce((sum, row) => sum + row.members.length, 0);
  const listed = Object.keys(readGuests(doc)).length > 0;
  if (wait) {
    return (
      <Card href="/guests" title="Still to reply" detail="" onGo={onGo}>
        <p className="text-sm text-slate">{wait}</p>
      </Card>
    );
  }
  return (
    <Card href="/guests" title="Still to reply" detail={!listed ? "No guests yet" : count === 0 ? "Everyone has replied" : `${plural(count, "guest")}, ${plural(rows.length, "household")}`} onGo={onGo}>
      {count === 0 ? (
        listed ? <Burst /> : null
      ) : (
        <>
          {/* Focusable, so a long list scrolls from the keyboard even with no buttons in it. */}
          <div className="max-h-64 overflow-y-auto" tabIndex={0} role="group" aria-label="Who has not replied">
            <Rows>
              {rows.map(({ members, url }) => (
                <Row key={members[0]!.id}>
                  <span className="min-w-0 flex-1">{listOf(members.map(guestName))}</span>
                  {url ? <CopyButton text={reminder(members, url)} label="Copy reminder" /> : null}
                </Row>
              ))}
            </Rows>
          </div>
          {rows.some((row) => row.url) ? null : (
            <p className="mt-2 text-xs text-slate">
              With a reply link from the Guests page, each reminder carries their own.
            </p>
          )}
        </>
      )}
    </Card>
  );
}

const SAID = { confirmed: "Coming", declined: "Not coming", pending: "No reply" } as const;

/** Everyone who shares an invitation: what each said, where they sit, what they eat. */
export function Household({ doc, id, onGo }: { doc: Knotwork; id: string | undefined; onGo: () => void }) {
  const guests = readGuests(doc);
  const guest = id ? guests[id] : undefined;
  if (!guest) return null;
  const seating = readSeating(doc);
  const members: Guest[] = guest.familyId ? Object.values(guests).filter((other) => other.familyId === guest.familyId) : [guest];
  const name = (guest.familyId && seating.families[guest.familyId]?.name) || listOf(members.map(guestName));
  const events = readEvents(doc);
  return (
    <Card href="/guests" title={name} detail={plural(members.length, "guest")} onGo={onGo}>
      <Rows>
        {members.map((member) => {
          const table = member.assignedTableId ? seating.tables[member.assignedTableId]?.label : undefined;
          const yes = events.filter((event) => member.rsvpEvents?.[event.id] === "yes").map((event) => event.name);
          return (
            <Row key={member.id}>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{guestName(member)}</span>
                <span className="block text-xs text-slate">{[table ?? "No table yet", ...yes].join(" · ")}</span>
              </span>
              {dietaryNeeds(member).map((key) => <Pill key={key}>{dietaryLabel(key)}</Pill>)}
              <Pill>{SAID[member.rsvpStatus]}</Pill>
            </Row>
          );
        })}
      </Rows>
    </Card>
  );
}

/** One job on the day: when, who has it, what it is done with and where. */
export function JobCard({ doc, id, onGo }: { doc: Knotwork; id: string | undefined; onGo: () => void }) {
  const crew = readCrew(doc);
  const job = crew.jobs.find((entry) => entry.id === id);
  if (!job) return null;
  const place = job.blockId === null ? undefined : dayPlaces(doc).get(job.blockId);
  const guests = readGuests(doc);
  const people = crew.people.filter((person) => job.personIds.includes(person.id));
  const team = crew.teams.find((entry) => entry.id === job.teamId);
  const on = [...people.map((person) => ({ id: person.id, name: personName(person, guests), phone: person.phone })), ...(team ? [{ id: team.id, name: team.name, phone: team.phone }] : [])];
  const noShots = hiddenToolIds(doc).has("group-shots");
  const links = viewLinks(doc, job.links).flatMap((view) => (view.found && !(view.ref.kind === "shot" && noShots) ? [{ ...view, found: view.found }] : []));
  const spot = links.find((view) => view.found.spot)?.found.spot;
  return (
    <Card href="/delegation" title={job.label} detail={place ? `${formatClock(place.startMin)} · ${place.label}` : ""} onGo={onGo}>
      <Rows>
        {on.length === 0 ? <Row>Nobody on it yet</Row> : null}
        {on.map((entry) => {
          const number = entry.phone.replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
          return (
            <Row key={entry.id}>
              <span className="min-w-0 flex-1 truncate">{entry.name}</span>
              {number ? <Action href={`tel:${number}`} label={`Call ${entry.name}`} icon={<Phone size={15} aria-hidden />} text="Call" /> : null}
            </Row>
          );
        })}
        {links.map((view) => (
          <Row key={`${view.slot}${view.ref.kind}${view.ref.ref}`}>
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                <span className="text-slate">{SLOT_LABELS[view.slot]}: </span>
                {view.found.label}
              </span>
              {view.found.detail ? <span className="block truncate text-xs text-slate">{view.found.detail}</span> : null}
            </span>
          </Row>
        ))}
      </Rows>
      {spot ? (
        <div className="mt-2">
          <Action href={`/seating?select=${encodeURIComponent(spot.tableId)}`} label={`Show ${spot.table} on the room plan`} icon={null} text="Show me where" />
        </div>
      ) : null}
    </Card>
  );
}

/** A walk round one part of the app: the app's own tour, started from here. She closes so the page can be seen. */
export function Guide({ id, onGo }: { id: ChapterId; onGo: () => void }) {
  const tour = useTourIfAny();
  const chapter = [...CHAPTERS, ...GUIDES].find((entry) => entry.id === id);
  if (!tour || !chapter) return null;
  return (
    <div className="rounded-[1.35rem] border border-charcoal/10 bg-white/75 p-3.5">
      <p className="font-display text-[1.05rem] text-charcoal">{chapter.title}</p>
      <ol className="mt-1.5 space-y-0.5 text-sm text-slate">
        {chapter.steps.map((step, i) => (
          <li key={step.anchor}>
            {i + 1}. {step.title}
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => {
          onGo();
          tour.start(id);
        }}
        className="mt-2.5 min-h-11 rounded-full bg-charcoal px-4 text-sm text-parchment transition hover:bg-charcoal/90"
      >
        Show me
      </button>
    </div>
  );
}

const PHOTOS_SHOWN = 6;

/** The group photos still to take, and how many are done. Ticks come from helpers' links. */
export function Photos({ doc, onGo }: { doc: Knotwork; onGo: () => void }) {
  const ticks = useHelperLinks((s) => s.ticks);
  const cast = readCast(doc);
  const guests = readGuests(doc);
  const seating = readSeating(doc);
  const still = useReducedMotion();
  const shots = readShots(doc).sections.flatMap((section) => section.shots);
  if (shots.length === 0 || hiddenToolIds(doc).has("group-shots")) return null;
  const left = shots.filter((shot) => ticks[shot.id] === undefined);
  const done = shots.length - left.length;
  return (
    <Card href="/group-shots" title="Group photos" detail={`${done} of ${shots.length} taken`} onGo={onGo}>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-charcoal/10">
        <motion.div className="h-full rounded-full bg-gold" initial={{ width: 0 }} animate={{ width: `${(done / shots.length) * 100}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
      </div>
      <ul className="mt-1.5 space-y-1 text-sm">
        <AnimatePresence initial={false}>
        {left.slice(0, PHOTOS_SHOWN).map((shot) => {
          const group = resolveMembers(shot, guests, seating, cast.roles, cast.customRoles, doc.event);
          return (
            <motion.li key={shot.id} className="flex items-center gap-2" exit={still ? { opacity: 0 } : { rotateX: 90, opacity: 0 }} transition={{ duration: 0.45 }}>
              <Ticked done={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{group.label}</span>
                <span className="block truncate text-xs text-slate">{coming(group.people).map((person) => person.name).join(", ")}</span>
              </span>
            </motion.li>
          );
        })}
        </AnimatePresence>
      </ul>
      {left.length > PHOTOS_SHOWN ? <p className="mt-1 text-xs text-slate">and {left.length - PHOTOS_SHOWN} more</p> : null}
      {left.length === 0 ? (
        <>
          <Burst />
          <p className="mt-2 text-sm text-slate">Every one is taken.</p>
        </>
      ) : null}
    </Card>
  );
}
