import type { Metadata } from "next";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import { Bars, Columns, Line, Panel, Stat } from "@/components/usage/Charts";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { env } from "@/lib/env";
import { switchedOn } from "@/lib/switches";
import { funnel } from "@/lib/usage/funnel";
import { visitBuckets, type VisitRow } from "@/lib/usage/visits";
import { area, average, cumulative, histogram, insights, latest, median, pct, perDay, planningStage, ratingsByTopic, type Night, type Rating } from "@/lib/usage/stats";

export const metadata: Metadata = { title: "Usage", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Every row: PostgREST stops at 1000 and says nothing, which here would drop the newest. `since` limits a table to one timestamp column's recent rows. */
async function all<T>(admin: SupabaseClient, table: string, columns: string, order: string, since?: [string, string]): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    let query = admin.from(table).select(columns).order(order);
    if (since) query = query.gte(since[0], since[1]);
    const { data, error } = await query.range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as unknown as T[]));
    if (data.length < 1000) return rows;
  }
}

const DAYS = 30;

/** Numbers only: how far each wedding has got, how it is used, and what people rate. Owner only; everyone else gets the 404 page. */
export default async function Usage() {
  const owner = env().ANALYTICS_OWNER_EMAIL;
  const admin = adminDocumentsClient();
  const user = await currentUser({ inPage: true });
  if (!owner || !admin || user?.email?.toLowerCase() !== owner.toLowerCase()) notFound();

  const switchCheck = await switchedOn("switch-check", user);
  const today = new Date();
  const since = new Date(today.getTime() - DAYS * 86_400_000).toISOString();
  // Never `message`, and never an id: stars, topic, page and times only.
  const [rows, ratings, created, saves, visitRows] = await Promise.all([
    all<Night>(admin, "usage_daily", "ref, day, guests, seated, tables, timeline_blocks, tools_on, stationery_started, sittings, helper_links, guest_link, feedback, problems, days_to_wedding", "day"),
    all<Rating>(admin, "feedback", "topic, rating, created_at, page", "created_at"),
    all<{ created_at: string }>(admin, "account_weddings", "created_at", "created_at"),
    all<{ saved_at: string }>(admin, "wedding_document_history", "saved_at", "saved_at", ["saved_at", since]),
    // Ordered by the whole key, so no row is missed or repeated between pages.
    all<VisitRow>(admin, "visit_counts", "step, phone, example, count", "day,step,phone,example", ["day", new Date(today.getTime() - (DAYS - 1) * 86_400_000).toISOString().slice(0, 10)]),
  ]);

  const now = latest(rows);
  const n = now.length;
  const { stages } = funnel(rows);
  const guests = now.map((r) => r.guests);
  const totalGuests = guests.reduce((a, b) => a + b, 0);
  const totalSeated = now.reduce((a, r) => a + r.seated, 0);
  const rated = average(ratings.map((r) => r.rating));
  const createdDays = perDay(created.map((c) => c.created_at), DAYS, today);
  const before = created.filter((c) => c.created_at < since).length;
  const savesPerDay = perDay(saves.map((s) => s.saved_at), DAYS, today);
  const stars = [1, 2, 3, 4, 5].map((s) => ({ label: `${s} star${s === 1 ? "" : "s"}`, value: ratings.filter((r) => r.rating === s).length }));
  const problemAreas = [...Map.groupBy(ratings.filter((r) => r.topic === "problem"), (r) => area(r.page))].map(([label, list]) => ({ label, value: list.length })).sort((a, b) => b.value - a.value);
  const visits = visitBuckets(visitRows);
  const firstSnapshot = rows.reduce<string | null>((min, r) => (min === null || r.day < min ? r.day : min), null);

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-6">
      <header>
        <h1 className="font-display text-3xl text-charcoal">Usage</h1>
        <p className="mt-1 text-sm text-slate">
          Counts only: no names, notes, emails or feedback text. {n} wedding{n === 1 ? "" : "s"} counted nightly{firstSnapshot ? ` since ${firstSnapshot}` : ""}.
        </p>
      </header>

      <p className="text-sm text-slate">Test feature switch: {switchCheck ? "on" : "off"} for you.</p>

      <Panel title="What the numbers say">
        <ul className="list-disc space-y-1 pl-5 text-sm text-charcoal">
          {insights(rows, ratings).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Panel>

      <Panel title="What visitors looked at" note={`Times opened in the last ${DAYS} days by people not signed in. ${visits.phone}% on a phone.`}>
        <Bars data={visits.all} />
      </Panel>

      <Panel title="What they looked at in the example wedding" note="The same, counting only opens while the example wedding or the sample guests were up.">
        <Bars data={visits.example} />
      </Panel>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Weddings" value={n} hint={`${created.length} ever created`} />
        <Stat label="Guests added" value={totalGuests} hint={n ? `${(totalGuests / n).toFixed(1)} a wedding, median ${median(guests) ?? 0}` : undefined} />
        <Stat label="Seated" value={`${pct(totalSeated, totalGuests)}%`} hint={`${totalSeated} of ${totalGuests} guests`} />
        <Stat label="Tables" value={now.reduce((a, r) => a + r.tables, 0)} hint={n ? `${(now.reduce((a, r) => a + r.tables, 0) / n).toFixed(1)} a wedding` : undefined} />
        <Stat label="Timeline blocks" value={now.reduce((a, r) => a + r.timeline_blocks, 0)} />
        <Stat label="Tools switched on" value={n ? (average(now.flatMap((r) => (r.tools_on === null ? [] : [r.tools_on]))) ?? 0).toFixed(1) : 0} hint="average a wedding" />
        <Stat label="Guest links" value={now.filter((r) => r.guest_link).length} hint={`${pct(now.filter((r) => r.guest_link).length, n)}% of weddings`} />
        <Stat label="Helper links" value={now.reduce((a, r) => a + r.helper_links, 0)} />
        <Stat label="Feedback" value={ratings.length} hint={rated === null ? "no ratings yet" : `${rated.toFixed(1)} stars average`} />
        <Stat label="Problem reports" value={ratings.filter((r) => r.topic === "problem").length} />
        <Stat label="Saves, last 30 days" value={savesPerDay.reduce((a, b) => a + b.value, 0)} hint="one per ten-minute sitting" />
        <Stat label="Active, last 30 days" value={`${pct(now.filter((r) => rows.some((x) => x.ref === r.ref && x.sittings > 0 && x.day >= since.slice(0, 10))).length, n)}%`} hint="of weddings saved to" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="How far weddings got" note="Weddings that reached each stage on any night. Stages are independent.">
          <Bars data={stages.map((s) => ({ label: s.label, value: s.reached }))} total={n} />
        </Panel>
        <Panel title="Guests in each wedding" note="Newest count per wedding.">
          <Bars data={histogram(guests, [1, 11, 51, 101], ["None", "1 to 10", "11 to 50", "51 to 100", "Over 100"])} />
        </Panel>
        <Panel title="Seating, wedding by wedding" note="Share of each wedding's guests with a seat.">
          <Bars
            data={now.filter((r) => r.guests > 0).map((r, i) => ({ label: `Wedding ${i + 1}`, value: pct(r.seated, r.guests) }))}
            suffix="%"
          />
        </Panel>
        <Panel title="How close the day is" note="Weddings by time until the date they set.">
          <Bars data={planningStage(now)} />
        </Panel>
        <Panel title="Weddings created" note={`Running total over the last ${DAYS} days.`}>
          <Line data={cumulative(createdDays, before)} label="Weddings created, running total" />
        </Panel>
        <Panel title="Saves a day" note="Every ten-minute sitting counts once, across all weddings.">
          <Columns data={savesPerDay} label="Saves a day" />
        </Panel>
        <Panel title="Ratings given">
          <Bars data={stars} total={ratings.length} />
        </Panel>
        <Panel title="Average rating by topic" note="Lowest first.">
          <Bars data={ratingsByTopic(ratings).map((t) => ({ label: `${t.topic} (${t.count})`, value: Number(t.average.toFixed(1)) }))} suffix=" ★" />
        </Panel>
        <Panel title="Where problems were reported" note="The first part of the page address only.">
          {problemAreas.length ? <Bars data={problemAreas} /> : <p className="text-sm text-slate">No problem reports.</p>}
        </Panel>
      </div>
    </main>
  );
}
