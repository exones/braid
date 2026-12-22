import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

interface GhResult {
  status: number | null;
  stdout: string;
  stderr: string;
}
type Runner = (root: string, args: readonly string[]) => GhResult;
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { resetGithubMemory, readGithub, setGithubClock } = (await load("../dist/board/github.js")) as {
  resetGithubMemory: () => void;
  setGithubClock: (now?: () => number) => void;
  readGithub: (root: string, run: Runner, ttlMs?: number) => { status: { state: string }; prs: Map<string, { state: string; number: number }> };
};

beforeEach(() => {
  resetGithubMemory();
  setGithubClock(() => 0);
});

// 0187/A, 8hr9: an open PR older than the 500 newest PRs is missing from `--state all --limit 500`, but the open list has it.
test("an open strand PR older than the 500 newest PRs is still found", () => {
  const strand = { number: 7, url: "u7", state: "OPEN", headRefName: "braid/0018/J-old", headRefOid: "abc", baseRefName: "braid/0018-x", statusCheckRollup: [] };
  const recent = Array.from({ length: 500 }, (_, i) => ({ number: 1000 - i, url: "u", state: "MERGED", headRefName: `feature/${i}`, headRefOid: "x", baseRefName: "main", mergedAt: "2026-12-01T00:00:00Z" }));
  const run: Runner = (_root, args) => {
    const state = args[args.indexOf("--state") + 1];
    return { status: 0, stderr: "", stdout: JSON.stringify(state === "open" ? [strand] : recent) };
  };
  const gh = readGithub("old-open-root", run);
  assert.equal(gh.status.state, "ok");
  assert.equal(gh.prs.get("0018/J")?.state, "open");
  assert.equal(gh.prs.get("0018/J")?.number, 7);
});
