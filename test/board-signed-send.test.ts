// 0097/E: a click's send to a thread goes over the sign-in when signed in; the `t3` command line stays for the rest.
import "./support/git-pin.ts";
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

test("signed in, the send of a click is one MCP call, and a working agent reads it within its turn", async () => {
  const f = fakes();
  const gate = noticeGate(f.run, { clicked: signedSend(() => f.client, f.run), flushAfterMs: 0 });
  assert.equal((await gate.direct("root", ["thread", "send", "t1", "Wake: done"])).status, 0);
  assert.deepEqual(f.sent, [["t3_thread_send", { threadId: "t1", message: "Wake: done", mode: "auto" }]]);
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

test("only a reply that says T3 didn't take the send goes on to the command line", async () => {
  const { mcpClient }: any = await load("../../dist/t3mcp/client.js");
  const sentBy = async (status: number, body: unknown) => {
    const f = fakes();
    const fetch = async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    const client = mcpClient("http://127.0.0.1:1/mcp", () => "made-up-token", { fetch });
    await signedSend(() => client, f.run)("root", ["thread", "send", "t1", "x"]);
    return f.cli.length;
  };
  const rpc = (result: unknown) => ({ jsonrpc: "2.0", id: 1, result });
  assert.equal(await sentBy(400, "bad request"), 1);
  assert.equal(await sentBy(200, { jsonrpc: "2.0", id: 1, error: { code: -32602, message: "no" } }), 1);
  assert.equal(await sentBy(200, rpc({ isError: true, structuredContent: { code: "thread_not_found", message: "no" } })), 1);
  // Taken or not: not known.
  assert.equal(await sentBy(200, "<html>"), 0);
  assert.equal(await sentBy(200, rpc({})), 0);
  assert.equal(await sentBy(502, "gateway"), 0);
});
