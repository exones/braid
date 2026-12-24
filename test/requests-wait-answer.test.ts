import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

// 0072/H: a wait closed by hand reads met (or is refused), never "answered by the user", and is nobody's decision.

type Cmd = (root: string, args: string[], opts?: object) => string;
const R = (await load("../../dist/commands/requests.js")) as {
  askCommand: Cmd;
  answerCommand: (root: string, cwd: string, args: string[], opts?: object) => string;
};
const { decisionsCommand } = (await load("../../dist/commands/decisions.js")) as { decisionsCommand: (root: string, args: string[]) => string };
const { unqueueCommand } = (await load("../../dist/commands/queue.js")) as { unqueueCommand: (root: string, args: string[]) => { stdout: string } };
const { handleOf } = (await load("../../dist/braids/words.js")) as { handleOf: (r: unknown) => string };
const Rec = (await load("../../dist/braids/requests.js")) as {
  loadRecord: (root: string) => { requests: { code: string; state: string; events: { event: string; by: string; text?: string }[] }[] };
  endRequest: (root: string, code: string, end: object) => unknown;
};
const { readSignals } = (await load("../../dist/board/signals.js")) as { readSignals: (root: string, github: object) => object };
const view = (await load("../../dist/board/record.js")) as { requestsOf: (match: () => boolean, sig: object, t3: object) => { decided: { code: string }[]; closed: { code: string }[] } };

const codeOf = (out: string): string => `q-${/^(?:[a-z]+-[a-z]+-|q-)([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(`no code in: ${out}`)}`;
const record = (root: string, code: string) => Rec.loadRecord(root).requests.find((r) => r.code === code) ?? assert.fail(`no ${code}`);
const tip = (root: string) => git(root, "rev-parse", "refs/heads/braid-requests");
const file = (root: string, text: string): string => {
  const path = join(dirname(root), "answer.txt");
  writeFileSync(path, text);
  return path;
};

test("an answer on a met wait records met by the coordinator, with the condition's text", () => {
  const w = world();
  const pr = codeOf(R.askCommand(w.root, ["0001", "Wait for PR 5", "--to", "0002", "--done-when", "pr:5"]));
  const timed = codeOf(R.askCommand(w.root, ["0002", "Sleep a while", "--to", "self", "--done-when", "time:2026-11-23T11:00:00Z"]));
  w.prs[0]!.state = "MERGED";
  assert.match(R.answerCommand(w.root, w.root, [pr, "--file", file(w.root, "It landed.")], { gh: w.opts.gh }), /0001: met: PR #5 merged \(the board sends no wake for a wait closed by hand; your text isn't recorded\)\n$/);
  assert.match(R.answerCommand(w.root, w.root, [timed], { now: () => new Date("2026-11-23T12:00:00Z") }), /0002: met: time 2026-11-23T11:00:00\.000Z reached \(the board sends no wake for a wait closed by hand\)\n$/);
  for (const [code, text] of [[pr, "PR #5 merged"], [timed, "time 2026-11-23T11:00:00.000Z reached"]] as const) {
    const r = record(w.root, code);
    assert.deepEqual([r.state, r.events.at(-1)?.event, r.events.at(-1)?.by, r.events.at(-1)?.text], ["met", "met", "coordinator", text]);
  }
  assert.throws(() => R.answerCommand(w.root, w.root, [pr]), /is already met by the coordinator/);
});

test("an answer on an unmet wait, or with --from, is refused and nothing is written", () => {
  const w = world();
  const code = codeOf(R.askCommand(w.root, ["0001", "Go on after 0002", "--to", "0002", "--done-when", "braid:2"]));
  const pr = codeOf(R.askCommand(w.root, ["0002", "Wait for PR 5", "--to", "0001", "--done-when", "pr:5"]));
  const before = tip(w.root);
  assert.throws(() => R.answerCommand(w.root, w.root, [code], { gh: w.opts.gh }), /is a wait and its condition \(done when braid:0002\) doesn't hold now\. A wait ends when its condition holds \(the board closes it and wakes the asker\); `braid withdraw \S+ --why <reason>` ends one no longer needed; nothing changed/);
  // A PR closed unmerged is not a condition that holds.
  w.prs[0]!.state = "CLOSED";
  // GitHub without an answer is named; nothing is written either way.
  assert.throws(() => R.answerCommand(w.root, w.root, [pr], { gh: () => ({ status: 1, stdout: "", stderr: "HTTP 502" }) }), /doesn't hold now: GitHub didn't answer \(.*HTTP 502.*\)\. A wait ends/);
  assert.throws(() => R.answerCommand(w.root, w.root, [pr], { gh: w.opts.gh }), /doesn't hold now/);
  for (const from of [["--from", "user"], ["--from", "pm", "--reason", "x"]]) {
    assert.throws(() => R.answerCommand(w.root, w.root, [code, ...from]), /is a wait, which asks neither the user nor the PM: drop --from and --reason; nothing changed/);
  }
  assert.equal(tip(w.root), before, "no write");
});

test("a wait with no condition is answered by the coordinator; a wait answered before this change is no decision", () => {
  const w = world();
  const open = codeOf(R.askCommand(w.root, ["0001", "Does 0002 rename the flag?", "--to", "0002"]));
  assert.match(R.answerCommand(w.root, w.root, [open, "--file", file(w.root, "No.")]), /0001: answered by the coordinator: No\.\n$/);
  // As older braid versions wrote it.
  const old = codeOf(R.askCommand(w.root, ["0001", "Go on after 0002", "--to", "0002", "--done-when", "braid:0002"]));
  Rec.endRequest(w.root, old, { state: "answered", who: "user" });
  const question = codeOf(R.askCommand(w.root, ["--context", "Why.", "0001", "Half-up?"]));
  R.answerCommand(w.root, w.root, [question]);
  const sig = readSignals(w.root, { status: { state: "unavailable", reason: "test" }, prs: new Map() });
  const tab = view.requestsOf(() => true, sig, { status: { state: "unavailable", reason: "test" } });
  assert.deepEqual(tab.decided.map((r) => r.code), [question]);
  assert.deepEqual(tab.closed.map((r) => r.code).sort(), [open, old].sort(), "waits stay listed, as closed");
  const decisions = decisionsCommand(w.root, ["0001"]);
  const asked = handleOf(Rec.loadRecord(w.root).requests.find((r) => r.code === question));
  assert.match(decisions, new RegExp(`${asked} answered by the user`));
  assert.ok(!decisions.includes(old.slice(2)) && !decisions.includes(open.slice(2)), decisions);
});

test("an answer on a wait for the PM's go names the lift command, and no --from/--reason combination points to another refused one (0162/H)", () => {
  const w = world();
  // A wait for the PM's go in the shape `braid wait --for pm` wrote before 0171 (it writes the line since).
  const opened = (Rec as any).openRequest(w.root, { id: "0001", kind: "question", text: "Go on after the review", at: "2026-11-23T10:00:00.000Z", thread: "c0001111-aaaa-4bbb-8ccc-333333333333", to: "self", doneWhen: "queued", queue: { for: "pm", until: null } });
  const code = codeOf(opened.handle);
  const before = tip(w.root);
  const lift = /is a wait for the PM's go, which no answer ends: `braid wait 0001 --lift --by pm` lifts it/;
  for (const args of [[], ["--from", "pm", "--reason", "x"], ["--reason", "x"], ["--from", "pm"], ["--from", "user"], ["--file", file(w.root, "go")]]) {
    assert.throws(() => R.answerCommand(w.root, w.root, [code, ...args]), lift, args.join(" "));
  }
  assert.equal(tip(w.root), before, "no write");
  // An ordinary wait: every combination with --from or --reason gives the same refusal, none points to another.
  const wait = codeOf(R.askCommand(w.root, ["0001", "Go on after 0002", "--to", "0002", "--done-when", "braid:2"]));
  for (const args of [["--from", "pm", "--reason", "x"], ["--reason", "x"], ["--from", "pm"], ["--from", "user"]]) {
    assert.throws(() => R.answerCommand(w.root, w.root, [wait, ...args]), /is a wait, which asks neither the user nor the PM: drop --from and --reason; nothing changed/, args.join(" "));
  }
});

test("unqueue on a card waiting for the PM's go outside the line lifts that old record (0171 leftover)", () => {
  const w = world();
  (Rec as any).openRequest(w.root, { id: "0001", kind: "question", text: "Go on", at: "2026-11-23T10:00:00.000Z", thread: "c0001111-aaaa-4bbb-8ccc-333333333333", to: "self", doneWhen: "queued", queue: { for: "pm", until: null } });
  const out = unqueueCommand(w.root, ["0001"]);
  assert.match(out.stdout, /^Unqueued 0001: lifted its wait for the PM's go recorded before 0171/);
  const r = (Rec as any).loadRecord(w.root).requests.find((x: any) => x.queue !== undefined);
  assert.deepEqual([r.state, r.events.at(-1).by], ["met", "user"]);
  assert.throws(() => unqueueCommand(w.root, ["0001"]), /0001 is in no line; nothing changed/);
});
