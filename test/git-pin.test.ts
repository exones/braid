import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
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

test("every test file that makes temp dirs or runs git imports the pin first", () => {
  const dir = new URL(".", import.meta.url);
  const missing = readdirSync(dir)
    .filter((f) => f.endsWith(".test.ts") && f !== "git-pin.test.ts")
    .filter((f) => {
      const text = readFileSync(new URL(f, dir), "utf8");
      // First, so the pin is in place before another module's top level makes a folder or runs git.
      const first = /^import\b[^;]*;/m.exec(text)?.[0] ?? "";
      return /mkdtemp|(?:spawn|spawnSync|exec|execSync|execFile|execFileSync)\(\s*["'`]git\b/.test(text) && !first.includes("git-pin.ts");
    });
  assert.deepEqual(missing, []);
});
