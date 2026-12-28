import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, load, world } from "./support/done-fixtures.ts";

// 0202: the question stands above its context; an option's own letter shows once; a long context needs labelled parts; a
// programme is in Needs You only for an active request.
/* eslint-disable @typescript-eslint/no-explicit-any */
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const list: any = await load("../../dist/board/question-list.js");
const model: any = await load("../../dist/board/model.js");
const plans: any = await load("../../dist/board/plans.js");
const programme: any = await load("../../dist/board/programme.js");
const holds: any = await load("../../dist/braids/holds.js");
const signals: any = await load("../../dist/board/signals.js");

const web = fileURLToPath(new URL("../web", import.meta.url));
const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");
const out = mkdtempSync(join(tmpdir(), "braid-question-first-"));
after(() => rmSync(out, { recursive: true, force: true }));
await build({
  configFile: false,
  root: web,
  logLevel: "error",
  plugins: [
    react(),
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("question-first-entry") ? "\0entry" : null),
      load: (id) =>
        id === "\0entry"
          ? `export { Opened, QuestionsPanel } from ${JSON.stringify(join(web, "src/Questions.tsx").replaceAll("\\", "/"))}; export { ContextBox } from ${JSON.stringify(join(web, "src/Md.tsx").replaceAll("\\", "/"))}; export { RequestChip, QuestionsContext } from ${JSON.stringify(join(web, "src/RequestChip.tsx").replaceAll("\\", "/"))}; export { MenuBody, BringBackButton } from ${JSON.stringify(join(web, "src/Snooze.tsx").replaceAll("\\", "/"))}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";`
          : null,
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "question-first-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: store });
const app: any = await import(new URL(`file:///${join(out, "app.mjs").replaceAll("\\", "/")}`).href);
const { createElement: h, renderToStaticMarkup, Tooltip } = app;

const NOW = new Date("2026-12-21T12:00:00Z");

test("the roomy card draws the question, then the context, then the options; an option's own letter shows once", () => {
  const q = { code: "q-n001", handle: "calm-heron-n001", id: "0001", project: "shop", programme: null, about: null, inactive: null, snoozed: null, back: null, badge: null, blocks: [], escalated: null, held: null, note: null, age: "1h", kind: "decision", act: "decide", rank: "none", text: "Which-rounding-rule?", who: "coordinator of 0001", context: "**Where**: the refunds report\n**What this is about**: it rounds twice", options: ["A: half-up", "Banker's", "A new rule"], link: null, t3: false, pr: null, merge: null, owner: { programme: null, braid: "0001", title: "Refunds" } };
  const html: string = renderToStaticMarkup(h(Tooltip.Provider, null, h(app.Opened, { q, onSend: () => {}, onClose: () => {}, onDone: () => {}, refresh: () => {} })));
  const at = (s: string): number => {
    const i = html.indexOf(s);
    assert.ok(i >= 0, `no ${s} in ${html}`);
    return i;
  };
  assert.ok(at("Which-rounding-rule?") < at("Context") && at("Context") < at("half-up"), "question, context, options");
  assert.ok(!html.includes("A: half-up"), "the letter is beside it, not in it");
  at("A new rule");
  // A line that opens with a bold label is its own paragraph.
  assert.equal(html.match(/<p>/g)?.length, 2);
  // Both spellings of bold open a part, as the command's rule reads them.
  const under: string = renderToStaticMarkup(h(app.ContextBox, { text: "__Where__: here\n__What__: that" }));
  assert.equal(under.match(/<p>/g)?.length, 2, under);
  // An old context of one paragraph shows whole.
  const old: string = renderToStaticMarkup(h(app.ContextBox, { text: "One long **bold** line\nand its second line." }));
  assert.ok(old.includes("and its second line.") && old.match(/<p>/g)?.length === 1, old);
});

test("an option's own letter is dropped only when it is its own letter; the stored text and the answer stay", () => {
  assert.equal(list.withoutOwnLetter("A: both directions", "A"), "both directions");
  assert.equal(list.withoutOwnLetter("B) one way", "B"), "one way");
  assert.equal(list.withoutOwnLetter("(C) neither", "C"), "neither");
  for (const kept of ["A - B testing", "A — B testing", "A new plan", "A.I. does it", "B: the other option", "Both", "A:"]) {
    assert.equal(list.withoutOwnLetter(kept, "A"), kept);
  }
  const r = { options: ["A: both directions", "Only one"] };
  assert.deepEqual(Rec.optionLines(r), ["A. both directions", "B. Only one"]);
  assert.equal(Rec.optionAnswer(r, "A"), "A. A: both directions", "recorded as before");
  assert.equal(list.onceLettered("A. A: both directions"), "A. both directions");
  assert.equal(list.onceLettered("A. A new plan"), "A. A new plan");
});

test("a long context without a bold label is refused by ask and handover with the layout, and nothing is stored; labelled and short ones pass", async () => {
  const w = world();
  const long = `${"one long paragraph of facts. ".repeat(20)}`;
  const layout = /^UsageError: braid (ask|handover): the context has \d+ characters and no bold label.*nothing opened\. Write it like this:\n\n\*\*Where\*\*/s;
  const ask = (context: string): string => Cmd.askCommand(w.root, ["0002", "Which rule?", "--thread", "thread-t-12345678", "--context", context], w.opts);
  assert.throws(() => ask(long), layout);
  await assert.rejects(Cmd.handoverCommand(w.root, ["0002", "--head", "abc1234", "--context", long], w.opts), layout);
  assert.deepEqual(Rec.loadRecord(w.root).requests, []);
  ask("short and plain");
  ask(`**Where**: shop\n\n${long}`);
  ask(`Intro.\n\n- **What was checked:** ${long}`);
  assert.equal(Rec.loadRecord(w.root).requests.length, 3);
  // What braid's own code opens goes straight to the record.
  Rec.openRequest(w.root, { id: "0002", kind: "question", text: "own", context: long, at: NOW.toISOString(), thread: null });
  assert.equal(Rec.loadRecord(w.root).requests.length, 4);
});

const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
let n = 0;
const req = (id: string, extra: object = {}): any => Rec.newRecord({ id, kind: "question", text: `a question on ${id}`, at: ago(10), thread: null, code: `q-p${String((n += 1)).padStart(3, "0")}`, ...extra });
const item = (id: string, status: string) => ({ id, title: `Braid ${id}`, status, labels: [], dependencies: [], order: null, delivery: null, body: "" });
const braid = (number: string, status: string): any => ({ logs: [], hasReport: false, number, folder: `braids/${number}-a`, brief: item(number, status), strands: [] });
const BRAIDS = [braid("0010", "In Progress"), braid("0011", "To Do"), braid("0012", "To Do")];
const RUN = plans.planOf("run", "pm/run", ["---", "programme: run", "title: run", "goal: g", "state: running", "rows:", "  - P1 | 0010 | Ten | running", "  - P2 | 0011 | Eleven | planned", "  - P3 | 0012 | Twelve | queued", "queue:", "  - 0012", "---", ""].join("\n"));
const t3: any = { status: { state: "ok" }, threads: new Map(), states: new Map(), links: new Map(), coordinators: new Map([["0010", { id: "c-10", link: null, provider: null, model: null }]]) };
const board = (open: any[]): any => {
  const mine = open.filter((r) => !r.id.startsWith("pm/"));
  const sig = { now: NOW, requests: new Map(mine.map((r) => [r.id, r])), asks: new Map(), open: mine, programmes: open.filter((r) => r.id.startsWith("pm/")), plans: [RUN], pauses: holds.withHolds([RUN], new Map(), NOW), closed: [], waits: [], alarm: signals.brokeClock({}, NOW).alarm };
  return model.toBoard("agento", BRAIDS, { status: { state: "ok" }, prs: new Map() }, t3, sig);
};
const pm = (about: string, extra: object = {}) => req("pm/run", { by: "pm", about, ...extra });

test("a programme is in Needs You only for an active request; a Not active one stays on the card, as not active", () => {
  const section = (open: any[]) => board(open).programmes[0].section;
  for (const about of ["0012", "0011", "P3"]) {
    const p = board([pm(about)]).programmes[0];
    assert.deepEqual([p.section, p.need, p.asks.length], ["working", null, 1], about);
  }
  assert.equal(section([pm("0010")]), "needs", "an active question");
  assert.equal(section([pm("0012", { beforeStart: true })]), "needs", "before start stays");
  assert.equal(section([pm("0012"), pm("0010")]), "needs", "one active beside a Not active one");
  const forwarded = (id: string) => req(id, { events: undefined, to: "pm" });
  const through = (id: string) => ({ ...forwarded(id), forwarded: ago(5), events: [...forwarded(id).events, { event: "forwarded", at: ago(5), by: "pm" }] });
  assert.equal(section([through("0010")]), "needs", "a forwarded one");
  const queued = board([through("0012")]).programmes[0];
  assert.deepEqual([queued.section, queued.forwards[0]?.inactive], ["working", true]);
});

test("the programme card's chip counts its Not active requests when it has nothing else", () => {
  const b = board([pm("0012")]);
  const questions = b.questions.map((q: any) => ({ ...q, project: "agento" }));
  const chip: string = renderToStaticMarkup(h(app.QuestionsContext.Provider, { value: questions }, h(app.RequestChip, { owner: { programme: "agento/run" }, emptyText: "No open requests" })));
  assert.ok(chip.includes("❓ 1 · not active") && chip.includes("qprogramme="), chip);
});

test("a programme filter with nothing active unfolds Not active in the panel", () => {
  const questions = board([pm("0012")]).questions.map((q: any) => ({ ...q, project: "agento" }));
  const panel = (search: string): string => {
    (globalThis as any).location.search = search;
    const props = { questions, decided: [], open: true, setOpen: () => {}, refresh: () => {}, phone: false, width: { now: 400, max: 800, set: () => {} }, projects: ["agento"] };
    return renderToStaticMarkup(h(Tooltip.Provider, null, h(app.QuestionsPanel, props)));
  };
  assert.ok(!panel("").includes("a question on pm/run"), "folded without a filter");
  assert.ok(panel("?qprogramme=agento/run").includes("a question on pm/run"));
  (globalThis as any).location.search = "";
});

// A PM idle for ten minutes and nudged ten minutes ago: a stall shows now.
const PM_THREAD = "thread-pm-12345678";
const stalling = (open: any[], lines: string[] = ["state: running"], waits: any[] = []): any => {
  const read = plans.planOf("run", "pm/run", ["---", "programme: run", "title: run", "goal: g", `thread: ${PM_THREAD}`, ...lines, "rows:", "  - P3 | 0012 | Twelve | queued", "queue:", "  - 0012", "---", ""].join("\n"));
  const idle = { ...t3, states: new Map([[PM_THREAD, "idle"]]), coordinators: new Map() };
  const run = (seen: Record<string, string>): any => {
    const clock = signals.brokeClock(seen, NOW);
    const sig = { now: NOW, requests: new Map(), asks: new Map(), open: [], programmes: open, plans: [read], pauses: holds.withHolds([read], new Map(), NOW), closed: [], waits, alarm: clock.alarm, nudged: clock.nudged };
    const gh = { status: { state: "ok" }, prs: new Map() };
    const cards = model.toBoard("agento", BRAIDS, gh, idle, sig).braids;
    const alarms: unknown[] = [];
    const [shown] = programme.toProgrammes("agento", [read], cards, idle, sig, gh, alarms);
    clock.settle(alarms);
    return { ...shown, due: clock.due() };
  };
  const key = "agento/run pm stalled";
  return { first: run({ [key]: ago(11) }), after: run({ [key]: ago(25), [`${key} nudged`]: ago(11) }) };
};

test("a Not active question keeps neither the nudge nor the stall off; an active one, a hold and a wait do", () => {
  const folded = stalling([pm("0012")]);
  assert.equal(folded.first.due.length, 1, "the nudge");
  assert.deepEqual([folded.after.section, folded.after.need?.kind], ["needs", "stalled"]);
  const quiet: [string, any][] = [
    ["an active question", stalling([pm("0012", { beforeStart: true })])],
    ["held", stalling([pm("0012")], ["state: held", `hold: ${ago(60)} wait`])],
    ["an open wait", stalling([pm("0012")], ["state: running"], [req("pm/run", { to: "self", doneWhen: `time:${new Date(NOW.getTime() + 3_600_000).toISOString()}` })])],
  ];
  for (const [name, p] of quiet) {
    assert.deepEqual([p.first.due.length, p.after.need?.kind === "stalled"], [0, false], name);
  }
});

test("braid ask --about a braid that isn't running says the question is folded, unless it is before start", () => {
  const w = world();
  const planText = ["---", "programme: demo", "title: Demo", "goal: g", "state: running", "rows:", "  - P1 | 0002 | Two | queued", "  - P2 | - | Later | planned", "queue:", "  - 0002", "---", ""].join("\n");
  git(w.root, "checkout", "-q", "-b", "pm/demo");
  mkdirSync(join(w.root, "pm"), { recursive: true });
  writeFileSync(join(w.root, "pm", "demo.md"), planText);
  git(w.root, "add", "-A");
  git(w.root, "commit", "-qm", "plan");
  git(w.root, "checkout", "-q", "main");
  const ask = (...more: string[]): string => Cmd.askCommand(w.root, ["pm/demo", "Which rule?", "--thread", "thread-t-12345678", "--context", "short", ...more], w.opts);
  assert.match(ask("--about", "0002"), /\nfolded: braid 0002 is queued, so this question is shown folded under Not active, out of the count; --before-start keeps it in view\n/);
  assert.match(ask("--about", "P1"), /folded: braid 0002 is queued/);
  assert.doesNotMatch(ask("--about", "0002", "--before-start"), /folded/);
});

test("a snooze being saved says so on the pressed choice, the other rows are disabled, and a refusal gives the choices back", () => {
  const menu = (sending: string | null, error: string | null = null): string => renderToStaticMarkup(h(app.MenuBody, { sending, error, send: () => {}, label: "Which rule?", kind: "question", close: () => {}, phone: true }));
  const buttons = (html: string): string[] => html.match(/<button[^>]*>.*?<\/button>/g)?.filter((b) => !b.endsWith(">Cancel</button>")) ?? [];
  const idle = buttons(menu(null));
  assert.ok(idle.length === 4 && idle.every((b) => !b.includes("disabled=") && b.includes("active:bg-blue-100")), idle.join());
  const under = buttons(menu("tomorrow"));
  assert.deepEqual([under.filter((b) => b.includes("Snoozing…")).length, under.filter((b) => b.includes('disabled=""')).length], [1, 4]);
  assert.ok(under[0]?.includes("Snoozing…") === true && !under[0].includes("disabled:opacity-50") && under[1]?.includes("disabled:opacity-50") === true, under.join());
  const refused = menu(null, "not saved");
  assert.ok(refused.includes("not saved") && !refused.includes('disabled=""'), refused);
  const back = (sending: string | null): string => renderToStaticMarkup(h(app.BringBackButton, { sending, error: null, send: () => {} }));
  assert.ok(back(null).includes(">Bring back<") && back("bring-back").includes("Bringing back…") && back("bring-back").includes('disabled=""'));
});
