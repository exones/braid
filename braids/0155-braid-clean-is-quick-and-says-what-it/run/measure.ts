// Timing of braid clean on a synthetic large project: node --test is not used; run after `npm run build`:
//   node braids/0155-braid-clean-is-quick-and-says-what-it/run/measure.ts [files] [dummies]
// braid 0001 has strands A, B (merged) with a submodule `data` of <files> small files initialised in each worktree, plus <dummies> worktrees no record ties to an item.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { cleanCommand, git, repo, src, startCommand } from "../../../test/support/start-fixtures.ts";

const files = Number(process.argv[2] ?? 20000);
const dummies = Number(process.argv[3] ?? 60);
const file = ["-c", "protocol.file.allow=always"];
const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const r = repo(true);
const base = dirname(r.root);
const work = join(base, "data-work");
git(base, "init", "-q", "--bare", "-b", "main", "data.git");
git(base, "init", "-q", "-b", "main", work);
for (let i = 0; i < files; i++) {
  const d = join(work, `d${i % 200}`);
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `f${i}.txt`), `file ${i}\n`);
}
git(work, ...who, "add", "-A");
git(work, ...who, "commit", "-q", "-m", "data");
const url = pathToFileURL(join(base, "data.git")).href;
git(work, "push", "-q", url, "main");
git(r.root, "checkout", "-q", "braid/0001-alpha");
git(r.root, ...file, "submodule", "add", "-q", url, "data");
git(r.root, ...who, "commit", "-q", "-m", "add data");
git(r.root, "push", "-q", "origin", "braid/0001-alpha");
git(r.root, "checkout", "-q", "main");
for (const l of ["A", "B"]) {
  await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
}
git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
for (const l of ["A", "B"]) {
  git(join(r.wt, "proj", `0001-${l}`), ...file, "submodule", "update", "-q", "--init");
}
for (let i = 0; i < dummies; i++) {
  git(r.root, "worktree", "add", "-q", "-b", `scratch/${i}`, join(r.wt, "proj", `x-${i}`), "HEAD");
}
const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });
const prs = [merged(5, "braid/0001/A-first"), merged(6, "braid/0001/B-second-one")];
const time = async (label: string, args: string[]) => {
  const t = performance.now();
  const out = await cleanCommand(r.root, args, { ...src(prs), progress: () => undefined }, r.env);
  console.log(`${label}: ${((performance.now() - t) / 1000).toFixed(1)} s (${out.trim().split("\n").length} lines)`);
};
console.log(`fixture: ${files} files in the submodule, 2 merged items with it, ${dummies} unrelated worktrees`);
await time("dry run, whole project", []);
await time("dry run, braid clean 0001/A", ["0001/A"]);
await time("dry run, whole project, --sizes", ["--sizes"]);
await time("--yes, braid clean 0001/A", ["0001/A", "--yes"]);
await time("--yes, whole project", ["--yes"]);
