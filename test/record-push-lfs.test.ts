import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

// Record-branch pushes (braid-inbox, braid-requests) run with LFS lock verification off, and a failed push says the entry is local only.
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "braid-lfs-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const home = join(scratch, "home");
mkdirSync(home);
const env: NodeJS.ProcessEnv = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  APPDATA: join(home, "AppData"),
  LOCALAPPDATA: join(home, "Local"),
  XDG_CONFIG_HOME: join(home, ".config"),
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: join(home, ".gitconfig"),
  GIT_TERMINAL_PROMPT: "0",
};
writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = t\n\temail = t@example.com\n[init]\n\tdefaultBranch = main\n");

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", env });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const braid = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", env });
const slash = (p: string) => p.replaceAll("\\", "/");
const brief = (id: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

function world() {
  const base = mkdtempSync(join(scratch, "w-"));
  const remote = join(base, "remote.git");
  const seed = join(base, "seed");
  git(base, "init", "-q", "--bare", "remote.git");
  git(base, "init", "-q", "-b", "main", seed);
  const path = "braids/0001-alpha/brief.md";
  mkdirSync(dirname(join(seed, path)), { recursive: true });
  writeFileSync(join(seed, path), brief("0001"));
  git(seed, "add", "-A");
  git(seed, "commit", "-q", "-m", "init");
  git(seed, "remote", "add", "origin", remote);
  git(seed, "push", "-q", "origin", "main");
  git(base, "clone", "-q", remote, "a");
  return { base, a: join(base, "a") };
}

const hasLfs = spawnSync("git", ["lfs", "version"], { env, encoding: "utf8" }).status === 0;
const lfs = hasLfs ? {} : { skip: "git-lfs is not installed" };

function hookFile(clone: string, name: string, text: string) {
  const file = join(clone, ".git", "hooks", name);
  writeFileSync(file, `#!/bin/sh\n${text}\n`);
  chmodSync(file, 0o755);
}

/** The clone with Git LFS locking set the way a project does: lockable files, `locksverify` on, an endpoint that is not there. */
function lfsClone(w: ReturnType<typeof world>, perUrl: boolean) {
  writeFileSync(join(w.a, ".gitattributes"), "*.psd filter=lfs diff=lfs merge=lfs -text lockable\n");
  git(w.a, "lfs", "install", "--local");
  git(w.a, "config", "lfs.url", "http://127.0.0.1:9/");
  git(w.a, "config", perUrl ? "lfs.http://127.0.0.1:9/.locksverify" : "lfs.locksverify", "true");
}

for (const perUrl of [false, true]) {
  test(`with LFS locking set ${perUrl ? "per URL" : "generally"}, an inbox note and a request reach the remote`, lfs, () => {
    const w = world();
    lfsClone(w, perUrl);
    // Control: a plain push of the same kind is stopped by the lock check, so the setup does lock.
    git(w.a, "commit", "-q", "--allow-empty", "-m", "x");
    const plain = spawnSync("git", ["push", "origin", "HEAD:refs/heads/probe"], { cwd: w.a, encoding: "utf8", env });
    assert.notEqual(plain.status, 0);
    assert.match(plain.stderr, /locking API/);
    const note = braid(w.a, "note", "--idea", "an idea", "--from", "user");
    assert.equal(note.status, 0, note.stderr);
    assert.equal(note.stderr, "");
    const ask = braid(w.a, "ask", "0001", "what now?", "--context", "Project alpha, item 0001: asking what to do next because the plan is open; the answer unblocks the work.");
    assert.equal(ask.status, 0, ask.stderr);
    assert.doesNotMatch(ask.stderr, /push failed|committed to the local/); // a missing asking thread (CI has no T3 thread) warns, which is not what is tested here
    const heads = git(w.base, "--git-dir", "remote.git", "branch", "--list", "braid-inbox", "braid-requests");
    assert.match(heads, /braid-inbox/);
    assert.match(heads, /braid-requests/);
  });
}

test("the project's own pre-push hook still runs on a record push", () => {
  const w = world();
  const record = join(w.base, "ran.txt");
  hookFile(w.a, "pre-push", `echo ran >> "${slash(record)}"`);
  assert.equal(braid(w.a, "note", "--idea", "an idea", "--from", "user").status, 0);
  assert.ok(existsSync(record));
});

test("a refused push that is not a moved tip is not retried, and says why and that the entry is local only", () => {
  const w = world();
  const count = join(w.base, "attempts.txt");
  hookFile(w.a, "pre-push", `echo x >> "${slash(count)}"`);
  const hook = join(w.base, "remote.git", "hooks", "pre-receive");
  writeFileSync(hook, '#!/bin/sh\necho "branch is locked by policy" >&2\nexit 1\n');
  chmodSync(hook, 0o755);
  const r = braid(w.a, "note", "--idea", "stays local", "--from", "user");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /^warning: the push failed: .*branch is locked by policy.*committed to the local braid-inbox branch only.*next braid write pushes it.*git push origin braid-inbox/s);
  assert.equal(readFileSync(count, "utf8").split("\n").filter((l) => l !== "").length, 1);
  assert.match(git(w.a, "ls-tree", "-r", "--name-only", "braid-inbox"), /ideas\//);
});

test("a remote that can't be reached warns in the same form", () => {
  const w = world();
  git(w.a, "remote", "set-url", "origin", join(w.base, "missing.git"));
  const r = braid(w.a, "note", "--idea", "offline", "--from", "user");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /^warning: can't reach origin \(.*\); the entry is committed to the local braid-inbox branch only.*git push origin braid-inbox/s);
});
