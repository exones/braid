import "./support/git-pin.ts";
// 0215: on the phone one tap only picks an answer, and Send sends it. 0208: a tap just after the buttons moved by themselves is ignored; the
// board's log gets the numbers of each phone tap and no text.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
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
      load: (id) => (id === "\0entry" ? `export { QuestionsPanel } from ${src("Questions.tsx")}; export { CardActions, WaitCard } from ${src("Close.tsx")}; export { BackNote } from ${src("CameBack.tsx")}; export { MarkLine } from ${src("CardMark.tsx")}; export { Row, Asked } from ${src("Outgoing.tsx")}; export { tapOf, waits } from ${src("waits.ts")}; export { submit } from ${src("sends.ts")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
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
// The page's own listeners for being hidden, closed and shown again, so a test can fire them.
const listeners = new Map<string, ((event: unknown) => void)[]>();
const listen = (name: string, run: (event: unknown) => void): void => void listeners.set(name, [...(listeners.get(name) ?? []), run]);
const shown = { visibilityState: "visible", addEventListener: listen };
Object.assign(globalThis, { addEventListener: listen, document: shown });
const page: any = await import(pathToFileURL(join(out, "app.mjs")).href);
delete (globalThis as any).addEventListener;
delete (globalThis as any).document;
const fire = (name: string, state = "visible"): void => {
  shown.visibilityState = state;
  Object.assign(globalThis, { document: shown });
  try {
    for (const run of listeners.get(name) ?? []) {
      run({ persisted: true });
    }
  } finally {
    delete (globalThis as any).document;
  }
};
const realFetch = globalThis.fetch;

function fake(): { later: (ms: number, run: () => void) => () => void; pass: (ms: number) => void } {
  let at = 0;
  const timers = new Set<{ due: number; run: () => void }>();
  return {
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
    waits.start({ project: "p", handle, press, label: `${press} · Build it now`, send: () => sent.push(`${handle} ${press}`) }, phone);
  return { clock, waits, sent, tap };
}
const key = "p/calm-otter-7k2m";

test("on a wide screen a click sends at once, as before", () => {
  const { sent, waits, tap } = setup();
  tap("calm-otter-7k2m", "A", false);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  assert.deepEqual(waits.list(), []);
});

test("on a phone a tap only picks: no time passing sends it", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(24 * 3_600_000);
  assert.deepEqual(sent, []);
  assert.equal(waits.list()[0].state, "waiting");
});

test("Send sends the picked answer exactly once", () => {
  const { sent, waits, tap } = setup();
  tap();
  waits.send(key);
  waits.send(key);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  assert.deepEqual(waits.list(), []);
});

test("after Change nothing is sent, the card can say so, and Send has nothing to send", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  waits.takeBack(key);
  assert.equal(waits.list()[0].state, "back");
  waits.send(key);
  assert.deepEqual(sent, []);
  clock.pass(Tap.NOTE_MS);
  assert.deepEqual(waits.list(), [], "the note goes by itself");
});

test("a new pick after Change waits again, past the old note's time", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  waits.takeBack(key);
  tap("calm-otter-7k2m", "B");
  clock.pass(Tap.NOTE_MS);
  assert.equal(waits.list()[0].press, "B");
  waits.send(key);
  assert.deepEqual(sent, ["calm-otter-7k2m B"]);
});

test("a refresh and a second tap leave the pick as it is; another request waits beside it", () => {
  const { sent, waits, tap } = setup();
  tap();
  waits.settle(() => null);
  tap("calm-otter-7k2m", "B");
  tap("lazy-lynx-9a9a", "B");
  waits.send(key);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  assert.deepEqual(waits.list().map((w: any) => [w.handle, w.press, w.state]), [["lazy-lynx-9a9a", "B", "waiting"]]);
});

test("a hidden, closed or shown again page sends no pick", () => {
  let sent = 0;
  page.waits.start({ project: "demo", handle: "lazy-lynx-9a9a", press: "dismiss", label: "Dismiss", send: () => void sent++ }, true);
  fire("visibilitychange", "hidden");
  fire("pagehide");
  fire("visibilitychange");
  fire("pageshow");
  assert.equal(sent, 0);
  assert.equal(page.waits.list()[0].state, "waiting");
  page.waits.takeBack("demo/lazy-lynx-9a9a");
  page.waits.dismiss("demo/lazy-lynx-9a9a");
});

test("a request answered or withdrawn elsewhere is not sent, and the card says why", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  waits.settle((w: any) => (w.key === key ? "answered by the PM: B" : null));
  clock.pass(10_000);
  waits.send(key);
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

test("the 400 ms are counted to where the finger went down, not to the click", () => {
  let at = 0;
  const guard = Tap.createGuard(() => at);
  guard.see(300);
  for (const down of [342, 390]) {
    at = down;
    guard.down(300);
    at = down + 70;
    assert.equal(guard.allows(300), false, `down at ${down}, click after 400`);
  }
  // A busy page hears the finger late: the time it went down counts.
  at = 700;
  guard.down(300, 390);
  assert.equal(guard.allows(300), false, "heard late");
  at = 800;
  guard.down(300);
  at = 870;
  assert.equal(guard.allows(300), true);
});

test("a click no finger made (the keyboard) is counted from the click", () => {
  let at = 0;
  const guard = Tap.createGuard(() => at);
  guard.see(300);
  at = 399;
  assert.equal(guard.allows(300), false);
  at = 400;
  assert.equal(guard.allows(300), true);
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
  // The code is not the name, as on every request with words: the panel must find the pick by the name.
  code: `q-${handle.slice(-4)}`, handle, id: "0001", project: "demo", act: "decide", kind: "question", text: "When?", who: "coordinator of 0001", asker: "coordinator", programme: null, about: null, inactive: null, snoozed: null, back: null, badge: null, rank: "none",
  blocks: [], since: "2026-12-20T10:00:00Z", age: "1h", escalated: null, held: null, note: null, context: null, options: ["Build it now", "Later"], link: null, t3: false, pr: null, merge: null, owner: { programme: null, braid: "0001", title: "Braid" },
});

test("a pick shows what will go out, not sent, with Send above Change; another read keeps it", () => {
  const q = question("calm-otter-7k2m");
  const panel = (): string => page.renderToStaticMarkup(page.createElement(page.Tooltip.Provider, null, page.createElement(page.QuestionsPanel, { questions: [q, question("lazy-lynx-9a9a")], decided: [], open: true, setOpen: () => {}, refresh: () => {}, phone: true, width: { now: 400, max: 800, set: () => {} }, projects: ["demo"] })));
  page.waits.start({ project: "demo", handle: q.handle, press: "A", label: "A · Build it now", data: q, send: () => {} }, true);
  const html = panel();
  assert.match(html, /data-waiting="calm-otter-7k2m"/);
  assert.match(html, /A · Build it now<\/span><span[^>]*>Not sent yet<\/span>.*<button[^>]*>Send A<\/button><button[^>]*>Change<\/button>/);
  assert.equal(panel().includes("data-waiting"), true, "drawn again, still waiting");
  const onCard = page.renderToStaticMarkup(page.createElement(page.CardActions, { project: "demo", handle: q.handle, look: false }));
  assert.match(onCard, /data-waiting="calm-otter-7k2m".*Send A<\/button>.*Change/, "a board card's request box waits with it");
  page.waits.takeBack("demo/calm-otter-7k2m");
  assert.equal(panel().includes("data-waiting"), false);
  page.waits.dismiss("demo/calm-otter-7k2m");
});

test("Send's words for Dismiss and Acknowledge", () => {
  for (const [press, label] of [["dismiss", "Dismiss"], ["ack", "Acknowledge"]] as const) {
    page.waits.start({ project: "demo", handle: "calm-otter-7k2m", press, label, send: () => {} }, true);
    const html = page.renderToStaticMarkup(page.createElement(page.CardActions, { project: "demo", handle: "calm-otter-7k2m", look: true }));
    assert.match(html, new RegExp(`>Send: ${label}</button>`));
    page.waits.takeBack("demo/calm-otter-7k2m");
    page.waits.dismiss("demo/calm-otter-7k2m");
  }
});

test("Send takes no tap just after the card appeared, so a double tap on an answer doesn't send it", async () => {
  let sent = 0;
  page.waits.start({ project: "demo", handle: "calm-otter-7k2m", press: "A", label: "A · Build it now", send: () => void sent++ }, true);
  // The card drawn by hand, so its Send button's own handlers can be called without a browser.
  let drawn: any;
  page.renderToStaticMarkup(page.createElement(() => (drawn = page.WaitCard({ wait: page.waits.list()[0] }))));
  const send = [drawn.props.children].flat().find((c: any) => c?.type === "button" && c.props.children === "Send A");
  Object.assign(globalThis, { matchMedia: () => ({ matches: true }), window: { scrollY: 0 } });
  let gone: (() => void) | undefined;
  try {
    gone = send.props.ref?.({ getBoundingClientRect: () => ({ top: 300 }) });
    const tap = (): void => {
      send.props.onPointerDown?.();
      send.props.onClick({ stopPropagation: () => {} });
    };
    tap();
    assert.equal(sent, 0, "the second tap of a double tap");
    await new Promise((done) => setTimeout(done, Tap.STILL_MS + 50));
    tap();
    assert.equal(sent, 1);
  } finally {
    gone?.();
    delete (globalThis as any).matchMedia;
    delete (globalThis as any).window;
  }
});

test("Send counts its 400 ms from when the card is painted, not from when it is added to the page", async () => {
  let sent = 0;
  page.waits.start({ project: "demo", handle: "calm-otter-7k2m", press: "A", label: "A · Build it now", send: () => void sent++ }, true);
  let drawn: any;
  page.renderToStaticMarkup(page.createElement(() => (drawn = page.WaitCard({ wait: page.waits.list()[0] }))));
  const send = [drawn.props.children].flat().find((c: any) => c?.type === "button" && c.props.children === "Send A");
  let frame: (() => void) | undefined;
  Object.assign(globalThis, { matchMedia: () => ({ matches: true }), window: { scrollY: 0 }, requestAnimationFrame: (run: () => void) => ((frame = run), 1), cancelAnimationFrame: () => {} });
  const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
  let gone: (() => void) | undefined;
  try {
    gone = send.props.ref?.({ getBoundingClientRect: () => ({ top: 300 }) });
    const tap = (): void => {
      send.props.onPointerDown?.();
      send.props.onClick({ stopPropagation: () => {} });
    };
    // A slow page: the first frame comes long after the button was added.
    await wait(Tap.STILL_MS + 50);
    frame?.();
    await wait(20);
    tap();
    assert.equal(sent, 0, "just painted");
    await wait(Tap.STILL_MS);
    tap();
    assert.equal(sent, 1);
  } finally {
    gone?.();
    for (const name of ["matchMedia", "window", "requestAnimationFrame", "cancelAnimationFrame"]) {
      delete (globalThis as any)[name];
    }
    page.waits.takeBack("demo/calm-otter-7k2m");
    page.waits.dismiss("demo/calm-otter-7k2m");
  }
});

test("a card that came back takes no tap just after it appeared on its Send again", async () => {
  let posts = 0;
  session.setItem("braid-token", "t0ken");
  globalThis.fetch = (() => {
    posts++;
    return new Promise(() => {});
  }) as typeof fetch;
  const came = { id: "c-000000000001", project: "demo", handle: "calm-otter-7k2m", kind: "refused", text: "A", words: "A · Build it now", why: "No.", at: 0, own: false, close: false, snooze: false };
  // The card drawn by hand, as for Send above.
  let drawn: any;
  page.renderToStaticMarkup(page.createElement(() => (drawn = page.BackNote({ came, refresh: () => {} }))));
  const row = [drawn.props.children].flat().find((c: any) => c?.type === "div" && c.props.onPointerDown !== undefined);
  const again = [row.props.children].flat().find((c: any) => c?.type === "button");
  Object.assign(globalThis, { matchMedia: () => ({ matches: true }), window: { scrollY: 0 } });
  let gone: (() => void) | undefined;
  try {
    gone = row.props.ref?.({ getBoundingClientRect: () => ({ top: 300 }) });
    const tap = async (): Promise<void> => {
      row.props.onPointerDown();
      again.props.onClick();
      await new Promise((done) => setTimeout(done, 20));
    };
    await tap();
    assert.equal(posts, 0, "a tap that was on its way when the card appeared");
    await new Promise((done) => setTimeout(done, Tap.STILL_MS + 50));
    await tap();
    assert.equal(posts, 1);
  } finally {
    gone?.();
    delete (globalThis as any).matchMedia;
    delete (globalThis as any).window;
    globalThis.fetch = realFetch;
  }
});

test("Retry now on a card takes no tap just after it appeared", async () => {
  let posts = 0;
  session.setItem("braid-token", "t0ken");
  globalThis.fetch = (() => {
    posts++;
    return new Promise(() => {});
  }) as typeof fetch;
  const mark = { id: "c-000000000002", project: "demo", kind: "going", text: "Starting: may have started.", act: "retry" };
  let drawn: any;
  page.renderToStaticMarkup(page.createElement(() => (drawn = page.MarkLine({ mark }))));
  const row = [drawn.props.children].flat().find((c: any) => c?.type === "div" && c.props.onPointerDown !== undefined);
  const retry = [row.props.children].flat().find((c: any) => c?.type === "button");
  Object.assign(globalThis, { matchMedia: () => ({ matches: true }), window: { scrollY: 0 } });
  let gone: (() => void) | undefined;
  try {
    gone = row.props.ref?.({ getBoundingClientRect: () => ({ top: 300 }) });
    const tap = async (): Promise<void> => {
      row.props.onPointerDown();
      retry.props.onClick({ stopPropagation: () => {} });
      await new Promise((done) => setTimeout(done, 20));
    };
    await tap();
    assert.equal(posts, 0, "a tap that was on its way when the button appeared");
    await new Promise((done) => setTimeout(done, Tap.STILL_MS + 50));
    await tap();
    assert.equal(posts, 1);
  } finally {
    gone?.();
    delete (globalThis as any).matchMedia;
    delete (globalThis as any).window;
    globalThis.fetch = realFetch;
  }
});

for (const where of ["Row", "Asked"] as const) {
  test(`Send now ${where === "Row" ? "in the Outgoing list" : "in its note"} takes no tap just after it appeared`, async () => {
    let posts = 0;
    session.setItem("braid-token", "t0ken");
    globalThis.fetch = (() => {
      posts++;
      return new Promise(() => {});
    }) as typeof fetch;
    const id = `c-00000000000${where === "Row" ? 3 : 4}`;
    // A project each: a send waits its turn behind one of its project that has no reply.
    const project = `send-now-${where}`;
    (globalThis as any).localStorage.setItem("braid-sends", JSON.stringify([{ id, project, handle: "0001", press: "merge", action: "merge", body: { id: "0001", head: "abc1234" }, label: "Merge 0001", phase: "kept", started: Date.now(), note: null, gone: null }]));
    const e = { key: id, project, id, label: "Merge 0001", age: "11 min", steps: [], error: "Still not sent.", acts: ["send"], failing: false, unsaved: true, asks: true };
    let drawn: any;
    page.renderToStaticMarkup(page.createElement(() => (drawn = page[where]({ e, refresh: () => {} }))));
    const find = (node: any): any => (node?.props?.onPointerDown !== undefined ? node : [node?.props?.children].flat(3).map((c: any) => c?.props && find(c)).find(Boolean));
    const row = find(drawn);
    const send = [row.props.children].flat(3).find((c: any) => c?.type === "button");
    Object.assign(globalThis, { matchMedia: () => ({ matches: true }), window: { scrollY: 0 } });
    let gone: (() => void) | undefined;
    try {
      gone = row.props.ref?.({ getBoundingClientRect: () => ({ top: 300 }) });
      const tap = async (): Promise<void> => {
        row.props.onPointerDown();
        send.props.onClick();
        await new Promise((done) => setTimeout(done, 20));
      };
      await tap();
      assert.equal(posts, 0, "a tap that was on its way when the button appeared");
      await new Promise((done) => setTimeout(done, Tap.STILL_MS + 50));
      await tap();
      assert.equal(posts, 1);
    } finally {
      gone?.();
      delete (globalThis as any).matchMedia;
      delete (globalThis as any).window;
      (globalThis as any).localStorage.removeItem("braid-sends");
      globalThis.fetch = realFetch;
    }
  });
}

test("a request closed elsewhere while its pick waits stays in the panel and says nothing was sent", () => {
  const q = question("calm-otter-7k2m");
  page.waits.start({ project: "demo", handle: q.handle, press: "A", label: "A · Build it now", data: q, send: () => {} }, true);
  page.waits.settle((w: any) => (w.handle === q.handle ? "answered by the PM: B" : null));
  const html = page.renderToStaticMarkup(page.createElement(page.Tooltip.Provider, null, page.createElement(page.QuestionsPanel, { questions: [], decided: [], open: true, setOpen: () => {}, refresh: () => {}, phone: true, width: { now: 400, max: 800, set: () => {} }, projects: ["demo"] })));
  assert.match(html, /Nothing was sent: (<!-- -->)?answered by the PM: B/);
  page.waits.dismiss("demo/calm-otter-7k2m");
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
