// 0150: one brief the board can't read doesn't blank the project: every other braid and strand keeps its lane, and each unreadable one is a
// Needs You card with its reason. The "not ready" banner still lists the errors. Fixture repositories only.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { brief, git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const feedMod: any = await load("../../dist/board/feed.js");
const board: any = await load("../../dist/commands/board.js");
const store: any = await load("../../dist/braids/store.js");

function put(root: string, file: string, text: string): void {
  mkdirSync(join(root, file, ".."), { recursive: true });
  writeFileSync(join(root, file), text);
}

/** 0003: a good strand A, a strand B with a status braid doesn't accept, a strand folder with only a report. 0004: a brief with no front matter. 0005: broken status, its title still readable. */
function broken(root: string): void {
  put(root, "braids/0003-mixed/brief.md", brief("0003", "To Do"));
  put(root, "braids/0003-mixed/A-good/brief.md", brief("0003/A", "To Do"));
  put(root, "braids/0003-mixed/B-bad/brief.md", brief("0003/B", "Waiting").replace(/title: "[^"]*"/, "title: Bad strand"));
  put(root, "braids/0003-mixed/D-bare/report.md", "only a report\n");
  put(root, "braids/0004-nofront/brief.md", "no front matter here\n");
  put(root, "braids/0005-badstatus/brief.md", brief("0005", "Waiting").replace(/title: "[^"]*"/, "title: Named braid"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "docs: broken briefs");
}

async function read(root: string, w: ReturnType<typeof world>) {
  const src = board.repoSources(root, w.opts.gh, w.opts.t3);
  const snap = await feedMod.readSnapshot(src, false);
  assert.equal(snap.ok, true, String(snap.error));
  return snap.board;
}

test("unreadable items are Needs You cards; the rest keeps its lane and the banner lists the errors", async () => {
  const w = world();
  const before = await read(w.root, w);
  broken(w.root);
  const after = await read(w.root, w);
  for (const card of before.braids) {
    assert.equal(after.braids.find((b: any) => b.id === card.id)?.lane, card.lane, `${card.id} keeps its lane`);
  }
  const mixed = after.braids.find((b: any) => b.id === "0003");
  assert.ok(mixed, "the braid with an unreadable strand is read");
  assert.equal(mixed.strands.find((s: any) => s.id === "0003/A").lane, "To Do");
  const bad = mixed.strands.find((s: any) => s.id === "0003/B");
  assert.equal(bad.lane, "Waiting");
  assert.equal(bad.reason, "unreadable");
  assert.equal(bad.title, "Bad strand", "the title from the front matter");
  assert.match(bad.need.text, /^Brief can't be read: braids\/0003-mixed\/B-bad\/brief\.md: .*status must be one of.*\. Run braid check and fix it$/);
  const bare = mixed.strands.find((s: any) => s.id === "0003/D");
  assert.equal(bare.title, "D-bare", "the folder name when no front matter gives a title");
  assert.match(bare.need.text, /brief\.md: file is missing/);
  assert.equal(mixed.lane, "Waiting", "the braid card sits in Needs You for its strands");
  const nofront = after.braids.find((b: any) => b.id === "0004");
  assert.equal(nofront.lane, "Waiting");
  assert.equal(nofront.title, "0004-nofront");
  assert.equal(after.braids.find((b: any) => b.id === "0005").title, "Named braid");
  assert.equal(after.braids.filter((b: any) => b.lane === "Waiting").length, before.braids.filter((b: any) => b.lane === "Waiting").length + 3, "three more cards in Needs You");
  assert.ok(after.problems.some((p: any) => p.key === "check"), "the banner still lists the errors");
});

test("the stand-in is read from the working tree, never from its branch copy, and is no Done from a merged PR", async () => {
  const w = world();
  put(w.root, "braids/0003-x/brief.md", "broken\n");
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "docs: broken");
  git(w.root, "branch", "braid/0003-x");
  // The branch has a good copy of the brief.
  git(w.root, "checkout", "-q", "braid/0003-x");
  put(w.root, "braids/0003-x/brief.md", brief("0003", "Done"));
  git(w.root, "commit", "-qam", "docs: good copy");
  git(w.root, "checkout", "-q", "-");
  const kept: any[] = [];
  const skipped: unknown[] = [];
  const braids = (await load("../../dist/braids/branches.js")).loadLiveBraids(w.root, undefined, undefined, skipped, true);
  kept.push(...braids);
  const card = kept.find((b) => b.number === "0003");
  assert.ok(card.unreadable !== undefined, "the working tree's stand-in is not replaced by the branch copy");
  assert.equal(card.brief.status, "Planned");
  assert.equal(skipped.length, 1);
});

test("loadTree with keep keeps the stand-ins; without it the item is left out", () => {
  const files = new Map<string, string>([
    ["braids/0001-a/brief.md", "---\nid: '0001'\ntitle: a\nstatus: To Do\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n"],
    ["braids/0001-a/B-bare/report.md", "x"],
  ]);
  const dirs: Record<string, string[]> = { braids: ["0001-a"], "braids/0001-a": ["B-bare", "brief.md"], "braids/0001-a/B-bare": ["report.md"] };
  const tree = {
    source: null,
    list: (dir: string) => (dirs[dir] ?? []).map((name) => ({ name, isDir: !name.includes(".") })),
    read: (file: string) => files.get(file) ?? null,
  };
  const skipped: unknown[] = [];
  const kept = store.loadTree(tree, skipped, true);
  assert.deepEqual(kept[0].strands.map((s: any) => [s.letter, s.brief.title, s.unreadable !== undefined]), [["B", "B-bare", true]]);
  assert.equal(skipped.length, 1);
  assert.deepEqual(store.loadTree(tree, [], false)[0].strands, []);
});
