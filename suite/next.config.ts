import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { env } from "./lib/env";
import { version } from "./package.json";

// Checked here so a misconfigured deploy fails the build rather than answering
// 501 at runtime and looking like a deliberate local-only one. Called for the
// throw, not the value. `next start` evaluates this file too, so a self-hosted
// server started in a different environment from its build refuses to boot.
env();

const development = process.env.NODE_ENV === "development";

/**
 * Which build this is, inlined into every bundle as `process.env.*` and read
 * through `lib/build.ts`.
 */
export function buildInfo() {
  return {
    APP_VERSION: version,
    // Vercel hands the build its commit as `VERCEL_GIT_COMMIT_SHA`. Everywhere
    // else — CI, a laptop, a self-hosted box, `vercel build` — git is asked,
    // and a build that cannot say which commit it is fails here.
    GIT_COMMIT_SHA: (
      process.env.VERCEL_GIT_COMMIT_SHA ?? execSync("git rev-parse HEAD", { encoding: "utf8" })
    )
      .trim()
      .slice(0, 7),
    // Next evaluates this file in more than one process during a build. The
    // first evaluation fixes the time in the environment and the later ones
    // inherit it, so the server and the browser cannot disagree about it.
    BUILD_TIMESTAMP: (process.env.BUILD_TIMESTAMP ??= new Date().toISOString()),
    APP_ENV: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  };
}

const info = buildInfo();

/**
 * Sentry's ingest origin, when there is one.
 *
 * `connect-src 'self'` would silently block every report — the browser refuses
 * the request and the SDK has nowhere to complain to, so error reporting would
 * appear to be configured and send nothing. Derived from the DSN rather than
 * written out, so the two cannot disagree.
 */
export function sentryOrigin(dsn: string | undefined): string | null {
  if (!dsn) return null;
  try {
    return new URL(dsn).origin;
  } catch {
    return null;
  }
}

/**
 * Supabase's origin, when accounts are configured.
 *
 * Accounts (subsystem A) call Supabase directly from the browser —
 * `signInWithOtp`, `getUser`, `onAuthStateChange` all run client-side.
 * Without this, `connect-src 'self'`
 * blocks every one of those calls silently: the browser refuses the request
 * before it leaves the page, and `fetch` reports it as a generic network
 * failure with nothing that names a CSP violation as the cause. Derived from
 * the same `NEXT_PUBLIC_SUPABASE_URL` the browser client itself reads, so
 * the two cannot disagree.
 */
export function supabaseOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Supabase's realtime WebSocket origin. A CSP `https://` source does not cover
 * `wss://`, so without this the browser blocks live sync on every page load.
 */
export function supabaseSocketOrigin(url: string | undefined): string | null {
  const origin = supabaseOrigin(url);
  // http to ws as well as https to wss: a local project is plain http.
  return origin && origin.replace(/^http/, "ws");
}

/**
 * Content Security Policy, without a nonce, and deliberately.
 *
 * The strict form — a per-request nonce from middleware plus `strict-dynamic` —
 * was built first and then abandoned, because it does not work here. Next 16
 * emits fourteen inline bootstrap scripts and stamps a nonce onto none of them,
 * whether the page is prerendered or forced dynamic. Both were tried against a
 * production server; both served a document whose every script the policy would
 * have blocked. A strict policy that blanks the application is worse than an
 * honest permissive one, so this is the permissive one.
 *
 * What is given up is real: with `'unsafe-inline'` on scripts, this policy
 * would not stop an injected `<script>`. What stops one here is that there is
 * nowhere to inject. React escapes what it renders, `parseSvgIcon` refuses an
 * uploaded SVG containing `<script>` by name rather than harvesting its paths,
 * and the single `dangerouslySetInnerHTML` renders a floor plan whose labels
 * the builder escapes.
 *
 * What is kept is the directive that matters most for this application:
 * `connect-src 'self'`, plus exactly the two named exceptions below. The
 * threat worth engineering against is not a defaced page, it is a guest list
 * leaving for somewhere else — and the browser is permitted to talk to this
 * origin, Sentry (when configured) and Supabase (when accounts are
 * configured), and nothing else.
 *
 * Revisit if Next gains working nonce propagation, or if any page ever renders
 * HTML it did not construct itself.
 */
// Turnstile is a script and a frame from Cloudflare, allowed only where a site key is set.
const captchaOrigin = env().NEXT_PUBLIC_TURNSTILE_SITE_KEY ? " https://challenges.cloudflare.com" : "";

const contentSecurityPolicy = [
  "default-src 'self'",
  // `'unsafe-eval'` is React Refresh in development only, never shipped.
  `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}${captchaOrigin}`,
  `frame-src 'self'${captchaOrigin}`,
  // Tailwind v4 emits an inline stylesheet, and every `style={{ … }}` prop in
  // the four tools is rendered into the HTML as a style attribute.
  "style-src 'self' 'unsafe-inline'",
  // `blob:` and `data:` are the PDF previews and the uploaded artwork, read
  // back out of IndexedDB as object URLs.
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  // The two named exceptions. Nothing the page holds can be sent anywhere but
  // here, Sentry (scrubbed as carefully as it is for exactly this reason),
  // and Supabase (which only ever sees an email address or a session token,
  // never a guest list).
  [
    "connect-src 'self'",
    sentryOrigin(env().NEXT_PUBLIC_SENTRY_DSN),
    supabaseOrigin(env().NEXT_PUBLIC_SUPABASE_URL),
    supabaseSocketOrigin(env().NEXT_PUBLIC_SUPABASE_URL),
  ]
    .filter(Boolean)
    .join(" "),
  // jsPDF and pdf-lib start workers from blob URLs.
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // Vercel sets this too. Stated anyway, so the guarantee follows the app
  // rather than the host it happens to be on.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // `frame-ancestors 'none'` above is the modern form and covers browsers that
  // read it; this is for the ones that do not.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // None of these are used, and a guest link is a public URL that should not be
  // able to ask for any of them.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

/** Which build answered, on every response — the first question about any bug. */
const buildHeaders = [
  { key: "X-App-Version", value: info.APP_VERSION },
  { key: "X-Commit-SHA", value: info.GIT_COMMIT_SHA },
];

const nextConfig: NextConfig = {
  env: info,
  // Browser source maps, served alongside the bundles. This is AGPL software
  // whose source is already public, so they reveal nothing new, and Sentry
  // fetches them from the deployment to turn minified frames back into lines.
  productionBrowserSourceMaps: true,
  // Next traces sharp (three platform builds, ~47 MB) into every server
  // function for its image optimizer. Nothing here uses `next/image`, Vercel
  // optimizes images on its own infrastructure, and `next/og` renders with
  // resvg, so the weight was dead and stored again with every deployment.
  outputFileTracingExcludes: {
    "*": ["../node_modules/sharp/**", "../node_modules/@img/**"],
  },
  async headers() {
    return [{ source: "/:path*", headers: [...securityHeaders, ...buildHeaders] }];
  },
  // Place cards became Stationery when it grew past cards. A bookmark, or a
  // link Seating printed, still lands there, with its ?piece= kept.
  async redirects() {
    return [{ source: "/place-cards", destination: "/stationery", permanent: true }];
  },
};

// Uploads source maps at build time, only where SENTRY_AUTH_TOKEN is set (Vercel); without it the build is unchanged.
// No tunnelRoute: reports go straight to the DSN origin the CSP already allows.
export default withSentryConfig(nextConfig, {
  org: "knotwork",
  project: "sentry-bronze-ridge",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  // Must equal `sentryBuild.release` (lib/sentry/build.ts), or Sentry cannot match a report to its source maps.
  release: { name: `knotwork-suite@${info.APP_VERSION}+${info.GIT_COMMIT_SHA}` },
});
export { buildHeaders, contentSecurityPolicy, securityHeaders };
