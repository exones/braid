import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const scratch = mkdtempSync(join(tmpdir(), "braid-tailnet-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const web = join(scratch, "web");
mkdirSync(web);
writeFileSync(join(web, "index.html"), "<!doctype html><title>board</title>");

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}
type Runner = (args: readonly string[]) => Promise<Result>;
type Gate = (address: string, port: number) => Promise<boolean>;
interface Tailnet {
  ips: readonly string[];
  name: string | null;
  owner: string;
}
interface Sources {
  action(name: string): ((body: unknown) => unknown) | undefined;
  [key: string]: unknown;
}
interface TailnetListen {
  address: string;
  name: string | null;
  gate: Gate;
}
interface Started {
  server: Server;
  url: string;
  token: string;
  close(): Promise<void>;
  tailnet?: { server: Server; url: string };
}
interface TailnetModule {
  readTailnet(run: Runner): Promise<Tailnet>;
  tailnetAddress(host: string, tailnet: Tailnet): string;
  tailnetHostPlausible(host: string): void;
  TAILSCALE_IPV4_RANGE: { address: string; prefix: number };
  TAILSCALE_IPV6_RANGE: { address: string; prefix: number };
  tailnetHosts(address: string, name: string | null, port: number): string[];
  whoisGate(owner: string, run: Runner, options?: { freshMs?: number; staleMs?: number; refusalMs?: number; timeoutMs?: number; now?: () => number }): Gate;
}
interface BoardModule {
  startBoardWith(src: Sources, web: string, refreshMs?: number, token?: string, tailnet?: TailnetListen, port?: number): Promise<Started>;
  demoSources(): Sources;
  runBoard(root: string, args: readonly string[], tailscale?: Runner, run?: { tailnetWait?: object; serviceHome?: string }): Promise<void>;
  tailnetWhenReady(
    host: string,
    tailscale: Runner,
    wait: { sleep?: (ms: number) => Promise<void>; say?: (line: string) => void; watch?: () => () => void; retryMs?: number },
  ): Promise<{ address: string; name: string | null; owner: string }>;
  TAILNET_RETRY_MS: number;
}
// A computed specifier keeps the compiled modules out of the typecheck, which runs before the build.
const load = async <T>(rel: string): Promise<T> => (await import(pathToFileURL(fileURLToPath(new URL(rel, import.meta.url))).href)) as T;
const tn = await load<TailnetModule>("../dist/board/tailnet.js");
const board = await load<BoardModule>("../dist/commands/board.js");

const OWNER = "owner@example.com";
const NAME = "pc.tail1234.ts.net";

// Example addresses, all fictional: inside Tailscale's ranges (TAILSCALE_IPV4_RANGE 100.64.0.0/10 and
// TAILSCALE_IPV6_RANGE fd7a:115c:a1e0::/48 in src/board/tailnet.ts), so they read as tailnet addresses, but they are no real node.
/** This machine's Tailscale addresses, as the fake `tailscale status --json` gives them. */
const EXAMPLE_TAILNET_IPV4 = "100.64.0.7";
const EXAMPLE_TAILNET_IPV6 = "fd7a:115c:a1e0::7";
/** Another machine of the tailnet: a Tailscale address, but not this machine's. */
const EXAMPLE_OTHER_IPV4 = "100.64.0.8";
/** Peers connecting to the board (the phone, and two more) for the whois gate. */
const EXAMPLE_PEER_IPV4 = "100.64.0.9";
const EXAMPLE_PEER2_IPV4 = "100.64.0.10";
const EXAMPLE_PEER3_IPV4 = "100.64.0.11";
const EXAMPLE_PEER_IPV6 = "fd7a:115c:a1e0::9";
/** Looks like a tailnet address, but an octet is past 255: not an IP. */
const EXAMPLE_NOT_AN_IP = "100.64.0.999";
const STATUS = {
  BackendState: "Running",
  Self: { DNSName: `${NAME}.`, TailscaleIPs: [EXAMPLE_TAILNET_IPV4, EXAMPLE_TAILNET_IPV6], UserID: 42 },
  User: { "42": { LoginName: OWNER }, "43": { LoginName: "other@example.com" } },
  CurrentTailnet: { MagicDNSSuffix: "tail1234.ts.net" },
};
const ok = (body: unknown): Result => ({ status: 0, stdout: JSON.stringify(body), stderr: "" });
const statusRunner = (status: unknown = STATUS): Runner => async (args) => (args[0] === "status" ? ok(status) : { status: 1, stdout: "", stderr: "no" });

const whois = (login: string, tags?: string[]) => ok({ Node: { ID: 1, Name: "phone", ...(tags === undefined ? {} : { Tags: tags }) }, UserProfile: { LoginName: login } });
const WHOIS: Record<string, () => Promise<Result>> = {
  owner: async () => whois(OWNER),
  other: async () => whois("other@example.com"),
  tagged: async () => whois(OWNER, ["tag:server"]),
  error: async () => ({ status: 1, stdout: "", stderr: "no match for IP:port" }),
  garbage: async () => ({ status: 0, stdout: "not json", stderr: "" }),
  hang: () => new Promise<Result>(() => {}),
};

// --- --host: which addresses are accepted

test("--host accepts tailscale, this machine's Tailscale IPs and its MagicDNS name", async () => {
  const t = await tn.readTailnet(statusRunner());
  assert.deepEqual(t, { ips: [EXAMPLE_TAILNET_IPV4, EXAMPLE_TAILNET_IPV6], name: NAME, owner: OWNER });
  assert.equal(tn.tailnetAddress("tailscale", t), EXAMPLE_TAILNET_IPV4);
  assert.equal(tn.tailnetAddress(NAME, t), EXAMPLE_TAILNET_IPV4);
  assert.equal(tn.tailnetAddress(`${NAME.toUpperCase()}.`, t), EXAMPLE_TAILNET_IPV4);
  assert.equal(tn.tailnetAddress(EXAMPLE_TAILNET_IPV4, t), EXAMPLE_TAILNET_IPV4);
  assert.equal(tn.tailnetAddress(`[${EXAMPLE_TAILNET_IPV6}]`, t), EXAMPLE_TAILNET_IPV6);
});

test("--host refuses 0.0.0.0, ::, a LAN address, a public one and another name, saying why", async () => {
  const t = await tn.readTailnet(statusRunner());
  assert.throws(() => tn.tailnetAddress("0.0.0.0", t), /every network/);
  assert.throws(() => tn.tailnetAddress("::", t), /every network/);
  assert.throws(() => tn.tailnetAddress("192.168.1.20", t), /not this machine's Tailscale address/);
  assert.throws(() => tn.tailnetAddress("8.8.8.8", t), /not this machine's Tailscale address/);
  assert.throws(() => tn.tailnetAddress(EXAMPLE_OTHER_IPV4, t), /not this machine's Tailscale address/);
  assert.throws(() => tn.tailnetAddress("evil.example", t), /not this machine's Tailscale address/);
  assert.throws(() => tn.tailnetAddress("pc", t), /not this machine's Tailscale address/);
  assert.throws(() => tn.tailnetAddress("127.0.0.1", t), /not this machine's Tailscale address/);
});

test("--host refuses when Tailscale is missing, down, logged out, has no address, or this machine is tagged; only what may pass by itself is not ready", async () => {
  const notReady = (reason: RegExp) => (e: unknown) => e instanceof Error && e.name === "TailscaleNotReady" && reason.test(e.message);
  const final = (reason: RegExp) => (e: unknown) => e instanceof Error && e.name === "UsageError" && reason.test(e.message);
  await assert.rejects(tn.readTailnet(async () => ({ status: null, stdout: "", stderr: "spawn tailscale ENOENT" })), final(/Tailscale isn't installed \(spawn tailscale ENOENT\)/));
  await assert.rejects(tn.readTailnet(async () => ({ status: null, stdout: "", stderr: "Command failed: tailscale status --json (timed out)" })), notReady(/Tailscale isn't available/));
  await assert.rejects(tn.readTailnet(async () => ({ status: 1, stdout: "", stderr: "failed to connect to local tailscaled" })), notReady(/Tailscale isn't available/));
  await assert.rejects(tn.readTailnet(async () => ({ status: 0, stdout: "{oops", stderr: "" })), final(/no readable answer/));
  await assert.rejects(tn.readTailnet(statusRunner({ ...STATUS, BackendState: "NeedsLogin" })), notReady(/NeedsLogin, not Running/));
  // What tailscaled answers right after a boot: the state, with no Self or a null one.
  await assert.rejects(tn.readTailnet(statusRunner({ BackendState: "NoState", Self: null })), notReady(/Tailscale is NoState, not Running/));
  await assert.rejects(tn.readTailnet(statusRunner({ BackendState: "Starting" })), notReady(/Tailscale is Starting, not Running/));
  await assert.rejects(tn.readTailnet(statusRunner({ BackendState: "NeedsLogin", Self: null })), notReady(/Tailscale is NeedsLogin, not Running/));
  await assert.rejects(tn.readTailnet(statusRunner({ BackendState: "Running", Self: null })), notReady(/no Tailscale address/));
  await assert.rejects(tn.readTailnet(statusRunner({ ...STATUS, Self: { ...STATUS.Self, TailscaleIPs: [] } })), notReady(/no Tailscale address/));
  await assert.rejects(tn.readTailnet(statusRunner({ ...STATUS, Self: { ...STATUS.Self, Tags: ["tag:server"] } })), final(/tagged node/));
  await assert.rejects(tn.readTailnet(statusRunner({ ...STATUS, User: {} })), final(/which user owns/));
});

test("braid board --host with a wrong address starts nothing", async () => {
  for (const host of ["0.0.0.0", "::", "192.168.1.20", "evil.example"]) {
    await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--host", host], statusRunner()), /--host: /);
  }
  await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--host"], statusRunner()), /--host needs an address/);
  await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--host", "tailscale"], async () => ({ status: 1, stdout: "", stderr: "failed to connect to local tailscaled" })), /Tailscale isn't available/);
});

test("the service's run waits for a Tailscale not yet connected after a boot, logs each new reason, and watches its console only while waiting", async () => {
  // After the power cut: tailscaled not reachable, then Stopped until the tray app connects it, then Running.
  const answers = [
    async (): Promise<Result> => ({ status: 1, stdout: "", stderr: "failed to connect to local tailscaled" }),
    async (): Promise<Result> => ({ status: 1, stdout: "", stderr: "failed to connect to local tailscaled" }),
    async (): Promise<Result> => ok({ BackendState: "NoState", Self: null }),
    async (): Promise<Result> => ok({ BackendState: "Starting" }),
    async (): Promise<Result> => ok({ BackendState: "NeedsLogin", Self: null }),
    async (): Promise<Result> => ok({ ...STATUS, BackendState: "Stopped" }),
    async (): Promise<Result> => ok(STATUS),
  ];
  let asked = 0;
  const run: Runner = async (args) => (args[0] === "status" ? (answers[Math.min(asked++, answers.length - 1)] as () => Promise<Result>)() : { status: 1, stdout: "", stderr: "no" });
  const slept: number[] = [];
  const said: string[] = [];
  let watching = 0;
  let unwatched = 0;
  const wait = { sleep: async (ms: number) => void slept.push(ms), say: (l: string) => void said.push(l), watch: () => (watching++, () => void unwatched++) };
  const t = await board.tailnetWhenReady("tailscale", run, wait);
  assert.deepEqual([t.address, t.name, t.owner], [EXAMPLE_TAILNET_IPV4, NAME, OWNER]);
  assert.deepEqual(slept, Array(6).fill(board.TAILNET_RETRY_MS), "asked again until Running");
  assert.equal(board.TAILNET_RETRY_MS, 10_000);
  assert.deepEqual(
    said,
    [
      "braid board: Tailscale isn't ready, waiting for it (asking every 10 s): Tailscale isn't available (failed to connect to local tailscaled)\n",
      "braid board: Tailscale isn't ready, waiting for it (asking every 10 s): Tailscale is NoState, not Running; connect it first\n",
      "braid board: Tailscale isn't ready, waiting for it (asking every 10 s): Tailscale is Starting, not Running; connect it first\n",
      "braid board: Tailscale isn't ready, waiting for it (asking every 10 s): Tailscale is NeedsLogin, not Running; connect it first\n",
      "braid board: Tailscale isn't ready, waiting for it (asking every 10 s): Tailscale is Stopped, not Running; connect it first\n",
      "braid board: Tailscale is ready\n",
    ],
    "the same reason twice is logged once; a new one again",
  );
  assert.deepEqual([watching, unwatched], [1, 1], "a stopped task ends the wait; once ready the console watch is undone");
  // Ready at once: no wait, no line, no watch.
  const quiet: string[] = [];
  let watched = false;
  await board.tailnetWhenReady("tailscale", statusRunner(), { sleep: async () => assert.fail("no wait"), say: (l) => void quiet.push(l), watch: () => ((watched = true), () => {}) });
  assert.deepEqual([quiet, watched], [[], false]);
  // An address that isn't this machine's still refuses at once, once Tailscale answers.
  await assert.rejects(board.tailnetWhenReady(EXAMPLE_OTHER_IPV4, statusRunner(), { sleep: async () => assert.fail("no wait") }), /not this machine's Tailscale address/);
});

test("the service's run refuses at once, also with Tailscale down, what waiting can't change", async () => {
  const down: Runner = async () => ({ status: 1, stdout: "", stderr: "failed to connect to local tailscaled" });
  const never = { sleep: async () => assert.fail("no wait"), say: (l: string) => assert.fail(`no line: ${l}`), watch: () => assert.fail("no watch") };
  for (const host of ["0.0.0.0", "::", "[::]", "", "192.168.1.20", "8.8.8.8", "127.0.0.1", "fe80::1"]) {
    await assert.rejects(board.tailnetWhenReady(host, down, never), /--host: .*(every network|not a Tailscale address)/, host);
  }
  // The ranges are Tailscale's, the refusal names them, and every example address here is inside them.
  assert.deepEqual([tn.TAILSCALE_IPV4_RANGE, tn.TAILSCALE_IPV6_RANGE], [{ address: "100.64.0.0", prefix: 10 }, { address: "fd7a:115c:a1e0::", prefix: 48 }]);
  assert.throws(() => tn.tailnetHostPlausible("8.8.8.8"), /not a Tailscale address \(100\.64\.0\.0\/10 or fd7a:115c:a1e0::\/48\)/);
  for (const ip of [EXAMPLE_TAILNET_IPV4, EXAMPLE_TAILNET_IPV6, EXAMPLE_OTHER_IPV4, EXAMPLE_PEER_IPV4, EXAMPLE_PEER2_IPV4, EXAMPLE_PEER3_IPV4, EXAMPLE_PEER_IPV6]) {
    tn.tailnetHostPlausible(ip);
  }
  const answering = (r: Result): Runner => async () => r;
  await assert.rejects(board.tailnetWhenReady("tailscale", answering({ status: null, stdout: "", stderr: "spawn tailscale ENOENT" }), never), /Tailscale isn't installed/);
  await assert.rejects(board.tailnetWhenReady("tailscale", answering({ status: 0, stdout: "{oops", stderr: "" }), never), /no readable answer/);
  await assert.rejects(board.tailnetWhenReady("tailscale", statusRunner({ ...STATUS, Self: { ...STATUS.Self, Tags: ["tag:server"] } }), never), /tagged node/);
  await assert.rejects(board.tailnetWhenReady("tailscale", statusRunner({ ...STATUS, User: {} }), never), /which user owns/);
  // A permanent refusal after a wait still ends it, and the console watch is undone.
  let asked = 0;
  let unwatched = 0;
  const later: Runner = async () => (asked++ === 0 ? { status: 1, stdout: "", stderr: "failed to connect to local tailscaled" } : ok({ ...STATUS, Self: { ...STATUS.Self, Tags: ["tag:server"] } }));
  await assert.rejects(board.tailnetWhenReady("tailscale", later, { sleep: async () => {}, say: () => {}, watch: () => () => void unwatched++ }), /tagged node/);
  assert.equal(unwatched, 1);
});

test("braid board --service --host waits for Tailscale; the same run by hand refuses at once", async () => {
  // Down at the first ask, Running at the second. The demo writes no address file; its log goes to a scratch home.
  let asked = 0;
  const late: Runner = async (args) => (args[0] !== "status" ? { status: 1, stdout: "", stderr: "no" } : asked++ === 0 ? { status: 1, stdout: "", stderr: "failed to connect to local tailscaled" } : ok(STATUS));
  const said: string[] = [];
  // The service log stays open in this process (the real run exits), so its folder is apart from scratch and removed best-effort.
  const serviceHome = mkdtempSync(join(tmpdir(), "braid-tailnet-service-"));
  after(() => {
    try {
      rmSync(serviceHome, { recursive: true, force: true });
    } catch {
      // the open log keeps it on Windows; it is in the temp folder
    }
  });
  const run = { tailnetWait: { sleep: async () => {}, say: (l: string) => void said.push(l), watch: () => () => {} }, serviceHome };
  const port = await new Promise<number>((done) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as AddressInfo).port;
      s.close(() => done(p));
    });
  });
  // Once ready, the run goes on to listen on the (fake) Tailscale address, which this machine doesn't have: that refusal shows it got past the wait.
  await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--service", "--port", String(port), "--host", "tailscale"], late, run), new RegExp(EXAMPLE_TAILNET_IPV4.replaceAll(".", "\\.")));
  assert.equal(asked, 2, "asked again after the wait");
  assert.match(said[0] ?? "", /^braid board: Tailscale isn't ready, waiting for it/);
  asked = 0;
  await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--host", "tailscale"], late, run), /Tailscale isn't available/);
  assert.equal(asked, 1, "a run by hand doesn't wait");
});

// --- the whois gate

test("the whois gate allows only the owner's untagged node and fails closed", async () => {
  for (const [kind, want] of [["owner", true], ["other", false], ["tagged", false], ["error", false], ["garbage", false], ["hang", false]] as const) {
    const seen: string[][] = [];
    const gate = tn.whoisGate(OWNER, (args) => (seen.push([...args]), WHOIS[kind]!()), { timeoutMs: 50 });
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 5555), want, kind);
    assert.deepEqual(seen, [["whois", "--json", `${EXAMPLE_PEER_IPV4}:5555`]]);
  }
  assert.equal(await tn.whoisGate(OWNER, async () => {
    throw new Error("boom");
  })(EXAMPLE_PEER_IPV4, 1), false);
  assert.equal(await tn.whoisGate(OWNER, WHOIS["owner"]!)("not an ip", 1), false);
});

test("the whois gate keeps the owner's answer per remote address for minutes and a refusal for seconds", async () => {
  let calls = 0;
  let clock = 0;
  const gate = tn.whoisGate(OWNER, (args) => (calls++, args[2]?.startsWith("[") === true ? WHOIS["other"]!() : WHOIS["owner"]!()), { now: () => clock });
  assert.equal(await gate(`::ffff:${EXAMPLE_PEER_IPV4}`, 1), true);
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 2), true);
  assert.equal(calls, 1);
  assert.equal(await gate(EXAMPLE_PEER_IPV6, 3), false);
  assert.equal(calls, 2);
  clock = 4_000;
  assert.equal(await gate(EXAMPLE_PEER_IPV6, 4), false);
  assert.equal(calls, 2, "a refusal is kept 5 s");
  clock = 6_000;
  assert.equal(await gate(EXAMPLE_PEER_IPV6, 5), false);
  assert.equal(calls, 3, "then asked again");
  clock = 5 * 60_000 - 1;
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 6), true);
  assert.equal(calls, 3, "the owner's answer is kept 5 minutes without asking");
});

// --- the Tailscale listener (bound to 127.0.0.1 here: CI has no tailscaled)

const actions: string[] = [];
const sources = (): Sources => ({
  ...board.demoSources(),
  action: (name) => (["start", "merge", "open"].includes(name) ? () => (actions.push(name), { ok: true }) : undefined),
});

async function withTailnet<T>(kind: keyof typeof WHOIS, run: (port: number, host: string, local: number, token: string) => Promise<T>): Promise<T> {
  const gate = tn.whoisGate(OWNER, WHOIS[kind]!, { timeoutMs: 50 });
  const started = await board.startBoardWith(sources(), web, undefined, undefined, { address: "127.0.0.1", name: NAME, gate });
  assert.ok(started.tailnet !== undefined);
  const port = (started.tailnet.server.address() as AddressInfo).port;
  assert.equal(started.tailnet.url, `http://${NAME}:${port}/`);
  try {
    return await run(port, `${NAME}:${port}`, (started.server.address() as AddressInfo).port, started.token);
  } finally {
    await started.close();
  }
}

function call(port: number, method: string, path: string, headers: Record<string, string>, body?: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
      let text = "";
      res.on("data", (c: Buffer) => (text += c.toString()));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
    });
    req.on("error", reject);
    req.end(body);
  });
}
const ACT = { "content-type": "application/json", "x-braid-request": "1" };

for (const kind of ["other", "tagged", "error", "garbage", "hang"] as const) {
  test(`over Tailscale, a whois answer "${kind}" gets 403 for the page, the board data and an action`, async () => {
    actions.length = 0;
    await withTailnet(kind, async (port, host) => {
      assert.equal((await call(port, "GET", "/", { host })).status, 403);
      assert.equal((await call(port, "GET", "/api/board", { host })).status, 403);
      assert.equal((await call(port, "GET", "/api/events", { host })).status, 403);
      assert.equal((await call(port, "GET", "/api/all", { host })).status, 403);
      assert.equal((await call(port, "GET", "/api/projects", { host })).status, 403);
      assert.equal((await call(port, "POST", "/api/action/start", { ...ACT, host, origin: `http://${host}` }, '{"id":"0001"}')).status, 403);
    });
    assert.deepEqual(actions, []);
  });
}

test("over Tailscale, the owner gets the page, the data, Start and Merge; open is refused", async () => {
  actions.length = 0;
  await withTailnet("owner", async (port, host) => {
    const page = await call(port, "GET", "/", { host });
    assert.equal(page.status, 200);
    assert.match(page.text, /<title>board<\/title>/);
    assert.equal((await call(port, "GET", "/api/board", { host })).status, 200);
    assert.equal((await call(port, "GET", "/api/all", { host })).status, 200);
    assert.equal((await call(port, "GET", "/api/projects", { host })).status, 200);
    assert.equal((await call(port, "GET", `/api/board`, { host: `127.0.0.1:${port}` })).status, 200);
    const start = await call(port, "POST", "/api/action/start", { ...ACT, host, origin: `http://${host}` }, '{"id":"0001"}');
    assert.equal(start.status, 200);
    assert.equal((await call(port, "POST", "/api/action/merge", { ...ACT, host }, "{}")).status, 200);
    const open = await call(port, "POST", "/api/action/open", { ...ACT, host, origin: `http://${host}` }, '{"id":"0001"}');
    assert.equal(open.status, 403);
    assert.match(open.text, /app link/);
  });
  assert.deepEqual(actions, ["start", "merge"]);
});

test("over Tailscale, a wrong Host, a wrong Origin or an action without x-braid-request is refused", async () => {
  actions.length = 0;
  await withTailnet("owner", async (port, host, local, token) => {
    assert.notEqual(port, local);
    assert.equal((await call(port, "GET", "/", { host: `evil.example:${port}` })).status, 403);
    assert.equal((await call(port, "GET", "/api/board", { host: NAME })).status, 403);
    assert.equal((await call(port, "GET", "/api/board", { host: `localhost:${port}` })).status, 403);
    const path = "/api/action/start";
    assert.equal((await call(port, "POST", path, { ...ACT, host: `evil.example:${port}` }, "{}")).status, 403);
    assert.equal((await call(port, "POST", path, { ...ACT, host, origin: "http://evil.example" }, "{}")).status, 403);
    assert.equal((await call(port, "POST", path, { ...ACT, host, origin: `http://127.0.0.1:${local}` }, "{}")).status, 403);
    assert.equal((await call(port, "POST", path, { "content-type": "text/plain", host, origin: `http://${host}` }, "{}")).status, 403);
    assert.equal((await call(port, "POST", path, { "content-type": "application/json", host, "x-braid-token": token }, "{}")).status, 403);
    assert.equal((await call(port, "POST", path, { ...ACT, "x-braid-request": "0", host }, "{}")).status, 403);
    const missing = await call(port, "POST", path, { "content-type": "application/json", host }, "{}");
    assert.match(missing.text, /missing the x-braid-request header/);
    assert.match((await call(port, "POST", path, { ...ACT, host, origin: "http://evil.example" }, "{}")).text, /Host or Origin/);
    assert.equal((await call(port, "OPTIONS", path, { host, origin: "http://evil.example", "access-control-request-headers": "x-braid-request" })).status, 405);
  });
  assert.deepEqual(actions, []);
});

test("with --host the local board keeps its token, Host and Origin checks, and open", async () => {
  actions.length = 0;
  await withTailnet("other", async (_port, _host, local, token) => {
    const lhost = `127.0.0.1:${local}`;
    assert.equal((await call(local, "GET", "/api/board", { host: lhost })).status, 200);
    assert.equal((await call(local, "POST", "/api/action/open", { ...ACT, host: lhost }, "{}")).status, 403);
    assert.equal((await call(local, "POST", "/api/action/open", { ...ACT, host: lhost, "x-braid-token": token, origin: `http://${lhost}` }, "{}")).status, 200);
  });
  assert.deepEqual(actions, ["open"]);
});

// --- the Host allowlist, the remote field, --port

test("tailnetHosts allows the Tailscale address and the MagicDNS name with the port, and nothing else", () => {
  assert.deepEqual(tn.tailnetHosts(EXAMPLE_TAILNET_IPV4, NAME, 8123), [`${EXAMPLE_TAILNET_IPV4}:8123`, `${NAME}:8123`]);
  assert.deepEqual(tn.tailnetHosts(EXAMPLE_TAILNET_IPV4, null, 8123), [`${EXAMPLE_TAILNET_IPV4}:8123`]);
  assert.deepEqual(tn.tailnetHosts(EXAMPLE_TAILNET_IPV6, NAME, 80), [`[${EXAMPLE_TAILNET_IPV6}]:80`, `${NAME}:80`]);
  const hosts = tn.tailnetHosts(EXAMPLE_TAILNET_IPV4, NAME, 8123);
  for (const bad of ["127.0.0.1:8123", "localhost:8123", "0.0.0.0:8123", EXAMPLE_TAILNET_IPV4, NAME, `${EXAMPLE_TAILNET_IPV4}:8124`, `${NAME}:8124`, "evil.example:8123"]) {
    assert.ok(!hosts.includes(bad), bad);
  }
});

test("the board data says remote: true on the Tailscale listener, false on the local one whatever Host it was opened by", async () => {
  await withTailnet("owner", async (port, host, local) => {
    const remote = JSON.parse((await call(port, "GET", "/api/board", { host })).text) as { remote: boolean };
    assert.equal(remote.remote, true);
    const mine = JSON.parse((await call(local, "GET", "/api/board", { host: `127.0.0.1:${local}` })).text) as { remote: boolean };
    assert.equal(mine.remote, false);
    const named = JSON.parse((await call(local, "GET", "/api/board", { host: `localhost:${local}` })).text) as { remote: boolean };
    assert.equal(named.remote, false);
  });
});

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
  const { port } = probe.address() as AddressInfo;
  await new Promise((done) => probe.close(done));
  return port;
}

test("--port serves the local listener on that port; one in use is refused and nothing stays listening", async () => {
  const port = await freePort();
  const started = await board.startBoardWith(sources(), web, undefined, undefined, undefined, port);
  try {
    assert.equal((started.server.address() as AddressInfo).port, port);
    assert.equal(started.url, `http://127.0.0.1:${port}/`);
    await assert.rejects(board.startBoardWith(sources(), web, undefined, undefined, undefined, port), /--port \d+ is already in use on 127\.0\.0\.1/);
    assert.equal((await call(port, "GET", "/api/board", { host: `127.0.0.1:${port}` })).status, 200);
  } finally {
    await started.close();
  }
});

test("--port with --host serves both listeners on that port; a port in use on the Tailscale address is refused", async () => {
  const port = await freePort();
  const gate = tn.whoisGate(OWNER, WHOIS["owner"]!, { timeoutMs: 50 });
  // Distinct loopback addresses stand in for 127.0.0.1 and the Tailscale IP.
  const started = await board.startBoardWith(sources(), web, undefined, undefined, { address: "127.0.0.2", name: NAME, gate }, port);
  try {
    assert.equal((started.server.address() as AddressInfo).port, port);
    assert.equal((started.tailnet?.server.address() as AddressInfo).port, port);
    assert.equal(started.tailnet?.url, `http://${NAME}:${port}/`);
  } finally {
    await started.close();
  }
  const blocker = createServer();
  await new Promise<void>((done) => blocker.listen(port, "127.0.0.2", done));
  try {
    await assert.rejects(board.startBoardWith(sources(), web, undefined, undefined, { address: "127.0.0.2", name: NAME, gate }, port), /--port \d+ is already in use on 127\.0\.0\.2/);
    // Nothing stays on the local address.
    await assert.rejects(call(port, "GET", "/", { host: `127.0.0.1:${port}` }), /ECONNREFUSED/);
  } finally {
    await new Promise((done) => blocker.close(done));
  }
});

test("braid board --port refuses a bad number or one in use before anything starts", async () => {
  for (const bad of ["0", "70000", "abc", "-1"]) {
    await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--port", bad]), /--port needs a port number/);
  }
  await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--port"]), /--port needs a port number/);
  const blocker = createServer();
  await new Promise<void>((done) => blocker.listen(0, "127.0.0.1", done));
  const { port } = blocker.address() as AddressInfo;
  try {
    await assert.rejects(board.runBoard(scratch, ["--demo", "--no-open", "--port", String(port)]), /already in use/);
  } finally {
    await new Promise((done) => blocker.close(done));
  }
});

test("the whois gate drops a timeout or failure at once but keeps a definite answer", async () => {
  for (const [first, firstWant] of [["hang", false], ["error", false]] as const) {
    let calls = 0;
    const gate = tn.whoisGate(OWNER, () => (calls++ === 0 ? WHOIS[first]!() : WHOIS["owner"]!()), { timeoutMs: 50, now: () => 0 });
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 1), firstWant, first);
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 2), true, `${first}: the next request asks again`);
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 3), true);
    assert.equal(calls, 2, `${first}: the owner's answer is then kept`);
  }
  let spawnFails = 0;
  const gate = tn.whoisGate(OWNER, async () => (spawnFails++ === 0 ? { status: null, stdout: "", stderr: "spawn tailscale ENOENT" } : WHOIS["owner"]!()), { now: () => 0 });
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 1), false);
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 2), true);
  // "Not the owner" is a definite answer: kept.
  let asked = 0;
  const other = tn.whoisGate(OWNER, () => (asked++, WHOIS["other"]!()), { now: () => 0 });
  assert.equal(await other(EXAMPLE_PEER_IPV4, 1), false);
  assert.equal(await other(EXAMPLE_PEER_IPV4, 2), false);
  assert.equal(asked, 1);
});

test("over Tailscale, a refused /api/ request is JSON that says to refresh; other paths stay plain forbidden", async () => {
  await withTailnet("hang", async (port, host) => {
    const api = await call(port, "GET", "/api/all", { host });
    assert.equal(api.status, 403);
    const body = JSON.parse(api.text) as { error: string };
    assert.match(body.error, /couldn't confirm through Tailscale who is asking/);
    assert.match(body.error, /Refresh the page; the board asks again/);
    assert.deepEqual(await call(port, "GET", "/", { host }), { status: 403, text: "forbidden" });
  });
  await withTailnet("owner", async (port) => {
    const api = await call(port, "GET", "/api/all", { host: "evil.example" });
    assert.equal(api.status, 403);
    assert.match((JSON.parse(api.text) as { error: string }).error, /Host/);
  });
});

// --- the whois gate under load: how long the owner's answer is kept and what a failed ask falls back to

const MIN = 60_000;
/** Lets background asks finish. */
const settle = () => new Promise<void>((done) => setTimeout(done, 5));
/** A fake whois that answers from `script` in order (the last one repeats), counting calls. */
function scripted(...script: (keyof typeof WHOIS)[]): { run: Runner; calls: () => number } {
  let n = 0;
  return { run: () => WHOIS[script[Math.min(n++, script.length - 1)]!]!(), calls: () => n };
}
/** Resolves with `fallback` if `p` takes longer than `ms`. */
const within = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> => Promise.race([p, new Promise<T>((done) => setTimeout(() => done(fallback), ms))]);

test("the whois gate refuses a peer that was never the owner, also when tailscaled times out or fails", async () => {
  // Another address got "the owner"; that never lets this one in.
  const gate = tn.whoisGate(OWNER, (args) => (args[2]?.startsWith(`${EXAMPLE_PEER_IPV4}:`) === true ? WHOIS["owner"]!() : WHOIS["hang"]!()), { timeoutMs: 50, now: () => 0 });
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 1), true);
  assert.equal(await gate(EXAMPLE_PEER2_IPV4, 1), false, "a timeout with no earlier owner answer refuses");
  assert.equal(await gate(EXAMPLE_PEER2_IPV4, 2), false);
  for (const failing of ["hang", "error", "garbage"] as const) {
    const g = tn.whoisGate(OWNER, WHOIS[failing]!, { timeoutMs: 50, now: () => 0 });
    assert.equal(await g(EXAMPLE_PEER3_IPV4, 1), false, failing);
  }
});

test("the whois gate lets the owner in from a stale answer while tailscaled is slow or failing", async () => {
  for (const failing of ["hang", "error"] as const) {
    let clock = 0;
    const fake = scripted("owner", failing);
    const gate = tn.whoisGate(OWNER, fake.run, { timeoutMs: 10_000, now: () => clock });
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 1), true);
    clock = 10 * MIN;
    // Answered at once from the earlier answer, not after the 10 s timeout.
    assert.equal(await within<boolean | "waited">(gate(EXAMPLE_PEER_IPV4, 2), 1_000, "waited" as const), true, failing);
    assert.equal(fake.calls(), 2, `${failing}: asked again in the background`);
    await settle();
    clock = 30 * MIN - 1;
    assert.equal(await within<boolean | "waited">(gate(EXAMPLE_PEER_IPV4, 3), 1_000, "waited" as const), true, `${failing}: still within 30 minutes`);
  }
});

test("the whois gate serves a stale owner answer only within its window; past it a failing tailscaled refuses", async () => {
  for (const failing of ["hang", "error"] as const) {
    let clock = 0;
    const fake = scripted("owner", failing);
    const gate = tn.whoisGate(OWNER, fake.run, { timeoutMs: 50, now: () => clock });
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 1), true);
    clock = 20 * MIN;
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 2), true);
    await new Promise((done) => setTimeout(done, 80));
    // The failures in between didn't extend the window: it counts from tailscaled's last "the owner".
    clock = 30 * MIN;
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 3), false, `${failing}: past the window`);
    assert.equal(await gate(EXAMPLE_PEER_IPV4, 4), false);
  }
});

test("the whois gate never lets a stale owner answer override a later \"not the owner\"", async () => {
  let clock = 0;
  const fake = scripted("owner", "other", "hang", "error", "owner");
  const gate = tn.whoisGate(OWNER, fake.run, { timeoutMs: 50, now: () => clock });
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 1), true);
  clock = 6 * MIN;
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 2), true, "served from the earlier answer while asking");
  await settle();
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 3), false, "tailscaled said no: refused from then on");
  // The refusal expires, but tailscaled now times out, then fails: still refused, the earlier "yes" is gone.
  clock = 6 * MIN + 6_000;
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 4), false, "timeout after a no");
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 5), false, "failure after a no");
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 6), true, "a new yes lets it in again");
  assert.equal(fake.calls(), 5);
});

test("the whois gate refuses an address whose owner changed after the next successful ask", async () => {
  // Inside the stale window: the request that triggers the ask may pass, the next one is refused.
  let clock = 0;
  const fake = scripted("owner", "other");
  const gate = tn.whoisGate(OWNER, fake.run, { now: () => clock });
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 1), true);
  clock = 5 * MIN;
  await gate(EXAMPLE_PEER_IPV4, 2);
  await settle();
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 3), false);
  // Past the stale window the request waits for the ask, so it is refused itself.
  clock = 0;
  const later = scripted("owner", "tagged");
  const g = tn.whoisGate(OWNER, later.run, { now: () => clock });
  assert.equal(await g(EXAMPLE_PEER_IPV4, 1), true);
  clock = 31 * MIN;
  assert.equal(await g(EXAMPLE_PEER_IPV4, 2), false);
});

test("the whois gate refuses unparseable addresses at once without asking", async () => {
  const fake = scripted("owner");
  const gate = tn.whoisGate(OWNER, fake.run);
  for (const bad of ["not an ip", "", EXAMPLE_NOT_AN_IP, "::ffff:", `${EXAMPLE_PEER_IPV4}:80`, `[${EXAMPLE_PEER_IPV6}]`]) {
    assert.equal(await gate(bad, 1), false, bad);
  }
  assert.equal(fake.calls(), 0);
});

test("concurrent requests during a slow whois make one tailscale whois call", async () => {
  let clock = 0;
  let calls = 0;
  let release: (r: Result) => void = () => {};
  const slow: Runner = () => (calls++, new Promise<Result>((done) => (release = done)));
  const gate = tn.whoisGate(OWNER, slow, { timeoutMs: 10_000, now: () => clock });
  const first = Array.from({ length: 5 }, (_, i) => gate(EXAMPLE_PEER_IPV4, 1000 + i));
  assert.equal(calls, 1);
  release(whois(OWNER));
  assert.deepEqual(await Promise.all(first), [true, true, true, true, true]);
  // Past the fresh window, requests answer from the earlier answer and still share one background ask.
  clock = 6 * MIN;
  assert.deepEqual(await Promise.all(Array.from({ length: 5 }, (_, i) => gate(EXAMPLE_PEER_IPV4, 2000 + i))), [true, true, true, true, true]);
  assert.equal(calls, 2);
  release(whois(OWNER));
  await settle();
  assert.equal(await gate(EXAMPLE_PEER_IPV4, 3000), true);
  assert.equal(calls, 2, "the background answer renewed the window");
});