import "./support/git-pin.ts";
// 0204/H: a click is on the page from the click until it has happened, and what the board refuses of Take back, OK or Retry now is said on the
// card it was pressed on. The real App on a DOM of happy-dom, with the demo board's reads; the whole read never answers, the quick one only
// when a test lets it.
import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { load, scratch } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
// As the file system spells it: a drive letter written otherwise would bring a second copy of React into the bundle.
const web = realpathSync.native(fileURLToPath(new URL("../web", import.meta.url)));
const out = join(scratch, "click-shows-page");
const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");
const src = (f: string) => JSON.stringify(join(web, "src", f).replaceAll("\\", "/"));
await build({
  root: web,
  configFile: false,
  logLevel: "silent",
  resolve: { dedupe: ["react", "react-dom"] },
  plugins: [
    react(),
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("shows-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export { App } from ${src("App.tsx")}; export { act } from ${src("sends.ts")}; export { createElement } from "react"; export { createRoot } from "react-dom/client";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "shows-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});

const Board: any = await load("../../dist/commands/board.js");
const started: { server: Server; token: string; close(): Promise<void> } = await Board.startBoardWith(Board.demoSources(), join(scratch, "no-web"));
const base = `http://127.0.0.1:${(started.server.address() as AddressInfo).port}`;

const { Window } = await import("happy-dom");
const window: any = new Window({ url: `${base}/`, width: 1600, height: 1200 });
const realFetch = globalThis.fetch;
const put = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
for (const key of Object.getOwnPropertyNames(window)) {
  if (!(key in globalThis)) {
    put(key, window[key]);
  }
}
for (const key of ["window", "self"]) {
  put(key, window);
}
for (const key of ["document", "navigator", "location", "history", "localStorage", "sessionStorage", "matchMedia", "addEventListener", "removeEventListener", "dispatchEvent", "getComputedStyle", "Event", "CustomEvent", "scrollTo"]) {
  put(key, typeof window[key] === "function" && !/^[A-Z]/.test(key) ? window[key].bind(window) : window[key]);
}
let stream: { onmessage?: () => void } | undefined;
put("EventSource", class {
  static readonly CLOSED = 2;
  onmessage?: () => void;
  constructor() {
    stream = this;
  }
  close(): void {}
});

/** What the fake board does: whether a quick read answers, the clicks it lists, and what it refuses of the next press. */
const fake = { quick: true, rows: [] as any[], refuse: null as string | null, posted: [] as { action: string; body: any }[] };
const never = (): Promise<Response> => new Promise<Response>(() => {});
const headers = { "x-braid-token": started.token };
const read: any = await (async () => {
  for (;;) {
    const all: any = await (await realFetch(`${base}/api/all`, { headers })).json();
    if (all.braids.length > 0) {
      return all;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
})();
// A Hold all that is on, for Go all.
read.projects[0].holdAll.on = { since: "2026-12-27T10:00:00Z", who: "you", words: "freeze", waitsFor: null, asked: 2, answered: 1, still: [], failed: [], state: "working", braids: ["0001"], also: [], planHeld: [], limited: [], told: 2 };

put("fetch", async (path: string, init: RequestInit = {}) => {
  const url = new URL(path, base);
  if (url.pathname === "/api/all") {
    return url.searchParams.has("fresh") || !fake.quick ? never() : Response.json({ ...read, outgoing: fake.rows });
  }
  if (url.pathname.startsWith("/api/action/")) {
    const action = url.pathname.slice("/api/action/".length);
    fake.posted.push({ action, body: JSON.parse(String(init.body ?? "{}")) });
    if (fake.refuse !== null) {
      return Response.json({ error: fake.refuse }, { status: 400 });
    }
    return Response.json({ ok: true, saved: fake.posted.at(-1)?.body.click ?? "c-000000000000" });
  }
  return realFetch(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), ...headers } });
});

const sleep = (ms: number) => new Promise((over) => setTimeout(over, ms));
const page: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const root = window.document.createElement("div");
window.document.body.appendChild(root);
const drawn = page.createRoot(root);

after(async () => {
  drawn.unmount();
  await window.happyDOM.close();
  await started.close();
  globalThis.fetch = realFetch;
});

async function seen(what: string, check: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !check(); i++) {
    await sleep(50);
  }
  assert.ok(check(), what);
}
const all = (selector: string): any[] => [...window.document.querySelectorAll(selector)];
// An open dialog's buttons only: the header's button behind it can have the same words.
const buttons = (): any[] => all(all("[role=dialog]").length > 0 ? "[role=dialog] button" : "button");
const button = (name: string | RegExp): any => buttons().find((b) => !b.disabled && [b.getAttribute("aria-label") ?? "", b.textContent.trim()].some((t) => (typeof name === "string" ? t === name : name.test(t))));
async function click(name: string | RegExp): Promise<void> {
  await seen(`a button ${String(name)}`, () => button(name) !== undefined);
  button(name).click();
  await sleep(30);
}
/** Types into a controlled input of React's. */
function type(selector: string, value: string): void {
  const input = window.document.querySelector(selector);
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
}
const text = (selector: string): string => all(selector).map((e) => e.textContent).join(" | ");
const marks = (): string => text("[data-card-mark]");
const line = (): string => text("[data-outgoing-line]");
/** The row the board lists for the last click posted. */
function row(more: object = {}): any {
  const last = fake.posted.at(-1) as { action: string; body: any };
  const { project, click: id, ...body } = last.body;
  return { project, id, at: new Date().toISOString(), action: last.action, body, label: last.action, tries: 0, lastTry: null, error: null, state: "waiting", steps: { recorded: false, pushed: false, told: false }, back: false, ...more };
}

/**
 * One click from the page: it stays in sight while no read has arrived since the save, then with the quick read's row, and goes once
 * the list no longer has it. `press`: the clicks on the page that make it.
 */
async function stays(name: string, press: () => Promise<void>, mark: RegExp, banner = false): Promise<void> {
  fake.rows = [];
  fake.quick = true;
  stream?.onmessage?.();
  await seen(`${name}: nothing outgoing before`, () => line() === "" && marks() === "");
  const before = fake.posted.length;
  fake.quick = false;
  await press();
  await seen(`${name}: saved`, () => fake.posted.length > before);
  await sleep(300);
  const shows = (when: string): void => {
    assert.match(marks(), mark, `${name}: the mark ${when}`);
    assert.match(line(), /Outgoing: 1/, `${name}: the Outgoing line ${when}`);
    if (banner) {
      assert.match(text("[data-all-on-its-way]"), mark, `${name}: the banner ${when}`);
    }
  };
  shows("with no read since the save");
  fake.rows = [row()];
  fake.quick = true;
  stream?.onmessage?.();
  await sleep(300);
  shows("with the quick read, the whole one unanswered");
  fake.rows = [];
  stream?.onmessage?.();
  await seen(`${name}: gone once it is out`, () => line() === "" && marks() === "");
}

test("after Hold, Release, Go all, Hold all, continue how and a held programme's start the page is never without a sign of the click", { timeout: 180_000 }, async () => {
  window.localStorage.clear();
  drawn.render(page.createElement(page.App));
  await seen("the board is on the page", () => root.textContent.includes("Sample themes"));

  await stays("Hold", async () => {
    await click("Hold: stop this braid's threads");
    type("#hold-words", "freeze");
    await click(/^Hold$/);
  }, /Holding: /);
  await stays("Release", async () => {
    await click("Go: release the hold");
    await click(/^Go$/);
  }, /going out: released/);
  // The programmes panel, where a held programme's Start is: open at this width, one lane fewer leaving room for both panels. A held
  // programme the panel counts something for stands under Needs you, so ios-beta alone is left under Held (0205/D).
  await click("Held / paused, 1");
  await stays("a held programme's start", async () => {
    await click("Start: end the hold of ios-beta");
    await click(/^Start$/);
  }, /going out: released/);
  await stays("continue how?", async () => {
    await click(/^(Continue|Start)…: ios-beta is held; choose how$/);
    await click("Only 0005");
  }, /going out: released/);
  await stays("Go all", async () => {
    await click("Go all: end Hold all; every other hold stays");
    await click(/^Go all$/);
  }, /going out: released/, true);
  await stays("Hold all", async () => {
    await click("Hold all: hold every open braid, one switch");
    type("#hold-all-words", "freeze");
    await click(/^Hold all \(/);
  }, /Holding: /, true);
  // A Merge and a Start had the same gap, of a moment.
  await stays("a Merge", async () => {
    void page.act("demo", "start", { id: "0039" }, () => {});
  }, /launching the coordinator/);
});

test("a Hold that is out before a read has it keeps a mark on its card", { timeout: 60_000 }, async () => {
  fake.quick = true;
  fake.rows = [];
  read.landed = [{ project: "demo", id: "c-00000000aaaa", at: new Date().toISOString(), action: "hold", body: { braid: "0012" }, label: "Hold 0012" }];
  stream?.onmessage?.();
  await seen("the mark", () => /the board is reading it/.test(marks()));
  delete read.landed;
  stream?.onmessage?.();
  await seen("gone with the read that has it", () => marks() === "");
});

for (const [name, press, more] of [
  ["Take back", "Take back", { action: "merge", body: { id: "0012", head: "a".repeat(12), pr: 4 } }],
  ["OK", "OK", { action: "hold", body: { braid: "0012" }, state: "refused", back: true, error: "no" }],
  ["Retry now", "Retry now", { action: "hold", body: { braid: "0012" }, state: "failing", back: true, error: "can't reach origin" }],
] as const) {
  test(`what the board refuses of ${name} is said on the card`, { timeout: 60_000 }, async () => {
    fake.quick = true;
    fake.refuse = null;
    fake.rows = [{ project: "demo", id: "c-00000000bbbb", at: new Date().toISOString(), label: name, tries: 1, lastTry: null, error: null, state: "waiting", steps: { recorded: false, pushed: false, told: false }, back: false, ...more }];
    stream?.onmessage?.();
    await seen("the button", () => all("[data-card-mark] button").some((b) => b.textContent === press));
    fake.refuse = `The board says no to ${name}`;
    all("[data-card-mark] button").find((b) => b.textContent === press).click();
    await seen("the refusal on the card", () => text("[data-card-mark] [data-card-refusal]").includes(`The board says no to ${name}`));
    // It stays with the next read, until the next press.
    stream?.onmessage?.();
    await sleep(200);
    assert.match(text("[data-card-refusal]"), /says no/);
    fake.refuse = null;
    all("[data-card-mark] button").find((b) => b.textContent === press).click();
    await seen("gone at the next press", () => text("[data-card-refusal]") === "");
    fake.rows = [];
    stream?.onmessage?.();
    await seen("gone with the click", () => marks() === "");
  });
}
