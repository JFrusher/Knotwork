import { execFileSync, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { expect, test } from "vitest"

const workflow = readFileSync(resolve(__dirname, "../../.github/workflows/nightly.yml"), "utf8")
const step = /- name: Release main\n[\s\S]*?run: \|\n((?: {10}.*\n|\n)+)/.exec(workflow)![1].replace(/^ {10}/gm, "")

// gh stands in for GitHub: run 2 appears once the database workflow is started.
const gh = `#!/usr/bin/env bash
case "$*" in
  *check-runs*) echo true ;;
  *"/status "*) echo success ;;
  "run list"*) if [ -f dispatched ]; then echo 2; else echo 1; fi ;;
  "workflow run database.yml"*) touch dispatched; echo database >> log ;;
  "run watch 2"*) exit "$DATABASE_EXIT" ;;
  "pr create"*) echo https://example.invalid/pull/7 ;;
  "api -X PUT"*) echo merge >> log; echo abc ;;
esac
`

function release(databaseExit: number, conflict = false) {
  const dir = mkdtempSync(join(tmpdir(), "nightly-"))
  const file = (path: string, text: string) => {
    mkdirSync(join(dir, path, ".."), { recursive: true })
    writeFileSync(join(dir, path), text)
    chmodSync(join(dir, path), 0o755)
  }
  const env = {
    ...process.env,
    PATH: `${join(dir, "bin")}:${process.env.PATH}`,
    DATABASE_EXIT: String(databaseExit),
    GITHUB_REPOSITORY: "o/r",
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.invalid",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.invalid",
  }
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, env })
  file("bin/gh", gh)
  file("bin/sleep", "#!/usr/bin/env bash\n")
  file("suite/package.json", '{"version":"1.0.0"}')
  file(".github/release-live.sh", "echo release >> log\n")
  git("init", "-q", "-b", "main")
  git("commit", "-qm", "live", "--allow-empty")
  const commit = (text: string) => {
    file("app.txt", text)
    git("add", "app.txt")
    git("commit", "-qm", text)
  }
  if (conflict) {
    git("checkout", "-qb", "live")
    commit("hotfix")
    git("update-ref", "refs/remotes/origin/production", "HEAD")
    git("checkout", "-q", "main")
  } else git("update-ref", "refs/remotes/origin/production", "HEAD")
  commit("waiting")
  const { status } = spawnSync("bash", ["-e", "-c", step], { cwd: dir, env })
  const log = join(dir, "log")
  return { status, log: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [] }
}

test("the live database changes before the new code is merged", () => {
  expect(release(0)).toEqual({ status: 0, log: ["database", "merge", "release"] })
})

test("a database change that fails keeps the new code off the live site", () => {
  expect(release(1)).toEqual({ status: 1, log: ["database"] })
})

test("a release that could not merge leaves the live database alone", () => {
  expect(release(0, true)).toEqual({ status: 1, log: [] })
})
