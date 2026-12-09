"use client";

// Temporary: delete this folder and app/api/sentry-example-api once Sentry is confirmed.
export default function SentryExamplePage() {
  return (
    <main style={{ padding: 32 }}>
      <h1>Sentry test</h1>
      <button
        onClick={() => {
          throw new Error("Sentry test: browser error");
        }}
      >
        Throw a browser error
      </button>{" "}
      <button onClick={() => void fetch("/api/sentry-example-api")}>Throw a server error</button>
    </main>
  );
}
