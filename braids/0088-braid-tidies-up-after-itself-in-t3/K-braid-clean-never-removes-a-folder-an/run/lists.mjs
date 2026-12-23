// Read-only (0088/K): the folders two dry runs of `braid clean` would remove, by name only, and which thread has each, by T3's database now.
// Usage: node lists.mjs <project main checkout> <T3 database> <before output> <after output>   (outputs of ../../G-…/run/dry-run.mjs)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const [project, store, ...outs] = process.argv.slice(2);
const norm = (p) => p.replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
const db = new DatabaseSync(store, { readOnly: true, timeout: 5000 });
const threads = db.prepare(`SELECT thread_id id, json_extract(payload_json, '$.worktreePath') folder, json_extract(payload_json, '$.lineage.parentThreadId') parent,
  json_extract(payload_json, '$.lineage.relationshipToParent') rel FROM orchestration_v2_projection_threads WHERE archived_at IS NULL AND deleted_at IS NULL`).all();
const byId = new Map(threads.map((t) => [t.id, t]));
const records = JSON.parse(readFileSync(join(project, ".braid", "reviews.json"), "utf8"));
const recorded = new Set(records.map((r) => r.thread));
const own = (t) => {
  for (let at = t; at !== undefined; at = at.rel === "subagent" ? byId.get(at.parent) : undefined) if (recorded.has(at.id)) return true;
  return false;
};
// A record whose folder was gone before the run also gets a `would remove` line; only folders that are worktrees now count.
const trees = new Set(execFileSync("git", ["-C", project, "worktree", "list", "--porcelain"], { encoding: "utf8" }).split("\n").filter((l) => l.startsWith("worktree ")).map((l) => norm(l.slice(9).trim())));
// A line about a record only names a folder that stays ("kept checkout"): not a removal.
const removed = (file) => new Map(readFileSync(file, "utf8").split("\n").filter((l) => l.startsWith("would remove ") && !l.includes("record only"))
  .map((l) => [/(?:checkout|worktree|folder) ([A-Za-z]:[\\/]\S+|\/\S+)/.exec(l)?.[1], /^would remove (\d{4}(?:\/[A-Z]+)?):/.exec(l)?.[1] ?? "unrecorded"]).filter(([f]) => f !== undefined).map(([f, item]) => [norm(f), item]).filter(([f]) => trees.has(f)));
const kept = new Map(readFileSync(outs[1], "utf8").split("\n").filter((l) => /^(keep|skip) .*T3's database/.test(l)).map((l) => [norm(/(?:checkout|worktree|folder) ([A-Za-z]:[\\/][^\s:]+|\/[^\s:]+)/.exec(l)?.[1] ?? "?"), true]));
const [before, after] = outs.map(removed);
const rows = [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => Number(after.has(a)) - Number(after.has(b)) || (before.get(a) ?? "").localeCompare(before.get(b) ?? "") || a.localeCompare(b));
const has = (f) => {
  const users = threads.filter((t) => t.folder !== null && (norm(t.folder) === f || norm(t.folder).startsWith(`${f}/`)));
  return kept.has(f) ? "**an open thread**" : users.length === 0 ? "none now" : users.every(own) ? "only recorded children" : "an open thread now";
};
console.log(`Before: ${before.size} folders would be removed. After: ${after.size}. Removed before and kept after: ${rows.filter((f) => !after.has(f)).length}.\n`);
console.log("| Folder | Item | Before | After | Thread that has it |\n|---|---|---|---|---|");
for (const f of rows) console.log(`| \`${basename(f)}\` | ${before.get(f) ?? after.get(f)} | ${before.has(f) ? "remove" : "keep"} | ${after.has(f) ? "remove" : "keep"} | ${has(f)} |`);
