"use client";

import { useState } from "react";

// Temporary: delete this folder and app/api/sentry-example-api once Sentry is confirmed.
// The app's CSS strips button styling, so these are styled inline to look clickable.
const button = { border: "1px solid currentColor", borderRadius: 4, padding: "8px 16px", cursor: "pointer" };

export default function SentryExamplePage() {
  const [status, setStatus] = useState("");
  return (
    <main style={{ padding: 32 }}>
      <h1>Sentry test</h1>
      <button
        style={button}
        onClick={() => {
          setStatus("Browser error thrown");
          throw new Error("Sentry test: browser error");
        }}
      >
        Throw a browser error
      </button>{" "}
      <button
        style={button}
        onClick={() => void fetch("/api/sentry-example-api").then((r) => setStatus(`Server responded ${r.status}`))}
      >
        Throw a server error
      </button>
      <p>{status}</p>
    </main>
  );
}
