import { z } from "zod";

/**
 * The environment, checked once, at build.
 *
 * Two things made this worth having. The app is meant to run with no backend at
 * all — that is not a degraded mode, it is the default, and the schema has to
 * keep saying so. But *half* a backend was indistinguishable from none: a URL
 * with no service key fell through the same `if (!url || !key) return null` and
 * the endpoints answered 501, so a typo in one Vercel variable looked exactly
 * like a deliberate local-only deploy. The failure was silent, and it was
 * silent on the one path where data leaves the device.
 *
 * So: all of it, or none of it, and never half.
 */

/**
 * An unset variable and an empty one are the same thing here.
 *
 * `.env` files and dashboard fields both yield `""` for a variable someone
 * cleared, and `z.url()` rejects that with "invalid URL" — which reads as a
 * malformed address rather than an absent one, and sends you looking for a typo
 * in a value that is not there.
 *
 * Values are trimmed first. Pasting into a dashboard field picks up a trailing
 * newline more often than anyone would like, and a variable that is correct
 * apart from invisible whitespace is the worst kind of wrong: it fails, and the
 * value looks right in every place you can see it.
 */
const absent = <T extends z.ZodType>(inner: T) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }, inner.optional());

/**
 * A URL, complained about in terms of the mistake actually being made.
 *
 * Supabase displays a project's address as a bare host — `xyz.supabase.co` —
 * so that is what gets pasted, and `new URL()` rejects it. "Invalid URL" then
 * sends you hunting a typo in a value that is correct apart from a scheme
 * nobody was shown.
 */
const url = (name: string) =>
  z.url({
    error: `${name} must be a full URL including https:// — Supabase shows the bare host, which is not enough.`,
  });

const schema = z
  .object({
    SUPABASE_URL: absent(url("SUPABASE_URL")),
    SUPABASE_SERVICE_ROLE_KEY: absent(z.string().min(1)),

    /**
     * Public by design — Supabase's anon key identifies a project and is safe to
     * ship to the browser; it is what lets the client SDK call Supabase Auth
     * directly (magic-link sign-in) without a round trip through this server.
     */
    NEXT_PUBLIC_SUPABASE_ANON_KEY: absent(z.string().min(1)),

    /** Same value as SUPABASE_URL, duplicated under a NEXT_PUBLIC_ name so the
     *  browser client (which cannot read the server-only env()) can use it. */
    NEXT_PUBLIC_SUPABASE_URL: absent(url("NEXT_PUBLIC_SUPABASE_URL")),

    /** Public by design — a DSN identifies a project, it does not authorise. */
    NEXT_PUBLIC_SENTRY_DSN: absent(url("NEXT_PUBLIC_SENTRY_DSN")),

    /**
     * Cloudflare Turnstile's public site key. Unset means no captcha widget,
     * so Supabase's captcha protection must be off. Its secret key lives in
     * Supabase's settings, not here.
     */
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: absent(z.string().min(1)),

    /**
     * Shared secret for the retention sweep, which Vercel Cron presents as a
     * bearer token. Unset means the endpoint refuses everything — the safe
     * direction for a route whose whole job is deleting.
     */
    CRON_SECRET: absent(z.string().min(16)),

    /**
     * Set by Vercel to the project's production hostname, without a scheme.
     * Canonical URLs, the sitemap and OpenGraph tags are all derived from it,
     * so no hostname is written into the source.
     */
    VERCEL_PROJECT_PRODUCTION_URL: absent(z.string().min(1)),

    /**
     * Set to "1" by Vercel on its own builds. Vercel Web Analytics is served
     * from the deployment itself, so anywhere else its script is a 404 on
     * every page load.
     */
    VERCEL: absent(z.literal("1")),

    /**
     * The assistant's model provider (Groq). Unset means no assistant: the
     * button does not appear and the endpoint answers 501.
     */
    GROQ_API_KEY: absent(z.string().min(1)),

    /** The token OpenAI gives to prove this domain is ours, for the ChatGPT app directory. Unset: 404. */
    OPENAI_APPS_CHALLENGE: absent(z.string().min(1)),

    /**
     * Sending email from the couple's own Gmail or Outlook. Each provider is
     * an OAuth client: both of its pair, or neither. MAIL_TOKEN_KEY (32 bytes,
     * base64) encrypts the tokens at rest, and is needed once either is set.
     */
    GOOGLE_MAIL_CLIENT_ID: absent(z.string().min(1)),
    GOOGLE_MAIL_CLIENT_SECRET: absent(z.string().min(1)),
    MICROSOFT_MAIL_CLIENT_ID: absent(z.string().min(1)),
    MICROSOFT_MAIL_CLIENT_SECRET: absent(z.string().min(1)),
    MAIL_TOKEN_KEY: absent(
      z.string().refine((v) => Buffer.from(v, "base64").length === 32, "MAIL_TOKEN_KEY must be 32 bytes, base64: openssl rand -base64 32"),
    ),

    /**
     * Opt-in countdown emails, sent through Resend from a domain verified there.
     * COUNTDOWN_FROM is the sender, e.g. `Knotwork <hello@mail.example.com>`.
     * Both or neither: with neither, the setting does not appear and the cron
     * answers 501.
     */
    RESEND_API_KEY: absent(z.string().min(1)),
    COUNTDOWN_FROM: absent(z.string().min(3)),

    /** The one signed-in email allowed to open /usage, the anonymous usage counts. Unset: that page is a 404. */
    ANALYTICS_OWNER_EMAIL: absent(z.email()),

    /**
     * The ntfy.sh channel the owner's phone subscribes to. A secret: anyone who
     * knows it can read the alerts. Unset means no alerts.
     */
    NTFY_TOPIC: absent(z.string().regex(/^[A-Za-z0-9_-]{16,64}$/)),

    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  })
  .superRefine((env, ctx) => {
    const url = Boolean(env.SUPABASE_URL);
    const key = Boolean(env.SUPABASE_SERVICE_ROLE_KEY);
    if (url !== key) {
      ctx.addIssue({
        code: "custom",
        path: [url ? "SUPABASE_SERVICE_ROLE_KEY" : "SUPABASE_URL"],
        message:
          "Supabase is half-configured. Set both SUPABASE_URL and " +
          "SUPABASE_SERVICE_ROLE_KEY, or neither — with neither, the app runs " +
          "local-only, which is a supported deployment.",
      });
    }
    if (Boolean(env.RESEND_API_KEY) !== Boolean(env.COUNTDOWN_FROM)) {
      ctx.addIssue({
        code: "custom",
        path: [env.RESEND_API_KEY ? "COUNTDOWN_FROM" : "RESEND_API_KEY"],
        message: "Set both RESEND_API_KEY and COUNTDOWN_FROM, or neither.",
      });
    }
    for (const [id, secret] of [
      ["GOOGLE_MAIL_CLIENT_ID", "GOOGLE_MAIL_CLIENT_SECRET"],
      ["MICROSOFT_MAIL_CLIENT_ID", "MICROSOFT_MAIL_CLIENT_SECRET"],
    ] as const) {
      if (Boolean(env[id]) !== Boolean(env[secret])) {
        ctx.addIssue({ code: "custom", path: [env[id] ? secret : id], message: `Set both ${id} and ${secret}, or neither.` });
      }
      if (env[id] && !env.MAIL_TOKEN_KEY) {
        ctx.addIssue({ code: "custom", path: ["MAIL_TOKEN_KEY"], message: `${id} is set, so MAIL_TOKEN_KEY is needed to keep its tokens encrypted.` });
      }
    }
  });

type Env = z.infer<typeof schema>;

/** Exported for the tests, which need to try environments this process is not in. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const lines = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Environment is not usable:\n${lines.join("\n")}`);
}

let cached: Env | undefined;

/**
 * The validated environment.
 *
 * Memoised rather than evaluated at module load: importing this file must not
 * be what decides whether the build fails. `next.config.ts` calls it
 * deliberately, so the error arrives at build time with everything else the
 * config knows, rather than from whichever route happened to be compiled first.
 */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Exported for tests to reset the memoized env(). */
export function resetCache(): void {
  cached = undefined;
}

/** Whether this deployment is on Vercel, which serves its own analytics endpoint. */
export function onVercel(): boolean {
  return env().VERCEL === "1";
}

/** Whether this deployment has accounts/sign-in available at all. */
export function accountsConfigured(): boolean {
  const { SUPABASE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = env();
  return Boolean(SUPABASE_URL && NEXT_PUBLIC_SUPABASE_URL && NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Whether this deployment can send countdown emails: a sender, and accounts to opt in from. */
export function countdownConfigured(): boolean {
  return Boolean(env().RESEND_API_KEY) && accountsConfigured();
}

/** Whether this deployment has Charis, the assistant: a model key, and accounts to limit it by. */
export function charisAvailable(): boolean {
  return Boolean(env().GROQ_API_KEY);
}

/**
 * Where this deployment lives, as an absolute origin.
 *
 * Vercel supplies the hostname; everything else derives from it. Falls back to
 * localhost so a development build produces valid absolute URLs rather than
 * `undefined/privacy` in an OpenGraph tag.
 */
export function siteUrl(): string {
  const host = env().VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}
