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

test("a temp folder made with mkdtempSync under the temp dir is tracked for removal", () => {
  const root = mkdtempSync(join(tmpdir(), "braid-pin-"));
  made.push(root);
  assert.equal(existsSync(root), true);
});

test("every test file that makes temp dirs or runs git imports the pin", () => {
  const dir = new URL(".", import.meta.url);
  const missing = readdirSync(dir)
    .filter((f) => f.endsWith(".test.ts") && f !== "git-pin.test.ts")
    .filter((f) => {
      const text = readFileSync(new URL(f, dir), "utf8");
      return /mkdtemp|spawnSync\("git"|execFileSync\("git"/.test(text) && !text.includes("git-pin.ts");
    });
  assert.deepEqual(missing, []);
});
