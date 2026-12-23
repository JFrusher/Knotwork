import { ImageResponse } from "next/og";

export const alt = "You’re invited";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * The link preview for what a couple send their guests. It names nobody: the
 * page is sealed under a key the server never sees, so it could not.
 */
export default function InvitationCard() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", padding: 36, backgroundColor: "#fdfbf7" }}>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            border: "3px solid #b59a5b",
            color: "#1c1917",
            fontFamily: "Georgia, serif",
          }}
        >
          <div style={{ fontSize: 100 }}>You’re invited</div>
          <div style={{ marginTop: 32, fontSize: 36, color: "#44403c" }}>Open for the details</div>
        </div>
      </div>
    ),
    size,
  );
}
