// 0161: a timed wait replaces only its own thread's wait; an answer records who gave it.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rec: any = await load("../../dist/braids/requests.js");
const Cmd: any = await load("../../dist/commands/requests.js");

const handleIn = (out: string): string => /^(\S+)/.exec(out)?.[1] ?? assert.fail(`no handle in: ${out}`);
const until = (hours: number) => `time:${new Date(Date.now() + hours * 3_600_000).toISOString()}`;
const wait = (root: string, thread: string, hours: number): string => Cmd.askCommand(root, ["0001/A", "CI is slow", "--to", "self", "--done-when", until(hours), "--thread", thread]);
const openOf = (root: string): string[] => Rec.loadRecord(root).requests.filter((r: any) => r.state === "open").map(Rec.handleOf);

test("a timed wait from another thread stays open; one from the same thread is replaced", () => {
  const w = world();
  const first = handleIn(wait(w.root, "thread-bbbbbbbb", 1));
  const other = wait(w.root, "thread-aaaaaaaa", 2);
  assert.doesNotMatch(other, /replacing/);
  const second = handleIn(other);
  assert.deepEqual(openOf(w.root).sort(), [first, second].sort());
  const same = wait(w.root, "thread-bbbbbbbb", 3);
  assert.match(same, new RegExp(`replacing ${first}\\b`));
  assert.doesNotMatch(same, new RegExp(second));
  assert.deepEqual(openOf(w.root).sort(), [second, handleIn(same)].sort());
});

const answeredBy = (w: any, args: string[], extra: object, forward = false): string => {
  const { handle } = Rec.openRequest(w.root, { id: "0001/A", kind: "question", text: "Which name?", at: new Date().toISOString(), thread: null, ...extra });
  if (forward) {
    Cmd.forwardCommand(w.root, [handle, "--note", "your call"]);
  }
  Cmd.answerCommand(w.root, w.root, [handle, "Blue", ...args]);
  return Rec.loadRecord(w.root).requests.find((r: any) => Rec.handleOf(r) === handle).events.findLast((e: any) => e.event === "answered").by;
};

test("an answer records who gave it: the PM for an unforwarded --to pm request, the user otherwise, --from decides", () => {
  const w = world();
  assert.equal(answeredBy(w, [], { to: "pm" }), "pm");
  assert.equal(answeredBy(w, [], {}), "user");
  assert.equal(answeredBy(w, [], { to: "user" }), "user");
  assert.equal(answeredBy(w, ["--from", "user"], { to: "pm" }), "user");
  assert.equal(answeredBy(w, ["--from", "pm", "--reason", "cheap"], {}), "pm");
  assert.equal(answeredBy(w, ["--from", "coordinator"], {}), "coordinator");
  assert.equal(answeredBy(w, [], { to: "pm" }, true), "user");
  assert.throws(() => answeredBy(w, ["--reason", "x"], {}), /--reason is the PM's/);
});
