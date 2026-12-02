import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// `braid times`: the spans from an item's recorded start to its PR and merge, read from the lifecycle record and one `gh pr list`.
const scratch = mkdtempSync(join(tmpdir(), "braid-times-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { timesCommand, span } = (await load("../dist/commands/times.js")) as {
  timesCommand: (root: string, args: string[], opts: object) => string;
  span: (from: string | null, to: string | null) => string;
};

type Life = { id: string; events: object[] };
const life = (id: string, started: string, accepted?: string): [string, Life] => [id, { id, events: [{ kind: "started", at: started, thread: null, branch: "b" }, ...(accepted === undefined ? [] : [{ kind: "accepted", at: accepted, head: "abc", review: "", thread: null }])] }];
const lifecycle = new Map<string, Life>([life("0094", "2026-12-01T10:00:00Z", "2026-12-01T12:50:00Z"), life("0095/A", "2026-12-01T09:00:00Z"), life("0096", "2026-12-02T08:00:00Z"), ["0097", { id: "0097", events: [] }]]);
const prs = [
  { number: 440, headRefName: "braid/0094-fast-fix", createdAt: "2026-12-01T10:12:00Z", mergedAt: "2026-12-01T13:05:00Z" },
  { number: 438, headRefName: "braid/0094-fast-fix", createdAt: "2026-12-01T09:00:00Z", mergedAt: null },
  { number: 441, headRefName: "braid/0095/A-step", createdAt: "2026-12-01T11:30:00Z", mergedAt: null },
  { number: 7, headRefName: "feature/x", createdAt: "2026-12-01T11:30:00Z", mergedAt: null },
];
const gh = (calls: string[][]) => (_root: string, args: readonly string[]) => (calls.push([...args]), { status: 0, stdout: JSON.stringify(prs), stderr: "" });

test("each started item: start, PR opened, accepted and merged as spans from the start, oldest start first, with the medians", () => {
  const calls: string[][] = [];
  const out = timesCommand(scratch, [], { gh: gh(calls), lifecycle });
  assert.equal(
    out,
    [
      "0095/A  started 2026-12-01 09:00 UTC · PR #441 opened +2h30m · not merged",
      "0094    started 2026-12-01 10:00 UTC · PR #440 opened +12m · accepted +2h50m · merged +3h05m",
      "0096    started 2026-12-02 08:00 UTC · no PR · not merged",
      "median: start to PR 1h21m (2), PR to merge 2h53m (1), start to merge 3h05m (1)",
      "",
    ].join("\n"),
  );
  assert.deepEqual(calls, [["pr", "list", "--state", "all", "--limit", "1000", "--json", "number,headRefName,createdAt,mergedAt"]]);
});

test("a braid number keeps that braid and its strands; none started says so; a bad argument is refused", () => {
  assert.match(timesCommand(scratch, ["95"], { gh: gh([]), lifecycle }), /^0095\/A /);
  assert.match(timesCommand(scratch, ["0097"], { gh: gh([]), lifecycle }), /no item of braid 0097 has a recorded start/);
  assert.throws(() => timesCommand(scratch, ["0094/A"], { gh: gh([]), lifecycle }), /usage: braid times/);
  assert.equal(span("2026-12-01T00:00:00Z", "2026-12-04T05:00:00Z"), "3d5h");
  assert.equal(span("2026-12-01T00:00:00Z", null), "-");
});
