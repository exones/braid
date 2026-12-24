import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The pace's chips, cards and Queued lane as the page renders them (0135/B): a shadow wait changes nothing, a real one does,
// and the limits state stays on a paced chip.
/* eslint-disable @typescript-eslint/no-explicit-any */
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-pace-ui-"));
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
      resolveId: (id) => (id.endsWith("pace-ui-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export * from ${src("App.tsx")}; export * from ${src("Lanes.tsx")}; export * from ${src("Limits.tsx")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "pace-ui-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: store });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const { createElement: h, renderToStaticMarkup, Tooltip } = app;
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { demoLimits, demoT3, demoPauses } = await load("../dist/board/demo.js");

const wrap = (node: any) => renderToStaticMarkup(h(Tooltip.Provider, null, node));
const card = (more: object = {}): any => ({
  id: "0001", project: "shop", title: "Braid", status: "In Progress", lane: "Queued", labels: [], branch: null, pr: null, reason: null, need: null, ask: null, running: false, activity: null, done: 0, total: 0, strands: [],
  thread: null, threadRole: null, merge: null, start: null, coordinator: null, doneAt: null, pause: null, pm: null, pmAsk: null, asks: [], programme: "demo", waits: [], long: [], alarms: [], section: null, dropped: null,
  queue: { programme: "demo", place: 1, of: 3, since: "2026-12-16T10:00:00Z" }, heldFrom: null, heldByLimit: null, waitsOn: null, ...more,
});
const wait = (shadow: boolean) => ({ braid: "0001", strand: "0001/A", title: "Braid", project: "shop", programme: "demo", role: "worker", stage: "continuing", place: 1, since: new Date(Date.now() - 20 * 60_000).toISOString(), shadow, provider: "p", band: "over" });
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

test("a shadow wait leaves a queued card its place, buttons and colour; a real one stands apart with none", () => {
  const plain = wrap(h(app.Card, { braid: card(), details: false }));
  const shadow = wrap(h(app.Card, { braid: card({ slotWait: wait(true) }), details: false }));
  const real = wrap(h(app.Card, { braid: card({ slotWait: wait(false) }), details: false }));
  assert.match(text(shadow), /waiting for the PM\s*#1 of 3/);
  assert.match(text(shadow), /shadow: would have waited for a slot/);
  assert.ok(!shadow.includes("border-violet-500"));
  assert.equal(shadow.replace(/<div class="mt-1" data-slot-wait="shadow">.*?<\/div>/, ""), plain);
  assert.equal(wrap(h(app.MoveButtons, { braid: card({ slotWait: wait(true) }) })), wrap(h(app.MoveButtons, { braid: card() })));
  assert.match(text(real), /waiting for a slot/);
  assert.doesNotMatch(text(real), /waiting for the PM/);
  assert.equal(wrap(h(app.MoveButtons, { braid: card({ slotWait: wait(false) }) })), "");
  assert.equal(text(plain).match(/#1\b|\b1 of 3|next in line/g)?.length, 1, "the place shows once");
});

test("the Queued lane puts only a real wait under its own heading", () => {
  const lane = (c: any) => wrap(h(app.QueuedLane, { cards: [c], all: [c], braids: [c], render: (b: any) => h("p", null, `card ${b.id}`) }));
  assert.ok(!lane(card({ slotWait: wait(true) })).includes("data-slot-section"));
  assert.equal(lane(card({ slotWait: wait(true) })), lane(card()));
  assert.match(text(lane(card({ slotWait: wait(false) }))), /Waiting for a slot \(1\) card 0001/);
});

test("the paced chip keeps the limits state", () => {
  const view = demoLimits(demoT3(), new Map(demoPauses().map((p: any) => [p.braid, p])));
  const chip = (id: string, more: object) => {
    const providers = view.providers.map((p: any) => (p.instanceId === id ? { ...p, ...more } : p));
    const html = wrap(h(app.LimitChips, { view: { ...view, providers }, now: new Date(), onOpen: () => {} }));
    return html.split("<button").find((b: string) => b.includes(`>${id}<`)) ?? "";
  };
  assert.match(text(chip("codex", {})), /on pace/);
  const unknown = chip("codex", { state: "unknown", checkedAt: new Date(Date.now() - 40 * 60_000).toISOString() });
  assert.match(text(unknown), /no reading for 40 min/);
  assert.match(unknown, /border-dashed/);
  assert.doesNotMatch(text(unknown), /on pace/);
  const over = chip("codex", { state: "over" });
  assert.match(text(over), /\bover\b/);
  assert.match(over, /border-red-300/);
  const near = chip("codex", { state: "near" });
  assert.match(text(near), /\bnear\b/);
  assert.match(near, /border-amber-300/);
  assert.match(text(chip("cursor", {})), /not measured · no pace, never waits/);
  assert.match(chip("cursor", {}), /<b>cursor<\/b>/);
});

test("a programme card shows its two waits as two pills", () => {
  const html = wrap(h(app.ProgrammeWaits, { p: { queued: 2, slotWaiting: 1 } }));
  assert.match(text(html), /1 launch waiting for a slot 2 braids waiting for the PM/);
  assert.equal(wrap(h(app.ProgrammeWaits, { p: { queued: 0 } })), "");
});
