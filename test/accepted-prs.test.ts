import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptCommand, load, resetGithubMemory, statusCommand, world } from "./support/done-fixtures.ts";

const { recordEvent } = (await load("../../dist/braids/lifecycle.js")) as { recordEvent: (root: string, id: string, e: object) => unknown };

// 0167: an accepted item whose PR is older than the PR list's window still reads Done, from one `gh pr view` of the PR its
// `accepted` event links.

const LINK = "https://github.com/o/r/pull/5";

/** A world whose strand 0001/A was accepted and merged (PR #5, linked in the event), then dropped out of `gh pr list`. */
async function aged() {
  const w = world();
  const head = w.headOf("braid/0001/A-first");
  await acceptCommand(w.root, ["0001/A", "--head", head, "--merge", "--review", LINK, "--thread", "mcp:launch:abcdef0123"], w.opts);
  w.hidden.add(5);
  w.views.length = 0;
  resetGithubMemory();
  return w;
}

/**
 * `aged` as an older braid left it (before 0174/A): the strand merged and its `accepted` event linking PR #5, but no
 * `done` event, so its status rests on the PR read by number.
 */
function agedWithoutDone() {
  const w = world();
  const head = w.headOf("braid/0001/A-first");
  w.opts.gh(w.root, ["pr", "merge", "5", "--merge", "--match-head-commit", head]);
  recordEvent(w.root, "0001/A", { kind: "accepted", at: new Date().toISOString(), head, review: LINK, thread: "mcp:launch:abcdef0123" });
  w.hidden.add(5);
  w.views.length = 0;
  resetGithubMemory();
  return w;
}

test("an accepted strand whose merged PR is outside the list reads Done, and is read once, not on every refresh", async () => {
  const w = await aged();
  assert.match(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  assert.deepEqual(w.views, [5]);
  resetGithubMemory();
  assert.match(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
  assert.deepEqual(w.views, [5], "a merged PR is kept: no second `gh pr view`");
});

test("a failed `gh pr view` changes nothing, and is tried again at the next read", async () => {
  const w = agedWithoutDone();
  const real = w.opts.gh;
  let down = true;
  const opts = { ...w.opts, gh: (r: string, a: readonly string[]) => (down && a[1] === "view" && a[2] === "5" ? { status: 1, stdout: "", stderr: "rate limit" } : real(r, a)) };
  assert.doesNotMatch(await statusCommand(w.root, ["0001"], opts), /0001\/A\s+Done/);
  down = false;
  w.views.length = 0;
  resetGithubMemory();
  assert.match(await statusCommand(w.root, ["0001"], opts), /0001\/A\s+Done/);
  assert.deepEqual(w.views, [5]);
});

test("the event alone doesn't make an item merged: an open PR read by number stays open", async () => {
  const w = agedWithoutDone();
  w.prs[0]!.state = "OPEN";
  assert.doesNotMatch(await statusCommand(w.root, ["0001"], w.opts), /0001\/A\s+Done/);
});

test("a strand braid accept merged reads Done from its done event, also with GitHub down (0174/A)", async () => {
  const w = await aged();
  const opts = { ...w.opts, gh: () => ({ status: 1, stdout: "", stderr: "rate limit" }) };
  assert.match(await statusCommand(w.root, ["0001"], opts), /0001\/A\s+Done/);
});

test("braid accept finds an accepted strand's PR outside the list instead of refusing with no PR", async () => {
  const w = await aged();
  const out = await acceptCommand(w.root, ["0001/A"], w.opts);
  assert.match(out, /0001\/A is already accepted at [0-9a-f]{40}; nothing changed/);
});
