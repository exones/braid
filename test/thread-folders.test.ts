import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t3Store, type StoredThread } from "./support/t3-store.ts";

// 0088/K: which T3 thread has a folder (src/t3/thread-folders.ts), on synthetic databases. When it can't be told, the folder is kept.

/* eslint-disable @typescript-eslint/no-explicit-any */
const M: any = await import(pathToFileURL(fileURLToPath(new URL("../dist/t3/thread-folders.js", import.meta.url))).href);
const root = join(import.meta.dirname, "no-such", "project");
const F = join(root, "..", "t3-one");
const held = (threads: StoredThread[], own: [string, string | null][] = [], folder = F): string | null => M.folderHeld(M.readStoredThreads([], t3Store(threads, { p1: root })), folder, new Map(own));
const coord: StoredThread = { id: "coord", folder: join(root, "..", "t3-coord") };
const kid = (over: Partial<StoredThread> = {}): StoredThread => ({ id: "kid", folder: F, parent: "coord", ...over });
const KID: [string, string | null][] = [["kid", F]];

test("a folder is compared as clean compares it: slashes, a trailing one, case on Windows, and a thread in a folder inside it; a longer name is another folder", () => {
  for (const folder of [F, F.replaceAll("\\", "/"), `${F}/`, join(F, "packages", "web"), ...(process.platform === "win32" ? [F.toUpperCase()] : [])]) {
    assert.match(held([{ id: "x", folder }]) ?? "", /has it as the checkout of thread x$/, folder);
  }
  assert.equal(held([{ id: "x", folder: `${F}-2` }]), null);
  assert.equal(held([{ id: "x", folder: join(F, "..") }]), null, "a thread in the folder above isn't in it");
});

test("a thread with no folder: in its sessions' folder, its parent's or the project's; unknown while T3 prepares a checkout, or when nothing says", () => {
  assert.equal(held([{ id: "x" }]), null, "the project's own folder");
  assert.match(held([{ id: "x" }], [], root) ?? "", /thread x$/);
  assert.match(held([{ id: "x", cwds: [root, F] }]) ?? "", /thread x$/, "a session ran in it");
  assert.equal(held([{ id: "x", cwds: [root] }]), null);
  assert.match(held([{ id: "top", folder: F, archived: true }, { id: "x", parent: "top" }]) ?? "", /thread x$/, "a provider's subagent works where its parent does");
  const unknown = /can't rule out a thread in it \(it names no folder for thread x\)/;
  assert.match(held([{ id: "x", run: "preparing", prepares: "worktree" }]) ?? "", unknown);
  // A new checkout can't be a folder that was there before T3 was asked for it; an existing one can.
  const here = mkdtempSync(join(tmpdir(), "braid-folders-"));
  try {
    const at = (ms: number) => new Date(statSync(here).birthtimeMs + ms).toISOString();
    const making = { id: "x", run: "preparing", prepares: "worktree" };
    assert.equal(held([{ ...making, requested: at(60_000) }], [], here), null);
    assert.match(held([{ ...making, requested: at(-60_000) }], [], here) ?? "", unknown);
    assert.match(held([{ ...making, requested: "?" }], [], here) ?? "", unknown);
    assert.match(held([{ ...making, prepares: "existing_worktree", requested: at(60_000) }], [], here) ?? "", unknown);
    assert.match(held([coord, kid({ ...making, folder: null, requested: at(60_000) })], [["x", here]], here) ?? "", unknown, "the item's own");
    assert.match(held([{ ...making, requested: at(60_000), cwds: [""] }], [], here) ?? "", unknown, "an earlier session ran nobody knows where");
  } finally {
    rmSync(here, { recursive: true, force: true });
  }
  assert.equal(held([{ id: "x", run: "failed", prepares: "worktree" }]), null, "the checkout was never made");
  assert.match(held([{ id: "x", parent: "never-heard-of" }]) ?? "", unknown);
  assert.match(held([{ id: "x", project: "never-heard-of" }]) ?? "", unknown);
  // A finished item's own thread, or a subagent of one, with no folder may be in any folder of the item.
  assert.match(held([coord, kid({ id: "x", folder: null, cwds: [root] })], [["x", F]]) ?? "", unknown);
  assert.match(held([coord, kid(), { id: "x", parent: "kid", cwds: [root] }], KID) ?? "", unknown);
});

test("a recorded child and its subagents don't keep the item's folder once stopped; a top-level thread, a fork and one T3's database lacks do", () => {
  assert.equal(held([coord, kid(), { id: "native", folder: F, parent: "kid" }], KID), null);
  assert.equal(held([coord, kid({ archived: true })], KID), null);
  // A live run counts though the thread is archived or deleted.
  for (const gone of [{ archived: true }, { deleted: true }]) {
    assert.match(held([coord, kid(), { id: "sub", folder: F, parent: "kid", run: "running", ...gone }], KID) ?? "", /thread kid goes on \(its subagent sub: its run is running\)/);
    assert.match(M.childGoesOn(M.readStoredThreads([], t3Store([coord, kid({ run: "running", ...gone })])), "kid") ?? "", /its run is running/);
    assert.equal(M.childGoesOn(M.readStoredThreads([], t3Store([coord, kid(gone)])), "kid"), null);
  }
  assert.match(held([coord, kid()]) ?? "", /thread kid$/, "not recorded for this item");
  assert.match(held([{ id: "kid", folder: F }], KID) ?? "", /thread kid$/);
  assert.match(held([coord, kid({ rel: "fork" })], KID) ?? "", /thread kid$/);
  assert.match(held([coord, kid(), { id: "f", folder: F, parent: "kid", rel: "fork" }], KID) ?? "", /thread f$/);
  assert.match(held([coord], KID) ?? "", /it has no thread kid, which is recorded for the item/);
  assert.equal(held([coord], [["kid", join(root, "..", "t3-two")]]), null, "its record names another folder");
  assert.match(held([coord], [["kid", null]]) ?? "", /it has no thread kid/);
});

const GOING: [string, Partial<StoredThread>, RegExp][] = [
  ...["queued", "preparing", "starting", "running", "waiting", "a-new-status"].map((run): [string, Partial<StoredThread>, RegExp] => [`a ${run} run`, { run }, new RegExp(`its run is ${run}`)]),
  ["a pending background task", { tasks: [{ taskId: "t" }] }, /pending background task/],
  ["an unfinished command", { item: ["command_execution", "running"] }, /a command is running/],
  ["an unfinished tool call", { item: ["dynamic_tool", "waiting"] }, /a tool call is waiting/],
  ["a live subagent of its provider", { item: ["subagent", "running"] }, /a subagent is running/],
  ["a subagent's result on its way", { owed: "pending" }, /result is on its way/],
  ["an open question", { request: "pending" }, /waits for an answer/],
];
for (const [name, over, why] of GOING) {
  test(`a recorded child, or a subagent of it in another folder, with ${name} hasn't stopped`, () => {
    assert.match(held([coord, kid(over)], KID) ?? "", why);
    assert.match(held([coord, kid(), { id: "deep", folder: join(root, "..", "t3-deep"), parent: "kid", ...over }], KID) ?? "", why);
    const stored = M.readStoredThreads([], t3Store([coord, kid(over)]));
    assert.match(M.childGoesOn(stored, "kid"), why);
    assert.equal(M.childGoesOn(stored, "coord") === null, false, "its parent has a subagent that goes on");
  });
}

test("a recorded child with a scheduled wake-up hasn't stopped, a webhook's without a next run too; a disabled task, and a one-off that ran, wake nobody", () => {
  const next = "2026-12-24T10:00:00.000Z";
  const woken = kid({ scheduled: [1, next] });
  assert.match(held([coord, woken], KID) ?? "", /thread kid goes on \(it has a scheduled wake-up\)/);
  assert.match(held([coord, kid(), { id: "sub", folder: F, parent: "kid", scheduled: [1, next] }], KID) ?? "", /its subagent sub: it has a scheduled wake-up/);
  assert.equal(held([coord, kid({ scheduled: [0, next] })], KID), null);
  assert.equal(held([coord, kid({ scheduled: [1, null] })], KID), null);
  for (const type of ["webhook", "interval", "fixed_time"]) {
    assert.match(held([coord, kid({ scheduled: [1, null, type] })], KID) ?? "", /it has a scheduled wake-up/, type);
    assert.equal(held([coord, kid({ scheduled: [0, null, type] })], KID), null, type);
  }
});

test("a database that is missing, locked, cut off or laid out in another way keeps the folder and says why", () => {
  const says = (file: string, listed: string[] = []): string => M.folderHeld(M.readStoredThreads(listed, file), F) ?? "";
  const change = (sql: string): string => {
    const file = t3Store([{ id: "x" }]);
    const db = new DatabaseSync(file);
    db.exec(sql);
    db.close();
    return file;
  };
  const P = "orchestration_v2_projection_";
  assert.equal(says(t3Store([{ id: "x" }]), ["x"]), "", "the control");
  assert.match(says(join(root, "none.sqlite")), /can't rule out a thread in it \(there is no T3 database/);
  assert.match(says(change(`ALTER TABLE ${P}runs RENAME TO runs_v3`)), /has no table orchestration_v2_projection_runs/);
  assert.match(says(change("DROP TABLE scheduled_tasks")), /has no table scheduled_tasks/);
  assert.match(says(change("ALTER TABLE scheduled_tasks RENAME COLUMN next_run_at TO next_at")), /has no column next_run_at/);
  assert.match(says(change("ALTER TABLE scheduled_tasks DROP COLUMN schedule_json")), /has no column schedule_json/);
  assert.match(says(change(`ALTER TABLE ${P}threads RENAME COLUMN archived_at TO archived`)), /has no column archived_at/);
  assert.match(says(change(`UPDATE ${P}threads SET payload_json = '{"lineage":{},"checkout":"x"}'`)), /in another way than braid knows/);
  assert.match(says(change(`UPDATE ${P}threads SET payload_json = '{"worktreePa'`)), /can't be read/);
  assert.match(says(t3Store([{ id: "x" }]), ["x", "y"]), /doesn't have thread y, which T3 lists/);
  const cut = t3Store(Array.from({ length: 200 }, (_, i) => ({ id: `x${i}` })));
  truncateSync(cut, Math.floor(readFileSync(cut).length / 2));
  assert.match(says(cut), /can't be read/);
  const text = join(cut, "..", "text.sqlite");
  writeFileSync(text, "not a database, but long enough to look at".repeat(20));
  assert.match(says(text), /can't be read/);
  const locked = t3Store([{ id: "x" }]);
  const db = new DatabaseSync(locked);
  db.exec("BEGIN EXCLUSIVE");
  try {
    assert.match(says(locked), /can't be read \(.*locked/);
  } finally {
    db.exec("ROLLBACK");
    db.close();
  }
});
