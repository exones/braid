import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// braid's git calls, and the git run by the commands it starts, never start an fsmonitor daemon (0088/A).

const scratch = mkdtempSync(join(tmpdir(), "braid-fsmonitor-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const home = join(scratch, "home");
mkdirSync(home);
for (const key of ["HOME", "USERPROFILE", "XDG_CONFIG_HOME"]) {
  process.env[key] = home;
}
process.env["GIT_CONFIG_NOSYSTEM"] = "1";
// The pin sets core.fsmonitor=false in the environment, which would hide what braid itself passes: drop its entries.
for (const key of Object.keys(process.env)) {
  if (/^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+)$/.test(key)) {
    delete process.env[key];
  }
}

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const gitio: any = await load("../dist/braids/gitio.js");
const mergegate: any = await load("../dist/commands/mergegate.js");
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

// A repository that asks for the daemon. Only `config` reads run in it with the setting on, so none starts.
const repo = join(scratch, "repo");
mkdirSync(repo);
assert.equal(spawnSync("git", ["init", "-q"], { cwd: repo }).status, 0);
assert.equal(spawnSync("git", ["config", "core.fsmonitor", "true"], { cwd: repo }).status, 0);

// What a gate sees: git's own answer, and the environment's entries.
writeFileSync(
  join(scratch, "probe.mjs"),
  `import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const get = (key) => spawnSync("git", ["config", "--get", key], { encoding: "utf8" }).stdout.trim();
writeFileSync(process.argv[2], JSON.stringify({ fsmonitor: get("core.fsmonitor"), kept: get("braid.kept"), count: process.env.GIT_CONFIG_COUNT }));
`,
);
const existing = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "braid.kept", GIT_CONFIG_VALUE_0: "yes" };
const expected = { fsmonitor: "false", kept: "yes", count: "2" };

test("every git runner passes core.fsmonitor=false", async () => {
  const seen: (readonly string[])[] = [];
  gitio.spyOnGit((_args: string[], _sync: boolean, argv: string[]) => seen.push(argv));
  const read = ["config", "--get", "core.fsmonitor"];
  const sync = gitio.gitSync(repo, read);
  const async = await gitio.gitAsync(repo, read);
  await gitio.catBatch(repo, ["HEAD:x"]);
  gitio.catBatchSync(repo, ["HEAD:x"]);
  gitio.spyOnGit(undefined);
  assert.equal(sync.stdout.trim(), "false");
  assert.equal(async.stdout.trim(), "false");
  assert.equal(seen.length, 4);
  for (const argv of seen) {
    assert.ok(argv.join(" ").includes("-c core.fsmonitor=false"), argv.join(" "));
  }
});

test("the environment entry is appended to those already there", () => {
  assert.deepEqual(gitio.noFsmonitorEnv({}), { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.fsmonitor", GIT_CONFIG_VALUE_0: "false" });
  assert.deepEqual(gitio.noFsmonitorEnv(existing), { ...existing, GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_1: "core.fsmonitor", GIT_CONFIG_VALUE_1: "false" });
  assert.deepEqual(gitio.noFsmonitorEnv({ GIT_CONFIG_COUNT: "x" }), { GIT_CONFIG_COUNT: "x" });
});

test("`braid gate` and the merge gate give the setting to the git they run", async () => {
  const command = (out: string) => `node "${join(scratch, "probe.mjs")}" "${join(scratch, out)}"`;
  const seen = (out: string) => JSON.parse(readFileSync(join(scratch, out), "utf8"));

  writeFileSync(join(repo, "BRAID.md"), `---\ngate: ${command("gate.json")}\nmerge-gate: ${command("merge.json")}\n---\n`);
  const r = spawnSync(process.execPath, [cli, "gate"], { cwd: repo, encoding: "utf8", env: { ...process.env, ...existing } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(seen("gate.json"), expected);

  Object.assign(process.env, existing);
  try {
    await mergegate.runMergeGate(repo, "main", 1, "abc");
  } finally {
    for (const key of Object.keys(existing)) {
      delete process.env[key];
    }
  }
  assert.deepEqual(seen("merge.json"), expected);
});
