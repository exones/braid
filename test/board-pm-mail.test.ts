import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { load } from "./support/done-fixtures.ts";

// The programme card's line about its PM's messages (0196/D): nothing at or under the worklist threshold, a sentence above it, one
// warning while the "too much for one thread" alarm is on; wide and on the phone's card and row. Made-up messages only.
/* eslint-disable @typescript-eslint/no-explicit-any */
const W: any = await load("../../dist/board/worklist.js");
const { markSwamped }: any = await load("../../dist/board/sweep-queue.js");
const { demoMarks }: any = await load("../../dist/board/demo.js");
const programme: any = await load("../../dist/board/programme.js");
const signals: any = await load("../../dist/board/signals.js");
const { planOf }: any = await load("../../dist/board/plans.js");

const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-pm-mail-"));
after(() => rmSync(out, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");
await build({
  root: web,
  configFile: false,
  logLevel: "silent",
  // One entry, so the page's components and the renderer share one copy of React.
  plugins: [
    react(),
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("pm-mail-entry") ? "\0entry" : null),
      load: (id) =>
        id === "\0entry"
          ? `export * from ${JSON.stringify(join(web, "src/App.tsx").replaceAll("\\", "/"))}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";`
          : null,
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "pm-mail-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: store });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const { createElement: h, renderToStaticMarkup, Tooltip } = app;

const NOW = new Date();
const ago = (minutes: number): string => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const PM = "11111111-aaaa-4bbb-8ccc-222222222222";

/** `n` waiting messages of agents, the first of them `oldest` minutes old. */
const queueOf = (n: number, oldest = 12): any => ({ messages: Array.from({ length: n }, (_, i) => ({ run: `q${i}`, at: ago(oldest - i / 100), writer: "agent", lane: "message", text: `made-up state ${i}` })) });

/** A worklist store of its own, with `todo` open entries (sent 8 hours ago) and the alarm as given. */
function worklist(todo = 0, o: { alarm?: boolean; more?: object[] } = {}): any {
  const w = W.worklistStore({ home: mkdtempSync(join(out, "home-")) });
  const entry = (i: number): object => ({ kind: "entry", run: `e${i}`, thread: "mcp:sender", braid: "0001", sent: ago(480), at: ago(470), text: `made-up entry ${i}`, state: "open" });
  const lines = [...Array.from({ length: todo }, (_, i) => entry(i)), ...(o.alarm === true ? [{ kind: "alarm", since: ago(90), from: 12, on: true }] : []), ...(o.more ?? [])];
  if (lines.length > 0) {
    w.changeNow(PM, () => lines);
  }
  return w;
}
const marks = (w: any, waiting: number, oldest?: number): any => W.threadMarks(w, PM, queueOf(waiting, oldest), NOW);

test("nothing at or under the threshold, the line above it; both counts together", () => {
  assert.equal(marks(worklist(), 0).mail, null);
  assert.equal(marks(worklist(), 4).mail, null);
  assert.equal(marks(worklist(), 10).mail, null, "exactly at the threshold");
  assert.equal(marks(worklist(6), 4).mail, null, "6 and 4 are 10");
  assert.deepEqual(marks(worklist(), 11).mail, { waiting: 11, todo: 0, oldest: ago(12), alarm: null });
  assert.deepEqual(marks(worklist(23), 2).mail, { waiting: 2, todo: 23, oldest: ago(480), alarm: null }, "few waiting, many still to do");
});

test("the threshold is the machine's own: a higher one hides the line, off shows none", () => {
  const w = worklist(23);
  W.writeThreshold(30, w.home);
  assert.equal(marks(w, 2).mail, null);
  W.writeThreshold(null, w.home);
  assert.equal(marks(w, 2).mail, null);
});

test("while the alarm is on the line is a warning, also back at or under the threshold; off leaves today's mark alone", () => {
  const w = worklist(3, { alarm: true });
  const got = marks(w, 2);
  assert.deepEqual([got.mail.waiting, got.mail.todo, got.mail.alarm], [2, 3, { added: 2, done: 0 }]);
  assert.match(got.swamped, /^Too much for one thread: 5 open/);
  W.writeThreshold(null, w.home);
  assert.deepEqual(marks(w, 2), { swamped: got.swamped, mail: null });
});

test("news, the board's own worklist message and a message being taken are not counted twice or at all", () => {
  const news = Array.from({ length: 5 }, (_, i) => ({ kind: "entry", run: `news:${i}`, thread: null, braid: "0001", sent: ago(1), at: ago(1), text: "made-up news", state: "open", news: { about: `a${i}`, since: ago(1) } }));
  const taking = { kind: "entry", run: "q0", thread: "mcp:sender", braid: "0001", sent: ago(12), at: ago(1), text: "made-up", state: "taking" };
  const w = worklist(0, { more: [...news, taking, { kind: "note", run: "note", at: ago(1), role: "pm", who: "demo" }] });
  const queue = queueOf(10);
  queue.messages.push({ run: "note", at: ago(1), writer: "other", lane: "message", text: W.WORKLIST_MESSAGE });
  assert.equal(W.threadMarks(w, PM, queue, NOW).mail, null, "10 messages");
  queue.messages.push({ run: "q10", at: ago(1), writer: "agent", lane: "message", text: "made-up" });
  const mail = W.threadMarks(w, PM, queue, NOW).mail;
  assert.deepEqual([mail.waiting, mail.todo], [11, 0]);
});

test("a worklist file with a line that can't be read gives no line: the count isn't known", () => {
  const w = worklist(23);
  const file = join(w.home, "worklists", `${W.threadFile(PM)}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, "not a line\n");
  assert.equal(marks(w, 2).mail, null);
});

/** A programme as the board makes it, with what `markSwamped` puts on it for its PM's thread; no autonomy chip, which needs a browser. */
function card(mark: object, section = "working"): any {
  const text = ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, "state: running", "rows:", "---", ""].join("\n");
  const t3: any = { status: { state: "ok" }, threads: new Map(), states: new Map([[PM, "idle"]]), links: new Map(), coordinators: new Map(), idleCoordinators: new Map() };
  const clock = signals.brokeClock({}, NOW);
  const sig: any = { now: NOW, requests: new Map(), programmes: [], closed: [], pauses: new Map(), alarm: clock.alarm, nudged: clock.nudged };
  const [made] = programme.toProgrammes("repo", [planOf("demo", "pm/demo", text)], [], t3, sig, { status: { state: "ok" } }, []);
  const board = markSwamped({ braids: [], programmes: [{ ...made, section, autonomy: null }] }, t3, sig, () => mark);
  return { ...board.programmes[0], project: "shop", key: "shop/demo" };
}
const wide = (p: any): string => renderToStaticMarkup(h(Tooltip.Provider, null, h(app.ProgrammeCard, { p })));
const phone = (p: any): string => renderToStaticMarkup(h(Tooltip.Provider, null, h(app.PhoneProgrammes, { list: [p], needsYou: 0, startOpen: true })));
/** The words, without the tags. */
const words = (html: string): string => html.replace(/<[^>]*>/g, "");
const count = (html: string, what: string): number => html.split(what).length - 1;
/** Wide, and the phone's card (it needs you) and row (working). */
const every = (mark: object): string[] => [wide(card(mark)), phone(card(mark, "needs")), phone(card(mark))];

test("the card, wide and on the phone, says nothing at or under the threshold", () => {
  for (const html of every(marks(worklist(), 4))) {
    assert.ok(html.includes("demo"), html);
    assert.ok(!html.includes("data-pm-mail") && !words(html).includes("waiting unread"), html);
  }
});

test("above it the card, wide and on the phone, says one quiet sentence", () => {
  for (const html of every(marks(worklist(23), 2))) {
    assert.equal(count(html, 'data-pm-mail="plain"'), 1, html);
    assert.match(words(html), /Messages for the PM: 2 waiting unread · 23 still to do · oldest 8 h ago/);
    assert.ok(!words(html).includes("Too much"), html);
    assert.match(html, /<b [^>]*>2 waiting unread<\/b>/);
    assert.match(html, /<b [^>]*>23 still to do<\/b>/);
  }
  for (const html of every(marks(worklist(), 11))) {
    assert.match(words(html), /Messages for the PM: 11 waiting unread · oldest 12 min ago/);
    assert.ok(!words(html).includes("still to do"), html);
  }
});

test("with the alarm on there is one warning, not two, wide and on the phone", () => {
  for (const waiting of [2, 14]) {
    for (const html of every(marks(worklist(3, { alarm: true }), waiting))) {
      assert.equal(count(words(html), "Too much for one thread"), 1, html);
      assert.equal(count(html, 'data-pm-mail="alarm"'), 1, html);
      assert.ok(words(html).includes(`${waiting} waiting unread · 3 still to do`), html);
      assert.match(words(html), /Last hour: \d+ new, 0 done/);
    }
  }
});

test("with the threshold off the card keeps today's line, and the phone none", () => {
  const w = worklist(23, { alarm: true });
  W.writeThreshold(null, w.home);
  const [desktop = "", ...phones] = every(marks(w, 2));
  assert.equal(count(desktop, "Too much for one thread: 25 open"), 1, desktop);
  assert.ok(!desktop.includes("data-pm-mail"), desktop);
  for (const html of phones) {
    assert.ok(!html.includes("Too much") && !html.includes("data-pm-mail"), html);
  }
});

test("the demo has a card above the threshold and one with the alarm on", () => {
  assert.equal(demoMarks("demo-pm-1", NOW).mail.alarm, null);
  assert.notEqual(demoMarks("demo-pm-6", NOW).mail.alarm, null);
  assert.equal(demoMarks("demo-pm-2", NOW).mail, null);
});
