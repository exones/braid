// Builds the data both sides of the load run read: `node prepare.mjs <out folder>`. Per listed project (`~/.braid/projects.json`) a
// repository with the real one's refs at one moment (the objects are borrowed read-only through `alternates`, so nothing large is
// copied), a checkout of what a board reads, a copy of `.braid/`, and a local bare `origin` that takes the pushes. Plus a home folder
// with the project list and a copy of the trace database. The real repositories are only read. Nothing here names a project.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const out = process.argv[2];
const real = join(homedir(), ".braid");
const run = (cwd, args, input) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 28, windowsHide: true, ...(input === undefined ? {} : { input }) });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(" ").slice(0, 80)}: ${r.stderr.slice(0, 300)}`);
  }
  return r.stdout;
};
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "home", ".braid"), { recursive: true });
const projects = JSON.parse(readFileSync(join(real, "projects.json"), "utf8")).projects;
const map = [];
for (const p of projects) {
  const root = join(out, "code", p.path.split(/[\\/]/).at(-1));
  const bare = join(out, "origins", `${p.name}.git`);
  const refs = run(p.path, ["for-each-ref", "--format=%(objectname) %(refname) %(symref)"]).split("\n").map((l) => l.split(" ")).filter((r) => r.length >= 2 && (r[2] ?? "") === "" && /^refs\/(heads|remotes\/origin)\//.test(r[1]));
  const head = run(p.path, ["rev-parse", "HEAD"]).trim();
  const branch = run(p.path, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  mkdirSync(bare, { recursive: true });
  mkdirSync(root, { recursive: true });
  run(bare, ["init", "-q", "--bare"]);
  run(root, ["init", "-q"]);
  for (const dir of [bare, join(root, ".git")]) {
    writeFileSync(join(dir, "objects", "info", "alternates"), `${join(p.path, ".git", "objects").replaceAll("\\", "/")}\n`);
    if (existsSync(join(p.path, ".git", "shallow"))) {
      cpSync(join(p.path, ".git", "shallow"), join(dir, "shallow"));
    }
  }
  const make = (list) => list.map(([sha, ref]) => `create ${ref} ${sha}\n`).join("");
  run(bare, ["update-ref", "--stdin"], make(refs.filter((r) => r[1].startsWith("refs/remotes/origin/")).map(([sha, ref]) => [sha, ref.replace("refs/remotes/origin/", "refs/heads/")])));
  run(root, ["update-ref", "--stdin"], make(refs));
  run(bare, ["pack-refs", "--all"]);
  run(root, ["pack-refs", "--all"]);
  run(root, ["remote", "add", "origin", bare]);
  for (const [k, v] of [["user.name", "probe"], ["user.email", "probe@example.invalid"], ["gc.auto", "0"], ["maintenance.auto", "false"], ["core.hooksPath", "no-hooks"], ["core.sparseCheckout", "true"]]) {
    run(root, ["config", k, v]);
  }
  mkdirSync(join(root, ".git", "info"), { recursive: true });
  writeFileSync(join(root, ".git", "info", "sparse-checkout"), "/braids/\n/BRAID.md\n/AGENTS.md\n/CLAUDE.md\n/autonomy/\n/docs/\n");
  if (branch === "HEAD") {
    run(root, ["update-ref", "--no-deref", "HEAD", head]);
  } else {
    run(root, ["symbolic-ref", "HEAD", `refs/heads/${branch}`]);
  }
  run(root, ["read-tree", "-mu", "HEAD"]);
  if (existsSync(join(p.path, ".braid"))) {
    // A lock another process holds now would block the copy's writes.
    cpSync(join(p.path, ".braid"), join(root, ".braid"), { recursive: true, filter: (f) => !/\.lock$|\.tmp$/.test(f) });
  }
  map.push({ name: p.name, real: p.path, copy: root, refs: refs.length });
  console.log(`project ${map.length}: ${refs.length} refs copied`);
}
writeFileSync(join(out, "home", ".braid", "projects.json"), JSON.stringify({ version: 1, projects: map.map((m) => ({ name: m.name, path: m.copy })) }, null, 2));
writeFileSync(join(out, "map.json"), JSON.stringify(map, null, 2));
const trace = JSON.parse(readFileSync(join(real, "trace.json"), "utf8"));
const db = new DatabaseSync(trace.path, { readOnly: true });
db.exec(`VACUUM INTO '${join(out, "home", ".braid", "trace.sqlite").replaceAll("'", "''")}'`);
db.close();
// The real database is of a newer schema (2) than both builds read (1); it only adds a table (pace_decisions) neither knows. The copy says 1.
const copy = new DatabaseSync(join(out, "home", ".braid", "trace.sqlite"));
copy.exec("UPDATE meta SET value = '1' WHERE key = 'schema_version'");
copy.close();
writeFileSync(join(out, "home", ".braid", "trace.json"), JSON.stringify({ ...trace, path: join(out, "home", ".braid", "trace.sqlite") }));
