// 0088/H: the board's leftover line and low-disk warning. The board's read takes the last lines at once; a reading runs in the background at
// most every 5 minutes, and one that hangs is given up after its limit without holding the board, and holds back the next until it ends.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const B: any = await load("../dist/board/disk.js");

const GB = 1024 ** 3;
const settle = () => new Promise((r) => setTimeout(r, 5));
const drive = (free: number) => ({ name: "C:\\", folders: ["C:\\code"], free, size: 500 * GB });
const record = {
  at: "2026-12-22T11:00:00Z",
  homes: [],
  folders: [
    { path: "/w/a", item: "0001/B", why: "work in it", orphan: false, bytes: 2 * GB },
    { path: "/w/b", item: null, why: "no .git link", orphan: true },
    { path: "/w/c", item: "0002", why: "its item 0002 isn't finished (Working)", orphan: false, active: true, bytes: 9 * GB },
  ],
  storage: { project: { bytes: 3 * GB, unmeasured: 0 }, largest: [], machine: { bytes: 30 * GB, unmeasured: 2 }, nuget: { bytes: 7 * GB, unmeasured: 0 } },
};
const threshold = { bytes: 10 * GB, share: 0.05 };

test("the leftover line names the count, the size, the artifacts and NuGet totals; the warning names the low drive and braid clean --yes", () => {
  const lines = B.diskLines({ leftovers: record, drives: [drive(20 * GB)], threshold });
  assert.equal(lines.length, 2, "a checkout of work still going on is no leftover");
  assert.equal(lines[0], "Leftovers: braid clean kept 2 folders, at least 2.0 GB (1 not measured yet), at its last run; artifacts: this project 3.0 GB, all at least 30.0 GB (2 not measured yet); NuGet caches 7.0 GB. braid doctor lists them with why");
  assert.match(lines[1], /^drive C:\\ is low on space: 20.0 GB free of 500 GB, below 25.0 GB\. braid clean --yes removes what braid left behind/);
  assert.deepEqual(B.diskLines({ leftovers: { ...record, folders: [] }, drives: [drive(200 * GB)], threshold }), [], "nothing kept and room on the disk: no line");
  const lowOnly = B.diskLines({ leftovers: { ...record, folders: [] }, drives: [drive(5 * GB)], threshold });
  assert.match(lowOnly[0], /braid doctor lists what stays\. artifacts: this project 3\.0 GB/, "with no leftover line the warning carries the totals");
  assert.deepEqual(B.diskLines({ leftovers: null, drives: [{ name: "D:\\", folders: [], failed: "no answer" }], threshold }), []);
});

test("the board's read never waits: the first read has no lines, the next has them, and a reading starts at most every 5 minutes", async () => {
  let t = 0;
  let reads = 0;
  const watch = B.diskWatch("/r", { now: () => t, read: async () => (reads++, { leftovers: record, drives: [drive(20 * GB)], threshold }) });
  assert.deepEqual(watch(), []);
  await settle();
  assert.equal(watch().length, 2);
  t = 4 * 60_000;
  watch();
  assert.equal(reads, 1);
  t = 5 * 60_000;
  watch();
  assert.equal(reads, 2);
});

test("a reading that hangs: the board still answers at once with its last lines, gives up after the limit, and starts no second reading meanwhile", async () => {
  let t = 0;
  let reads = 0;
  let hang = false;
  let release: (() => void) | undefined;
  const watch = B.diskWatch("/r", {
    now: () => t,
    limitMs: 20,
    read: () => {
      reads++;
      if (!hang) {
        return Promise.resolve({ leftovers: record, drives: [], threshold });
      }
      return new Promise((resolve) => (release = () => resolve({ leftovers: null, drives: [], threshold })));
    },
  });
  watch();
  await settle();
  const before = watch();
  assert.equal(before.length, 1);
  hang = true;
  t = 10 * 60_000;
  const began = Date.now();
  assert.deepEqual(watch(), before, "the read path answers at once with the last lines");
  assert.ok(Date.now() - began < 50);
  await new Promise((r) => setTimeout(r, 40));
  t = 20 * 60_000;
  assert.deepEqual(watch(), before, "past the limit the board keeps its lines");
  assert.equal(reads, 2, "the hung reading holds back the next");
  release?.();
  await settle();
  t = 30 * 60_000;
  watch();
  assert.equal(reads, 3);
});

test("a malformed leftovers.json that is valid JSON, or a reading that can't be shown, never becomes an unhandled rejection", async () => {
  const R: any = await load("../dist/braids/leftover-record.js");
  const file = join(mkdtempSync(join(tmpdir(), "braid-disk-")), "leftovers.json");
  after(() => rmSync(dirname(file), { recursive: true, force: true }));
  const read = async (r: unknown) => (writeFileSync(file, JSON.stringify(r)), R.readLeftoversAsync(file));
  assert.notEqual(await read(record), null);
  for (const bad of [null, [], { ...record, folders: [null] }, { ...record, folders: [{ path: 1 }] }, { ...record, homes: [3] }, { ...record, storage: {} }, { ...record, storage: null }]) {
    assert.equal(await read(bad), null, JSON.stringify(bad));
  }
  const rejected: unknown[] = [];
  const note = (e: unknown) => rejected.push(e);
  process.on("unhandledRejection", note);
  const watch = B.diskWatch("/r", { read: async () => ({ leftovers: { ...record, folders: [null] }, drives: [], threshold }) });
  watch();
  await settle();
  await settle();
  process.off("unhandledRejection", note);
  assert.deepEqual(rejected, []);
  assert.deepEqual(watch(), []);
});
