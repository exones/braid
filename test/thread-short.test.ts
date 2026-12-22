import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { threadShort }: any = await load("../../dist/braids/logs.js");

// 0187/C (01r8): two delegated task ids must not share a log file name.

test("a UUID thread keeps its first 8 characters; client request ids that share a prefix get distinct names", () => {
  assert.equal(threadShort("mcp:launch:5d80964a-aaaa-4bbb-8ccc-333333333333"), "5d80964a");
  assert.equal(threadShort("5d80964a-aaaa-4bbb-8ccc-333333333333"), "5d80964a");
  const a = threadShort("mcp:task:command3");
  const b = threadShort("mcp:task:command31");
  assert.equal(a, "command3", "an 8-character tail keeps the name it always had");
  assert.match(b ?? "", /^[0-9a-f]{8}$/);
  assert.notEqual(a, b);
  assert.equal(threadShort("mcp:task:command3"), a, "the same id keeps its name");
  assert.equal(threadShort("mcp:task:short"), null);
  assert.equal(threadShort(undefined), "user");
});
