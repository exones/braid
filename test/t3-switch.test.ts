// 0190/H: `BRAID_T3` keeps a scratch setup away from this computer's T3 and its sign-in (src/t3/switch.ts). Every way to T3 is a stand-in
// that counts: the keyring library is replaced for the whole process before any braid module loads (checked first, so no test can open the
// real store), the `t3` command is a script in the scratch home, and T3's MCP endpoint is the mock on 127.0.0.1.
import { scratchHome } from "./support/git-pin.ts";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { acceptCommand, load, world } from "./support/done-fixtures.ts";
import { MOCK_TOKEN, startT3Mock } from "./fixtures/t3-mcp-mock.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
/** The stand-in secret store: its entries by `<service>/<account>`, and every entry opened. */
const vault = { entries: new Map<string, string>(), opened: [] as string[] };
(globalThis as any).__braidTestVault = vault;
const FAKE = `data:text/javascript,${encodeURIComponent(`
const vault = globalThis.__braidTestVault;
export class AsyncEntry {
  constructor(service, account) { this.key = service + "/" + account; vault.opened.push(this.key); }
  async getPassword() { return vault.entries.get(this.key) ?? null; }
  async setPassword(value) { vault.entries.set(this.key, value); }
  async deletePassword() { return vault.entries.delete(this.key); }
}`)}`;
registerHooks({ resolve: (specifier, context, next) => (specifier === "@napi-rs/keyring" ? { url: FAKE, format: "module", shortCircuit: true } : next(specifier, context)) });
const keyring = "@napi-rs/keyring";
assert.equal(((await import(keyring)) as any).AsyncEntry.toString().includes("vault.opened"), true, "the stand-in store is in place");

const { keyringStore }: any = await load("../../dist/t3/secret.js");
const { t3Command }: any = await load("../../dist/commands/t3.js");
const { boardSignIn }: any = await load("../../dist/t3/signin.js");
const { boardT3 }: any = await load("../../dist/board/t3-mcp.js");
const { readT3, runT3, mainCheckout }: any = await load("../../dist/board/t3.js");
const { signedInThreads, signedInLive, storedSignIn }: any = await load("../../dist/t3/live.js");
const { signedInLookup }: any = await load("../../dist/commands/thread-check.js");
const { nextCommand, readThreads }: any = await load("../../dist/commands/coordinate.js");
const { openWithOs }: any = await load("../../dist/commands/board.js");
const { buttonTone }: any = await load("../../dist/t3/words.js");

const REAL = "braid/t3";
const OWN = "braid-scratch-check-1/t3";
const entryFor = (token: string, mcpUrl: string): string => JSON.stringify({ token, expiresAt: new Date(Date.now() + 86_400_000).toISOString(), issuer: "http://127.0.0.1:9", mcpUrl, clientId: "c" });

/** The stand-in `t3`, where braid looks first (`~/.t3/bin`): each start adds a line to `ran`, and it lists no threads. */
const ran = join(scratchHome, "t3-ran.txt");
const bin = join(scratchHome, ".t3", "bin");
mkdirSync(bin, { recursive: true });
if (process.platform === "win32") {
  writeFileSync(join(bin, "t3.cmd"), `@echo off\r\necho ran>>"${ran}"\r\necho []\r\n`);
} else {
  writeFileSync(join(bin, "t3"), `#!/bin/sh\necho ran >> "${ran}"\necho '[]'\n`);
  chmodSync(join(bin, "t3"), 0o755);
}
const starts = (): number => (existsSync(ran) ? readFileSync(ran, "utf8").trim().split(/\r?\n/).length : 0);

/** The T3 read of `braid list --open`: signed in first since 0097/O, then the `t3` command line. */
const openRead = (root: string): Promise<any> => readThreads(root, { status: { state: "ok" }, prs: new Map() });

/** Runs `what` with `BRAID_T3` set to `value` (null: unset), the store holding braid's entry and a scratch one, and nothing counted yet. */
async function under<T>(value: string | null, mcpUrl: string, what: () => Promise<T>): Promise<T> {
  const was = process.env["BRAID_T3"];
  vault.entries = new Map([[REAL, entryFor(MOCK_TOKEN, mcpUrl)]]);
  vault.opened.length = 0;
  rmSync(ran, { force: true });
  if (value === null) {
    delete process.env["BRAID_T3"];
  } else {
    process.env["BRAID_T3"] = value;
  }
  try {
    return await what();
  } finally {
    if (was === undefined) {
      delete process.env["BRAID_T3"];
    } else {
      process.env["BRAID_T3"] = was;
    }
  }
}

/** The mock T3 with the project of `w` and no threads. */
async function mockFor(w: { root: string }) {
  const t3 = await startT3Mock();
  t3.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: mainCheckout(w.root) }], threads: [] };
  return t3;
}

test("unset or empty, braid opens its own entry, reads T3 over it and starts the t3 command line, as before", async () => {
  const w = world();
  const t3 = await mockFor(w);
  const { t3: _runner, ...opts } = w.opts as any;
  try {
    for (const value of [null, ""]) {
      await under(value, t3.url, async () => {
        const before = t3.requests.length;
        const out = await nextCommand(w.root, ["0001"], opts);
        assert.doesNotMatch(out, /T3 could not be read/);
        assert.deepEqual([...new Set(vault.opened)], [REAL]);
        assert.ok(t3.requests.length > before, "T3 is read over the sign-in");
        const listed = t3.requests.length;
        assert.equal((await openRead(w.root)).status.state, "ok");
        assert.ok(t3.requests.length > listed, "list --open reads it that way too");
        assert.equal((await runT3(w.root, ["thread", "list", "--json"])).status, 0);
        assert.equal(starts(), 1, "the command line starts when asked");
        assert.equal(vault.entries.has(REAL), true);
      });
    }
  } finally {
    await t3.close();
  }
});

for (const value of ["off", "of", "own:", "own:a/b", MOCK_TOKEN]) {
  test(`BRAID_T3 ${value === MOCK_TOKEN ? "holding a token" : `"${value}"`}: no store, no MCP call, no t3 process, for the commands and the board`, async () => {
    const w = world();
    const t3 = await mockFor(w);
    const { t3: _runner, ...opts } = w.opts as any;
    const said: string[] = [];
    try {
      await under(value, t3.url, async () => {
        // The commands: a read says T3 is off and goes on; accept can't rule a worker out, so it refuses.
        const next = await nextCommand(w.root, ["0001"], opts);
        assert.match(next, /note: T3 could not be read \(T3 is off here.*a running agent can't be ruled out/);
        const refused = await acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], opts).then(() => "accepted", (e: Error) => e.message);
        assert.match(refused, /T3 could not be read \(T3 is off here.*so a running worker can't be ruled out/);
        const open = await openRead(w.root);
        assert.match(open.status.reason, /T3 is off here/);
        said.push(next, refused, open.status.reason);
        // braid t3: nothing is read, deleted or signed in.
        const status = await t3Command(["status"]);
        assert.match(status, /T3 sign-in: none, T3 is off here \(BRAID_T3\)\nT3 is off here/);
        said.push(status);
        for (const args of [["logout"], ["login", "--url", new URL(t3.url).origin]]) {
          const why = await t3Command(args).then(() => "done", (e: Error) => e.message);
          assert.match(why, /T3 is off here/);
          said.push(why);
        }
        // The other readers of the sign-in.
        assert.equal(await storedSignIn()(new AbortController().signal), null);
        for (const answer of [await signedInThreads()(), await signedInLive()(), await signedInLookup({ timeoutMs: 10_000 })("0a1b2c3d-0000-4000-8000-000000000000")]) {
          assert.match(answer.why, /T3 is off here/);
          said.push(answer.why);
        }
        // The board: its sign-in, its read of T3, its button and Open thread.
        const signin = boardSignIn({ store: keyringStore() });
        try {
          await signin.read(true);
          assert.equal(signin.view().reason, "turned off");
          assert.equal(buttonTone(signin.view()), "none");
          assert.equal(signin.client(), null);
          await assert.rejects(signin.start("http://127.0.0.1:1/t3/callback"), /T3 is off here/);
          await assert.rejects(signin.signOut(), /T3 is off here/);
          const read = await boardT3({ client: () => signin.client() }).project(w.root).read(() => readT3(w.root));
          assert.equal(read.status.state, "unavailable");
          assert.match(read.status.reason, /^T3 is off here/);
          said.push(read.status.reason);
        } finally {
          signin.close();
        }
        await assert.rejects(openWithOs("t3code://threads/env/thread"), /T3 is off here/);
        assert.deepEqual(vault.opened, [], "the secret store was never opened");
        assert.equal(vault.entries.has(REAL), true, "braid's entry stays");
        assert.deepEqual(t3.requests, [], "T3 was never called");
        assert.equal(starts(), 0, "t3 was never started");
        assert.ok(!said.join("\n").includes(MOCK_TOKEN), "the value is never repeated");
      });
    } finally {
      await t3.close();
    }
  });
}

test("braid t3 logout in a scratch setup leaves braid's sign-in in the store, with off and with an entry of its own", async () => {
  for (const value of ["off", "own:check-1"]) {
    await under(value, "http://127.0.0.1:9/mcp", async () => {
      await t3Command(["logout"]).catch(() => {});
      assert.equal(vault.entries.has(REAL), true, `BRAID_T3=${value}: braid's entry was deleted`);
      assert.equal(vault.opened.includes(REAL), false, `BRAID_T3=${value}: braid's entry was opened`);
    });
  }
});

test("BRAID_T3 own:<name>: the setup reads, writes and deletes its own entry only, and starts no t3 process", async () => {
  const w = world();
  const t3 = await mockFor(w);
  const { t3: _runner, ...opts } = w.opts as any;
  try {
    await under("own:Check-1", t3.url, async () => {
      // Signed out in its own entry, though braid's holds a sign-in: nothing reaches T3.
      assert.match(await t3Command(["status"]), /signed out \(not signed in\).*\nThis setup has its own T3 sign-in \(BRAID_T3, secret store entry braid-scratch-check-1\)/);
      assert.match(await t3Command(["logout"]), /Not signed in to T3/);
      assert.match(await nextCommand(w.root, ["0001"], opts), /note: T3 could not be read \(the t3 command line is off here/);
      assert.match((await openRead(w.root)).status.reason, /the t3 command line is off here/);
      assert.deepEqual(t3.requests, []);
      // A sign-in needs the T3 it means: this computer's isn't picked, by the command or the board's button.
      await assert.rejects(t3Command(["login"]), /BRAID_T3 is set, so braid doesn't pick this computer's T3/);
      const signin = boardSignIn({ store: keyringStore() });
      await assert.rejects(signin.start("http://127.0.0.1:1/t3/callback"), /BRAID_T3 is set, so braid doesn't pick this computer's T3/);
      signin.close();
      // Signed in by its own entry, it reads the T3 that entry names.
      const own = keyringStore();
      await own.write(JSON.parse(entryFor(MOCK_TOKEN, t3.url)));
      assert.doesNotMatch(await nextCommand(w.root, ["0001"], opts), /T3 could not be read/);
      assert.ok(t3.requests.length > 0);
      // Signing out deletes its own entry; braid's stays. (The entry's T3 at port 9 doesn't answer, so nothing is revoked.)
      assert.match(await t3Command(["logout"]), /Deleted the T3 sign-in here/);
      assert.deepEqual([...vault.entries.keys()], [REAL]);
      assert.deepEqual([...new Set(vault.opened)], [OWN]);
      assert.equal(starts(), 0);
      await assert.rejects(openWithOs("t3code://threads/env/thread"), /the t3 command line is off here/);
    });
  } finally {
    await t3.close();
  }
});
