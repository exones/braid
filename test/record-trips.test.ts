// 0097/N: a write to a record branch builds on what this clone last saw and pushes; only a refused push fetches and redoes it, nothing is
// said from a stale copy, and no fetch, `ls-remote` or push runs past its limit. Every remote here is a bare repository on this disk.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";

const scratch = mkdtempSync(join(tmpdir(), "braid-record-trips-"));
after(() => {
  try {
    rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  } catch {
    // On Windows a git left behind by a cut-off call may still hold a folder; the temporary folder stays.
  }
});
delete process.env.T3CODE_THREAD_ID;

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const R: any = await load("../dist/braids/requests.js");
const B: any = await load("../dist/braids/gitbranch.js");
const G: any = await load("../dist/braids/gitio.js");
const life: any = await load("../dist/braids/lifecycle.js");
const Cmd: any = await load("../dist/commands/requests.js");
const Queue: any = await load("../dist/commands/queue.js");
const Holds: any = await load("../dist/braids/holds.js");
const Pauses: any = await load("../dist/commands/pauses.js");
const NoChange: any = await load("../dist/trace/nochange.js");

const git = (cwd: string, ...args: string[]): string => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const slashed = (path: string): string => path.replaceAll("\\", "/");

const BRIEF = (id: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: Working\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** A bare origin and two clones of it, each with braids 0001 and 0002. */
function world(): { origin: string; a: string; b: string } {
  const base = mkdtempSync(join(scratch, "w-"));
  const origin = join(base, "origin.git");
  git(base, "init", "-q", "--bare", "-b", "main", "origin.git");
  const clone = (name: string): string => {
    const root = join(base, name);
    git(base, "init", "-q", "-b", "main", root);
    configureRepo(root, { user: [name, `${name}@example.com`], origin });
    for (const [folder, id] of [["0001-alpha", "0001"], ["0002-beta", "0002"]] as const) {
      mkdirSync(join(root, "braids", folder), { recursive: true });
      writeFileSync(join(root, "braids", folder, "brief.md"), BRIEF(id));
    }
    return root;
  };
  return { origin, a: clone("a"), b: clone("b") };
}

const q = (id: string, extra: object = {}) => ({ id, kind: "question", text: `about ${id}`, at: "2026-11-23T10:00:00.000Z", thread: null, ...extra });
/** The request's file as origin has it. */
const onOrigin = (origin: string, code: string): any => JSON.parse(git(origin, "show", `braid-requests:requests/${code}.json`));
const eventsOf = (origin: string, code: string): string[] => onOrigin(origin, code).events.map((e: any) => e.event);
const files = (origin: string): string[] => git(origin, "ls-tree", "-r", "--name-only", "braid-requests").split("\n").filter(Boolean);
const catchUp = (root: string): unknown => B.fetchBranch(root, R.REQUESTS);
const none = () => ({ status: 1, stdout: "", stderr: "" });

/** The connections to origin `fn` makes. */
function trips(fn: () => unknown): string[] {
  const seen: string[] = [];
  G.spyOnGit((args: readonly string[]) => {
    if (["fetch", "ls-remote", "push"].includes(args[0] ?? "")) {
      seen.push(args[0] as string);
    }
  });
  try {
    fn();
  } finally {
    G.spyOnGit(undefined);
  }
  return seen;
}

// ---- one push, no fetch ----

const WRITES: [name: string, run: (root: string, handle: string) => unknown][] = [
  ["ask", (root) => Cmd.askCommand(root, ["0001", "Again?", "--context", "c"], { gh: none })],
  ["answer", (root, handle) => Cmd.answerCommand(root, root, [handle, "Yes"])],
  ["withdraw", (root, handle) => Cmd.withdrawCommand(root, [handle, "--why", "moved on"])],
];
for (const [name, run] of WRITES) {
  test(`with nobody else writing, ${name} talks to origin once: one push and no fetch`, () => {
    const w = world();
    const { handle } = R.openRequest(w.a, q("0001"));
    assert.deepEqual(trips(() => run(w.a, handle)), ["push"]);
  });
}

// ---- two writers ----

test("two clones write different requests, one of them behind: origin holds both", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  catchUp(w.b);
  const mine = R.openRequest(w.a, q("0001")).code;
  const theirs = R.openRequest(w.b, q("0002"));
  assert.equal(theirs.warning, null);
  assert.ok(files(w.origin).includes(`requests/${mine}.json`) && files(w.origin).includes(`requests/${theirs.code}.json`));
});

test("the same request answered in both clones: the first answer stands and the other is told it is answered already", () => {
  const w = world();
  const { code, handle } = R.openRequest(w.a, q("0001"));
  catchUp(w.b);
  Cmd.answerCommand(w.a, w.a, [handle, "Up"]);
  assert.throws(() => Cmd.answerCommand(w.b, w.b, [handle, "Down"]), /is already answered by the user/);
  assert.deepEqual(eventsOf(w.origin, code).filter((e) => e === "answered"), ["answered"]);
  assert.equal(onOrigin(w.origin, code).events.find((e: any) => e.event === "answered").text, "Up");
});

test("a clone many commits behind still writes, and loses none of them", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  catchUp(w.b);
  const codes = Array.from({ length: 6 }, () => R.openRequest(w.a, q("0001")).code);
  const last = R.openRequest(w.b, q("0002")).code;
  for (const code of [...codes, last]) {
    assert.ok(files(w.origin).includes(`requests/${code}.json`), code);
  }
});

test("a clone that never fetched the record writes on top of what origin has", () => {
  const w = world();
  const first = R.openRequest(w.a, q("0001")).code;
  const second = R.openRequest(w.b, q("0002")).code;
  assert.ok(files(w.origin).includes(`requests/${first}.json`) && files(w.origin).includes(`requests/${second}.json`));
});

/** A hook or a `receivepack` script. */
function script(file: string, lines: string[]): void {
  writeFileSync(file, `#!/bin/sh\n${lines.join("\n")}\n`);
  chmodSync(file, 0o755);
}
/** A `pre-push` hook that moves origin's record just before each push of `root`. */
function alwaysBeaten(root: string, origin: string): string {
  const file = join(root, ".git", "hooks", "pre-push");
  mkdirSync(join(root, ".git", "hooks"), { recursive: true });
  const o = slashed(origin);
  script(file, [
    "unset GIT_DIR GIT_INDEX_FILE GIT_PREFIX GIT_WORK_TREE",
    `c=$(GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@e GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@e git --git-dir='${o}' commit-tree -p braid-requests -m "$(date +%s%N)-$$" 'braid-requests^{tree}') && git --git-dir='${o}' update-ref refs/heads/braid-requests "$c"`,
    "exit 0",
  ]);
  return file;
}

test("a push refused more often than it is tried again stays local, says so, and the next write lands both", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  const hook = alwaysBeaten(w.a, w.origin);
  const refused = R.openRequest(w.a, q("0001"));
  assert.match(refused.warning ?? "", /the push was refused 5 times.*committed to the local braid-requests branch only/);
  rmSync(hook);
  const next = R.openRequest(w.a, q("0002"));
  assert.equal(next.warning, null);
  assert.ok(files(w.origin).includes(`requests/${refused.code}.json`) && files(w.origin).includes(`requests/${next.code}.json`));
});

test("with origin away the request stays local and says so, and the next write lands it", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  git(w.a, "remote", "set-url", "origin", join(scratch, "gone.git"));
  const offline = R.openRequest(w.a, q("0001"));
  assert.match(offline.warning ?? "", /can't reach origin .*committed to the local braid-requests branch only/);
  git(w.a, "remote", "set-url", "origin", w.origin);
  const next = R.openRequest(w.a, q("0002"));
  assert.ok(files(w.origin).includes(`requests/${offline.code}.json`) && files(w.origin).includes(`requests/${next.code}.json`));
});

/** `root`'s pushes go through a script of these lines on origin's side. */
function receivepack(root: string, name: string, lines: string[]): void {
  const file = join(root, "..", name);
  script(file, lines);
  git(root, "config", "remote.origin.receivepack", `'${slashed(file)}'`);
}

test("a push that reached origin and lost its answer is found there: it is saved, once", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  receivepack(w.a, "lost.sh", ['git-receive-pack "$@"', "exit 1"]);
  const { code, warning } = R.openRequest(w.a, q("0002"));
  assert.equal(warning, null);
  assert.deepEqual(eventsOf(w.origin, code), ["opened"]);
  assert.equal(files(w.origin).length, 2, "one request, not two");
  assert.equal(git(w.a, "rev-parse", "braid-requests"), git(w.origin, "rev-parse", "braid-requests"));
});

// ---- the time limits ----

const LIMIT = 8_000;
/** Far longer than the limit. stdin and stdout stay open, so git waits for an answer; `cd /` first, so the sleep holds no folder of the test. */
const HANG = "cd / && exec sleep 30 2>/dev/null";
/** A call that waited for the sleep would take longer than this; a fetch and the `ls-remote` after it, both cut off, take less. */
const PROMPT_S = 28;
function limited<T>(fn: () => T): { out: T; seconds: number } {
  B.setRemoteLimit?.(LIMIT);
  const began = Date.now();
  try {
    return { out: fn(), seconds: (Date.now() - began) / 1000 };
  } finally {
    B.setRemoteLimit?.();
  }
}
/** `root`'s fetches and `ls-remote`s go through a script of these lines on origin's side. */
function uploadpack(root: string, name: string, lines: string[]): void {
  const file = join(root, "..", name);
  script(file, lines);
  git(root, "config", "remote.origin.uploadpack", `'${slashed(file)}'`);
}

test("a fetch that never answers ends at its limit, and the write says it stayed local", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  uploadpack(w.b, "hang.sh", [HANG]); // b has never fetched the record: its write fetches first
  const { out, seconds } = limited(() => R.openRequest(w.b, q("0002")));
  assert.match(out.warning ?? "", /git fetch didn't finish within 8 s.*committed to the local braid-requests branch only/);
  assert.ok(seconds < PROMPT_S, `took ${seconds} s`);
});

test("an ls-remote that never answers ends at its limit", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  const count = slashed(join(w.b, "..", "asked"));
  // The fetch fails at once; the `ls-remote` that asks whether origin answers never does.
  uploadpack(w.b, "second-hangs.sh", [`[ -f '${count}' ] || { : > '${count}'; exit 1; }`, HANG]);
  const { out, seconds } = limited(() => R.openRequest(w.b, q("0002")));
  assert.match(out.warning ?? "", /can't reach origin .*committed to the local braid-requests branch only/);
  assert.ok(seconds < PROMPT_S, `took ${seconds} s`);
});

test("a push that never answers ends at its limit, origin is looked at, and the write says it failed", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  receivepack(w.a, "hang.sh", [HANG]);
  const { out, seconds } = limited(() => R.openRequest(w.a, q("0002")));
  assert.match(out.warning ?? "", /the push didn't finish within 8 s.*committed to the local braid-requests branch only/);
  assert.equal(files(w.origin).length, 1);
  assert.ok(seconds < PROMPT_S, `took ${seconds} s`);
});

test("a push that reached origin and was cut off at its limit is saved, once", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  receivepack(w.a, "cut.sh", ['git-receive-pack "$@"', HANG]);
  const { out, seconds } = limited(() => R.openRequest(w.a, q("0002")));
  assert.equal(out.warning, null);
  assert.ok(seconds < PROMPT_S, `took ${seconds} s`);
  assert.deepEqual(eventsOf(w.origin, out.code), ["opened"]);
  assert.equal(files(w.origin).length, 2);
});

test("a number reservation whose push was cut off after it arrived reserves that one number", () => {
  const w = world();
  life.recordEvent(w.a, "0001", { kind: "started", at: "2026-12-01T10:00:00.000Z", thread: null });
  receivepack(w.a, "cut.sh", ['git-receive-pack "$@"', HANG]);
  const taken = { numbers: new Set([1]), letters: new Map() };
  const { out, seconds } = limited(() => B.lockedBranch(w.a, R.REQUESTS, () => life.reserveNumber(w.a, taken, (n: string) => `${n}-x`, null, null)));
  assert.deepEqual(out, { folder: "0002-x", unreserved: null });
  assert.ok(seconds < PROMPT_S, `took ${seconds} s`);
  assert.deepEqual(files(w.origin).filter((f) => f.startsWith("lifecycle/")), ["lifecycle/0001.json", "lifecycle/0002.json"]);
});

// ---- GitHub's words for a refused push ----

test("a push refused because the clone is behind is read as a moved tip, in Git's and GitHub's words", () => {
  const ref = "refs/heads/braid-requests";
  const line = (summary: string) => `To https://github.com/o/r.git\n!\tabc:${ref}\t${summary}\nDone\n`;
  for (const summary of [
    // GitHub Docs, "Dealing with non-fast-forward errors": `! [rejected] main -> main (non-fast-forward)`.
    "[rejected] (non-fast-forward)",
    // Git's own words when the clone lacks the remote tip (`git help push`, "fetch first").
    "[rejected] (fetch first)",
    // braid's record, braids/0191…/A…/report.md: GitHub's wording of a tip that moved during the push.
    `[remote rejected] (cannot lock ref '${ref}': is at 1111111111111111111111111111111111111111 but expected 2222222222222222222222222222222222222222)`,
    `[remote rejected] (cannot lock ref '${ref}': reference already exists)`,
    // braid's record, braids/0191…/B…/brief.md: measured with Git 2.55 for a second creating push.
    "[remote rejected] (reference already exists)",
  ]) {
    assert.equal(B.lostRace(line(summary), ref), true, summary);
  }
});

// ---- nothing is said from a stale copy ----

test("a request only origin has is answered by its code: not 'no such request'", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  catchUp(w.b);
  const { code } = R.openRequest(w.a, q("0001"));
  assert.match(Cmd.answerCommand(w.b, w.b, [code, "Yes"]), /answered by the user: Yes/);
});

test("an answer the copy behind origin already shows is not called 'already has that answer'", async () => {
  const w = world();
  const { code, handle } = R.openRequest(w.a, q("0001"));
  Cmd.answerCommand(w.a, w.a, [handle, "Up"]);
  catchUp(w.b);
  const opts = { env: {}, gh: none, t3: () => Promise.resolve(none()) };
  await Cmd.answerOrChange(w.a, w.a, [handle, "Down", "--change"], opts);
  const out = await Cmd.answerOrChange(w.b, w.b, [handle, "Up", "--change"], opts);
  assert.match(out, /answer changed by the user: Up/);
  assert.equal(onOrigin(w.origin, code).events.filter((e: any) => e.event === "answered").length, 3);
});

test("a wait only origin has is lifted: not 'has no open wait'", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  catchUp(w.b);
  R.openRequest(w.a, q("0001", { to: "self", queue: { for: "pm", until: null } }));
  assert.match(Queue.pmWaitCommand(w.b, ["0001", "--lift", "--by", "pm"], {}), /Lifted the wait of 0001/);
});

test("forward finds a request only origin has", () => {
  const w = world();
  R.openRequest(w.a, q("0002"));
  catchUp(w.b);
  const { code } = R.openRequest(w.a, q("0001", { to: "pm", pm: "pm-thread-1234" }));
  assert.match(Cmd.forwardCommand(w.b, [code]), /forwarded to the user/);
  assert.deepEqual(eventsOf(w.origin, code), ["opened", "forwarded"]);
});

test("forward by id refuses when origin has a second request to forward that this copy lacks", () => {
  const w = world();
  const first = R.openRequest(w.a, q("0001", { to: "pm" }));
  catchUp(w.b);
  R.openRequest(w.a, q("0001", { to: "pm" }));
  assert.throws(() => Cmd.forwardCommand(w.b, ["0001"]), /has 2 requests to forward/);
  assert.deepEqual(eventsOf(w.origin, first.code), ["opened"]);
});

test("forward of a request forwarded elsewhere records nothing and says whose it is", () => {
  const w = world();
  const { code } = R.openRequest(w.a, q("0001", { to: "pm" }));
  catchUp(w.b);
  Cmd.forwardCommand(w.a, ["0001"]);
  assert.match(Cmd.forwardCommand(w.b, ["0001"]), /already the user's \(forwarded\); nothing changed/);
  assert.deepEqual(eventsOf(w.origin, code), ["opened", "forwarded"]);
});

// ---- ask ----

test("ask says 'saved on origin' once origin has the request, and before it asks GitHub", () => {
  const w = world();
  R.openRequest(w.a, q("0002"));
  const order: string[] = [];
  let had = 0;
  const out = Cmd.askCommand(w.a, ["0001", "Ship it?", "--context", "c", "--kind", "decision"], {
    gh: () => {
      order.push("gh");
      return { status: 1, stdout: "", stderr: "GitHub answers late" };
    },
    say: (text: string) => {
      order.push("say");
      assert.match(text, /request opened: Ship it\?\nsaved on origin\n$/);
      had = files(w.origin).length;
    },
  });
  assert.equal(order[0], "say");
  assert.ok(order.includes("gh"), "the blocks line reads GitHub");
  assert.equal(had, 2, "origin had the request when it was said");
  assert.doesNotMatch(out, /request opened/);
});

test("ask with origin away says the request is only on this machine", () => {
  const w = world();
  R.openRequest(w.a, q("0002"));
  git(w.a, "remote", "set-url", "origin", join(scratch, "gone.git"));
  const out = Cmd.askCommand(w.a, ["0001", "Ship it?", "--context", "c"], { gh: none });
  assert.match(out, /\nnot saved on origin yet: the request is only on this machine\n/);
  assert.doesNotMatch(out, /^saved on origin$/m);
  assert.match(out, /warning: can't reach origin/);
});

// ---- a refusal or "nothing to do" on an old copy ----

/** A change that needs `path`: with it, it writes a note; without it, it refuses or has nothing to write. */
const needs = (path: string, without: "refuses" | "writes nothing") => (view: { read: (p: string) => string | null }) => {
  if (view.read(path) === null) {
    if (without === "refuses") {
      throw new Error("no such request here");
    }
    return { files: new Map<string, string>(), message: "" };
  }
  return { files: new Map([["requests/note.txt", "seen\n"]]), message: "test: note" };
};
for (const without of ["refuses", "writes nothing"] as const) {
  test(`a change that ${without} on this clone's old copy is made again after a fetch`, () => {
    const w = world();
    R.openRequest(w.a, q("0001"));
    catchUp(w.b);
    const { code } = R.openRequest(w.a, q("0001"));
    let wrote: any;
    const seen = trips(() => {
      wrote = B.writeBranch(w.b, R.REQUESTS, needs(`requests/${code}.json`, without));
    });
    assert.deepEqual(seen, ["fetch", "push"]);
    assert.equal(wrote.pushed, true);
    assert.ok(files(w.origin).includes("requests/note.txt"));
  });
}

test("with the fetch failing, a refusal from the old copy says it is as of the last fetch, and why", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  git(w.a, "remote", "set-url", "origin", join(scratch, "gone.git"));
  assert.throws(() => B.writeBranch(w.a, R.REQUESTS, needs("requests/q-none.json", "refuses")), /no such request here \(as of the last fetch: can't reach origin \(/);
});

test("with the fetch failing, the command line ends a 'nothing to do' with the same", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  git(w.a, "remote", "set-url", "origin", join(scratch, "gone.git"));
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const r = spawnSync(process.execPath, [cli, "wait", "0001", "--lift", "--by", "pm"], { cwd: w.a, encoding: "utf8" });
  assert.match(r.stdout, /has no open wait/);
  assert.match(r.stderr, /note: origin couldn't be read, so what is said above is as of the last fetch: /);
});

const releaseWith = {
  gh: () => ({ status: 0, stdout: "[]", stderr: "" }),
  t3: async () => ({ status: 1, stdout: "", stderr: "no T3 here" }),
  signIn: async () => null,
};

test("release fetches before it says there is nothing to lift: a hold only origin has is lifted", async () => {
  const w = world();
  R.openRequest(w.a, q("0002"));
  catchUp(w.b);
  Holds.holdBraid(w.b, "0001", { words: "stop", who: "user", waitsFor: null, thread: "", at: new Date("2026-11-23T11:00:00.000Z") });
  const said = await Pauses.releaseCommand(w.a, ["0001"], releaseWith);
  assert.match(said, /^0001 resumed: cleared /);
  assert.equal(JSON.parse(git(w.origin, "show", "braid-requests:holds/0001.json")).events.at(-1).hold, null);
});

test("release with the fetch failing says its 'was not paused' is as of the last fetch", async () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  git(w.a, "remote", "set-url", "origin", join(scratch, "gone.git"));
  NoChange.forgetOldCopy(R.REQUESTS.branch);
  assert.equal(await Pauses.releaseCommand(w.a, ["0001"], releaseWith), "0001 was not paused; nothing changed\n");
  assert.match(NoChange.oldCopyNote() ?? "", /as of the last fetch: /);
  NoChange.forgetOldCopy(R.REQUESTS.branch);
});

test("in a project with no origin, a refusal says nothing of a fetch", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  git(w.a, "remote", "remove", "origin");
  assert.throws(() => B.writeBranch(w.a, R.REQUESTS, needs("requests/q-none.json", "refuses")), { message: "no such request here" });
});

test("a fetch that fails before a write that then reaches origin leaves no closing note", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  uploadpack(w.a, "away.sh", ["exit 1"]);
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const r = spawnSync(process.execPath, [cli, "answer", "0001", "Yes"], { cwd: w.a, encoding: "utf8" });
  assert.match(r.stdout, /answered by the user: Yes/);
  assert.doesNotMatch(r.stderr, /as of the last fetch/);
  assert.match(git(w.origin, "log", "-1", "--format=%s", "braid-requests"), /^docs\(requests\): /);
});

// ---- the board's writer (no blocking calls) ----

const note = () => ({ files: new Map([["requests/note.txt", "seen\n"]]), message: "test: note" });
const writeAsync = (root: string): Promise<any> => B.lockedBranchAsync(root, R.REQUESTS, () => B.writeBranchUnlockedAsync(root, R.REQUESTS, note));
async function limitedAsync<T>(fn: () => Promise<T>): Promise<{ out: T; seconds: number }> {
  B.setRemoteLimit(LIMIT);
  const began = Date.now();
  try {
    return { out: await fn(), seconds: (Date.now() - began) / 1000 };
  } finally {
    B.setRemoteLimit();
  }
}

test("the board's writer: a refused push is fetched and redone, and both writes land", async () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  // The hook of `alwaysBeaten`, for the first push only.
  const hook = alwaysBeaten(w.a, w.origin);
  const once = slashed(join(w.a, ".git", "beaten"));
  writeFileSync(hook, readFileSync(hook, "utf8").replace("#!/bin/sh\n", `#!/bin/sh\n[ -f '${once}' ] && exit 0\n: > '${once}'\n`));
  const before = Number(git(w.origin, "rev-list", "--count", "braid-requests"));
  const out = await writeAsync(w.a);
  assert.equal(out.pushed, true);
  assert.equal(Number(git(w.origin, "rev-list", "--count", "braid-requests")), before + 2);
  assert.ok(files(w.origin).includes("requests/note.txt"));
});

test("the board's writer: a push that reached origin and was cut off at its limit is saved", async () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  receivepack(w.a, "cut.sh", ['git-receive-pack "$@"', HANG]);
  const { out, seconds } = await limitedAsync(() => writeAsync(w.a));
  assert.equal(out.pushed, true);
  assert.equal(out.warning, null);
  assert.ok(seconds < PROMPT_S, `took ${seconds} s`);
});

test("the board's writer: a push that never answers ends at its limit and may still arrive", async () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  receivepack(w.a, "hang.sh", [HANG]);
  const { out, seconds } = await limitedAsync(() => writeAsync(w.a));
  assert.equal(out.pushed, false);
  assert.equal(out.unsure, true);
  assert.match(out.warning, /the push didn't finish within 8 s, and origin doesn't show it yet, so it may still arrive there/);
  assert.ok(seconds < PROMPT_S, `took ${seconds} s`);
});

test("a number reservation whose push was cut off before it arrived says it may still arrive", () => {
  const w = world();
  life.recordEvent(w.a, "0001", { kind: "started", at: "2026-12-01T10:00:00.000Z", thread: null });
  receivepack(w.a, "hang.sh", [HANG]);
  const taken = { numbers: new Set([1]), letters: new Map() };
  const { out } = limited(() => B.lockedBranch(w.a, R.REQUESTS, () => life.reserveNumber(w.a, taken, (n: string) => `${n}-x`, null, null)));
  assert.equal(out.unsure, true);
  assert.match(out.unreserved, /may still arrive/);
});

// ---- lost answers, and a branch gone ----

test("a lost answer with another writer's commit on top is found there: saved, not written again", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  const o = slashed(w.origin);
  receivepack(w.a, "lost-under.sh", [
    'git-receive-pack "$@"',
    "unset GIT_DIR GIT_INDEX_FILE GIT_PREFIX GIT_WORK_TREE",
    `c=$(GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@e GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@e git --git-dir='${o}' commit-tree -p braid-requests -m other 'braid-requests^{tree}') && git --git-dir='${o}' update-ref refs/heads/braid-requests "$c"`,
    "exit 1",
  ]);
  const { warning } = R.openRequest(w.a, q("0002"));
  assert.equal(warning, null);
  const subjects = git(w.origin, "log", "--format=%s", "braid-requests").split("\n");
  assert.equal(subjects[0], "other");
  assert.equal(subjects.filter((s) => s.startsWith("docs(requests): 0002 ")).length, 1);
});

test("a cut-off push that arrived, with origin away for the look: ask says it may have arrived, not that it is only here", () => {
  const w = world();
  R.openRequest(w.a, q("0001"));
  receivepack(w.a, "cut.sh", ['git-receive-pack "$@"', HANG]);
  uploadpack(w.a, "away.sh", ["exit 1"]);
  const { out } = limited(() => Cmd.askCommand(w.a, ["0002", "Ship it?", "--context", "c"], { gh: none }));
  assert.match(out, /\nnot known to be on origin: the push was cut off and may have arrived, or may still arrive; the request is on this machine\n/);
  assert.doesNotMatch(out, /only on this machine/);
  assert.match(out, /so it may have arrived there/);
  assert.equal(files(w.origin).length, 2, "it did arrive");
});

test("a branch deleted on origin after this clone fetched it is pushed again with what the clone had", () => {
  const w = world();
  const first = R.openRequest(w.a, q("0001")).code;
  git(w.origin, "update-ref", "-d", "refs/heads/braid-requests");
  const second = R.openRequest(w.a, q("0002"));
  assert.equal(second.warning, null);
  assert.ok(files(w.origin).includes(`requests/${first}.json`) && files(w.origin).includes(`requests/${second.code}.json`));
});

// ---- each write's commit is its own ----

test("two clones reserving a number in the same instant under one identity get two numbers", (t) => {
  // The same tip, identity, second and millisecond: only what a write puts in its own commit keeps the two apart.
  const same = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com", GIT_AUTHOR_DATE: "2026-12-01T10:00:00Z", GIT_COMMITTER_DATE: "2026-12-01T10:00:00Z" };
  Object.assign(process.env, same);
  t.after(() => {
    for (const key of Object.keys(same)) {
      delete process.env[key];
    }
  });
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-01T10:00:00Z") });
  const w = world();
  life.recordEvent(w.a, "0001", { kind: "started", at: "2026-12-01T10:00:00.000Z", thread: null });
  catchUp(w.b);
  const reserve = (root: string): string =>
    B.lockedBranch(root, R.REQUESTS, () => life.reserveNumber(root, { numbers: new Set([1]), letters: new Map() }, (n: string) => `${n}-x`, null, null)).folder;
  assert.deepEqual([reserve(w.a), reserve(w.b)], ["0002-x", "0003-x"]);
});
