import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
type Found = { known: boolean; suggested?: string | null } | { why: string };
type Lookup = (id: string) => Promise<Found>;
const { checkThread, signedInLookup } = (await load("../dist/commands/thread-check.js")) as {
  checkThread: (command: string, args: string[], env: object, lookup: Lookup) => Promise<string | null>;
  signedInLookup: (options: object) => Lookup;
};
const { memoryStore } = (await load("../dist/t3/secret.js")) as { memoryStore: (start: object | null | "none") => object };

const BARE = "f8c6f32d-34f4-4efc-9321-94a67d1b3976";
const FULL = `mcp:${BARE}`;

/** A T3 that has these threads; `asked` lists the ids looked up. `hints`: it suggests `mcp:<id>` as T3 does. */
function t3(known: string[], hints = false) {
  const asked: string[] = [];
  const lookup: Lookup = async (id) => {
    asked.push(id);
    return known.includes(id) ? { known: true } : { known: false, suggested: hints && known.includes(`mcp:${id}`) ? `mcp:${id}` : null };
  };
  return { lookup, asked };
}

/** A lookup that gets no answer. */
const silent: Lookup = async () => ({ why: "T3 is down" });

test("an id T3 has is accepted with one lookup", async () => {
  for (const id of [FULL, BARE, `mcp:launch:${"a".repeat(64)}`]) {
    const s = t3([id]);
    assert.equal(await checkThread("ask", ["0001", "x", "--thread", id], {}, s.lookup), null);
    assert.deepEqual(s.asked, [id]);
  }
});

test("an id short of its prefix is refused, naming the full one, for every command that records a thread", async () => {
  const message = new RegExp(`--thread ${BARE}: T3 has no such thread; did you mean ${FULL}\\? Pass the full id`);
  for (const command of ["ask", "handover", "answer", "review", "pause", "start", "launch", "long", "wait", "queue", "hold", "accept", "backlog", "drop", "programme", "title", "worklist"]) {
    await assert.rejects(checkThread(command, ["0001", "--thread", BARE], {}, t3([FULL]).lookup), message, command);
    await assert.rejects(checkThread(command, ["0001", `--thread=${BARE}`], {}, t3([FULL], true).lookup), message, command);
  }
  await assert.rejects(checkThread("launch", ["0001", "--child", BARE], {}, t3([FULL]).lookup), /--child f8c6f32d.*did you mean mcp:/);
  const hash = "b".repeat(64);
  await assert.rejects(checkThread("ask", ["--thread", hash], {}, t3([`mcp:launch:${hash}`]).lookup), /did you mean mcp:launch:bbbb/);
});

test("an id T3 has in no form is refused", async () => {
  await assert.rejects(checkThread("ask", ["--thread", BARE], {}, t3([]).lookup), new RegExp(`--thread: T3 has no thread ${BARE}; nothing changed`));
});

test("the host's own id answers without T3: given in full it passes, cut short it is refused", async () => {
  const s = t3([]);
  const env = { T3CODE_THREAD_ID: FULL };
  assert.equal(await checkThread("ask", ["--thread", FULL], env, s.lookup), null);
  await assert.rejects(checkThread("ask", ["--thread", BARE], env, s.lookup), new RegExp(`did you mean ${FULL}\\?`));
  assert.equal(await checkThread("ask", ["--thread", BARE], { T3CODE_THREAD_ID: BARE }, s.lookup), null);
  assert.deepEqual(s.asked, []);
});

test("the host's own id in another wrong form is refused without T3", async () => {
  const s = t3([]);
  const delegated = "thread:delegated-task:command%3Amcp%3Aabc%3Adelegate-task%3Adef";
  const hash = "a".repeat(64);
  const cases: [given: string, host: string][] = [
    [FULL, BARE],
    [hash, `mcp:launch:${hash}`],
    [delegated.slice("thread:".length), delegated],
    [delegated.slice("thread:delegated-task:".length), delegated],
  ];
  for (const [given, host] of cases) {
    await assert.rejects(checkThread("ask", ["--thread", given], { T3CODE_THREAD_ID: host }, s.lookup), (e: Error) => e.message.includes(`did you mean ${host}? `), given);
  }
  assert.deepEqual(s.asked, []);
});

test("log is warned about a wrong id, never refused, and says nothing without an answer", async () => {
  const cut = await checkThread("log", ["0001", "text", "--thread", BARE], {}, t3([FULL]).lookup);
  assert.equal(cut, `warning: --thread ${BARE}: T3 has no such thread; did you mean ${FULL}? Pass the full id; a log takes the id as given`);
  assert.equal(await checkThread("log", ["0001", "text", "--thread", BARE], { T3CODE_THREAD_ID: FULL }, t3([]).lookup), cut);
  assert.equal(await checkThread("log", ["0001", "text", "--thread", BARE], {}, t3([]).lookup), `warning: --thread: T3 has no thread ${BARE}; a log takes the id as given`);
  assert.equal(await checkThread("log", ["0001", "text", "--thread", BARE], {}, silent), null);
});

test("without an answer the id passes; only a bare uuid is warned about", async () => {
  assert.match((await checkThread("ask", ["--thread", BARE], {}, silent)) ?? "", new RegExp(`^warning: --thread ${BARE} couldn't be checked \\(T3 is down\\).*${FULL}`));
  assert.equal(await checkThread("ask", ["--thread", FULL], {}, silent), null);
});

test("nothing is looked up without a --thread, or with one braid itself refuses", async () => {
  const s = t3([]);
  const env = { T3CODE_THREAD_ID: FULL };
  await checkThread("ask", ["0001", "x"], env, s.lookup);
  await checkThread("review", ["0001/A"], env, s.lookup);
  await checkThread("check", ["--thread", BARE], env, s.lookup);
  await checkThread("ask", ["--thread", "abc"], env, s.lookup);
  assert.deepEqual(s.asked, []);
});

const entry = { token: "stub-token", expiresAt: "2999-01-01T00:00:00Z", issuer: "http://127.0.0.1:1", mcpUrl: "http://127.0.0.1:1/mcp", clientId: "c" };
const auto = () => ({ access: "auto", localOnly: true });
const rpc = (result: object) => async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), { headers: { "content-type": "application/json" } });

test("the signed-in lookup reads T3's answer over MCP", async () => {
  const lookup = (fetch: unknown, options: object = {}) => signedInLookup({ store: memoryStore(entry), settings: auto, fetch, ...options })(BARE);
  assert.deepEqual(await lookup(rpc({ structuredContent: { thread: { threadId: BARE } } })), { known: true });
  const gone = { isError: true, structuredContent: { code: "thread_not_found", message: `Thread ${BARE} is no longer available. Did you mean \`${FULL}\`?` } };
  assert.deepEqual(await lookup(rpc(gone)), { known: false, suggested: FULL });
  assert.match(JSON.stringify(await lookup(rpc({ isError: true, structuredContent: { code: "internal_error", message: "broke" } }))), /not running or unreachable/);
});

test("signed out, access cli, no store, refused, unreachable or slow: no answer, saying why", async () => {
  let calls = 0;
  const fetch = async () => {
    calls++;
    throw new Error("refused");
  };
  const why = async (options: object) => ((await signedInLookup({ settings: auto, fetch, ...options })(BARE)) as { why: string }).why;
  assert.match(await why({ store: memoryStore(null) }), /braid t3 login/);
  assert.match(await why({ store: memoryStore("none") }), /secret store/);
  assert.match(await why({ store: memoryStore({ ...entry, expiresAt: "2000-01-01T00:00:00Z" }) }), /braid t3 login/);
  assert.match(await why({ store: memoryStore(entry), settings: () => ({ access: "cli", localOnly: true }) }), /braid t3 set --access auto/);
  assert.equal(calls, 0);
  assert.match(await why({ store: memoryStore(entry), fetch: async () => new Response("", { status: 401 }) }), /refused the sign-in/);
  assert.match(await why({ store: memoryStore(entry) }), /unreachable/);
  assert.match(await why({ store: { read: () => new Promise(() => {}) }, timeoutMs: 20 }), /within 0\.02 s/);
});

const scratch = mkdtempSync(join(tmpdir(), "braid-thread-check-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

test("the CLI exits 1 on a wrong id, before the command runs", () => {
  // A home of its own with `access: cli`, so neither the secret store nor T3 is asked.
  const home = join(scratch, "home");
  mkdirSync(join(home, ".braid"), { recursive: true });
  writeFileSync(join(home, ".braid", "t3.json"), '{ "access": "cli" }\n');
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const env = { ...process.env, HOME: home, USERPROFILE: home, T3CODE_THREAD_ID: FULL };
  const r = spawnSync(process.execPath, [cli, "ask", "0001", "x", "--thread", BARE], { cwd: scratch, env, encoding: "utf8" });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(r.stderr, `error: --thread ${BARE}: T3 has no such thread; did you mean ${FULL}? Pass the full id; nothing changed\n`);
});

test("an unexpected failure shows its own message, and its stack only with BRAID_STACK", () => {
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const broken = `data:text/javascript,process.stdout.write=()=>{throw new Error("boom")}`;
  const run = (env: object) => spawnSync(process.execPath, ["--import", broken, cli, "--version"], { cwd: scratch, env: { ...process.env, BRAID_STACK: "", ...env }, encoding: "utf8" });
  const plain = run({});
  assert.deepEqual([plain.status, plain.stderr], [5, "error: boom\n"]);
  assert.match(run({ BRAID_STACK: "1" }).stderr, /^error: boom\nError: boom\n\s+at /);
});

test("launch checks --thread too when --child is given, and reports each (0cxt)", async () => {
  const args = ["0001", "--role", "sprinter", "--child", FULL, "--thread", BARE];
  await assert.rejects(checkThread("launch", args, {}, t3([FULL]).lookup), new RegExp(`--thread ${BARE}: T3 has no such thread; did you mean ${FULL}\\?`));
  const s = t3([FULL, `mcp:launch:${"a".repeat(64)}`]);
  assert.equal(await checkThread("launch", ["0001", "--child", FULL, "--thread", `mcp:launch:${"a".repeat(64)}`], {}, s.lookup), null);
  assert.equal(s.asked.length, 2);
  const both = await checkThread("launch", ["0001", "--child", BARE, "--thread", BARE], {}, silent);
  assert.match(both ?? "", /^warning: --child .*\nwarning: --thread /);
});
