import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The braid card's count chip (0169): counted from the Questions panel's list, never from the card's own data.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const list: any = await load("../dist/board/question-list.js");
const filter: any = await load("../dist/board/filter.js");

const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-card-chip-"));
after(() => rmSync(out, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");
await build({
  root: web,
  configFile: false,
  logLevel: "silent",
  // One entry, so the page's components and the renderer share one copy of React.
  plugins: [
    react(),
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("card-chip-entry") ? "\0entry" : null),
      load: (id) =>
        id === "\0entry"
          ? `export * from ${JSON.stringify(join(web, "src/App.tsx").replaceAll("\\", "/"))}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";`
          : null,
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "card-chip-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const place = { search: "", pathname: "/", hash: "" };
Object.assign(globalThis, { location: place, localStorage: store, sessionStorage: store });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const { createElement: h, renderToStaticMarkup, Tooltip } = app;

const question = (n: number, id: string, act: string, more: object = {}) => ({
  code: `q-${n}`, handle: `h-${n}`, id, project: "shop", act, kind: "decision", text: `secret text ${n}`, who: "coordinator of 0001", rank: "none", blocks: [], since: "2026-12-16T10:00:00Z", age: "1h", escalated: null, t3: false,
  owner: { programme: null, braid: id.slice(0, 4), title: "Braid" }, ...more,
});
// Two strands of 0001 and the braid itself ask; 0002 and another project's 0001 don't count.
const QUESTIONS = [question(1, "0001/A", "decide"), question(2, "0001/B", "decide"), question(3, "0001", "do"), question(4, "0002", "decide"), question(5, "0001", "merge", { project: "other" })];

const need = { kind: "decision", text: "a request on the card", verb: "asked", age: "1h", since: null, key: null, pr: null, who: "0001/A", more: 1, code: "q-1", act: "decide", blocks: [] };
// The card's own data knows one request only.
const card = (more: object = {}): any => ({
  id: "0001", project: "shop", title: "Braid", status: "In Progress", lane: "In Progress", labels: [], branch: null, pr: null, reason: null, need, ask: null, running: false, activity: null, done: 0, total: 0, strands: [],
  thread: null, threadRole: null, merge: null, start: null, coordinator: null, doneAt: null, pause: null, pm: null, pmAsk: null, asks: [need], programme: null, waits: [], long: [], alarms: [], section: null, dropped: null, queue: null, heldFrom: null, heldByLimit: null, waitsOn: null, ...more,
});
const render = (c: any, details: boolean) => renderToStaticMarkup(h(Tooltip.Provider, null, h(app.QuestionsContext.Provider, { value: QUESTIONS }, h(app.Card, { braid: c, details }))));

test("a braid card shows one chip counted as the panel's braid filter selects, and no request text", () => {
  const selected = list.ownerQuestions(QUESTIONS, { braid: "shop/0001" });
  assert.deepEqual(selected.map((q: any) => q.handle), ["h-1", "h-2", "h-3"]);
  const text = list.chipText(selected.map((q: any) => q.act));
  assert.equal(text, "❓ 3 · 2 decide · 1 do");
  for (const lane of ["In Progress", "Held", "To Do", "Queued", "Done"]) {
    for (const details of [true, false]) {
      const html = render(card({ lane }), details);
      assert.equal(html.split("data-request-chip").length - 1, 1, `${lane} ${details}`);
      assert.ok(html.includes(`>${text}</button>`), `${lane} ${details}: ${html}`);
      assert.ok(!html.includes("a request on the card") && !html.includes("secret text"), `${lane} ${details}`);
      assert.ok(html.includes(`data-target="${filter.ownerChipSearch("", { braid: "shop/0001" })}"`), html);
    }
  }
  assert.match(decodeURIComponent(filter.ownerChipSearch("", { braid: "shop/0001" })), /qbraid=shop\/0001/);
});

test("a need that is no request is a mark beside the chip (0205/D)", () => {
  const stall = { ...need, kind: "stalled", text: "nothing has moved", code: undefined, act: undefined };
  for (const details of [true, false]) {
    const html = render(card({ need: stall }), details);
    assert.ok(html.includes("nothing has moved") && html.includes("data-request-chip"), html);
  }
});

test("a line under a request is shown as what it is, with its strand", () => {
  const long = { ...need, kind: "long turn", text: "Long turn: npm test, 40m", code: undefined, act: undefined, who: "0001/A", more: 0 };
  const under = card({ total: 2, need: { ...need, also: long } });
  for (const details of [true, false]) {
    const html = render(under, details);
    assert.ok(html.includes("npm test, 40m") && !html.includes("a request on the card"), html);
    assert.ok(!html.includes("Question:") && !html.includes("no strand involved"), html);
    assert.ok(html.includes("data-sign=\"broke\"") && html.includes("0001/A"), "a broke mark names its strand, Details on or off (0205/D)");
  }
});

test("the PM line stays only while the PM handles it: a forwarded request and an FYI are in the chip", () => {
  const pm = (more: object) => ({ text: "Waiting on the PM's thing", age: "1h", since: "2026-12-16T10:00:00Z", kind: "decision", ...more });
  assert.ok(render(card({ pm: pm({}) }), true).includes("thing"));
  for (const more of [{ forwarded: true }, { fyi: true }]) {
    assert.ok(!render(card({ pm: pm(more) }), true).includes("thing"), JSON.stringify(more));
  }
});

test("the programme card's Next is one clamped line until it is clicked", () => {
  const html = renderToStaticMarkup(h(app.NextLine, { text: "Next: a\nb" }));
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /line-clamp-1/);
});
