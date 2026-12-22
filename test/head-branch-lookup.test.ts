import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { beforeEach } from "node:test";
import { load, resetGithubMemory, statusCommand, world } from "./support/done-fixtures.ts";

const { recordEvent } = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, e: object) => unknown };

const { resetAcceptedPrs } = (await load("../../dist/board/accepted-prs.js")) as { resetAcceptedPrs: () => void };
const { editItem } = (await load("../../dist/commands/edit.js")) as { editItem: (root: string, args: readonly string[], gh: (r: string, a: readonly string[]) => object) => { stdout: string } };
beforeEach(() => resetAcceptedPrs());

// 0187/A, y0sm: a started item whose merged PR left the 500 newest PRs `gh pr list` returns, with no `accepted` and no
// `done` on the record, is looked up by its head branch instead of reading Working again.

function aged() {
  const w = world();
  const head = w.headOf("braid/0001/A-first");
  w.opts.gh(w.root, ["pr", "merge", "5", "--merge", "--match-head-commit", head]);
  recordEvent(w.root, "0001/A", { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch: "braid/0001/A-first" });
  w.hidden.add(5);
  resetGithubMemory();
  return w;
}

test("a started item whose merged PR is outside the list reads Done, found by its head branch, asked once", async () => {
  const w = aged();
  assert.match(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  assert.deepEqual(w.headLists, ["braid/0001/A-first"]);
  resetGithubMemory();
  assert.match(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  assert.equal(w.headLists.length, 1, "the merged hit is kept");
});

test("braid edit --status Done finds that PR by its head branch and records Done", async () => {
  const w = aged();
  const out = editItem(w.root, ["0001/A", "--status", "Done"], w.opts.gh);
  assert.match(out.stdout, /Done|recorded/);
});

test("an item whose branch has no merged PR keeps reading Working and isn't asked again at once", async () => {
  const w = world();
  recordEvent(w.root, "0001/A", { kind: "started", at: "2026-11-27T10:00:00Z", thread: "mcp:t", branch: "braid/0001/A-first" });
  w.hidden.add(5);
  resetGithubMemory();
  assert.doesNotMatch(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  resetGithubMemory();
  await statusCommand(w.root, ["0001"], w.opts);
  assert.equal(w.headLists.length, 1, "a miss isn't asked again within the retry window");
});
