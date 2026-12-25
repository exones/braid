// 0097/E: `braid backlog` of a held braid reads T3 over the sign-in, as the other commands do (leftover z7y0).
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { backlogAny }: any = await load("../../dist/board/held-moves.js");
const { holdBraid }: any = await load("../../dist/braids/holds.js");

test("with no runner given, the backlog command's T3 read is the signed-in one", async () => {
  const w = world();
  mkdirSync(join(w.root, "braids", "0003-later"), { recursive: true });
  writeFileSync(join(w.root, "braids", "0003-later", "brief.md"), `---\nid: '0003'\ntitle: "Later"\nstatus: Planned\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "a planned braid");
  holdBraid(w.root, "0003", { words: "pause", who: "user", waitsFor: null, thread: "", at: new Date("2026-12-20T10:00:00.000Z") });
  const tools: string[] = [];
  const client = {
    call: async () => ({}),
    callTool: async (tool: string) => {
      tools.push(tool);
      return tool === "t3_project_list" ? { projects: [] } : { threads: [] };
    },
  };
  await backlogAny(w.root, ["0003"], { gh: w.opts.gh, signIn: async () => client }).catch(() => undefined);
  assert.ok(tools.includes("t3_project_list"), "T3 was asked over the sign-in");
});
