// 0093/B: an answer typed on the board that names a private detail is refused, and never lost: the text is still in its box with the
// refusal under it, nothing is recorded, and the changed text records. The page's own send and card, against a real board server.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { git, load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const web = fileURLToPath(new URL("../web", import.meta.url));
const out = join(scratch, "page");
const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");
const src = (f: string) => JSON.stringify(join(web, "src", f).replaceAll("\\", "/"));
await build({
  root: web,
  configFile: false,
  logLevel: "silent",
  // One entry, so the card, the sends and the renderer share one copy of React and one list of sends.
  plugins: [
    react(),
    {
      name: "entry",
      resolveId: (id) => (id.endsWith("answer-entry") ? "\0entry" : null),
      load: (id) => (id === "\0entry" ? `export { Opened } from ${src("Questions.tsx")}; export { SendNotices } from ${src("Close.tsx")}; export { submit } from ${src("sends.ts")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
    },
  ],
  ssr: { noExternal: true },
  build: { ssr: "answer-entry", outDir: out, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "app.mjs" } } },
});
const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const session = store();
Object.assign(globalThis, { location: { search: "", pathname: "/", hash: "" }, localStorage: store(), sessionStorage: session });
const { Opened, SendNotices, submit, createElement: h, renderToStaticMarkup, Tooltip }: any = await import(pathToFileURL(join(out, "app.mjs")).href);

const { boxText }: any = await load("../../dist/board/sends.js");
const Private: any = await load("../../dist/braids/private-text.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Board: any = await load("../../dist/commands/board.js");
const realFetch = globalThis.fetch;
after(() => {
  Private.namesForTest(undefined);
  globalThis.fetch = realFetch;
});

const boxOf = (html: string): string | null => /<input aria-label="Your answer"[^>]*? value="([^"]*)"/.exec(html)?.[1] ?? null;

for (const options of [[], ["Now", "Later"]]) {
  test(`a refused answer stays in its box with the reason, nothing is recorded, and the changed text records (${options.length === 0 ? "a field only" : "behind options"})`, async () => {
    Private.namesForTest(["robinvale"]);
    const w = world();
    const asked = Rec.openRequest(w.root, { id: "0001", kind: "question", text: "When?", context: "Why.", ...(options.length === 0 ? {} : { options }), at: "2026-12-20T10:00:00.000Z", thread: null });
    const recordOf = () => Rec.loadRecord(w.root).requests.find((r: any) => r.code === asked.code);
    const t3 = () => Promise.resolve({ status: 0, stdout: "", stderr: "" });
    const action = (name: string) => (name === "answer" ? Board.answerAction(() => new Map(), w.root, t3) : undefined);
    const started: { server: Server; token: string; close(): Promise<void> } = await Board.startBoardWith({ ...Board.demoSources(), action }, join(scratch, "no-web"));
    try {
      const base = `http://127.0.0.1:${(started.server.address() as AddressInfo).port}`;
      session.setItem("braid-token", started.token);
      globalThis.fetch = ((path: string, init: RequestInit) => realFetch(`${base}${path}`, { ...init, headers: { ...init.headers, "x-braid-token": started.token } })) as typeof fetch;
      const q = {
        code: asked.code, handle: asked.handle, id: "0001", project: "demo", act: "decide", kind: "question", text: "When?", who: "coordinator of 0001", asker: "coordinator", programme: null, about: null, inactive: null, snoozed: null, back: null, badge: null, rank: "none",
        blocks: [], since: "2026-12-20T10:00:00Z", age: "1h", escalated: null, held: null, note: null, context: null, options, link: null, t3: false, pr: null, merge: null, owner: { programme: null, braid: "0001", title: "Braid" },
      };
      const card = (): string => renderToStaticMarkup(h(Tooltip.Provider, null, h(Opened, { q, onSend: () => {}, onClose: () => {}, onDone: () => {}, refresh: () => {} })));
      const typed = "Tomorrow, ask robinvale at 10.0.0.12 first";
      const tip = Rec.loadRecord(w.root).requests.length;
      assert.equal(await submit("demo", asked.handle, "text", typed, () => {}, typed), false);
      const html = card();
      assert.equal(boxOf(html), typed, html);
      assert.match(html, /role="alert"[^>]*>Not sent: your answer would be published on braid-records and name this machine&#x27;s user or host name \(robinvale\) and an IP address \(10\.0\.0\.12\): write &quot;the user&quot; or &quot;the PC&quot; or &quot;a phone&quot; instead; nothing was recorded/);
      assert.deepEqual([recordOf().state, recordOf().events.length, Rec.loadRecord(w.root).requests.length], ["open", 1, tip], "nothing recorded");
      const changed = "Tomorrow, ask the user first";
      assert.equal(await submit("demo", asked.handle, "text", changed, () => {}, changed), true);
      assert.deepEqual([recordOf().state, Rec.closing(recordOf()).text], ["answered", changed]);
      assert.equal(boxOf(card()), null, "recorded: the box goes");
    } finally {
      await started.close();
    }
  });
}

test("an answer whose reply is lost is sent again as the same click, and a click that comes back is a line with its reason", async () => {
  const bodies: any[] = [];
  let lose = true;
  globalThis.fetch = ((_path: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return lose ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve(new Response(JSON.stringify({ ok: true, saved: bodies.at(-1).id }), { status: 200, headers: { "content-type": "application/json" } }));
  }) as typeof fetch;
  let refreshed = 0;
  assert.equal(await submit("demo", "calm-otter-7k2m", "A", "A · Now", () => refreshed++), false);
  lose = false;
  assert.equal(await submit("demo", "calm-otter-7k2m", "A", "A · Now", () => refreshed++), true);
  assert.match(bodies[0].id, /^c-[0-9a-f]{12}$/);
  assert.equal(bodies[1].id, bodies[0].id);
  assert.equal(refreshed, 1, "a saved answer waits for no whole read of the board");
  const row = { project: "demo", id: bodies[0].id, label: "Answer to 0001: A. Now", state: "refused", error: "already answered by the PM: B. Later", back: true };
  const lines = (back: object[]): string => renderToStaticMarkup(h(SendNotices, { closed: new Map(), back }));
  assert.match(lines([row]), /Answer to 0001: A\. Now<\/b>: already answered by the PM: B\. Later<\/span><button type="button" aria-label="Close the line/);
  assert.match(lines([{ ...row, state: "failing", error: "another braid holds the lock" }]), /not recorded yet \(another braid holds the lock\); the board goes on trying<\/span><\/div>/);
  assert.equal(lines([]), "");
});

test("a lone option letter is sent on, whatever its option says", async () => {
  Private.namesForTest(["robinvale"]);
  const w = world();
  const asked = Rec.openRequest(w.root, { id: "0001", kind: "question", text: "Who?", options: ["robinvale", "nobody"], at: "2026-12-20T10:00:00.000Z", thread: null });
  const out = await Board.answerAction(() => new Map(), w.root, () => Promise.resolve({ status: 0, stdout: "", stderr: "" }))({ handle: asked.handle, text: "a" });
  assert.equal(out.answer, "A. robinvale");
  // A changed answer (0194/B) is checked as the first one is, a lone letter passes there too, and what is read before a change isn't checked.
  const act = (body: object): Promise<any> => Board.answerAction(() => new Map(), w.root, () => Promise.resolve({ status: 0, stdout: "", stderr: "" }), undefined, undefined, { thread: () => Promise.resolve(null) })({ handle: asked.handle, ...body });
  const closing = () => Rec.closing(Rec.loadRecord(w.root).requests.find((r: any) => r.code === asked.code));
  const first = closing();
  await assert.rejects(act({ text: "ask robinvale", change: first.at }), /your answer would be published on braid-records and name this machine's user or host name \(robinvale\)/);
  assert.deepEqual(closing(), first, "nothing recorded");
  assert.equal((await act({ facts: true })).ok, true);
  assert.equal((await act({ text: "b", change: first.at })).answer, "B. nobody");
  assert.match(await Cmd.answerOrChange(w.root, w.root, [asked.handle, "A", "--change"], { ...w.opts, env: {} }), /answer changed by the user: A\. robinvale/);
  assert.ok(Cmd.requestsCommand(w.root, ["--closed"], w.opts).includes("robinvale"));
});

test("a refusal that comes after the card was opened again fills its box, and never replaces what was typed since", () => {
  const sending = { project: "demo", handle: "a-b-cdef", press: "text", label: "ask robinvale", started: 0, phase: "sending", note: null, gone: null };
  const refused = { ...sending, phase: "failed", note: "refused" };
  assert.equal(boxText(null, sending), "", "opened while it goes: empty");
  assert.equal(boxText(null, refused), "ask robinvale", "the refusal came: its text");
  assert.equal(boxText("something new", refused), "something new");
  assert.equal(boxText("", refused), "", "cleared by the user");
  assert.equal(boxText(null, { ...refused, press: "A", label: "A. Now" }), "", "a pressed option was not typed");
});

/** Every ending a request can have before a new answer: answered (a changed answer), and withdrawn, dismissed or met (a late one). */
const CLOSED: readonly (readonly [string, object])[] = [
  ["answered", { state: "answered", who: "user", text: "Now" }],
  ["withdrawn", { state: "withdrawn", who: "coordinator", text: "settled" }],
  ["dismissed", { state: "withdrawn", who: "user", text: Rec.DISMISSED }],
  ["met", { state: "met", who: "board", text: "PR #5 merged" }],
];

for (const where of ["the board", "the command line"]) {
  test(`a changed or late answer that names a private detail is refused on ${where} before anything is written, and no wake is sent or owed`, async () => {
    Private.namesForTest(["robinvale"]);
    const w = world();
    const thread = "33333333-aaaa-4bbb-8ccc-444444444444";
    const sent: string[] = [];
    // Records what is sent to a thread; a `thread show` finds nothing.
    const t3 = (_root: string, args: readonly string[]) => {
      if (args[1] === "send") {
        sent.push(args.join(" "));
        return Promise.resolve({ status: 0, stdout: "", stderr: "" });
      }
      return Promise.resolve({ status: 1, stdout: "", stderr: "no such thread" });
    };
    const tip = (): string => git(w.root, "rev-parse", "refs/heads/braid-records");
    for (const [name, ending] of CLOSED) {
      const asked = Rec.openRequest(w.root, { id: "0001", kind: "question", text: "When?", at: "2026-12-20T10:00:00.000Z", thread });
      const recordOf = () => Rec.loadRecord(w.root).requests.find((r: any) => r.code === asked.code);
      Rec.endRequest(w.root, asked.code, ending);
      const answer = (text: string): Promise<any> =>
        where === "the board"
          ? Board.answerAction(() => new Map([[thread, "completed"]]), w.root, t3)({ handle: asked.handle, text, change: Rec.closing(recordOf()).at })
          : Cmd.answerOrChange(w.root, w.root, [asked.handle, text, "--change"], { ...w.opts, env: {}, t3 });
      const before = { tip: tip(), record: recordOf(), owed: Rec.owed(recordOf(), "asker") };
      for (const planted of ["ask robinvale", "see C:\\Users\\someone\\notes.txt"]) {
        await assert.rejects(answer(planted), /answer would be published on braid-records and name .*; nothing (was recorded|changed)$/, `${name}: ${planted}`);
      }
      assert.deepEqual({ tip: tip(), record: recordOf(), owed: Rec.owed(recordOf(), "asker") }, before, `${name}: nothing written, no wake owed that wasn't`);
      assert.deepEqual(sent, [], `${name}: no wake sent`);
      // The same answer in other words goes through, and its wake is sent (the board) or owed to the board (the command line).
      await answer("ask the user");
      await Board.pageWakes();
      assert.equal(Rec.closing(recordOf()).text, "ask the user", name);
      if (where === "the board") {
        assert.equal(sent.length, 1, name);
        assert.match(sent[0] ?? "", /ask the user/, name);
        sent.length = 0;
      } else {
        assert.notEqual(Rec.owed(recordOf(), "asker"), null, name);
      }
    }
  });
}
