"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, ImagePlus, Pencil, Plus, Sparkles, Trash2, X, Send } from "lucide-react";
import Link from "next/link";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { Button, IconButton, SelectField, TextArea, TextField } from "@/components/ui/controls";
import { siteChangesIn, siteOffer, useCharis } from "@/components/charis/useCharis";
import { siteWith } from "@/lib/assistant/site";
import { useAllow } from "@/lib/assistant/useAllow";
import { mayDo } from "@/lib/assistant/allow";
import { uploadAsset } from "@/lib/documents/assets";
import { useStatus } from "@/lib/model/useSuite";
import { KINDS, LOOKS, LOOK_NAMES, addItem, dropItem, moveSection, patchItem, patchSection, readLook, readPhoto, readSections, webLink, withLook, withOurs, withPhoto, type Section, type SectionId } from "@/lib/site/site";
import { readStyle, siteStyle } from "@/lib/style/style";
import { useRsvpLinks } from "@/lib/rsvp/links";
import { useGuestLink } from "@/lib/share/guestLink";
import { readRsvp } from "@/lib/rsvp/settings";
import { readCrew } from "@/lib/model/slices";
import { reportError } from "@/lib/sentry/report";
import { keepPhoto, photoBytes } from "@/lib/site/photo";
import { replyLink } from "@/lib/site/snapshot";
import { usePhoto } from "@/lib/site/usePhoto";
import { siteView } from "@/lib/site/view";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useWideScreen } from "@/components/shell/LandscapeGate";
import { GuestTrial } from "./GuestTrial";
import { SiteHint, SitePage } from "./SitePage";
import { SEND_ID, SiteShare } from "./SiteShare";

/** Writes the `site` slice as one step the wedding's undo can take back. */
function change(next: (slice: unknown) => Record<string, unknown>, label: string) {
  const { doc, setSlice } = useKnotworkStore.getState();
  setSlice("site", next(doc.site), { label });
}

const DESIGN = "inline-flex cursor-pointer items-center gap-2 rounded border border-charcoal/15 px-3 py-2 text-sm text-charcoal has-checked:border-gold has-checked:bg-gold/15";

/** Her first draft: only what the wedding already holds, and questions for the rest. */
function askCharis() {
  const { doc, raw } = useKnotworkStore.getState();
  useCharis.getState().show();
  void useCharis.getState().ask("Fill in what you already know, and ask me the rest", doc, raw, "website", { skill: "website" });
}

/**
 * Where the couple make their website: the site itself, with a control over
 * each section. It keeps no copy, and writes only the `site` slice; names,
 * dates, times and places are read from the tools that own them.
 */
export function SiteBuilder() {
  const wide = useWideScreen();
  const status = useStatus();
  const doc = useKnotworkStore((s) => s.doc);
  const view = useMemo(() => siteView(doc), [doc]);
  const sections = useMemo(() => readSections(doc.site), [doc]);
  const photoId = readPhoto(doc.site);
  const photo = usePhoto(photoId);
  const [openId, setOpenId] = useState<SectionId | null>(null);
  const [trying, setTrying] = useState(false);
  const more = useRef<HTMLHeadingElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  // What Charis has on offer, drawn here until it is put in or turned down.
  const allow = useAllow();
  const charis = useCharis((s) => s.available) && mayDo(allow, "edit-site");
  const answer = useCharis((s) => (s.status === "idle" ? s.turns.at(-1) : undefined));
  const kept = useCharis((s) => s.site);
  const changes = useMemo(() => (charis && answer ? siteChangesIn(answer) : null), [charis, answer]);
  const preview = useMemo(() => {
    if (!changes || !answer) return null;
    const { left, shown, settled } = siteOffer(kept, answer.id);
    return shown && !settled ? siteWith(doc, changes, new Set(left.map((step) => step.key))) : null;
  }, [doc, changes, answer, kept]);

  if (status !== "ready") return null;

  const reply = <ReplyNote />;
  const seats = <SeatNote />;

  if (answer && preview && preview.steps.length > 0) {
    const changed = new Set(preview.steps.map((step) => step.section));
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <h1 className="text-2xl text-charcoal">Your website</h1>
        <div role="status" className="sticky top-[calc(var(--shell-header-h,3.5rem)+0.5rem)] z-10 my-4 flex flex-wrap items-center gap-2 rounded border border-gold bg-parchment p-3 text-sm text-charcoal">
          <p className="min-w-0 flex-1 basis-60">This is how it would look with Charis’s changes. Nothing is saved yet.</p>
          <Button icon={Sparkles} onClick={() => useCharis.getState().show()}>
            Back to Charis
          </Button>
          <Button onClick={() => useCharis.getState().setSite(answer.id, { shown: false })}>Stop looking</Button>
        </div>
        <div className="border border-charcoal/15">
          <SitePage
            view={siteView({ ...doc, site: preview.slice })}
            photo={photo.url}
            reply={reply}
            seats={seats}
            controls={({ id }) => (changed.has(id) ? <p className="border-y border-gold bg-gold/15 px-3 py-2 text-left font-body text-sm text-charcoal">Changed by Charis</p> : null)}
          />
        </div>
      </div>
    );
  }

  const styled = readStyle(doc.style) !== null;
  const look = siteStyle(doc) ? null : readLook(doc.site);
  const off = sections.filter((section) => !section.on);
  const on = sections.filter((section) => section.on);

  const takeOff = (id: SectionId) => {
    change((slice) => patchSection(slice, id, { on: false }), `taking off ${KINDS[id].heading}`);
    setOpenId(null);
    // The button that was pressed has gone with its section.
    more.current?.focus();
  };

  const move = (id: SectionId, by: -1 | 1, reachesEnd: boolean) => {
    // At the end the pressed button turns off, and would drop the focus.
    if (reachesEnd) toggle.current?.focus();
    change((slice) => moveSection(slice, id, by), by < 0 ? "moving a section up" : "moving a section down");
  };

  return (
    <div data-tour="website.builder" className="mx-auto max-w-3xl px-4 py-6">
      {trying ? null : <ToolUndo />}
      <h1 className="text-2xl text-charcoal">Your website</h1>
      <p className="mt-1 text-sm text-slate">
        {trying ? "This is what guests get. Try it: nothing you do here is sent or saved." : "Made from the wedding you have planned. Guests see nothing until you publish it."}
      </p>
      <div className="my-3 flex flex-wrap gap-2">
        {/* One button in one place, so the keyboard stays on it both ways. */}
        <Button icon={trying ? Pencil : Eye} onClick={() => setTrying(!trying)}>
          {trying ? "Back to editing" : "Try it as a guest"}
        </Button>
        {trying ? null : (
          <Button icon={Send} onClick={() => document.getElementById(SEND_ID)?.focus()}>
            Publish and share
          </Button>
        )}
      </div>
      {trying ? (
        <GuestTrial photo={photo.url} />
      ) : (
        <>
          {charis ? (
            <div className="mt-3">
              <Button icon={Sparkles} onClick={askCharis}>
                Ask Charis to fill it in
              </Button>
            </div>
          ) : null}
          {!view.names || !view.date || !view.venue ? (
            <p className="mt-2 text-sm text-slate">
              Your names, date and venue come from your{" "}
              <Link href="/settings?tab=wedding" className="underline hover:text-charcoal">
                wedding details
              </Link>
              .
            </p>
          ) : null}
          <fieldset className="my-4 flex flex-wrap gap-2">
            <legend className="mb-1 text-xs text-slate">Design</legend>
            {LOOKS.map((id) => (
              <label key={id} className={DESIGN}>
                <input type="radio" name="look" checked={look === id} onChange={() => change((slice) => withLook(slice, id), "the website’s design")} className="accent-charcoal" />
                {LOOK_NAMES[id]}
              </label>
            ))}
            {styled ? (
              <label className={DESIGN}>
                <input type="radio" name="look" checked={look === null} onChange={() => change(withOurs, "the website’s design")} className="accent-charcoal" />
                Our style
              </label>
            ) : null}
            {wide ? (
              <Link href="/stationery?designs=style" className="self-center px-1 py-2 text-sm text-charcoal underline">
                {styled ? "Change our style" : "Make a style of your own"}
              </Link>
            ) : (
              <p className="self-center px-1 py-2 text-sm text-slate">{styled ? "Change our style" : "Make a style of your own"} on a laptop or tablet.</p>
            )}
          </fieldset>

          <CoverPhoto id={photoId} missing={photo.missing} />
          <div className="border border-charcoal/15">
            <SitePage
              view={view}
              photo={photo.url}
              reply={reply}
              seats={seats}
              controls={({ id, heading }) => {
                const at = on.findIndex((section) => section.id === id);
                const section = on[at]!;
                const open = openId === id;
                return (
                  <div className="border-y border-charcoal/10 bg-parchment p-3 text-left font-body text-sm leading-normal text-charcoal">
                    <div className="flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-slate">{KINDS[id].heading}</p>
                      <button
                        type="button"
                        ref={open ? toggle : undefined}
                        // Mounted open only when just added: the button that added it has gone.
                        autoFocus={open}
                        aria-expanded={open}
                        onClick={() => setOpenId(open ? null : id)}
                        className="inline-flex items-center gap-1.5 rounded border border-charcoal/15 px-3 py-1.5 text-charcoal transition hover:border-gold"
                      >
                        {open ? <X size={14} aria-hidden /> : <Pencil size={14} aria-hidden />}
                        {open ? "Close" : "Edit"}
                        <span className="sr-only"> {heading}</span>
                      </button>
                    </div>
                    {open ? (
                      <div className="mt-3 flex flex-col gap-3">
                        <p className="text-slate">{KINDS[id].source}</p>
                        <div className="flex flex-wrap gap-2">
                          <Button icon={ArrowUp} disabled={at === 0} onClick={() => move(id, -1, at === 1)}>
                            Move up
                          </Button>
                          <Button icon={ArrowDown} disabled={at === on.length - 1} onClick={() => move(id, 1, at === on.length - 2)}>
                            Move down
                          </Button>
                          {id === "reply" ? null : (
                            <Button icon={Trash2} tone="danger" onClick={() => takeOff(id)}>
                              Take off
                            </Button>
                          )}
                        </div>
                        <SectionFields section={section} />
                      </div>
                    ) : null}
                  </div>
                );
              }}
            />
          </div>

          <h2 ref={more} tabIndex={-1} className="mt-6 mb-2 text-lg text-charcoal">
            {off.length > 0 ? "Add a section" : "Every section is on your site"}
          </h2>
          <div className="flex flex-wrap gap-2">
            {off.map(({ id }) => (
              <Button
                key={id}
                icon={Plus}
                onClick={() => {
                  change((slice) => patchSection(slice, id, { on: true }), `adding ${KINDS[id].heading}`);
                  setOpenId(id);
                }}
              >
                {KINDS[id].heading}
              </Button>
            ))}
          </div>
          <SiteShare />
        </>
      )}
    </div>
  );
}

/** Where guests have the reply form, what the couple need to know about it. */
function ReplyNote() {
  const none = useRsvpLinks((s) => s.links?.length === 0);
  const weddingId = useKnotworkStore((s) => s.weddingId);
  return none || weddingId === null ? (
    <SiteHint>
      You have no reply form yet, so guests won’t see this section.{" "}
      <Link href="/guests" className="underline">
        Set one up in Guests
      </Link>
      .
    </SiteHint>
  ) : (
    <SiteHint>Guests will answer here, on the form you set up in Guests.</SiteHint>
  );
}

/** Where guests search for their seat, what the couple need to know about it. */
function SeatNote() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  // The store keeps the last wedding's link until this one's is read.
  const link = useGuestLink((s) => (s.weddingId === weddingId ? s.link : undefined));
  const problem = useGuestLink((s) => s.problem);
  const doc = useKnotworkStore((s) => s.doc);
  const shut = !doc.event.date && readSections(doc.site).find((section) => section.id === "seats")!.when === "day";
  // Not read yet is not "none": it would tell a couple who have a link to make one.
  if (weddingId !== null && link === undefined) return <SiteHint>{problem ?? "Checking for your seat link…"}</SiteHint>;
  if (shut) {
    return (
      <SiteHint>
        You have no wedding date, so guests cannot search yet.{" "}
        <Link href="/settings?tab=wedding" className="underline">
          Add it in Settings
        </Link>
        .
      </SiteHint>
    );
  }
  return link ? (
    <SiteHint>Guests will search for their name here, and see their table. It follows your seating plan by itself. Once published, the seat code on your stationery opens here.</SiteHint>
  ) : (
    <SiteHint>
      You have no seat link yet, so guests won’t see this section.{" "}
      <Link href="/settings?tab=account#guest-link" className="underline">
        Make one in Settings
      </Link>{" "}
      once your tables are planned.
    </SiteHint>
  );
}

/** The one photo at the top of the site. */
function CoverPhoto({ id, missing }: { id: string | null; missing: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const keep = async (file: File) => {
    setBusy(true);
    setProblem(null);
    try {
      const photo = await keepPhoto(file);
      const { weddingId } = useKnotworkStore.getState();
      // On the account before the wedding names it, so a partner's device never looks for a photo that is not there yet.
      if (weddingId) await uploadAsset(weddingId, photo, (await photoBytes(photo))!);
      change((slice) => withPhoto(slice, photo), "the cover photo");
    } catch (cause) {
      reportError(cause, "keeping a cover photo");
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={choose} tabIndex={-1} role="group" aria-label="Cover photo" className="my-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Button icon={ImagePlus} disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Adding…" : id ? "Change the cover photo" : "Add a cover photo"}
        </Button>
        {id ? (
          <Button
            icon={Trash2}
            tone="danger"
            onClick={() => {
              // The button that was pressed goes with the photo.
              choose.current?.focus();
              change((slice) => withPhoto(slice, null), "taking off the cover photo");
            }}
          >
            Take the photo off
          </Button>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Cover photo file"
        className="hidden"
        onChange={(e) => {
          const [file] = e.target.files ?? [];
          e.target.value = "";
          if (file) void keep(file);
        }}
      />
      {problem ? <p role="alert" className="mt-1 text-danger">{problem}</p> : null}
      {missing ? (
        <p role="status" className="mt-1 text-slate">
          Your cover photo is not on this device. Open the wedding on the one it was added from, or choose it again.
        </p>
      ) : null}
    </div>
  );
}

/** The fields a kind of section has, and no others. */
function SectionFields({ section }: { section: Section }) {
  const kind = KINDS[section.id];
  const list = useRef<HTMLUListElement>(null);
  const label = `the words in ${kind.heading}`;
  const patch = (next: Parameters<typeof patchSection>[2]) => change((slice) => patchSection(slice, section.id, next), label);
  const edit = (at: number, next: Parameters<typeof patchItem>[3]) => change((slice) => patchItem(slice, section.id, at, next), label);

  return (
    <>
      <TextField label="Heading" value={section.heading} placeholder={kind.heading} onChange={(heading) => patch({ heading })} />
      {kind.layout ? (
        <SelectField
          label="Show"
          value={section.layout}
          onChange={(layout) => patch({ layout })}
          options={[
            { value: "full", label: "Times, names and places" },
            { value: "times", label: "Times and names only" },
          ]}
        />
      ) : null}
      {kind.when ? (
        <SelectField
          label="Guests can search"
          value={section.when}
          onChange={(when) => patch({ when })}
          options={[
            { value: "always", label: "As soon as they have the link" },
            { value: "day", label: "Only on the wedding day" },
          ]}
        />
      ) : null}
      {section.id === "reply" ? <ReplyForm onChange={(form) => patch({ form })} /> : null}
      {kind.address ? <TextField label="Address or postcode, for the map" value={section.address} onChange={(address) => patch({ address })} /> : null}
      {kind.text ? <TextArea label="Words" value={section.text} onChange={(text) => patch({ text })} /> : null}
      {kind.link ? <LinkField label="Link to your gift list" value={section.link} onChange={(link) => patch({ link })} /> : null}
      {kind.teams ? <ThanksList ticked={section.teams} onChange={(teams) => patch({ teams })} /> : null}
      {kind.items ? (
        <>
          <ul ref={list} tabIndex={-1} aria-label={`${kind.heading}: entries`} className="flex flex-col gap-3">
            {section.items.map((item, at) => (
              <li key={item.id || item.at} className="flex gap-2 rounded border border-charcoal/10 p-3">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <TextField label={`Title ${at + 1}`} value={item.title} placeholder={kind.items!.title} onChange={(title) => edit(item.at, { title })} />
                  <TextArea label={`${kind.items!.text} (${at + 1})`} rows={2} value={item.text} onChange={(text) => edit(item.at, { text })} />
                  {kind.items!.link ? <LinkField label={`Website ${at + 1}`} value={item.link} onChange={(link) => edit(item.at, { link })} /> : null}
                </div>
                <IconButton
                  icon={Trash2}
                  tone="danger"
                  label={`Remove ${item.title || `entry ${at + 1}`}`}
                  onClick={() => {
                    // The button that was pressed goes with its entry.
                    list.current?.focus();
                    change((slice) => dropItem(slice, section.id, item.at), `removing an entry from ${kind.heading}`);
                  }}
                />
              </li>
            ))}
          </ul>
          {section.items.length < kind.items.max ? (
            <div>
              <Button icon={Plus} onClick={() => {
                  // The last one that fits takes this button away.
                  if (section.items.length + 1 === kind.items!.max) list.current?.focus();
                  change((slice) => addItem(slice, section.id), `adding an entry to ${kind.heading}`);
                }}>
                {section.items.length === 0 ? "Add an entry" : "Add another"}
              </Button>
            </div>
          ) : (
            <p className="text-slate">That is as many as fit here.</p>
          )}
        </>
      ) : null}
    </>
  );
}

/** Every supplier, unticked until the couple say. */
function ThanksList({ ticked, onChange }: { ticked: string[]; onChange: (teams: string[]) => void }) {
  const { teams } = readCrew(useKnotworkStore((s) => s.doc));
  if (teams.length === 0) {
    return (
      <p className="text-slate">
        Add your suppliers in{" "}
        <Link href="/delegation" className="text-charcoal underline">
          Delegation
        </Link>{" "}
        first.
      </p>
    );
  }
  return (
    <fieldset>
      <legend className="mb-1 text-xs text-slate">Who to thank</legend>
      {teams.map((team) => (
        <label key={team.id} className="flex min-h-11 items-center gap-2 text-charcoal">
          <input type="checkbox" checked={ticked.includes(team.id)} onChange={(event) => onChange(event.target.checked ? [...ticked, team.id] : ticked.filter((id) => id !== team.id))} />
          {team.name}
        </label>
      ))}
    </fieldset>
  );
}

/** Which form guests answer on, asked only when there are several. */
function ReplyForm({ onChange }: { onChange: (form: string) => void }) {
  const links = useRsvpLinks((s) => s.links);
  const doc = useKnotworkStore((s) => s.doc);
  if (!links || links.length < 2) return null;
  const settings = readRsvp(doc).links;
  return (
    <SelectField
      label="Reply form"
      value={replyLink(doc, links)!.linkId}
      onChange={onChange}
      options={links.map(({ linkId }) => ({ value: linkId, label: settings[linkId]?.name || "RSVP link" }))}
    />
  );
}

function LinkField({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  return (
    <div>
      <TextField label={label} value={value} placeholder="https://" onChange={onChange} />
      {value.trim() && !webLink(value) ? (
        <p role="status" className="mt-1 text-danger">
          This is not a web address yet, so guests won’t see it.
        </p>
      ) : null}
    </div>
  );
}
