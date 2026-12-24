// The request record on `braid-records`: one file per request with a code and events that only grow,
// written like the inbox (no checkout, pushed at once, a refused push redone, offline kept local).
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureRepo } from "./support/git-setup.ts";

const scratch = mkdtempSync(join(tmpdir(), "braid-record-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const R: any = await load("../dist/braids/requests.js");
const B: any = await load("../dist/braids/gitbranch.js");
const G: any = await load("../dist/braids/gitio.js");
const { askCommand, answerCommand, answerOrChange, requestsCommand, withdrawCommand }: any = await load("../dist/commands/requests.js");

const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};

/** A bare origin and `n` clones of it, each with an identity. */
function world(n = 2): { origin: string; clones: string[] } {
  const base = mkdtempSync(join(scratch, "w-"));
  const origin = join(base, "origin.git");
  git(base, "init", "-q", "--bare", "origin.git");
  const seed = join(base, "seed");
  git(base, "init", "-q", "-b", "main", "seed");
  writeFileSync(join(seed, "README.md"), "x\n");
  git(seed, "add", "-A");
  git(seed, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "init");
  git(seed, "remote", "add", "origin", origin);
  git(seed, "push", "-q", "origin", "main");
  const clones = Array.from({ length: n }, (_, i) => {
    const dir = join(base, `c${i}`);
    git(base, "clone", "-q", origin, `c${i}`);
    configureRepo(dir, { user: [`c${i}`, `c${i}@example.com`] });
    return dir;
  });
  return { origin, clones };
}

const q = (id: string, extra: object = {}) => ({ id, kind: "question", text: `about ${id}`, at: "2026-11-23T10:00:00.000Z", thread: null, ...extra });
const onOrigin = (origin: string) => git(origin, "ls-tree", "-r", "--name-only", "braid-records").split("\n").filter((p) => p !== "");
const fileOn = (origin: string, code: string) => JSON.parse(git(origin, "show", `braid-records:requests/${code}.json`));

test("a request round-trips through its file: fields fixed at opening, every change an event, nothing deleted", () => {
  const { origin, clones } = world(1);
  const root = clones[0] as string;
  const { code, warning } = R.openRequest(root, q("0001/A", { key: "scope", to: "pm", pm: "pm-thread-1234" }));
  assert.match(code, /^q-[a-z0-9]{4}$/);
  assert.equal(warning, null);
  assert.deepEqual(onOrigin(origin), [`requests/${code}.json`]);
  const file = fileOn(origin, code);
  assert.match(file.words, /^[a-z]+ [a-z]+$/, "two spoken words, after the text (0072/G)");
  assert.deepEqual(file, {
    code,
    item: "0001/A",
    kind: "question",
    text: "about 0001/A",
    words: file.words,
    key: "scope",
    by: "coordinator",
    thread: null,
    to: "pm",
    pm: "pm-thread-1234",
    doneWhen: "answered",
    eta: null,
    events: [{ event: "opened", at: "2026-11-23T10:00:00.000Z", by: "coordinator" }],
  });
  R.forwardRequest(root, "0001/A", "2026-11-23T10:05:00.000Z", "your call");
  assert.equal(R.closeRequest(root, "0001/A", "coordinator", { state: "answered", who: "coordinator", text: "B", at: "2026-11-23T10:10:00.000Z" }).found, true);
  const [r] = R.loadRecord(root).requests;
  assert.deepEqual([r.state, r.to, r.forwarded, r.note], ["answered", "user", "2026-11-23T10:05:00.000Z", "your call"]);
  assert.deepEqual(
    fileOn(origin, code).events.map((e: any) => [e.event, e.by, e.text]),
    [
      ["opened", "coordinator", undefined],
      ["forwarded", "pm", "your call"],
      ["answered", "coordinator", "B"],
    ],
  );
  assert.equal(fileOn(origin, code).to, "pm", "the fields stay as opened; the forward is an event");
  assert.deepEqual(R.loadRequests(root), [], "closed requests aren't open, but their files stay");
  assert.deepEqual(onOrigin(origin), [`requests/${code}.json`]);
});

test("codes are unique on the branch, and a review's done-when is its PR", () => {
  const { clones } = world(1);
  const root = clones[0] as string;
  const codes = Array.from({ length: 12 }, (_, i) => R.openRequest(root, q(`00${10 + i}`)).code);
  assert.equal(new Set(codes).size, 12);
  const { code } = R.openRequest(root, q("0002", { kind: "review", pr: 7, head: "a".repeat(40) }));
  assert.equal(R.loadRequests(root).find((r: any) => r.code === code).doneWhen, "pr:7");
});

test("a question withdraws nothing: any number stay open per item, of both askers and beside waits (rf9z)", () => {
  const { clones } = world(1);
  const root = clones[0] as string;
  const first = R.openRequest(root, q("0003", { to: "pm", pm: "pm-thread-1234" })).code;
  const pm = R.openRequest(root, q("0003", { by: "pm" })).code;
  const wait = R.openRequest(root, q("0003", { to: "0004", doneWhen: "braid:0004", at: "2026-11-23T10:05:00.000Z" })).code;
  const second = R.openRequest(root, q("0003", { kind: "plan", at: "2026-11-23T10:10:00.000Z" }));
  assert.deepEqual(second.replaced, []);
  assert.deepEqual(R.loadRequests(root).map((r: any) => r.code).sort(), [first, pm, wait, second.code].sort());
});

test("a timed wait replaces only a timed wait; a review only its asker's older review, and questions stay beside it", () => {
  const { clones } = world(1);
  const root = clones[0] as string;
  const open = (extra: object) => R.openRequest(root, q("0003", extra));
  const timed = (hour: string) => ({ to: "self", doneWhen: `time:2026-11-24T${hour}:00:00.000Z` });
  const question = open({}).code;
  const firstTimed = open(timed("01")).code;
  const secondTimed = open(timed("02")).code;
  const review = open({ kind: "review", pr: 7, head: "a".repeat(40) }).code;
  const pmReview = open({ by: "pm", kind: "review", pr: 8, head: "b".repeat(40) }).code;
  const asked = open({ kind: "decision" }).code;
  const again = open({ kind: "review", pr: 7, head: "c".repeat(40) });
  const all = new Map<string, any>(R.loadRecord(root).requests.map((r: any) => [r.code, r]));
  const states = [question, firstTimed, secondTimed, review, pmReview, asked, again.code].map((c) => all.get(c).state);
  assert.deepEqual(states, ["open", "withdrawn", "open", "withdrawn", "open", "open", "open"]);
  assert.equal(all.get(review).events.at(-1).text, `replaced by ${again.handle}`);
});

test("a wait replaces only its asker's wait to the same braid", () => {
  const { clones } = world(1);
  const root = clones[0] as string;
  const question = R.openRequest(root, q("0003")).code;
  const first = R.openRequest(root, q("0003", { to: "0004", doneWhen: "braid:0004", at: "2026-11-23T10:05:00.000Z" })).code;
  const second = R.openRequest(root, q("0003", { to: "0004", doneWhen: "time:2026-11-24T00:00:00.000Z", at: "2026-11-23T10:06:00.000Z" })).code;
  const pmWait = R.openRequest(root, q("0003", { by: "pm", to: "0004", at: "2026-11-23T10:07:00.000Z" })).code;
  const state = new Map(R.loadRecord(root).requests.map((r: any) => [r.code, r.state]));
  assert.deepEqual([question, first, second, pmWait].map((c) => state.get(c)), ["open", "withdrawn", "open", "open"]);
});

test("a refused push is fetched and redone on top: both writes land", () => {
  const { origin, clones } = world(2);
  const [a, b] = clones as [string, string];
  R.openRequest(a, q("0001"));
  let other = "";
  let calls = 0;
  const result = B.writeBranch(b, R.REQUESTS, (view: any) => {
    calls++;
    if (calls === 1) {
      other = R.openRequest(a, q("0002")).code; // lands on origin between b's fetch and its push
    }
    return { files: new Map([["requests/q-zzzz.json", JSON.stringify({ code: "q-zzzz", item: "0003", kind: "question", text: "x", by: "coordinator", thread: null, to: "user", doneWhen: "answered", eta: null, events: [{ event: "opened", at: "2026-11-23T10:00:00.000Z", by: "coordinator" }] })]]), message: `saw ${view.paths().length}` };
  });
  assert.equal(calls, 2, "the change ran again on the fetched tip");
  assert.equal(result.pushed, true);
  assert.equal(onOrigin(origin).length, 3);
  assert.ok(onOrigin(origin).includes(`requests/${other}.json`));
  assert.ok(onOrigin(origin).includes("requests/q-zzzz.json"));
});

test("two clones writing at once lose no request", async () => {
  const { origin, clones } = world(2);
  const script = join(scratch, "open.mjs");
  writeFileSync(
    script,
    `import { openRequest } from ${JSON.stringify(pathToFileURL(fileURLToPath(new URL("../dist/braids/requests.js", import.meta.url))).href)};
const [root, prefix] = process.argv.slice(2);
for (let i = 0; i < 3; i++) openRequest(root, { id: prefix + i, kind: "question", text: "x", at: new Date().toISOString(), thread: null });`,
  );
  const run = (root: string, prefix: string) => new Promise<number | null>((done) => spawn(process.execPath, [script, root, prefix]).on("close", done));
  assert.deepEqual(await Promise.all([run(clones[0] as string, "000"), run(clones[1] as string, "001")]), [0, 0]);
  assert.equal(onOrigin(origin).length, 6);
});

test("offline, a request opens on the local branch and the next braid write pushes it; an offline change to a request the remote also changed keeps both events", () => {
  const { origin, clones } = world(2);
  const [a, b] = clones as [string, string];
  const shared = R.openRequest(a, q("0001", { to: "pm", pm: "pm-thread-1234" })).code;
  git(b, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
  git(a, "remote", "set-url", "origin", join(scratch, "nowhere.git"));
  const offline = R.openRequest(a, q("0002"));
  assert.match(offline.warning, /the request is committed to the local braid-records branch only, and the next braid write pushes it/);
  assert.ok(R.loadRequests(a).some((r: any) => r.code === offline.code), "listed from the local branch");
  assert.ok(!onOrigin(origin).includes(`requests/${offline.code}.json`));
  // Offline, a answers the shared request; meanwhile b forwards it, online.
  R.closeRequest(a, "0001", "coordinator", { state: "answered", who: "coordinator", text: "A", at: "2026-11-23T10:20:00.000Z" });
  R.forwardRequest(b, "0001", "2026-11-23T10:10:00.000Z", "over to you");
  git(a, "remote", "set-url", "origin", origin);
  const next = R.openRequest(a, q("0003"));
  assert.equal(next.warning, null);
  const files = onOrigin(origin);
  assert.ok(files.includes(`requests/${offline.code}.json`) && files.includes(`requests/${next.code}.json`), "the offline request was pushed with the next write");
  assert.deepEqual(
    fileOn(origin, shared).events.map((e: any) => e.event),
    ["opened", "forwarded", "answered"],
    "both sides' events, in time order",
  );
});

test("a request file that doesn't parse is reported and skipped; the others still read", async () => {
  const { clones } = world(1);
  const root = clones[0] as string;
  const good = R.openRequest(root, q("0001")).code;
  B.writeBranch(root, R.REQUESTS, () => ({ files: new Map([["requests/q-bad1.json", "{ not json"]]), message: "bad" }));
  const { requests, problems } = R.loadRecord(root);
  assert.deepEqual(requests.map((r: any) => r.code), [good]);
  assert.deepEqual(problems.map((p: any) => p.file), ["requests/q-bad1.json"]);
  const out = (await requestsCommand(root, [], { gh: () => ({ status: 1, stdout: "", stderr: "" }) })) as string;
  assert.match(out, /^warning: skipped requests\/q-bad1\.json: not JSON/m);
  assert.match(out, new RegExp(`^${R.handleOf(requests[0])}  0001  question`, "m"));
  assert.equal(R.openRequest(root, q("0002")).warning, null, "a bad file doesn't stop writes");
});

test("an old .braid/requests.json is not read: nothing is carried over, committed or renamed", () => {
  const { clones } = world(1);
  const root = clones[0] as string;
  const file = join(root, ".braid", "requests.json");
  mkdirSync(dirname(file), { recursive: true });
  const old = JSON.stringify([{ id: "0001", kind: "question", text: "old", at: "2026-11-20T09:00:00.000Z", thread: null }]);
  writeFileSync(file, old);
  assert.deepEqual(R.loadRecord(root).requests, []);
  assert.equal(git(root, "for-each-ref", "refs/heads/braid-records"), "");
  R.openRequest(root, q("0002"));
  assert.deepEqual(R.loadRequests(root).map((r: any) => r.id), ["0002"]);
  assert.equal(readFileSync(file, "utf8"), old);
});

test("readers list from the local refs without fetching", () => {
  const { clones } = world(2);
  const [a, b] = clones as [string, string];
  R.openRequest(a, q("0001"));
  assert.deepEqual(R.loadRequests(b), [], "b hasn't fetched");
  B.fetchBranch(b, R.REQUESTS);
  assert.deepEqual(R.loadRequests(b).map((r: any) => r.id), ["0001"]);
});

/** The `git` processes `fn` starts, by subcommand. */
async function processes(fn: () => unknown): Promise<string[]> {
  const seen: string[] = [];
  G.spyOnGit((args: string[]) => seen.push(args[0] as string));
  try {
    await fn();
  } finally {
    G.spyOnGit(undefined);
  }
  return seen;
}

/** Leaves the record as a project that moved from `braid-requests` has it (0191/B): the old branch, here and on origin, one write behind. */
function movedFrom(root: string): void {
  git(root, "branch", "braid-requests", "braid-records");
  git(root, "push", "-q", "origin", "braid-requests");
  R.openRequest(root, q("0009"));
  assert.equal(git(root, "rev-list", "--count", "braid-requests..braid-records"), "1");
}

// If this list grows, every writer holds the record's lock longer (0077/H; 17 processes before it; 0152/F: one `git var -l` for the identity and the encoding; 0097/N: no fetch).
const ONE_WRITE = ["for-each-ref", "ls-tree", "cat-file", "var", "fast-import", "push", "update-ref"];

for (const moved of [false, true]) test(`one write to the record starts seven git processes, no fetch among them, with either driver${moved ? ", also with the old branch still there" : ""}`, async () => {
  const root = world(1).clones[0] as string;
  R.openRequest(root, q("0001")); // the first write also finds the main checkout and has no branch yet
  if (moved) {
    movedFrom(root);
  }
  assert.deepEqual(await processes(() => R.openRequest(root, q("0001", { at: "2026-11-23T11:00:00.000Z" }))), ONE_WRITE);
  assert.deepEqual(await processes(() => R.loadRecord(root)), ["for-each-ref", "ls-tree", "cat-file"], "a read");
  const [open] = R.loadRequests(root);
  const event = { event: "eta", at: "2026-11-23T12:00:00.000Z", by: "coordinator", text: "soon" };
  const seen = await processes(() => R.addEventAsync(root, open.code, event));
  assert.deepEqual(seen.filter((name) => name !== "rev-parse"), ONE_WRITE);
});

/** The sha `commit` would have if it were built with an index, `write-tree` and `commit-tree -m`, as before 0077/H. */
function rebuilt(root: string, commit: string): string {
  const raw = spawnSync("git", ["cat-file", "commit", commit], { cwd: root, encoding: "utf8" }).stdout;
  const head = raw.slice(0, raw.indexOf("\n\n"));
  const message = raw.slice(raw.indexOf("\n\n") + 2).replace(/\n$/, "");
  const ident = (kind: string) => new RegExp(`^${kind} (.*) <(.*)> (\\d+ [+-]\\d{4})$`, "m").exec(head) as RegExpExecArray;
  const [, an, ae, ad] = ident("author");
  const [, cn, ce, cd] = ident("committer");
  const parent = /^parent (\w+)$/m.exec(head)?.[1];
  const env = { ...process.env, GIT_INDEX_FILE: join(mkdtempSync(join(scratch, "i-")), "index"), GIT_AUTHOR_NAME: an, GIT_AUTHOR_EMAIL: ae, GIT_AUTHOR_DATE: `@${ad}`, GIT_COMMITTER_NAME: cn, GIT_COMMITTER_EMAIL: ce, GIT_COMMITTER_DATE: `@${cd}` };
  const run = (args: string[], input = "") => {
    const r = spawnSync("git", args, { cwd: root, encoding: "utf8", env, input });
    assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  };
  run(["read-tree", ...(parent === undefined ? ["--empty"] : [parent])]);
  const changed = run(["diff-tree", "-r", "--no-commit-id", "--root", commit]).split("\n").filter((l) => l !== "");
  run(["update-index", "--index-info"], changed.map((l) => `100644 blob ${l.split(" ")[3]}\t${l.split("\t")[1]}\n`).join(""));
  return run(["commit-tree", run(["write-tree"]), ...(parent === undefined ? [] : ["-p", parent]), "-m", message]);
}

for (const encoding of [null, "ISO-8859-1"]) test(`the commits are those of commit-tree: tree, message, parent and identities, also when offline commits are replayed${encoding === null ? "" : `, with i18n.commitEncoding ${encoding}`}`, () => {
  const { origin, clones } = world(2);
  const [a, b] = clones as [string, string];
  if (encoding !== null) {
    git(a, "config", "i18n.commitEncoding", encoding);
    git(b, "config", "i18n.commitEncoding", encoding);
  }
  const first = R.openRequest(a, q("0001", { to: "pm", pm: "pm-thread-1234", text: "Which näme — «this»?" })).code;
  git(b, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
  git(a, "remote", "set-url", "origin", join(scratch, "nowhere.git"));
  R.closeRequest(a, "0001", "coordinator", { state: "answered", who: "coordinator", text: "A", at: "2026-11-23T10:20:00.000Z" });
  R.forwardRequest(b, "0001", "2026-11-23T10:10:00.000Z", "over to you");
  git(a, "remote", "set-url", "origin", origin);
  const last = R.openRequest(a, q("0002")).code;
  const commits = git(a, "rev-list", "--reverse", "braid-records").split("\n");
  assert.deepEqual(commits.map((c) => git(a, "log", "-1", "--format=%an %s", c)), [
    "c0 docs(requests): 0001 question " + first,
    "c1 docs(requests): 0001 " + first + " forwarded",
    "c0 docs(requests): 0001 closed",
    "c0 docs(requests): 0002 question " + last,
  ]);
  for (const commit of commits) {
    assert.equal(rebuilt(a, commit), commit);
  }
  if (encoding !== null) {
    assert.match(git(a, "cat-file", "commit", "braid-records"), new RegExp(`^encoding ${encoding}$`, "m"));
  }
  assert.equal(git(a, "rev-parse", "braid-records"), git(a, "rev-parse", "origin/braid-records"));
  assert.equal(git(a, "for-each-ref", "refs/braid"), "", "no ref is left from building");
});

test("with no Git identity the record is written as braid; a branch deleted on the remote is pushed again", () => {
  const { origin, clones } = world(1);
  const root = clones[0] as string;
  R.openRequest(root, q("0001"));
  git(origin, "update-ref", "-d", "refs/heads/braid-records");
  git(root, "config", "--unset", "user.email");
  git(root, "config", "--unset", "user.name");
  git(root, "config", "user.useConfigOnly", "true");
  const empty = join(scratch, "no-config");
  writeFileSync(empty, "");
  const saved = { ...process.env };
  try {
    for (const name of Object.keys(process.env).filter((n) => /^(GIT_(AUTHOR|COMMITTER)_|EMAIL$)/.test(n))) {
      delete process.env[name];
    }
    process.env.GIT_CONFIG_GLOBAL = empty;
    process.env.GIT_CONFIG_NOSYSTEM = "1";
    assert.equal(R.openRequest(root, q("0002")).warning, null);
  } finally {
    process.env = saved;
  }
  assert.equal(git(origin, "log", "-1", "--format=%an <%ae> %cn <%ce>", "braid-records"), "braid <braid@localhost> braid <braid@localhost>");
  assert.equal(onOrigin(origin).length, 2);
});

// 0097/C: what a request command starts beyond its one write. Before, `ask` started 17 `git` processes here and `answer` 11.
for (const moved of [false, true]) test(`ask and answer start no git process they don't need${moved ? ", also with the old branch still there" : ""}`, async (t) => {
  const root = world(1).clones[0] as string;
  mkdirSync(join(root, "braids", "0001-alpha"), { recursive: true });
  writeFileSync(join(root, "braids", "0001-alpha", "brief.md"), "---\nid: '0001'\ntitle: \"A\"\nstatus: Working\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  R.openRequest(root, q("0001")); // the branch exists
  if (moved) {
    movedFrom(root);
  }
  // Opened by the writer alone, so this process has read no record of it, as `braid answer` in its own process hasn't.
  const { handle } = R.openRequest(root, q("0001", { at: "2026-11-23T11:00:00.000Z" }));
  G.setReadRun(); // as the CLI runs both: a ref read holds until a command that may write
  t.after(() => G.setReadRun(false));
  const answer = await processes(() => answerCommand(root, root, [handle, "ok"]));
  // The local read that resolves the handle (no fetch of its own), then the write; the unmoved branch's listing is read once.
  assert.deepEqual(answer, ["for-each-ref", "ls-tree", "cat-file", "for-each-ref", "cat-file", "var", "fast-import", "push", "update-ref"]);
  // `fyi` only: the ordinary ask (its "blocks …" line reads far more) is pinned in process-budget.test.ts.
  const ask = await processes(() => askCommand(root, ["0001", "Probe", "--kind", "fyi", "--context", "c", "--thread", "mcp:launch:aaaaaaaa11111111"]));
  assert.deepEqual(ask, ONE_WRITE);
});

// 0194/B: a change reads the record, the braids, GitHub and T3 for its facts, and still starts what an answer does, one write with no fetch.
test("changing an answer starts the git processes an answer starts", async (t) => {
  const root = world(1).clones[0] as string;
  mkdirSync(join(root, "braids", "0001-alpha"), { recursive: true });
  writeFileSync(join(root, "braids", "0001-alpha", "brief.md"), "---\nid: '0001'\ntitle: \"A\"\nstatus: Working\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  const { code, handle } = R.openRequest(root, q("0001", { thread: "mcp:launch:aaaaaaaa11111111" }));
  R.endRequest(root, code, { state: "answered", who: "user", text: "A" });
  G.setReadRun();
  t.after(() => G.setReadRun(false));
  const none = () => ({ status: 1, stdout: "", stderr: "" });
  const change = await processes(() => answerOrChange(root, root, [handle, "Up", "--change"], { env: {}, gh: none, t3: () => Promise.resolve(none()) }));
  assert.deepEqual(change, ["for-each-ref", "ls-tree", "cat-file", "for-each-ref", "cat-file", "var", "fast-import", "push", "update-ref"]);
});

// 0097/C: a full handle is resolved from the local record, which another clone may have left behind.
test("a full handle over a stale local record: a closed request or wait is refused as closed, an unknown one is fetched", () => {
  const [here, there] = world(2).clones as [string, string];
  const asked = R.openRequest(there, q("0001"));
  const wait = R.openRequest(there, q("0001", { to: "0004", doneWhen: "braid:0004" }));
  B.fetchBranch(here, R.REQUESTS); // `here` has both as open
  withdrawCommand(there, [wait.handle, "--why", "moved"]);
  assert.throws(() => answerCommand(here, here, [wait.handle, "--ack"]), /is already withdrawn by/);
  withdrawCommand(there, [asked.handle, "--why", "moved"]); // open in the record `here` just fetched
  assert.throws(() => answerCommand(here, here, [asked.handle, "ok"]), /is already withdrawn by/);
  const later = R.openRequest(there, q("0001", { at: "2026-11-23T11:00:00.000Z" })); // `here` hasn't seen it
  assert.match(answerCommand(here, here, [later.handle, "ok"]), /answered by the user: ok/);
});
