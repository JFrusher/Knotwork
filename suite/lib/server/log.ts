import * as Sentry from "@sentry/nextjs";
import pino from "pino";
import { build } from "@/lib/build";

/**
 * The server's log: one JSON object per line on stdout, which is what Vercel's
 * log view and every log drain parse into searchable fields.
 *
 * Every line names the build that wrote it, so a log line and a Sentry report
 * can be matched to a commit without guessing which deploy was live.
 *
 * Log what happened, never what it happened to: a guest list is the one thing
 * this app exists to keep on the device, and an error object is the only thing
 * logged here that was not written by hand.
 *
 * An error logged at `error` goes to Sentry as well: a route that catches its
 * failure and answers 500 has hidden it from Sentry otherwise. The label and the
 * request id go with it, and `scrubEvent` cuts anything personal out of the message.
 *
 * `LOG_LEVEL` is read here rather than through `env()`, so that the log works
 * when the environment does not — which is when it is needed most. Pino throws
 * on a level it does not know, so a typo still fails at boot.
 */
export const log = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === "production" ? "info" : "debug"),
  // Labels rather than pino's numbers, which no log viewer shows as levels.
  formatters: { level: (label) => ({ level: label }) },
  timestamp: pino.stdTimeFunctions.isoTime,
  hooks: {
    logMethod(args, method, level) {
      const [first, label] = args as unknown[];
      if (level >= 50 && typeof first === "object" && first !== null && "err" in first) {
        reportLogged(first.err, String(label), String(this.bindings().requestId));
      }
      method.apply(this, args);
    },
  },
  base: { version: build.version, commit: build.commit, env: build.environment },
});

/** Set on every request by `proxy.ts`, and echoed on every response. */
export const REQUEST_ID_HEADER = "x-request-id";

/** The log, for one request: every line it writes carries that request's id. */
export function requestLog(request: Request): pino.Logger {
  return log.child({ requestId: request.headers.get(REQUEST_ID_HEADER) });
}

function reportLogged(err: unknown, label: string, requestId: string): void {
  Sentry.withScope((scope) => {
    scope.setTags({ where: label, request_id: requestId });
    // Supabase and Postgres errors say what kind they are in a code, which names nobody.
    if (typeof err === "object" && err !== null && "code" in err) scope.setTag("code", String(err.code));
    // The one public call that also holds a Vercel function open until the report is sent.
    Sentry.captureRequestError(err, { path: "", method: "", headers: {} }, { routerKind: "App Router", routePath: label, routeType: "route" });
  });
}
