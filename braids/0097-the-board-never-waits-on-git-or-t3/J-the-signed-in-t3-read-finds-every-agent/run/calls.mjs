// How many T3 calls a command's T3 read makes in a project of 800 threads, over the MCP mock and by a runner double (0097/J).
// Usage, from the checkout whose fixtures are used: node <this file> <name>=<checkout with dist/> ... ; a checkout without dist/t3/read.js (main) is
// measured by the command line only. No real T3: the mock listens on 127.0.0.1 and the runner is a function.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const at = (p) => import(pathToFileURL(resolve(p)).href);
const { startT3Mock, MOCK_TOKEN, listItem, detailOf } = await at("test/fixtures/t3-mcp-mock.ts");
const root = join(mkdtempSync(join(tmpdir(), "braid-calls-")), "proj");
mkdirSync(join(root, ".braid"), { recursive: true });
execFileSync("git", ["init", "-q", "-b", "main", root]);
const agents = join(root, "..", "wt");
const thread = (threadId, title, status, more = {}) => ({ threadId, title, status, projectId: "p1", updatedAt: `2026-12-23T10:00:00.${threadId.replace(/\D/g, "").padStart(3, "0").slice(-3)}Z`, settled: false, relationshipToParent: null, pendingBackgroundTasks: [], blockedOnThreadWait: false, ...more });
const sub = { relationshipToParent: "subagent" };
const threads = [
  ...Array.from({ length: 200 }, (_, i) => thread(`settled-${i}`, `💻 proj ${2000 + i} worker: x`, "completed", { settled: true })),
  ...Array.from({ length: 80 }, (_, i) => thread(`idle-${i}`, `💻 proj ${3000 + i} worker: x`, "completed")),
  ...Array.from({ length: 510 }, (_, i) => thread(`child-${i}`, "a child", "completed", sub)),
  ...Array.from({ length: 5 }, (_, i) => thread(`run-${i}`, `💻 proj ${4000 + i} worker: x`, "running")),
  thread("own", "💻 proj 0001/A worker: x", "running"),
  thread("coord", "🧠 proj 0001 coordinator: x", "running"),
  ...Array.from({ length: 3 }, (_, i) => thread(`live-child-${i}`, "a child", "running", sub)),
];
// Braid 0001 has 12 recorded children: 10 finished, 1 running, 1 archived since; other braids have 60.
const records = [...Array.from({ length: 10 }, (_, i) => `child-${i}`), "live-child-0", "gone"].map((t) => ({ id: "0001/A", thread: t, at: "2026-12-23T09:00:00Z" }));
records.push(...Array.from({ length: 60 }, (_, i) => ({ id: "0500/A", thread: `child-${100 + i}`, at: "2026-12-23T09:00:00Z" })));
const mock = await startT3Mock();
mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: root }], threads };
console.log(`${threads.length} threads (${threads.filter((t) => t.relationshipToParent === "subagent").length} subagents), 10 running; braid 0001 has 12 records, others 60\n`);
console.log("| Build | Read | Way | project list | thread list pages (rows) | thread reads or shows |\n| --- | --- | --- | --- | --- | --- |");
for (const arg of process.argv.slice(2)) {
  const [name, dir] = arg.split("=");
  const t3 = await at(join(dir, "dist/board/t3.js"));
  const { mcpClient } = await at(join(dir, "dist/t3mcp/client.js"));
  const signed = existsSync(join(dir, "dist/t3/read.js")) ? await at(join(dir, "dist/t3/read.js")) : null;
  for (const [read, only] of [["next, start, launch, drop", signed === null ? undefined : { braid: "0001" }], ["accept 0001/A", "0001/A"], ["status", undefined]]) {
    const options = { agents, reviews: records, ...(only === undefined ? {} : { only }) };
    if (signed !== null) {
      mock.requests.length = 0;
      const rows = [];
      const client = mcpClient(mock.url, () => MOCK_TOKEN);
      const counting = { call: client.call, callTool: async (n, a) => { const out = await client.callTool(n, a); if (n === "t3_thread_list") rows.push(out.threads.length); return out; } };
      await signed.readSignedIn(root, options, async () => counting, undefined, (why) => { throw new Error(why); });
      const count = (n) => mock.requests.filter((r) => r.params.name === n).length;
      console.log(`| ${name} | ${read} | signed in | ${count("t3_project_list")} | ${count("t3_thread_list")} (${rows.reduce((a, b) => a + b, 0)}) | ${count("t3_thread_read")} |`);
    }
    const calls = [];
    const run = async (_r, args) => {
      calls.push(args[1]);
      if (args[1] === "list") return { status: 0, stdout: JSON.stringify(threads.filter((t) => t.relationshipToParent !== "subagent").map(listItem)), stderr: "" };
      const t = threads.find((x) => x.threadId === args[2]);
      return t === undefined ? { status: 1, stdout: "", stderr: `Thread ${args[2]} is no longer available.` } : { status: 0, stdout: JSON.stringify({ thread: detailOf(t) }), stderr: "" };
    };
    // A fresh query string: the module remembers finished records between reads of one process, a command never does.
    const own = await import(`${pathToFileURL(resolve(join(dir, "dist/board/t3.js"))).href}?${name}${calls.length}${read}`);
    await own.readT3(root, { ...options, run, project: root });
    console.log(`| ${name} | ${read} | command line | - | ${calls.filter((c) => c === "list").length} (t3 pages it itself) | ${calls.filter((c) => c === "show").length} |`);
  }
}
await mock.close();
rmSync(join(root, ".."), { recursive: true, force: true });
