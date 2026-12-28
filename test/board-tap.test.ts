import "./support/git-pin.ts";
// 0208: a tap on the phone waits and can be taken back; a tap just after the buttons moved by themselves is ignored; the
// board's log gets the numbers of each phone tap and no text.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Tap: any = await load("../../dist/board/tap.js");
// Every top-level await stands above the first test: the runner's --test-force-exit drops tests registered after one.
// The page's own modules in one bundle, so they share one list of waits and sends.
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = join(scratch, "tap-page");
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
      resolveId: (id) => (id.endsWith("tap-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export { QuestionsPanel } from ${src("Questions.tsx")}; export { CardActions } from ${src("Close.tsx")}; export { tapOf, waits } from ${src("waits.ts")}; export { submit } from ${src("sends.ts")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "tap-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const session = store();
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store(), sessionStorage: session });
const page: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const realFetch = globalThis.fetch;
after(() => void (globalThis.fetch = realFetch));


function fake(): { now: () => number; later: (ms: number, run: () => void) => () => void; pass: (ms: number) => void } {
  let at = 0;
  const timers = new Set<{ due: number; run: () => void }>();
  return {
    now: () => at,
    later: (ms, run) => {
      const timer = { due: at + ms, run };
      timers.add(timer);
      return () => void timers.delete(timer);
    },
    pass: (ms) => {
      const end = at + ms;
      for (;;) {
        const next = [...timers].filter((t) => t.due <= end).sort((a, b) => a.due - b.due)[0];
        if (next === undefined) {
          break;
        }
        timers.delete(next);
        at = next.due;
        next.run();
      }
      at = end;
    },
  };
}

function setup(): { clock: ReturnType<typeof fake>; waits: any; sent: string[]; tap: (handle?: string, press?: string, phone?: boolean) => void } {
  const clock = fake();
  const waits = Tap.createWaits(clock);
  const sent: string[] = [];
  const tap = (handle = "calm-otter-7k2m", press = "A", phone = true) =>
    waits.start({ project: "p", handle, press, label: `${press} · Build it now`, send: (closing: boolean) => sent.push(`${handle} ${press}${closing ? " closing" : ""}`) }, phone);
  return { clock, waits, sent, tap };
}
const key = "p/calm-otter-7k2m";

test("on a wide screen a click sends at once, as before", () => {
  const { sent, waits, tap } = setup();
  tap("calm-otter-7k2m", "A", false);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  assert.deepEqual(waits.list(), []);
});

test("on a phone a tap goes out once, 5 seconds later", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(4_999);
  assert.deepEqual(sent, [], "not before 5 seconds");
  assert.equal(waits.list()[0].state, "waiting");
  clock.pass(1);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  clock.pass(60_000);
  waits.flush();
  assert.deepEqual(sent, ["calm-otter-7k2m A"], "once");
});

test("after Take back nothing is sent, and the card can say so", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(3_000);
  waits.takeBack(key);
  assert.equal(waits.list()[0].state, "back");
  clock.pass(10_000);
  waits.flush();
  assert.deepEqual(sent, []);
  clock.pass(Tap.NOTE_MS);
  assert.deepEqual(waits.list(), [], "the note goes by itself");
});

test("a new tap after Take back waits its own 5 seconds", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  waits.takeBack(key);
  tap("calm-otter-7k2m", "B");
  clock.pass(5_000);
  assert.deepEqual(sent, ["calm-otter-7k2m B"]);
});

test("a refresh and a second tap neither end nor restart the wait; another request waits beside it", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(3_000);
  waits.settle(() => null);
  tap("calm-otter-7k2m", "B");
  tap("lazy-lynx-9a9a", "B");
  clock.pass(2_000);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  clock.pass(3_000);
  assert.deepEqual(sent, ["calm-otter-7k2m A", "lazy-lynx-9a9a B"]);
});

test("a hidden or closed page sends at once, once", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(1_000);
  waits.flush();
  assert.deepEqual(sent, ["calm-otter-7k2m A closing"]);
  waits.flush();
  clock.pass(10_000);
  assert.equal(sent.length, 1);
});

test("a request answered or withdrawn elsewhere is not sent, and the card says why", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  waits.settle((w: any) => (w.key === key ? "answered by the PM: B" : null));
  clock.pass(10_000);
  waits.flush();
  assert.deepEqual(sent, []);
  assert.deepEqual([waits.list()[0].state, waits.list()[0].why], ["closed", "answered by the PM: B"]);
  waits.dismiss(key);
  assert.deepEqual(waits.list(), []);
});

test("a tap just after the buttons moved by themselves is ignored; after the user's own scroll it counts", () => {
  let at = 0;
  const guard = Tap.createGuard(() => at);
  guard.see(300);
  at = 1_000;
  guard.down(300);
  assert.equal(guard.allows(300), true, "they stood still; the user's scroll leaves their place in the page as it is");
  guard.see(240);
  assert.equal(guard.allows(240), false, "the row above went a moment ago");
  at = 1_399;
  assert.equal(guard.allows(240), false);
  at = 1_400;
  assert.equal(guard.allows(240), true);
  guard.down(240);
  at = 3_000;
  assert.equal(guard.allows(180), false, "moved while the finger was down");
  at = 4_000;
  guard.down(180);
  guard.see(200);
  at = 5_000;
  assert.equal(guard.allows(200), false, "moved while the finger was down, however long it stayed down");
  at = 6_000;
  guard.down(200);
  assert.equal(guard.allows(200, 5_800), false, "the page scrolled itself a moment ago");
});

test("buttons that just appeared don't take a tap at once", () => {
  let at = 0;
  const guard = Tap.createGuard(() => at);
  guard.see(300);
  at = 200;
  assert.equal(guard.allows(300), false);
  at = 500;
  assert.equal(guard.allows(300), true);
});

const good = { button: "A", pageX: 100.25, pageY: 812, screenX: 100, screenY: 852, top: 290, height: 44, inner: 664, vv: 664, vvTop: 0, scrollY: 500, openMs: 90_000, shownMs: 4_000 };

test("the log line has the request's name, the button and the numbers", () => {
  assert.equal(
    Tap.tapLine("calm-otter-7k2m", good),
    "tap calm-otter-7k2m button=A pageX=100.3 pageY=812 screenX=100 screenY=852 top=290 height=44 inner=664 vv=664 vvTop=0 scrollY=500 openMs=90000 shownMs=4000",
  );
  assert.equal(Tap.tapLine("q-f005", { button: "take-back", of: "dismiss", pageY: 5 }), "tap q-f005 button=take-back of=dismiss pageY=5");
});

test("nothing but the known names and numbers in a sane range reaches the line", () => {
  const dirty = { ...good, button: "B", of: "the secret plan", pageX: 1e12, pageY: "812", screenX: Number.NaN, screenY: -1e9, top: { x: 1 }, text: "the secret plan", question: "secret".repeat(1000), openMs: -1 };
  const line = Tap.tapLine("calm-otter-7k2m", dirty);
  assert.equal(line, "tap calm-otter-7k2m button=B height=44 inner=664 vv=664 vvTop=0 scrollY=500 shownMs=4000");
  for (const bad of [undefined, null, 5, "A", [], {}, { ...good, button: "the secret plan" }]) {
    assert.equal(Tap.tapLine("calm-otter-7k2m", bad), null, JSON.stringify(bad));
  }
  assert.equal(Tap.tapLine("what is the secret plan", good), null);
  assert.equal(Tap.tapLine(undefined, good), null);
});

test("a closed request says what closed it", () => {
  assert.equal(Tap.closedWords({ by: "pm", answer: "B", outcome: null }), "answered by the PM: B");
  assert.equal(Tap.closedWords({ by: "user", answer: "", outcome: "dismissed" }), "dismissed by you");
  assert.equal(Tap.closedWords(undefined), "it was withdrawn or is no longer open");
});

const question = (handle: string): any => ({
  code: handle, handle, id: "0001", project: "demo", act: "decide", kind: "question", text: "When?", who: "coordinator of 0001", asker: "coordinator", programme: null, about: null, inactive: null, snoozed: null, back: null, badge: null, rank: "none",
  blocks: [], since: "2026-12-20T10:00:00Z", age: "1h", escalated: null, held: null, note: null, context: null, options: ["Build it now", "Later"], link: null, t3: false, pr: null, merge: null, owner: { programme: null, braid: "0001", title: "Braid" },
});

test("a waiting tap shows on its request what will go out, with Take back; another read keeps it", () => {
  const q = question("calm-otter-7k2m");
  const panel = (): string => page.renderToStaticMarkup(page.createElement(page.Tooltip.Provider, null, page.createElement(page.QuestionsPanel, { questions: [q, question("lazy-lynx-9a9a")], decided: [], open: true, setOpen: () => {}, refresh: () => {}, phone: true, width: { now: 400, max: 800, set: () => {} }, projects: ["demo"] })));
  page.waits.start({ project: "demo", handle: q.handle, press: "A", label: "A · Build it now", data: q, send: () => {} }, true);
  const html = panel();
  assert.match(html, /data-waiting="calm-otter-7k2m"/);
  assert.match(html, /A · Build it now<\/span>.*sends in (<!-- -->)?5(<!-- -->)? s<.*Take back/);
  assert.equal(panel().includes("data-waiting"), true, "drawn again, still waiting");
  const onCard = page.renderToStaticMarkup(page.createElement(page.CardActions, { project: "demo", handle: q.handle, look: false }));
  assert.match(onCard, /data-waiting="calm-otter-7k2m".*Take back/, "a board card's request box waits with it");
  page.waits.takeBack("demo/calm-otter-7k2m");
  assert.equal(panel().includes("data-waiting"), false);
  page.waits.dismiss("demo/calm-otter-7k2m");
});

test("a page being closed sends before it gets another turn, in a request that outlives it", () => {
  session.setItem("braid-token", "t0ken");
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Promise(() => {});
  }) as typeof fetch;
  page.waits.start({ project: "demo", handle: "lazy-lynx-9a9a", press: "dismiss", label: "Dismiss", send: (closing: boolean) => void page.submit("demo", "lazy-lynx-9a9a", "dismiss", "Dismiss", () => {}, undefined, { tap: { button: "dismiss", pageY: 5 }, closing }) }, true);
  page.waits.flush();
  assert.equal(calls.length, 1, "sent in the same turn as the page's event");
  assert.equal(calls[0]?.init.keepalive, true);
  assert.equal((calls[0]?.init.headers as Record<string, string>)["x-braid-token"], "t0ken");
  const { id, ...sent } = JSON.parse(String(calls[0]?.init.body)) as { id: string };
  assert.match(id, /^c-[0-9a-f]{12}$/, "the click's own id: the page may send it again when it comes back");
  assert.deepEqual(sent, { project: "demo", handle: "lazy-lynx-9a9a", close: "dismiss", tap: { button: "dismiss", pageY: 5 } });
  globalThis.fetch = realFetch;
});

test("a click no pointer made (Enter, the keyboard's Go) records no position", () => {
  const event = (detail: number): any => ({ detail, pageX: 10, pageY: 20, screenX: 10, screenY: 20, currentTarget: { getBoundingClientRect: () => ({ top: 5, height: 44 }) } });
  Object.assign(globalThis, { matchMedia: () => ({ matches: true }), window: { innerHeight: 640, scrollY: 0, visualViewport: null } });
  try {
    assert.equal(page.tapOf(event(1), "send")?.button, "send");
    assert.equal(page.tapOf(event(0), "send"), undefined);
  } finally {
    delete (globalThis as any).matchMedia;
    delete (globalThis as any).window;
  }
});

test("on the phone the scroll place is the inner area's, so a tap records the same numbers as when the document scrolled", () => {
  // The document stays at 0 and `.board-page` is scrolled by 500 (0217): pageY minus scrollY is still the place in the window.
  const event: any = { detail: 1, pageX: 10, pageY: 320, screenX: 10, screenY: 360, currentTarget: { getBoundingClientRect: () => ({ top: 300, height: 44 }) } };
  const document = { querySelector: (selector: string) => (selector === ".board-page" ? { scrollTop: 500 } : null) };
  Object.assign(globalThis, { document, matchMedia: () => ({ matches: true }), window: { innerHeight: 720, scrollY: 0, visualViewport: null } });
  try {
    const tap = page.tapOf(event, "A");
    assert.deepEqual([tap?.pageY, tap?.scrollY, tap?.top], [820, 500, 300]);
  } finally {
    delete (globalThis as any).document;
    delete (globalThis as any).matchMedia;
    delete (globalThis as any).window;
  }
});

test("the board writes one line for a phone tap, and a missing or broken recording leaves the answer as it is", async () => {
  const Rec: any = await load("../../dist/braids/requests.js");
  const Board: any = await load("../../dist/commands/board.js");
  const w = world();
  const ask = (n: number): string => Rec.openRequest(w.root, { id: "0001", kind: "question", text: `When, number ${n}?`, context: "Why.", options: ["Now", "Later"], at: "2026-12-20T10:00:00.000Z", thread: null }).handle;
  const t3 = () => Promise.resolve({ status: 0, stdout: "", stderr: "" });
  const action = (name: string) => (name === "answer" ? Board.answerAction(() => new Map(), w.root, t3) : undefined);
  const started: { server: Server; token: string; close(): Promise<void> } = await Board.startBoardWith({ ...Board.demoSources(), action }, join(scratch, "no-web"));
  const written: string[] = [];
  const write = process.stderr.write.bind(process.stderr);
  try {
    const base = `http://127.0.0.1:${(started.server.address() as AddressInfo).port}`;
    const post = (name: string, body: object): Promise<Response> => realFetch(`${base}/api/action/${name}`, { method: "POST", headers: { "content-type": "application/json", "x-braid-token": started.token, "x-braid-request": "1" }, body: JSON.stringify(body) });
    process.stderr.write = ((chunk: string | Uint8Array) => {
      written.push(String(chunk));
      return true;
    }) as typeof process.stderr.write;
    const tapLines = () => written.filter((l) => / tap /.test(l));
    const recordings: readonly (object | string | number | undefined)[] = [
      good,
      undefined,
      { ...good, pageX: 1e300, extra: "x".repeat(20_000), button: "A" },
      "not a recording",
      7,
      { button: "When, number 4?" },
    ];
    for (const [n, tap] of recordings.entries()) {
      const handle = ask(n);
      const reply = await post("answer", { project: "demo", handle, text: "A", ...(tap === undefined ? {} : { tap }) });
      assert.equal(reply.status, 200, `${n}: ${await reply.text()}`);
      assert.equal(Rec.loadRecord(w.root).requests.find((r: any) => handle.endsWith(r.code.slice(2))).state, "answered", String(n));
    }
    assert.equal(tapLines().length, 2, "the good one and the oversized one's known fields");
    assert.match(tapLines()[0] as string, /POST \/api\/action\/answer from local .*: tap [a-z0-9-]+ button=A pageX=100\.3 .*shownMs=4000\n$/);
    assert.doesNotMatch(tapLines().join(""), /number|Now|Later|xxx|pageX=1e/);
    written.length = 0;
    const back = await post("tap", { project: "demo", handle: "calm-otter-7k2m", tap: { button: "take-back", of: "B", pageY: 700 } });
    assert.equal(back.status, 200);
    assert.equal(written.length, 1, written.join(""));
    assert.match(written[0] as string, /tap calm-otter-7k2m button=take-back of=B pageY=700\n$/);
    written.length = 0;
    const refused = await post("tap", { project: "the secret plan", handle: "calm-otter-7k2m", tap: { button: "take-back" } });
    assert.equal(refused.status, 400);
    assert.equal(written.length, 1, written.join(""));
    assert.match(written[0] as string, /POST \/api\/action\/tap from local .*: refused 400 after [0-9.]+ s\n$/);
  } finally {
    process.stderr.write = write;
    await started.close();
  }
});
