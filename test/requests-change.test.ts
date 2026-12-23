// 0194/B: a closed request takes a new answer (`braid answer <name> <answer> --change`, and the board's `answer` action): who may
// change what, the facts shown before it, the check in the write, the merge that waits for it, and a programme closed by mistake.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { acceptCommand, git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Board: any = await load("../../dist/commands/board.js");
const { answerFacts }: any = await load("../../dist/board/answerfacts.js");
const { readGithub, setGithubClock }: any = await load("../../dist/board/github.js");
const { closedBy }: any = await load("../../dist/braids/close.js");

const ASKER = "33333333-aaaa-4bbb-8ccc-444444444444";
const UNDOES_NOTHING = "braid can't tell what else the agent did, and undoes nothing";

function setup() {
  const w = world();
  const opts = { ...w.opts, env: {} };
  const record = (code: string): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  const ask = (id = "0002", ...flags: string[]): string => {
    const out = Cmd.askCommand(w.root, ["--context", "Why.", id, "Which rounding rule?", "--option", "Half-up", "--option", "Banker's", "--thread", ASKER, ...flags], opts);
    return `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(out)}`;
  };
  const answer = (...args: string[]): Promise<string> => Cmd.answerOrChange(w.root, w.root, args, opts);
  const change = (code: string, text: string, ...flags: string[]): Promise<string> => answer(code, text, "--change", ...flags);
  const tip = (): string => git(w.root, "rev-parse", "refs/heads/braid-requests");
  /** Refused for `why`, with nothing written. */
  const refused = async (run: () => Promise<unknown>, why: RegExp): Promise<void> => {
    const before = tip();
    await assert.rejects(run(), why);
    assert.equal(tip(), before, "the record is unchanged");
  };
  return { w, opts, record, ask, answer, change, refused };
}
const closings = (r: any): unknown[] => Rec.endings(r).map((c: any) => [c.event.event, c.event.by, c.event.text]);

test("the user changes any answer and answers a withdrawn or met request; both answers stay on the record", async () => {
  const f = setup();
  const cases: [string, (code: string) => unknown, unknown[]][] = [
    ["the user's", (c) => f.answer(c, "A"), ["answered", "user", "A. Half-up"]],
    ["the PM's", (c) => f.answer(c, "A", "--from", "pm", "--reason", "cheaper"), ["answered", "pm", "A. Half-up"]],
    ["acknowledged", (c) => f.answer(c, "--ack"), ["answered", "user", "Acknowledged"]],
    ["dismissed", (c) => f.answer(c, "--dismiss"), ["withdrawn", "user", Rec.DISMISSED]],
    ["withdrawn", (c) => Cmd.withdrawCommand(f.w.root, [c, "--why", "settled"]), ["withdrawn", "coordinator", "settled"]],
    ["met", (c) => Rec.endRequest(f.w.root, c, { state: "met", who: "board", text: "PR #5 merged" }), ["met", "board", "PR #5 merged"]],
  ];
  for (const [name, close, old] of cases) {
    // Only an FYI is acknowledged.
    const code = f.ask("0002", ...(name === "acknowledged" ? ["--kind", "look"] : []));
    await close(code);
    const out = await f.change(code, "b");
    assert.match(out, new RegExp(`${old[0] === "answered" ? "answer changed" : "answered late"} by the user: B\\. Banker's\nBefore the change:\n`), name);
    const r = f.record(code);
    assert.deepEqual(closings(r), [old, ["answered", "user", "B. Banker's"]], name);
    assert.equal(r.state, "answered", name);
    assert.notEqual(Rec.owed(r, "asker"), null, `${name}: the asking thread is owed the new answer`);
  }
  // Changed back is a change like any other.
  const code = f.ask();
  await f.answer(code, "A");
  await f.change(code, "B");
  await f.change(code, "A");
  assert.deepEqual(closings(f.record(code)).map((c: any) => c[2]), ["A. Half-up", "B. Banker's", "A. Half-up"]);
});

test("without --change a closed request is refused as before, with the facts and the command that changes it", async () => {
  const f = setup();
  const code = f.ask();
  await f.answer(code, "A");
  await f.refused(() => f.answer(code, "B"), new RegExp(`is already answered by the user at [^\n]*; nothing changed\n  answered by the user at [^\n]*\n  the agent wasn't told yet\n[^]*To change the answer: braid answer ${Rec.handleOf(f.record(code))} <answer> --change$`));
});

test("the PM changes only its own answer; waits, T3 approvals, open requests, the same text and wrong flags are refused, the record unchanged", async () => {
  const f = setup();
  const pm = ["--from", "pm", "--reason", "checked"];
  const users = f.ask();
  await f.answer(users, "A");
  await f.refused(() => f.change(users, "B", ...pm), /was closed by the user at .*, and the PM changes only its own answers: ask the user; nothing changed/);
  const dismissed = f.ask();
  await f.answer(dismissed, "--dismiss");
  await f.refused(() => f.change(dismissed, "B", ...pm), /the PM changes only its own answers/);
  const own = f.ask();
  await f.answer(own, "A", ...pm);
  await f.change(own, "B", ...pm);
  assert.deepEqual(closings(f.record(own)).map((c: any) => c.slice(1)), [["pm", "A. Half-up"], ["pm", "B. Banker's"]]);
  await f.change(own, "A");
  await f.refused(() => f.change(own, "B", ...pm), /the PM changes only its own answers/);
  await f.refused(() => f.change(own, "A"), /already has that answer, by the user/);
  await f.refused(() => f.change(own, "B", "--from", "coordinator"), /--from is user or pm/);
  await f.refused(() => f.change(own, "B", "--from", "pm"), /--from pm needs --reason/);
  await f.refused(() => f.change(own, "B", "--reason", "x"), /--reason is the PM's/);
  await f.refused(() => f.answer(own, "--change", "--ack"), /drop --ack, --dismiss and --by/);
  await f.refused(() => f.answer(own, "--change"), /give the new answer/);
  await f.refused(() => f.change("0002", "B"), /0002 is an item; give the request's name or code/);
  await f.refused(() => f.change("q-zzzz", "B"), /no request q-zzzz/);
  const open = f.ask("0001/A");
  await f.refused(() => f.change(open, "B"), /is still open/);
  const closed = (extra: object): string => {
    const { code } = Rec.openRequest(f.w.root, { id: "0002", kind: "question", text: "t", at: "2026-12-23T01:00:00.000Z", thread: ASKER, ...extra });
    Rec.endRequest(f.w.root, code, { state: "met", who: "board", text: "over" });
    return code;
  };
  const wait = closed({ to: "0001", doneWhen: "braid:0001" });
  await f.refused(() => f.change(wait, "B"), /is a wait, which asks no one/);
  const approval = closed({ doneWhen: Rec.t3Done(ASKER, "req-1") });
  await f.refused(() => f.change(approval, "B"), /is a T3 approval or question, which is answered in T3/);
  // Through the board's action too.
  const action = Board.answerAction(() => new Map(), f.w.root, f.w.opts.t3);
  for (const [code, why] of [[wait, /is a wait/], [approval, /is a T3 approval/], [own, /already has that answer/]] as const) {
    await f.refused(() => action({ handle: code, text: "A", change: Rec.closing(f.record(code)).at }), why);
  }
  await f.refused(() => action({ handle: wait, facts: true }), /is a wait/);
});

test("two changes based on the same answer: the second is refused and shows the first; replayed offline, every event stays and the newest wins", async () => {
  const f = setup();
  const code = f.ask();
  await f.answer(code, "A");
  const action = Board.answerAction(() => new Map([[ASKER, "archived"]]), f.w.root, f.w.opts.t3);
  const page = await action({ handle: code, facts: true });
  assert.equal(page.facts.closed.text, "A. Half-up");
  const old = page.facts.closed.at;
  await f.change(code, "B");
  await f.refused(() => action({ handle: code, text: "Something else", change: old }), /was closed again meanwhile: answered by the user at .*: B\. Banker's\. Look at that first/);
  const out = await action({ handle: code, text: "Something else", change: Rec.closing(f.record(code)).at });
  assert.deepEqual([out.ok, out.answer, out.woken], [true, "Something else", false]);
  assert.match(out.wake, /archived/);
  assert.match(Rec.owed(f.record(code), "asker").failed.reason, /archived/, "not delivered, with its reason");
  await f.refused(() => action({ handle: code, text: "x", change: "yesterday" }), /change is the time/);

  // The same request changed on two clones that didn't see each other, each with the mark of its own answer.
  const base = [{ event: "opened", at: "2026-12-23T01:00:00.000Z", by: "coordinator" }, { event: "answered", at: "2026-12-23T01:10:00.000Z", by: "user", text: "A" }, { event: "reminded", at: "2026-12-23T01:11:00.000Z", by: "board", text: Rec.ANSWER_WOKEN }];
  const file = (...events: object[]) => JSON.stringify({ code: "q-abcd", item: "0002", by: "coordinator", kind: "question", text: "t", at: "2026-12-23T01:00:00.000Z", thread: ASKER, doneWhen: "answered", eta: null, events: [...base, ...events] });
  const ours = file({ event: "answered", at: "2026-12-23T02:00:00.000Z", by: "user", text: "B" }, { event: "reminded", at: "2026-12-23T02:20:00.000Z", by: "board", text: Rec.ANSWER_WOKEN });
  const theirs = file({ event: "answered", at: "2026-12-23T02:10:00.000Z", by: "user", text: "C" });
  for (const [x, y] of [[ours, theirs], [theirs, ours]] as const) {
    const r = Rec.parseRecord("requests/q-abcd.json", Rec.mergeRecord("requests/q-abcd.json", x, y));
    assert.deepEqual(Rec.endings(r).map((c: any) => [c.event.text, c.marks.length]), [["A", 1], ["B", 1], ["C", 0]], "the mark of B, written after C was given, isn't C's");
    assert.equal(Rec.answerWoken(r), false, "C is still owed");
  }
});

/** A request file as braid writes it. */
const HEAD = { code: "q-abcd", item: "0002", by: "coordinator", kind: "question", text: "t", at: "2026-12-23T01:00:00.000Z", thread: ASKER, doneWhen: "answered", eta: null };
const recordWith = (events: object[], extra: object = {}): any => Rec.parseRecord("requests/q-abcd.json", JSON.stringify({ ...HEAD, ...extra, events: [{ event: "opened", at: HEAD.at, by: "coordinator" }, ...events] }));
const ANSWER = { event: "answered", at: "2026-12-23T01:10:00.000Z", by: "pm", text: "A. Half-up", reason: "cheaper" };
const OWED = { event: "reminded", at: "2026-12-23T01:10:00.000Z", by: "board", text: "answer to send to the asking thread" };
const WOKEN = { event: "reminded", at: "2026-12-23T01:12:00.000Z", by: "board", text: Rec.ANSWER_WOKEN };
const braid = (status: string): any => ({ number: "0002", brief: { status }, strands: [] });
/** The facts of a request with these readers; by default a thread that did nothing, no PR and an open item. */
const facts = (r: any, reads: object = {}): Promise<any> =>
  answerFacts(r, { thread: async () => ({ status: "completed", updatedAt: "2026-12-23T01:05:00.000Z" }), github: () => ({ status: { state: "ok" }, prs: new Map() }), braid: () => braid("In Progress"), lifecycle: () => new Map(), ...reads });

test("the facts: told or not, worked since, the PR and Done; what can't be read is named as unknown", async () => {
  const not = await facts(recordWith([ANSWER, OWED]));
  assert.deepEqual([not.told, not.worked], [null, "no"]);
  assert.equal(not.lines[0], "answered by the PM at 2026-12-23 01:10Z: A. Half-up (reason: cheaper)");
  assert.ok(not.lines.includes("the agent wasn't told yet") && not.lines.includes("its thread hasn't changed in T3 since"), not.lines.join("\n"));
  assert.ok(!not.lines.includes(UNDOES_NOTHING), "it never had the old answer");
  assert.ok(not.lines.includes("no PR of 0002 found on GitHub; 0002 is not Done"));

  const told = await facts(recordWith([ANSWER, OWED, WOKEN]), { thread: async () => ({ status: "completed", updatedAt: "2026-12-23T01:30:00.000Z" }) });
  assert.deepEqual([told.told, told.worked], [WOKEN.at, "changed"]);
  assert.ok(told.lines.includes("the agent was told at 2026-12-23 01:12Z") && told.lines.includes("its thread last changed in T3 at 2026-12-23 01:30Z: that may be work, a rename or a message") && told.lines.includes(UNDOES_NOTHING), told.lines.join("\n"));

  assert.doesNotMatch(told.lines.join("\n"), /worked since/, "T3 also moves updatedAt for a rename or a message");
  const running = await facts(recordWith([ANSWER, OWED, WOKEN]), { thread: async () => ({ status: "running", updatedAt: WOKEN.at }) });
  assert.ok(running.worked === "yes" && running.lines.includes("its thread is working now"));

  const merged = await facts(recordWith([ANSWER, OWED, WOKEN]), { braid: () => braid("Done"), github: () => ({ status: { state: "ok" }, prs: new Map([["0002", { number: 6, state: "merged", mergedAt: "2026-12-23T01:40:00Z" }]]) }) });
  assert.ok(merged.lines.includes("PR #6 merged at 2026-12-23 01:40Z; 0002 is Done"), merged.lines.join("\n"));

  const blind = await facts(recordWith([ANSWER, OWED, WOKEN]), { thread: async () => null, github: () => ({ status: { state: "unavailable", reason: "x" }, prs: new Map() }) });
  assert.deepEqual([blind.worked, blind.item], ["unknown", { pr: "unknown", done: "unknown" }]);
  assert.ok(blind.lines.includes("unknown whether its thread has worked since: T3 can't be read or doesn't say"));
  assert.ok(blind.lines.includes("unknown whether 0002's PR has merged: GitHub can't be read; unknown whether 0002 is Done"));
  const threw = await facts(recordWith([ANSWER]), { thread: async () => Promise.reject(new Error("x")), github: async () => Promise.reject(new Error("x")), braid: async () => Promise.reject(new Error("x")), lifecycle: async () => Promise.reject(new Error("x")) });
  assert.deepEqual([threw.told, threw.worked, threw.item], ["unknown", "unknown", { pr: "unknown", done: "unknown" }], "an answer without marks: unknown whether it was told");
  assert.equal(await facts(recordWith([])), null, "open");
});

test("the facts of an answer behind a later withdrawal say whether the agent was told that answer", async () => {
  const WITHDRAWN = { event: "withdrawn", at: "2026-12-23T01:20:00.000Z", by: "coordinator", text: "settled" };
  const told = await facts(recordWith([ANSWER, OWED, WOKEN, WITHDRAWN]));
  assert.deepEqual([told.closed.event, told.told], ["withdrawn", WOKEN.at]);
  assert.deepEqual(told.lines.slice(0, 3), ["withdrawn by the coordinator at 2026-12-23 01:20Z: settled", "before that, answered by the PM at 2026-12-23 01:10Z: A. Half-up (reason: cheaper)", "the agent was told at 2026-12-23 01:12Z"]);
  assert.ok(told.lines.includes(UNDOES_NOTHING) && told.lines.at(-1).startsWith("with a new answer the agent is told to stop work"), told.lines.join("\n"));
  const not = await facts(recordWith([ANSWER, OWED, WITHDRAWN]));
  assert.equal(not.told, null);
  assert.ok(not.lines.includes("the agent wasn't told yet") && not.lines.at(-1) === "with a new answer the agent is told that answer", not.lines.join("\n"));
  const never = await facts(recordWith([WITHDRAWN]));
  assert.ok(never.lines.includes("the agent never had an answer"));
});

test("a PR merged a moment ago reads as merged, on the command line and on the board, whatever either read before", async (t) => {
  const f = setup();
  const code = f.ask();
  await f.answer(code, "A");
  // A clock that stands still: an earlier read never gets too old to be shared.
  setGithubClock(() => 0);
  t.after(() => setGithubClock());
  const src = Board.repoSources(f.w.root, f.w.opts.gh, f.w.opts.t3);
  assert.equal(readGithub(f.w.root, f.w.opts.gh).prs.get("0002").state, "open");
  assert.equal((await src.github()).prs.get("0002").state, "open", "the board's last refresh");
  f.w.prs[1]!.state = "MERGED";
  const page = await src.action("answer")({ handle: code, facts: true });
  assert.ok(page.facts.lines.some((l: string) => l.startsWith("PR #6 merged")), page.facts.lines.join("\n"));
  await assert.rejects(f.answer(code, "B"), /\n {2}PR #6 merged/);
  assert.match(await f.change(code, "B"), /\n {2}PR #6 merged/);
});

test("an agent told by another machine's board reads as told, on the command line and on the board", async () => {
  const f = setup();
  const [first, second] = [f.ask(), f.ask()];
  await f.answer(first, "A");
  await f.answer(second, "A");
  const told = (code: string): void => {
    Rec.markAnswerWoken(f.w.worker, code, new Date().toISOString());
    assert.equal(Rec.answerWoken(f.record(code)), false, "this checkout hasn't fetched the mark");
  };
  told(first);
  const page = await Board.answerAction(() => new Map(), f.w.root, f.w.opts.t3)({ handle: first, facts: true });
  assert.ok(page.facts.lines.some((l: string) => l.startsWith("the agent was told at ")), page.facts.lines.join("\n"));
  told(second);
  assert.match(await f.change(second, "B"), /\n {2}the agent was told at /);
});

test("records written before a request could be changed read the same: every kind of closed request, with its marks", () => {
  const mark = (text: string, extra: object = {}) => ({ event: "reminded", at: "2026-12-20T01:12:00.000Z", by: "board", text, ...extra });
  const at = "2026-12-20T01:10:00.000Z";
  const given = { event: "answered", at, by: "user", text: "A" };
  const owedMark = mark("answer to send to the asking thread", { at });
  const rows: [string, object[], string, string | null, boolean, boolean][] = [
    // name, events, state, outcome, woken, owed
    ["answered, no mark", [given], "answered", null, false, false],
    ["answered, owed", [given, owedMark], "answered", null, false, true],
    ["answered, woken", [given, owedMark, mark(Rec.ANSWER_WOKEN)], "answered", null, true, false],
    ["acknowledged", [{ ...given, text: "Acknowledged" }], "answered", "acknowledged", false, false],
    ["dismissed, owed", [{ event: "withdrawn", at, by: "user", text: Rec.DISMISSED }, owedMark], "withdrawn", "dismissed", false, true],
    ["withdrawn", [{ event: "withdrawn", at, by: "coordinator", text: "x" }], "withdrawn", null, false, false],
    ["met", [{ event: "met", at, by: "board", text: "PR #5 merged" }], "met", null, false, false],
    // Two clones closed it before 0194/B, and the replay kept both: no change, and a mark counts wherever it stands.
    ["closed twice", [given, owedMark, mark(Rec.ANSWER_WOKEN), { event: "withdrawn", at: "2026-12-20T02:00:00.000Z", by: "coordinator", text: "x" }], "withdrawn", null, true, false],
  ];
  for (const [name, events, state, outcome, woken, owed] of rows) {
    const r = recordWith(events, { kind: name === "acknowledged" ? "look" : "question" });
    assert.deepEqual([r.state, Rec.outcomeOf(r), Rec.answerWoken(r), Rec.owed(r, "asker") !== null, Rec.changed(r)], [state, outcome, woken, owed, false], name);
  }
});

test("a change made on a clock behind the date cut still reads as a change: the agent is owed it", () => {
  const f = setup();
  const code = Rec.openRequest(f.w.root, { id: "0002", kind: "question", text: "t", at: "2026-12-20T01:00:00.000Z", thread: ASKER }).code;
  const at = "2026-12-20T01:10:00.000Z";
  const tell = { recorder: null, follower: () => undefined };
  Rec.endRequest(f.w.root, code, { state: "answered", who: "user", text: "A", at, tell });
  Rec.markAnswerWoken(f.w.root, code, "2026-12-20T01:11:00.000Z");
  Rec.endRequest(f.w.root, code, { state: "answered", who: "user", text: "B", at: "2026-12-20T02:00:00.000Z", tell }, at);
  const r = f.record(code);
  assert.deepEqual([Rec.closing(r).text, Rec.changed(r), Rec.answerWoken(r), Rec.owed(r, "asker") !== null], ["B", true, false, true]);
});

test("a programme closed twice before answers could be changed reads closed, as it did", () => {
  const record = (day: string) => recordWith([["A. Close", "01:00"], ["B. Not yet", "02:00"]].map(([text, time]) => ({ event: "answered", at: `2026-12-${day}T${time}:00.000Z`, by: "user", text })), { item: "pm/x", kind: "decision", key: "programme-close" });
  assert.equal(closedBy("x", [record("20")])?.at, "2026-12-20T01:00:00.000Z");
  assert.equal(closedBy("x", [record("23")]), null, "a change since then reopens it");
});

test("braid accept --merge refuses while a changed answer on the item isn't delivered, and merges once it is", async () => {
  const f = setup();
  const head = f.w.headOf("braid/0002-story").slice(0, 7);
  const accept = (): Promise<string> => acceptCommand(f.w.root, ["0002", "--head", head, "--merge"], f.w.opts);
  const code = f.ask();
  await f.answer(code, "A");
  await f.change(code, "B");
  const name = Rec.handleOf(f.record(code));
  await assert.rejects(accept(), new RegExp(`0002 not merged: a changed or late answer hasn't reached the thread that asked: ${name} \\(0002\\)`));
  await Rec.markAnswerFailedAsync(f.w.root, code, new Date().toISOString(), "asker", Rec.REASONS.failed);
  await assert.rejects(accept(), new RegExp(`${name} \\(0002, not delivered: ${Rec.REASONS.failed}`));
  assert.equal(f.w.merges.length, 0);
  Rec.markAnswerWoken(f.w.root, code, new Date().toISOString());
  assert.match(await accept(), /merged PR #6/);
  assert.equal(f.w.merges.length, 1);
});

test("braid accept --merge refuses while the requests record can't be fetched", async () => {
  const f = setup();
  const code = f.ask();
  await f.answer(code, "A");
  const head = f.w.headOf("braid/0002-story").slice(0, 7);
  Rec.markAnswerWoken(f.w.worker, code, new Date().toISOString());
  // Only the fetch of the record fails: another process holds its tracking ref.
  writeFileSync(join(f.w.root, ".git", "refs", "remotes", "origin", "braid-requests.lock"), "");
  await assert.rejects(acceptCommand(f.w.root, ["0002", "--head", head, "--merge"], f.w.opts), /not merged: the requests record can't be fetched/);
  assert.equal(f.w.merges.length, 0);
});

test("an answer changed while the merge waits for its turn is seen right before the merge; a first answer holds up nothing", async () => {
  const f = setup();
  const head = f.w.headOf("braid/0002-story").slice(0, 7);
  const code = f.ask();
  await f.answer(code, "A");
  const args = ["0002", "--head", head, "--merge"];
  let polls = 0;
  // GitHub computes the mergeability while the user changes the answer.
  f.w.prs[1]!.mergeable = "UNKNOWN";
  const sleep = async (): Promise<void> => {
    if (polls++ === 0) {
      f.w.prs[1]!.mergeable = "MERGEABLE";
      await f.change(code, "B");
    }
  };
  await assert.rejects(acceptCommand(f.w.root, args, { ...f.w.opts, sleep }), /a changed or late answer hasn't reached/);
  assert.equal(f.w.merges.length, 0);
  const g = setup();
  await g.answer(g.ask(), "A");
  assert.match(await acceptCommand(g.w.root, ["0002", "--head", g.w.headOf("braid/0002-story").slice(0, 7), "--merge"], g.w.opts), /merged PR #6/);
});

test("Close changed to Not yet reopens the programme, and back closes it again", async () => {
  const f = setup();
  git(f.w.root, "branch", "pm/some-work");
  const out = Cmd.askCommand(f.w.root, ["--context", "Every row is done.", "pm/some-work", "finished: close it?", "--kind", "decision", "--key", "programme-close", "--option", "Close", "--option", "Not yet", "--thread", ASKER], f.opts);
  const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(out)}`;
  const closed = (): any => closedBy("some-work", Rec.loadRecord(f.w.root).requests);
  await f.answer(code, "A");
  assert.equal(closed()?.by, "user");
  await f.change(code, "B");
  assert.equal(closed(), null);
  await f.change(code, "A");
  assert.equal(closed()?.at, Rec.closing(f.record(code)).at);
});
