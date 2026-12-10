import { ImageResponse } from "next/og";
import { CALCULATORS } from "@/lib/calculators/list";
import type { Post } from "@/lib/blog/posts";

/** A link preview, and the tall card Pinterest wants. */
export const CARD = { width: 1200, height: 630 };
export const PIN = { width: 1000, height: 1500 };

/**
 * A page's share card: its title on the app's own parchment, and nothing else.
 *
 * Like the front page's card it carries no screenshot, because a screenshot of
 * this application is a picture of somebody's guest list.
 */
export function shareCard(title: string, kicker: string, size: { width: number; height: number }) {
  const tall = size.height > size.width;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: tall ? 96 : 80,
          backgroundColor: "#fdfbf7",
          color: "#1c1917",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ fontSize: 28, letterSpacing: "0.12em", textTransform: "uppercase", color: "#849e86" }}>{kicker}</div>
        <div style={{ fontSize: tall ? 104 : title.length > 60 ? 60 : 76, lineHeight: 1.1, letterSpacing: "-0.01em" }}>{title}</div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, color: "#44403c" }}>
          <span style={{ fontSize: 44, color: "#1c1917" }}>Knotwork</span>
          <span>Free. No account needed.</span>
        </div>
      </div>
    ),
    size,
  );
}

/** The card for one of the calculators in `CALCULATORS`; an address that is not one is a programming error. */
export function calculatorCard(href: (typeof CALCULATORS)[number][0]) {
  const calculator = CALCULATORS.find(([address]) => address === href);
  if (!calculator) throw new Error(`No calculator at ${href}.`);
  return shareCard(calculator[1], "Wedding calculator", CARD);
}

export const postCard = (post: Post, size: { width: number; height: number }) =>
  shareCard(post.title, post.kind === "guide" ? "Wedding planning guide" : "Wedding story", size);
