export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Temporary: see app/sentry-example-page.
export function GET() {
  throw new Error("Sentry test: server error");
}
