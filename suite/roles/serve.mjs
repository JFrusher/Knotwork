/* The app on port 3200 against a throwaway database, for the four-role browser tests. */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { npm, startStack, suite } from "./stack.mjs";

const env = { ...startStack(), GROQ_API_KEY: "e2e-not-a-key" };
npm(["run", "build"], { stdio: "inherit", env });
// Node on Next's own file, not npx, so that stopping this stops the app too.
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
// Idle connections outlast any test: dropped after Next's 5 seconds, one could be cut as a test reused it (ECONNRESET).
const server = spawn(process.execPath, [next, "start", "-p", "3200", "--keepAliveTimeout", "120000"], { cwd: suite, env, stdio: "inherit" });
process.on("exit", () => server.kill());
server.on("exit", (code) => process.exit(code ?? 1));
