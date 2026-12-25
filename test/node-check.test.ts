import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { load } from "./support/done-fixtures.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { satisfies, inWords }: any = await load("../../dist/node-check.js");
// Loaded first, it makes the check see an old Node.js.
const unsupported = `data:text/javascript,${encodeURIComponent('Object.defineProperty(process, "version", { value: "v22.19.0" })')}`;
const check = new URL("../dist/node-check.js", import.meta.url).href;
const range = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { engines: { node: string } }).engines.node;

test("package.json's engines range is one the start check reads", () => {
  assert.match(range, /^>=\d+\.\d+\.\d+ <\d+( \|\| >=\d+\.\d+\.\d+ <\d+)*$/);
});

// The same versions as test/pester/Install-Skills.Tests.ps1: the installer reads the range on its own.
test("the start check takes Node.js 24.22 up to 25 and 26.13 up to 27, and nothing else", () => {
  for (const version of ["v24.22.0", "v24.24.0", "v26.13.0", "v26.20.1", "v26.13.0-nightly"]) assert.ok(satisfies(version, range), version);
  for (const version of ["v18.20.0", "v22.14.0", "v24.21.0", "v25.0.0", "v26.12.9", "v27.0.0"]) assert.ok(!satisfies(version, range), version);
});

test("the line names each version line in words", () => {
  assert.equal(inWords(range), "24 (24.22.0 or newer) or 26 (26.13.0 or newer)");
  assert.equal(inWords(">=26.13.0 <28"), ">=26.13.0 <28");
});

test("the line for an unsupported Node.js names a version manager's pin as a possible reason", () => {
  const run = spawnSync(process.execPath, ["--import", unsupported, "-e", `await import(${JSON.stringify(check)})`], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^braid needs Node\.js .*this is v22\.19\.0\..* A version manager \(Volta, nvm, fnm\) may have picked the version this project pins\.\n$/);
});
