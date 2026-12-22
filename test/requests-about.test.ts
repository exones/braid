import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

// 0183/B: a programme's request says what it is about (`braid ask pm/<slug> --about`), and any request may say the braid can't
// start without it (`--before-start`). Both ride on the request's `opened` event, which an older braid keeps whole when it rewrites the file.

const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");

const FILE = "requests/q-ab12.json";
/** A programme request as this braid writes it. */
const NEW = {
  code: "q-ab12",
  item: "pm/demo",
  kind: "question",
  text: "Which refund rule?",
  by: "pm",
  thread: null,
  to: "user",
  doneWhen: "answered",
  eta: null,
  events: [{ event: "opened", at: "2026-12-21T10:00:00.000Z", by: "pm", about: "0004/B", beforeStart: true }],
};
/** The same request with `opened` carrying other values (`undefined` leaves a field out). */
const withOpened = (fields: Record<string, unknown>) => ({ ...NEW, events: [{ event: "opened", at: "2026-12-21T10:00:00.000Z", by: "pm", ...fields }] });
/** The field list `toFile` wrote before 0183/B: what an older braid writes back when it adds an event. */
const OLDER_FIELDS = ["code", "item", "kind", "text", "context", "options", "words", "key", "by", "thread", "to", "pm", "doneWhen", "pr", "head", "eta", "events", "queue"];
const olderRewrite = (file: Record<string, unknown>, event: object): string =>
  JSON.stringify(Object.fromEntries([...OLDER_FIELDS.flatMap((k) => (k in file ? [[k, file[k]]] : [])), ["events", [...(file["events"] as object[]), event]]]));

test("about and beforeStart round-trip on the record, and are written only when given", () => {
  const read = Rec.parseRecord(FILE, JSON.stringify(NEW));
  assert.deepEqual([read.about, read.beforeStart], ["0004/B", true]);
  const written = JSON.parse(Rec.mergeRecord(FILE, JSON.stringify(NEW), JSON.stringify(NEW)));
  assert.deepEqual([written.events[0].about, written.events[0].beforeStart], ["0004/B", true]);
  assert.ok(!("about" in written) && !("beforeStart" in written), "not top-level fields: an older braid would drop those");
  const plain = Rec.parseRecord(FILE, JSON.stringify(withOpened({})));
  assert.ok(!("about" in plain) && !("beforeStart" in plain), "no empty fields on a record without them");
  for (const row of ["0004", "P82", "0004/AB"]) {
    assert.equal(Rec.parseRecord(FILE, JSON.stringify(withOpened({ about: row }))).about, row);
  }
});

test("an older braid's rewrite keeps about and beforeStart: they ride on the opened event, which it writes back whole", () => {
  const rewritten = olderRewrite(NEW, { event: "reminded", at: "2026-12-21T11:00:00.000Z", by: "board", text: "nudged" });
  const read = Rec.parseRecord(FILE, rewritten);
  assert.equal(read.state, "open");
  assert.equal(read.events.length, 2);
  assert.deepEqual([read.about, read.beforeStart], ["0004/B", true]);
});

test("a malformed about or beforeStart is left out; the request is kept", () => {
  for (const about of ["4", "0004/b", "P", "p12", "0004 ", 12, null, ["0004"]]) {
    const read = Rec.parseRecord(FILE, JSON.stringify(withOpened({ about, beforeStart: "yes" })));
    assert.equal(read.code, "q-ab12", String(about));
    assert.ok(!("about" in read) && !("beforeStart" in read), String(about));
  }
});

test("two events written on two clones and replayed: about and beforeStart survive mergeRecord, whichever side lost them", () => {
  const ours = JSON.stringify({ ...NEW, events: [...NEW.events, { event: "eta", at: "2026-12-21T10:30:00.000Z", by: "pm", text: "2026-12-22T09:00:00.000Z" }] });
  // The remote's copy was rewritten by an older braid: only its field list, the events as they were.
  const theirs = olderRewrite(NEW, { event: "reminded", at: "2026-12-21T10:20:00.000Z", by: "board", text: "nudged" });
  for (const [a, b] of [[ours, theirs], [theirs, ours]] as const) {
    const merged = Rec.parseRecord(FILE, Rec.mergeRecord(FILE, a, b));
    assert.deepEqual([merged.about, merged.beforeStart, merged.events.map((e: { event: string }) => e.event)], ["0004/B", true, ["opened", "reminded", "eta"]]);
  }
});

/** A project with programme `demo` (rows P1 → 0001, P2 without a braid) on its plan branch. */
function project() {
  const w = world();
  const plan = ["---", "programme: demo", "title: Demo", "goal: g", "state: running", "thread: thread-pm-12345678", "rows:", "  - P1 | 0001 | Alpha | running", "  - P2 | - | Later | planned", "---", ""].join("\n");
  git(w.root, "switch", "-q", "-c", "pm/demo");
  mkdirSync(join(w.root, "pm"), { recursive: true });
  writeFileSync(join(w.root, "pm", "demo.md"), plan);
  git(w.root, "add", "pm/demo.md");
  git(w.root, "commit", "-q", "-m", "docs(pm): plan");
  git(w.root, "switch", "-q", "-");
  return w;
}
const record = (root: string, out: string): any => {
  const code = `q-${/^[a-z]+-[a-z]+-([a-z0-9]{4,})\b/.exec(out)?.[1] ?? assert.fail(`no code in: ${out}`)}`;
  return Rec.loadRecord(root).requests.find((r: any) => r.code === code) ?? assert.fail(`no ${code}`);
};
const ask = (root: string, args: string[]): string => Cmd.askCommand(root, ["--context", "Why.", ...args], { env: {} });

test("braid ask pm/<slug> --about stores the braid, strand or row it names; braid requests shows it", () => {
  const w = project();
  for (const [given, stored] of [["0001", "0001"], ["1/a", "0001/A"], ["p2", "P2"]] as const) {
    const out = ask(w.root, ["pm/demo", `About ${given}`, "--about", given]);
    assert.match(out, new RegExp(`\\nabout ${stored.replace("/", "\\/")}\\n`), given);
    assert.equal(record(w.root, out).about, stored);
  }
  const out = ask(w.root, ["0001/A", "Before the parser", "--before-start"]);
  assert.equal(record(w.root, out).beforeStart, true);
  assert.match(out, /before start: shown while its braid is queued, held or not started/);
  const listed = Cmd.requestsCommand(w.root, [], { env: {} });
  assert.match(listed, /about 0001\/A {2}/);
  assert.match(listed, /about P2 {2}/);
  assert.match(listed, /before start {2}Before the parser/);
});

test("braid ask refuses an --about naming nothing it has, and --about on a braid's request; nothing is opened", () => {
  const w = project();
  const before = Rec.loadRecord(w.root).requests.length;
  const refusals: [string[], RegExp][] = [
    [["pm/demo", "x", "--about", "0009"], /--about 0009: no braid 0009; nothing opened/],
    [["pm/demo", "x", "--about", "0001/Z"], /--about 0001\/Z: braid 0001 has no strand 0001\/Z; nothing opened/],
    [["pm/demo", "x", "--about", "P9"], /--about P9: pm\/demo's plan has no row P9; nothing opened/],
    [["pm/demo", "x", "--about", "alpha"], /--about is a braid \(0004\), a strand \(0004\/B\) or a row of the programme's plan \(P12\); got: alpha; nothing opened/],
    [["0001", "x", "--about", "0001"], /--about is for a programme's request/],
  ];
  for (const [args, message] of refusals) {
    assert.throws(() => ask(w.root, args), message, args.join(" "));
  }
  assert.equal(Rec.loadRecord(w.root).requests.length, before, "nothing opened");
});

test("without --about a programme's request is its own, and the line suggests the one braid or row its text names", () => {
  const w = project();
  const named = ask(w.root, ["pm/demo", "Should 0001 ship before P2?"]);
  assert.match(named, /about: the programme itself \(no --about\)/);
  assert.doesNotMatch(named, /the text names/, "two named: no suggestion");
  assert.equal(record(w.root, named).about, undefined);
  const one = ask(w.root, ["pm/demo", "Can 0001/A take the cache too?"]);
  assert.match(one, /the text names 0001\/A: if it is about 0001\/A, withdraw it \(braid withdraw [a-z]+-[a-z]+-[a-z0-9]+ --why "about 0001\/A"\) and ask again with --about 0001\/A/);
  const unknown = ask(w.root, ["pm/demo", "Ship by 2026 or 0042?"]);
  assert.doesNotMatch(unknown, /the text names/, "a number that is no braid of the project is not suggested");
});
