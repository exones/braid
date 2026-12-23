import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, git, load, resetGithubMemory, scratch, world } from "./support/done-fixtures.ts";

// 0097/L: what queue, release, hold, clean, launch and accept ask GitHub doesn't grow with the accepted items whose PRs
// have left the list; lookups past a few are batched and report progress; accept repeats a timed-out read once.

/* eslint-disable @typescript-eslint/no-explicit-any */
const Q: any = await load("../../dist/commands/queue.js");
const Switch: any = await load("../../dist/board/switch.js");
const Pauses: any = await load("../../dist/commands/pauses.js");
const Clean: any = await load("../../dist/commands/clean.js");
const Launch: any = await load("../../dist/commands/launch.js");
const Accepted: any = await load("../../dist/board/accepted-prs.js");

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const LINK = "https://github.com/o/r/pull/5";
const caches = fileURLToPath(new URL("./fixtures/limits", import.meta.url));

type Result = { status: number | null; stdout: string; stderr: string; error?: Error };
type Gh = (root: string, args: readonly string[]) => Result;

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string): string => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** One commit on `braid-requests` with an `accepted` event for each item, made by one `git fast-import`, and pushed. */
function record(root: string, items: readonly (readonly [string, number])[]): void {
  const files = items.map(([id, pr]) => {
    const text = `${JSON.stringify({ id, events: [{ kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: `https://github.com/o/r/pull/${pr}`, thread: "t" }] })}\n`;
    return `M 100644 inline lifecycle/${id.replace("/", "-")}.json\ndata ${Buffer.byteLength(text)}\n${text}`;
  });
  const input = `commit refs/heads/braid-requests\ncommitter t <t@example.com> 1700000000 +0000\ndata 3\nold\n${files.join("")}\n`;
  const r = spawnSync("git", ["fast-import", "--quiet"], { cwd: root, input, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  git(root, "push", "-q", "origin", "braid-requests");
}

/** The batch's answer: every PR asked about is open, so none counts as merged and none stays unknown. */
function batch(args: readonly string[]): Result {
  const query = args.at(-1) ?? "";
  const answers = [...query.matchAll(/(a\d+):(pullRequests?)\(/g)].map(([, alias, field]) => [alias, field === "pullRequests" ? { nodes: [] } : { number: 1, url: "u/1", state: "OPEN", headRefName: "feature/x" }]);
  return { status: 0, stdout: JSON.stringify({ data: { repository: Object.fromEntries(answers) } }), stderr: "" };
}

/**
 * The fixture world with a programme (0010 runs, 0012 is in its line, 0015 is Planned), `outside` accepted items of braids
 * that no command here is about, and twelve of braid 0010, more than one `gh` call each.
 */
function project(outside: number) {
  const w = world();
  const items: (readonly [string, number])[] = [];
  for (let i = 0; i < outside; i++) {
    items.push([`${1000 + Math.floor(i / 26)}/${String.fromCharCode(65 + (i % 26))}`, 10_000 + i]);
  }
  for (let i = 0; i < 12; i++) {
    items.push([`0010/${String.fromCharCode(65 + i)}`, 900 + i]);
  }
  record(w.root, items);
  for (const [n, s] of [["0010", "In Progress"], ["0012", "Planned"], ["0015", "Planned"]] as const) {
    put(w.root, `braids/${n}-b/brief.md`, brief(n, s));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, "limit: 2", "state: running", "rows:", "  - P1 | 0010 | T 0010 | running", "  - P2 | 0012 | T 0012 | planned", "  - P3 | 0015 | T 0015 | planned", "queue:", "  - 0012", "---", "", "# Demo", ""].join("\n"));
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const calls: string[] = [];
  const gh: Gh = (root, args) => {
    calls.push(`${args[0]} ${args[1]}`);
    return args[1] === "graphql" ? batch(args) : w.opts.gh(root, args);
  };
  const t3 = async (root: string, args: readonly string[]): Promise<Result> => (args[1] === "send" ? { status: 0, stdout: "{}", stderr: "" } : w.opts.t3(root, args));
  return { w, gh, t3, calls };
}

/** The `gh` calls of each command, each as a command of its own starts: nothing remembered. */
async function callsOf(outside: number): Promise<Record<string, string[]>> {
  const { w, gh, t3, calls } = project(outside);
  const root = w.root;
  const out: Record<string, string[]> = {};
  const run = async (name: string, command: () => unknown): Promise<void> => {
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    calls.length = 0;
    await command();
    out[name] = [...calls];
  };
  const queue = { gh, now: () => NOW, env: {}, limited: () => false };
  const pauses = { gh, t3, now: NOW };
  await run("queue <n>", () => Q.queueCommand(root, ["0015"], queue));
  await run("queue --take", () => Q.queueCommand(root, ["--take", "--programme", "demo"], queue));
  await run("hold --programme", () => Switch.holdProgramme(root, "demo", { words: "usage pause", who: "user", waitsFor: null, thread: "", at: NOW }, { gh }));
  await run("release --programme", () => Switch.releaseProgramme(root, "demo", { gh, now: new Date(NOW.getTime() + 60_000) }));
  await run("hold <n>", () => Pauses.holdCommand(root, ["0010", "not now", "--thread", PM], pauses));
  await run("release <n>", () => Pauses.releaseCommand(root, ["0010"], pauses));
  await run("clean <id>", () => Clean.cleanCommand(root, ["0001"], { gh, t3 }));
  writeFileSync(join(root, "BRAID.md"), ["---", "main: main", "ci: [verify]", "models:", "  reviewer: claude_ok / grok-4.6 / effort=high; skill braid-reviewer", "---", ""].join("\n"));
  await run("launch", () => Launch.launchCommand(root, ["0001/A", "--role", "review", "--pr", "5"], { caches, now: () => new Date("2026-11-21T18:05:00.000Z"), gh, src: { gh, t3 } }));
  await run("accept", () => acceptCommand(root, ["0001/A", "--head", w.headOf("braid/0001/A-first"), "--merge", "--review", LINK, "--thread", "mcp:launch:abcdef0123"], { ...w.opts, gh, t3 }));
  return out;
}

test("the gh calls of a command don't grow with the accepted items outside the PR list", async () => {
  const few = await callsOf(20);
  const many = await callsOf(2000);
  assert.deepEqual(many, few);
  for (const [name, calls] of Object.entries(many)) {
    assert.ok(calls.length <= 20, `${name}: ${calls.length} gh calls`);
  }
  // Braid 0010's twelve go in one query where a command is about it.
  assert.equal(few["queue --take"]?.filter((c) => c === "api graphql").length, 1);
});

const accepted = (n: number): Map<string, { events: object[] }> =>
  new Map(Array.from({ length: n }, (_, i) => [`${String(i + 1).padStart(4, "0")}`, { events: [{ kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: `https://x/pull/${i + 1}`, thread: "t" }] }]));

/** `withAcceptedPrs` in a folder that is no project, with what it wrote to standard error and standard output. */
function lookUp(items: number, run: Gh): { err: string; out: string } {
  const said = { err: "", out: "" };
  const real = { err: process.stderr.write, out: process.stdout.write };
  process.stderr.write = ((text: string) => ((said.err += text), true)) as typeof process.stderr.write;
  process.stdout.write = ((text: string) => ((said.out += text), true)) as typeof process.stdout.write;
  try {
    Accepted.resetAcceptedPrs();
    Accepted.withAcceptedPrs(join(scratch, "no-project"), { status: { state: "ok" }, prs: new Map() }, accepted(items), run);
  } finally {
    process.stderr.write = real.err;
    process.stdout.write = real.out;
  }
  return said;
}

test("lookups past the bound stay unknown and are named", () => {
  let calls = 0;
  const said = lookUp(500, (_root, args) => (calls++, batch(args)));
  assert.equal(calls, 4);
  assert.match(said.err, /note: the PRs of 300 items could not be looked up \(/);
});

test("a command that runs longer than a few seconds says what it is doing, on standard error only", () => {
  const slow: Gh = () => {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1_100);
    return { status: 1, stdout: "", stderr: "no" };
  };
  const said = lookUp(3, slow);
  assert.match(said.err, /reading merged PRs from GitHub: 1 of 3 left\n/);
  assert.equal(said.out, "");
});

/** `braid accept --merge` of 0001/A where the calls `times` out, `left` times. */
async function acceptWith(timesOut: (args: readonly string[]) => boolean, left: number) {
  const w = world();
  const head = w.headOf("braid/0001/A-first");
  let asked = 0;
  const gh: Gh = (root, args) => {
    if (timesOut(args)) {
      asked++;
      if (left-- > 0) {
        return { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync gh ETIMEDOUT"), { code: "ETIMEDOUT" }) };
      }
    }
    return w.opts.gh(root, args);
  };
  resetGithubMemory();
  const done = acceptCommand(w.root, ["0001/A", "--head", head, "--merge", "--review", LINK, "--thread", "mcp:launch:abcdef0123"], { ...w.opts, gh });
  done.catch(() => {}); // asserted by the caller
  return { done, asked: () => asked };
}
const view = (args: readonly string[]): boolean => args[1] === "view" && args[2] === "5" && (args.at(-1) ?? "").includes("statusCheckRollup");
const merge = (args: readonly string[]): boolean => args[1] === "merge";

test("accept tries a timed-out PR read once more and goes on", async () => {
  const a = await acceptWith(view, 1);
  await a.done;
  assert.ok(a.asked() >= 2);
});

test("accept refuses when the read times out twice", async () => {
  const a = await acceptWith(view, 2);
  await assert.rejects(a.done, /can't read PR #5/);
  assert.equal(a.asked(), 2);
});

test("a timed-out merge is never repeated", async () => {
  const a = await acceptWith(merge, 1);
  await assert.rejects(a.done, /not merged/);
  assert.equal(a.asked(), 1);
});
