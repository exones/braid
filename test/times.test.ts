import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// `braid times`: launch, handover, PR and merge times from the lifecycle record, the requests and one faked `gh pr list`.
const scratch = mkdtempSync(join(tmpdir(), "braid-times-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { timesCommand, span } = (await load("../dist/commands/times.js")) as {
  timesCommand: (root: string, args: string[], opts: object) => string;
  span: (from: string | null, to: string | null) => string;
};

const life = (id: string, started: string): [string, { id: string; events: object[] }] => [id, { id, events: [{ kind: "started", at: started, thread: null, branch: "b" }] }];
const lifecycle = new Map([life("0094", "2026-12-01T10:00:00Z"), life("0095", "2026-12-01T08:00:00Z"), life("0095/A", "2026-12-01T09:00:00Z"), life("0095/B", "2026-12-01T12:00:00Z")]);
const requests = [
  { id: "0094", at: "2026-12-01T10:20:00Z", pr: 440 },
  { id: "0094", at: "2026-12-01T11:00:00Z", pr: 440 },
  { id: "0094", at: "2026-12-01T10:05:00Z" },
];
const prs = [
  { number: 438, headRefName: "braid/0094-fast-fix", createdAt: "2026-12-01T09:00:00Z", mergedAt: null },
  { number: 440, headRefName: "braid/0094-fast-fix", createdAt: "2026-12-01T10:12:00Z", mergedAt: "2026-12-01T13:05:00Z" },
  { number: 441, headRefName: "braid/0095/A-step", createdAt: "2026-12-01T11:30:00Z", mergedAt: "2026-12-01T12:00:00Z" },
  { number: 442, headRefName: "braid/0095/B-step", createdAt: "2026-12-01T13:30:00Z", mergedAt: null },
  { number: 443, headRefName: "braid/0096/C-by-hand", createdAt: "2026-12-03T08:00:00Z", mergedAt: null },
  { number: 7, headRefName: "feature/x", createdAt: "2026-12-01T11:30:00Z", mergedAt: null },
];
const gh = (calls: string[][] = []) => (_root: string, args: readonly string[]) => (calls.push([...args]), { status: 0, stdout: JSON.stringify(prs), stderr: "" });
const run = (args: string[], calls?: string[][]) => timesCommand(scratch, args, { gh: gh(calls), lifecycle, requests });

test("a full item: launch, PR, the first handover and the merge as spans (the merged PR, not the older closed one)", () => {
  const calls: string[][] = [];
  assert.equal(run(["94"], calls).split("\n")[0], "0094    launched 2026-12-01 10:00 UTC · PR #440 opened +12m · handover +20m · merged +3h05m (PR to merge 2h53m)");
  assert.deepEqual(calls, [["pr", "list", "--state", "all", "--limit", "1000", "--json", "number,headRefName,createdAt,mergedAt"]]);
});

test("an item never launched through braid: the missing times are named and the spans start at the PR", () => {
  const out = run(["0096/C"]);
  assert.equal(out, "0096/C  launched: no record (not started with braid start or launch) · PR #443 opened 2026-12-03 08:00 UTC · handover: no record · merged: not yet\n");
});

test("an open PR: not merged yet; an item with a launch but no PR says so", () => {
  const lines = run(["0095"]).split("\n");
  assert.equal(lines[2], "  0095/B  launched 2026-12-01 12:00 UTC · PR #442 opened +1h30m · handover: no record · merged: not yet");
  assert.match(timesCommand(scratch, ["0095/B"], { gh: () => ({ status: 0, stdout: "[]", stderr: "" }), lifecycle, requests }), /PR: none found · handover: no record · merged: no PR/);
});

test("a braid with its strands and a total from the first start to the last merge, so far while one is open", () => {
  assert.deepEqual(run(["0095"]).split("\n"), [
    "0095    launched 2026-12-01 08:00 UTC · PR: none found · handover: no record · merged: no PR",
    "  0095/A  launched 2026-12-01 09:00 UTC · PR #441 opened +2h30m · handover: no record · merged +3h00m (PR to merge 30m)",
    "  0095/B  launched 2026-12-01 12:00 UTC · PR #442 opened +1h30m · handover: no record · merged: not yet",
    "total   1 of 3 merged · first start 2026-12-01 08:00 UTC · last merge 2026-12-01 12:00 UTC · 4h00m so far",
    "",
  ]);
});

test("--since keeps items by their first time; nothing found, a bad date and a bad id are said", () => {
  const out = run(["--since", "2026-12-02"]);
  assert.equal(out.split("\n").length, 2);
  assert.match(out, /^0096\/C /);
  assert.match(run(["--since", "2026-12-04"]), /^no item since 2026-12-04 has a launch record/);
  assert.throws(() => run(["--since", "yesterday"]), /--since needs a date/);
  assert.throws(() => run(["x"]), /not a braid or strand id/);
  assert.equal(span("2026-12-01T00:00:00Z", "2026-12-04T05:00:00Z"), "3d5h");
  assert.equal(span("2026-12-01T00:00:00Z", null), "-");
});
