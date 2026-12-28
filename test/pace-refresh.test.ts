// 0135/C: asking T3 for a new usage reading, against a fake T3: a websocket server on this machine and a fake sign-in command.
// The real T3 is never asked, and every file goes to a temporary home.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const R = await load("../dist/pace/refresh.js");
const S = await load("../dist/pace/state.js");
const T = await load("../dist/pace/tick.js");
const Log = await load("../dist/pace/log.js");
const { paceCommand } = await load("../dist/commands/pace.js");
const { withPaceRead } = await load("../dist/commands/board.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-refresh-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
let n = 0;
const fresh = (name: string): string => {
  const d = join(scratch, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};
const TOKEN = "fake-sign-in-7Yp2Qw9";
const P = "Claude_Everix";
const MIN = 60_000;

/** The text of one masked frame a client sent. */
function unframe(frame: Buffer): string {
  let length = (frame[1] ?? 0) & 0x7f;
  let i = 2;
  if (length === 126) {
    length = frame.readUInt16BE(2);
    i = 4;
  }
  const mask = frame.subarray(i, i + 4);
  return Buffer.from(frame.subarray(i + 4, i + 4 + length).map((b, k) => b ^ (mask[k % 4] ?? 0))).toString("utf8");
}
function frame(text: string): Buffer {
  const body = Buffer.from(text);
  assert.ok(body.length < 126);
  return Buffer.concat([Buffer.from([0x81, body.length]), body]);
}

interface Seen {
  readonly url: string | undefined;
  readonly authorization: string | undefined;
  readonly request: any;
}
interface Fake {
  readonly home: string;
  readonly seen: Seen[];
  readonly close: () => void;
}

/** A T3 home with a server that answers each request with `answer` (null: never). */
async function fakeT3(answer: (request: any, home: string) => string | null, status = 101): Promise<Fake> {
  const home = fresh("t3");
  mkdirSync(join(home, "userdata"));
  mkdirSync(join(home, "caches"));
  const seen: Seen[] = [];
  const sockets = new Set<Socket>();
  const server = createServer();
  server.on("upgrade", (req: IncomingMessage, socket: Socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    if (status !== 101) {
      socket.end(`HTTP/1.1 ${status} No\r\nconnection: close\r\n\r\n`);
      return;
    }
    const accept = createHash("sha1").update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${accept}\r\n\r\n`);
    socket.on("data", (data: Buffer) => {
      if (((data[0] ?? 0) & 0x0f) === 8) {
        socket.end();
        return;
      }
      const request = JSON.parse(unframe(data));
      seen.push({ url: req.url, authorization: req.headers.authorization, request });
      const text = answer(request, home);
      if (text !== null) {
        socket.write(frame(text));
      }
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  writeFileSync(join(home, "userdata", "server-runtime.json"), JSON.stringify({ version: 1, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }));
  read(home, new Date(Date.now() - 30 * MIN));
  return {
    home,
    seen,
    close: () => {
      for (const s of sockets) s.destroy();
      server.close();
    },
  };
}
/** T3's cache with a reading taken then. */
function read(home: string, at: Date, used = 20): void {
  writeFileSync(join(home, "caches", `${P}.json`), JSON.stringify({ usageLimits: { checkedAt: at.toISOString(), windows: [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: used, resetsAt: new Date(at.getTime() + 60 * 60 * MIN).toISOString(), windowDurationMins: 10080 }] } }));
}
const DONE = JSON.stringify([{ _tag: "Exit", requestId: "1", exit: { _tag: "Success", value: null } }]);
const REFUSED = JSON.stringify({ _tag: "Exit", requestId: "1", exit: { _tag: "Failure" } });

const calls: (readonly string[])[] = [];
const signIn = (result: object = {}) => (_root: string, args: readonly string[]) => {
  calls.push(args);
  return Promise.resolve({ status: 0, stdout: `${TOKEN}\n`, stderr: "", error: undefined, ...result });
};
const ask = (fake: Pick<Fake, "home">, more: object = {}): Promise<string | null> => R.askT3(P, { t3Home: fake.home, t3: signIn(), limitMs: 5_000, pollMs: 20, ...more });

/** Every byte written under these folders. */
const written = (...dirs: string[]): string => dirs.flatMap((d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name), "latin1"))).join("\n");

test("one request, signed in with the read-only token, and it ends once the new reading is in T3's cache", async () => {
  const fake = await fakeT3((_r, home) => (setTimeout(() => read(home, new Date(), 21), 60), DONE));
  calls.length = 0;
  assert.equal(await ask(fake), null);
  assert.deepEqual(calls, [["auth", "session", "issue", "--scope", "orchestration:read", "--ttl", "5m", "--label", "braid-pace", "--token-only"]]);
  assert.equal(fake.seen.length, 1, "no other call is made with the sign-in");
  assert.equal(fake.seen[0]?.url, "/ws?orchestrationProtocol=2");
  assert.equal(fake.seen[0]?.authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(fake.seen[0]?.request, { _tag: "Request", id: "1", tag: "server.refreshProviders", payload: { instanceId: P, limitsOnly: true }, headers: [] });
  fake.close();
});

test("a refusal, no answer, no new reading, a refused connection and no sign-in each end with a fixed word", async () => {
  const cases: [string, (r: any, home: string) => string | null, object, number][] = [
    ["refused", () => REFUSED, {}, 101],
    ["refused", () => JSON.stringify({ _tag: "Defect", defect: "x" }), {}, 101],
    ["refused", () => DONE, {}, 401],
    ["no-answer", () => null, { limitMs: 150 }, 101],
    ["no-new-reading", () => DONE, { limitMs: 200 }, 101],
    ["no-sign-in", () => DONE, { t3: signIn({ status: 1, stdout: "", stderr: `bad ${TOKEN}`, error: new Error(`Command failed ${TOKEN}`) }) }, 101],
    ["no-sign-in", () => DONE, { t3: signIn({ stdout: "two words" }) }, 101],
    ["no-sign-in", () => DONE, { t3: () => Promise.reject(new Error(TOKEN)) }, 101],
  ];
  for (const [want, answer, more, status] of cases) {
    const fake = await fakeT3(answer, status);
    assert.equal(await ask(fake, more), want);
    fake.close();
  }
});

test("a sign-in command that hangs is given up in time and told to stop", async () => {
  const fake = await fakeT3(() => DONE);
  let stopped = false;
  const hangs = (_root: string, _args: readonly string[], _input: undefined, o: { signal: AbortSignal }) => new Promise(() => o.signal.addEventListener("abort", () => (stopped = true)));
  assert.equal(await ask(fake, { t3: hangs, limitMs: 100 }), "no-answer");
  assert.ok(stopped);
  fake.close();
});

test("T3 at another address, or none: no sign-in is asked for and nothing is sent", async () => {
  for (const [origin, want] of [["http://192.0.2.10:3773", "not-this-machine"], ["https://example.com", "not-this-machine"], ["http://127.0.0.1.example.com:3773", "not-this-machine"], ["file:///x", "not-this-machine"], ["nonsense", "no-t3"], [null, "no-t3"]] as const) {
    const home = fresh("t3");
    if (origin !== null) {
      mkdirSync(join(home, "userdata"));
      writeFileSync(join(home, "userdata", "server-runtime.json"), JSON.stringify({ origin }));
    }
    calls.length = 0;
    let connected = false;
    assert.equal(await ask({ home }, { connect: () => ((connected = true), assert.fail("connected")) }), want, String(origin));
    assert.deepEqual([calls.length, connected], [0, false], String(origin));
  }
});

test("an answer after the time limit changes nothing any more", async () => {
  const fake = await fakeT3(() => null);
  const home = fresh("home");
  let late: ((e: { data: string }) => void) | null = null;
  const socket: any = { onopen: null, onerror: null, onclose: null, onmessage: null, send: () => (late = socket.onmessage), close: () => {} };
  const refresh = R.refresher({ home, ask: () => ask(fake, { limitMs: 80, connect: () => (setImmediate(() => socket.onopen()), socket) }) });
  assert.deepEqual(await refresh(P, "board"), { state: "failed", why: "no-answer" });
  const before = readFileSync(join(home, "pace.json"), "utf8");
  read(fake.home, new Date());
  (late as unknown as (e: { data: string }) => void)({ data: DONE });
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(readFileSync(join(home, "pace.json"), "utf8"), before);
  fake.close();
});

test("the board asks every 15 minutes at most, also after a failure; Read again once a minute; two boards ask once", async () => {
  const home = fresh("home");
  let now = new Date("2026-12-22T12:00:00.000Z");
  let asked = 0;
  let end: () => void = () => {};
  const make = (why: string | null) => R.refresher({ home, now: () => now, ask: () => (asked++, new Promise((done) => (end = () => done(why)))) });
  const first = make("no-answer")(P, "board");
  assert.equal(S.readPace(home).providers[P].asked.done, null);
  assert.deepEqual(await make(null)(P, "board"), { state: "too-soon" }, "another board, while this one asks");
  assert.deepEqual(await make(null)(P, "user"), { state: "too-soon" });
  end();
  assert.deepEqual(await first, { state: "failed", why: "no-answer" });
  assert.deepEqual(S.readPace(home).providers[P].asked, { at: "2026-12-22T12:00:00.000Z", by: "board", done: "2026-12-22T12:00:00.000Z", why: "no-answer" });
  now = new Date("2026-12-22T12:14:59.000Z");
  assert.deepEqual(await make(null)(P, "board"), { state: "too-soon" });
  const again = make(null)(P, "user");
  end();
  assert.deepEqual(await again, { state: "read" });
  assert.equal(asked, 2);
  // The clock was set back: the asking in the future doesn't block.
  now = new Date("2026-12-22T09:00:00.000Z");
  const back = make(null)(P, "board");
  end();
  assert.deepEqual(await back, { state: "read" });
});

test("nothing is asked with the pace or the asking off, or with pace.json unreadable", async () => {
  const refuse = () => assert.fail("asked");
  const home = fresh("home");
  paceCommand(home, ["set", "refresh", "off"], { home });
  assert.deepEqual(await R.refresher({ home, ask: refuse })(P, "user"), { state: "off" });
  paceCommand(home, ["set", "refresh", "on"], { home });
  paceCommand(home, ["off"], { home });
  assert.deepEqual(await R.refresher({ home, ask: refuse })(P, "board"), { state: "off" });
  writeFileSync(join(home, "pace.json"), "{half");
  await assert.rejects(R.refresher({ home, ask: refuse })(P, "board"), /pace\.json is not valid JSON/);
  assert.equal(readFileSync(join(home, "pace.json"), "utf8"), "{half");
});

function project(): string {
  const root = fresh("shop");
  writeFileSync(join(root, "BRAID.md"), `---\nmodels:\n  worker: ${P} / claude-sonnet-5-5 / effort=medium\n---\n`);
  return root;
}
const idle = (now: Date) => ({ braids: [], github: { status: { state: "ok" }, prs: new Map() }, t3: { status: { state: "ok" }, threads: new Map() }, sig: { now }, board: { braids: [], limits: null } });

test("the tick asks for an old reading only, never waits for the answer, and warns when the asking itself breaks", async () => {
  const [home, t3, root] = [fresh("home"), fresh("t3"), project()];
  mkdirSync(join(t3, "caches"));
  const now = new Date();
  const asked: string[] = [];
  const warnings: string[] = [];
  let refresh: (provider: string, by: string) => Promise<unknown> = (provider, by) => (asked.push(`${provider} ${by}`), new Promise(() => {}));
  const tick = (acts = true): void => T.paceTick([{ name: "shop", root, good: idle(now) }], now, () => acts, { home, caches: join(t3, "caches"), refresh: (p: string, by: string) => refresh(p, by), warn: (l: string) => warnings.push(l) });
  read(t3, new Date(now.getTime() - 14 * MIN));
  tick();
  assert.deepEqual(asked, []);
  read(t3, new Date(now.getTime() - 16 * MIN));
  tick(false);
  assert.deepEqual(asked, [], "a board without the lease never asks");
  tick();
  assert.deepEqual(asked, [`${P} board`], "asked, and the tick returned while T3 never answers");
  refresh = () => Promise.reject(new Error("the lock is busy"));
  tick();
  await new Promise((done) => setImmediate(done));
  assert.match(warnings.join("\n"), /asking T3 for a new usage reading failed \(the lock is busy\)/);
});

test("the sign-in is in no file, log row, output or error, whatever comes of the asking", async () => {
  const home = fresh("home");
  const db = join(home, "trace.sqlite");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: db, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const out: string[] = [];
  const [stdout, stderr] = [process.stdout.write, process.stderr.write];
  const keep = (to: typeof stdout, s: NodeJS.WriteStream) => ((chunk: unknown, ...rest: unknown[]) => (out.push(String(chunk)), (to as any).call(s, chunk, ...rest))) as typeof stdout;
  process.stdout.write = keep(stdout, process.stdout);
  process.stderr.write = keep(stderr, process.stderr);
  const outcomes: unknown[] = [];
  const homes: string[] = [];
  try {
    let hour = 0;
    for (const [answer, more, status] of [
      [(_r: any, h: string) => (read(h, new Date()), DONE), {}, 101],
      [() => JSON.stringify({ _tag: "Defect", defect: TOKEN }), {}, 101],
      [() => null, { limitMs: 100 }, 101],
      [() => DONE, {}, 401],
      [() => DONE, { t3: signIn({ status: 1, stdout: "", stderr: TOKEN, error: new Error(TOKEN) }) }, 101],
      [() => DONE, { connect: () => { throw new Error(TOKEN); } }, 101],
    ] as const) {
      const fake = await fakeT3(answer, status);
      homes.push(fake.home);
      const at = new Date(Date.now() - 10 * 60 * MIN + ++hour * 60 * MIN);
      outcomes.push(await R.refresher({ home, now: () => at, ask: () => ask(fake, more) })(P, "board"));
      fake.close();
    }
    outcomes.push(paceCommand(home, ["log", "--since", "2d"], { home }), paceCommand(home, ["--json"], { home }));
  } finally {
    process.stdout.write = stdout;
    process.stderr.write = stderr;
  }
  assert.deepEqual(outcomes.slice(0, 6), [{ state: "read" }, ...["refused", "no-answer", "refused", "no-sign-in", "refused"].map((why) => ({ state: "failed", why }))]);
  assert.deepEqual(Log.readPaceLog(0, home).map((r: any) => [r.event, r.why]), ["read", "refused", "no-answer", "refused", "no-sign-in", "refused"].map((why) => ["asked", why]));
  const all = [written(home, ...homes), JSON.stringify(outcomes), out.join("")].join("\n");
  assert.ok(all.includes("no-sign-in"), "the check reads what was written");
  assert.ok(!all.includes(TOKEN));
});

test("the page's Read again: only for a provider the board shows, and it says what came of it", async () => {
  const asked: string[] = [];
  const src = withPaceRead({ action: (name: string) => (name === "start" ? () => "started" : undefined) }, (provider: string, by: string) => (asked.push(`${provider} ${by}`), Promise.resolve(asked.length === 1 ? { state: "read" } : { state: "too-soon" })));
  const board = () => Promise.resolve({ limits: { pace: { providers: [{ instanceId: P }] } } });
  assert.equal(src.action("start")(), "started");
  assert.equal(src.action("other"), undefined);
  const again = src.action("pace-read");
  assert.deepEqual(await again({ provider: P }, board), { ok: true, state: "read", said: "T3 read the usage again" });
  assert.equal((await again({ provider: P }, board)).ok, false);
  assert.deepEqual(asked, [`${P} user`, `${P} user`]);
  for (const body of [{ provider: "../other" }, {}, null]) {
    await assert.rejects(again(body, board), /name a provider/);
  }
  await assert.rejects(again({ provider: P }, () => Promise.resolve(null)), /name a provider/);
  assert.equal(asked.length, 2);
});
