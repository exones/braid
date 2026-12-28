import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// 0097/M: what the server says of a hold or a release is on the page. Each button sends through one of these three calls; here the
// server's reply is faked and the page's toasts are read.
/* eslint-disable @typescript-eslint/no-explicit-any */
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-toasts-ui-"));
after(() => rmSync(out, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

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
      resolveId: (id) => (id.endsWith("toasts-ui-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export * from ${src("Lanes.tsx")}; export * from ${src("Hold.tsx")}; export * from ${src("HoldAll.tsx")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "toasts-ui-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: store });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);

/** The server's reply to every action, and the bodies sent. */
let reply: object = {};
const sent: { url: string; body: any }[] = [];
globalThis.fetch = (async (url: string, init?: { body?: string }) => {
  sent.push({ url: String(url), body: JSON.parse(init?.body ?? "{}") });
  return new Response(JSON.stringify(reply), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;

/** The toasts as the page shows them. */
const page = (): string => app.renderToStaticMarkup(app.createElement(app.Toasts)).replaceAll("&#x27;", "'");

const HELD = "GitHub didn't answer for 0012: held as if open";
const DONE = "0016 is done: its hold is cleared, nothing to start";

test("Hold and a programme's Hold show which braids were held as if open", async () => {
  reply = { ok: true, text: HELD };
  await app.postHold({ project: "shop", programme: "demo", words: "stop" });
  assert.equal(sent.at(-1)?.url, "/api/action/hold");
  assert.ok(page().includes(HELD));
});

test("Hold all shows them with the project's name", async () => {
  reply = { ok: true, text: HELD };
  await app.postHold({ project: "shop", all: true, words: "stop" }, "shop");
  assert.ok(page().includes(`shop: ${HELD}`));
});

test("Go and a programme's release show that a finished braid's hold was cleared", async () => {
  reply = { ok: true, text: DONE, told: [], failed: [] };
  await app.postGo({ project: "shop", braid: "0016" });
  assert.equal(sent.at(-1)?.url, "/api/action/go");
  assert.ok(page().includes(DONE));
});

test("Go all shows it for each project", async () => {
  reply = { ok: true, text: DONE, told: [], failed: [] };
  assert.deepEqual(await app.goAllProjects(["shop", "blog"]), []);
  assert.deepEqual(sent.slice(-2).map((s) => s.body), [{ project: "shop", all: true }, { project: "blog", all: true }]);
  assert.ok(page().includes(`shop: ${DONE}`));
  assert.ok(page().includes(`blog: ${DONE}`));
});
