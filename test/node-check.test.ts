import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { load } from "./support/done-fixtures.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { satisfies }: any = await load("../../dist/node-check.js");
const range = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { engines: { node: string } }).engines.node;

test("package.json's engines range is one the start check reads", () => {
  assert.match(range, /^>=\d+\.\d+\.\d+ <\d+$/);
});

test("the start check takes Node.js 26.13 up to 27 and nothing else", () => {
  for (const version of ["v26.13.0", "v26.20.1", "v26.13.0-nightly"]) assert.ok(satisfies(version, range), version);
  for (const version of ["v18.20.0", "v22.14.0", "v24.0.0", "v26.12.9", "v27.0.0"]) assert.ok(!satisfies(version, range), version);
});
