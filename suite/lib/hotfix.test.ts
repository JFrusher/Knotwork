import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { expect, test } from "vitest"

const script = resolve(__dirname, "../../.github/hotfix-pick.sh")

test("a hotfix takes one fix from main and refuses one that would jump a waiting migration", () => {
  const dir = mkdtempSync(join(tmpdir(), "hotfix-"))
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.invalid",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.invalid",
  }
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, env }).toString().trim()
  const commit = (files: Record<string, string>) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), text)
    }
    git("add", "-A")
    git("commit", "-qm", Object.keys(files).join(" "))
    return git("rev-parse", "HEAD")
  }
  const hotfix = (sha: string) => spawnSync("bash", [script, sha], { cwd: dir, env, encoding: "utf8" })
  const read = (path: string) => readFileSync(join(dir, path), "utf8")

  git("init", "-q", "-b", "main")
  const json = (value: object) => `${JSON.stringify(value, null, 2)}\n`
  const version = (v: string, deps = {}) => json({ version: v, dependencies: deps })
  const lock = (v: string, deps = {}) => json({ packages: { suite: { version: v, dependencies: deps } } })
  const live = commit({ "CHANGELOG.md": "1\n", "suite/package.json": version("1"), "package-lock.json": lock("1") })
  commit({ "waiting.txt": "not this\n", "supabase/migrations/2_waiting.sql": "" })
  const fix = commit({ "fix.txt": "fixed\n", "CHANGELOG.md": "2\n1\n", "suite/package.json": version("2") })
  const later = commit({ "supabase/migrations/3_later.sql": "" })
  const bump = commit({ "suite/package.json": version("3", { a: "2" }), "package-lock.json": lock("3", { a: "2" }) })
  git("update-ref", "refs/remotes/origin/main", "main")
  git("checkout", "-q", "--detach", live)

  const refused = hotfix(later)
  expect(refused.status).toBe(1)
  expect(refused.stdout).toContain("must run before")
  expect(git("rev-parse", "HEAD")).toBe(live)

  expect(hotfix(fix).status).toBe(0)
  expect(read("fix.txt")).toBe("fixed\n")
  expect(read("CHANGELOG.md")).toBe("1\n")
  expect(read("suite/package.json")).toBe(version("1"))
  expect(git("ls-files")).not.toContain("waiting")

  expect(hotfix(fix).stdout).toContain("Already in the live code")

  // A dependency fix travels with live's version number, not main's.
  git("checkout", "-q", "--detach", live)
  git("cherry-pick", fix)
  git("checkout", "-q", "HEAD~1", "--", "suite/package.json", "CHANGELOG.md")
  git("commit", "-qm", "live versions")
  expect(hotfix(bump).status).toBe(0)
  expect(read("suite/package.json")).toBe(version("1", { a: "2" }))
  expect(read("package-lock.json")).toBe(lock("1", { a: "2" }))
})
