import "./support/git-pin.ts";
// 0205/D: what a click on a card's mark leaves behind. The real App on a DOM of happy-dom, with the demo board's reads.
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
const out = join(scratch, "signs-page");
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
      resolveId: (id) => (id.endsWith("signs-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export { App } from ${src("App.tsx")}; export { createElement } from "react"; export { createRoot } from "react-dom/client";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "signs-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});

const Board: any = await load("../../dist/commands/board.js");
const started: { server: Server; token: string; close(): Promise<void> } = await Board.startBoardWith(Board.demoRowsSources(), join(scratch, "no-web"));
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
// No stream of changes: the page reads once.
put("EventSource", class {
  static readonly CLOSED = 2;
  close(): void {}
});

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
put("fetch", async (path: string, init: RequestInit = {}) => {
  const url = new URL(path, base);
  if (url.pathname === "/api/all") {
    return url.searchParams.has("fresh") ? never() : Response.json(read);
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

test("after a click on a mark the header counts what it did, and a row's link drops the braid filter that hides it (0205/D)", { timeout: 120_000 }, async () => {
  drawn.render(page.createElement(page.App));
  const forYou = (): string => window.document.querySelector("[data-for-you]")?.textContent ?? "";
  const linkOf = (): any => all('[data-sign="broke"] button').find((b) => /nobody acted/.test(b.textContent));
  await seen("the board with its marks", () => forYou() !== "" && all('[data-sign="waits"]').length > 1 && linkOf() !== undefined);
  const before = forYou();
  const card = (e: any): any => e.closest("[data-opens-details]");
  const mark = all('[data-sign="waits"]').find((m) => card(m) !== card(linkOf()));
  mark.click();
  await seen("the panel filtered to the braid", () => window.location.search.includes("qbraid="));
  await sleep(200);
  assert.equal(forYou(), before, "the header's number");
  linkOf().click();
  await seen("the link shows its row", () => !window.location.search.includes("qbraid="));
});
