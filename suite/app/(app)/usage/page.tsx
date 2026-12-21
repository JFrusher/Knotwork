import type { Metadata } from "next";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/accounts/serverClient";
import { adminDocumentsClient } from "@/lib/documents/supabaseStore";
import { env } from "@/lib/env";
import { funnel, type UsageRow } from "@/lib/usage/funnel";

export const metadata: Metadata = { title: "Usage", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Every row: PostgREST stops at 1000 and says nothing, which here would drop the newest nights. */
async function all(admin: SupabaseClient, table: string, columns: string, order: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from(table).select(columns).order(order).range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as unknown as Record<string, unknown>[]));
    if (data.length < 1000) return rows;
  }
}

/** Numbers only: how far each wedding has got, and what people rate. Owner only; everyone else gets the 404 page. */
export default async function Usage() {
  const owner = env().ANALYTICS_OWNER_EMAIL;
  const admin = adminDocumentsClient();
  if (!owner || !admin || (await currentUser())?.email?.toLowerCase() !== owner.toLowerCase()) notFound();

  const rows = (await all(admin, "usage_daily", "ref, day, guests, seated, timeline_blocks, stationery_started, guest_link, helper_links, problems", "day")) as unknown as (UsageRow & { problems: number })[];
  // Never `message`: only the stars and the topic.
  const feedback = (await all(admin, "feedback", "topic, rating", "created_at")) as unknown as { topic: string; rating: number }[];
  const { weddings, stages } = funnel(rows);
  const latest = new Map(rows.map((r) => [r.ref, r]));
  const problems = [...latest.values()].filter((r) => r.problems > 0).length;
  const topics = Map.groupBy(feedback, (f) => f.topic);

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
