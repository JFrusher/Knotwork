import { siteUrl } from "@/lib/env";
import { POSTS } from "@/lib/blog/posts";
import { CALCULATORS } from "@/lib/calculators/list";

/**
 * A plain-text summary for AI assistants (the llms.txt convention): what
 * Knotwork is, in facts they can quote, and where its useful pages are.
 * Built from the same lists as the sitemap, so it cannot fall behind them.
 */
export function GET(): Response {
  const base = siteUrl();
  const text = [
    "# Knotwork",
    "",
    "> A free, open-source wedding planner. Guest list, seating chart, place cards, the day's timeline, budget, group photos and helpers' jobs, all kept in agreement: seat a guest and their place card knows the table; move the ceremony and the rest of the day moves with it.",
    "",
    "- Free, with no paid tier, no ads and no upsell. Licensed AGPL-3.0.",
    "- No account needed: the wedding is saved in the browser. An optional free account keeps it on every device and lets a partner or planner share it.",
    "- Works in any web browser, on a laptop or a phone. Can be self-hosted.",
    "- Source code: https://github.com/JFrusher/Knotwork",
    "",
    "## Start",
    "",
    `- [Knotwork](${base}): open the planner, or look around a finished example wedding`,
    `- [Use Knotwork from your own AI](${base}/connect): connect a wedding to Claude or ChatGPT`,
    "",
    "## MCP servers",
    "",
    `- ${base}/api/mcp/calculators: the calculators below as MCP tools, no sign-in`,
    `- ${base}/api/mcp: a couple's own wedding, signed in with OAuth; reads, plans and makes changes, never sends`,
    "",
    "## Calculators",
    "",
    ...CALCULATORS.map(([href, name, what]) => `- [${name}](${base}${href}): ${what}`),
    "",
    "## Guides",
    "",
    ...POSTS.map((post) => `- [${post.title}](${base}/blog/${post.slug}): ${post.description}`),
    "",
  ].join("\n");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
