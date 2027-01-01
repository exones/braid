import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";

// 0191/A: `braid new` reserves its number on origin (a `reserved` event on braid-records) before it creates the folder.

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const load = (path: string) => import(pathToFileURL(here(path)).href);
const cli = here("../dist/cli.js");
const { newBraid }: any = await load("../dist/commands/edit.js");
const life: any = await load("../dist/braids/lifecycle.js");
const { lastActivity }: any = await load("../dist/braids/stale.js");
const { loadBraids }: any = await load("../dist/braids/store.js");
const { noSignals, toCard }: any = await load("../dist/board/model.js");
const { listBraids, listOpen, viewItem }: any = await load("../dist/commands/braids.js");
const { statusCommand }: any = await load("../dist/commands/coordinate.js");
const { timesCommand }: any = await load("../dist/commands/times.js");
const { cleanCommand }: any = await load("../dist/commands/clean.js");
const { resetGithubMemory }: any = await load("../dist/board/github.js");
const { checkBraids }: any = await load("../dist/braids/check.js");
const { fetchBranchAsync, lockedBranchAsync, lostRace, writeBranchUnlockedAsync }: any = await load("../dist/braids/gitbranch.js");
const { REQUESTS }: any = await load("../dist/braids/requests.js");
const { withoutT3 }: any = await load("../scripts/measure-braid.mjs");

const scratch = mkdtempSync(join(tmpdir(), "braid-reserve-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const home = join(scratch, "home");
mkdirSync(home);
Object.assign(process.env, { HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData"), LOCALAPPDATA: join(home, "Local"), XDG_CONFIG_HOME: join(home, ".config"), GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1" });
for (const key of ["T3CODE_THREAD_ID", "GH_TOKEN", "GITHUB_TOKEN"]) {
  delete process.env[key];
}
const env: NodeJS.ProcessEnv = withoutT3({ ...process.env });

const git = (cwd: string, ...args: string[]): string => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", env });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const braid = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", env });
/** Several runs started together; their outputs in order. */
const together = (runs: readonly (readonly [cwd: string, title: string])[]) =>
  Promise.all(
    runs.map(
      ([cwd, title]) =>
        new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => {
          const child = spawn(process.execPath, [cli, "new", title], { cwd, env });
          let stdout = "";
          let stderr = "";
          child.stdout.on("data", (d) => (stdout += d));
          child.stderr.on("data", (d) => (stderr += d));
          child.on("close", (status) => done({ status, stdout, stderr }));
        }),
    ),
  );
const created = (r: { stdout: string; stderr: string }): string => /^Created (\d{4}) braids\/\1-/.exec(r.stdout)?.[1] ?? `none: ${r.stdout}${r.stderr}`;
const folders = (root: string): string[] => (existsSync(join(root, "braids")) ? readdirSync(join(root, "braids")).sort() : []);

/** A bare origin and two clones of it, `alice` and `bob`; with `record`, origin has a record branch already. */
function world(record = false): { origin: string; alice: string; bob: string; reserved: () => string[]; tip: () => string } {
  const base = mkdtempSync(join(scratch, "w-"));
  const origin = join(base, "origin.git");
  git(base, "init", "-q", "--bare", "-b", "main", "origin.git");
  const clone = (name: string): string => {
    const root = join(base, name);
    git(base, "init", "-q", "-b", "main", root);
    configureRepo(root, { user: ["t", "t@example.com"], origin });
    return root;
  };
  const alice = clone("alice");
  git(alice, "commit", "-q", "--allow-empty", "-m", "init");
  git(alice, "push", "-q", "origin", "main");
  const bob = clone("bob");
  git(bob, "pull", "-q", "origin", "main");
  if (record) {
    life.recordEvent(alice, "0001", { kind: "started", at: "2026-12-01T10:00:00.000Z", thread: null, branch: "braid/0001-x" });
  }
  /** `<number> <folder>` of each reservation on origin. */
  const reserved = (): string[] =>
    git(origin, "ls-tree", "-r", "--name-only", "braid-records", "lifecycle")
      .split("\n")
      .flatMap((path) => {
        const file = JSON.parse(git(origin, "show", `braid-records:${path}`)) as { id: string; events: { kind: string; folder?: string }[] };
        return file.events.flatMap((e) => (e.kind === "reserved" ? [`${file.id} ${e.folder}`] : []));
      });
  return { origin, alice, bob, reserved, tip: () => spawnSync("git", ["rev-parse", "--verify", "-q", "refs/heads/braid-records"], { cwd: origin, encoding: "utf8", env }).stdout.trim() };
}

const slashed = (path: string): string => path.replaceAll("\\", "/");
/** A `pre-push` hook: it runs once the push has read origin's refs and before it sends, so what it does falls between the two. */
function prePush(root: string, script: string): void {
  const file = join(root, ".git", "hooks", "pre-push");
  mkdirSync(join(root, ".git", "hooks"), { recursive: true });
  writeFileSync(file, `#!/bin/sh\nunset GIT_DIR GIT_INDEX_FILE GIT_PREFIX GIT_WORK_TREE\n${script}\n`);
  chmodSync(file, 0o755);
}

for (const record of [false, true]) {
  const which = record ? "an existing record branch" : "no record branch yet";
  test(`another clone reserves between this one's fetch and push: two numbers, with ${which}`, () => {
    const w = world(record);
    const out = join(w.origin, "..", "bob.txt");
    prePush(w.alice, `[ -f '${slashed(out)}' ] && exit 0\ncd '${slashed(w.bob)}' && '${slashed(process.execPath)}' '${slashed(cli)}' new 'Billing export' > '${slashed(out)}' 2>&1 < /dev/null\nexit 0`);
    const a = braid(w.alice, "new", "Login page");
    assert.ok(existsSync(out), "alice's push ran no hook: nothing was raced");
    const first = record ? 2 : 1;
    const [bobs, alices] = [`000${first}`, `000${first + 1}`];
    assert.match(readFileSync(out, "utf8"), new RegExp(`^Created ${bobs} braids/${bobs}-billing-export\n`));
    assert.equal(a.stderr, "");
    assert.equal(a.status, 0);
    assert.equal(created(a), alices);
    assert.deepEqual(w.reserved(), [`${bobs} ${bobs}-billing-export`, `${alices} ${alices}-login-page`]);
    assert.deepEqual(folders(w.alice), [`${alices}-login-page`], "the lost pick left no folder");
    assert.match(readFileSync(join(w.alice, "braids", `${alices}-login-page`, "brief.md"), "utf8"), new RegExp(`^---\nid: '${alices}'\n`));
  });

  test(`two processes started together on two clones get two numbers, with ${which}`, async () => {
    const w = world(record);
    const [a, b] = await together([[w.alice, "Login page"], [w.bob, "Billing export"]]);
    assert.deepEqual([a?.stderr, b?.stderr], ["", ""]);
    const first = record ? 2 : 1;
    assert.deepEqual([created(a!), created(b!)].sort(), [`000${first}`, `000${first + 1}`]);
    assert.equal(w.reserved().length, 2);
  });
}

const UNRESERVED = (number: string, why: string) => new RegExp(`^warning: number ${number} isn't reserved on origin \\(${why}.*\\): someone planning elsewhere could get the same one\n$`);

test("offline, without a remote and with --no-fetch the braid is created, exit 0, and one line says why the number isn't reserved", () => {
  const w = world(true);
  const cases: [name: string, root: string, args: string[], number: string, why: string][] = [["--no-fetch", w.alice, ["--no-fetch"], "0002", "--no-fetch"]];
  configureRepo(w.bob, {});
  git(w.bob, "remote", "set-url", "origin", join(scratch, "gone.git"));
  cases.push(["offline", w.bob, [], "0001", "can't reach origin \\("]);
  const alone = mkdtempSync(join(scratch, "alone-"));
  git(alone, "init", "-q", "-b", "main");
  cases.push(["no remote", alone, [], "0001", "can't reach origin \\(no remote origin\\)"]);
  const before = w.tip();
  for (const [name, root, args, number, why] of cases) {
    const r = braid(root, "new", "Fresh", ...args);
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    assert.match(r.stderr, UNRESERVED(number, why), name);
    assert.equal(created(r), number, name);
    assert.deepEqual(folders(root), [`${number}-fresh`], name);
  }
  assert.equal(w.tip(), before, "nothing was reserved");
  // A number this clone knows is reserved isn't used offline either.
  assert.equal(braid(w.alice, "new", "Reserved", "--slug", "kept").stderr, "");
  rmSync(join(w.alice, "braids"), { recursive: true });
  assert.equal(created(braid(w.alice, "new", "Later", "--no-fetch")), "0004");
});

test("a declined push and one refused five times create the braid and say so; record commits waiting here are neither dropped nor stranded", () => {
  const w = world(true);
  // A record commit alice couldn't push.
  git(w.alice, "remote", "set-url", "origin", join(scratch, "gone.git"));
  life.recordEvent(w.alice, "0007", { kind: "planned", at: "2026-12-02T10:00:00.000Z", thread: null });
  git(w.alice, "remote", "set-url", "origin", w.origin);
  const waiting = git(w.alice, "rev-parse", "braid-records");

  prePush(w.alice, "exit 1");
  let r = braid(w.alice, "new", "Declined");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, UNRESERVED("0008", "the push failed"));
  assert.equal(git(w.alice, "rev-parse", "braid-records"), waiting, "the waiting commit stays, and no reservation is left behind it");

  const tries = join(w.origin, "..", "tries.txt");
  prePush(w.alice, `echo x >> '${slashed(tries)}'\no='${slashed(w.origin)}'\nc=$(GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@e GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@e git --git-dir="$o" commit-tree -p braid-records -m "$(wc -l < '${slashed(tries)}')" 'braid-records^{tree}') && git --git-dir="$o" update-ref refs/heads/braid-records "$c"\nexit 0`);
  r = braid(w.alice, "new", "Refused");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, UNRESERVED("0009", "the push was refused 5 times: \\S"));
  assert.equal(readFileSync(tries, "utf8").trim().split("\n").length, 5);
  assert.equal(git(w.alice, "rev-parse", "braid-records"), waiting);
  assert.deepEqual(w.reserved(), []);

  rmSync(join(w.alice, ".git", "hooks", "pre-push"));
  r = braid(w.alice, "new", "Goes");
  assert.equal(r.stderr, "");
  assert.deepEqual(w.reserved(), ["0010 0010-goes"]);
  assert.match(git(w.origin, "show", "braid-records:lifecycle/0007.json"), /"planned"/, "the waiting commit went with the reservation");
});

test("two runs at once in two worktrees of a clone without a remote get two numbers", async () => {
  const root = mkdtempSync(join(scratch, "alone-"));
  git(root, "init", "-q", "-b", "main");
  configureRepo(root, { user: ["t", "t@example.com"] });
  git(root, "commit", "-q", "--allow-empty", "-m", "init");
  const other = join(mkdtempSync(join(scratch, "wt-")), "wt");
  git(root, "worktree", "add", "-q", "-b", "other", other);
  const both = await together([[root, "One"], [other, "Two"]]);
  assert.deepEqual(both.map(created).sort(), ["0001", "0002"]);
});

for (const reachable of [true, false]) {
  test(`two plans in two worktrees of one clone, neither committed nor pushed, get two numbers, with origin ${reachable ? "reachable" : "unreachable"}`, () => {
    const w = world(true);
    if (!reachable) {
      git(w.alice, "remote", "set-url", "origin", join(scratch, "gone.git"));
    }
    const plans = ["one", "two"].map((name) => {
      const root = join(mkdtempSync(join(scratch, "wt-")), "wt");
      git(w.alice, "worktree", "add", "-q", "-b", `plan/${name}`, root, "main");
      return root;
    });
    for (const [i, root] of plans.entries()) {
      const number = `000${i + 2}`;
      const r = braid(root, "new", `Plan ${i + 1}`);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(created(r), number);
      assert.match(r.stderr, reachable ? /^$/ : UNRESERVED(number, "can't reach origin \\("));
      assert.match(git(root, "status", "--porcelain"), /^\?\? braids\/$/, "the folder is not committed");
    }
    assert.deepEqual(w.reserved(), reachable ? ["0002 0002-plan-1", "0003 0003-plan-2"] : []);
    assert.equal(git(w.origin, "for-each-ref", "--format=%(refname:short)", "refs/heads"), "braid-records\nmain", "no plan branch is on origin");
  });
}

test("a record branch checked out in a worktree doesn't stop braid new, and that worktree stays as it is", () => {
  const w = world(true);
  const other = join(mkdtempSync(join(scratch, "wt-")), "wt");
  git(w.alice, "worktree", "add", "-q", other, "braid-records");
  const r = braid(w.alice, "new", "Beside");
  assert.equal(r.stderr, "");
  assert.deepEqual(w.reserved(), ["0002 0002-beside"]);
  assert.equal(git(other, "status", "--porcelain"), "");
});

test("a worktree on the record branch before its first commit doesn't stop braid new either", () => {
  const w = world(true);
  const other = join(mkdtempSync(join(scratch, "wt-")), "wt");
  git(w.bob, "worktree", "add", "-q", "--detach", other);
  git(other, "switch", "-q", "--orphan", "braid-records");
  const r = braid(w.bob, "new", "Beside");
  assert.equal(r.stderr, "");
  assert.deepEqual(w.reserved(), ["0002 0002-beside"]);
});

/**
 * Makes git's connections number `from` to `to` from alice's clone to origin fail there, although origin answers each. Her `origin` runs a script in
 * place of `git-upload-pack`: during those connections it moves origin's record, so there is something to fetch, and puts a file in the way;
 * at the next connection the file is gone. `ref`: the lock file of the record's tracking ref. `object`: a file where the new commit's object
 * needs a folder. A `git ls-remote` counts as a connection too, and nothing is in its way. Returns how many connections she made.
 */
function busy(w: ReturnType<typeof world>, what: "ref" | "object", from: number, to: number): () => number {
  const dir = join(w.origin, "..");
  const log = join(dir, "connections.txt");
  const script = join(dir, "upload-pack.sh");
  const origin = slashed(w.origin);
  const own = `${slashed(w.alice)}/.git`;
  const kept = slashed(join(dir, "in-the-way.txt"));
  writeFileSync(
    script,
    `#!/bin/sh
echo x >> '${slashed(log)}'
n=$(($(wc -l < '${slashed(log)}')))
[ -f '${kept}' ] && rm -f "$(cat '${kept}')" '${kept}'
if [ "$n" -ge ${from} ] && [ "$n" -le ${to} ]; then
  ( unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX
    export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@e GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@e
    i=0
    while :; do
      i=$((i + 1))
      c=$(git --git-dir='${origin}' commit-tree -p braid-records -m "$n $i" 'braid-records^{tree}') || exit 1
      file='${own}/refs/remotes/origin/braid-records.lock'
      [ '${what}' = object ] && file="${own}/objects/$(echo "$c" | cut -c1-2)"
      [ -e "$file" ] || break
    done
    git --git-dir='${origin}' update-ref refs/heads/braid-records "$c"
    : > "$file"
    printf '%s' "$file" > '${kept}' ) </dev/null >/dev/null
fi
exec git-upload-pack "$@"
`,
  );
  chmodSync(script, 0o755);
  git(w.alice, "config", "remote.origin.uploadpack", `'${slashed(script)}'`);
  return () => readFileSync(log, "utf8").trim().split("\n").length;
}

for (const what of ["ref", "object"] as const) {
  const why = what === "ref" ? "another process holding the record's tracking ref" : "an object that can't be written";
  // A failed fetch, one `ls-remote`, then the fetch again: `git fetch --all` first, the record's own fetch after it.
  const cases: [which: string, from: number, to: number, connections: number][] = [
    // The record is fetched only after a refused push (0097/N): origin moves once just before alice's push.
    ["the record's own fetch", 2, 2, 4],
    // Both: `git fetch --all` fails five times, the record's own fetch twice.
    what === "ref" ? ["git fetch --all", 1, 1, 3] : ["both, seven times in a row", 1, 9, 10],
  ];
  for (const [which, from, to, connections] of cases) {
    test(`${why} while origin answers is no offline, the number is reserved: ${which}`, () => {
      const w = world(true);
      const made = busy(w, what, from, to);
      if (which === "the record's own fetch") {
        const moved = slashed(join(w.origin, "..", "moved-once"));
        prePush(w.alice, `[ -f '${moved}' ] && exit 0\n: > '${moved}'\no='${slashed(w.origin)}'\nc=$(GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@e GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@e git --git-dir="$o" commit-tree -p braid-records -m moved 'braid-records^{tree}') && git --git-dir="$o" update-ref refs/heads/braid-records "$c"\nexit 0`);
      }
      const r = braid(w.alice, "new", "Login page");
      assert.doesNotMatch(r.stderr, /isn't reserved/);
      // Only a `git fetch --all` that never got through is named; the number is reserved all the same.
      assert.match(r.stderr, to === 9 ? /^warning: number 0002 is reserved, but git fetch failed: [^\n]*\n$/ : /^$/);
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(w.reserved(), ["0002 0002-login-page"]);
      assert.equal(made(), connections, "origin is asked once, and each failed fetch was run again");
      assert.equal(created(braid(w.bob, "new", "Billing export")), "0003");
    });
  }

  test(`${why} for good stops braid new with git's reason, instead of an unreserved number while origin answers`, async () => {
    const w = world(true);
    const made = busy(w, what, 1, 99);
    const r = braid(w.alice, "new", "Login page");
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^error: the requests record can't be brought up to date: git fetch failed 5 times, though origin answers: (?:error|fatal): .*Run the command again.*Nothing was changed\.\n$/);
    assert.match(r.stderr, what === "ref" ? /braid-records\.lock/ : /object|write|file/);
    assert.deepEqual(w.reserved(), []);
    assert.deepEqual(folders(w.alice), []);
    // A write that may stay local does, and doesn't blame origin.
    const kept = life.recordEvent(w.alice, "0001", { kind: "planned", at: "2026-12-02T10:00:00.000Z", thread: null });
    assert.match(JSON.stringify(kept), /git fetch failed, though origin answers \(/);
    // The board's writes take the same steps without blocking.
    const change = () => ({ files: new Map([["lifecycle/0002.json", "{}\n"]]), message: "test" });
    await assert.rejects(lockedBranchAsync(w.alice, REQUESTS, () => writeBranchUnlockedAsync(w.alice, REQUESTS, change, { mustPush: true })), /git fetch failed 5 times, though origin answers/);
    // A read goes on with what is here after one connection.
    const before = made();
    assert.equal((await fetchBranchAsync(w.alice, REQUESTS)).state, "offline");
    assert.equal(made(), before + 1);
    git(w.alice, "config", "--unset", "remote.origin.uploadpack");
    const file = readFileSync(join(w.origin, "..", "in-the-way.txt"), "utf8");
    rmSync(file);
    assert.equal(braid(w.alice, "new", "Login page").stderr, "");
  });
}

test("a lost push race is told from git's and GitHub's own lines; a lock file left on the server and a declined push are no race", () => {
  const ref = "refs/heads/braid-records";
  const a = "0123456789abcdef0123456789abcdef01234567";
  const line = (summary: string) => `To https://github.com/o/r.git\n!\t${a}:${ref}\t${summary}\nDone\n`;
  for (const race of [
    "[rejected] (fetch first)",
    "[rejected] (non-fast-forward)",
    "[remote rejected] (failed to update ref)",
    "[remote rejected] (incorrect old value provided)",
    "[remote rejected] (reference already exists)",
    `[remote rejected] (cannot lock ref '${ref}': is at ${a} but expected ${a.replaceAll("0", "f")})`,
    `[remote rejected] (cannot lock ref '${ref}': reference already exists)`,
  ]) {
    assert.equal(lostRace(line(race), ref), true, race);
    assert.equal(lostRace(line(race).replaceAll(ref, "refs/heads/other"), ref), false, `another ref: ${race}`);
  }
  for (const final of [
    `[remote rejected] (cannot lock ref '${ref}': Unable to create '/srv/r.git/${ref}.lock': File exists.)`,
    "[remote rejected] (pre-receive hook declined)",
    "[remote rejected] (protected branch hook declined)",
  ]) {
    assert.equal(lostRace(line(final), ref), false, final);
  }
});

test("a second remote that can't be reached isn't asked: the reservation goes through without a word", () => {
  const w = world(true);
  git(w.alice, "remote", "add", "backup", join(scratch, "gone.git"));
  const r = braid(w.alice, "new", "Login page");
  assert.equal(r.status, 0);
  assert.equal(r.stderr, "");
  assert.deepEqual(w.reserved(), ["0002 0002-login-page"]);
});

test("a refused command reserves nothing and creates nothing", () => {
  const w = world(true);
  const before = w.tip();
  for (const [args, why] of [
    [["--status", "bogus"], /status must be one of/],
    [["--dep", "99"], /dependency 0099 does not exist/],
    [["--related", "2"], /0002 can't be related to itself/],
    [["--slug", "Bad_Slug"], /slug must be/],
  ] as const) {
    const r = braid(w.alice, "new", "X", ...args);
    assert.equal(r.status, 1, args.join(" "));
    assert.match(r.stderr, why);
  }
  assert.equal(w.tip(), before);
  assert.deepEqual(folders(w.alice), []);
});

test("a title or --slug naming a local path, a user or host name, a Tailscale name or an IP address is refused with the words; nothing is reserved or created", () => {
  const w = world(true);
  const refs = () => [w.origin, w.alice].map((root) => git(root, "for-each-ref"));
  const before = refs();
  const names = ["mallory", "BOX-ONE", "study.local7", "Rosa Quill"];
  for (const [args, words] of [
    [["Fix D:\\work\\secret on start"], "the title would be published on braid-records and name a local path (D:\\work\\secret)"],
    [["Read /home/someone/notes"], "a local path (/home/someone/notes)"],
    [["Clean up for Mallory"], "the title would be published on braid-records and name this machine's user or host name (Mallory)"],
    [["Clean up for re-mallory-ed"], "(mallory)"],
    [["Start on box-one again"], "(box-one)"],
    [["Reach attic.tail0000.ts.net"], "a Tailscale name (attic.tail0000.ts.net)"],
    [["Serve on 203.0.113.7"], "an IP address (203.0.113.7)"],
    [["Serve on 2001:db8::7 and 203.0.113.7"], "an IP address (203.0.113.7, 2001:db8::7)"],
    [["Fine", "--slug", "fix-mallory-login"], "--slug would be published on braid-records and name this machine's user or host name (mallory)"],
    [["Fine", "--slug", "on-box-one"], "(box-one)"],
    // A slug writes a name's dot or space as a hyphen, and the slug made from a title joins the words of one.
    [["Fine", "--slug", "on-study-local7-again"], "--slug would be published on braid-records and name this machine's user or host name (study-local7)"],
    [["Fine", "--slug", "ask-rosa-quill"], "(rosa-quill)"],
    [["Start on study local7 again"], "the folder name made from the title would be published on braid-records and name this machine's user or host name (study-local7)"],
    [["Mallory again", "--slug", "for-mallory"], "name this machine's user or host name (Mallory); --slug would be published on braid-records"],
  ] as [string[], string][]) {
    for (const extra of [[], ["--no-fetch"]]) {
      assert.throws(
        () => newBraid(w.alice, [...args, ...extra], names),
        (e: Error) => e.message.includes(words) && /: write .* instead(?:\. .* may be harmless, .* ask the user in your chat, .*)?; nothing was reserved or created$/.test(e.message),
        `${args.join(" ")} should name ${words}`,
      );
    }
  }
  const r = braid(w.alice, "new", "Read /home/someone/notes");
  assert.deepEqual([r.status, r.stdout], [1, ""]);
  assert.match(r.stderr, /^error: the title would be published on braid-records and name a local path/);
  assert.deepEqual(refs(), before, "a branch moved, on origin or in the clone");
  assert.deepEqual(folders(w.alice), []);
  assert.equal(newBraid(w.alice, ["Version 1.2.3 and the malloryish and/or boxes"], names).stderr, "", "ordinary words pass");
});

test("braid check warns when a folder's number is reserved for another folder, and is silent otherwise", () => {
  const w = world();
  assert.equal(created(braid(w.alice, "new", "Login page")), "0001");
  assert.equal(created(braid(w.bob, "new", "Billing export", "--no-fetch")), "0001");
  git(w.bob, "fetch", "-q", "origin");
  for (const root of [w.alice, w.bob]) {
    writeFileSync(join(root, "BRAID.md"), "---\ngate: x\nmain: main\nci: none\nmodels:\n  worker: a / b\n---\n");
  }
  const warned = braid(w.bob, "check");
  assert.equal(warned.status, 0, "a warning doesn't fail the check");
  assert.match(warned.stderr + warned.stdout, /braids\/0001-billing-export: braid number 0001 is reserved on braid-records for 0001-login-page: /);
  const holder = braid(w.alice, "check");
  assert.doesNotMatch(holder.stderr + holder.stdout, /is reserved/, "the folder it is reserved for");
  assert.equal(created(braid(w.bob, "new", "Unreserved", "--no-fetch")), "0002");
  rmSync(join(w.bob, "braids", "0001-billing-export"), { recursive: true });
  const silent = braid(w.bob, "check");
  assert.doesNotMatch(silent.stderr + silent.stdout, /is reserved/, "a number with no reservation");
});

test("the next braid new names a folder here whose number another clone reserved since, in one line, and is silent otherwise", () => {
  const w = world();
  assert.equal(created(braid(w.bob, "new", "Billing export", "--no-fetch")), "0001");
  assert.equal(created(braid(w.bob, "new", "Unreserved", "--no-fetch")), "0002");
  const quiet = braid(w.alice, "new", "Login page");
  assert.deepEqual([created(quiet), quiet.stderr], ["0001", ""]);
  const r = braid(w.bob, "new", "Next one");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(created(r), "0003");
  assert.equal(r.stderr, "warning: braids/0001-billing-export: braid number 0001 is reserved on braid-records for 0001-login-page: one of the two needs another number before both merge\n");
  assert.deepEqual(w.reserved(), ["0001 0001-login-page", "0003 0003-next-one"]);
  const holder = braid(w.alice, "new", "Another");
  assert.deepEqual([created(holder), holder.stderr], ["0004", ""], "the folder it is reserved for");
});

test("a number that is only reserved shows nowhere, and a reserved event changes nothing for an item", async () => {
  const w = world();
  braid(w.alice, "new", "Login page");
  git(w.alice, "add", "-A");
  git(w.alice, "commit", "-q", "-m", "plan");
  git(w.alice, "push", "-q", "origin", "main");
  // bob has 0001 with its reservation, and 0002 reserved by a plan nobody pushed.
  braid(w.alice, "new", "Not pushed");
  git(w.bob, "pull", "-q", "origin", "main");
  assert.equal(w.reserved().length, 2);
  // Every command reads the same with the record as with an empty one. A merged PR of 0001 gives `times` and `clean` something to say.
  const answer = (value: unknown) => ({ status: 0, stdout: JSON.stringify(value), stderr: "" });
  const pr = { number: 5, url: "https://github.com/o/r/pull/5", state: "MERGED", headRefName: "braid/0001-login-page", createdAt: "2026-11-13T00:00:00Z", mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] };
  const read = async (prs: object[]) => {
    resetGithubMemory();
    const gh = () => answer(prs);
    const src = { gh, t3: () => Promise.resolve(answer([])), live: () => Promise.resolve({ threads: [] }) };
    return {
      list: listBraids(w.bob, gh),
      open: (await listOpen(w.bob, false, gh, src.t3)).stdout,
      view: viewItem(w.bob, "0001", false, gh),
      status: ((await statusCommand(w.bob, ["0001"], src)) as string).replace(/^remote branches: .*$/m, ""),
      times: timesCommand(w.bob, [], { gh }),
      clean: await cleanCommand(w.bob, [], src, env),
      check: checkBraids(w.bob, { record: true }),
    };
  };
  const cases = [[], [pr]];
  const without = [];
  for (const prs of cases) {
    without.push(await read(prs));
  }
  assert.match(without[1]?.times ?? "", /0001/, "times reads the PR");
  git(w.bob, "fetch", "-q", "origin");
  const known = life.loadLifecycle(w.bob);
  assert.deepEqual([...known.keys()].sort(), ["0001", "0002"]);
  for (const [i, prs] of cases.entries()) {
    const now = await read(prs);
    assert.deepEqual(now, without[i]);
    assert.doesNotMatch(JSON.stringify(now), /0002|not.pushed/i, "the reserved number shows");
  }
  const statusOf = async (id: string): Promise<string> => ((await statusCommand(w.bob, [id], { gh: () => answer([]), t3: () => Promise.resolve(answer([])) }).catch(String)) as string).replaceAll(id, "<id>");
  assert.equal(await statusOf("0002"), await statusOf("0044"), "status reads the reserved number as one nobody uses");

  const item = loadBraids(w.bob)[0];
  const github = { status: { state: "ok" }, prs: new Map() };
  const card = (lifecycle: unknown) => JSON.stringify(toCard(item, github, undefined, { ...noSignals(), lifecycle }));
  assert.equal(card(known), card(new Map()));
  assert.equal(lastActivity(w.bob, { ...item, committed: undefined }, known), null, "a reservation is no activity");

  // The event survives a later write to the same file.
  life.recordEvent(w.bob, "0001", { kind: "started", at: "2026-12-03T10:00:00.000Z", thread: null, branch: "braid/0001-login-page" });
  assert.deepEqual(w.reserved(), ["0001 0001-login-page", "0002 0002-not-pushed"]);
});
