import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The Held card's moves, the Queued lane's stubs, and the phone's icon-only action buttons with their hints (0170/D).
/* eslint-disable @typescript-eslint/no-explicit-any */
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-held-ui-"));
after(() => rmSync(out, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");
const src = (f: string) => JSON.stringify(join(web, "src", f).replaceAll("\\", "/"));
await build({
  root: web,
  configFile: false,
  logLevel: "silent",
  // One entry, so the page's components and the renderer share one copy of React.
  plugins: [
    react(),
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("held-ui-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export * from ${src("App.tsx")}; export * from ${src("Lanes.tsx")}; export * from ${src("Hint.tsx")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "held-ui-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: store });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const { createElement: h, renderToStaticMarkup, Tooltip } = app;

const holdView = (fromPlan = false) => ({ who: "you", since: "10:00", words: "w", waitsFor: null, holding: { sent: null, counting: false, answered: 0, total: 0, still: [], untold: [], limit: null, pm: false, fromPlan } });
const pause = (record: object = {}, fromPlan = false) => ({ state: "paused", phase: "paused", text: "Held", note: "n", hold: holdView(fromPlan), record: { braid: "0001", reason: "hold", ...record } });
const card = (more: object = {}): any => ({
  id: "0001", project: "shop", title: "Braid", status: "In Progress", lane: "Held", labels: [], branch: null, pr: null, reason: null, need: null, ask: null, running: false, activity: null, done: 0, total: 0, strands: [],
  thread: null, threadRole: null, merge: null, start: null, coordinator: null, doneAt: null, pause: pause(), pm: null, pmAsk: null, asks: [], programme: "demo", waits: [], long: [], alarms: [], section: null, dropped: null,
  queue: null, heldFrom: "In Progress", heldByLimit: null, waitsOn: null, ...more,
});
const wrap = (node: any) => renderToStaticMarkup(h(Tooltip.Provider, null, node));
const buttonsOf = (html: string): string[] => html.match(/<button\b[^>]*>.*?<\/button>/g) ?? [];
const labelled = (html: string, label: string): string => buttonsOf(html).find((b) => b.includes(`aria-label="${label}`)) ?? "";
/** What the button shows below `md`: its text without what `max-md:hidden` hides. */
const onPhone = (button: string): string => button.replace(/<span class="max-md:hidden">[^<]*<\/span>/g, "").replace(/<[^>]*>/g, "");
const onDesktop = (button: string): string => button.replace(/<span class="md:hidden">.*?<\/span>/g, "").replace(/<[^>]*>/g, "");

test("a Held card has Queue and To backlog, unless the hold can't be lifted from the card", () => {
  assert.deepEqual(app.heldMoves(card()), { queue: true, backlog: true });
  assert.deepEqual(app.heldMoves(card({ programme: null })), { queue: false, backlog: true }, "no programme: no line");
  assert.deepEqual(app.heldMoves(card({ pause: pause({ limit: {} }) })), { queue: true, backlog: false }, "a limit pause waits under the hold");
  for (const none of [card({ pause: pause({ heldAll: {} }) }), card({ pause: pause({}, true) }), card({ pause: { ...pause(), planStays: true } }), card({ lane: "Waiting" }), card({ pause: { ...pause(), hold: undefined } })]) {
    assert.deepEqual(app.heldMoves(none), { queue: false, backlog: false });
  }
  const html = wrap(h(app.MoveButtons, { braid: card() }));
  assert.ok(labelled(html, "Queue: release the hold"), html);
  assert.ok(labelled(html, "To backlog: release the hold"), html);
});

test("on a phone the card's action buttons show only an icon, keep their words from md up, and are labelled", () => {
  const cases: [any, string, string][] = [
    [card(), "Queue: release the hold", "Queue"],
    [card(), "To backlog: release the hold", "To backlog"],
    [card(), "Drop:", "Drop"],
    [card({ lane: "Queued" }), "Unqueue:", "Unqueue"],
    [card({ lane: "To Do", status: "Planned", section: "Planned" }), "Queue:", "Queue"],
    [card({ lane: "In Progress", requeue: true }), "Back to the queue", "Back to the queue"],
    [card({ lane: "Done", dropped: { why: "x", at: "2026-12-16T10:00:00Z" } }), "Undo drop", "Undo drop"],
  ];
  for (const [c, label, word] of cases) {
    const button = labelled(wrap(h(app.MoveButtons, { braid: c })), label);
    assert.ok(button, label);
    assert.equal(onPhone(button), "", `${label}: ${button}`);
    assert.match(button, /<span class="md:hidden"><svg/, label);
    assert.equal(onDesktop(button), word, label);
  }
});

test("Go and Hold on a card are icons with labels on every width", () => {
  const html = wrap(h(app.Card, { braid: card({ pause: pause({ thread: "t", at: "2026-12-16T10:00:00Z" }) }), details: false }));
  const go = labelled(html, "Go: release");
  assert.equal(go.replace(/<[^>]*>/g, ""), "", go);
  const running = wrap(h(app.Card, { braid: card({ lane: "In Progress", pause: null, thread: "t" }), details: false }));
  assert.equal(labelled(running, "Hold: stop").replace(/<[^>]*>/g, ""), "", running);
});

const line = (id: string, place: number, lane: string, more: object = {}) => card({ id, lane, pause: null, queue: { programme: "demo", place, of: 5, since: "2026-12-16T10:00:00Z" }, title: `T ${id}`, ...more });

test("a line member in another lane is a stub at its place in Queued, before the card behind it, and not one for a row's card", () => {
  const second = line("0002", 2, "Queued");
  const braids = [line("0001", 1, "In Progress"), second, line("0004", 4, "Held"), line("0005", 5, "Queued", { queue: { programme: "demo", place: 5, of: 5, outside: true } })];
  const stubs = app.lineStubs(braids, []);
  assert.deepEqual(stubs.map((s: any) => s.id), ["0001", "0004"]);
  assert.deepEqual(app.withStubs([second], stubs).map((x: any) => x.stub?.id ?? x.card.id), ["0001", "0002", "0004"]);
  assert.deepEqual(app.lineStubs(braids, [{ id: "P1", project: "shop", queue: { programme: "demo", place: 1, of: 5 } }]).map((s: any) => s.id), ["0004"]);
  const html = wrap(h(app.QueuedLane, { cards: [second], all: braids, stubs, render: (b: any) => h("div", null, `card ${b.id}`) }));
  assert.ok(html.indexOf("in Working, joins here after this step") < html.indexOf("card 0002"), html);
  assert.ok(html.indexOf("card 0002") < html.indexOf("in Held, keeps this place"), html);
  assert.ok(!wrap(h(app.QueuedLane, { cards: [], all: braids, stubs, render: () => null })).includes("The line is empty"));
});

test("a Held card dragged into Queued asks for the drop place, counted without itself", () => {
  const cards = [line("0002", 2, "Queued"), line("0003", 3, "Queued")];
  const ask = (held: any, index: number) => app.dropInQueued({ card: held, from: "held" }, cards, cards, index).body;
  const unplaced = card({ id: "0001" });
  assert.deepEqual(ask(unplaced, 0), { project: "shop", id: "0001", release: true, at: 2 });
  assert.deepEqual(ask(unplaced, 2), { project: "shop", id: "0001", release: true });
  const first = card({ id: "0001", queue: { programme: "demo", place: 1, of: 3 } });
  assert.deepEqual(ask(first, 1), { project: "shop", id: "0001", release: true, at: 2 });
  assert.deepEqual(ask(first, 2), { project: "shop", id: "0001", release: true, at: 3 });
});

test("a long press shows the hint and doesn't press the button; a tap or a scroll presses or does nothing", () => {
  const shown: boolean[] = [];
  let due: (() => void)[] = [];
  const timers = { set: (f: () => void) => (due.push(f), f), clear: (t: unknown) => (due = due.filter((f) => f !== t)) };
  const fire = () => {
    const now = due;
    due = [];
    now.forEach((f) => f());
  };
  const press = app.longPress((on: boolean) => shown.push(on), timers);
  press.down("touch");
  press.up();
  fire();
  assert.equal(press.swallow(), false, "a tap");
  assert.ok(!shown.includes(true));
  press.down("touch");
  fire();
  press.up();
  assert.equal(shown.at(-1), true, "held long enough: the hint is up");
  assert.equal(press.swallow(), true, "and the click that ends the press does nothing");
  fire();
  assert.equal(shown.at(-1), false, "the hint goes after a moment");
  press.down("touch");
  press.cancel();
  fire();
  assert.equal(press.swallow(), false, "a scroll cancels");
  press.down("mouse");
  fire();
  assert.equal(press.swallow(), false, "a mouse has the hover tooltip");
});
