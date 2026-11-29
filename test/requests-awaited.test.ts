// 0084/G: `braid accept` and `braid start` never close a request someone still has to answer (the PM forwarded it, or the PM
// asked it); the board's Retry sends an undelivered answer again; a request's context is on what the board shows; and a
// decision or a stop case asked without context warns.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { acceptCommand, brief, git, load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Board: any = await load("../../dist/commands/board.js");
const { startCommand }: any = await load("../../dist/commands/start.js");
const { rowOf }: any = await load("../../dist/board/record.js");
const { needOfForward }: any = await load("../../dist/board/model.js");
const { forwardedLine, userSees }: any = await load("../../dist/board/pm.js");

const ASKER = "coord-thread-1111";
const PM = "pm-thread-2222";
const t3Read: any = { status: { state: "ok" }, threads: new Map() };

function setup() {
  const w = world();
  writeFileSync(join(w.root, "braids", "0001-alpha", "brief.md"), brief("0001", "In Progress", `\n## Autonomy\n\nPM-run (thread ${PM}): security always ask.\n`));
  // The PM's thread is listed and idle: a question to it is the PM's until 20 minutes pass.
  w.setThreads([{ threadId: PM, status: "completed" }]);
  const warned: string[] = [];
  const opts = { ...w.opts, env: {}, warn: (line: string) => void warned.push(line) };
  const ask = (...args: string[]): string => {
    const out = Cmd.askCommand(w.root, [...args, "--thread", ASKER], opts);
    return `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,}) /.exec(out)?.[1] ?? assert.fail(out)}`;
  };
  const record = (code: string): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  /** On 0001/A: a forwarded decision, the PM's own question and the coordinator's one to the PM, never forwarded. */
  const three = () => {
    const forwarded = ask("0001/A", "Merge with the open port?", "--kind", "decision", "--key", "outward", "--to", "pm", "--context", "The board listens on the tailnet.");
    Cmd.forwardCommand(w.root, [forwarded, "--note", "your call"]);
    return { forwarded, pms: ask("0001/A", "Keep the name?", "--by", "pm"), own: ask("0001/A", "Which colour?", "--to", "pm") };
  };
  return { w, opts, ask, record, three, warned, name: (code: string): string => Rec.handleOf(record(code)) };
}

test("accept --merge refuses while a forwarded or PM-asked request is open, names each and changes nothing; then closes the coordinator's own", async () => {
  const f = setup();
  const { forwarded, pms, own } = f.three();
  const head = f.w.headOf("braid/0001/A-first");
  const args = ["0001/A", "--head", head, "--merge"];
  const before = git(f.w.root, "rev-parse", "refs/heads/braid-requests");
  for (const given of [args, ["0001/A"]]) {
    await assert.rejects(acceptCommand(f.w.root, given, f.w.opts), (error: Error) => {
      assert.match(error.message, /0001\/A not accepted: 2 requests are still open for the user: /);
      assert.ok(error.message.includes(`${f.name(forwarded)} (decision, with the user: the PM forwarded it)`), error.message);
      assert.ok(error.message.includes(`${f.name(pms)} (question, with the user: the PM asked it)`), error.message);
      assert.ok(!error.message.includes(f.name(own)));
      return true;
    });
  }
  assert.equal(f.w.merges.length, 0);
  assert.equal(git(f.w.root, "rev-parse", "refs/heads/braid-requests"), before, "nothing recorded");
  assert.deepEqual([forwarded, pms, own].map((c) => f.record(c).state), ["open", "open", "open"]);
  Cmd.answerCommand(f.w.root, f.w.root, [forwarded, "Yes"], f.opts);
  Cmd.withdrawCommand(f.w.root, [pms, "--why", "settled"]);
  await acceptCommand(f.w.root, args, f.w.opts);
  assert.equal(f.w.merges.length, 1);
  assert.deepEqual([f.record(own).state, Rec.closing(f.record(own)).text], ["withdrawn", "the item is accepted"]);
});

test("accept and start keep the coordinator's own question to the user and name it; they close its waits, handover and unforwarded questions to the PM", async () => {
  const f = setup();
  const mine = f.ask("0001/A", "Which locale?");
  const look = f.ask("0001/A", "Look at the page", "--kind", "look", "--to", "user");
  const toPm = f.ask("0001/A", "Which colour?", "--to", "pm");
  const wait = f.ask("0001/A", "Wait for 0002", "--to", "0002");
  await Cmd.handoverCommand(f.w.root, ["0001/A", "--head", f.w.headOf("braid/0001/A-first"), "--thread", ASKER], f.opts);
  const review = Rec.loadRequests(f.w.root).find((r: any) => r.kind === "review").code;
  const head = f.w.headOf("braid/0001/A-first");
  await assert.rejects(acceptCommand(f.w.root, ["0001/A", "--head", head, "--merge"], f.w.opts), (error: Error) => {
    assert.ok(error.message.includes(`${f.name(mine)} (question, with the user: the coordinator asked it)`), error.message);
    assert.ok(error.message.includes(`${f.name(look)} (FYI, with the user: the coordinator asked it)`) && !error.message.includes(f.name(toPm)) && !error.message.includes(f.name(review)), error.message);
    return true;
  });
  assert.equal(f.w.merges.length, 0);
  for (const code of [mine, look]) {
    Cmd.withdrawCommand(f.w.root, [code, "--why", "no longer needed"]);
  }
  await acceptCommand(f.w.root, ["0001/A", "--head", head, "--merge"], f.w.opts);
  assert.deepEqual([toPm, wait, review].map((c) => f.record(c).state), ["withdrawn", "withdrawn", "met"]);
  assert.deepEqual([Rec.closing(f.record(mine)).text, Rec.closing(f.record(look)).text], ["no longer needed", "no longer needed"]);
});

test("braid start keeps a forwarded and a PM-asked request open and names them; the coordinator's own to the PM is answered", async () => {
  const f = setup();
  const { forwarded, pms, own } = f.three();
  git(f.w.root, "push", "-q", "origin", ":refs/heads/braid/0001/A-first");
  const none = () => ({ status: 0, stdout: "[]", stderr: "" });
  const out = await startCommand(f.w.root, ["0001/A", "--no-worktree", "--force"], { gh: none, t3: f.w.opts.t3 }, { BRAID_WORKTREES_DIR: join(scratch, "start-trees") });
  assert.match(out, /kept open for the user: /);
  assert.ok(out.includes(f.name(forwarded)) && out.includes(f.name(pms)), out);
  assert.deepEqual([forwarded, pms, own].map((c) => f.record(c).state), ["open", "open", "answered"]);
});

test("an answer whose wake failed reads 'answer not delivered'; Retry sends it, past the retry window too, and records it", async () => {
  const f = setup();
  const code = f.ask("0002", "Ship it?");
  const sent: string[] = [];
  let down = true;
  const t3 = (_root: string, args: readonly string[]) => {
    if (args[1] === "send" && !down) {
      sent.push(args[2] as string);
    }
    return Promise.resolve({ status: args[1] === "send" && down ? 1 : 0, stdout: args[1] === "show" ? "{}" : "", stderr: down ? "t3 is not running" : "" });
  };
  await Board.answerAction(() => new Map(), f.w.root, t3)({ handle: code, text: "Yes" });
  const row = () => rowOf(f.record(code), new Date(), t3Read);
  assert.deepEqual([row().undelivered, row().retry], ["send failed", true]);
  const retry = Board.retryAction(() => new Map(), f.w.root, t3, () => new Date(Date.now() + 5 * 24 * 3600_000));
  const still = await retry({ handle: f.name(code) });
  assert.deepEqual([still.woken, still.wake], [false, "send failed"]);
  down = false;
  const done = await retry({ handle: code });
  assert.deepEqual([done.woken, done.wake, sent], [true, null, [ASKER]]);
  assert.deepEqual([row().undelivered, row().retry, Rec.answerWoken(f.record(code))], [null, false, true]);
  await assert.rejects(retry({ handle: code }), /has no wake to send again/);
  await assert.rejects(retry({}), /retry needs \{ handle \}/);
  Cmd.askCommand(f.w.root, ["0002", "Nobody?"], f.opts);
  const lost = Rec.loadRequests(f.w.root).find((r: any) => r.thread === null).code;
  Cmd.answerCommand(f.w.root, f.w.root, [lost, "Yes"], f.opts);
  assert.equal(rowOf(f.record(lost), new Date(), t3Read).retry, false, "no thread: nothing to retry");
  await assert.rejects(retry({ handle: lost }), /has no wake to send again/);
});

test("a forwarded request's context is on the programme's view, the card's line and the Requests tab, the note beside it", () => {
  const f = setup();
  const { forwarded } = f.three();
  const r = f.record(forwarded);
  const context = "The board listens on the tailnet.";
  assert.equal(needOfForward(r, new Date(), t3Read).context, context);
  assert.deepEqual([forwardedLine(r, new Date()).context, forwardedLine(r, new Date()).note], [context, "your call"]);
  assert.deepEqual([rowOf(r, new Date(), t3Read).context, rowOf(r, new Date(), t3Read).note], [context, "your call"]);
});

test("a decision or a stop case asked without context opens and warns; with context, or a plain question, it doesn't", () => {
  const f = setup();
  f.ask("0002", "Plain?");
  f.ask("0002", "Decided with context?", "--kind", "decision", "--context", "Why it comes up.");
  assert.equal(f.warned.length, 0);
  const decision = f.ask("0002", "Bare decision?", "--kind", "decision");
  const keyed = f.ask("0002", "Bare stop case?", "--key", "security");
  assert.equal(f.warned.length, 2);
  assert.ok(f.warned[0]?.startsWith(`WARNING: ${f.name(decision)} (0002) has no context`), f.warned.join());
  assert.ok(f.warned[1]?.includes(f.name(keyed)) && f.warned[1].includes("--context-file"), f.warned.join());
  assert.equal(f.record(keyed).state, "open");
});

test("braid handover stores its context for the board, from text or a file; without one it opens and warns", async () => {
  const f = setup();
  const head = f.w.headOf("braid/0001/A-first");
  const hand = (...flags: string[]) => Cmd.handoverCommand(f.w.root, ["0001/A", "--head", head, "--thread", ASKER, ...flags], f.opts);
  const review = (): any => Rec.loadRequests(f.w.root).find((r: any) => r.kind === "review");
  await hand();
  assert.equal(f.warned.length, 1);
  assert.ok(f.warned.join().startsWith(`WARNING: ${Rec.handleOf(review())} (0001/A) has no context`), f.warned.join());
  assert.ok(f.warned.join().includes(`braid handover 0001/A --head ${head} --context-file`), f.warned.join());
  await hand("--context", "Adds the first form. **No data changes.**");
  assert.equal(review().context, "Adds the first form. **No data changes.**");
  assert.equal(rowOf(review(), new Date(), t3Read).context, review().context);
  const file = join(f.w.root, "..", "context.md");
  writeFileSync(file, "From a file.\r\nTwo lines.\n");
  await hand("--context-file", file);
  assert.equal(review().context, "From a file.\nTwo lines.");
  assert.equal(f.warned.length, 1, "no warning with a context");
  await assert.rejects(hand("--context", "a", "--context-file", file), /braid handover: give --context or --context-file, not both/);
  await assert.rejects(hand("--context", "x".repeat(4001)), /braid handover: the context has 4001 characters/);
});
test("a question to the PM that escalated to the user, by time or a gone PM thread, holds accept and start; a handover and a paused braid's don't", async () => {
  const f = setup();
  const head = f.w.headOf("braid/0001/A-first");
  const old = { ...f.opts, now: () => new Date(Date.now() - 30 * 60_000) };
  const late = ((out: string) => `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,}) /.exec(out)?.[1] ?? assert.fail(out)}`)(Cmd.askCommand(f.w.root, ["0001/A", "Which colour?", "--to", "pm", "--thread", ASKER], old));
  const fresh = f.ask("0001/A", "Which locale?", "--to", "pm");
  const merge = () => acceptCommand(f.w.root, ["0001/A", "--head", head, "--merge"], f.w.opts);
  await assert.rejects(merge(), (error: Error) => {
    assert.ok(error.message.includes(`${f.name(late)} (question, with the user: escalated from the PM)`), error.message);
    assert.ok(!error.message.includes(f.name(fresh)), error.message);
    return true;
  });
  // The PM's thread gone: the fresh one is the user's now too.
  f.w.setThreads([{ threadId: PM, status: "failed" }]);
  await assert.rejects(merge(), (error: Error) => error.message.includes(f.name(fresh)));
  assert.equal(f.w.merges.length, 0);
  git(f.w.root, "push", "-q", "origin", ":refs/heads/braid/0001/A-first");
  const none = () => ({ status: 0, stdout: "[]", stderr: "" });
  const out = await startCommand(f.w.root, ["0001/A", "--no-worktree", "--force"], { gh: none, t3: f.w.opts.t3 }, { BRAID_WORKTREES_DIR: join(scratch, "escalated-trees") });
  assert.ok(out.includes(f.name(late)) && out.includes(f.name(fresh)), out);
  assert.deepEqual([late, fresh].map((c) => f.record(c).state), ["open", "open"]);
});

test("userSees: an escalated handover and a paused braid's question stay closable", () => {
  const now = new Date();
  const asked = { code: "q-abcd", id: "0001/A", kind: "question", to: "pm", pm: PM, at: new Date(now.getTime() - 3 * 3600_000).toISOString() };
  const read: any = { status: { state: "ok" }, states: new Map([[PM, "completed"]]) };
  assert.equal(userSees(asked, now, read, false), true);
  assert.equal(userSees({ ...asked, kind: "review" }, now, read, false), false);
  assert.equal(userSees(asked, now, read, true), false, "a pause keeps it with the PM");
  assert.equal(userSees({ ...asked, at: now.toISOString() }, now, read, false), false);
});