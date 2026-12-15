import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

/** A pre-push hook: Git hands `-c` settings to hooks in GIT_CONFIG_PARAMETERS, so the hook records them; `refuse` makes the push fail. */
function hook(clone: string, record: string, refuse: boolean) {
  const file = join(clone, ".git", "hooks", "pre-push");
  writeFileSync(file, `#!/bin/sh\necho "$GIT_CONFIG_PARAMETERS" >> "${slash(record)}"\n${refuse ? 'echo "LFS: lock verification refused" >&2\nexit 1' : "exit 0"}\n`);
  chmodSync(file, 0o755);
}

test("an inbox write and a request write push with lfs.locksverify=false", () => {
  const w = world();
  const record = join(w.base, "args.txt");
  hook(w.a, record, false);
  const note = braid(w.a, "note", "--idea", "an idea", "--from", "user");
  assert.equal(note.status, 0, note.stderr);
  const ask = braid(w.a, "ask", "0001", "what now?", "--context", "Project alpha, item 0001: asking what to do next because the plan is open; the answer unblocks the work.");
  assert.equal(ask.status, 0, ask.stderr);
  const lines = readFileSync(record, "utf8").split("\n").filter((l) => l.trim() !== "");
  assert.ok(lines.length >= 2, `pushes recorded: ${lines.length}`);
  for (const l of lines) assert.match(l, /lfs\.locksverify.*false/);
  assert.match(git(w.base, "--git-dir", "remote.git", "branch", "--list", "braid-inbox", "braid-requests"), /braid-inbox[\s\S]*braid-requests|braid-requests[\s\S]*braid-inbox/);
});

test("a push the remote refuses says the entry is local only, why, and how it gets pushed", () => {
  const w = world();
  hook(w.a, join(w.base, "args.txt"), true);
  const r = braid(w.a, "note", "--idea", "stays local", "--from", "user");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /^warning: the push failed: .*committed to the local braid-inbox branch only.*next braid write pushes it.*git push origin braid-inbox/s);
  assert.match(git(w.a, "ls-tree", "-r", "--name-only", "braid-inbox"), /ideas\//);
});
