// Makes the work folder `load.mjs` reads, in three steps (each replaces what it makes):
//   node setup.mjs <work folder> data                              the projects' data: prepare.mjs into `template`, then a pristine copy, `saved`
//   node setup.mjs <work folder> gates <repository> <commit>       `g1`..`g3`: checkouts of one commit with their own node_modules, for the three gates
//   node setup.mjs <work folder> side <A|B> <checkout>             one side: builds that checkout and takes its `dist`, with the commit in `build.json`
// The data is prepared as `template` because its paths are absolute: prepared straight into `saved`, the board would change `saved` itself.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [given, step, ...rest] = process.argv.slice(2);
const work = resolve(given);
const here = dirname(fileURLToPath(import.meta.url));
const run = (file, args, cwd) => {
  const r = spawnSync(file, args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "inherit"] });
  if (r.status !== 0) {
    throw new Error(`${file} ${args.join(" ")}: exit ${r.status}`);
  }
  return r.stdout.trim();
};
const gone = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
mkdirSync(work, { recursive: true });
if (step === "data") {
  run(process.execPath, [join(here, "prepare.mjs"), join(work, "template")]);
  gone(join(work, "saved"));
  cpSync(join(work, "template"), join(work, "saved"), { recursive: true });
} else if (step === "gates") {
  const [repository, commit] = rest;
  for (const n of [1, 2, 3]) {
    const g = join(work, `g${n}`);
    gone(g);
    run("git", ["clone", "-q", "--shared", "--no-checkout", repository, g]);
    run("git", ["checkout", "-q", "--detach", commit], g);
    cpSync(join(repository, "node_modules"), join(g, "node_modules"), { recursive: true });
  }
} else if (step === "side") {
  const [side, checkout] = rest;
  // Built here, from nothing: a `dist` that was there could be of another commit than HEAD.
  gone(join(checkout, "dist"));
  const built = spawnSync("npm run build", { cwd: checkout, shell: true, windowsHide: true, stdio: ["ignore", "ignore", "inherit"] });
  if (built.status !== 0) {
    throw new Error(`npm run build: exit ${built.status}`);
  }
  const changed = run("git", ["status", "--porcelain", "--", "src", "web", "package.json", "package-lock.json", "tsconfig.json", "tsconfig.build.json"], checkout);
  const to = join(work, side);
  const modules = join(to, "node_modules");
  // The link goes first and alone: what it points to is the checkout's own.
  if (existsSync(modules) && lstatSync(modules).isSymbolicLink()) {
    rmdirSync(modules);
  }
  gone(to);
  mkdirSync(to, { recursive: true });
  cpSync(join(checkout, "dist"), join(to, "dist"), { recursive: true });
  cpSync(join(checkout, "package.json"), join(to, "package.json"));
  symlinkSync(join(resolve(checkout), "node_modules"), modules, "junction");
  writeFileSync(join(to, "build.json"), JSON.stringify({ commit: run("git", ["rev-parse", "HEAD"], checkout), uncommitted: changed !== "" }));
} else {
  throw new Error("node setup.mjs <work folder> data | gates <repository> <commit> | side <A|B> <checkout>");
}
console.log(`${step}: done`);
