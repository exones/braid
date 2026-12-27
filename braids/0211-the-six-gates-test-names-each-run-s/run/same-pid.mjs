// Runs test/gate.test.ts's SLEEPER twice with process.pid forced to one value and lists the records left.
// Usage, from the repository root: node braids/0211-*/run/same-pid.mjs <file holding gate.test.ts>
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const source = readFileSync(process.argv[2], "utf8");
const sleeper = /const SLEEPER = `([\s\S]*?)`;/.exec(source)[1];
const base = mkdtempSync(join(tmpdir(), "same-pid-"));
const project = join(base, "project");
mkdirSync(project);
writeFileSync(join(base, "open"), "");
writeFileSync(join(base, "sleeper.mjs"), sleeper);
writeFileSync(join(base, "pid.mjs"), 'Object.defineProperty(process, "pid", { value: 4242 });\n');
for (let i = 0; i < 2; i++) {
  execFileSync(process.execPath, ["--import", pathToFileURL(join(base, "pid.mjs")).href, "../sleeper.mjs"], { cwd: project });
}
const records = readdirSync(project);
console.log(`2 runs, ${records.length} record(s):`, records.join(" "));
rmSync(base, { recursive: true, force: true });
