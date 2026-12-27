// The page's side of the outgoing list (0204/B): a click leaves its question at once, nothing covers the phone's Take back, a click the
// board didn't confirm arrives once, a failed save comes back on its question, and the phone hears once of a list that stays unsent. The
// page's own modules against a real board server.
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { load, scratch, world } from "./support/done-fixtures.ts";
import { ask, clickId, folder, hook, offline, recordOf, saved, sender, until, type World } from "./support/outgoing.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = join(scratch, "outgoing-page");
const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");
const src = (f: string) => JSON.stringify(join(web, "src", f).replaceAll("\\", "/"));
await build({
  root: web,
  configFile: false,
  logLevel: "silent",
  plugins: [
    react(),
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("outgoing-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export { QuestionsPanel } from ${src("Questions.tsx")}; export { Outgoing } from ${src("Outgoing.tsx")}; export { waits } from ${src("waits.ts")}; export { submit, snooze, resendKept, dropSend } from ${src("sends.ts")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "outgoing-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k), clear: () => kept.clear() };
};
const local = store();
const session = store();
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: local, sessionStorage: session });
/** The page as it is opened: each call reads the browser's store anew, as a reload does. */
let opens = 0;
const openPage = (): Promise<any> => import(`${pathToFileURL(join(out, "app.mjs")).href}?open=${++opens}`);
const realFetch = globalThis.fetch;
after(() => void (globalThis.fetch = realFetch));

const Board: any = await load("../../dist/commands/board.js");
const View: any = await load("../../dist/board/outgoing-view.js");
const gitio: any = await load("../../dist/braids/gitio.js");
const Notify: any = await load("../../dist/notify/notifier.js");

const NOW = "demo";
const DAY = 24 * 60 * 60_000;

interface Served {
  readonly base: string;
  readonly token: string;
  readonly src: any;
  close(): Promise<void>;
}

/** A board on the world's repository, and the page's requests sent to it. */
async function served(w: World): Promise<Served> {
  const src = Board.repoSources(w.root, w.opts.gh, sender().t3, undefined, undefined, undefined, undefined, { waits: [100], log: () => {} });
  const started: { server: Server; token: string; close(): Promise<void> } = await Board.startBoardWith(Object.assign(src, { repo: NOW }), join(scratch, "no-web"));
  return { base: `http://127.0.0.1:${(started.server.address() as AddressInfo).port}`, token: started.token, src, close: async () => (await src.outgoing.stop(), await started.close()) };
}

/** Sends the page's requests to `board`; `lose`: the board gets the request, the page no reply. */
function connect(board: Pick<Served, "base" | "token">, token = board.token, lose = false): void {
  session.setItem("braid-token", token);
  globalThis.fetch = (async (path: string, init: RequestInit) => {
    const reply = await realFetch(`${board.base}${path}`, { ...init, headers: { ...init.headers, "x-braid-token": token } });
    if (lose) {
      throw new TypeError("Failed to fetch");
    }
    return reply;
  }) as typeof fetch;
}

const question = (asked: { code: string; handle: string }, text: string): any => ({
  code: asked.code, handle: asked.handle, id: "0001", project: NOW, act: "decide", kind: "question", text, who: "coordinator of 0001", asker: "coordinator", programme: null, about: null, inactive: null, snoozed: null, back: null, badge: null, rank: "none",
  blocks: [], since: "2026-12-20T10:00:00Z", age: "1h", escalated: null, held: null, note: null, context: null, options: ["Now", "Later"], link: null, t3: false, pr: null, merge: null, owner: { programme: null, braid: "0001", title: "Braid" },
});

const panel = (page: any, questions: any[], outgoing: any[] = []): string =>
  page.renderToStaticMarkup(page.createElement(page.Tooltip.Provider, null, page.createElement(page.QuestionsPanel, { questions, outgoing, decided: [], open: true, setOpen: () => {}, refresh: () => {}, phone: true, width: { now: 400, max: 600, set: () => {} }, projects: [NOW] })));
const bar = (page: any, rows: any[] = []): string => page.renderToStaticMarkup(page.createElement(page.Outgoing, { rows, refresh: () => {} }));
const texts = (html: string): boolean[] => ["First question?", "Second question?"].map((t) => html.includes(t));

test("a click takes its question off the page before the record is written, here and in a second tab", async () => {
  local.clear();
  const w = world();
  const [a, b] = [ask(w, "First question?"), ask(w, "Second question?")];
  const questions = [question(a, "First question?"), question(b, "Second question?")];
  // The record write never ends.
  let release = (): void => {};
  const held = new Promise<void>((done) => (release = done));
  const board = await served(w);
  try {
    // The board's first read ends before git is made to hang.
    const read = async (): Promise<any> => (await realFetch(`${board.base}/api/all`, { headers: { "x-braid-token": board.token } })).json();
    for (let i = 0; (await read()).questions.length < 2; i++) {
      assert.ok(i < 600, "the board never read its questions");
      await new Promise((done) => setTimeout(done, 100));
    }
    gitio.delayGit(() => held);
    connect(board);
    const page = await openPage();
    assert.deepEqual(texts(panel(page, questions)), [true, true]);
    assert.equal(await page.submit(NOW, a.handle, "A", "A · Now", () => {}), true);
    assert.equal(recordOf(w.root, a.code).state, "open", "not written yet");
    assert.deepEqual(texts(panel(page, questions)), [false, true], "gone here");
    const second = await read();
    assert.deepEqual(second.questions.map((q: any) => q.handle), [b.handle], "gone in a second tab");
    assert.deepEqual(second.outgoing.map((o: any) => o.body.handle), [a.handle]);
    assert.match(bar(page, second.outgoing), /data-outgoing-line.*Outgoing: 1/);
  } finally {
    gitio.delayGit(undefined);
    release();
    await board.src.outgoing.stop();
    void board.close().catch(() => {});
  }
});

test("on a phone the Outgoing bar is hidden while a tap waits, and back once it is taken back", async () => {
  local.clear();
  const page = await openPage();
  const rows = [{ project: NOW, id: clickId(1), at: new Date().toISOString(), action: "answer", body: { handle: "calm-otter-7k2m", text: "A" }, label: "Answer to 0001: A", tries: 0, lastTry: null, error: null, state: "waiting", steps: { recorded: false, pushed: false, told: false }, back: false }];
  assert.match(bar(page, rows), /Outgoing: 1/);
  page.waits.start({ project: NOW, handle: "lazy-lynx-9a9a", press: "A", label: "A · Now", send: () => {} }, true);
  assert.equal(bar(page, rows), "");
  page.waits.takeBack(`${NOW}/lazy-lynx-9a9a`);
  assert.match(bar(page, rows), /Outgoing: 1/);
});

test("a click sent by a page being hidden while the board is away is sent once when the page is open again, also by a board started anew", async () => {
  local.clear();
  const w = world();
  const q = ask(w, "First question?");
  const first = await served(w);
  await first.close();
  connect(first);
  const hidden = await openPage();
  hidden.waits.start({ project: NOW, handle: q.handle, press: "A", label: "A · Now", send: () => void hidden.submit(NOW, q.handle, "A", "A · Now", () => {}) }, true);
  hidden.waits.flush();
  await until("kept in the browser", () => (local.getItem("braid-sends") ?? "").includes('"kept"'));
  assert.deepEqual(saved(w), []);

  const next = await served(w);
  // A board that hangs on its first step keeps the click on the list, to be counted.
  const pre = hook(w, "pre-push");
  try {
    // The old tab's token: refused, said so, and the click stays.
    connect(next, first.token);
    const again = await openPage();
    assert.deepEqual(await again.resendKept([]), [false]);
    assert.match(local.getItem("braid-sends") ?? "", /Open the board again/);
    assert.deepEqual(saved(w), []);

    connect(next);
    const opened = await openPage();
    assert.deepEqual(await opened.resendKept([]), [true]);
    assert.equal(saved(w).length, 1);
    assert.equal(local.getItem("braid-sends"), "[]", "the store is cleared when the board confirms");
    assert.deepEqual(await opened.resendKept([]), []);
    pre.end(0);
    await until("the click is out", () => saved(w).length === 0);
    assert.equal(recordOf(w.root, q.code).events.filter((e: any) => e.event === "answered").length, 1);
  } finally {
    pre.end(0);
    await next.close();
  }
});

test("a click whose reply is lost arrives once", async () => {
  local.clear();
  const w = world();
  const q = ask(w, "First question?");
  const online = offline(w);
  const board = await served(w);
  try {
    connect(board, board.token, true);
    const page = await openPage();
    assert.equal(await page.submit(NOW, q.handle, "A", "A · Now", () => {}), false);
    assert.equal(saved(w).length, 1, "the board has it");
    connect(board);
    assert.deepEqual(await page.resendKept([]), [true]);
    assert.equal(saved(w).length, 1, "one entry");
    online();
    await until("the click is out", () => saved(w).length === 0);
    assert.equal(recordOf(w.root, q.code).events.filter((e: any) => e.event === "answered").length, 1);
  } finally {
    await board.close();
  }
});

test("a snooze that fails after its sheet closed comes back on the question", async () => {
  local.clear();
  const w = world();
  const q = ask(w, "First question?");
  const questions = [question(q, "First question?")];
  const board = await served(w);
  try {
    rmSync(folder(w), { recursive: true, force: true });
    writeFileSync(folder(w), "not a folder");
    connect(board);
    const page = await openPage();
    const sending = page.snooze(NOW, q.handle, new Date(Date.now() + DAY).toISOString(), "Snooze until tomorrow", () => {});
    assert.equal(panel(page, questions).includes("The snooze didn"), false, "nothing to say while it goes");
    assert.equal(await sending, false);
    const html = panel(page, questions);
    assert.match(html, /data-came-back/);
    assert.match(html, /The snooze didn(&#x27;|')t go out\./);
    assert.match(html, /Not saved: the board can(&#x27;|')t write/);
  } finally {
    await board.close();
  }
});

test("Take back on a click that left before the press says it was sent", async () => {
  const w = world();
  const q = ask(w, "First question?");
  const board = await served(w);
  try {
    connect(board);
    const page = await openPage();
    local.clear();
    assert.equal(await page.submit(NOW, q.handle, "A", "A · Now", () => {}), true);
    const id = (JSON.parse(readFileSync(join(folder(w), saved(w)[0] ?? ""), "utf8") || "{}") as { id?: string }).id ?? "";
    board.src.outgoing.start({ changed: () => {}, refresh: () => {}, good: () => undefined });
    await until("the click is out", () => saved(w).length === 0);
    await assert.rejects(board.src.outgoing.takeBack(id), /It was already sent/);
    await assert.rejects(board.src.outgoing.takeBack(clickId(9)), /no longer on the outgoing list/);
  } finally {
    await board.close();
  }
});

const row = (over: object): any => ({ project: NOW, id: clickId(1), at: new Date(Date.now() - 8_000).toISOString(), action: "answer", body: { handle: "calm-otter-7k2m", text: "A" }, label: "Answer to 0001: A, keep both", tries: 0, lastTry: null, error: null, state: "waiting", steps: { recorded: false, pushed: false, told: false }, back: false, ...over });

test("the line counts and turns red, and the list says each step and what went wrong in plain words", () => {
  const rows = [row({}), row({ id: clickId(2), tries: 3, lastTry: new Date().toISOString(), error: "git fetch failed: could not resolve host", state: "failing", steps: { recorded: true, pushed: false, told: false } })];
  const list = View.entries(rows, [], () => false, Date.now(), false);
  assert.deepEqual(View.lineOf(list), { text: "Outgoing: 2, 1 failing", red: true });
  assert.deepEqual(View.lineOf(list.slice(0, 1)), { text: "Outgoing: 1", red: false });
  assert.equal(View.lineOf([]), null);
  const [first, second] = list;
  assert.equal(first.label, "Answer to 0001: “A, keep both”");
  assert.deepEqual(first.acts, ["take-back"]);
  assert.match(second.error, /^GitHub can't be reached from this computer\. Tried 3 times, next try in /);
  assert.doesNotMatch(second.error, /could not resolve/);
  assert.deepEqual(second.acts, ["retry"]);
  assert.deepEqual(second.steps.map((s: any) => s.state), ["done", "done", "failed", "later"]);
  // What came back is in view, also for a question that was folded under Not active.
  const back = View.cameBack([row({ back: true, state: "failing", error: "another braid holds the lock" })], []);
  const folded = { project: NOW, handle: "calm-otter-7k2m", inactive: { why: "held" }, snoozed: null };
  assert.equal(View.afterClicks([folded], [], back)[0].inactive, null);
});

test("the phone hears once, ten minutes after the oldest click, of the project and how many, and again only after the list was empty", async () => {
  const file = join(scratch, "outgoing-notified.json");
  rmSync(file, { force: true });
  const sent: any[] = [];
  const cleared: string[] = [];
  const opts = { file, config: () => ({ server: "http://ntfy.invalid", topic: "t", enabled: true }), send: async (_c: unknown, p: unknown) => void sent.push(p), clear: async (_c: unknown, s: string) => void cleared.push(s), token: () => null };
  const start = Date.parse("2026-12-20T10:00:00.000Z");
  const at = [new Date(start).toISOString(), new Date(start + 60_000).toISOString()];
  const notify = Notify.notifier(opts);
  notify.outgoing("demo", at, start + 9 * 60_000);
  await notify.idle();
  assert.equal(sent.length, 0, "9 minutes");
  notify.outgoing("demo", at, start + 11 * 60_000);
  await notify.idle();
  assert.deepEqual(sent.map((p) => [p.title, p.body]), [["demo: 2 clicks haven't gone out", "Outgoing for over 10 minutes: 2. Open the board."]]);
  assert.ok(existsSync(file));
  // After a restart the same spell says nothing again.
  const restarted = Notify.notifier(opts);
  restarted.outgoing("demo", at, start + 30 * 60_000);
  await restarted.idle();
  assert.equal(sent.length, 1);
  restarted.outgoing("demo", [], start + 31 * 60_000);
  await restarted.idle();
  assert.equal(cleared.length, 1, "taken off the phone");
  restarted.outgoing("demo", [new Date(start + 32 * 60_000).toISOString()], start + 43 * 60_000);
  await restarted.idle();
  assert.equal(sent.length, 2, "a new spell");
});
