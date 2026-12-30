import "./support/git-pin.ts";
// 0204/C: what the page shows of a move, a Hold or a Release on its way (0204 mockups, frame 5), and what it keeps of one the board didn't
// confirm. The server is faked; the board's own part is in board-moves-clicks.test.ts.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "braid-moves-ui-"));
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
      resolveId: (id) => (id.endsWith("moves-ui-entry") ? "\0entry" : null),
      load: (id) =>
        id === "\0entry"
          ? `export * from ${src("App.tsx")}; export * from ${src("Lanes.tsx")}; export * from ${src("Hold.tsx")}; export * from ${src("HoldAll.tsx")}; export * from ${src("CardMark.tsx")}; export { WorkingLane } from ${src("Working.tsx")}; export { resendKept, sendAgain } from ${src("sends.ts")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";`
          : null,
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "moves-ui-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const kept = new Map<string, string>();
const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store, sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });
const app: any = await import(pathToFileURL(join(out, "app.mjs")).href);
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const Words: any = await load("../dist/board/move-words.js");
const View: any = await load("../dist/board/outgoing-view.js");
const { createElement: h, renderToStaticMarkup, Tooltip } = app;

let server: () => Response | Promise<Response> = () => Response.json({ ok: true, saved: "x" });
const sent: { url: string; body: any }[] = [];
globalThis.fetch = (async (url: string, init?: { body?: string }) => {
  if (String(url).startsWith("/api/action/")) {
    sent.push({ url: String(url), body: JSON.parse(init?.body ?? "{}") });
    return server();
  }
  return Response.json({});
}) as typeof fetch;
const away = (): never => {
  throw new TypeError("Failed to fetch");
};
const refuse = (error: string) => () => Response.json({ error }, { status: 400 });
const sends = (): any[] => JSON.parse(kept.get("braid-sends") ?? "[]");

const AT = "2026-12-27T10:00:00.000Z";
const NONE = { recorded: false, pushed: false, told: false };
const row = (action: string, body: object, more: object = {}): any => ({ project: "shop", id: "c-000000000001", at: AT, action, body, label: "", tries: 1, lastTry: AT, error: null, state: "waiting", steps: NONE, back: false, ...more });
const marks = (rows: any[], list: any[] = []): Map<string, any> => Words.cardMarks(rows, list, () => false, View.plainError);
const card = (id: string, more: object = {}): any => ({
  id, project: "shop", title: `Title of ${id}`, status: "Planned", lane: "Queued", labels: [], branch: null, pr: null, reason: null, need: null, ask: null, running: false, activity: null, done: 0, total: 0, strands: [],
  thread: null, threadRole: null, merge: null, start: null, coordinator: null, doneAt: null, pause: null, pm: null, pmAsk: null, asks: [], programme: "demo", waits: [], long: [], alarms: [], section: null, dropped: null,
  queue: null, heldFrom: null, heldByLimit: null, waitsOn: null, ...more,
});
const draw = (node: any, m: Map<string, any>): string => renderToStaticMarkup(h(Tooltip.Provider, null, h(app.MarksContext, { value: m }, node))).replaceAll("&#x27;", "'");

test("each state of a click has its words on the card: going out, holding until every agent is told, back where it was with why", () => {
  const recorded = { ...NONE, recorded: true };
  const cases: [any, string, string, RegExp, string | null][] = [
    [row("queue", { id: "0420", at: 2 }, { label: "Queue 0420 at position 2" }), "0420", "going", /^going out: position 2$/, null],
    [row("order", { order: ["0421", "0420"], moved: "0420" }, { label: "Move 0420 to position 2" }), "0420", "going", /^going out: position 2$/, null],
    [row("go", { braid: "0420" }), "0420", "going", /^going out: released$/, null],
    [row("go", { programme: "demo" }), "pm/demo", "going", /released/, null],
    [row("hold", { braid: "0409" }), "0409", "holding", /^going on the record/, null],
    [row("hold", { braid: "0409" }, { steps: recorded }), "0409", "holding", /^telling the agents/, null],
    [row("hold", { braid: "0409" }, { steps: recorded, error: "not told yet: T3 didn't take the text for 2 of 3 agents" }), "0409", "holding", /^1 of 3 agents told$/, null],
    [row("queue", { id: "0433" }, { state: "refused", back: true, error: "it has no programme" }), "0433", "back", /^Not queued: it has no programme\. It is back where it was\.$/, "ok"],
    [row("unqueue", { id: "0433" }, { state: "failing", back: true, error: "can't reach origin: timed out" }), "0433", "back", /^Not unqueued yet\. GitHub can't be reached from this computer\. The board keeps trying\.$/, "retry"],
  ];
  for (const [r, key, kind, text, act] of cases) {
    const mark = marks([r]).get(`shop/${key}`);
    assert.deepEqual([mark?.kind, mark?.act], [kind, act], JSON.stringify(r));
    assert.match(mark.text, text);
  }
  assert.equal(marks([row("answer", { handle: "0001/ask-1" })]).size, 0, "an answer is on its question");
  assert.deepEqual(View.cameBack([row("hold", { programme: "demo" }, { state: "refused", back: true, error: "no" })], []), [], "a Hold that came back is no question");
  const later = row("unqueue", { id: "0420" }, { id: "c-000000000002", at: "2026-12-27T10:00:05.000Z" });
  assert.match(marks([later, row("queue", { id: "0420" })]).get("shop/0420").text, /out of the line/, "the latest click of a card");
});

test("a card is dashed until its click is out, says Holding in the place of Held, and red with OK when it came back", () => {
  const going = draw(h(app.Card, { braid: card("0420", { queue: { programme: "demo", place: 2, of: 3, since: AT } }), details: false }), marks([row("queue", { id: "0420" }, { label: "Queue 0420 at position 2" })]));
  assert.match(going, /border-dashed border-blue-600/);
  assert.match(going, /data-card-mark="going"[^>]*>.*going out: position 2/);
  const pause = { state: "paused", phase: "paused", text: "Held", note: "n", hold: { who: "you", since: "11:05", words: "freeze", waitsFor: null, replies: "", holding: { sent: null, counting: false, answered: 0, total: 0, still: [], untold: [], limit: null, pm: false, fromPlan: false } }, record: { braid: "0409", targets: [], reason: "hold", by: "user", at: AT } };
  const held = card("0409", { lane: "Held", pause });
  const holding = draw(h(app.Card, { braid: held, details: false }), marks([row("hold", { braid: "0409" }, { steps: { ...NONE, recorded: true } })]));
  assert.match(holding, /Holding: <\/b>telling the agents/);
  assert.doesNotMatch(holding, /Held by you|not sent yet/);
  assert.match(draw(h(app.Card, { braid: held, details: false }), new Map()), /Held by you/, "held once it is out");
  const back = draw(h(app.Card, { braid: card("0433", { lane: "To Do" }), details: false }), marks([row("queue", { id: "0433" }, { state: "refused", back: true, error: "it has no programme" })]));
  assert.match(back, /border-red-300/);
  assert.match(back, /role="alert"[^>]*>Not queued: it has no programme\. It is back where it was\..*>OK<\/button>/);
});

test("a card moved to Working has no position of its own until the record has it; the others count without it", () => {
  const cards = ["0001", "0002", "0003"].map((id, i) => card(id, { lane: "In Progress", status: "Working", rank: { startedAt: 1000 + i, left: 1 }, atWork: id !== "0002" }));
  const html = draw(h(app.WorkingLane, { cards, pace: null, onSort: () => {}, render: (b: any, w: any) => h("i", null, `${b.id}:${w.position ?? "none"}`) }), marks([row("go", { braid: "0002" })]));
  assert.deepEqual([...html.matchAll(/<i>(\S+)<\/i>/g)].map((m) => m[1]).sort(), ["0001:1", "0002:none", "0003:2"]);
  assert.match(html, /<b>2<\/b> at work, <b>1<\/b> waiting/, "it isn't at work before it is");
});

test("a dialog's Hold and Go carry a click's id, and show what the board refuses; Go all says it per project", async () => {
  server = () => Response.json({ ok: true, saved: "x" });
  await app.postHold({ project: "shop", programme: "demo", words: "stop" });
  assert.equal(sent.at(-1)?.url, "/api/action/hold");
  const { click, ...body } = sent.at(-1)?.body;
  assert.match(click, /^c-[0-9a-f]{12}$/);
  assert.deepEqual(body, { project: "shop", programme: "demo", words: "stop" });
  server = refuse("Go: 0016 is not held; nothing changed");
  await assert.rejects(app.postGo({ project: "shop", braid: "0016" }), /^Error: 0016 is not held$/);
  assert.deepEqual(await app.goAllProjects(["shop", "blog"]), ["shop: 0016 is not held", "blog: 0016 is not held"]);
  assert.deepEqual(sends(), [], "the dialog said it; nothing stays");
});

test("a move the board doesn't confirm is kept and sent again under its id; a refused one stays on its card", async () => {
  server = away;
  await app.move("queue", { project: "shop", id: "0420", at: 2 }, () => {});
  const id = sent.at(-1)?.body.click;
  assert.deepEqual(sends().map((s) => [s.id, s.phase, s.label]), [[id, "kept", "Queue 0420 at position 2"]]);
  assert.match(marks([], sends()).get("shop/0420").text, /not saved yet, the board doesn't answer/);
  await app.move("queue", { project: "shop", id: "0420", at: 2 }, () => {});
  assert.equal(sent.at(-1)?.body.click, id, "the same press again is the same click");
  await app.move("queue", { project: "shop", id: "0420", at: 3 }, () => {});
  assert.equal(sent.at(-1)?.body.at, 2, "it waits for the first one");
  assert.deepEqual(sends().map((s) => [s.phase, s.body.at, s.id === id]), [["kept", 2, true], ["kept", 3, false]], "another place is another click");
  server = () => Response.json({ ok: true, saved: "x" });
  await app.resendKept([]);
  assert.deepEqual(sent.slice(-2).map((s) => s.body.at), [2, 3], "both go, in order");
  assert.deepEqual(sends(), []);
  server = refuse("Queue: no programme runs 0433: a braid outside a programme has no queue; nothing changed");
  await app.move("queue", { project: "shop", id: "0433" }, () => {});
  const mark = marks([], sends()).get("shop/0433");
  assert.deepEqual([mark.kind, mark.act, mark.own], ["back", "ok", true]);
  assert.match(mark.text, /^Not queued: no programme runs 0433: a braid outside a programme has no queue\. It is where it was\.$/);
});

test("kept clicks go one after another, in the order they were made; one the board refuses, or never answers for, blocks the others for no longer than three tries", async () => {
  kept.clear();
  await app.resendKept([]);
  server = away;
  for (const at of [1, 2, 3]) {
    await app.move("queue", { project: "shop", id: `050${at}`, at }, () => {});
  }
  await app.move("queue", { project: "blog", id: "0600", at: 1 }, () => {});
  const ids = (from: number): string[] => sent.slice(from).map((s) => s.body.id);
  assert.deepEqual(sends().map((s) => [s.body.id, s.phase]), [["0501", "kept"], ["0502", "kept"], ["0503", "kept"], ["0600", "kept"]]);
  // The first reply is slow: sent at once, the second would get there before it.
  let open = 0;
  let most = 0;
  const slow = (then: (id: string) => Response) => async () => {
    const id = sent.at(-1)?.body.id as string;
    if (id !== "0600") {
      most = Math.max(most, ++open);
      await new Promise((end) => setTimeout(end, id === "0501" ? 60 : 5));
      open--;
    }
    return then(id);
  };
  let from = sent.length;
  server = slow((id) => (id === "0501" ? away() : Response.json({ ok: true, saved: "x" })));
  await app.resendKept([]);
  assert.deepEqual([ids(from).sort(), most], [["0501", "0600"], 1], "the later ones of its project wait; another project's don't");
  for (let round = 0; sends().length > 1 && round < 4; round++) {
    await app.resendKept([]);
  }
  assert.deepEqual([sends().map((s) => s.body.id), most], [["0501"], 1], "one that never gets an answer lets the others go");
  assert.deepEqual(ids(from).filter((id) => id === "0502" || id === "0503"), ["0502", "0503"]);
  await app.move("queue", { project: "shop", id: "0504", at: 4 }, () => {});
  server = slow((id) => (id === "0501" ? refuse("Queue: no; nothing changed")() : Response.json({ ok: true, saved: "x" })));
  from = sent.length;
  await app.resendKept([]);
  assert.deepEqual(sends().map((s) => [s.body.id, s.phase]), [["0501", "failed"]], "a refused one blocks nothing");
});

test("a Release that was kept says how old it is, so the board can refuse it after a later Hold; its card says why it is still held", async () => {
  kept.clear();
  await app.resendKept([]);
  server = away;
  await app.move("go", { project: "shop", braid: "0420" }, () => {});
  assert.equal(sent.at(-1)?.body.age, undefined, "sent as it was pressed");
  const id = sends()[0].id;
  const wait = (): Promise<void> => new Promise((end) => setTimeout(end, 1100));
  await wait();
  app.sendAgain(id, () => {});
  await new Promise((end) => setTimeout(end, 50));
  assert.deepEqual([sent.at(-1)?.body.click, sent.at(-1)?.body.age, sends()[0].phase], [id, undefined, "kept"], "Send again is a press of now");
  await wait();
  server = refuse("Go: 0420 was held again after this click; nothing changed");
  await app.resendKept([]);
  const { age, ...body } = sent.at(-1)?.body;
  assert.deepEqual([body, age >= 1000 && age < 60_000], [{ project: "shop", braid: "0420", click: id }, true]);
  const mark = marks([], sends()).get("shop/0420");
  assert.deepEqual([mark.kind, mark.act, mark.text], ["back", "ok", "Not released: 0420 was held again after this click. It is where it was."]);
});

test("what a click still says once it is out stands on its card with OK, not in red, and as a note in the list", () => {
  const note = "GitHub didn't answer for 0409: held as if open";
  const noted = row("hold", { braid: "0409" }, { label: "Hold 0409", state: "noted", note });
  const m = marks([noted]);
  assert.deepEqual([m.get("shop/0409").kind, m.get("shop/0409").act, m.get("shop/0409").text], ["note", "ok", `${note}.`]);
  for (const node of [h(app.Card, { braid: card("0409", { lane: "Held" }), details: false }), h(app.DoneMark, { braid: card("0409", { lane: "Done" }) })]) {
    const html = draw(node, m);
    assert.match(html, /data-card-mark="note" role="status"[^>]*>GitHub didn't answer for 0409: held as if open\..*>OK<\/button>/);
    assert.doesNotMatch(/data-card-mark="note"[^>]*>/.exec(html)?.[0] ?? "red-", /red-/);
    assert.doesNotMatch(html, /border-red-300/);
  }
  const [e, going] = View.entries([noted, row("queue", { id: "0420" }, { id: "c-000000000002" })], [], () => false, Date.parse(AT), false);
  assert.deepEqual([e.error, e.acts, e.failing, e.steps.map((s: any) => s.text)], [note, ["close"], false, ["✓ done"]]);
  assert.deepEqual(View.lineOf([e]), { text: "1 note to read", red: false, notes: true });
  assert.deepEqual(View.lineOf([e, going]), { text: "Outgoing: 1", red: false });
});

test("Hold all and a programme's Hold: what they cover says Holding until the agents were told, then what it says today", () => {
  const recorded = { recorded: true, pushed: true, told: false };
  const by = { by: "all", programme: null, all: true, since: AT, who: "you", words: "stop", waitsFor: null, stopping: true };
  const demo = { ...by, by: "programme", programme: "demo", all: false };
  for (const [w, body, name] of [[by, { all: true }, "Hold all"], [demo, { programme: "demo" }, "demo"]] as const) {
    const m = marks([row("hold", body, { steps: recorded, error: "not told yet: T3 didn't take the text for 2 of 3 agents" })]);
    const asks = { need: { kind: "question", text: "x", verb: "asked", age: null, since: null, key: null, pr: null, who: null, more: 0 } };
    for (const [lane, more] of [["In Progress", {}], ["Held", asks], ["To Do", {}]] as const) {
      const c = h(app.Card, { braid: card("0409", { lane, heldWith: w, ...more }), details: false });
      assert.equal(draw(c, m).includes(`Holding for ${name}: </b>1 of 3 agents told`), lane !== "To Do", lane);
      assert.doesNotMatch(draw(c, m), /Stopping for|Held by|you can answer now/);
    }
    assert.match(draw(h(app.Card, { braid: card("0409", { lane: "In Progress", heldWith: w }), details: false }), new Map()), /Stopping for/);
  }
});
