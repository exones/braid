// 0097/E: right after a board start, a recorded child that is `completed` with background work, or blocked on a thread wait, counts as
// running (0097/J's report): the signed-in read's first pass looks at the subagents no live list names.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startT3Mock, MOCK_TOKEN, type MockThread } from "./fixtures/t3-mcp-mock.ts";
import { load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { boardT3 }: any = await load("../../dist/board/t3-mcp.js");
const { mcpClient }: any = await load("../../dist/t3mcp/client.js");
const { recordReview }: any = await load("../../dist/braids/reviews.js");

const mock = await startT3Mock();
after(() => mock.close());

const child = (threadId: string, more: Record<string, unknown>): MockThread => ({ threadId, projectId: "p1", title: "💻 proj 0002 worker: x", status: "completed", updatedAt: "2026-12-23T10:00:00.000Z", settled: false, relationshipToParent: "subagent", blockedOnThreadWait: false, pendingBackgroundTasks: [], detail: { worktreePath: null, branch: null, parentThreadId: "the-coordinator" }, ...more });

for (const [name, more] of [
  ["with a background task pending", { pendingBackgroundTasks: [{ taskId: "t", kind: "command", description: "npm run verify" }] }],
  ["blocked on a thread wait", { blockedOnThreadWait: true }],
] as const) {
  test(`the first signed-in read after a start counts a completed child ${name} as running`, async () => {
    const w = world();
    recordReview(w.root, "0002", "kid", undefined, null, "worker");
    mock.switches.world = { projects: [{ id: "p1", title: "proj", workspaceRoot: w.root }], threads: [child("kid", more)] };
    const client = mcpClient(mock.url, () => MOCK_TOKEN, { timeoutMs: 15_000 });
    const project = boardT3({ client: () => client }).project(w.root);
    const read = await project.read(async () => assert.fail("read by the command line"));
    assert.deepEqual([...(read.threads.get("0002") ?? [])].map((t: any) => t.id), ["kid"]);
  });
}
