import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import "./support/git-pin.ts";
import { pinnedGitSettings } from "./support/git-pin.ts";

const made: string[] = [];
after(() => {
  for (const dir of made) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test("git settings are pinned for a repo made in this process and the git it spawns", () => {
  const root = mkdtempSync(join(tmpdir(), "braid-pin-"));
  made.push(root);
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: root }).status, 0);
  for (const [key, value] of Object.entries(pinnedGitSettings)) {
    const r = spawnSync("git", ["config", "--get", key], { cwd: root, encoding: "utf8" });
    assert.equal(r.stdout.trim(), value, `${key}: ${r.stderr}`);
  }
});

test("a temp folder made with mkdtempSync under the temp dir is removed when its process ends, unless the runner's leak check is on", () => {
  // Its own temp dir, so the child's folders are the only ones in it.
  const temp = mkdtempSync(join(tmpdir(), "braid-pin-"));
  made.push(temp);
  const pin = new URL("./support/git-pin.ts", import.meta.url).href;
  const child = `await import(${JSON.stringify(pin)});
const { mkdtempSync } = await import("node:fs");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");
process.stdout.write(mkdtempSync(join(tmpdir(), "braid-pin-child-")));`;
  const folderOfChild = (leakCheck: string): string => {
    const env: Record<string, string | undefined> = { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp, BRAID_TEST_LEAK_CHECK: leakCheck };
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", child], { encoding: "utf8", env });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.startsWith(temp), r.stdout);
    return r.stdout;
  };
  assert.equal(existsSync(folderOfChild("")), false, "removed at exit");
  assert.equal(existsSync(folderOfChild("1")), true, "left for the runner to report");
});

test("every temp folder a test makes has the braid- prefix the runner's leak check counts", () => {
  const dir = new URL(".", import.meta.url);
  const files = [dir, new URL("./support/", dir)].flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".ts")).map((f) => new URL(f, d)));
  const other = files.flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/mkdtemp(?:Sync)?\(\s*(?:path\.)?join\(\s*(?:os\.)?tmpdir\(\)\s*,\s*(["'`])(.*?)\1/g)].filter((m) => !m[2]?.startsWith("braid-")).map((m) => `${file.pathname.split("/").pop()}: ${m[2]}`),
  );
  assert.deepEqual(other, []);
});

test("the home folder is a scratch folder here and in what a test spawns, and it is removed at exit, under the leak check too", () => {
  const under = (dir: string) => dir.startsWith(join(tmpdir(), "braid-home-"));
  assert.ok(under(homedir()), homedir());
  const print = 'process.stdout.write(require("node:os").homedir())';
  assert.equal(spawnSync(process.execPath, ["-e", print], { encoding: "utf8" }).stdout, homedir(), "a child has the same home");
  const pin = new URL("./support/git-pin.ts", import.meta.url).href;
  const child = `await import(${JSON.stringify(pin)}); process.stdout.write((await import("node:os")).homedir());`;
  for (const leakCheck of ["", "1"]) {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", child], { encoding: "utf8", env: { ...process.env, BRAID_TEST_LEAK_CHECK: leakCheck } });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(under(r.stdout) && r.stdout !== homedir(), r.stdout);
    assert.equal(existsSync(r.stdout), false, "removed at exit");
  }
});

test("BRAID_T3 of the shell reaches neither a test nor what it spawns", () => {
  const pin = new URL("./support/git-pin.ts", import.meta.url).href;
  const print = 'process.stdout.write(String(process.env["BRAID_T3"]))';
  const child = `await import(${JSON.stringify(pin)}); const { spawnSync } = await import("node:child_process");
${print}; process.stdout.write(" " + spawnSync(process.execPath, ["-e", ${JSON.stringify(print)}], { encoding: "utf8" }).stdout);`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", child], { encoding: "utf8", env: { ...process.env, BRAID_T3: "off" } });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "undefined undefined");
});

test("every test file imports the pin first", () => {
  // Every one, not only those that make temp dirs: what a test reaches through the board or the CLI can read ~/.braid.
  const dir = new URL(".", import.meta.url);
  const missing = readdirSync(dir)
    .filter((f) => f.endsWith(".test.ts") && f !== "git-pin.test.ts")
    // First, so the pin is in place before another module's top level makes a folder, runs git or reads the home folder.
    .filter((f) => !(/^import\b[^;]*;/m.exec(readFileSync(new URL(f, dir), "utf8"))?.[0] ?? "").includes("git-pin.ts"));
  assert.deepEqual(missing, []);
});
