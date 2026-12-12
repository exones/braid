// Checks that two builds of braid print the same thing (0152/A): every read command of scripts/braid-commands.mjs is run
// with the old and the new build on the same repository state, and standard output, standard error and the exit code are
// compared per command.
//
//   node scripts/compare-braid-output.mjs (--repo <path> | --fixture [--scale 1] [--seed 1]) --old <cli.js> --new <cli.js>
//        [--commands list,view] [--braid 0150] [--pr 456] [--timeout 900] [--isolate-home] [--no-read-twice] [--show 3]
//
// Exit code 0 when every command is identical, 1 when one differs (the first differing lines are printed), 3 when one can't
// be decided: it printed nothing on both sides, or the old build's two reads differ (the state moved under the check).
// Parts that legitimately differ between two runs are replaced by a named placeholder first, by the rules in
// scripts/braid-commands.mjs (NORMALISE_RULES); the rules that changed something are listed at the end, and a line is never dropped.
import { mkdtempSync, mkdirSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { commandsFor, EDGE_COMMANDS, NORMALISE_RULES } from "./braid-commands.mjs";
import { makeFixture } from "./make-braid-fixture.mjs";
import { runEnv, runOnce } from "./measure-braid.mjs";

/**
 * Folds the ages of two outputs of one command (see NORMALISE_RULES): returns both texts with each pair of ages that
 * differ by no more than the rule's tolerance, in the same unit, replaced by the same `<as:unit>`. `used` collects the
 * ids of the rules that changed something. A single text (the second argument alone) is folded against itself.
 */
export function foldPair(command, a, b, used = new Set()) {
  let x = a.replace(/\r\n/g, "\n");
  let y = b.replace(/\r\n/g, "\n");
  for (const rule of NORMALISE_RULES) {
    if (rule.commands !== undefined && !rule.commands.includes(command)) continue;
    const ax = [...x.matchAll(rule.pattern)];
    const ay = [...y.matchAll(rule.pattern)];
    if (ax.length === 0 || ax.length !== ay.length) continue;
    const ok = ax.map((m, i) => m[2] === ay[i][2] && Math.abs(Number(m[1]) - Number(ay[i][1])) <= rule.tolerance);
    const fold = (text, found) => {
      let at = 0;
      let out = "";
      found.forEach((m, i) => {
        out += text.slice(at, m.index) + (ok[i] ? `<${rule.as}:${m[2]}>` : m[0]);
        at = m.index + m[0].length;
      });
      return out + text.slice(at);
    };
    x = fold(x, ax);
    y = fold(y, ay);
    if (ok.some(Boolean)) used.add(rule.id);
  }
  return [x, y];
}

/** The first `limit` lines that differ, as `line n: old | new`. */
export function firstDifferences(a, b, limit = 3) {
  const x = a.split("\n");
  const y = b.split("\n");
  const found = [];
  for (let i = 0; i < Math.max(x.length, y.length) && found.length < limit; i++) {
    if (x[i] !== y[i]) found.push(`line ${i + 1}: ${JSON.stringify(x[i] ?? "<missing>")} | ${JSON.stringify(y[i] ?? "<missing>")}`);
  }
  return found;
}

/** Compares one command's results. Returns { state: identical | different | can't decide, details }. */
export function judge(command, readsOld, readNew, used) {
  const raw = (r) => ({ out: r.stdout, err: r.stderr, code: r.code });
  const fold = (p, q) => {
    const [out1, out2] = foldPair(command, p.out, q.out, used);
    const [err1, err2] = foldPair(command, p.err, q.err, used);
    return [{ ...p, out: out1, err: err1 }, { ...q, out: out2, err: err2 }];
  };
  for (const r of [...readsOld, readNew]) {
    if (/Cannot find module|ERR_MODULE_NOT_FOUND/.test(r.stderr)) return { state: "can't decide", details: ["a build did not start: " + (r.stderr.split("\n").find((l) => /Cannot find module|ERR_MODULE/.test(l)) ?? "").slice(0, 160)] };
  }
  const o = readsOld.map(raw);
  if (o.length > 1) {
    const [p, q] = fold(o[0], o[1]);
    if (p.out !== q.out || p.err !== q.err || p.code !== q.code) {
      return { state: "can't decide", details: [`the old build's two reads differ: ${firstDifferences(p.out + p.err, q.out + q.err, 2).join("; ") || `exit ${p.code} / ${q.code}`}`] };
    }
  }
  const [first, n] = fold(o[0], raw(readNew));
  if (first.out === "" && first.err === "" && n.out === "" && n.err === "") return { state: "can't decide", details: ["both builds printed nothing: nothing was compared"] };
  const details = [];
  if (first.code !== n.code) details.push(`exit code: ${first.code} | ${n.code}`);
  if (first.out !== n.out) details.push(...firstDifferences(first.out, n.out).map((d) => `stdout ${d}`));
  if (first.err !== n.err) details.push(...firstDifferences(first.err, n.err).map((d) => `stderr ${d}`));
  return details.length === 0 ? { state: "identical", details: [`${first.out.split("\n").length - 1} stdout lines, ${first.err.split("\n").length - 1} stderr lines, exit ${first.code}`] } : { state: "different", details };
}

function parse(argv) {
  const o = { flags: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (["--fixture", "--isolate-home", "--no-read-twice"].includes(a)) o.flags.add(a);
    else if (a.startsWith("--")) o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const o = parse(process.argv.slice(2));
  const tmp = mkdtempSync(path.join(os.tmpdir(), "braid-compare-"));
  let code = 0;
  try {
    for (const k of ["old", "new"]) {
      if (!o[k] || !existsSync(o[k])) throw new Error(`--${k} <path to cli.js> is needed`);
      o[k] = path.resolve(o[k]);
    }
    let repo = o.repo === undefined ? undefined : path.resolve(o.repo);
    if (o.flags.has("--fixture")) repo = makeFixture(path.join(tmp, "fixture"), { scale: Number(o.scale ?? 1), seed: Number(o.seed ?? 1) });
    if (repo === undefined) throw new Error("give --repo <path> or --fixture");
    const isolate = o.flags.has("--fixture") || o.flags.has("--isolate-home");
    const home = path.join(tmp, "home");
    mkdirSync(home);
    const env = runEnv(isolate, home);
    const timeoutS = Number(o.timeout ?? 900);
    const twice = !o.flags.has("--no-read-twice");
    const used = new Set();
    const counts = { identical: 0, different: 0, "can't decide": 0 };
    process.stdout.write(`old: ${o.old}\nnew: ${o.new}\nrepo: ${o.flags.has("--fixture") ? "<generated fixture>" : repo}\n\n`);
    const only = o.commands === undefined ? undefined : o.commands.split(",");
    // The failing and refusing commands too, unless `--commands` names the ones to run.
    const edges = EDGE_COMMANDS.filter((c) => only === undefined || only.includes(c.name));
    for (const c of [...commandsFor({ braid: o.braid ?? "0150", pr: o.pr ?? "456", only }), ...edges]) {
      const readsOld = [runOnce(o.old, c.args, repo, env, timeoutS)];
      const readNew = runOnce(o.new, c.args, repo, env, timeoutS);
      if (twice) readsOld.push(runOnce(o.old, c.args, repo, env, timeoutS));
      const v = judge(c.name, readsOld, readNew, used);
      counts[v.state] += 1;
      process.stdout.write(`${v.state.toUpperCase().padEnd(13)} ${c.name} (${c.args.join(" ")}): ${v.details.slice(0, Number(o.show ?? 3) + 1).join("; ")}\n`);
    }
    process.stdout.write(`\n${counts.identical} identical, ${counts.different} different, ${counts["can't decide"]} can't decide. Normalisation rules that changed something: ${used.size === 0 ? "none" : [...used].map((id) => `${id} (${NORMALISE_RULES.find((r) => r.id === id).why})`).join("; ")}\n`);
    code = counts.different > 0 ? 1 : counts["can't decide"] > 0 ? 3 : 0;
  } catch (e) {
    process.stderr.write(`compare-braid-output: ${e.message}\n`);
    code = 2;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  process.exit(code);
}
