// Read-only, counts only (0088/K): which folders two dry runs of `braid clean` would remove, and which of them a T3 thread still has, by a query
// of its own on T3's database, not braid's reader. Also where T3's threads without a folder are. Prints no path, id or project name.
// Usage: node compare.mjs <project main checkout> <T3 database> <before output> <after output>   (outputs of ../../G-…/run/dry-run.mjs)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const [project, store, ...outs] = process.argv.slice(2);
const P = "orchestration_v2_projection_";
const norm = (p) => p.replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
const db = new DatabaseSync(store, { readOnly: true, timeout: 5000 });
const threads = db.prepare(`SELECT t.thread_id id, json_extract(t.payload_json, '$.worktreePath') folder, json_extract(t.payload_json, '$.lineage.parentThreadId') parent,
  json_extract(t.payload_json, '$.lineage.relationshipToParent') rel, t.project_id project,
  (SELECT count(*) FROM ${P}runs r WHERE r.thread_id = t.thread_id AND r.status IN ('queued', 'preparing', 'starting', 'running', 'waiting')) live
  FROM ${P}threads t WHERE t.archived_at IS NULL AND t.deleted_at IS NULL`).all();
const byId = new Map(threads.map((t) => [t.id, t]));
const records = (root) => (existsSync(join(root, ".braid", "reviews.json")) ? JSON.parse(readFileSync(join(root, ".braid", "reviews.json"), "utf8")) : []);
const recorded = new Set(records(project).map((r) => r.thread));
const own = (t) => {
  for (let at = t; at !== undefined; at = at.rel === "subagent" ? byId.get(at.parent) : undefined) {
    if (recorded.has(at.id)) return true;
  }
  return false;
};
const removed = (file) => readFileSync(file, "utf8").split("\n").filter((l) => l.startsWith("would remove "))
  .map((l) => /(?:checkout|worktree|folder) ([A-Za-z]:[\\/]\S+|\/\S+)/.exec(l)?.[1] ?? /^would remove ([A-Za-z]:[\\/]\S+|\/\S+)/.exec(l)?.[1]).filter((f) => f !== undefined).map(norm);
const [before, after] = outs.map(removed);
for (const [name, folders] of [["before", before], ["after", after]]) {
  const users = folders.map((f) => threads.filter((t) => t.folder !== null && (norm(t.folder) === f || norm(t.folder).startsWith(`${f}/`))));
  console.log(`${name}: ${folders.length} folders would be removed; ${users.filter((u) => u.some((t) => !own(t))).length} of them a thread has that no record of the project covers; ${users.filter((u) => u.length > 0 && u.every(own)).length} only recorded children and their subagents have; ${users.filter((u) => u.length === 0).length} no thread has; ${users.filter((u) => u.some((t) => t.live > 0)).length} a thread with a live run has`);
}
console.log(`would be removed before, not after: ${before.filter((f) => !after.includes(f)).length}; after, not before: ${after.filter((f) => !before.includes(f)).length}`);

const roots = new Map(db.prepare("SELECT project_id id, workspace_root root FROM projection_projects").all().map((p) => [p.id, p.root]));
const cwds = Map.groupBy(db.prepare(`SELECT thread_id id, json_extract(payload_json, '$.cwd') cwd FROM ${P}provider_sessions`).all(), (s) => s.id);
const none = threads.filter((t) => t.folder === null);
const kinds = Map.groupBy(none, (t) => {
  const ran = cwds.get(t.id);
  const root = norm(roots.get(t.project) ?? "?");
  if (ran !== undefined) return ran.every((s) => norm(s.cwd) === root) ? "every session ran in the project's main folder" : "a session ran in another folder";
  const runs = db.prepare(`SELECT status, json_extract(payload_json, '$.workspacePreparation.type') prepares FROM ${P}runs WHERE thread_id = ?`).all(t.id);
  return runs.some((r) => r.prepares === "worktree") ? "no session: its run ended before T3 made the checkout" : `no session, ${runs.length === 0 ? "no run" : "a run"}: ${t.parent === null ? "no parent" : byId.get(t.parent)?.folder == null ? "its parent has no folder either" : "its parent has a folder"}`;
});
console.log(`threads neither archived nor deleted: ${threads.length}; without a folder: ${none.length}`);
for (const [k, list] of kinds) console.log(`  ${list.length}: ${k}`);
let children = 0;
let bare = 0;
let lacking = 0;
for (const root of roots.values()) {
  for (const r of records(root).filter((x) => (x.role ?? "review") === "review" || x.role === "worker")) {
    children += 1;
    const t = byId.get(r.thread);
    bare += t !== undefined && t.folder === null ? 1 : 0;
    lacking += db.prepare(`SELECT 1 FROM ${P}threads WHERE thread_id = ?`).get(r.thread) === undefined ? 1 : 0;
  }
}
console.log(`recorded worker and reviewer children, all projects: ${children}; without a folder in the database: ${bare}; not in the database: ${lacking}`);
