import "./support/git-pin.ts";
// A phone's pick, its Send and a click on the list don't draw the whole page again (0204/D): the real App on a DOM of happy-dom, against the demo
// board, with the draws of `App` itself counted.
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
const out = process.env["KEEP"] ?? join(scratch, "redraw-page");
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
      name: "count",
      enforce: "pre",
      transform: (code, id) => {
        if (!id.replaceAll("\\", "/").endsWith("/web/src/App.tsx")) {
          return null;
        }
        const counted = code.replace("export function App() {", "export function App() { globalThis.appDraws = (globalThis.appDraws ?? 0) + 1;");
        assert.notEqual(counted, code, "App is where the draws are counted");
        return counted;
      },
    },
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("redraw-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export { App } from ${src("App.tsx")}; export { waits } from ${src("waits.ts")}; export { act, submit } from ${src("sends.ts")}; export { createElement } from "react"; export { createRoot } from "react-dom/client";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "redraw-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});

const Board: any = await load("../../dist/commands/board.js");
const started: { server: Server; token: string; close(): Promise<void> } = await Board.startBoardWith(Board.demoSources(), join(scratch, "no-web"));
const base = `http://127.0.0.1:${(started.server.address() as AddressInfo).port}`;

const { Window } = await import("happy-dom");
const window: any = new Window({ url: `${base}/`, width: 1600, height: 1200 });
const realFetch = globalThis.fetch;
/** Whether the board still answers: without it a click stays on the list. */
let away = false;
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
put("EventSource", class {
  addEventListener(): void {}
  close(): void {}
});
put("fetch", (path: string, init: RequestInit = {}) =>
  // A request the board never answers, like one over a connection that hangs.
  away ? new Promise<Response>(() => {}) : realFetch(new URL(path, base), { ...init, headers: { ...(init.headers as Record<string, string> | undefined), "x-braid-token": started.token } }),
);

const sleep = (ms: number) => new Promise((over) => setTimeout(over, ms));
const draws = (): number => (globalThis as any).appDraws ?? 0;
const page: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const root = window.document.createElement("div");
window.document.body.appendChild(root);
const drawn = page.createRoot(root);

after(async () => {
  drawn.unmount();
  away = false;
  await window.happyDOM.close();
  await started.close();
  globalThis.fetch = realFetch;
});

/** Waits until the page has drawn nothing for a second. */
async function still(): Promise<void> {
  for (let i = 0, last = -1; i < 60 && (last !== draws() || draws() === 0); i++) {
    last = draws();
    await sleep(1000);
  }
}

test("neither a pick, its Send, a click on the list nor the list's clock draws the whole page again", { timeout: 120_000 }, async () => {
  drawn.render(page.createElement(page.App));
  await still();
  assert.match(root.textContent, /Sample themes/, "the board is on the page");

  let before = draws();
  page.waits.start({ project: "demo", handle: "q-d004", press: "A", label: "A", send: () => void page.submit("demo", "q-d004", "A", "A", () => {}) }, true);
  await sleep(2500);
  assert.equal(page.waits.list().length, 1);
  assert.equal(draws(), before, "a pick that waits for Send");

  away = true;
  before = draws();
  page.waits.send(page.waits.list()[0].key);
  await sleep(2500);
  assert.equal(page.waits.list().length, 0);
  assert.match(root.textContent, /Outgoing/, "Send put the click on the list");
  assert.equal(draws(), before, "the Send tap");

  before = draws();
  void page.act("demo", "queue", { id: "0012" }, () => {});
  await sleep(3500);
  assert.match(root.textContent, /saving…/, "the click is on its card");
  assert.equal(draws(), before, "a click on the list, and its clock");
});
