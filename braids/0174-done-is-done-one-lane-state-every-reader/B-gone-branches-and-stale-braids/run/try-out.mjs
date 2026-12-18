// The try-out of braid 0174: a story's PR merged, its branch deleted on origin while a stale worktree still has it, and
// every reader side by side. Run against a built checkout: node try-out.mjs <repo root with dist/>. `gh` and T3 are
// stand-ins; everything else is real Git in a temporary folder.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const build = resolve(process.argv[2] ?? ".");
const load = (file) => import(pathToFileURL(join(build, "dist", file)).href);
const base = mkdtempSync(join(tmpdir(), "braid-tryout-"));
process.env.HOME = process.env.USERPROFILE = base;
process.env.GIT_CONFIG_NOSYSTEM = "1";
delete process.env.T3CODE_THREAD_ID;
const root = join(base, "proj");
const stale = join(base, "stale");
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (dir, path, text) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const commit = (dir, message) => {
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "--allow-empty", "-m", message);
};
const brief = (status) => `---\nid: '0002'\ntitle: "A story"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

try {
  git(base, "init", "-q", "--bare", "-b", "main", "remote.git");
  git(base, "init", "-q", "-b", "main", "proj");
  git(root, "config", "user.name", "t");
  git(root, "config", "user.email", "t@example.com");
  git(root, "remote", "add", "origin", join(base, "remote.git"));
  put(root, "BRAID.md", "---\nmain: main\nci: none\n---\n");
  put(root, "braids/0002-story/brief.md", brief("Planned"));
  commit(root, "init");
  git(root, "push", "-q", "origin", "main");
  git(root, "worktree", "add", "-q", "-b", "braid/0002-story", stale);
  put(stale, "braids/0002-story/brief.md", brief("Working"));
  commit(stale, "start");
  git(stale, "push", "-q", "-u", "origin", "braid/0002-story");
  const { recordEvent, loadLifecycle } = await load("braids/lifecycle.js");
  recordEvent(root, "0002", { kind: "started", at: new Date().toISOString(), thread: null, branch: "braid/0002-story" });
  // The story's PR merges into main; its branch is deleted on origin; the worktree keeps it and gets one more commit.
  git(root, "merge", "-q", "--no-ff", "-m", "Merge pull request #7", "braid/0002-story");
  git(root, "push", "-q", "origin", "main");
  git(root, "push", "-q", "origin", "--delete", "braid/0002-story");
  git(root, "fetch", "-q", "--prune");
  commit(stale, "a leftover commit");

  const merged = { number: 7, url: "https://github.com/o/r/pull/7", state: "MERGED", headRefName: "braid/0002-story", mergedAt: new Date().toISOString(), statusCheckRollup: [] };
  const answered = () => ({ status: 0, stdout: JSON.stringify([merged]), stderr: "" });
  const unreadable = () => ({ status: 1, stdout: "", stderr: "stand-in: GitHub can't be reached" });
  const ok = (data) => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });
  const t3 = (_root, args) => Promise.resolve(args[1] === "list" ? ok([]) : ok({ thread: { branch: null, worktreePath: null, pendingRequestCount: 0 } }));

  const { readGithub, resetGithubMemory } = await load("board/github.js");
  const { statusCommand } = await load("commands/coordinate.js");
  const { listBraids } = await load("commands/braids.js");
  const { loadLiveBraids } = await load("braids/branches.js");
  const { readSignals } = await load("board/signals.js");
  const { toCard } = await load("board/model.js");

  // What a running board does after its read (absent before this braid): record Done for a merge it saw.
  if (existsSync(join(build, "dist/board/record-done.js"))) {
    const { doneRecorder } = await load("board/record-done.js");
    const github = await readGithub(root, answered);
    await doneRecorder()({ root, good: { github, braids: loadLiveBraids(root), sig: readSignals(root, github) } }, new Date(), console.log);
  }
  console.log(`record: ${(loadLifecycle(root).get("0002")?.events ?? []).map((e) => e.kind).join(", ")}`);

  put(base, "plan.md", "---\nprogramme: p\ntitle: P\ngoal: G\nstate: running\nrows:\n  - P1 | 0002 | A story | done\n---\n");
  for (const [name, gh] of [["GitHub answers", answered], ["GitHub unreadable", unreadable]]) {
    console.log(`\n== ${name}`);
    resetGithubMemory();
    const status = await statusCommand(root, ["2"], { gh, t3 });
    console.log(`braid status       | ${status.split("\n").find((l) => l.startsWith("0002"))}`);
    resetGithubMemory();
    console.log(`braid list         | ${listBraids(root, gh).split("\n")[0]}`);
    // Its notes (a row saying done for a braid that isn't) are on standard error.
    const plan = spawnSync(process.execPath, [join(build, "dist/cli.js"), "check", "--plan", join(base, "plan.md")], { cwd: root, encoding: "utf8" });
    console.log(`braid check --plan | ${`${plan.stdout}${plan.stderr}`.replaceAll(base, "<tmp>").trim().split("\n").join(" / ")}`);
    resetGithubMemory();
    const github = await readGithub(root, gh);
    const braid = loadLiveBraids(root).find((b) => b.number === "0002");
    const card = toCard(braid, github, { status: { state: "ok" }, threads: new Map() }, readSignals(root, github));
    console.log(`board card         | lane ${card.lane}, status ${card.status}, read from ${card.branch ?? "main"}`);
  }
} finally {
  rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
}
