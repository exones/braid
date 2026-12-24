// 0097/E: a click's send to a thread goes over the sign-in when signed in; the `t3` command line stays for the rest.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { signedSend }: any = await load("../../dist/board/signed-send.js");
const { noticeGate }: any = await load("../../dist/board/notices.js");
const { McpError }: any = await load("../../dist/t3mcp/client.js");

const fakes = (fail?: unknown) => {
  const sent: unknown[] = [];
  const cli: unknown[] = [];
  const client = {
    callTool: async (name: string, args: unknown) => {
      sent.push([name, args]);
      if (fail !== undefined) {
        throw fail;
      }
      return {};
    },
  };
  const run = async (_root: string, args: unknown) => (cli.push(args), { status: 0, stdout: "", stderr: "" });
  return { sent, cli, client, run };
};

test("signed in, the send of a click is one MCP call, queued as the command line queues it", async () => {
  const f = fakes();
  const gate = noticeGate(f.run, { clicked: signedSend(() => f.client, f.run), flushAfterMs: 0 });
  assert.equal((await gate.direct("root", ["thread", "send", "t1", "Wake: done"])).status, 0);
  assert.deepEqual(f.sent, [["t3_thread_send", { threadId: "t1", message: "Wake: done", mode: "queue" }]]);
  assert.deepEqual(f.cli, []);
});

test("signed out, and when T3 refuses the call, the command line sends", async () => {
  const out = fakes();
  await signedSend(() => null, out.run)("root", ["thread", "send", "t1", "x"]);
  assert.equal(out.cli.length, 1);
  const refused = fakes(new McpError("unauthorized", "no"));
  await signedSend(() => refused.client, refused.run)("root", ["thread", "send", "t1", "x"]);
  assert.equal(refused.cli.length, 1);
});

test("a call with no answer isn't sent a second time", async () => {
  const f = fakes(new McpError("unreachable", "timed out"));
  const result = await signedSend(() => f.client, f.run)("root", ["thread", "send", "t1", "x"]);
  assert.equal(result.status, 1);
  assert.deepEqual(f.cli, []);
});
