import "./support/git-pin.ts";
// The page's side of the outgoing list (0204/B): a click leaves its question at once, nothing covers the phone's Send and Change, a click the
// board didn't confirm arrives once, a failed save comes back on its question, and the phone hears once of a list that stays unsent. The
// page's own modules against a real board server.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    // The page's buttons are recorded as they are drawn, so that a test can press one: there is no DOM here.
    {
      name: "presses",
      enforce: "pre",
      resolveId: (id, importer) => (id === "react/jsx-runtime" && importer !== "\0presses" && !(importer ?? "").includes("node_modules") ? "\0presses" : null),
      load: (id) =>
        id === "\0presses"
          ? `import { jsx as one, jsxs as many, Fragment } from "react/jsx-runtime"; const seen = (f) => (type, props, key) => { if (type === "button" && props?.onClick) (globalThis.drawn ??= []).push(props); return f(type, props, key); }; export const jsx = seen(one); export const jsxs = seen(many); export { Fragment };`
          : null,
    },
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("outgoing-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export { QuestionsPanel } from ${src("Questions.tsx")}; export { Outgoing } from ${src("Outgoing.tsx")}; export { waits } from ${src("waits.ts")}; export { submit, snooze, resendKept, dropSend, openCard } from ${src("sends.ts")}; export { Menu } from ${src("Snooze.tsx")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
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
/** Draws and presses the first button that `is` picks. */
function press(draw: () => void, is: (props: any) => boolean = () => true): void {
  (globalThis as any).drawn = [];
  draw();
  const button = ((globalThis as any).drawn as any[]).find(is);
  assert.ok(button, "no such button was drawn");
  button.onClick({ currentTarget: { getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }) }, clientX: 0, clientY: 0, preventDefault: () => {}, stopPropagation: () => {} });
}
const opened = (html: string, asked: { handle: string }): boolean => new RegExp(`data-question="${asked.handle}" class="mb-2 rounded-xl`).test(html);
const bar = (page: any, rows: any[] = []): string => page.renderToStaticMarkup(page.createElement(page.Outgoing, { rows, refresh: () => {} }));
const texts = (html: string): boolean[] => ["First question?", "Second question?"].map((t) => html.includes(t));

test("a pressed answer takes its question off the page and opens the next before the record is written, and in a second tab it is gone", async () => {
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
    // The desktop's panel: a press sends at once (the phone's waits first, tested with 0208's).
    const draw = (): string => page.renderToStaticMarkup(page.createElement(page.Tooltip.Provider, null, page.createElement(page.QuestionsPanel, { questions, outgoing: [], decided: [], open: true, setOpen: () => {}, refresh: () => {}, phone: false, width: { now: 400, max: 600, set: () => {} }, projects: [NOW] })));
    page.openCard(`${NOW}/${a.code}`);
    assert.deepEqual([opened(draw(), a), opened(draw(), b)], [true, false]);
    press(draw, (p) => JSON.stringify(p.children).includes('"Now"'));
    // At once: nothing has replied yet.
    const after = draw();
    assert.deepEqual(texts(after), [false, true], "gone here");
    assert.equal(opened(after, b), true, "the next one is open");
    await until("the board has it", () => saved(w).length === 1);
    assert.equal(recordOf(w.root, a.code).state, "open", "not written yet");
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
  assert.doesNotMatch(bar(page, rows), /data-outgoing-line/);
  page.waits.takeBack(`${NOW}/lazy-lynx-9a9a`);
  // The panel's card waits with its tap also when the request has a name beside its code.
  const named = { code: "q-7f3k", handle: "calm-otter-7k2m" };
  page.waits.start({ project: NOW, handle: named.handle, press: "A", label: "A · Now", send: () => {} }, true);
  assert.match(panel(page, [question(named, "First question?")]), /data-waiting="calm-otter-7k2m"/);
  page.waits.takeBack(`${NOW}/${named.handle}`);
  assert.match(bar(page, rows), /Outgoing: 1/);
});

test("a click sent by a page that then goes away while the board is away is sent once when the page is open again, also by a board started anew; a pick without Send isn't", async () => {
  local.clear();
  const w = world();
  const [q, cut, picked] = [ask(w, "First question?"), ask(w, "Second question?"), ask(w, "Third question?")];
  const first = await served(w);
  await first.close();
  connect(first);
  const hidden = await openPage();
  const tap = (asked: { handle: string }, send: boolean): void => {
    hidden.waits.start({ project: NOW, handle: asked.handle, press: "A", label: "A · Now", send: () => void hidden.submit(NOW, asked.handle, "A", "A · Now", () => {}) }, true);
    if (send) {
      hidden.waits.send(`${NOW}/${asked.handle}`);
    }
  };
  tap(q, true);
  await until("kept in the browser", () => (local.getItem("braid-sends") ?? "").includes('"kept"'));
  // The page is closed before this one has any reply: its request never ends.
  globalThis.fetch = (() => new Promise(() => {})) as typeof fetch;
  tap(cut, true);
  tap(picked, false);
  assert.equal(JSON.parse(local.getItem("braid-sends") as string).length, 2, "on the device from the tap on Send, and not for a pick");
  assert.deepEqual(saved(w), []);

  const next = await served(w);
  // A board that hangs on its first step keeps the click on the list, to be counted.
  const pre = hook(w, "pre-push");
  try {
    // The old tab's token: refused, said so, and the click stays.
    connect(next, first.token);
    const again = await openPage();
    assert.deepEqual(await again.resendKept([]), [false, false]);
    assert.match(local.getItem("braid-sends") ?? "", /Open the board again/);
    assert.deepEqual(saved(w), []);

    connect(next);
    const opened = await openPage();
    assert.deepEqual(await opened.resendKept([]), [true, true]);
    assert.equal(saved(w).length, 2);
    assert.equal(local.getItem("braid-sends"), "[]", "the store is cleared when the board confirms");
    assert.deepEqual(await opened.resendKept([]), []);
    pre.end(0);
    await until("the click is out", () => saved(w).length === 0);
    const answered = (asked: { code: string }): number => recordOf(w.root, asked.code).events.filter((e: any) => e.event === "answered").length;
    assert.deepEqual([answered(q), answered(cut), answered(picked)], [1, 1, 0]);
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

test("a press in the snooze sheet closes it, and the save that then fails shows on the question", async () => {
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
    let closed = 0;
    // The sheet's menu as the ⏰ button draws it; its first choice is Tomorrow.
    press(() => page.renderToStaticMarkup(page.createElement(page.Menu, { project: NOW, target: { handle: q.handle }, label: "First question?", kind: "question", refresh: () => {}, close: () => closed++, phone: true })));
    assert.equal(closed, 1, "closed at the press");
    assert.equal(panel(page, questions).includes("The snooze didn"), false, "nothing to say while it goes");
    await until("the refusal", () => (local.getItem("braid-sends") ?? "").includes('"failed"'));
    const html = panel(page, questions);
    assert.match(html, /data-came-back/);
    assert.notEqual(q.code, q.handle, "a request with a name");
    assert.equal(html.split(`data-question="${q.handle}"`).length - 1, 1, "on its own card, not beside it");
    assert.match(html, /The snooze didn(&#x27;|')t go out\./);
    assert.match(html, /Not saved: the board can(&#x27;|')t write/);
    assert.match(bar(page), /Outgoing: 1, 1 failing/, "also with the panel out of sight");
  } finally {
    await board.close();
  }
});

test("two tabs keep one list: neither loses the other's kept click, sends a withdrawn one, or brings back a confirmed one", async () => {
  local.clear();
  const sent: string[] = [];
  let away = true;
  globalThis.fetch = ((_path: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (away) {
      return Promise.reject(new TypeError("Failed to fetch"));
    }
    sent.push(body.handle);
    return Promise.resolve(new Response(JSON.stringify({ ok: true, saved: body.id }), { status: 200, headers: { "content-type": "application/json" } }));
  }) as typeof fetch;
  const stored = (): string[] => (JSON.parse(local.getItem("braid-sends") ?? "[]") as { handle: string }[]).map((s) => s.handle).sort();
  const [a, b] = [await openPage(), await openPage()];
  await a.submit(NOW, "one", "A", "A · Now", () => {});
  await b.submit(NOW, "two", "A", "A · Now", () => {});
  assert.deepEqual(stored(), ["one", "two"], "each tab's click is kept");
  // A tab opened now holds both; the first is then withdrawn elsewhere ("Don't send").
  const late = await openPage();
  const id = (JSON.parse(local.getItem("braid-sends") ?? "[]") as { handle: string; id: string }[]).find((s) => s.handle === "one")?.id;
  a.dropSend(id);
  assert.deepEqual(stored(), ["two"]);
  away = false;
  await late.resendKept([]);
  assert.deepEqual(sent, ["two"], "the withdrawn one is never sent");
  // Confirmed in one tab: another tab's write doesn't bring it back, though that tab loaded it.
  assert.deepEqual(stored(), []);
  away = true;
  await b.submit(NOW, "three", "A", "A · Now", () => {});
  assert.deepEqual(stored(), ["three"]);
});

/** The board as these tests need it: away, refusing, or saving; what it saved is counted. */
function fake(): { board: "away" | "refuses" | "saves" | "hangs"; readonly sent: string[] } {
  const f = { board: "away" as "away" | "refuses" | "saves" | "hangs", sent: [] as string[] };
  globalThis.fetch = ((_path: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (f.board === "away") {
      return Promise.reject(new TypeError("Failed to fetch"));
    }
    if (f.board === "hangs") {
      f.sent.push(body.handle);
      return new Promise<never>(() => {});
    }
    if (f.board === "saves") {
      f.sent.push(body.handle);
    }
    const reply = f.board === "saves" ? { status: 200, body: { ok: true, saved: body.id } } : { status: 400, body: { error: "Answer: it names a local path" } };
    return Promise.resolve(new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "content-type": "application/json" } }));
  }) as typeof fetch;
  return f;
}
/** A store that is full: it reads, and takes no write until `room` is called. */
function full(): () => void {
  const real = local.setItem;
  local.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  return () => void (local.setItem = real);
}
const inStore = (): string[] => (JSON.parse(local.getItem("braid-sends") ?? "[]") as { handle: string }[]).map((s) => s.handle).sort();

test("with a full store a click the board didn't confirm is still sent, once", async () => {
  local.clear();
  const f = fake();
  const room = full();
  try {
    const page = await openPage();
    await page.submit(NOW, "one", "A", "A · Now", () => {});
    assert.match(bar(page), /Outgoing: 1, not saved yet/, "kept on the page");
    f.board = "saves";
    await page.resendKept([]);
    await page.resendKept([]);
    assert.deepEqual(f.sent, ["one"]);
  } finally {
    room();
  }
});

test("with a full store a refused click keeps its card and text", async () => {
  local.clear();
  const f = fake();
  const room = full();
  try {
    const page = await openPage();
    f.board = "refuses";
    const q = { code: "q-7f3k", handle: "calm-otter-7k2m" };
    await page.submit(NOW, q.handle, "text", "ask the PC", () => {});
    await page.resendKept([]);
    page.openCard(`${NOW}/${q.code}`);
    const html = panel(page, [question(q, "First question?")]);
    assert.match(html, /Not sent: it names a local path/);
    assert.match(html, /value="ask the PC"/);
    assert.match(bar(page), /Outgoing: 1, 1 failing/);
  } finally {
    room();
  }
});

test("a store that takes writes again loses nothing and sends nothing twice", async () => {
  local.clear();
  const f = fake();
  const room = full();
  const page = await openPage();
  await page.submit(NOW, "one", "A", "A · Now", () => {});
  room();
  assert.deepEqual(inStore(), []);
  await page.submit(NOW, "two", "A", "A · Now", () => {});
  assert.deepEqual(inStore(), ["one", "two"], "the next write that works takes both");
  f.board = "saves";
  await page.resendKept([]);
  await page.resendKept([]);
  assert.deepEqual([f.sent.sort(), inStore()], [["one", "two"], []]);
});

test("what a full store couldn't take is not undone by what it still holds: a confirmed click, a withdrawn one, a refusal", async () => {
  local.clear();
  const f = fake();
  const page = await openPage();
  for (const handle of ["one", "two", "three"]) {
    await page.submit(NOW, handle, "A", "A · Now", () => {});
  }
  const id = (handle: string): string => (JSON.parse(local.getItem("braid-sends") ?? "[]") as { handle: string; id: string }[]).find((s) => s.handle === handle)?.id ?? "";
  const [two, three] = [id("two"), id("three")];
  const room = full();
  try {
    f.board = "saves";
    await page.submit(NOW, "one", "A", "A · Now", () => {});
    page.dropSend(two);
    f.board = "refuses";
    await page.submit(NOW, "three", "A", "A · Now", () => {});
    assert.deepEqual(inStore(), ["one", "three", "two"], "the store is as it was");
    f.board = "saves";
    await page.resendKept([]);
    assert.deepEqual(f.sent, ["one"], "neither the confirmed one again, nor the withdrawn, nor the refused");
    assert.match(bar(page), /1 failing/);
    assert.ok(three !== "");
  } finally {
    room();
  }
  page.dropSend(three);
  assert.deepEqual(inStore(), [], "written as soon as it can be");
  await page.resendKept([]);
  assert.deepEqual(f.sent, ["one"]);
});

test("a store too full to grow still loses what was confirmed or withdrawn, so no other tab sends it", async () => {
  local.clear();
  const f = fake();
  const page = await openPage();
  await page.submit(NOW, "one", "A", "A · Now", () => {});
  await page.submit(NOW, "two", "A", "A · Now", () => {});
  const real = local.setItem;
  local.setItem = (k: string, v: string) => {
    if (v.length > (local.getItem(k) ?? "").length) {
      throw new Error("QuotaExceededError");
    }
    real(k, v);
  };
  try {
    f.board = "saves";
    await page.submit(NOW, "one", "A", "A · Now", () => {});
    page.dropSend((JSON.parse(local.getItem("braid-sends") ?? "[]") as { id: string }[])[0]?.id);
    assert.deepEqual(inStore(), []);
  } finally {
    local.setItem = real;
  }
});

test("a click another tab sends again is neither sent beside it nor offered to be withdrawn", async () => {
  local.clear();
  const f = fake();
  const first = await openPage();
  await first.submit(NOW, "one", "A", "A · Now", () => {});
  const second = await openPage();
  assert.match(bar(second), /not saved yet/);
  f.board = "hangs";
  void first.resendKept([]);
  // The first tab's try hangs; the second takes its read meanwhile.
  void second.resendKept([]);
  await until("the try is out", () => f.sent.length > 0);
  await new Promise((done) => setTimeout(done, 200));
  assert.deepEqual(f.sent, ["one"], "one try at a time");
  assert.doesNotMatch(bar(second), /not saved yet|doesn&#x27;t answer/);
});

test("a second answer to one whose first failed stays on screen until its reply, also from a card", async () => {
  local.clear();
  globalThis.fetch = (() => new Promise<never>(() => {})) as typeof fetch;
  const page = await openPage();
  await page.resendKept([row({ back: true, state: "failing" })]);
  void page.submit(NOW, "calm-otter-7k2m", "dismiss", "Dismiss", () => {});
  assert.match(local.getItem("braid-sends") ?? "", /"again":true/);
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
  // One refused as it was sent for coming second is a note, with its time in words, and a kept one asks after ten minutes.
  const old = { project: NOW, handle: "calm-otter-7k2m", press: "A", label: "A · Now", started: Date.now() - 11 * 60_000, note: `already answered by the PM at ${new Date(Date.now() - 20_000).toISOString()}: B` };
  const own = View.entries([], [{ ...old, id: clickId(8), phase: "closed" }, { ...old, id: clickId(9), phase: "kept", note: null }], () => false, Date.now(), false);
  assert.deepEqual(View.lineOf(own), { text: "Outgoing: 1, not saved yet", red: true });
  assert.match(own.find((e: any) => e.id === clickId(8)).error, /answered by the PM 20 s ago: B/);
  assert.match(own.find((e: any) => e.id === clickId(9)).error, /Send it now\?/);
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

/** The panel as text, with what the record shows closed. */
const read = (page: any, outgoing: any[], decided: any[]): string =>
  page
    .renderToStaticMarkup(page.createElement(page.Tooltip.Provider, null, page.createElement(page.QuestionsPanel, { questions: [], outgoing, decided, open: true, setOpen: () => {}, refresh: () => {}, phone: true, width: { now: 400, max: 600, set: () => {} }, projects: [NOW] })))
    .replace(/<[^>]+>/g, "")
    .replaceAll("&#x27;", "'");
const recorded = (over: object): any => ({ project: NOW, code: "q-7k2m", handle: "calm-otter-7k2m", id: "0001", programme: null, act: "decide", text: "First question?", who: "coordinator of 0001", answer: "B. Later", by: "user", outcome: null, reason: null, at: new Date(Date.now() - 20_000).toISOString(), undelivered: false, retry: false, ...over });
const second = (over: object = {}): any => row({ back: true, state: "refused", label: "Answer to 0001: A. Now", error: `calm-otter-7k2m (0001) is already answered by the user at 2026-12-20 10:00Z: B. Later`, ...over });

test("the user's own differing second answer says so, with the recorded one kept or theirs of now used instead; the PM's reads as before", async () => {
  local.clear();
  const page = await openPage();
  // Pressed after the recorded answer, and before it.
  for (const pressed of [1_000, 60_000]) {
    const said = read(page, [second({ at: new Date(Date.now() - pressed).toISOString() })], [recorded({})]);
    assert.match(said, /You answered this twice\. On the record: “B\. Later”; the agent works with it\. Your press here was “A, Now”\./);
    assert.match(said, /Keep the recorded oneUse “A” instead/);
    assert.doesNotMatch(said, /Keep theirs|Change it to mine|after you|Came back/);
  }
  // A long typed answer is cut on the button only.
  const long = "Only after we have measured it on the big repository";
  const typed = read(page, [second({ body: { handle: "calm-otter-7k2m", text: long }, label: `Answer to 0001: ${long}` })], [recorded({})]);
  assert.match(typed, new RegExp(`Your press here was “${long}”\\.`));
  assert.match(typed, /Use “Only after we have measured it…” instead/);
  // The same after the user dismissed it.
  assert.match(read(page, [second({})], [recorded({ answer: "", outcome: "dismissed" })]), /You answered this twice\. On the record: “dismissed”/);
  const pm = read(page, [second({})], [recorded({ by: "pm", at: new Date(Date.now() - 1_000).toISOString() })]);
  assert.match(pm, /The PM answered \d+ s after you: “B\. Later”\. Yours was “A, Now”\. The agent works with the PM's\./);
  assert.match(pm, /Keep the PM'sChange it to mine/);
});

test("a click that came second isn't red or counted as failing; every other refusal is", () => {
  const line = (rows: any[], sends: any[] = []) => View.lineOf(View.entries(rows, sends, () => false, Date.now(), false));
  const note = { text: "1 note to read", red: false, notes: true };
  assert.deepEqual(line([second({})]), note);
  assert.deepEqual(line([second({ error: "calm-otter-7k2m (0001) is already answered by the PM at 2026-12-20 10:00Z: B. Later" })]), note);
  assert.deepEqual(View.entries([second({})], [], () => false, Date.now(), false)[0].steps.map((s: any) => s.text), ["✓ saved here", "already answered"]);
  const sent = { project: NOW, id: clickId(8), handle: "calm-otter-7k2m", press: "A", label: "A · Now", started: Date.now(), note: "already answered by the user: B", phase: "closed" };
  assert.deepEqual(line([], [sent]), note);
  const red = { text: "Outgoing: 1, 1 failing", red: true };
  assert.deepEqual(line([second({ error: "calm-otter-7k2m is a wait" })]), red);
  assert.deepEqual(line([], [{ ...sent, phase: "failed", note: "one line of text" }]), red);
});

test("the same answer twice leaves nothing: a click on the board's list, and one the page kept", async () => {
  const w = world();
  const [q, z] = [ask(w, "First question?"), ask(w, "Second question?")];
  // The list is another board's for now: the clicks are only saved.
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  const lock = join(w.root, ".braid", "outgoing.lock");
  writeFileSync(lock, "another board");
  const board = await served(w);
  try {
    connect(board);
    const page = await openPage();
    local.clear();
    await page.submit(NOW, q.handle, "A", "A · Now", () => {});
    await page.submit(NOW, z.handle, "A", "A · Now", () => {});
    // The agents recorded what was said in their threads before the board's own write: the same, and not the same.
    const said = Board.answerAction(() => new Map(), w.root, sender().t3);
    await said({ handle: q.handle, text: "a" });
    await said({ handle: z.handle, text: "A BUT can't we measure it" });
    rmSync(lock);
    board.src.outgoing.start({ changed: () => {}, refresh: () => {}, good: () => undefined });
    await until("both clicks are done with", () => saved(w).length === 1 && JSON.parse(readFileSync(join(folder(w), saved(w)[0] ?? ""), "utf8")).state === "refused");
    assert.equal(JSON.parse(readFileSync(join(folder(w), saved(w)[0] ?? ""), "utf8")).body.handle, z.handle, "the differing one stays, for its card");
  } finally {
    await board.close();
  }
  // One the board refused as the page sent it goes with the next read that shows the user's same answer.
  const Sends: any = await load("../../dist/board/sends.js");
  const kept = { project: NOW, id: clickId(9), handle: "calm-otter-7k2m", press: "text", label: " later ", phase: "closed", note: "already answered", started: Date.now() };
  const left = (send: object, closed: object) => Sends.settle([send], new Set(), Date.now(), new Set(), new Map([[Sends.sendKey(NOW, "calm-otter-7k2m"), closed]])).length;
  assert.equal(left(kept, { by: "user", answer: "Later", outcome: null }), 0);
  assert.equal(left({ ...kept, press: "A", label: "A · both" }, { by: "user", answer: "A. A: both", outcome: null }), 0);
  assert.equal(left({ ...kept, press: "A", label: "A · Now" }, { by: "user", answer: "A BUT can't we measure it", outcome: null }), 1);
  assert.equal(left({ ...kept, press: "A", label: "A · Now" }, { by: "user", answer: "A. Now, but measure it first", outcome: null }), 1);
  assert.equal(left(kept, { by: "pm", answer: "Later", outcome: null }), 1);
});

test("a request the coordinator or the board withdrew or met has no answer: its refused click stays red", () => {
  const line = (rows: any[], sends: any[] = []) => View.lineOf(View.entries(rows, sends, () => false, Date.now(), false));
  const red = { text: "Outgoing: 1, 1 failing", red: true };
  const sent = { project: NOW, id: clickId(8), handle: "calm-otter-7k2m", press: "A", label: "A · Now", started: Date.now(), phase: "closed" };
  for (const how of ["withdrawn by the coordinator at 2026-12-20 10:00Z: replaced by teal-newt-1a2b", "withdrawn by the board at 2026-12-20 10:00Z: PR #5 merged", "met by the board at 2026-12-20 10:00Z"]) {
    const said = `calm-otter-7k2m (0001) is already ${how}`;
    assert.deepEqual(line([second({ error: said })]), red, how);
    assert.deepEqual(line([], [{ ...sent, note: said }]), red, how);
  }
  const note = { text: "1 note to read", red: false, notes: true };
  const dismissed = "calm-otter-7k2m (0001) is already withdrawn by the user at 2026-12-20 10:00Z: dismissed";
  assert.deepEqual(line([second({ error: dismissed })]), note);
  assert.deepEqual(line([], [{ ...sent, note: dismissed }]), note);
});

test("a typed letter the page kept is the same as its recorded option; another answer that starts with it isn't", async () => {
  const Sends: any = await load("../../dist/board/sends.js");
  const same = (label: string, answer: string) => Sends.ownAnswer({ project: NOW, handle: "calm-otter-7k2m", press: "text", label }, { by: "user", answer, outcome: null, options: ["Now", "Later"] });
  for (const typed of ["a", "a.", "A)", " A "]) {
    assert.equal(same(typed, "A. Now"), true, typed);
    assert.equal(same(typed, "A BUT can't we measure it"), false, typed);
    assert.equal(same(typed, "A. but measure it first"), false, typed);
  }
});

test("the board keeps a click behind the PM's same answer and behind a dismissal it doesn't say, and drops a second dismissal", async () => {
  const w = world();
  const [pm, both, other] = [ask(w, "First question?"), ask(w, "Second question?"), ask(w, "Third question?")];
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  const lock = join(w.root, ".braid", "outgoing.lock");
  writeFileSync(lock, "another board");
  const board = await served(w);
  try {
    connect(board);
    const page = await openPage();
    local.clear();
    await page.submit(NOW, pm.handle, "A", "A · Now", () => {});
    await page.submit(NOW, both.handle, "dismiss", "Dismiss", () => {});
    await page.submit(NOW, other.handle, "A", "A · Now", () => {});
    const R: any = await load("../../dist/commands/requests.js");
    R.answerCommand(w.root, w.root, [pm.handle, "A", "--from", "pm", "--reason", "it is cheap to undo"]);
    const said = Board.answerAction(() => new Map(), w.root, sender().t3);
    await said({ handle: both.handle, close: "dismiss" });
    await said({ handle: other.handle, close: "dismiss" });
    rmSync(lock);
    board.src.outgoing.start({ changed: () => {}, refresh: () => {}, good: () => undefined });
    const left = () => saved(w).map((n) => JSON.parse(readFileSync(join(folder(w), n), "utf8")));
    await until("the clicks are done with", () => left().length === 2 && left().every((c) => c.state === "refused"));
    assert.deepEqual(left().map((c) => c.body.handle).sort(), [pm.handle, other.handle].sort());
  } finally {
    await board.close();
  }
});
