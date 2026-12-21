import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { env } from "@/lib/env";
import { funnel, type UsageRow } from "@/lib/usage/funnel";

export const metadata: Metadata = { title: "Usage", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Numbers only: how far each wedding has got, and what people rate. Owner only; everyone else gets the 404 page. */
export default async function Usage() {
  const owner = env().ANALYTICS_OWNER_ID;
  const admin = adminDocumentsClient();
  if (!owner || !admin || (await currentUser())?.id !== owner) notFound();

  const [daily, feedback] = await Promise.all([
    admin.from("usage_daily").select("ref, day, guests, seated, timeline_blocks, stationery_started, guest_link, helper_links, problems").order("day"),
    // Never `message`: only the stars and the topic.
    admin.from("feedback").select("topic, rating"),
  ]);
  if (daily.error) throw daily.error;
  if (feedback.error) throw feedback.error;

  const rows = daily.data as (UsageRow & { problems: number })[];
  const { weddings, stages } = funnel(rows);
  const latest = new Map(rows.map((r) => [r.ref, r]));
  const problems = [...latest.values()].filter((r) => r.problems > 0).length;
  const topics = Map.groupBy(feedback.data, (f) => f.topic);

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold">Usage</h1>
      <p className="mt-1">{weddings} weddings counted nightly. {problems} reported a problem.</p>
      <h2 className="mt-6 text-lg font-semibold">How far weddings got</h2>
      <table className="mt-2 w-full text-left">
        <thead>
          <tr><th>Stage</th><th>Weddings</th><th>Of those counted</th><th>First reached</th></tr>
        </thead>
        <tbody>
          {stages.map((s) => (
            <tr key={s.label}>
              <td>{s.label}</td>
              <td>{s.reached}</td>
              <td>{weddings ? Math.round((s.reached / weddings) * 100) : 0}%</td>
              <td>{s.firstDays[0] ?? "Not yet"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="mt-6 text-lg font-semibold">Feedback</h2>
      <table className="mt-2 w-full text-left">
        <thead>
          <tr><th>Topic</th><th>Ratings</th><th>Average</th></tr>
        </thead>
        <tbody>
          {[...topics].map(([topic, list]) => (
            <tr key={topic}>
              <td>{topic}</td>
              <td>{list.length}</td>
              <td>{(list.reduce((sum, f) => sum + f.rating, 0) / list.length).toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
