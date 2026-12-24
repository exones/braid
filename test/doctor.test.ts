// 0088/H: `braid doctor` lists what the last whole-project `braid clean --yes` kept (path, item, why, size) with their total, the free space of
// the drives holding the checkout and the worktree folders, and warns below the threshold (BRAID.md `disk-low:`, else the larger of 10 GB and
// 5 %). Read-only. Scratch repositories, a scratch ~/.braid and a faked free-space reading.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, repo, scratch, src } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const D: any = await load("../../dist/commands/doctor.js");
const K: any = await load("../../dist/braids/disk.js");
const R: any = await load("../../dist/braids/leftover-record.js");
const F: any = await load("../../dist/board/ghfailure.js");

const GB = 1024 ** 3;
const NOW = new Date("2026-12-22T12:00:00Z");
/** Every folder is on one drive of `size` bytes with `free` free. */
const fakeFree = (free: number, size = 500 * GB) => async () => ({ dev: 1, free, size });

function braidHome(): string {
  const h = mkdtempSync(join(scratch, "home-"));
  mkdirSync(join(h, "artifacts", "proj", "0001"), { recursive: true });
  writeFileSync(join(h, "artifacts", "proj", "0001", "big.bin"), Buffer.alloc(4096));
  mkdirSync(join(h, "nuget", "packages"), { recursive: true });
  writeFileSync(join(h, "nuget", "packages", "a.nupkg"), Buffer.alloc(2048));
  return h;
}

/** A project whose last `braid clean --yes` kept one orphan folder (no `.git` link, so braid can't tell what it holds). */
async function withLeftover() {
  const r = repo();
  const orphan = join(r.wt, "proj", "stray");
  mkdirSync(orphan, { recursive: true });
  writeFileSync(join(orphan, "work.txt"), "unsaved work");
  const h = braidHome();
  await cleanCommand(r.root, ["--yes"], { ...src(), home: h, live: async () => ({ threads: [] }) } as object, r.env);
  return { ...r, orphan, h };
}

test("clean --yes records the folder it kept; doctor lists it with why, size and total, and the drive above the threshold", async () => {
  const w = await withLeftover();
  const rec = R.readLeftovers(w.root);
  const same = (a: string) => a.replace(/\\/g, "/").toLowerCase() === w.orphan.replace(/\\/g, "/").toLowerCase();
  const kept = rec.folders.find((f: any) => same(f.path));
  assert.ok(kept !== undefined, JSON.stringify(rec.folders));
  assert.equal(kept.orphan, true);
  assert.match(kept.why, /no \.git link/);
  const out = await D.doctorCommand(w.root, [], { home: w.h, env: w.env, free: fakeFree(200 * GB), now: () => NOW });
  assert.match(out, /leftovers: 1 folder kept, 12 B \(as braid clean --yes left them/);
  assert.ok(out.includes(`${kept.path}  orphan  12 B  not a worktree git lists`), out);
  assert.match(out, /disk .*: 200 GB free of 500 GB\n/);
  assert.doesNotMatch(out, /warning:/);
  assert.match(out, /artifacts: this project 4\.0 KB \(largest: 0001 4\.0 KB\); all of ~\/\.braid\/artifacts 4\.0 KB/);
  assert.match(out, /NuGet caches \(~\/\.braid\/nuget\): 2\.0 KB, shown only, never pruned/);
  assert.match(out, /Nothing was removed/);
});

test("below the default threshold (the larger of 10 GB and 5 %) doctor warns, naming the drive and braid clean --yes", async () => {
  const w = await withLeftover();
  // 5 % of 500 GB is 25 GB, above 10 GB: 20 GB free is low.
  const out = await D.doctorCommand(w.root, [], { home: w.h, env: w.env, free: fakeFree(20 * GB), now: () => NOW });
  assert.match(out, /LOW \(below 25\.0 GB\)/);
  assert.match(out, /warning: drive .* is low on space: 20\.0 GB free of 500 GB, below 25\.0 GB\. braid clean --yes removes/);
  // On a small drive 10 GB is the larger: 12 GB free of 100 GB is fine.
  const small = await D.doctorCommand(w.root, [], { home: w.h, env: w.env, free: fakeFree(12 * GB, 100 * GB), now: () => NOW });
  assert.doesNotMatch(small, /warning:/);
});

test("BRAID.md disk-low replaces the default; a value that doesn't parse is named and the default applies", async () => {
  const w = await withLeftover();
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\nci: none\ndisk-low: 250 GB\n---\n");
  const out = await D.doctorCommand(w.root, [], { home: w.h, env: w.env, free: fakeFree(200 * GB), now: () => NOW });
  assert.match(out, /LOW \(below 250 GB\)/);
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\nci: none\ndisk-low: lots\n---\n");
  const bad = await D.doctorCommand(w.root, [], { home: w.h, env: w.env, free: fakeFree(200 * GB), now: () => NOW });
  assert.match(bad, /warning: BRAID\.md disk-low: "lots" is not an amount/);
  assert.deepEqual(K.parseThreshold("8%"), { share: 0.08 });
  assert.deepEqual(K.parseThreshold("500 MB"), { bytes: 500 * 1024 ** 2 });
});

test("--json gives the same facts; with no record doctor says how to get one; --clean takes the dry run's report", async () => {
  const r = repo();
  const h = braidHome();
  const none = await D.doctorCommand(r.root, [], { home: h, env: r.env, free: fakeFree(200 * GB), now: () => NOW });
  assert.match(none, /leftovers: no braid clean --yes recorded yet: braid doctor --clean/);
  const report = {
    at: NOW.toISOString(),
    folders: [
      { path: join(r.wt, "x"), item: "0001/B", why: "work in it", orphan: false, bytes: 3 * GB },
      { path: join(r.wt, "y"), item: "0001/C", why: "its item 0001/C isn't finished (Working)", orphan: false, active: true, bytes: 1 * GB },
    ],
    homes: [],
  };
  const j = JSON.parse(await D.doctorCommand(r.root, ["--json", "--clean"], { home: h, env: r.env, free: fakeFree(20 * GB), now: () => NOW, clean: async () => report }));
  const p = j.projects[0];
  assert.equal(p.source, "dry run");
  assert.equal(p.leftovers[0].item, "0001/B");
  assert.equal(p.total.bytes, 3 * GB);
  assert.equal(p.leftovers.length, 1, "a checkout of work still going on is no leftover");
  assert.deepEqual(p.inUse, { count: 1, bytes: 1 * GB, unmeasured: 0 });
  assert.equal(p.drives[0].low, true);
  assert.equal(p.drives[0].free, 20 * GB);
  assert.equal(R.readLeftovers(r.root), null, "doctor writes no record");
  await assert.rejects(D.doctorCommand(r.root, ["--yes"], { home: h }), /usage: braid doctor/);
  git(r.root, "status");
});

test("--clean: a dry run that is refused stays with its project, which says so; the other projects go on", async () => {
  const w = await withLeftover();
  const bare = repo();
  const good = repo();
  writeFileSync(join(w.h, "projects.json"), JSON.stringify({ version: 1, projects: [["kept", w.root], ["bare", bare.root], ["good", good.root]].map(([name, path]) => ({ name, path })) }));
  const why = "GitHub could not be read for 0001/A (HTTP 502); nothing changed";
  const clean = async (root: string) => {
    if (root !== good.root) {
      throw new F.Unanswered(why);
    }
    return { at: NOW.toISOString(), folders: [], homes: [] };
  };
  const say = (args: string[], run: (root: string) => Promise<unknown>) => D.doctorCommand(good.root, ["--all", "--clean", ...args], { home: w.h, env: w.env, free: fakeFree(200 * GB), now: () => NOW, clean: run });
  const out = await say([], clean);
  const [, kept = "", none = "", fine = ""] = out.split(/^(?:kept|bare|good) \(/m);
  // With a record, its folders show as the record's; without one, the leftovers are unknown: neither reads as none.
  assert.match(kept, /leftovers: 1 folder kept, .*as braid clean --yes left them .*; the dry run just now failed, see the warning/);
  assert.match(none, /leftovers: unknown: the dry run of braid clean failed/);
  assert.doesNotMatch(none, /leftovers: none|recorded yet/);
  assert.ok(kept.includes(`warning: the dry run of braid clean failed: ${why}`) && none.includes(why), out);
  assert.match(fine, /leftovers: none \(from a dry run of braid clean just now\)/);
  assert.doesNotMatch(fine, /failed/);
  const j = JSON.parse(await say(["--json"], clean));
  assert.deepEqual(j.projects.map((p: any) => [p.name, p.source, p.dryRunFailed]), [["kept", "record", true], ["bare", null, true], ["good", "dry run", false]]);
  assert.deepEqual(j.projects[1].warnings, [`the dry run of braid clean failed: ${why}`]);
  // Anything else is no refusal of clean's, and passes.
  await assert.rejects(say([], async () => Promise.reject(new Error("stopped"))), /stopped/);
});

test("doctor shows the last artifact entries the prune deleted", async () => {
  const P: any = await load("../../dist/braids/pruned-record.js");
  const r = repo();
  const show = () => D.doctorCommand(r.root, [], { home: braidHome(), env: r.env, free: fakeFree(200 * GB), now: () => NOW });
  assert.doesNotMatch(await show(), /pruned artifacts/);
  for (let i = 1; i <= 6; i++) {
    P.recordPruned(r.root, { name: `000${i}`, item: `000${i}`, bytes: 1024, at: `2026-12-2${i - 1}T10:00:00Z`, kept: i === 6 ? 2 : 0 });
  }
  const out = await show();
  assert.match(out, /pruned artifacts: 6 deleted in the last 30 days, 6\.0 KB; the last 5\n {4}0006 {2}0006 {2}1\.0 KB {2}2026-12-25 {2}kept 2 cited files\n/);
  assert.doesNotMatch(out, /0001 {2}0001/);
  assert.doesNotMatch(out, /can't be read, so nothing is deleted/);
  for (const bad of ["", '[{"name":"00']) {
    writeFileSync(P.prunedFile(r.root), bad);
    const said = await show();
    assert.ok(said.includes(`warning: the record of deletions ${P.prunedFile(r.root)} can't be read, so nothing is deleted: check it, then rename or remove it`), said);
  }
});

test("doctor says that the board's hourly clean is off by default and how to turn it on, or why BRAID.md keeps it off", async () => {
  const w = await withLeftover();
  const say = () => D.doctorCommand(w.root, [], { home: w.h, env: w.env, free: fakeFree(200 * GB), now: () => NOW });
  assert.match(await say(), /board's hourly clean sweep: off \(the default; clean-sweep: on in BRAID\.md's front matter turns it on\)/);
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\n---\n\n    clean-sweep: on\n");
  assert.match(await say(), /board's hourly clean sweep: off \(the default; /);
  writeFileSync(join(w.root, "BRAID.md"), "---\nclean-sweep: on\n---\n");
  assert.doesNotMatch(await say(), /clean sweep: off/);
  writeFileSync(join(w.root, "BRAID.md"), "---\nclean-sweep: off\n---\n");
  assert.match(await say(), /board's hourly clean sweep: off \(BRAID\.md has clean-sweep: off\)/);
  writeFileSync(join(w.root, "BRAID.md"), "---\nmain: main\n");
  assert.match(await say(), /board's hourly clean sweep: off \(BRAID\.md has front matter that isn't closed with ---, so it may have lost a clean-sweep: off\)/);
});
