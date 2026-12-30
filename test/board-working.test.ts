// 0135/N: the page of one order over Working and Queued: the order and the counts, the server's facts behind them, the mark, the
// even use, and 0135/K's re-check points. Temporary homes only.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { AddressInfo } from "node:net";
import { listed, ok, repo, scratch as repos } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string): Promise<any> => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const W = await load("../dist/board/working.js");
const { withRanks } = await load("../dist/board/rank.js");
const V = await load("../dist/board/pace-view.js");
const S = await load("../dist/pace/state.js");
const G = await load("../dist/pace/gate.js");
const T = await load("../dist/pace/tick.js");
const { paceViews } = await load("../dist/pace/view.js");
const { goesBackAction } = await load("../dist/board/goes-back.js");
const { repoSources, startBoardWith } = await load("../dist/commands/board.js");

const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-working-ui-"));
const scratch = mkdtempSync(join(tmpdir(), "braid-working-"));
after(() => {
  rmSync(out, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
});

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
      resolveId: (id) => (id.endsWith("working-ui-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export * from ${src("App.tsx")}; export * from ${src("Lanes.tsx")}; export * from ${src("Working.tsx")}; export * from ${src("Pace.tsx")}; export * from ${src("Groups.tsx")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "working-ui-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: store });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const { createElement: h, renderToStaticMarkup, Tooltip } = app;

const NOW = new Date("2026-12-26T12:00:00Z");
const card = (id: string, more: object = {}): any => ({
  id, project: "shop", title: `Title of ${id}`, status: "Working", lane: "In Progress", labels: [], branch: null, pr: null, reason: null, need: null, ask: null, running: false, activity: null, done: 0, total: 0, strands: [],
  thread: null, threadRole: null, merge: null, start: null, coordinator: null, doneAt: null, pause: null, pm: null, pmAsk: null, asks: [], programme: "one", waits: [], long: [], alarms: [], section: null, dropped: null,
  queue: null, heldFrom: null, heldByLimit: null, waitsOn: null, atWork: false, ...more,
});
const programmes = [{ project: "shop", slug: "one", key: "shop/one", section: "working", held: null, limit: 4, sprinters: [{ id: "0009" }] }];
const scope = (more: object = {}) => ({ heads: "programme", programmes, all: new Map(), ...more });
const wrap = (node: any, groups: object = scope()) => renderToStaticMarkup(h(Tooltip.Provider, null, h(app.GroupContext, { value: groups }, node)));
const text = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ");
const taken = (id: string, more: object = {}) => ({ project: "shop", id, ...more });
const paceOf = (mode: string, goesBack: string, rows: object[] = [], quiet: object[] = []): any => ({ mode, settings: { ...S.DEFAULT_SETTINGS, goesBack }, providers: [{ instanceId: "P", taken: rows, quiet }] });
const working = (cards: any[], pace: any, groups: object = scope()) => wrap(h(app.WorkingLane, { cards, pace, onSort: () => {}, render: (b: any, w: any) => h(app.Card, { braid: b, details: false, working: w }) }), groups);

/** 0001 started first with the most left, 0002 closest to done, 0003 started last. */
const THREE = [
  card("0003", { rank: { startedAt: 3, left: 2 }, atWork: true, running: true, total: 3, done: 1 }),
  card("0001", { rank: { startedAt: 1, left: 3 }, total: 3 }),
  card("0002", { rank: { startedAt: 2, left: 1 }, total: 3, done: 2 }),
];
const orderOf = (html: string) => [...html.matchAll(/data-working="(\d+)"/g)].map((m) => m[1]);

test("Working is sorted by the rule, positions from 1 per programme, and closest to done says how many are left", () => {
  assert.deepEqual(W.sortWorking(THREE, "started").map((c: any) => c.id), ["0001", "0002", "0003"]);
  assert.deepEqual(W.sortWorking(THREE, "done").map((c: any) => c.id), ["0002", "0003", "0001"]);
  const started = working(THREE, paceOf("on", "started"));
  const done = working(THREE, paceOf("on", "done"));
  assert.deepEqual([orderOf(started), orderOf(done)], [["0001", "0002", "0003"], ["0002", "0003", "0001"]]);
  assert.match(text(started), /Sorted by: started first/);
  assert.match(text(done), /Sorted by: closest to done/);
  assert.doesNotMatch(text(started), /strands? left/);
  assert.match(text(done), /2\/3 · 1 strand left/);
  assert.match(text(done), /0\/3 · 3 strands left/);
  const two = [card("0005", { programme: "two", rank: { startedAt: 9, left: 1 } }), card("0004", { programme: "one", rank: { startedAt: 8, left: 1 } })];
  assert.equal(working(two, paceOf("on", "started")).match(/title="Position 1 of its/g)?.length, 2, "each programme counts from 1");
});

test("the marked cards are those the pace marked, and none while it only measures", () => {
  const rows = [taken("0002/B", { goesBack: true }), taken("0001")];
  const marked = (mode: string) => working(THREE, paceOf(mode, "started", rows)).split('data-working="').slice(1).filter((s: string) => s.includes("data-goes-back")).map((s: string) => s.slice(0, 4));
  assert.deepEqual([marked("on"), marked("shadow")], [["0002"], []]);
});

test("N at work, M waiting: an agent, CI, a timed wait, all work merged, a small fix; a card says which", () => {
  const cards = [
    card("0001", { running: true, atWork: true, rank: { startedAt: 1, left: 1 }, strands: [{ id: "0001/B", title: "Second", status: "Working", lane: "In Progress", running: true, threadRole: "reviewer", activity: "review", reason: null, need: null, ask: null, pr: null, pause: null, pm: null, pmAsk: null, asks: [], waits: [], long: [], alarms: [] }] }),
    card("0002", { activity: "checks", rank: { startedAt: 2, left: 1 } }),
    card("0003", { waitsOn: { reason: "time", label: "until 16:00", words: null, since: NOW.toISOString(), age: "1h", until: null, passed: false }, rank: { startedAt: 3, left: 1 } }),
    card("0004", { done: 2, total: 2, rank: { startedAt: 4, left: 0 } }),
    card("0005", { rank: { startedAt: 5, left: 1 } }),
    card("0009", { atWork: true, running: true, rank: { startedAt: 6, left: 1 } }),
  ];
  const html = working(cards, paceOf("on", "started", [], [taken("0005")]));
  assert.match(text(html), /1 at work, 4 waiting · 1 small fix/);
  assert.match(text(html), /1 at work, 4 waiting · limit 4 · 1 small fix/, "the programme against its limit");
  assert.match(text(html), /● at work · reviewer on 0001\/B/);
  assert.match(text(html), /⏳ waiting · CI/);
  assert.match(text(html), /⏳ waiting · paused, holds no place/);
  assert.equal(html.match(/data-work="waiting"/g)?.length, 3, "0003 says it with its waits badge");
  assert.doesNotMatch(text(working([card("0001", { atWork: undefined })], null)), /at work|waiting/, "T3 not read: nobody is said to be at work");
});

test("the server's facts: at work by an agent, a run or a coordinator, not by CI alone; only Working cards; none without T3", () => {
  const braid = (number: string) => ({ number, brief: { status: "Working", labels: [], dependencies: [] }, strands: [{ letter: "A", brief: { status: "Done" } }, { letter: "B", brief: { status: "Planned" } }] });
  const board = { braids: [card("0001", { running: true }), card("0002", { activity: "checks" }), card("0003", { activity: "review" }), card("0004"), card("0005", { lane: "Queued" }), card("0006")].map(({ atWork: _, ...c }: any) => c) };
  const braids = ["0001", "0002", "0003", "0004", "0005", "0006"].map(braid);
  const records = [{ id: "0001", thread: "w", at: "2026-12-26T09:00:00Z" }];
  const life = new Map([["0001", { id: "0001", events: [{ kind: "started", at: "2026-12-26T10:00:00Z" }] }]]);
  const gh = { prs: new Map() };
  const t3 = { status: { state: "ok" }, coordinators: new Map([["0004", {}]]), pmChecks: ["Live check of 0006/A on main"] };
  const made = withRanks(board, braids, records, life, gh, t3).braids;
  assert.deepEqual(made.map((c: any) => c.atWork), [true, false, true, true, undefined, true]);
  assert.deepEqual(made.map((c: any) => c.pmCheck === true), [false, false, false, false, false, true]);
  assert.match(app.workLine({ ...made[5], strands: [], running: false, activity: null }, false, false).text, /^at work · the PM's live check$/);
  assert.equal(made[0].rank.left, 1, "one strand not finished");
  assert.equal(made[0].rank.startedAt, Date.parse("2026-12-26T09:00:00Z"), "the earliest of the records and the start");
  assert.equal(made[4].rank, undefined);
  assert.deepEqual(withRanks(board, braids, records, life, gh, { status: { state: "unavailable" } }).braids.map((c: any) => c.atWork), [undefined, undefined, undefined, undefined, undefined, undefined]);
});

test("a Working card that waits for the user counts as waiting, whoever still runs beside the question (0205/D)", () => {
  const braid = (number: string) => ({ number, brief: { status: "Working", labels: [], dependencies: [] }, strands: [] });
  const need = (verb: string, kind: string) => ({ kind, verb, who: null });
  const board = { braids: [card("0001", { running: true, need: need("asked", "question") }), card("0002", { running: true, need: need("for", "checks failed") })].map(({ atWork: _, ...c }: any) => c) };
  const t3 = { status: { state: "ok" }, coordinators: new Map([["0001", {}]]), pmChecks: ["Live check of 0001 on main"] };
  const made = withRanks(board, ["0001", "0002"].map(braid), [], new Map(), { prs: new Map() }, t3).braids;
  assert.deepEqual(made.map((c: any) => [c.atWork, c.pmCheck === true]), [[false, false], [true, false]], "an alarm doesn't stop the work; a question to the user does");
});

test("Queued: a held braid of the line stands dimmed at its own position and isn't counted", () => {
  const placed = (id: string, place: number, more: object = {}) => card(id, { lane: "Queued", status: "Planned", queue: { programme: "one", place, of: 3, since: NOW.toISOString() }, ...more });
  const held = placed("0002", 2, { lane: "Held", pause: { hold: { who: "you", since: "11:05", words: "wait for the rules" } } });
  const braids = [placed("0001", 1), held, placed("0003", 3)];
  const queued = [braids[0], braids[2]];
  const html = wrap(h(app.QueuedLane, { cards: queued, all: braids, braids, render: (b: any) => h("div", { "data-card": b.id }) }));
  const at = [...html.matchAll(/data-(?:card|held-in-line)="(\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(at, ["0001", "0002", "0003"]);
  assert.match(text(html), /1 held braid in the line · 2nd/);
  assert.match(text(html), /skipped when a place frees, and back at the same spot after Release/);
  assert.match(text(html), /held by you · 11:05“wait for the rules”/);
  assert.match(html, /aria-label="one, 2 cards"/, "the held one isn't counted");
  assert.match(text(wrap(h(app.QueuedLane, { cards: queued, all: braids, braids, render: (b: any) => h("div", { "data-card": b.id }) }), scope({ heads: "none" }))), /1 held braid in the line/);
  assert.equal(app.heldWords([placed("0001", 11), placed("0002", 22), placed("0003", 3)]), "3 held braids in the line · 11th, 22nd and 3rd");
});

test("the panel's and the Queued lane's line name the braids that go back", () => {
  const p = { instanceId: "P", runsWorkers: true, places: 3, acting: true, unread: [], takenAt: NOW.toISOString(), quiet: [], next: null, taken: [taken("0001/A"), taken("0002/A"), taken("0003"), taken("0215/B", { goesBack: true }), taken("0219", { goesBack: true })] };
  assert.equal(V.placesNotes(p, NOW, "shop", true)[0], "5 at work, 3 places: 0215 and 0219 go back after their step. Nothing is stopped midway.");
  assert.match(V.placesNotes(p, NOW, "shop")[0], /nobody is stopped/);
  const board = { mode: "on", readAt: NOW.toISOString(), providers: [p] };
  assert.deepEqual(V.queuedNotes(board, false), ["Nothing new starts: 5 at work, 3 places. 0215 and 0219 join the queue when they go back."]);
  assert.deepEqual(V.queuedNotes({ ...board, mode: "shadow" }, false), []);
});

test("even use: from 0 at the window's start to the aim at its reset; nothing without a start or a reset", () => {
  const w = { kind: "weekly", monthly: false, left: 68, aim: 95, thresholdLeft: 2, startsAt: "2026-12-20T00:00:00Z", resetsAt: "2026-12-27T00:00:00Z" };
  const at = (iso: string) => V.evenUse(w, new Date(iso));
  assert.deepEqual([at("2026-12-20T00:00:00Z"), at("2026-12-23T12:00:00Z"), at("2026-12-27T00:00:00Z"), at("2026-12-27T00:00:01Z")], [0, 47.5, 95, null]);
  assert.equal(V.evenUse({ ...w, startsAt: null }, NOW), null);
  assert.equal(V.evenUse({ ...w, resetsAt: null }, NOW), null);
  assert.equal(V.evenWords(w, new Date("2026-12-23T12:00:00Z")), "Week: 68% left; even use would leave 53% now");
  const chip = wrap(h(app.ChipWindow, { w, tone: "ok", now: new Date("2026-12-23T12:00:00Z") }));
  assert.match(chip, /data-even="53"/);
  assert.match(chip, /rotate-45 [^"]*bg-blue-600/, "unlike the threshold's tick");
  assert.doesNotMatch(wrap(h(app.ChipWindow, { w: { ...w, startsAt: null }, tone: "ok", now: NOW })), /data-even/);
});

test("the setting in the panel offers the two rules and names what it applies to", () => {
  const html = wrap(h(app.GoesBackSetting, { rule: "done", project: "shop" }));
  assert.match(text(html), /Too many at work: who goes back first\?Started firstThe one that started last goes back first\.Closest to doneThe one with the most strands left goes back first; of equals, the one started last\.Applies to every project on this computer\./);
  assert.match(html, /checked="" value="done"/);
});

let n = 0;
const home = (): string => {
  const d = join(scratch, `home-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};

test("the action writes the rule and nothing else; another value, setting or the mode is refused", () => {
  const d = home();
  writeFileSync(join(d, "pace.json"), JSON.stringify({ version: 1, mode: "shadow", settings: { max: 3 }, providers: {} }));
  let cleared = 0;
  const action = goesBackAction(() => cleared++, d);
  const before = S.readPace(d);
  for (const value of ["done", "started"]) {
    assert.deepEqual(action({ project: "shop", value }), { ok: true, value });
    assert.deepEqual(S.readPace(d), { ...before, settings: { ...before.settings, goesBack: value } });
  }
  assert.equal(cleared, 2);
  const file = readFileSync(join(d, "pace.json"), "utf8");
  for (const body of [{}, { value: "my" }, { value: "done", mode: "on" }, { value: "done", max: 9 }, { mode: "on" }, null]) {
    assert.throws(() => action(body), /changes nothing else/, JSON.stringify(body));
  }
  assert.equal(readFileSync(join(d, "pace.json"), "utf8"), file);
  writeFileSync(join(d, "pace.json"), "{ broken");
  assert.throws(() => action({ value: "done" }), /nothing changed/);
  assert.equal(readFileSync(join(d, "pace.json"), "utf8"), "{ broken");
});

const P = "Claude_Everix";
const at = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60_000);

/** A home with a board that acts and this provider state. */
function paced(mode: string, state: object): string {
  const d = home();
  writeFileSync(join(d, "limits.json"), JSON.stringify({ version: 1, sessionLeft: 2, weeklyLeft: 2 }));
  writeFileSync(join(d, "pace.json"), JSON.stringify({ version: 1, mode, settings: {}, providers: { [P]: state } }));
  mkdirSync(join(d, "acting"), { recursive: true });
  writeFileSync(join(d, "acting", `provider-${P}.json`), JSON.stringify({ key: `provider-${P}`, label: P, board: "b", pid: process.pid, port: 1, started: NOW.toISOString(), heartbeat: NOW.toISOString() }));
  return d;
}

test("a launch that fails gives its programme's turn back", () => {
  const turn = { project: "shop", programme: "one", braid: "0007", started: false, state: "told", at: NOW.toISOString() };
  const d = paced("on", { places: 2, takenAt: NOW.toISOString(), turns: [turn] });
  const ask = { provider: P, project: "shop", item: "0007/A", programme: "one", started: false };
  const got = G.claimPlace(ask, null, { home: d, now: NOW });
  assert.deepEqual([got.kind, got.turn, S.readPace(d).providers[P].turns], ["free", turn, []]);
  G.releaseClaim(ask, { home: d, now: NOW }, got.released, got.turn);
  assert.deepEqual([S.readPace(d).providers[P].turns, S.readPace(d).providers[P].claims], [[turn], []]);
});

test("a kept place is named only with the pace on, also between the merge and the done record", () => {
  const root = join(scratch, "shop");
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "BRAID.md"), `---\nmodels:\n  worker: ${P} / claude-sonnet-5-5 / effort=medium\n---\n`);
  const d = paced("on", { places: 2, takenAt: NOW.toISOString(), taken: [taken("0007/B")] });
  writeFileSync(join(d, "projects.json"), JSON.stringify({ version: 1, projects: [{ name: "shop", path: root }] }));
  const merged = new Map([["shop", new Map([["0007/A", at(-5).getTime()]])]]);
  const view = (mode: string, more: object = {}) => paceViews(root, { ...S.readPace(d), mode }, { sessionLeft: 2, weeklyLeft: 2 }, { home: d, now: NOW, caches: join(d, "caches"), ...more })[0].kept;
  assert.deepEqual(view("on", { merged }), [{ project: "shop", id: "0007/B" }]);
  assert.equal(view("on"), undefined, "no done record and no merge known");
  assert.equal(view("shadow", { merged }), undefined);
});

test("a count for which the pace was turned on halfway only measures", () => {
  const d = paced("shadow", { places: 1, takenAt: NOW.toISOString() });
  // A launch in the same seconds takes a place with a claim.
  const claim = { project: "shop", id: "0003", at: NOW.toISOString() };
  const turnOn = () => S.updatePace((pace: any) => ({ pace: { ...pace, mode: "on", providers: { [P]: { ...pace.providers[P], claims: [claim] } } }, result: 0 }), d);
  const items = ["0001", "0002"];
  const good = {
    braids: items.map((id) => ({ number: id, brief: { status: "Working", labels: [], dependencies: [] }, source: null, logs: [], strands: [] })),
    github: { status: { state: "ok" }, prs: new Map() },
    t3: { status: { state: "ok" }, threads: new Map(items.map((id) => [id, [{ id: `w-${id}`, role: "worker", provider: P, pending: 0, link: null }]])), states: new Map() },
    sig: {
      get now() {
        turnOn();
        return NOW;
      },
      lifecycle: new Map(),
      plans: [],
    },
    board: { braids: items.map((id) => ({ id, status: "Working", lane: "In Progress", pr: null, running: true, activity: "agent", need: null, pause: null, heldFrom: null, queue: null, strands: [] })), limits: null },
  };
  const root = join(scratch, "shop");
  T.paceTick([{ name: "shop", root, good }], NOW, () => true, { home: d, caches: join(d, "caches"), served: [{ name: "shop" }] });
  const now = S.readPace(d);
  assert.deepEqual([now.mode, now.providers[P].taken.length, now.providers[P].taken.some((t: any) => t.goesBack)], ["on", 2, false]);
  assert.deepEqual(now.providers[P].claims, [claim], "the launch keeps its place");
});

test("on the board the action needs the guard's headers, like every other", async () => {
  const { root } = repo(false);
  await listed([{ name: "proj", path: root }], async () => {
    const d = join(process.env["USERPROFILE"] as string, ".braid");
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "pace.json"), JSON.stringify({ version: 1, mode: "shadow", settings: {}, providers: {} }));
    const empty = () => Promise.resolve(ok([]));
    const board = await startBoardWith(repoSources(root, empty, empty), join(repos, "no-web"), 3_600_000);
    try {
      const base = `http://127.0.0.1:${(board.server.address() as AddressInfo).port}`;
      const post = (headers: Record<string, string>, body: object) => fetch(`${base}/api/action/pace-goes-back`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
      const rule = () => S.readPace(d).settings.goesBack;
      for (const headers of [{ origin: base }, { "x-braid-token": "0".repeat(48), origin: base }, { "x-braid-token": board.token, origin: "http://elsewhere.example" }] as Record<string, string>[]) {
        assert.equal((await post(headers, { value: "done" })).status, 403, JSON.stringify(Object.keys(headers)));
      }
      assert.equal(rule(), "started");
      const said = await post({ origin: base, "x-braid-token": board.token }, { project: "remote", value: "done" });
      assert.deepEqual([said.status, rule(), S.readPace(d).mode], [200, "done", "shadow"], await said.text());
    } finally {
      await board.close();
    }
  });
});
