// 0104/B: a fast-lane item's sprinter is a subagent of the PM (`thread list` leaves it out), recorded with
// `braid launch <id> --role sprinter --child <thread> --thread <pm>`. The board shows it as the item's coordinator, running or idle,
// and its worker child under the item.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { readT3 }: any = await load("../../dist/board/t3.js");
const model: any = await load("../../dist/board/model.js");
const demo: any = await load("../../dist/board/demo.js");

const GH = { status: { state: "ok" }, prs: new Map() };
const base = demo.demoBraids().find((b: any) => b.number === "0007");
const lone = { ...base, brief: { ...base.brief, status: "In Progress", labels: ["kind:story", "tier:S", "sprinter"] }, strands: [] };
const ok = (data: unknown) => ({ status: 0, stdout: JSON.stringify(data), stderr: "" });
const NOW = "2026-12-03T10:00:00.000Z";

/** `thread list` names no subagent; `thread show` knows the recorded sprinter and worker. */
async function read(shown: Record<string, object>): Promise<any> {
  const agents = mkdtempSync(join(scratch, "agents-"));
  const run = (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return Promise.resolve(ok([]));
    }
    const thread = shown[args[2] as string];
    return Promise.resolve(thread === undefined ? { status: 1, stdout: "", stderr: "no such thread" } : ok({ thread }));
  };
  const reviews = [
    { id: "0007", thread: "sprinter-1", at: NOW, role: "sprinter", pm: "pm-1" },
    { id: "0007", thread: "worker-1", at: NOW, role: "worker" },
  ];
  return readT3(world().root, { run, agents, project: "/p", reviews });
}

test("a running subagent sprinter is the item's coordinator, its worker child is under the item, and neither is the other", async () => {
  const t3 = await read({
    "sprinter-1": { status: "running", relationshipToParent: "subagent", providerInstanceId: "claude_ok", model: "claude-opus-5-5", link: "t3://sprinter-1" },
    "worker-1": { status: "running", relationshipToParent: "subagent", providerInstanceId: "claude_ok", link: "t3://worker-1" },
  });
  assert.equal(t3.coordinators.get("0007")?.id, "sprinter-1");
  assert.equal(t3.coordinators.get("0007")?.link, "t3://sprinter-1");
  assert.deepEqual((t3.threads.get("0007") ?? []).map((t: any) => [t.id, t.role]), [["worker-1", "worker"]], "the coordinator is no agent of the item");
  const card = model.toCard(lone, GH, t3);
  assert.equal(card.coordinator?.link, "t3://sprinter-1");
  assert.equal(card.running, true);
  assert.equal(card.start.reason, "a coordinator for this braid is running");
});

test("an idle sprinter is the item's idle coordinator; an archived one, or one T3 doesn't know, is none", async () => {
  const idle = await read({ "sprinter-1": { status: "completed", relationshipToParent: "subagent", link: "t3://sprinter-1" }, "worker-1": { status: "completed" } });
  assert.equal(idle.coordinators.has("0007"), false);
  assert.equal(idle.idleCoordinators.get("0007")?.id, "sprinter-1");
  assert.equal(model.toCard(lone, GH, idle).coordinator?.link, "t3://sprinter-1");
  assert.equal((await read({ "sprinter-1": { status: "archived" } })).idleCoordinators.has("0007"), false);
  assert.equal((await read({})).idleCoordinators.has("0007"), false);
});
