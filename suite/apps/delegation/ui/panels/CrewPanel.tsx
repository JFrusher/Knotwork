import Link from "next/link";
import { useState } from "react";
import { guestName, readGuests, readTimeline } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { arrivalOf } from "@/lib/suppliers/arrivals";
import { useSupplierLinks } from "@/lib/suppliers/links";
import { useHelperLinks } from "@/lib/helpers/links";
import { assigneeNames, type Person } from "../../core/model/types";
import { useDelegationDoc, useStore } from "../../state/store";
import { Button, Panel, TextArea, TextField, TimeField } from "@/components/ui/fields";
import { useConfirm } from "@/components/ui/Confirm";
import { SupplierLinkField } from "./SupplierLinkField";
import { HelperLinkField } from "./HelperLinkField";
import styles from "./CrewPanel.module.css";

/**
 * Teams and the people in them, and the one place assignment happens: pick a
 * job on the board, then click the people doing it. No dragging — a name is a
 * click, and a click cannot be dropped in the wrong lane.
 */
export function CrewPanel() {
  const doc = useDelegationDoc();
  const selectedJobId = useStore((state) => state.selectedJobId);
  const filter = useStore((state) => state.filter);
  const addTeam = useStore((state) => state.addTeam);
  const [noted, setNoted] = useState<ReadonlySet<string>>(new Set());
  const updateTeam = useStore((state) => state.updateTeam);
  const deleteTeam = useStore((state) => state.deleteTeam);
  const addPerson = useStore((state) => state.addPerson);
  const updatePerson = useStore((state) => state.updatePerson);
  const deletePerson = useStore((state) => state.deletePerson);
  const toggleAssignment = useStore((state) => state.toggleAssignment);
  const setFilter = useStore((state) => state.setFilter);

  /**
   * Guests who are not already on the crew.
   *
   * Offering the whole list would mean the same best man could be added twice,
   * which is the duplication this is here to remove.
   */
  const guests = useKnotworkStore((state) => readGuests(state.doc));
  const linked = new Set(doc.people.map((person) => person.guestId).filter(Boolean));
  const addable = Object.values(guests)
    .filter((guest) => !linked.has(guest.id) && guestName(guest))
    .sort((a, b) => guestName(a).localeCompare(guestName(b), "en"));

  const tagDetails = useKnotworkStore((state) => readTimeline(state.doc).tagDetails);

  const onAccount = useKnotworkStore((state) => state.weddingId !== null);
  const links = useSupplierLinks((state) => state.links);
  const withLink = new Set((links ?? []).map((link) => link.teamId));
  const helperLinks = useHelperLinks((state) => state.links);
  const helperLinked = new Set((helperLinks ?? []).map((link) => link.personId));

  const job = doc.jobs.find((entry) => entry.id === selectedJobId && entry.blockId !== null) ?? null;
  const unteamed = doc.people.filter((person) => person.teamId === null);
  const confirm = useConfirm();

  /** Removing someone takes their sent link down, and Undo cannot put that back: ask first. */
  const remove = async (name: string, linked: boolean, go: () => void) => {
    if (!linked || (await confirm({ title: `Remove ${name}?`, body: "Any link sent to them stops working. Undo brings them back, but not the link.", action: "Remove" }))) go();
  };

  const personRow = (person: Person) => {
    const on = job?.personIds.includes(person.id) ?? false;
    return (
      <li key={person.id} className={styles.person}>
        <button
          type="button"
          className={[styles.assign, on ? styles.on : ""].filter(Boolean).join(" ")}
          disabled={job === null}
          title={
            job === null
              ? "Pick a job on the board first"
              : on
                ? `Take ${person.name} off ${job.label}`
                : `Put ${person.name} on ${job.label}`
          }
          onClick={() => job && toggleAssignment(job.id, person.id)}
        >
          {on ? "✓" : "+"}
        </button>
        {/*
          * A linked name is the guest list's to change, so it is not editable
          * here — typing over it would only be undone on the next read, which
          * is worse than not offering it.
          */}
        <input
          className={styles.name}
          value={person.name}
          readOnly={person.guestId !== null}
          title={
            person.guestId !== null
              ? `${person.name} is on the guest list. Change the spelling there and it changes here.`
              : undefined
          }
          aria-label={`Name: ${person.name}`}
          onChange={(event) => updatePerson(person.id, { name: event.target.value })}
        />
        <button
          type="button"
          className={styles.icon}
          title={`Show only ${person.name}'s jobs`}
          aria-pressed={filter.personId === person.id}
          onClick={() =>
            setFilter({ personId: filter.personId === person.id ? null : person.id })
          }
        >
          Jobs
        </button>
        <button
          type="button"
          className={styles.icon}
          title={`Remove ${person.name}`}
          onClick={() => void remove(person.name, onAccount && (!helperLinks || helperLinked.has(person.id)), () => deletePerson(person.id))}
        >
          ×
        </button>
        {/* Folded away under each name: their number, for the crew's sheets
            and the Binder, and their own link for the day. */}
        <details className={styles.personMore} open={helperLinked.has(person.id)}>
          <summary>{person.phone || "Phone and link"}</summary>
          <TextField
            label="Phone"
            type="tel"
            value={person.phone}
            onChange={(phone) => updatePerson(person.id, { phone })}
          />
          <HelperLinkField personId={person.id} name={person.name} />
        </details>
      </li>
    );
  };

  return (
    <Panel title="Crew" data-tour="delegation.crew">
      {job === null ? (
        <p className={styles.hint}>Pick a job on the board to put names on it.</p>
      ) : (
        <p className={styles.hint}>
          Assigning <strong>{job.label}</strong>
          {assigneeNames(doc, job).length > 0 && ` — ${assigneeNames(doc, job).join(", ")}`}
        </p>
      )}

      {/* Money has one place to be changed, and it is not here. */}
      <p className={styles.hint}>
        Costs, deposits and payments are on the <Link href="/money" className="underline">
          Money
        </Link> page.
      </p>

      {doc.teams.map((team) => (
        <section key={team.id} className={styles.team}>
          <div className={styles.teamHead}>
            <TextField
              label="Team name"
              hideLabel
              value={team.name}
              onChange={(name) => updateTeam(team.id, { name })}
            />
            <button
              type="button"
              className={styles.icon}
              title={`Show only ${team.name}'s jobs`}
              aria-pressed={filter.teamId === team.id}
              onClick={() => setFilter({ teamId: filter.teamId === team.id ? null : team.id })}
            >
              Jobs
            </button>
            <button
              type="button"
              className={styles.icon}
              title={`Remove ${team.name}. Its people and jobs stay.`}
              onClick={() => void remove(team.name, onAccount && (!links || withLink.has(team.id)), () => deleteTeam(team.id))}
            >
              ×
            </button>
          </div>

          {/* Folded away: most teams are friends doing a job, with nobody to
              email and nothing to confirm. */}
          <details
            className={styles.contract}
            open={noted.has(team.id) || team.notes !== "" || (team.sheetNote ?? "") !== "" || team.phone !== "" || team.email !== "" || team.confirmedOn !== "" || typeof team.arrivalMin === "number" || withLink.has(team.id)}
            // Emptied to be retyped, a box must not fold away under the cursor.
            onChange={(event) => {
              // Only the note boxes: a phone or a date emptied again leaves nothing to keep open.
              if (event.target instanceof HTMLTextAreaElement) setNoted((ids) => new Set(ids).add(team.id));
            }}
          >
            <summary>
              Contact
              {team.confirmedOn !== "" && " · confirmed"}
            </summary>
            <TimeField
              label="Arrives"
              value={arrivalOf(team, tagDetails)}
              onChange={(arrivalMin) => updateTeam(team.id, { arrivalMin })}
              onClear={() => updateTeam(team.id, { arrivalMin: null })}
            />
            <TextField
              label="Phone"
              type="tel"
              value={team.phone}
              onChange={(phone) => updateTeam(team.id, { phone })}
            />
            <TextField
              label="Email"
              type="email"
              value={team.email}
              onChange={(email) => updateTeam(team.id, { email })}
            />
            <TextField
              label="Confirmed"
              type="date"
              value={team.confirmedOn}
              onChange={(confirmedOn) => updateTeam(team.id, { confirmedOn })}
            />
            <TextArea label="Notes" value={team.notes} onChange={(notes) => updateTeam(team.id, { notes })} />
            <SupplierLinkField teamId={team.id} name={team.name} />
          </details>

          <ul className={styles.list}>
            {doc.people.filter((person) => person.teamId === team.id).map(personRow)}
          </ul>

          <div className={styles.teamFoot}>
            <Button
              variant="quiet"
              onClick={() => addPerson({ teamId: team.id })}
              title={`Add someone to ${team.name}`}
            >
              + Person
            </Button>
            {job !== null && (
              <Button
                variant="quiet"
                onClick={() =>
                  useStore
                    .getState()
                    .updateJob(job.id, { teamId: job.teamId === team.id ? null : team.id })
                }
                title={`Put the job on ${team.name} without naming anybody yet`}
              >
                {job.teamId === team.id ? "On this team" : "Give to team"}
              </Button>
            )}
          </div>
        </section>
      ))}

      {unteamed.length > 0 && (
        <section className={styles.team}>
          <div className={styles.teamHead}>
            <span className={styles.loose}>No team</span>
          </div>
          <ul className={styles.list}>{unteamed.map(personRow)}</ul>
        </section>
      )}

      <div className={styles.foot}>
        <Button variant="quiet" onClick={() => addTeam()}>
          + Team
        </Button>
        <Button variant="quiet" onClick={() => addPerson()}>
          + Person
        </Button>
        {/*
          * Somebody already on the guest list is added by picking them, not by
          * typing their name again. Linked, their name is read from the guest
          * list, so it is only ever corrected in one place.
          */}
        {addable.length > 0 && (
          <select
            className={styles.fromGuests}
            value=""
            aria-label="Add someone from the guest list"
            onChange={(event) => {
              const guest = guests[event.target.value];
              if (guest) addPerson({ guestId: guest.id, name: guestName(guest) });
              event.target.value = "";
            }}
          >
            <option value="">+ From the guest list…</option>
            {addable.map((guest) => (
              <option key={guest.id} value={guest.id}>
                {guestName(guest)}
              </option>
            ))}
          </select>
        )}
        {(filter.personId !== null || filter.teamId !== null || filter.unassignedOnly) && (
          <Button
            variant="quiet"
            onClick={() => setFilter({ personId: null, teamId: null, unassignedOnly: false })}
          >
            Clear filter
          </Button>
        )}
      </div>
    </Panel>
  );
}
