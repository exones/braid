// 0093/B: an answer typed on the board that names a private detail is refused, and never lost: the text is still in its box with the
// refusal under it, nothing is recorded, and the changed text records. The page's own send and card, against a real board server.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { load, scratch, world } from "./support/done-fixtures.ts";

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
      load: (id) => (id === "\0entry" ? `export { Opened } from ${src("Questions.tsx")}; export { submit } from ${src("sends.ts")}; export { createElement } from "react"; export { renderToStaticMarkup } from "react-dom/server"; export { Tooltip } from "radix-ui";` : null),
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
const { Opened, submit, createElement: h, renderToStaticMarkup, Tooltip }: any = await import(pathToFileURL(join(out, "app.mjs")).href);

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
      assert.match(html, /role="alert"[^>]*>Not sent: your answer would be published on braid-requests and name this machine&#x27;s user or host name \(robinvale\) and an IP address \(10\.0\.0\.12\): write &quot;the user&quot; or &quot;the PC&quot; or &quot;a phone&quot; instead; nothing was recorded/);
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

test("a lone option letter is sent on, whatever its option says", async () => {
  Private.namesForTest(["robinvale"]);
  const w = world();
  const asked = Rec.openRequest(w.root, { id: "0001", kind: "question", text: "Who?", options: ["robinvale", "nobody"], at: "2026-12-20T10:00:00.000Z", thread: null });
  const out = await Board.answerAction(() => new Map(), w.root, () => Promise.resolve({ status: 0, stdout: "", stderr: "" }))({ handle: asked.handle, text: "a" });
  assert.equal(out.answer, "A. robinvale");
  assert.ok(Cmd.requestsCommand(w.root, ["--closed"], w.opts).includes("robinvale"));
});
