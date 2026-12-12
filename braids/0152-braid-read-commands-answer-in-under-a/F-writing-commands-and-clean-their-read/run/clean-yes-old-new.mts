// Runs `clean --yes` (and the dry run) of the build named by CLEAN_JS on the same scenarios and prints what it said and what is left (0152/F).
//   CLEAN_JS=<dist>/commands/clean.js node run/clean-yes-old-new.mts > out.json
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { git, repo, scratch, src, startCommand } from "../../../../test/support/start-fixtures.ts";

const { cleanCommand } = (await import(pathToFileURL(process.env["CLEAN_JS"] as string).href)) as { cleanCommand: (r: string, a: string[], s: object, e: Record<string, string>) => Promise<string> };
const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });
const norm = (s: string) => s.split(scratch).join("<S>").replaceAll("\\", "/").split(scratch.replaceAll("\\", "/")).join("<S>").replace(/\b[a-z]+-[a-z]+-[0-9a-z]{4}\b/g, "<handle>");

async function scenario(variant: string) {
  const r = repo();
  for (const l of ["A", "B", "C"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  const prs = [merged(5, "braid/0001/A-first"), merged(6, "braid/0001/B-second-one")];
  const wt = join(r.wt, "proj");
  if (variant === "unpushed-in-B") {
    git(join(wt, "0001-B"), "commit", "-q", "--allow-empty", "-m", "unpushed work");
  }
  if (variant === "dirty-A") {
    writeFileSync(join(wt, "0001-A", "scratch.txt"), "x");
  }
  if (variant === "plan-branch") {
    git(r.root, "branch", "plan/old-plan");
  }
  const dry = await cleanCommand(r.root, [], src(prs), r.env);
  const yes = await cleanCommand(r.root, ["--yes"], src(prs), r.env);
  const again = await cleanCommand(r.root, ["--yes"], src(prs), r.env);
  const branches = git(r.root, "branch", "--format=%(refname:short) %(objectname)").split("\n").sort();
  const trees = git(r.root, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ") || l.startsWith("branch ")).map(norm);
  return { variant, dry: norm(dry), yes: norm(yes), again: norm(again), branches: branches.map((b) => b.split(" ")[0]), trees, folders: ["0001-A", "0001-B", "0001-C"].map((f) => `${f}:${existsSync(join(wt, f))}`) };
}
const out = [];
for (const v of ["plain", "unpushed-in-B", "dirty-A", "plan-branch"]) {
  out.push(await scenario(v));
}
writeFileSync(process.argv[2] as string, JSON.stringify(out, null, 1));
process.exit(0);
