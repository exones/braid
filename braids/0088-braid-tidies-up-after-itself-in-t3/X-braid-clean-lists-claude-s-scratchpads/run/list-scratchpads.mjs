// The read-only listing of 0088/X on a real computer: counts, sizes and times only. Run from the repository's root after `npm run build`:
//   node <this file> <main checkout> <an empty scratch folder for the sizes>
// It is a dry run of `cleanScratchpads` alone, with sizes kept in the scratch folder, so nothing real is written. Its threads come from one query
// by project instead of `readStoredThreads`, which reads all of T3's threads; "goes on" is only a run of the thread's own that isn't over.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [main, home] = process.argv.slice(2).map((p) => resolve(p));
const load = (p) => import(pathToFileURL(resolve("dist", p)).href);
const { claudeTemp, chatFolders, cleanScratchpads, SCRATCHPAD_PATH } = await load("braids/scratchpads.js");
const { helperChats, helperOf } = await load("t3/chats.js");
const { readT3Store, t3StorePath } = await load("t3/store.js");
const { citations } = await load("braids/citations.js");
const { readSizes } = await load("braids/sizes.js");
const { normPath } = await load("braids/worktrees.js");
const { DatabaseSync } = await import("node:sqlite");

const THREADS = "SELECT thread_id AS id, json_extract(payload_json, '$.title') AS title, json_extract(payload_json, '$.lineage.parentThreadId') AS parent, json_extract(payload_json, '$.lineage.relationshipToParent') AS rel FROM orchestration_v2_projection_threads WHERE project_id = ?";
const PROJECT = "SELECT project_id AS id FROM projection_projects WHERE workspace_root = ?";
const RUNNING = "SELECT 1 AS yes FROM orchestration_v2_projection_runs WHERE thread_id = ? AND status NOT IN ('completed', 'interrupted', 'failed', 'cancelled') LIMIT 1";
const db = new DatabaseSync(t3StorePath(), { readOnly: true, timeout: 500 });
for (const sql of [THREADS, PROJECT, RUNNING]) {
  const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail);
  if (plan.some((p) => !p.startsWith("SEARCH"))) throw new Error(`not indexed: ${plan.join("; ")}`);
}
db.close();
mkdirSync(home, { recursive: true });
const began = performance.now();
const took = {};
const step = (name, body) => { const t = performance.now(); try { return body(); } finally { took[name] = Math.round(performance.now() - t) / 1000; } };
const temp = claudeTemp();
const ask = (sql, value) => { const r = readT3Store(t3StorePath(), {}, (select) => select(sql, value)); if ("unavailable" in r) throw new Error(r.unavailable); return r.value; };
let helpers = new Map();
const result = cleanScratchpads({
  home, temp, yes: false, now: Date.now(),
  helpers: () => (helpers = step("database", () => {
    const threads = [...new Set([main, main.replaceAll("\\", "/")])].flatMap((root) => ask(PROJECT, root)).flatMap((p) => ask(THREADS, p.id));
    const own = threads.flatMap((t) => helperOf({ id: t.id, title: t.title ?? "", parent: t.rel === "subagent" ? t.parent : null, project: main }, main, (p) => p) ?? []);
    console.log(`threads of the project ${threads.length}, helpers ${own.length}`);
    const chats = helperChats(own);
    if ("why" in chats) throw new Error("the database can't tell");
    return chats;
  })),
  goesOn: (thread) => (ask(RUNNING, thread).length > 0 ? "running" : null),
  again: () => { throw new Error("a dry run removes nothing"); },
  fetch: () => { throw new Error("a dry run fetches nothing"); },
  record: () => { throw new Error("a dry run records nothing"); },
  cited: (numbers) => step("citations", () => citations(process.cwd(), "", numbers, SCRATCHPAD_PATH)),
  budgetMs: { check: 30_000, sizes: 30_000, remove: 0 },
});
took.all = Math.round(performance.now() - began) / 1000;
const sizes = readSizes(home);
const found = chatFolders(temp.dir);
const kinds = {};
for (const c of found.chats) {
  const h = helpers.get(c.chat);
  const kind = h === undefined ? "other chats" : typeof h.ended !== "number" ? "helpers, end not known" : h.ended <= Date.now() - 7 * 86_400_000 ? "helpers ended 7 days ago or more" : "helpers ended later";
  const k = (kinds[kind] ??= { folders: 0, gb: 0, empty: 0, notMeasured: 0 });
  const s = sizes.get(normPath(c.path));
  k.folders += 1;
  if (s === undefined) k.notMeasured += 1;
  else { k.gb += s.bytes / 1024 ** 3; k.empty += s.bytes === 0 ? 1 : 0; }
}
for (const k of Object.values(kinds)) k.gb = Math.round(k.gb * 100) / 100;
console.table(kinds);
const lines = {};
for (const l of result.lines) {
  const what = /^would remove/.test(l) ? "would remove" : /git repository/.test(l) ? "kept: git" : /texts name/.test(l) ? "kept: cited" : /read whole/.test(l) ? "kept: unreadable" : /^may remove/.test(l) ? "not looked through yet" : /^\d+ older/.test(l) ? "the line that counts those" : "other";
  const size = /, ([\d.]+) (B|KB|MB|GB)\)/.exec(l);
  const e = (lines[what] ??= { lines: 0, gb: 0 });
  e.lines += 1;
  e.gb += size === null ? 0 : (Number(size[1]) * 1024 ** ["B", "KB", "MB", "GB"].indexOf(size[2])) / 1024 ** 3;
}
for (const e of Object.values(lines)) e.gb = Math.round(e.gb * 1000) / 1000;
console.table(lines);
console.log(`other things in Claude's folder: ${found.others}; listed lines of 100 MB or more: ${result.section.split("\n").filter((l) => /^ {2}[\d.]+ [KMG]?B {2}/.test(l)).length}`);
console.log("seconds", JSON.stringify(took));
