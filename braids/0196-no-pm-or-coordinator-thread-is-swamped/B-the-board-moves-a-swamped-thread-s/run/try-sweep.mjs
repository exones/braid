// The sweep of 0196/B tried by hand: a scratch folder with a home of its own, a made-up T3 database and a fake T3 in place of the real one.
// No board is started and no real thread, queue, database or home folder is touched. Steps and what each shows: report.md, "Live check".
// From the repository root, after `npm run build`:  node <this file> new|refresh|start|queue|agent <scratch folder> [...]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

const [step, folder, ...rest] = process.argv.slice(2);
if (!["new", "refresh", "start", "queue", "agent"].includes(step) || folder === undefined) {
  throw new Error("usage: new <folder> [messages] | refresh <folder> | start <folder> | queue <folder> | agent <folder> <braid arguments>");
}
const dist = resolve("dist");
const dir = resolve(folder);
const [home, repo, path] = [join(dir, "home"), join(dir, "repo"), join(dir, "t3.sqlite")];
const store = join(home, ".braid");
const THREAD = "mcp:thread-00000001";
if (step === "new") {
  if (existsSync(dir)) {
    throw new Error(`${dir} exists: give a new folder`);
  }
  mkdirSync(home, { recursive: true });
  mkdirSync(repo);
  spawnSync("git", ["init", "-q", repo], { stdio: "inherit" });
} else if (!existsSync(path)) {
  throw new Error("run `new` first");
}

if (step === "agent") {
  // The real command as the thread's agent runs it, with every home variable in the scratch folder.
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, XDG_STATE_HOME: home, XDG_CACHE_HOME: home, T3CODE_THREAD_ID: THREAD };
  process.exit(spawnSync(process.execPath, [join(dist, "cli.js"), ...rest], { cwd: repo, env, stdio: "inherit" }).status ?? 1);
}

const db = new DatabaseSync(path);
const add = (run, message) => {
  const n = db.prepare("SELECT count(*) AS n FROM orchestration_v2_projection_runs").get().n + 1;
  const at = new Date().toISOString();
  db.prepare("INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?, 'queued', ?, ?)").run(run, THREAD, n, at, JSON.stringify({ userMessageId: `m-${run}`, queuePosition: n, explicitQueue: true, startedAt: null }));
  db.prepare("INSERT INTO orchestration_v2_projection_messages VALUES (?, ?, ?)").run(`m-${run}`, THREAD, JSON.stringify({ attachments: [], ...message }));
};
const load = (file) => import(pathToFileURL(join(dist, file)).href);
const { readT3Queue, readT3Runs } = await load("usage/t3queue.js");
const view = () => readT3Queue(path).threads ?? null;
const show = () => {
  const rows = view().get(THREAD)?.messages ?? [];
  console.log(`${rows.length} waiting${rows.map((m) => `\n  ${m.run} (${m.writer}): ${m.text.split("\n")[0].slice(0, 60)}`).join("")}`);
};
const setStatus = (run, status) => db.prepare("UPDATE orchestration_v2_projection_runs SET status = ?, payload_json = json_set(payload_json, '$.startedAt', ?) WHERE run_id = ?").run(status, status === "cancelled" ? null : new Date().toISOString(), run);

if (step === "new") {
  db.exec(`
    CREATE TABLE orchestration_v2_projection_runs (run_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, ordinal INTEGER NOT NULL, status TEXT NOT NULL, requested_at TEXT NOT NULL, payload_json TEXT NOT NULL);
    CREATE TABLE orchestration_v2_projection_messages (message_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, payload_json TEXT NOT NULL);
    CREATE INDEX orchestration_v2_projection_runs_recovery_idx ON orchestration_v2_projection_runs(status, thread_id) WHERE status IN ('queued', 'preparing', 'starting', 'running', 'waiting');`);
  add("yours", { createdBy: "user", text: "A message of the user's" });
  add("hold", { createdBy: "agent", text: "Hold from the user: a made-up one of the board's" });
  for (let i = 1; i <= Number(rest[0] ?? 30); i++) {
    add(`agent-${i}`, { createdBy: "agent", senderThreadId: "mcp:sender", text: i === 5 ? "Hold: an agent's own made-up hold" : `Made-up state ${i}` });
  }
  show();
} else if (step === "queue") {
  show();
} else if (step === "start") {
  // The agent takes the worklist message, as if it were at the front of the lane.
  const note = view().get(THREAD)?.messages.find((m) => m.run.startsWith("board-"));
  if (note !== undefined) {
    setStatus(note.run, "completed");
  }
  console.log(note === undefined ? "no worklist message waits" : `the agent took ${note.run}:\n${note.text}`);
} else {
  const { queueSweeper } = await load("board/sweep-queue.js");
  const { worklistStore } = await load("board/worklist.js");
  let cancels = 0;
  const client = {
    call: async () => null,
    callTool: async (name, a) => {
      if (name === "t3_thread_send") {
        const runId = `board-${Date.now()}`;
        add(runId, { createdBy: "agent", text: a.message });
        return { runId };
      }
      cancels += 1;
      setStatus(a.queuedRunId, "cancelled");
      return {};
    },
  };
  const good = {
    board: { braids: [{ id: "0001", lane: "Working", programme: null, pause: null }], programmes: [] },
    t3: { status: { state: "ok" }, threads: new Map(), states: new Map([[THREAD, "running"]]), coordinators: new Map(), idleCoordinators: new Map([["0001", { id: THREAD }]]) },
    sig: { requests: new Map(), open: [], waits: [] },
  };
  const sweeper = queueSweeper({ mcp: () => client, queue: view, runs: (ids) => readT3Runs(path, ids).runs ?? null, store: worklistStore({ home: store }), push: (_root, p) => console.log(`push: ${p.title}`) });
  await sweeper({ root: repo, good }, new Date(), (line) => console.log(`log: ${line}`));
  console.log(`${cancels} cancelled in this refresh`);
  show();
}
db.close();
