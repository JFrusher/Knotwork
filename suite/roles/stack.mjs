/*
 * A throwaway local Supabase with every migration and nothing in it, and the
 * environment that points the app at it. Shared by `npm run roles` and the
 * four-role browser tests.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const suite = fileURLToPath(new URL("..", import.meta.url));
const workdir = `${suite}.roles`;

// npm's own file under Node, so this runs the same on Windows.
export const npm = (args, options = { stdio: "inherit" }) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd: suite, ...options });
const supabaseArgs = (...args) => ["exec", "--yes", "supabase@3.8.0", "--", ...args, "--workdir", workdir];
const supabase = (...args) => npm(supabaseArgs(...args));

/** Starts the database from scratch; it is stopped and thrown away when this process exits. */
export function startStack() {
  rmSync(workdir, { recursive: true, force: true });
  mkdirSync(workdir, { recursive: true });
  supabase("init");
  // Supabase's own ports (5432x) are among those a machine gives its outgoing connections, so one could be taken at the start.
  const config = `${workdir}/supabase/config.jsonc`;
  writeFileSync(config, readFileSync(config, "utf8").replaceAll(/\b5(432\d)\b/g, "2$1"));
  mkdirSync(`${workdir}/supabase/migrations`, { recursive: true });
  for (const file of readdirSync(`${suite}../supabase/migrations`)) {
    copyFileSync(`${suite}../supabase/migrations/${file}`, `${workdir}/supabase/migrations/${file}`);
  }
  supabase("stop", "--no-backup");
  process.on("exit", () => supabase("stop", "--no-backup"));
  // Without these Ctrl+C skips the line above, and the database keeps running.
  process.on("SIGINT", () => process.exit(130));
  process.on("SIGTERM", () => process.exit(143));
  supabase("start", "-x", "studio,imgproxy,edge-runtime,logflare,vector,postgres-meta,supavisor");

  const status = npm(supabaseArgs("status", "-o", "env"), { encoding: "utf8" });
  const local = (name) => {
    const found = new RegExp(`^${name}="?([^"\n]+)`, "m").exec(status);
    if (!found) throw new Error(`supabase status gave no ${name}`);
    return found[1];
  };

  /* Set over anything in .env files, so no real database or service is ever reached. */
  const env = {
    ...process.env,
    SUPABASE_URL: local("API_URL"),
    NEXT_PUBLIC_SUPABASE_URL: local("API_URL"),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: local("ANON_KEY"),
    SUPABASE_SERVICE_ROLE_KEY: local("SERVICE_ROLE_KEY"),
    NEXT_PUBLIC_SENTRY_DSN: "",
    NTFY_TOPIC: "",
    RESEND_API_KEY: "",
    COUNTDOWN_FROM: "",
    SWITCHES_ON: "business",
  };
  // The tests make their users with these. Local throwaway keys only.
  writeFileSync(`${workdir}/env.json`, JSON.stringify({ url: env.SUPABASE_URL, anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY }));
  return env;
}
