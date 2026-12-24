import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { threadShort }: any = await load("../../dist/braids/logs.js");

// 0187/C (01r8): two delegated task ids must not share a log file name.

const UUID = "5d80964a-aaaa-4bbb-8ccc-333333333333";

test("a full UUID tail keeps its first 8 characters; no thread is `user`; a short tail is refused", () => {
  assert.equal(threadShort(`mcp:launch:${UUID}`), "5d80964a");
  assert.equal(threadShort(UUID), "5d80964a");
  assert.equal(threadShort(`thread:delegated-task:command%3Amcp%3Ax%3Adelegate-task%3A${UUID}`), "5d80964a");
  assert.equal(threadShort("mcp:task:short"), null);
  assert.equal(threadShort(undefined), "user");
});

test("every other id gets a hash of the whole id, so a shared start or a shared tail makes no shared log name", () => {
  const distinct = (x: string, y: string): void => {
    const [a, b] = [threadShort(x), threadShort(y)];
    assert.match(a ?? "", /^[0-9a-f]{8}$/);
    assert.match(b ?? "", /^[0-9a-f]{8}$/);
    assert.notEqual(a, b, `${x} and ${y}`);
    assert.equal(threadShort(x), a, "the same id keeps its name");
  };
  distinct("mcp:task:20261222-a", "mcp:task:20261222-b");
  distinct("20261222-a", "20261222-b");
  distinct("mcp:task:aaaaaaaa:reviewer", "mcp:task:bbbbbbbb:reviewer");
  distinct("mcp:task:command3", "mcp:task:command31");
  distinct("5d80964a-aaaa-bbbb", "5d80964a-aaaa-cccc");
});
