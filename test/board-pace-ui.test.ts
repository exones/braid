import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The pace's chips and panel as the page renders them (0135/C): the approved states, the limits state on a chip, and none of the
// slots' words left.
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
      load: (id) => (id === "\0entry" ? `export * from ${src("App.tsx")}; export * from ${src("Lanes.tsx")}; export * from ${src("Limits.tsx")}; export { MODE_WORDS, queuedNotes } from ${src("../../src/board/pace-view.ts")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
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
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const view = (mode = "on") => demoLimits(demoT3(), new Map(demoPauses().map((p: any) => [p.braid, p])), new Date(), mode);
const block = (id: string, v = view(), more: object = {}) =>
  wrap(h(app.ProviderBlock, { p: { ...v.providers.find((p: any) => p.instanceId === id), ...more }, pace: v.pace, watching: null, page: "demo", ask: "demo", titles: (project: string, item: string) => `${project} title of ${item}`, now: new Date() }));

test("the paced chip keeps the limits state", () => {
  const v = view();
  const chip = (id: string, more: object) => {
    const providers = v.providers.map((p: any) => (p.instanceId === id ? { ...p, ...more } : p));
    const html = wrap(h(app.LimitChips, { view: { ...v, providers }, now: new Date(), onOpen: () => {} }));
    return html.split("<button").find((b: string) => b.includes(`>${id}<`)) ?? "";
  };
  assert.match(text(chip("codex", {})), /Session 75% left.*Week 53% left.*3 of 3 places lasts/);
  assert.match(text(chip("Claude_Work", {})), /no reading for 95 min/);
  assert.match(chip("Claude_Work", {}), /border-dashed/);
  assert.match(chip("codex", { state: "over" }), /border-red-300/);
  assert.match(text(chip("codex", { state: "near" })), /\bnear\b/);
  assert.match(chip("codex", { state: "near" }), /border-amber-300/);
  assert.match(text(chip("cursor", {})), /cursor not measured/);
});

test("the panel shows the places by item, with another project named and the title looked up by project and number", () => {
  const html = block("Claude_Backup");
  assert.match(text(html), /Claude_Backup · week 3 → 2 places/);
  assert.match(text(html), /Places: 2 0005\/A 0009\/A api 0001 3 at work, 2 places: overbooked by 1, because 0009\/A came back\. Nobody is stopped\./);
  assert.match(html, /title="api title of 0001"/);
  assert.match(html, /data-forecast/);
  assert.match(text(html), /Read again/);
  assert.match(text(block("Claude_Work")), /Places: 3 0041\/A 0042\/A free braid asked T3/);
  assert.match(text(block("Claude_Fresh")), /Places: 3 0007\/A 0007\/B free Paused, holds no place: 0003\/A waits for your answer, 3 h; 0011 nobody has worked on it for 26 h\./);
  assert.match(text(block("codex")), /Session .* an hour|speed known at/, "the session keeps a row, with its speed");
  assert.equal(app.titleOf([{ id: "0001", project: "a", title: "A's", strands: [{ id: "0001/B", title: "strand" }] }, { id: "0001", project: "b", title: "B's", strands: [] }], "b", "0001"), "B's");
  assert.equal(app.titleOf([{ id: "0001", project: "a", title: "A's", strands: [{ id: "0001/B", title: "strand" }] }], "a", "0001/B"), "strand");
});

test("Read again is there only while braid may ask T3", () => {
  const v = view();
  const off = { ...v, pace: { ...v.pace, settings: { ...v.pace.settings, refresh: false } } };
  assert.doesNotMatch(text(block("codex", off)), /Read again/);
  assert.doesNotMatch(text(block("cursor")), /Read again/);
});

test("no word of the slots is left on the page", () => {
  for (const mode of ["on", "shadow"]) {
    const v = view(mode);
    const page = v.providers.map((p: any) => block(p.instanceId, v)).join("") + wrap(h(app.LimitChips, { view: v, now: new Date(), onOpen: () => {} }));
    assert.doesNotMatch(text(page), /\bslots?\b|\bgap\b|\bband\b|shadow|reserv|(over|under|on) pace|budget|sets the pace|would (wait|have waited|go|queue)/i);
  }
});

test("a long path in a provider's reason breaks instead of widening the phone's page", () => {
  const reason = `no cache file /${"a-very-long-folder-name/".repeat(8)}caches/none.json; T3 has not checked this provider yet`;
  const html = block("codex", { ...view("off") }, { state: "unknown", reason, windows: [], checkedAt: null });
  assert.match(text(html), /no cache file/);
  assert.match(html, /<section class="[^"]*\[overflow-wrap:anywhere\]/);
});

test("a programme card shows the braids waiting for the PM", () => {
  assert.match(text(wrap(h(app.ProgrammeWaits, { p: { queued: 2 } }))), /^ *2 braids waiting for the PM *$/);
  assert.equal(wrap(h(app.ProgrammeWaits, { p: { queued: 0 } })), "");
});

test("the panel says what the mode does, and the Queued lane why nothing new starts (0135/J)", () => {
  assert.equal(app.MODE_WORDS.shadow, "Only measuring: nothing waits today.");
  assert.equal(app.MODE_WORDS.on, "A new story or strand starts only when a place is free.");
  const notes = (mode: string) => app.queuedNotes(view(mode).pace, false);
  assert.deepEqual(notes("shadow"), []);
  assert.deepEqual(notes("on"), ["Nothing new starts: 3 at work, 2 places. The next free place goes to 0035."]);
  const lane = wrap(h(app.QueuedLane, { cards: [], all: [], braids: [], notes: notes("on"), render: () => null }));
  assert.match(text(lane), /Nothing new starts: 3 at work, 2 places\./);
});
