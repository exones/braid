// 0183/C proof: two boards on two clones of one test repository (the test fixture's, in a temp folder; never the user's).
// Board A snoozes a question through its action; board B reads it after its own fetch; B brings it back; A reads that.
// Fake gh and T3 (T3 counts the messages sent). Prints each reading as JSON lines. Usage: node two-boards.mjs <repo>
import { pathToFileURL } from "node:url";
const repo = process.argv[2].replace(/\\/g, "/");
const imp = (p) => import(pathToFileURL(`${repo}/${p}`).href);
const fx = await imp("test/support/done-fixtures.ts");
const Rec = await imp("dist/braids/requests.js");
const Board = await imp("dist/commands/board.js");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (step, value) => console.log(JSON.stringify({ s: ((Date.now() - t0) / 1000).toFixed(1), step, ...value }));

const w = fx.world();
const q = Rec.openRequest(w.root, { id: "0001", kind: "question", text: "Which index first?", at: new Date().toISOString(), thread: "22222222-aaaa-4bbb-8ccc-333333333333" });
fx.git(w.worker, "fetch", "-q", "origin", "+refs/heads/braid-requests:refs/remotes/origin/braid-requests");
const sends = [];
const t3 = (board) => async (_root, args) => {
  if (args[0] === "thread" && args[1] === "send") {
    sends.push({ board, thread: args[2], text: args[3] });
  }
  return { status: 0, stdout: "[]", stderr: "" };
};
const gh = async () => ({ status: 0, stdout: "[]", stderr: "" });
const a = await Board.startBoard(w.root, undefined, gh, t3("A"), 2000);
const b = await Board.startBoard(w.worker, undefined, gh, t3("B"), 2000);
const read = async (board) => {
  const all = await fetch(`${board.url}api/all?fresh=1`).then((r) => r.json());
  let qq;
  const walk = (x) => {
    if (qq !== undefined || x === null || typeof x !== "object") return;
    if (x.code === q.code && "snoozed" in x && "handle" in x) { qq = x; return; }
    for (const v of Array.isArray(x) ? x : Object.values(x)) walk(v);
  };
  walk(all);
  if (qq === undefined) return { listed: false };
  return { listed: true, snoozed: qq.snoozed, project: qq.project };
};
const act = (board, body) => fetch(`${board.url}api/action/snooze`, { method: "POST", headers: { "content-type": "application/json", "x-braid-token": board.token, "x-braid-request": "1" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
const until = new Date(Date.now() + 3 * 86_400_000).toISOString();
const waitFor = async (board, pred, name) => {
  for (let i = 0; i < 90; i += 1) {
    const r = await read(board);
    if (pred(r)) return log(name, r);
    await sleep(1000);
  }
  log(`${name} TIMED OUT`, await read(board));
};
try {
  await waitFor(a, (r) => r.listed, "A before");
  await waitFor(b, (r) => r.listed, "B before");
  const project = (await read(a)).project;
  log("A snoozes", await act(a, { project, handle: q.handle, until }));
  await waitFor(a, (r) => r.snoozed != null, "A reads");
  await waitFor(b, (r) => r.snoozed != null, "B reads after its fetch");
  await sleep(8000);
  log("messages after both read it", { sends: sends.map((x) => [x.board, x.thread.slice(0, 8), x.text.slice(0, 60)]) });
  log("B brings back", await act(b, { project, handle: q.handle, lift: true }));
  await waitFor(b, (r) => r.listed && r.snoozed == null, "B reads");
  await waitFor(a, (r) => r.listed && r.snoozed == null, "A reads after its fetch");
  await sleep(5000);
  log("messages at the end", { count: sends.length, boards: sends.map((x) => x.board) });
} finally {
  await a.close();
  await b.close();
}
process.exit(0);
