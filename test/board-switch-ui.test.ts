import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// 0180/B: the board shows the programme hold as one switch. The Queued lane has one heading and one number 1 per line, the braids
// held on their own folded under it (no stubs, no cut titles), and drags that keep a held braid held; with no filter, Queued, Held and
// Not started are grouped by project and programme, Needs You and Working mixed by urgency; "continue how?" sends "only", "first" or
// nothing; a held programme says so on its card, with Start in the place of Hold (0200); Go all speaks by programme.
/* eslint-disable @typescript-eslint/no-explicit-any */
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-switch-ui-"));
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
      resolveId: (id) => (id.endsWith("switch-ui-entry") ? "\0entry" : null),
      load: (id) =>
        id === "\0entry"
          ? `export * from ${src("App.tsx")}; export * from ${src("Lanes.tsx")}; export * from ${src("Hold.tsx")}; export * from ${src("Groups.tsx")}; export * from ${src("HoldAll.tsx")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";`
          : null,
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "switch-ui-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: store });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const { createElement: h, renderToStaticMarkup, Tooltip } = app;

const SINCE = "2026-12-20T14:20:00Z";
const heldWith = (programme: string | null, more: object = {}) => ({ by: programme === null ? "all" : "programme", programme, all: programme === null, since: SINCE, who: "you", words: "usage pause", waitsFor: null, stopping: false, ...more });
const ownHold = (words: string) => ({ state: "paused", phase: "paused", text: "Held", note: "n", hold: { who: "you", since: "11:05", words, waitsFor: null, replies: "", holding: { sent: null, counting: false, answered: 0, total: 0, still: [], untold: [], limit: null, pm: false, fromPlan: false } }, record: { braid: "x", reason: "hold" } });
const card = (id: string, more: object = {}): any => ({
  id, project: "shop", title: `Title of ${id}, long enough that a cut would show`, status: "Planned", lane: "Queued", labels: [], branch: null, pr: null, reason: null, need: null, ask: null, running: false, activity: null, done: 0, total: 0, strands: [],
  thread: null, threadRole: null, merge: null, start: null, coordinator: null, doneAt: null, pause: null, pm: null, pmAsk: null, asks: [], programme: "revamp", waits: [], long: [], alarms: [], section: null, dropped: null,
  queue: null, heldFrom: null, heldByLimit: null, waitsOn: null, ...more,
});
const placed = (id: string, programme: string, place: number, of: number, more: object = {}) => card(id, { programme, queue: { programme, place, of, since: "2026-12-20T13:00:00Z" }, ...more });
const scope = (more: object = {}) => ({ heads: "programme", programmes: [], all: new Map(), ...more });
const wrap = (node: any, groups: object = scope()) => renderToStaticMarkup(h(Tooltip.Provider, null, h(app.GroupContext, { value: groups }, node)));
const count = (html: string, re: RegExp): number => html.match(re)?.length ?? 0;
const badge = (n: number) => new RegExp(`title="(Next in line \\(1 of \\d+\\)|Place ${n} of \\d+)"[^>]*>${n}<`, "g");

/** Two programmes: mobile has three braids held on their own (places 2, 4, 5); revamp is held, 0229 stops and joins at place 1, 0240 is held on its own. */
function twoLines() {
  const mobile = [placed("0318", "mobile", 1, 6), placed("0323", "mobile", 2, 6, { lane: "Held", pause: ownHold("wait for the security review") }), placed("0320", "mobile", 3, 6), placed("0325", "mobile", 4, 6, { lane: "Held", pause: ownHold("after the new design") }), placed("0327", "mobile", 5, 6, { lane: "Held", pause: ownHold("not before the summer release") }), placed("0322", "mobile", 6, 6)];
  const held = heldWith("revamp");
  const revamp = [placed("0229", "revamp", 1, 5, { lane: "In Progress", status: "Working", done: 3, total: 5, heldWith: { ...held, stopping: true } }), placed("0231", "revamp", 2, 5, { status: "Working", done: 2, total: 4, heldWith: held }), placed("0233", "revamp", 3, 5, { heldWith: held }), placed("0240", "revamp", 4, 5, { lane: "Held", pause: ownHold("wait for the contract"), heldWith: held }), placed("0246", "revamp", 5, 5, { heldWith: held, queue: { programme: "revamp", place: 5, of: 5, since: "2026-12-20T15:02:00Z" } })];
  const braids = [...mobile, ...revamp];
  const programmes = [{ project: "shop", slug: "revamp", key: "shop/revamp", section: "held", held: { who: "you", since: SINCE, words: "usage pause", waitsFor: null, braids: [] } }, { project: "shop", slug: "mobile", key: "shop/mobile", section: "working", held: null }];
  return { braids, programmes, queued: braids.filter((b) => b.lane === "Queued") };
}

test("Queued: one heading and one number 1 per line, the held line below the one that can start, its hold and who joins it; no stub", () => {
  const { braids, programmes, queued } = twoLines();
  const lines = app.linesOf(queued, braids, { programmes, all: new Map() });
  assert.deepEqual(lines.map((l: any) => l.key), ["shop/mobile", "shop/revamp"], "the line that can start first");
  assert.deepEqual(lines.map((l: any) => l.cards.map((c: any) => c.id)), [["0318", "0320", "0322"], ["0231", "0233", "0246"]]);
  assert.deepEqual(lines.map((l: any) => l.held.map((c: any) => c.id)), [["0323", "0325", "0327"], ["0240"]]);
  assert.deepEqual(lines[1].joining.map((c: any) => c.id), ["0229"]);
  const html = wrap(h(app.QueuedLane, { cards: queued, all: braids, braids, render: (b: any) => h("div", { "data-card": b.id }, h(app.PlaceBadge, { place: b.queue.place, of: b.queue.of })) }), scope({ programmes }));
  assert.equal(count(html, /data-group=/g), 2, "one heading per line");
  assert.equal(count(html, badge(1)), 1, "one number 1: the free line's; the held line's place 1 is 0229, still in Working");
  assert.match(html, /held: usage pause/);
  assert.match(html, /0229 joins at place 1 when its step ends/);
  assert.match(html, /<b>3 held braids keep a place<\/b> · places 2, 4, 5/);
  assert.match(html, /<b>1 held braid keeps a place<\/b> · place 4/);
  assert.ok(html.indexOf('data-group="shop/mobile"') < html.indexOf('data-group="shop/revamp"'));
  assert.doesNotMatch(html, /data-line-stub|keeps this place|joins here after this step/, "the stubs went");
  assert.doesNotMatch(html, /data-card="0323"|data-card="0229"/, "a held or Working braid is no card in Queued");
});

test("Queued: the braids held on their own open to full titles and reasons, each a draggable row with labelled ▲▼", () => {
  const { braids } = twoLines();
  const members = braids.filter((b: any) => b.lane === "Held" && b.queue.programme === "mobile");
  const closed = wrap(h(app.HeldFold, { members, all: braids, line: "shop/mobile" }));
  assert.match(closed, /aria-expanded="false"/);
  assert.doesNotMatch(closed, /Title of 0323/);
  const open = wrap(h(app.HeldFold, { members, all: braids, line: "shop/mobile", initiallyOpen: true }));
  const list = /<ul id="([^"]+)" aria-label="3 held braids keep a place"/.exec(open);
  assert.ok(list, open);
  assert.match(open, new RegExp(`aria-expanded="true" aria-controls="${list[1]}"`), "the fold says what it opens");
  for (const id of ["0323", "0325", "0327"]) {
    assert.match(open, new RegExp(`Title of ${id}, long enough that a cut would show`), `${id}: the whole title`);
    assert.match(open, new RegExp(`aria-label="Move ${id} up"`));
    assert.match(open, new RegExp(`aria-label="Move ${id} down"`));
  }
  assert.doesNotMatch(open, /truncate|line-clamp/, "no cut title");
  assert.equal(count(open, /draggable="true"/g), 3);
  assert.match(open, /held by you · 11:05/);
  assert.match(open, /“wait for the security review”/);
  assert.deepEqual(app.stepInLine(braids, "shop/mobile", "0325", -1), ["0318", "0323", "0325", "0320", "0327", "0322"], "▲ moves a held braid one place up in the whole line");
  assert.equal(app.stepInLine(braids, "shop/mobile", "0318", -1), null);
});

test("Queued: a held braid dragged in front of 0320 takes its place and stays held; cards moved around it leave it at its place; a drop onto another line changes nothing", () => {
  const { braids } = twoLines();
  const visible = braids.filter((b: any) => b.lane === "Queued" && b.queue.programme === "mobile");
  const held = braids.find((b: any) => b.id === "0327");
  const ask = app.dropInQueued({ card: held, from: "fold" }, visible, braids, 1, "shop/mobile");
  assert.deepEqual(ask, { verb: "Order", name: "order", body: { project: "shop", order: ["0318", "0323", "0327", "0325", "0320", "0322"] } }, "0327 at place 3, the other held braids where they were");
  assert.ok(!("release" in ask.body), "the move lifts no hold");
  const moved = app.dropInQueued({ card: visible[2], from: "queued" }, visible, braids, 0, "shop/mobile");
  assert.deepEqual(moved.body.order, ["0322", "0323", "0318", "0325", "0327", "0320"], "0322 first; 0323, 0325 and 0327 keep places 2, 4 and 5");
  assert.equal(app.dropInQueued({ card: visible[0], from: "queued" }, visible, braids, 0, "shop/mobile"), null, "no change, no call");
  const other = braids.find((b: any) => b.id === "0233");
  assert.equal(app.dropInQueued({ card: other, from: "queued" }, visible, braids, 0, "shop/mobile"), null, "a card of another line");
  assert.equal(app.dropInQueued({ card: card("0400", { lane: "To Do", programme: "revamp" }), from: "planned" }, visible, braids, 0, "shop/mobile"), null, "a Planned braid of another programme");
  assert.equal(app.dropInQueued({ card: card("0400", { lane: "To Do", programme: "mobile", project: "travel" }), from: "planned" }, visible, braids, 0, "shop/mobile"), null, "the same programme name in another project");
  assert.deepEqual(app.dropInQueued({ card: card("0400", { lane: "To Do", programme: "mobile" }), from: "planned" }, visible, braids, 1, "shop/mobile").body, { project: "shop", id: "0400", at: 3 });
});

/** Two projects of two programmes each, the same programme name in both, and a braid of no programme in each. */
function twoProjects() {
  const cards: any[] = [];
  for (const project of ["webshop", "travel"]) {
    for (const programme of ["speed-up", project === "webshop" ? "shop-revamp" : "trip-planner", null]) {
      cards.push(card(`${project.slice(0, 1)}-${programme ?? "none"}`, { project, programme, lane: "To Do", section: "Planned" }));
    }
  }
  return cards;
}

test("no filter: Not started and Held have one foldable heading per project and programme, no programme included; one project: the programme alone; one programme: none", () => {
  const cards = twoProjects();
  const groups = app.groupsOf(cards, (c: any) => c.programme);
  assert.deepEqual(groups.map((g: any) => g.key), ["webshop/shop-revamp", "webshop/speed-up", "webshop/", "travel/speed-up", "travel/trip-planner", "travel/"], "speed-up twice: one per project; no programme last");
  assert.equal(app.headsOf(2, false), "project");
  assert.equal(app.headsOf(1, false), "programme");
  assert.equal(app.headsOf(2, true), "none");
  const render = (b: any) => h("div", { "data-card": b.id });
  const none = wrap(h(app.NotStartedLane, { cards, render }), scope({ heads: "project", project: (n: string) => h("span", { "data-project": n }, n) }));
  assert.equal(count(none, /data-group=/g), 6);
  assert.match(none, /aria-label="webshop · speed-up, 1 card"/);
  assert.match(none, /aria-label="travel · speed-up, 1 card"/);
  assert.match(none, /aria-label="webshop · no programme, 1 card"/);
  assert.equal(count(none, /aria-expanded="true"/g), 6, "each heading folds");
  const one = wrap(h(app.NotStartedLane, { cards: cards.filter((c) => c.project === "webshop"), render }), scope({ heads: "programme" }));
  assert.match(one, /aria-label="speed-up, 1 card"/);
  assert.match(one, /aria-label="No programme, 1 card"/);
  assert.doesNotMatch(one, /webshop ·/);
  const only = wrap(h(app.NotStartedLane, { cards: cards.filter((c) => c.project === "webshop" && c.programme === "speed-up"), render }), scope({ heads: "none" }));
  assert.equal(count(only, /data-group=/g), 0, "one programme: no headings");
  const held = cards.map((c) => ({ ...c, lane: "Held", pause: ownHold("w") }));
  assert.equal(count(wrap(h(app.HeldLane, { cards: held, details: false }), scope({ heads: "project" })), /data-group=/g), 6, "Held: the same headings");
  assert.equal(count(wrap(h(app.HeldLane, { cards: held.slice(0, 1), details: false }), scope({ heads: "none" })), /data-group=/g), 0);
});

test("no filter: Needs You and Working stay mixed across projects, most urgent first; Done stays newest first", () => {
  const need = (who: string | null, since: string, act?: string) => ({ kind: act === "merge" ? "review" : "decision", who, since, act });
  const waiting = [
    card("a-merge-old", { project: "travel", lane: "Waiting", need: need(null, "2026-12-20T10:00:00Z", "merge") }),
    card("b-strand", { project: "webshop", lane: "Waiting", need: need("0002/B", "2026-12-20T09:00:00Z") }),
    card("c-braid-new", { project: "travel", lane: "Waiting", need: need(null, "2026-12-20T12:00:00Z") }),
    card("d-braid-old", { project: "webshop", lane: "Waiting", need: need(null, "2026-12-20T11:00:00Z") }),
  ];
  assert.deepEqual(app.needsYouOrder(waiting).map((c: any) => c.id), ["d-braid-old", "c-braid-new", "b-strand", "a-merge-old"]);
  const working = [
    card("w-short", { project: "travel", lane: "In Progress", stepSince: "2026-12-20T14:00:00Z" }),
    card("w-unknown", { project: "webshop", lane: "In Progress" }),
    card("w-long", { project: "webshop", lane: "In Progress", stepSince: "2026-12-20T13:00:00Z" }),
    card("w-stopping", { project: "travel", lane: "In Progress", heldWith: heldWith("trip-planner", { stopping: true }) }),
  ];
  assert.deepEqual(app.workingOrder(working).map((c: any) => c.id), ["w-stopping", "w-long", "w-short", "w-unknown"]);
});

test("continue how?: Only sends { braid, only }, Release … first sends { programme, first }, Cancel sends nothing; the dialog names the line", () => {
  const { braids } = twoLines();
  const braid = braids.find((b: any) => b.id === "0233");
  const sent: object[] = [];
  const tree = app.ContinueChoices({ braid, slug: "revamp", braids, rows: [], busy: false, send: (b: object) => sent.push(b), cancel: h("button", { type: "button", "data-cancel": true }, "Cancel") });
  const buttons: any[] = [];
  const walk = (n: any): void => {
    if (Array.isArray(n)) {
      n.forEach(walk);
    } else if (n !== null && typeof n === "object" && "props" in n) {
      if (n.type === "button") {
        buttons.push(n);
      }
      walk(n.props.children);
    }
  };
  walk(tree);
  const press = (text: RegExp) => {
    const b = buttons.find((x) => text.test(renderToStaticMarkup(x)));
    assert.ok(b, String(text));
    b.props.onClick?.();
  };
  press(/Cancel/);
  assert.deepEqual(sent, [], "Cancel sends nothing");
  press(/Only 0233/);
  press(/Release revamp, 0233 first/);
  assert.deepEqual(sent, [{ braid: "0233", only: true }, { programme: "revamp", first: "0233" }]);
  const html = renderToStaticMarkup(tree);
  assert.match(html, /0229, still running, just goes on/);
  assert.match(html, /<b>0233<\/b>.*this one/);
  assert.ok(html.indexOf("<b>0233</b>") < html.indexOf("<b>0231</b>") && html.indexOf("<b>0231</b>") < html.indexOf("<b>0246</b>"), "0233 first, then the line in order");
  assert.match(html, /0240 stays held on its own/);
  assert.match(html, /aria-label="The line of revamp after the release"/);
  assert.match(html, /may run, marked “may run despite the hold”/);
  // A running braid (stopping in Working) just goes on: it is not in the PM's list.
  const run = renderToStaticMarkup(app.ContinueChoices({ braid: braids.find((b: any) => b.id === "0229"), slug: "revamp", braids, rows: [], busy: false, send: () => {}, cancel: null }));
  assert.match(run, /The hold ends\. 0229, still running, just goes on; the PM takes the others in this order:/);
  assert.match(run, /runs, marked “running despite the hold”/);
  // A running braid with no line behind it: no empty list.
  const only = renderToStaticMarkup(app.ContinueChoices({ braid: braids.find((b: any) => b.id === "0229"), slug: "revamp", braids: [braids.find((b: any) => b.id === "0229")], rows: [], busy: false, send: () => {}, cancel: null }));
  assert.match(only, /the PM takes nothing else: its line is empty\./);
  assert.doesNotMatch(only, /<ol/);
  assert.doesNotMatch(run, /this one|<b>0229<\/b> /);
  // Nothing running: the sentence starts with a capital.
  const idle = braids.filter((b: any) => b.id !== "0229");
  const none = renderToStaticMarkup(app.ContinueChoices({ braid: idle.find((b: any) => b.id === "0233"), slug: "revamp", braids: idle, rows: [], busy: false, send: () => {}, cancel: null }));
  assert.match(none, /The hold ends\. The PM takes the others in this order:/);
});

test("continue how? is asked only under a programme's own hold, in Queued or stopping in Working; adding a braid to a held line doesn't ask", () => {
  const { braids } = twoLines();
  const of = (id: string) => braids.find((b: any) => b.id === id);
  assert.equal(app.asksHow(of("0233")), true);
  assert.equal(app.asksHow(of("0229")), true, "stopping in Working");
  assert.equal(app.asksHow(of("0240")), false, "held on its own: its own Go");
  assert.equal(app.asksHow(of("0318")), false, "a free line");
  assert.equal(app.asksHow(card("x", { heldWith: heldWith(null) })), false, "under Hold all Start and Continue are off until Go all");
  assert.equal(app.asksHow(card("x", { heldWith: heldWith("revamp", { all: true }) })), false);
  // Queue on a Planned card of a held programme is a plain move: no dialog, no go.
  const html = wrap(h(app.MoveButtons, { braid: card("0400", { lane: "To Do", section: "Planned", programme: "revamp" }) }));
  assert.match(html, /aria-label="Queue: put it in the line"/);
  assert.doesNotMatch(html, /choose how/);
});

test("on a phone every new action is an icon with an accessible label: Continue…, Start…, the fold's ▲▼", () => {
  const { braids, programmes } = twoLines();
  const lines = { braids, rows: [] };
  const inLines = (node: any) => wrap(h(app.LinesContext, { value: lines }, node), scope({ programmes }));
  const cont = inLines(h(app.ContinueButton, { braid: braids.find((b: any) => b.id === "0231") }));
  assert.match(cont, /aria-label="Continue…: revamp is held; choose how"/);
  assert.match(cont, /<span class="md:hidden"><svg/, "an icon on a phone");
  assert.match(cont, /<span class="max-md:hidden">Continue…<\/span>/);
  assert.match(inLines(h(app.ContinueButton, { braid: braids.find((b: any) => b.id === "0233") })), /aria-label="Start…: revamp is held; choose how"/);
});

test("Start and Go all say what goes on, what stays held and who is told", () => {
  const { braids } = twoLines();
  const coordinated = braids.map((b: any) => (b.id === "0231" ? { ...b, coordinator: { link: "t" } } : b));
  assert.deepEqual(app.releaseRows(coordinated, [], { project: "shop", slug: "revamp" }), [
    ["Goes on", "0229, still running, stays in Working; then its line of 3 braids in the same order, 0231 first"],
    ["Stays held", "0240, on its own: “wait for the contract”"],
    ["Sends to", "the PM and 1 coordinator: a go text"],
  ]);
  // A braid with a hold of its own stays held: its coordinator isn't counted (kkky).
  const alsoHeld = coordinated.map((b: any) => (b.id === "0240" ? { ...b, coordinator: { link: "t" } } : b));
  assert.equal(app.releaseRows(alsoHeld, [], { project: "shop", slug: "revamp" })[2]?.[1], "the PM and 1 coordinator: a go text");
  // Start asks the same and sends what the banner's Release sent.
  const question = app.startQuestion({ project: "shop", slug: "revamp", held: { who: "you", since: SINCE, words: "usage pause", waitsFor: null, braids: [] } }, coordinated, []);
  assert.deepEqual([question.title, question.confirm, question.tip], ["Start revamp?", "Start", "Start: end the hold of revamp"]);
  assert.deepEqual([question.body, question.sentKey], [{ programme: "revamp" }, "shop/programme/revamp"]);
  assert.match(question.sub, /^Held since .*: “usage pause”\.$/);
  assert.equal(question.rows.length, 3);
  const on = { since: "2026-12-20T15:10:00Z", who: "you", words: "T3 restarts", waitsFor: null, braids: ["0231"], limited: [], asked: 6, answered: 5, still: [], failed: [], also: [], planHeld: ["0231"], told: 3, state: "working" };
  const infos = [{ name: "shop", pausesNote: null, holdAll: { braids: [], threads: 0, held: ["0240"], under: [], on } }];
  const programmes = [...twoLines().programmes];
  const at = `Dec 20 ${new Date(SINCE).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  assert.deepEqual(app.goAllRows(infos, programmes), [
    ["Goes on", "mobile and the braids in no programme, as they were"],
    ["Stays held", `revamp, since ${at}: usage pause; 0240, on its own`],
    ["Sends to", "3 threads, their coordinators and PMs: a go text"],
  ]);
});

test("the Hold all form counts every open braid it holds, and the working ones it tells", () => {
  const view = { braids: ["0001", "0002"], open: ["0001", "0002", "0003", "0004", "0005"], under: [], threads: 3, held: ["0004"], on: null };
  assert.equal(app.holdCounts(view), "5 open braids to hold · 2 working, told (3 threads) · already held: 1");
});

test("the marks: stopping for the hold, you can answer now, running despite the hold", () => {
  const stopping = wrap(h(app.SwitchMarks, { braid: card("0229", { lane: "In Progress", heldWith: heldWith("revamp", { stopping: true, holding: { answered: 1, total: 2 } }) }) }));
  assert.match(stopping, /Stopping for the hold/);
  assert.match(stopping, /then waits first in the line of revamp/);
  assert.match(stopping, /1 of 2 threads answered/);
  assert.match(wrap(h(app.SwitchMarks, { braid: card("0312", { lane: "In Progress", heldWith: heldWith(null) }) })), /Stopping for Hold all/);
  assert.match(wrap(h(app.SwitchMarks, { braid: card("0227", { lane: "Waiting", heldWith: heldWith("revamp") }) })), /revamp is held: you can answer now, the work goes on after the release/);
  assert.match(wrap(h(app.SwitchMarks, { braid: card("0227", { lane: "Waiting", heldWith: heldWith("revamp", { all: true }) }) })), /Hold all is on and revamp is held: you can answer now/);
  const despite = wrap(h(app.SwitchMarks, { braid: card("0236", { lane: "In Progress", despite: { programme: "revamp", since: SINCE } }) }));
  assert.match(despite, /Running despite the hold/);
  assert.match(despite, /you chose “Only 0236” at Dec 20 \d\d:\d\d · the next hold of revamp stops it too/);
  // Not started yet: nothing runs, so it may run.
  const free = wrap(h(app.SwitchMarks, { braid: card("0236", { lane: "Queued", despite: { programme: "revamp", since: SINCE } }) }));
  assert.match(free, /May run despite the hold/);
  assert.doesNotMatch(free, /Running/);
  assert.equal(wrap(h(app.SwitchMarks, { braid: card("0001", { lane: "In Progress" }) })), "");
});

test("0190/N: the programme details say a held sprinter's hold once, under its title, and one word beside it", () => {
  const item = (state: string, detail: string) => ({ id: "0106", title: "Fix the typo", state, thread: "t", link: null, detail });
  const section = (s: object, details: boolean) => wrap(h(app.SprintersSection, { p: { key: "shop/demo", project: "shop", sprinters: [s] }, details }));
  const get = store.getItem;
  store.getItem = () => "open" as any;
  try {
    const held = section(item("held", "held by you since 11:05"), true);
    // The old page said it twice: under the title and again beside it ("⏸ held by you since 11:05").
    assert.equal(count(held, /held by you since 11:05/g), 1, held);
    assert.match(held, />⏸ held</);
    const waiting = section(item("waiting", "waits on 0007 · since 2 h"), true);
    assert.equal(count(waiting, /waits on 0007 · since 2 h/g), 1, waiting);
    assert.match(waiting, />⏳ waiting</);
    assert.match(section(item("held", "held by you since 11:05"), false), />⏸ held by you since 11:05</, "the card has no second place for it");
  } finally {
    store.getItem = get;
  }
});

const programme = (more: object = {}): any => ({
  project: "shop", slug: "revamp", key: "shop/revamp", section: "held", goal: null, error: null, need: null, long: null, forwards: [], requests: [], asks: [], sprinters: [], rows: [], braids: ["0231"],
  done: 1, total: 3, running: 0, onHold: 0, queued: 0, status: "On hold", next: null, closable: false, closed: null, holding: null, resume: null, autonomy: null, snoozed: null, thread: null, link: null, pmState: null,
  hold: { since: SINCE, words: "usage pause" }, held: { who: "you", since: SINCE, words: "usage pause", waitsFor: "the reset on Monday", braids: [] }, ...more,
});
const START = /aria-label="Start: end the hold of revamp"/g;
const HOLD = /aria-label="Hold: stop the PM and its open braids"/g;

test("0200: a held programme's card and details say its hold, cut to two lines, with Start in the place of Hold", () => {
  for (const part of [app.ProgrammeCard, app.ProgrammeHoldRow]) {
    for (const section of ["held", "needs"]) {
      const html = wrap(h(part, { p: programme({ section }) }));
      assert.equal(count(html, START), 1, html);
      assert.equal(count(html, HOLD), 0);
      assert.match(html, /On hold<\/b> since Dec 20 \d\d:\d\d by you/);
      assert.match(html, /aria-expanded="false"[^>]*><span class="line-clamp-2 break-words">“usage pause”<\/span><span class="line-clamp-2 break-words">waits for the reset on Monday</);
    }
    const running = wrap(h(part, { p: programme({ section: "working", hold: null, held: null }) }));
    assert.equal(count(running, HOLD), 1, running);
    assert.equal(count(running, START), 0);
    const finished = wrap(h(part, { p: programme({ section: "finished", hold: null, held: null }) }));
    assert.equal(count(finished, HOLD) + count(finished, START), 0);
  }
  // A held programme with no braid can be started too.
  assert.equal(count(wrap(h(app.ProgrammeCard, { p: programme({ braids: [] }) })), START), 1);
});

test("0200: a hold with no start time blames nobody, and the card says a start is under way", () => {
  const p = programme({ held: { who: "the PM of old", since: null, words: null, waitsFor: null, braids: [] } });
  const note = wrap(h(app.HeldNote, { p }));
  assert.match(note.replace(/<[^>]*>/g, ""), /On hold \(start time not recorded\)/);
  assert.doesNotMatch(note, /the PM of old|aria-expanded|Starting/);
  app.markStarting("shop/programme/revamp", true);
  assert.match(wrap(h(app.HeldNote, { p })), /role="status"[^>]*>Starting…</);
  app.markStarting("shop/programme/revamp", false);
  assert.doesNotMatch(wrap(h(app.HeldNote, { p })), /Starting/);
});

test("0200: on a phone a held programme's entry has its hold and Start; no banner of one programme stands above the lanes", () => {
  for (const section of ["held", "needs"]) {
    const html = wrap(h(app.PhoneProgrammes, { list: [programme({ section })], needsYou: 0, initiallyOpen: true }));
    assert.equal(count(html, START), 1, html);
    assert.match(html, /“usage pause”/);
  }
  const page = readFileSync(join(web, "src", "App.tsx"), "utf8");
  assert.doesNotMatch(page, /ProgrammeBanners/);
  assert.match(page, /<HoldAllBanner /);
});
