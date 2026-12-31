import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { git, repo, src, startCommand } from "./start-fixtures.ts";

// Scratch repositories with a submodule and one inside it, for the tests of `braid clean`. Local submodules need protocol.file.allow=always.

export const file = ["-c", "protocol.file.allow=always"];
export const who = ["-c", "user.email=t@example.com", "-c", "user.name=t"];
const merged = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "MERGED", headRefName: branch, mergedAt: "2026-11-14T00:00:00Z", statusCheckRollup: [] });

/** A bare remote at `<base>/<name>.git` with one commit (a file `<name>.txt`), and optionally a submodule. */
export function remote(base: string, name: string, sub?: { path: string; url: string }): string {
  const work = join(base, `${name}-work`);
  git(base, "init", "-q", "--bare", "-b", "main", `${name}.git`);
  git(base, "init", "-q", "-b", "main", work);
  git(work, "config", "user.email", "t@example.com");
  git(work, "config", "user.name", "t");
  writeFileSync(join(work, `${name}.txt`), name);
  if (sub !== undefined) {
    git(work, ...file, "submodule", "add", "-q", sub.url, sub.path);
  }
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", name);
  const url = pathToFileURL(join(base, `${name}.git`)).href;
  git(work, "push", "-q", url, "main");
  return url;
}

export const init = (dir: string) => git(dir, ...file, "submodule", "update", "-q", "--init", "--recursive");

/**
 * Braid 0001 whose braid branch has a submodule `lib` with a nested submodule `nested`; the main checkout has them initialised.
 * Strand A (merged on GitHub) and, with `other`, strand C (not merged) are started, their submodules initialised.
 */
export async function withSubmodules(other = false) {
  const r = repo();
  const base = dirname(r.root);
  const nested = remote(base, "nested");
  const lib = remote(base, "lib", { path: "nested", url: nested });
  git(r.root, "checkout", "-q", "braid/0001-alpha");
  git(r.root, ...file, "submodule", "add", "-q", lib, "lib");
  init(r.root);
  git(r.root, "commit", "-q", "-m", "add lib");
  git(r.root, "push", "-q", "origin", "braid/0001-alpha");
  git(r.root, "checkout", "-q", "main");
  for (const l of other ? ["A", "C"] : ["A"]) {
    await startCommand(r.root, [`0001/${l}`, "--force"], src(), r.env);
  }
  git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
  init(r.root);
  const a = join(r.wt, "proj", "0001-A");
  init(a);
  const c = join(r.wt, "proj", "0001-C");
  if (other) {
    init(c);
  }
  return { ...r, a, c, prs: [merged(5, "braid/0001/A-first")] };
}
