import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Finishing a programme (0086/G): the close is a request on `pm/<slug>` (who and when), the panel's Held and Finished groups,
// and a row's state read from its braid's lane. Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const { planOf }: any = await load("../dist/board/plans.js");
const { parsePlan, shownState, planNotes }: any = await load("../dist/braids/plan.js");
const programme: any = await load("../dist/board/programme.js");
const signals: any = await load("../dist/board/signals.js");
const message: any = await load("../dist/notify/message.js");
const { programmeCommand, closeAction }: any = await load("../dist/commands/programme.js");
const { askCommand, answerCommand }: any = await load("../dist/commands/requests.js");
const { loadRecord }: any = await load("../dist/braids/requests.js");
const loadRequests = (root: string): any[] => loadRecord(root).requests;
const { closedBy } = await load("../dist/braids/close.js");
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const NOW = new Date("2026-12-06T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const PM = "11111111-aaaa-4bbb-8ccc-222222222222";

const scratch = mkdtempSync(join(tmpdir(), "braid-programme-close-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
};
const planText = (rows: string[], extra: string[] = ["state: running"]): string => ["---", "programme: working-product", "title: W", "goal: G", `thread: ${PM}`, ...extra, "rows:", ...rows, "---", ""].join("\n");
const ROWS = ["  - P1 | 0001 | One | done", "  - P2 | 0002 | Two | done"];

/** A project whose branch pm/working-product holds the plan. */
function project(text = planText(ROWS)): string {
  const root = mkdtempSync(join(scratch, "p-"));
  git(root, "init", "-q", "-b", "main");
  writeFileSync(join(root, "BRAID.md"), "---\nmain: main\n---\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "checkout", "-q", "-b", "pm/working-product");
  mkdirSync(join(root, "pm"), { recursive: true });
  writeFileSync(join(root, "pm/working-product.md"), text);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "checkout", "-q", "main");
  return root;
}

const card = (id: string, lane: string, extra: object = {}): any => ({ id, title: `B ${id}`, lane, running: false, activity: null, pause: null, pm: null, need: null, pmAsk: null, asks: [], strands: [], ...extra });
const t3 = (): any => ({ status: { state: "ok" }, threads: new Map(), states: new Map([[PM, "idle"]]), links: new Map() });
const gh = (): any => ({ status: { state: "ok" } });
/** One programme read at NOW; `closed` are the closed requests of the record, `requests` the open programme ones. */
function one(opts: { text?: string; cards?: any[]; closed?: any[]; requests?: any[]; pauses?: Map<string, any> } = {}): any {
  const clock = signals.brokeClock({}, NOW);
  const sig = { now: NOW, requests: new Map(), programmes: opts.requests ?? [], closed: opts.closed ?? [], pauses: opts.pauses ?? new Map(), alarm: clock.alarm, nudged: clock.nudged };
  const read = planOf("working-product", "pm/working-product", opts.text ?? planText(ROWS));
  return programme.toProgrammes("agento", [read], opts.cards ?? [card("0001", "Done"), card("0002", "Done")], t3(), sig, gh(), [])[0];
}
const closeRequest = (who: string, text = "Close", extra: object = {}): any => ({
  code: "q-aaaa", id: "pm/working-product", by: "pm", kind: "decision", text: "working-product is finished: close it?", key: "programme-close", at: ago(30), thread: PM, doneWhen: "answered", eta: null, state: "answered",
  events: [{ event: "opened", at: ago(30), by: "pm" }, { event: "answered", at: ago(5), by: who, text }], ...extra,
});

test("braid programme close records the user's close with who and when: one request, and a second close is refused", () => {
  const root = project();
  const out = programmeCommand(root, ["close", "working-product"], NOW);
  assert.match(out, /^working-product closed by user at 2026-12-06T12:00:00.000Z/);
  const all = loadRequests(root);
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].id, all[0].key, all[0].state], ["pm/working-product", "programme-close", "answered"]);
  assert.deepEqual(closedBy("working-product", all), { by: "user", at: NOW.toISOString() });
  assert.throws(() => programmeCommand(root, ["close", "working-product"], NOW), /already closed \(by user at 2026-12-06T12:00:00.000Z\)/);
  assert.equal(loadRequests(root).length, 1, "a refused close writes nothing");
  assert.throws(() => programmeCommand(root, ["close", "nothing"], NOW), /no programme nothing/);
  assert.throws(() => programmeCommand(root, ["close", "working-product", "--by", "coordinator"], NOW), /--by is user or pm/);
  const pm = project();
  programmeCommand(pm, ["close", "working-product", "--by", "pm"], NOW);
  assert.equal(closedBy("working-product", loadRequests(pm))?.by, "pm", "--by names who");
});

test("an answered close question is the close: the same single request, its answer's who and when", () => {
  const root = project();
  askCommand(root, ["--context", "Every row is done.", "pm/working-product", "working-product is finished: close it?", "--kind", "decision", "--key", "programme-close", "--option", "Close", "--option", "Not yet", "--thread", PM], { now: () => new Date(NOW.getTime() - 600_000) });
  assert.equal(closedBy("working-product", loadRequests(root)), null, "open: not closed yet");
  answerCommand(root, root, ["pm/working-product", "A", "--from", "user"], { now: () => NOW });
  const all = loadRequests(root);
  assert.equal(all.length, 1, "one request");
  assert.equal(closedBy("working-product", all)?.by, "user");
  // Not yet is no close.
  const later = project();
  askCommand(later, ["--context", "Every row is done.", "pm/working-product", "finished: close it?", "--kind", "decision", "--key", "programme-close", "--option", "Close", "--option", "Not yet", "--thread", PM], { now: () => new Date(NOW.getTime() - 600_000) });
  answerCommand(later, later, ["pm/working-product", "B", "--from", "user"], { now: () => NOW });
  assert.equal(closedBy("working-product", loadRequests(later)), null);
  // braid programme close answers an open question instead of opening another one.
  const open = project();
  askCommand(open, ["--context", "Every row is done.", "pm/working-product", "finished: close it?", "--kind", "decision", "--key", "programme-close", "--option", "Close", "--thread", PM], { now: () => new Date(NOW.getTime() - 600_000) });
  assert.match(programmeCommand(open, ["close", "working-product"], NOW), /answered the PM's close question/);
  assert.equal(loadRequests(open).length, 1);
});

test("the card's Close action records the close as the user's; refused while a row isn't done", async () => {
  const root = project();
  const closing = closeAction(root, () => NOW);
  const board = (p: object) => async () => ({ programmes: [{ slug: "working-product", thread: PM, asks: [], section: "working", closed: null, closable: true, ...p }] }) as any;
  await assert.rejects(closing({}, board({})), /needs \{ programme \}/);
  await assert.rejects(closing({ programme: "other" }, board({})), /no programme other/);
  await assert.rejects(closing({ programme: "working-product" }, board({ closable: false })), /still has rows that aren't done/);
  assert.equal(loadRequests(root).length, 0);
  await closing({ programme: "working-product" }, board({}));
  assert.deepEqual(closedBy("working-product", loadRequests(root)), { by: "user", at: NOW.toISOString() });
  await assert.rejects(closing({ programme: "working-product" }, board({ closed: { by: "user", at: NOW.toISOString() } })), /already closed/);
});

test("a programme with every row done offers Close but stays Working until closed; a closed one reads finished with who and when", () => {
  const open = one();
  assert.deepEqual([open.section, open.closable, open.closed, open.done, open.total], ["working", true, null, 2, 2]);
  const closed = one({ closed: [closeRequest("user")] });
  assert.equal(closed.section, "finished");
  assert.deepEqual(closed.closed, { by: "user", at: ago(5) });
  assert.equal(closed.closable, false);
  assert.equal(one({ closed: [closeRequest("user", "Not yet")] }).section, "working", "Not yet closes nothing");
  assert.equal(one({ closed: [closeRequest("user", "Close", { id: "pm/other" })] }).section, "working", "another programme's close");
  assert.equal(one({ cards: [card("0001", "Done"), card("0002", "In Progress")] }).closable, false, "a row still runs");
  // An older plan's own state: done reads finished, with no record.
  const old = one({ text: planText(ROWS, ["state: done"]) });
  assert.deepEqual([old.section, old.closed], ["finished", null]);
  // Stopped leaves the panel as before.
  assert.equal(one({ text: planText(ROWS, ["state: stopped"]) }).section, null);
});

test("a finished programme stops stalls, nudges, forwards and pushes as done did", () => {
  const stalled = (closed: any[]) => {
    const clock = signals.brokeClock({ "agento/working-product pm stalled": ago(25), "agento/working-product pm stalled nudged": ago(11) }, NOW);
    const sig = { now: NOW, requests: new Map(), programmes: [], closed, pauses: new Map(), alarm: clock.alarm, nudged: clock.nudged };
    return programme.toProgrammes("agento", [planOf("working-product", "pm/working-product", planText(ROWS))], [card("0001", "Done"), card("0002", "Done")], t3(), sig, gh(), [])[0];
  };
  assert.equal(stalled([]).need?.kind, "stalled", "open: the PM stopped and nothing runs");
  const done = stalled([closeRequest("user")]);
  assert.deepEqual([done.need, done.forwards, done.asks], [null, [], []]);
  assert.equal(programme.livePm(done), false);
  const board = { repo: "agento", programmes: [done], braids: [], questions: [] } as any;
  assert.deepEqual(message.pushesOf(board).filter((p: any) => /working-product/.test(p.title)), [], "no push");
});

test("section: held (every open braid paused or held, or a plan hold with no open braid), working, finished", () => {
  const pause = { braid: "0001", reason: "hold", words: "freeze", provider: null, at: ago(5), by: "user", thread: PM };
  const heldCards = [card("0001", "Held", { pause: { record: {} } }), card("0002", "Done")];
  assert.equal(one({ cards: heldCards, pauses: new Map([["0001", pause]]) }).section, "held", "every open braid held");
  const limit = { ...pause, reason: "limit", provider: "claude" };
  assert.equal(one({ cards: heldCards, pauses: new Map([["0001", limit]]) }).section, "held", "paused for a limit");
  const text = planText(ROWS, ["state: running", "hold: 2026-12-06T10:00:00Z wait for the account"]);
  const bare = one({ text, cards: [card("0001", "Done"), card("0002", "Done")] });
  assert.equal(bare.section, "held", "a plan hold with no open braid, read as held");
  assert.equal(bare.closable, true, "…and every row is done");
  assert.equal(one({ cards: [card("0001", "In Progress"), card("0002", "Done")] }).section, "working");
  assert.equal(one({ cards: heldCards, pauses: new Map([["0001", pause]]), requests: [{ id: "pm/working-product", kind: "question", by: "pm", text: "A or B?", at: ago(2), thread: PM }] }).section, "needs", "a question beats held");
  assert.equal(one({ cards: heldCards, pauses: new Map([["0001", pause]]), closed: [closeRequest("user")] }).section, "finished");
});

test("a row takes its state from its braid's lane; only dropped is kept by hand (0162/D)", () => {
  const row = (state: string, braid: string | null = "0001"): any => ({ row: "P1", braid, title: "T", state });
  const table: [string | null, string][] = [["Done", "done"], ["Held", "held"], ["Queued", "queued"], ["In Progress", "running"], ["To Do", "planned"]];
  for (const [lane, state] of table) {
    assert.equal(shownState(row("planned"), lane), state, `lane ${lane}`);
    assert.equal(shownState(row("done"), lane), state, `a hand-kept done doesn't beat lane ${lane}`);
  }
  assert.equal(shownState(row("dropped"), "In Progress"), "dropped");
  // The older words read as their new ones ("Already decided" 18); the section and the dropped mark come from the braid's card.
  assert.deepEqual(parsePlan(planText(["  - P1 | 0001 | One | stopped", "  - P2 | 0002 | Two | waiting on user", "  - P3 | 0003 | Three | ready to merge"]), "pm/x.md").rows.map((r: any) => [r.state, r.old]), [["dropped", "stopped"], ["running", "waiting on user"], ["running", "ready to merge"]], "the older words parse and read as the new ones");
  assert.equal(shownState(row("planned"), "To Do", "Backlog"), "backlog");
  assert.equal(shownState(row("done"), "To Do", "Planned"), "planned");
  assert.equal(shownState(row("done"), "Done", null, true), "dropped", "a dropped braid reads dropped, not done");
  assert.equal(shownState(row("backlog", null), null), "backlog", "a row with no braid reads backlog or planned as written");
  assert.equal(shownState(row("running", null), null), "planned", "no braid reads planned");
  assert.equal(shownState(row("done", null), null), "planned");
  assert.equal(shownState(row("done"), null), "done", "a braid not on the board keeps the plan's state (an older plan still reads)");
  // The programme's counts come from the same derivation.
  const p = one({ text: planText(["  - P1 | 0001 | One | done", "  - P2 | 0002 | Two | planned", "  - P3 | - | Three | dropped", "  - P4 | - | Four | done"]), cards: [card("0001", "In Progress"), card("0002", "Done")] });
  assert.deepEqual(p.rows.map((r: any) => r.state), ["running", "done", "dropped", "planned"]);
  assert.deepEqual([p.done, p.total], [1, 3], "dropped isn't counted; a hand-kept done with no braid reads planned");
});

test("braid check --plan notes a hand-kept state that disagrees, and still passes", () => {
  const plan = parsePlan(planText(["  - P1 | 0001 | One | done", "  - P2 | 0002 | Two | planned", "  - P3 | - | Three | done", "  - P4 | 0003 | Four | stopped", "  - P5 | 0004 | Five | waiting on user", "  - P6 | 0005 | Six | ready to merge"]), "pm/x.md");
  const notes = planNotes(plan, new Map([["0001", false], ["0002", true]]));
  assert.deepEqual(notes, ["row P1 says done but braid 0001 is not Done: the board reads it from the braid's lane", "row P2 says planned but braid 0002 is Done: the board reads it done", "row P3 says done but names no braid: the board reads it planned", "row P4 says stopped, an older state: the board reads it dropped; write dropped", "row P5 says waiting on user, an older state: the board reads it running (what waits for you shows on the braid's card); write running", "row P6 says ready to merge, an older state: the board reads it running (what waits for you shows on the braid's card); write running"]);
  assert.deepEqual(planNotes(plan, null), ["row P3 says done but names no braid: the board reads it planned", "row P4 says stopped, an older state: the board reads it dropped; write dropped", "row P5 says waiting on user, an older state: the board reads it running (what waits for you shows on the braid's card); write running", "row P6 says ready to merge, an older state: the board reads it running (what waits for you shows on the braid's card); write running"], "braids unknown: only rows without a braid and the older words");
  const root = mkdtempSync(join(scratch, "check-"));
  git(root, "init", "-q", "-b", "main");
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put("braids/0001-a/brief.md", "---\nid: '0001'\ntitle: \"T\"\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  put("plan.md", planText(["  - P1 | 0001 | One | planned", "  - P2 | - | Two | planned"]));
  const out = spawnSync(process.execPath, [cli, "check", "--plan", "plan.md"], { cwd: root, encoding: "utf8" });
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /^plan OK: pm\/working-product/);
  assert.match(out.stderr, /^note: plan\.md: row P1 says planned but braid 0001 is Done: the board reads it done\n$/);
});

test("braid check --plan warns when next is over 120 characters, and still passes", () => {
  const root = mkdtempSync(join(scratch, "next-"));
  git(root, "init", "-q", "-b", "main");
  const run = (length: number) => {
    writeFileSync(join(root, "plan.md"), planText(["  - P1 | - | One | planned"]).replace("---\n", `---\nnext: ${"a".repeat(length)}\n`));
    return spawnSync(process.execPath, [cli, "check", "--plan", "plan.md"], { cwd: root, encoding: "utf8" });
  };
  const long = run(121);
  assert.equal(long.status, 0, long.stderr);
  assert.match(long.stderr, /^warning: plan\.md: next is 121 characters/);
  const fits = run(120);
  assert.equal(fits.status, 0, fits.stderr);
  assert.equal(fits.stderr, "");
});

test("a programme closed by the request record isn't live: the unnamed PM checker and a forward through the PM follow the other one", async () => {
  const pm: any = await load("../dist/board/pm.js");
  const other = planOf("other", "pm/other", planText(["  - P1 | 0003 | Three | running"]).replace("programme: working-product", "programme: other"));
  const first = planOf("working-product", "pm/working-product", planText(ROWS));
  const stalledOther = (closed: any[]) => {
    const key = "agento/other pm stalled";
    const clock = signals.brokeClock({ [key]: ago(25), [`${key} nudged`]: ago(11) }, NOW);
    const sig = { now: NOW, requests: new Map(), programmes: [], closed, pauses: new Map(), alarm: clock.alarm, nudged: clock.nudged };
    // A checker whose title names neither slug nor braid belongs to the project's only live programme.
    const t = { ...t3(), pmChecks: ["some check"] };
    const list = programme.toProgrammes("agento", [first, other], [card("0001", "Done"), card("0002", "Done"), card("0003", "To Do")], t, sig, gh(), []);
    return list.find((p: any) => p.slug === "other").need?.kind === "stalled";
  };
  assert.equal(stalledOther([]), true, "two live programmes: the unnamed checker is nobody's, so the idle one stalls");
  assert.equal(stalledOther([closeRequest("user")]), false, "one is closed: the other is the only live programme and owns the checker");
  assert.equal(pm.runByProgramme([first], "0001"), true);
  assert.equal(pm.runByProgramme([first], "0001", [closeRequest("user")]), false, "a closed programme doesn't run its braids' forwards");
});

test("closing a programme with rows that aren't done closes it and names them", () => {
  const root = project(planText(["  - P1 | 0001 | One | done", "  - P2 | 0002 | Two | running", "  - P3 | 0003 | Three | dropped"]));
  const out = programmeCommand(root, ["close", "working-product"], NOW);
  assert.match(out, /^working-product closed by user/);
  assert.match(out, /warning: 1 row isn't recorded done: P2 0002 Two\n/);
});

/** A project whose plan marks every row done, while braid 0002 is recorded `status`. */
function markedDone(status: string): string {
  const root = project();
  mkdirSync(join(root, "braids/0002-two"), { recursive: true });
  writeFileSync(join(root, "braids/0002-two/brief.md"), `---\nid: '0002'\ntitle: "Two"\nstatus: ${status}\nlabels: ["kind:task", "tier:S"]\ndependencies: []\n---\n\n## Goal\n\nG\n`);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "braid");
  return root;
}

test("a row the plan marks done is named when its braid still runs", () => {
  const out = programmeCommand(markedDone("Working"), ["close", "working-product"], NOW);
  assert.match(out, /warning: P2 0002 Two: the plan marks it done, but the record says Working\n/);
  assert.doesNotMatch(out, /recorded done/);
});

// The record lacks the merged PR, so the braid reads what it read before it; no GitHub read, so the line says what the record says.
test("a row the plan marks done is named with the record's status when the record lacks its merged PR", () => {
  const out = programmeCommand(markedDone("Planned"), ["close", "working-product"], NOW);
  assert.match(out, /warning: P2 0002 Two: the plan marks it done, but the record says Planned\n/);
  assert.doesNotMatch(out, /recorded done/);
});
