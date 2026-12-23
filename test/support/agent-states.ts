// 0097/J: which agent states stop which command. One table, state × command, run by the `t3` command line (a runner double) and signed in
// (the MCP mock) on the same threads: test/t3-agent-states-cli.test.ts and test/t3-agent-states-signed.test.ts, one file each since a run of every
// command in every state takes minutes on a busy machine. `MAIN` is what `main` answered (8326de5f5, before braid 0097), taken by running this file there
// by the command line; `ON_PURPOSE` holds the cells that differ from it, each with its reason. Nothing here reaches a real T3 or GitHub.
import "./git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, brief, git, load, ok, resetGithubMemory, scratch, world } from "./done-fixtures.ts";
import { useStore, type StoredThread } from "./t3-store.ts";
import { detailOf, listItem, MOCK_TOKEN, type MockThread, type startT3Mock } from "../fixtures/t3-mcp-mock.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { nextCommand }: any = await load("../../dist/commands/coordinate.js");
const { startCommand }: any = await load("../../dist/commands/start.js");
const { launchCommand }: any = await load("../../dist/commands/launch.js");
const { dropCommand }: any = await load("../../dist/commands/moves.js");
const { cleanCommand }: any = await load("../../dist/commands/clean.js");
const { mcpClient }: any = await load("../../dist/t3mcp/client.js");
const { signedInThreads }: any = await load("../../dist/t3/live.js");

const COMMANDS = ["next", "start", "launch", "drop", "accept", "clean"] as const;
type Command = (typeof COMMANDS)[number];
/**
 * `runs`: refused or kept, an agent runs. `goes on`: nothing runs. `goes on, unread` and `unread`: it went on, or refused, saying T3 couldn't read the thread.
 * `kept`: `clean` keeps a folder because T3's database has a thread in it, running or not, or can't rule one out (0088/K).
 */
type Answer = "runs" | "goes on" | "goes on, unread" | "unread" | "kept";

const AGENTS = join(process.env.BRAID_WORKTREES_DIR as string, "proj");
/** The item each command decides on: strand 0001/B is ready to start, story 0002 has a green PR, story 0003 is merged with its checkouts left. */
const ITEM: Record<Command, string> = { next: "0001/B", start: "0001/B", launch: "0001/B", drop: "0001/B", accept: "0002", clean: "0003" };
const folderOf = (item: string) => join(AGENTS, item.replace("/", "-"));
const CHILD = join(scratch, "t3home", "t3-child");

const w = world();
{
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(w.root, path)), { recursive: true });
    writeFileSync(join(w.root, path), text);
  };
  put("braids/0001-alpha/B-second/brief.md", brief("0001/B", "To Do").replace("labels: []", "labels: ['kind:task', 'tier:M']"));
  put("braids/0003-done/brief.md", brief("0003", "In Progress"));
  put("BRAID.md", "---\nmain: main\nci: [verify]\nmodels:\n  worker:\n    task: claude_ok / claude-sonnet-5-5 / effort=medium\n---\n");
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more items");
  git(w.root, "push", "-q", "origin", "braid/0001-alpha", "HEAD:refs/heads/braid/0003-done", "HEAD:refs/heads/main");
  git(w.root, "fetch", "-q", "origin");
  git(w.root, "worktree", "add", "-q", "-b", "braid/0003-done", folderOf("0003"), "origin/braid/0003-done");
  git(w.root, "worktree", "add", "-q", "--detach", CHILD, "origin/braid/0003-done");
  for (const item of ["0001/B", "0002"]) {
    mkdirSync(folderOf(item), { recursive: true });
  }
  // Past T3's answer, `accept` stops at the brief without boxes, and `start` and `launch` at a push that fails: a cell that goes on changes nothing.
  w.workerCommit("braid/0002-story", "braids/0002-story/brief.md", brief("0002", "In Progress"));
  git(w.root, "config", "remote.origin.pushurl", join(scratch, "no-such-remote"));
  w.prs.push({ number: 7, branch: "braid/0003-done", base: "main", state: "MERGED", checks: "SUCCESS", mergeable: "MERGEABLE" });
}
const head = w.headOf("braid/0002-story");

interface State {
  readonly threads: readonly MockThread[];
  /** The recorded worker child, when the state is one's. */
  readonly recorded?: string;
  /** PR 5's checks are pending. */
  readonly pending?: boolean;
}

let cell = 0;
const thread = (threadId: string, status: string, more: Record<string, unknown> = {}): MockThread => ({ threadId, projectId: "p1", title: `${threadId} title`, status, updatedAt: "2026-12-23T10:00:00.000Z", settled: false, relationshipToParent: null, blockedOnThreadWait: false, pendingBackgroundTasks: [], ...more });
const COMMAND_TASK = { taskId: "t", kind: "command", description: "npm run verify" };
const WATCH = { taskId: "t", kind: "monitor", description: "Watching pull request #5" };
const waitsOn = (child: string) => ({ taskId: "t", kind: "subagent", childThreadId: child });

/** How the agent of `item` stands: `child` recorded by `braid launch` (a subagent T3's list leaves out), or a top-level worker. */
const agent = (item: string, id: string, child: boolean, status: string, more: Record<string, unknown> = {}): MockThread =>
  thread(id, status, {
    title: `💻 proj ${item} worker: x`,
    ...(child ? { relationshipToParent: "subagent" } : {}),
    detail: { worktreePath: child ? CHILD : folderOf(item), branch: null, ...(child ? { parentThreadId: "the-coordinator" } : {}) },
    ...more,
  });
const both = (name: string, make: (child: boolean) => (item: string, id: string) => State): [string, (item: string, id: string) => State][] => [
  [`child: ${name}`, (item, id) => ({ ...make(true)(item, id), recorded: id })],
  [`top-level: ${name}`, make(false)],
];
const simple = (name: string, status: string, more: Record<string, unknown> = {}, pending = false) => both(name, (child) => (item, id) => ({ threads: [agent(item, id, child, status, more)], pending }));

const STATES: readonly [string, (item: string, id: string) => State][] = [
  ...simple("running", "running"),
  ...simple("waiting", "waiting"),
  ...simple("completed, a background task pending", "completed", { pendingBackgroundTasks: [COMMAND_TASK] }),
  ...simple("completed, blocked on a thread wait", "completed", { blockedOnThreadWait: true }),
  ...simple("settled, a background task pending", "completed", { settled: true, pendingBackgroundTasks: [COMMAND_TASK] }),
  ...both("a child of its child runs", (child) => (item, id) => ({
    threads: [
      agent(item, id, child, "completed", { pendingBackgroundTasks: [waitsOn(`${id}-c`)] }),
      thread(`${id}-c`, "completed", { relationshipToParent: "subagent", pendingBackgroundTasks: [waitsOn(`${id}-g`)] }),
      thread(`${id}-g`, "running", { relationshipToParent: "subagent" }),
    ],
  })),
  ...simple("watches a PR, checks pending", "completed", { pendingBackgroundTasks: [WATCH] }, true),
  ...simple("watches a PR, checks finished", "completed", { pendingBackgroundTasks: [WATCH] }),
  ...simple("finished", "completed"),
  ...simple("archived", "completed", { archived: true }),
  ["child: not known to T3", (_item, id) => ({ threads: [], recorded: id })],
  ...simple("running, its read refused", "running", { readFails: true }),
  ["child: finished, its read refused", (item, id) => ({ threads: [agent(item, id, true, "completed", { readFails: true })], recorded: id })],
  ["child: in no list, its read refused", (item, id) => ({ threads: [agent(item, id, true, "running", { readFails: true, unlisted: true })], recorded: id })],
  ["titled for another braid, in this item's checkout", (item, id) => ({ threads: [thread(id, "running", { title: "💻 proj 0009 worker: y", detail: { worktreePath: folderOf(item), branch: null } })] })],
  ["titled for another braid, elsewhere", (_item, id) => ({ threads: [thread(id, "running", { title: "💻 proj 0009 worker: y", detail: { worktreePath: folderOf("0009"), branch: null } })] })],
  ["no thread", () => ({ threads: [] })],
];

/** The `t3` command line over the same threads: `thread list` leaves out subagents and archived threads. */
const runner = (threads: readonly MockThread[], calls: string[]) => (_root: string, args: readonly string[]) => {
  calls.push(args.join(" "));
  if (args[1] === "list") {
    return Promise.resolve(ok(threads.filter((t) => t.archived !== true && t.relationshipToParent !== "subagent").map(listItem)));
  }
  const t = threads.find((x) => x.threadId === args[2]);
  return Promise.resolve(t === undefined ? { status: 1, stdout: "", stderr: `Thread ${args[2]} is no longer available.` } : t.readFails === true ? { status: 1, stdout: "", stderr: "Error: the thread could not be read" } : ok({ thread: detailOf(t) }));
};

/** The same threads as T3's database holds them, which `clean` reads (0088/K); a grandchild (`-c`, `-g`) names the thread above it. */
const inStore = (threads: readonly MockThread[]): StoredThread[] =>
  threads.map((t) => {
    const detail = (t.detail ?? {}) as { worktreePath?: string; parentThreadId?: string };
    return {
      id: t.threadId,
      folder: detail.worktreePath ?? null,
      ...(t.relationshipToParent === "subagent" ? { parent: detail.parentThreadId ?? t.threadId.replace(/-c$/, "").replace(/-g$/, "-c") } : {}),
      archived: t.archived === true,
      run: t.blockedOnThreadWait === true ? "running" : t.status,
      tasks: t.pendingBackgroundTasks as object[],
    };
  });

/** One command's answer over `src`, and what it said. */
async function run(command: Command, src: any): Promise<{ answer: Answer; said: string }> {
  resetGithubMemory();
  const item = ITEM[command];
  let said: string;
  try {
    const out =
      command === "next"
        ? await nextCommand(w.root, ["0001"], src)
        : command === "start"
          ? await startCommand(w.root, [item, "--no-worktree"], src)
          : command === "launch"
            ? await launchCommand(w.root, [item, "--role", "worker"], { caches: fileURLToPath(new URL("../fixtures/limits", import.meta.url)), now: () => new Date("2026-11-21T18:05:00.000Z"), src, gh: src.gh })
            : command === "drop"
              ? await dropCommand(w.root, [item, "--why", "not needed"], src)
              : command === "accept"
                ? await acceptCommand(w.root, [item, "--head", head], src)
                : await cleanCommand(w.root, [item], src, process.env);
    said = typeof out === "string" ? out : `${out.stdout}${out.stderr}`;
  } catch (error) {
    said = (error as Error).message;
  }
  if (said.includes("→ Dropped") || src.pushes === true) {
    // Undo what a command that went on wrote: the record, and the item's branch.
    for (const dir of [w.root, w.remote]) {
      for (const ref of git(dir, "for-each-ref", "--format=%(refname)").split("\n").filter((r) => /\/(braid-requests|braid\/0001\/B-.*)$/.test(r))) {
        git(dir, "update-ref", "-d", ref);
      }
    }
  }
  const on: Record<Command, RegExp> = { next: /^0001\/B  T/, start: /can't push|^branch braid/, launch: /can't push|"role": "implementation"/, drop: /→ Dropped/, accept: /has no Completion section/, clean: src.recorded === undefined ? /would remove 0003: worktree/ : /would (remove|drop) .*thread / };
  const runs: Record<Command, RegExp> = { next: /0001\/B: running/, start: /not ready: running/, launch: /not ready: running/, drop: /is running/, accept: /is still running/, clean: /skip .*(still running|running thread)/ };
  const unread = /T3 (could not read|didn't answer|could not be read)/.test(said);
  const kept = command === "clean" && /^skip .*: T3's database (has it as the checkout of|can't rule out a) thread/m.test(said);
  assert.ok(on[command].test(said) || runs[command].test(said) || unread || kept, `${command}: unexpected answer: ${said}`);
  return { answer: runs[command].test(said) ? "runs" : on[command].test(said) ? (unread ? "goes on, unread" : "goes on") : unread ? "unread" : "kept", said };
}

async function row(name: string, make: (item: string, id: string) => State, signedIn: ((threads: MockThread[]) => object) | null): Promise<Answer[]> {
  const out: Answer[] = [];
  for (const command of COMMANDS) {
    const id = `thread-${++cell}`;
    const state = make(ITEM[command], id);
    w.prs[0]!.checks = state.pending === true ? "PENDING" : "SUCCESS";
    mkdirSync(join(w.root, ".braid"), { recursive: true });
    writeFileSync(join(w.root, ".braid", "reviews.json"), JSON.stringify(state.recorded === undefined ? [] : [{ id: ITEM[command], thread: id, at: new Date().toISOString(), role: "worker", ...(command === "clean" ? { folder: CHILD, branch: null } : {}) }]));
    const calls: string[] = [];
    // `start` and `launch` say what was unread once they went on, so there they may push.
    const pushes = state.threads.some((t) => t.readFails === true) && (command === "start" || command === "launch");
    git(w.root, "config", "remote.origin.pushurl", pushes ? w.remote : join(scratch, "no-such-remote"));
    const src = { ...w.opts, pushes, t3: runner(state.threads, calls), live: () => Promise.resolve({ threads: [] }), recorded: state.recorded, ...(signedIn === null ? { signIn: null } : signedIn([...state.threads])) };
    useStore(inStore(state.threads));
    const { answer } = await run(command, src);
    out.push(answer);
    if (signedIn !== null && command !== "clean" && !state.threads.some((t) => t.readFails === true)) {
      assert.deepEqual(calls, [], `${name}, ${command}: signed in, the t3 command line isn't called`);
    }
  }
  return out;
}

const R = "runs";
const G = "goes on";
/** State → what `main` answers for next, start, launch, drop, accept, clean. */
const MAIN: Readonly<Record<string, readonly Answer[]>> = {
  "child: running": [R, R, R, R, R, R],
  "top-level: running": [R, R, R, R, R, R],
  "child: waiting": [R, R, R, R, R, R],
  "top-level: waiting": [R, R, R, R, R, R],
  "child: completed, a background task pending": [R, R, R, R, R, R],
  "top-level: completed, a background task pending": [R, R, R, R, R, R],
  "child: completed, blocked on a thread wait": [R, R, R, R, R, R],
  "top-level: completed, blocked on a thread wait": [R, R, R, R, R, R],
  "child: settled, a background task pending": [R, R, R, R, R, R],
  "top-level: settled, a background task pending": [R, R, R, R, R, R],
  "child: a child of its child runs": [R, R, R, R, R, R],
  "top-level: a child of its child runs": [R, R, R, R, R, R],
  "child: watches a PR, checks pending": [R, R, R, R, R, R],
  "top-level: watches a PR, checks pending": [R, R, R, R, R, R],
  "child: watches a PR, checks finished": [R, R, R, R, R, R],
  "top-level: watches a PR, checks finished": [G, G, G, G, G, R],
  "child: finished": [G, G, G, G, G, G],
  "top-level: finished": [G, G, G, G, G, G],
  "child: archived": [G, G, G, G, G, G],
  "top-level: archived": [G, G, G, G, G, G],
  "child: not known to T3": [G, G, G, G, G, G],
  "child: running, its read refused": [G, G, G, G, G, G],
  "top-level: running, its read refused": [R, R, R, R, R, G],
  "child: finished, its read refused": [G, G, G, G, G, G],
  "child: in no list, its read refused": [G, G, G, G, G, G],
  "titled for another braid, in this item's checkout": [R, R, R, R, G, R],
  "titled for another braid, elsewhere": [G, G, G, G, G, G],
  "no thread": [G, G, G, G, G, G],
};

const U = "goes on, unread";
const REFUSED: Partial<Record<Command, Answer>> = { next: U, start: U, launch: U, drop: "unread", accept: "unread", clean: "unread" };
/**
 * The cells that differ from `main` on purpose: `main` took a thread T3 refused to show for one that doesn't run. A command now says it is unread;
 * `accept` and `drop` refuse as they do when T3 can't be read, and `clean` treats T3 as not read. `clean` also reads T3's database, by which a thread keeps
 * its folder whatever its state (0088/K).
 */
const ON_PURPOSE: Readonly<Record<string, Partial<Record<Command, Answer>>>> = {
  "child: running, its read refused": REFUSED,
  "child: in no list, its read refused": REFUSED,
  "child: finished, its read refused": REFUSED,
  // The database has the running thread in the merged item's worktree, so that stays though T3 refused to show it (0088/P, case 6 of the live check).
  "top-level: running, its read refused": { clean: "unread" },
  // An idle top-level thread that isn't archived keeps its folder: whoever comes back to it needs it (0088/K).
  "top-level: finished": { clean: "kept" },
  // The database lacks the recorded child too, so nothing shows that it stopped: the folder its record names stays (0088/K).
  "child: not known to T3": { clean: "kept" },
};
/** Signed in, the list says that this child has finished, so its refused read isn't needed. `clean` asks about its records by the command line both ways. */
const SIGNED: Readonly<Record<string, Partial<Record<Command, Answer>>>> = { "child: finished, its read refused": { next: G, start: G, launch: G, drop: G, accept: G } };

/** One test per state (each with its own time limit); `signedIn` gives what a command is handed for these threads, null the command line alone. */
export function stateTests(way: string, signedIn: ((threads: MockThread[]) => object) | null): void {
  for (const [name, make] of STATES) {
    test(`${way}: ${name}`, async (t) => {
      const got = await row(name, make, signedIn);
      t.diagnostic(`| ${name} | ${got.join(" | ")} |`);
      const want = COMMANDS.map((c, i) => (signedIn === null ? undefined : SIGNED[name]?.[c]) ?? ON_PURPOSE[name]?.[c] ?? MAIN[name]?.[i]);
      assert.deepEqual(Object.fromEntries(COMMANDS.map((c, i) => [c, got[i]])), Object.fromEntries(COMMANDS.map((c, i) => [c, want[i]])));
    });
  }
}

/** The signed-in way: every command reads the threads from the MCP mock. */
export const signedInTo = (mock: Awaited<ReturnType<typeof startT3Mock>>) => (threads: MockThread[]): object => {
  mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: w.root }], threads };
  const store = { read: async () => ({ token: MOCK_TOKEN, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), issuer: "x", mcpUrl: mock.url, clientId: "c" }) };
  return { signIn: async (signal: AbortSignal) => mcpClient(mock.url, () => MOCK_TOKEN, { timeoutMs: 15_000, signal }), threads: signedInThreads({ store, settings: () => ({ access: "auto", localOnly: true }) }) };
};
