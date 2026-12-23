// Tries to break how `braid gate -- <command>` hands arguments on under Windows: every printable ASCII character but " and %,
// alone and in pairs, through node and through a batch file that forwards %*, compared with what was sent.
// Usage, after `npm run build`: node try-arguments.mjs <path of dist/commands/gate.js> [alone]; `alone` tries only the single characters. It works in a temporary folder and home.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { gateCommand } = await import(pathToFileURL(resolve(process.argv[2])).href);
const base = mkdtempSync(join(tmpdir(), "try-arguments-"));
const [home, work, tools] = ["home", "work", "tools"].map((d) => join(base, d));
for (const d of [home, work, tools]) mkdirSync(d);
const got = join(base, "got.json");
process.env.TRY_GOT = got;
writeFileSync(join(tools, "echo.mjs"), `import { writeFileSync } from "node:fs"; writeFileSync(process.env.TRY_GOT, JSON.stringify(process.argv.slice(2)));`);
writeFileSync(join(tools, "forward.cmd"), '@node "%~dp0echo.mjs" %*\r\n');
const ways = { node: ["node", join(tools, "echo.mjs")], "forward.cmd": [join(tools, "forward.cmd")] };

const all = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).filter((c) => c !== '"' && c !== "%");
const special = [...all].filter((c) => /[^A-Za-z0-9]/.test(c));
const runs = [];
for (const c of all) runs.push(["alone", [c]]);
// Each pair of special characters in a command of its own: as two arguments, and as one between letters.
for (const a of special) for (const b of special) runs.push(["special pair, own command", [a, b, `x${a}${b}y`]]);
// Every pair, many to a command (cmd.exe takes 8191 characters).
let line = [];
let length = 0;
for (const a of all) for (const b of all) {
  line.push(a, b, a + b);
  length += 30;
  if (length > 6500) { runs.push(["all pairs, packed", line]); line = []; length = 0; }
}
runs.push(["all pairs, packed", line]);
if (process.argv[3] === "alone") runs.length = all.length;

const count = {};
let bad = 0;
for (const [way, program] of Object.entries(ways)) for (const [kind, args] of runs) {
  rmSync(got, { force: true });
  const code = await gateCommand(work, ["--", ...program, ...args], home);
  let arrived = "nothing";
  try { arrived = readFileSync(got, "utf8"); } catch {}
  const same = code === 0 && arrived === JSON.stringify(args);
  const key = `${way}: ${kind}`;
  count[key] ??= { commands: 0, arguments: 0, changed: 0 };
  count[key].commands++;
  count[key].arguments += args.length;
  if (!same) { count[key].changed++; if (bad++ < 20) console.log("CHANGED", way, kind, "exit", code, JSON.stringify(args).slice(0, 200), "->", arrived.slice(0, 200)); }
}
console.table(count);
console.log(`characters ${all.length}, pairs ${all.length ** 2}, special ${special.length}; files left in the work folder: ${readdirSync(work).length}; changed: ${bad}`);
rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
process.exitCode = bad === 0 ? 0 : 1;