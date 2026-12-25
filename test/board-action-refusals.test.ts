// 0097/E: a refused `answer` or `merge` is answered from the board's last read, before anything else is read; what that read can't
// decide goes to the full check.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { load, scratch } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Board: any = await load("../../dist/commands/board.js");

const head = "a".repeat(40);
const decided = { code: "7f3k", handle: "yellow-bear-7f3k", id: "0001", by: "user", at: "2026-12-20T10:00:00.000Z", outcome: null, answer: "Now" };
const review = { id: "0001", kind: "review", pr: 41, code: "aaaa", thread: "t1", events: [] };
const good = (state: string, at: number | undefined = Date.now()) => () => ({ at, github: { status: { state: "ok" }, prs: new Map([[41, { number: 41, state, head, checks: "passing", failed: [] }]]) }, sig: { open: [review] }, board: { decided: [decided], questions: [] } });
const noT3 = async () => assert.fail("T3 was asked");
/** A project whose reads fail with a mark: what reaches them went to the full check. */
const unread = { braids: async () => Promise.reject(new Error("full check")) } as any;

test("an answered request is refused from the last read, by its name or code", async () => {
  const answer = Board.answerAction(() => undefined, join(scratch, "nowhere"), noT3);
  for (const handle of [decided.handle, decided.code]) {
    await assert.rejects(async () => answer({ handle, text: "Later" }, undefined, good("open")), { message: "Answer: yellow-bear-7f3k (0001) is already answered by the user at 2026-12-20 10:00Z: Now; nothing changed" });
  }
});

test("a merge whose PR the last read shows merged or closed is refused at once", async () => {
  const merge = Board.mergeAction(unread, join(scratch, "nowhere"), noT3);
  for (const state of ["merged", "closed"]) {
    await assert.rejects(async () => merge({ id: "0001", head: head.slice(0, 12) }, undefined, good(state)), { message: "Merge: the PR isn't open" });
  }
});

test("what the last read can't decide goes to the full check", async () => {
  const merge = Board.mergeAction(unread, join(scratch, "nowhere"), noT3);
  // An old read, or the stored one a board starts from: the PR may have been reopened since.
  for (const known of [good("open"), () => undefined, good("closed", Date.now() - 5 * 60_000), () => ({ ...good("closed")(), at: undefined })]) {
    await assert.rejects(async () => merge({ id: "0001", head: head.slice(0, 12) }, undefined, known), (e: Error) => !/PR isn't open/.test(e.message));
  }
});

test("the board hands an action its last good read", async () => {
  const src = Board.demoSources();
  let known: unknown;
  const action = async (_body: unknown, board: () => Promise<unknown>, last: () => unknown) => {
    await board();
    known = last();
    return { ok: true };
  };
  const started = await Board.startBoardWith({ ...src, action: () => action }, join(scratch, "no-web"));
  try {
    const { port } = started.server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/api/action/merge`, { method: "POST", headers: { "x-braid-token": started.token }, body: "{}" });
    assert.equal(res.status, 200, await res.text());
    assert.ok((known as { board?: unknown } | undefined)?.board !== undefined);
  } finally {
    await started.close();
  }
});
