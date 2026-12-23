// Temporary, never merged: 0190/L's live check in CI, part 1 of 4 (5 runs each).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("probe: live check, part 1", () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ["braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/L-the-last-word-after-a-release-matches/run/live-check.mjs", "5"], { encoding: "utf8", env });
  for (const line of (r.stdout + r.stderr).split("\n").filter((l) => /^(run \d|\d+ runs)|Error/.test(l))) {
    console.log("LIVE part 1 " + line);
  }
  assert.equal(r.status, 0);
});
