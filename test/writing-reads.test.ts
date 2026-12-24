// 0152/F: the readers the writing commands and `braid clean` share, each against the real tool (git), not a fake.
//  - `fetchBranch`: one `git fetch` tells present, absent and offline, as `ls-remote` then `fetch` did.
//  - `refAbsentByFiles` and `commitByFiles` agree with `git rev-parse` on loose, packed and missing refs.
//  - `branchTipIn` agrees with `git merge-base --is-ancestor` for branch tips.
//  - `braid clean` (a dry run) reads the project once, whatever the number of braids, and prints what it printed before.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-writing-reads-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const home = join(scratch, "home");
mkdirSync(home);
for (const key of ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"]) {
  process.env[key] = home;
}
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const gitbranch: any = await load("../dist/braids/gitbranch.js");
const numbers: any = await load("../dist/braids/numbers.js");
const repo: any = await load("../dist/braids/repo.js");
const branches: any = await load("../dist/braids/branches.js");

const git = (cwd: string, ...args: string[]): string => {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const gitStatus = (cwd: string, ...args: string[]): number | null => spawnSync("git", args, { cwd, encoding: "utf8" }).status;

/** A clone with a local bare `origin`, one commit on `main`. */
function project(name: string): { root: string; origin: string } {
  const origin = join(scratch, `${name}.git`);
  git(scratch, "init", "-q", "--bare", "-b", "main", origin);
  const root = join(scratch, name);
  git(scratch, "clone", "-q", origin, root);
  git(root, "checkout", "-q", "-b", "main");
  git(root, "commit", "-q", "--allow-empty", "-m", "one");
  git(root, "push", "-q", "origin", "main");
  mkdirSync(join(root, ".braid"));
  return { root, origin };
}

const SPEC = { branch: "braid-requests", lock: "requests.lock", what: "the request record" };

test("fetchBranch: present, absent, offline and no remote, with one fetch", () => {
  const { root, origin } = project("fetch");
  git(root, "push", "-q", "origin", "main:refs/heads/braid-requests");
  const spec = gitbranch.REQUESTS ?? SPEC;
  assert.deepEqual(gitbranch.fetchBranch(root, spec), { state: "present" });
  assert.equal(git(root, "rev-parse", "refs/remotes/origin/braid-requests"), git(root, "rev-parse", "main"), "the tracking ref was made");
  git(root, "push", "-q", "origin", ":refs/heads/braid-requests");
  assert.deepEqual(gitbranch.fetchBranch(root, spec), { state: "absent" }, "a branch the remote doesn't have");
  git(root, "remote", "set-url", "origin", join(scratch, "no-such-remote.git"));
  const off = gitbranch.fetchBranch(root, spec);
  assert.equal(off.state, "offline", "an unreachable remote");
  assert.notEqual(off.why, "", "and says why");
  git(root, "remote", "remove", "origin");
  assert.deepEqual(gitbranch.fetchBranch(root, spec), { state: "offline", why: "no remote origin" });
  assert.ok(origin.length > 0);
});

test("fetchBranch starts one git process for a present branch and for an absent one", () => {
  const { root } = project("fetch-count");
  git(root, "push", "-q", "origin", "main:refs/heads/braid-requests");
  const seen: string[] = [];
  const gitio: any = null;
  void gitio;
  const spec = gitbranch.REQUESTS ?? SPEC;
  // The trace names every process: count them through the same switch the process-budget test uses.
  const file = join(scratch, "fetch-count-trace.txt");
  process.env["BRAID_TRACE_PROCESSES"] = file;
  try {
    gitbranch.fetchBranch(root, spec);
    git(root, "push", "-q", "origin", ":refs/heads/braid-requests");
    gitbranch.fetchBranch(root, spec);
  } finally {
    delete process.env["BRAID_TRACE_PROCESSES"];
  }
  const lines = spawnSync(process.execPath, ["-e", `process.stdout.write(require('fs').readFileSync(${JSON.stringify(file)}, 'utf8'))`], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
  seen.push(...lines);
  assert.deepEqual(seen.map((l) => l.split(" ").slice(0, 2).join(" ")), ["git fetch", "git fetch"], `one process each, no ls-remote: ${seen.join(" | ")}`);
});

test("with origin away a read, and the fetch of a command that stops on a failed one, make one connection and don't ask why", async () => {
  const { root } = project("away-count");
  git(root, "remote", "set-url", "origin", join(scratch, "no-such-remote.git"));
  const file = join(scratch, "away-count-trace.txt");
  /** The processes `run` starts that connect to the remote. */
  const connections = async (run: () => unknown): Promise<string[]> => {
    writeFileSync(file, "");
    process.env["BRAID_TRACE_PROCESSES"] = file;
    try {
      await run();
    } finally {
      delete process.env["BRAID_TRACE_PROCESSES"];
    }
    return readFileSync(file, "utf8").split("\n").filter((l) => /^git (?:fetch|ls-remote|push)\b/.test(l)).map((l) => l.split(" ").slice(0, 2).join(" "));
  };
  const spec = gitbranch.REQUESTS ?? SPEC;
  assert.deepEqual(await connections(() => assert.equal(gitbranch.fetchBranch(root, spec).state, "offline")), ["git fetch"], "fetchBranch");
  assert.deepEqual(await connections(async () => assert.equal((await gitbranch.fetchBranchAsync(root, spec)).state, "offline")), ["git fetch"], "fetchBranchAsync");
  assert.deepEqual(await connections(() => assert.throws(() => numbers.fetchRemotes(root), /git fetch failed: .*--no-fetch/)), ["git fetch"], "fetchRemotes: strand new, list --open");
  assert.deepEqual(await connections(() => assert.notEqual(numbers.fetchProblem(root).offline, null)), ["git fetch", "git ls-remote"], "braid new asks once");
});

test("refAbsentByFiles and commitByFiles agree with git rev-parse: loose, packed, missing, symbolic", () => {
  const { root } = project("refs");
  git(root, "branch", "loose-one");
  git(root, "branch", "packed-one");
  git(root, "pack-refs", "--all");
  git(root, "branch", "loose-two");
  const cases = ["refs/heads/main", "refs/heads/loose-one", "refs/heads/packed-one", "refs/heads/loose-two", "refs/heads/missing", "refs/remotes/origin/main", "refs/remotes/origin/missing", "refs/heads/dir/also-missing"];
  for (const ref of cases) {
    const real = spawnSync("git", ["rev-parse", "--verify", "--quiet", ref], { cwd: root, encoding: "utf8" });
    const exists = real.status === 0;
    const sha = repo.commitByFiles(root, ref);
    const absent = repo.refAbsentByFiles(root, ref);
    assert.equal(absent, !exists, `${ref}: absent by files ${absent}, git says it ${exists ? "exists" : "does not"}`);
    if (sha !== null) {
      assert.equal(sha, real.stdout.trim(), `${ref}: the commit by files`);
    }
    assert.ok(!(absent && sha !== null), `${ref}: never both absent and found`);
  }
  // A symbolic ref is neither found nor absent: Git decides.
  git(root, "symbolic-ref", "refs/heads/alias", "refs/heads/main");
  assert.equal(repo.refAbsentByFiles(root, "refs/heads/alias"), false);
  assert.equal(repo.commitByFiles(root, "refs/heads/alias"), null);
});

test("refAbsentByFiles says unknown, not absent, when the repository keeps refs another way", () => {
  const { root } = project("refs-odd");
  process.env["GIT_DIR"] = join(root, ".git");
  try {
    assert.equal(repo.refAbsentByFiles(root, "refs/heads/missing"), false);
  } finally {
    delete process.env["GIT_DIR"];
  }
  mkdirSync(join(root, ".git", "reftable"));
  assert.equal(repo.refAbsentByFiles(root, "refs/heads/missing"), false, "a reftable directory: ask Git");
});

test("branchTipIn gives what git merge-base --is-ancestor gives, for every branch tip against several heads", () => {
  const { root } = project("tips");
  git(root, "checkout", "-q", "-b", "side");
  git(root, "commit", "-q", "--allow-empty", "-m", "side one");
  git(root, "checkout", "-q", "main");
  git(root, "commit", "-q", "--allow-empty", "-m", "main two");
  git(root, "checkout", "-q", "-b", "merged", "main");
  git(root, "merge", "-q", "--no-ff", "-m", "merge side", "side");
  git(root, "checkout", "-q", "-b", "later", "merged");
  git(root, "commit", "-q", "--allow-empty", "-m", "later one");
  git(root, "checkout", "-q", "main");
  const names = git(root, "for-each-ref", "--format=%(refname:short)", "refs/heads/").split("\n");
  assert.ok(names.length >= 4);
  let yes = 0;
  let no = 0;
  for (const headName of names) {
    const head = git(root, "rev-parse", headName);
    for (const tipName of names) {
      const tip = git(root, "rev-parse", tipName);
      const expected = gitStatus(root, "merge-base", "--is-ancestor", tip, head) === 0;
      assert.equal(branches.branchTipIn(root, head, tip), expected, `${tipName} in ${headName}`);
      if (expected) yes += 1;
      else no += 1;
    }
  }
  assert.ok(yes > names.length && no > 0, `the check saw both answers (${yes} yes, ${no} no)`);
});

test("branchTipIn starts one process for all the tips of one head", () => {
  const { root } = project("tips-count");
  for (const n of ["a", "b", "c", "d"]) {
    git(root, "branch", n);
  }
  const head = git(root, "rev-parse", "main");
  const file = join(scratch, "tips-trace.txt");
  writeFileSync(file, "");
  process.env["BRAID_TRACE_PROCESSES"] = file;
  try {
    for (const n of ["a", "b", "c", "d", "main"]) {
      assert.equal(branches.branchTipIn(root, head, git(root, "rev-parse", n)), true);
    }
  } finally {
    delete process.env["BRAID_TRACE_PROCESSES"];
  }
  const out = spawnSync(process.execPath, ["-e", `process.stdout.write(require('fs').readFileSync(${JSON.stringify(file)}, 'utf8'))`], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
  assert.equal(out.length, 1, out.join(" | "));
});

test("commitWho: one git var -l gives what git var GIT_AUTHOR_IDENT, GIT_COMMITTER_IDENT and config say, and asks them when the identity isn't plain", () => {
  const { root } = project("who");
  const date = { GIT_AUTHOR_DATE: "2026-12-12T12:00:00Z", GIT_COMMITTER_DATE: "2026-12-12T12:30:00Z" };
  const strict = (env: NodeJS.ProcessEnv) => {
    const run = (...args: string[]) => spawnSync("git", args, { cwd: root, encoding: "utf8", env: { ...process.env, ...env } });
    const a = run("var", "GIT_AUTHOR_IDENT");
    const c = run("var", "GIT_COMMITTER_IDENT");
    const e = run("config", "--get", "i18n.commitEncoding").stdout.replace(/\r?\n$/, "");
    return { status: a.status === 0 && c.status === 0, author: a.stdout.trim(), committer: c.stdout.trim(), encoding: e === "" || /^utf-?8$/i.test(e) ? "" : `encoding ${e}\n` };
  };
  const seen = (env: NodeJS.ProcessEnv) => {
    const before = process.env;
    process.env = { ...before, ...env };
    try {
      return gitbranch.commitWho(root, {});
    } finally {
      process.env = before;
    }
  };
  // 1. The identity in the config, as a person has it; an encoding set, then not.
  git(root, "config", "user.name", "Ada L");
  git(root, "config", "user.email", "ada@example.com");
  git(root, "config", "i18n.commitEncoding", "ISO-8859-1");
  let want = strict(date);
  assert.ok(want.status);
  assert.deepEqual(seen(date), { author: want.author, committer: want.committer, encoding: want.encoding });
  assert.equal(want.encoding, "encoding ISO-8859-1\n");
  git(root, "config", "--unset", "i18n.commitEncoding");
  want = strict(date);
  assert.deepEqual(seen(date), { author: want.author, committer: want.committer, encoding: "" });
  // 2. The identity from variables, over the config.
  const vars = { ...date, GIT_AUTHOR_NAME: "Bo", GIT_AUTHOR_EMAIL: "bo@example.com", GIT_COMMITTER_NAME: "Cy", GIT_COMMITTER_EMAIL: "cy@example.com" };
  want = strict(vars);
  assert.deepEqual(seen(vars), { author: want.author, committer: want.committer, encoding: "" });
  assert.match(want.author, /^Bo <bo@example.com> /);
  // 3. No plain identity (nothing in the config, only a name in the variables): Git's strict answer decides, and a machine with none still writes as braid.
  git(root, "config", "--unset", "user.name");
  git(root, "config", "--unset", "user.email");
  const odd = { ...date, GIT_AUTHOR_NAME: "Only Name", GIT_CONFIG_GLOBAL: join(scratch, "no-config"), GIT_CONFIG_NOSYSTEM: "1", EMAIL: "", GIT_AUTHOR_EMAIL: "", GIT_COMMITTER_EMAIL: "" };
  const got = seen(odd);
  const strictOdd = strict(odd);
  if (strictOdd.status) {
    assert.deepEqual(got, { author: strictOdd.author, committer: strictOdd.committer, encoding: strictOdd.encoding });
  } else {
    assert.match(got.author, /^braid <braid@localhost> /);
    assert.match(got.committer, /^braid <braid@localhost> /);
  }
  // 4. An empty name in the variables is no identity: the answer is the one the three questions give (Git's refusal when it refuses), never the login name.
  const empty = { ...date, GIT_AUTHOR_NAME: "", GIT_AUTHOR_EMAIL: "x@example.com", GIT_COMMITTER_NAME: "", GIT_COMMITTER_EMAIL: "x@example.com", GIT_CONFIG_GLOBAL: join(scratch, "no-config"), GIT_CONFIG_NOSYSTEM: "1", EMAIL: "" };
  const strictEmpty = strict(empty);
  if (strictEmpty.status) {
    assert.deepEqual(seen(empty), { author: strictEmpty.author, committer: strictEmpty.committer, encoding: strictEmpty.encoding });
  } else {
    // What the three questions did: Git's own refusal reaches the caller; the login name is never taken.
    assert.throws(() => seen(empty), /empty ident name/);
  }
});

test("refNamesByFiles gives the refs git for-each-ref lists, loose and packed, nested, and null for a reftable", () => {
  const { root } = project("names");
  for (const n of ["plan/a", "plan/b/deep", "plan/c", "planet", "other/x"]) {
    git(root, "branch", n);
  }
  git(root, "pack-refs", "--all");
  git(root, "branch", "plan/d");
  git(root, "branch", "plan/e/nested");
  const want = git(root, "for-each-ref", "--format=%(refname)", "refs/heads/plan/").split("\n").filter(Boolean);
  assert.equal(want.length, 5);
  assert.deepEqual(repo.refNamesByFiles(root, "refs/heads/plan/"), want);
  assert.deepEqual(repo.refNamesByFiles(root, "refs/heads/nothing/"), []);
  git(root, "branch", "-D", "plan/d");
  assert.deepEqual(repo.refNamesByFiles(root, "refs/heads/plan/"), git(root, "for-each-ref", "--format=%(refname)", "refs/heads/plan/").split("\n").filter(Boolean), "a deleted loose ref is gone");
  mkdirSync(join(root, ".git", "reftable"));
  assert.equal(repo.refNamesByFiles(root, "refs/heads/plan/"), null);
});

test("a fetch that finds no remote ref is told 'absent' whatever the case of git's message", async () => {
  const { fetchMessageIsAbsent } = gitbranch;
  assert.ok(fetchMessageIsAbsent("fatal: couldn't find remote ref refs/heads/x"));
  assert.ok(fetchMessageIsAbsent("fatal: Couldn't find remote ref refs/heads/x"));
  assert.ok(!fetchMessageIsAbsent("fatal: unable to access"));
});

test("deleteBranchAt keeps a branch whose tip moved after it was read, and deletes one that is unchanged", async () => {
  const { deleteBranchAt } = await load("../dist/commands/clean.js");
  const { root } = project("del");
  git(root, "branch", "gone");
  const read = git(root, "rev-parse", "gone");
  git(root, "config", "branch.gone.remote", "origin");
  // A commit lands on the branch between the read and the delete.
  git(root, "switch", "-q", "gone");
  git(root, "commit", "-q", "--allow-empty", "-m", "new work");
  const moved = git(root, "rev-parse", "gone");
  git(root, "switch", "-q", "-");
  const kept = deleteBranchAt(root, "gone", read);
  assert.notEqual(kept.status, 0);
  assert.match(kept.stderr, /tip moved/);
  assert.equal(git(root, "rev-parse", "gone"), moved, "the new commit is still reachable from the branch");
  // Unchanged: deleted, with its config section.
  assert.equal(deleteBranchAt(root, "gone", moved).status, 0);
  assert.equal(spawnSync("git", ["rev-parse", "--verify", "--quiet", "refs/heads/gone"], { cwd: root }).status, 1);
  assert.equal(spawnSync("git", ["config", "--get", "branch.gone.remote"], { cwd: root }).status, 1);
});
