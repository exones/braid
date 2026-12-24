import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

test("a braid command prints no 'SQLite is an experimental feature' warning", () => {
  const r = spawnSync(process.execPath, [cli, "--help"], { encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stderr, /ExperimentalWarning|SQLite/i);
});

test("another warning still prints, the SQLite one doesn't", () => {
  const code = `await import(${JSON.stringify(new URL("../dist/cli.js", import.meta.url).href)}); process.emitWarning("other thing"); process.emitWarning("SQLite is an experimental feature and might change at any time", "ExperimentalWarning");`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code, "--", "--version"], { encoding: "utf8" });
  assert.match(r.stderr, /other thing/);
  assert.doesNotMatch(r.stderr, /SQLite/);
});
