// A large, read-only braid project for measuring the read commands (0152): about three times the size of this
// repository's own braids, generated deterministically from a seed, with no private data and no GitHub remote.
//
//   node scripts/make-braid-fixture.mjs --out <folder> [--seed 1] [--scale 1]
//
// The result is a clone (`<folder>/repo`) of a local bare repository (`<folder>/origin.git`, the clone's `origin`),
// so `origin/*` branches exist as in a real project. Scale 1 holds: 450 braids (about half with 2 to 6 strands),
// logs and reports, 1500 entries on `braid-inbox` (500 ideas, 1000 leftovers), about 1000 request records and 560
// lifecycle records on `braid-records`, and braid 0150 with six strands on their own branches with a history each
// (the item `braid status 0150` reads the most). `--scale 0.05` makes a small one for the CI process-budget test.
// Everything is written through one `git fast-import`, so the same seed gives the same commit ids.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** A small deterministic generator (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = ["board", "inbox", "merge", "review", "launch", "status", "limits", "trace", "worker", "request", "answer", "cache", "branch", "report", "brief", "clean", "skill", "stats", "gate", "hold", "wake", "plan", "retry", "faster", "quiet", "stable", "proof", "ledger"];
const ADJ = ["warm", "yellow", "quiet", "brave", "tidy", "plain", "swift", "lucky", "calm", "funny"];
const ANIMAL = ["penguin", "parrot", "otter", "falcon", "badger", "heron", "lynx", "marmot", "walrus", "gecko"];
const CHARS = "0123456789abcdefghijklmnopqrstuvwxyz";

export function generateFixtureStream(options = {}) {
  const seed = options.seed ?? 1;
  const scale = options.scale ?? 1;
  const rand = rng(seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const code = () => Array.from({ length: 4 }, () => CHARS[Math.floor(rand() * CHARS.length)]).join("");
  const title = () => `${pick(WORDS)} ${pick(WORDS)} ${pick(["keeps", "answers", "survives", "shows", "reads"])} ${pick(WORDS)}`;
  const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40).replace(/-$/, "");

  const braidCount = Math.max(3, Math.round(450 * scale));
  const ideaCount = Math.round(500 * scale);
  const leftoverCount = Math.round(1000 * scale);
  const requestCount = Math.round(1000 * scale);
  const SPECIAL = "0150";
  const out = [];
  let mark = 0;
  let clock = Date.parse("2026-10-01T08:00:00Z") / 1000;
  const lastOf = new Map();

  /** One fast-import commit on `ref`, branching from `from` (a ref) for its first commit. */
  const commit = (ref, message, files, from) => {
    clock += int(60, 3600);
    mark += 1;
    out.push(`commit ${ref}\nmark :${mark}\ncommitter Fixture <fixture@example.invalid> ${clock} +0000\ndata ${Buffer.byteLength(message)}\n${message}\n`);
    const parent = lastOf.get(ref);
    if (parent !== undefined) {
      out.push(`from :${parent}\n`);
    } else if (from !== undefined) {
      out.push(`from ${from}\n`);
    }
    for (const [file, text] of files) {
      if (text === null) {
        out.push(`D ${file}\n`);
      } else {
        out.push(`M 644 inline ${file}\ndata ${Buffer.byteLength(text)}\n${text}\n`);
      }
    }
    out.push("\n");
    lastOf.set(ref, mark);
  };

  const brief = (id, name, status, extra = "") =>
    [
      "---",
      `id: '${id}'`,
      `title: "${name}"`,
      `status: ${status}`,
      `labels: ["kind:${id.includes("/") ? "task" : "story"}", "tier:S"]`,
      "dependencies: []",
      ...(id.includes("/") ? ["order: 10"] : ["delivery: epic"]),
      "---",
      "",
      "## Goal",
      "",
      `${name}. Generated fixture text: one paragraph that is long enough to look like a real brief, about forty words, so that the size of the files read by every command is of the right order for a large project.`,
      "",
      "## Completion",
      "",
      "- [x] The change works",
      "  Proof: the gate passes and the new test fails before the change and passes after.",
      "- [x] report.md written",
      "  Proof: report.md in the PR.",
      extra,
      "",
    ].join("\n");

  const report = (name) =>
    [
      `# ${name}`,
      "",
      "What changed: the generated change. Why: the generated reason. Validation: the gate passed.",
      "",
      "For later items: none",
      "",
      "Needs the user: none",
      "",
      "## Impact",
      "",
      "no impact outside its own code",
      "",
      "## Verified",
      "",
      "- the gate: its output, 12 tests passed",
      "",
      "## Assumed or not checked",
      "",
      "none",
      "",
    ].join("\n");

  // ---- main: BRAID.md, the braids, then some history.
  const mainFiles = [["BRAID.md", "---\ngate:\n  worker: none\n  braid: none\nmain: main\nautonomy: steady\n---\n\n# braid fixture\n\nA generated project for measuring braid.\n"], ["README.md", "# fixture\n\nGenerated by scripts/make-braid-fixture.mjs.\n"]];
  const braids = [];
  // Braid 0150 always exists (the benchmark's commands name it), also in a small fixture.
  const numbers = Array.from({ length: braidCount }, (_, i) => i + 1);
  if (!numbers.includes(150)) {
    numbers.push(150);
  }
  for (const n of numbers) {
    const number = String(n).padStart(4, "0");
    const name = number === SPECIAL ? "Fixture goal with many strands" : title();
    const folder = `braids/${number}-${slug(name)}`;
    const strands = number === SPECIAL ? 6 : rand() < 0.5 ? int(2, 6) : 0;
    const status = n < braidCount - 12 || n > braidCount ? "Done" : pick(["To Do", "To Do", "Outline"]);
    const item = { number, name, folder, strands: [] };
    mainFiles.push([`${folder}/brief.md`, brief(number, name, strands > 0 ? "To Do" : status)]);
    mainFiles.push([`${folder}/log-2026-10-01-command${n % 7}.md`, `## 2026-10-01 10:00Z\n\nDecided: ${title()}, because the generated reason holds.\n\n## 2026-10-01 11:00Z\n\nMeasured: ${int(1, 99)} of ${int(100, 200)}.\n`]);
    if (status === "Done" || strands > 0) {
      mainFiles.push([`${folder}/report.md`, report(name)]);
    }
    for (let s = 0; s < strands; s++) {
      const letter = String.fromCharCode(65 + s);
      const sname = title();
      const sfolder = `${folder}/${letter}-${slug(sname)}`;
      mainFiles.push([`${sfolder}/brief.md`, brief(`${number}/${letter}`, sname, status === "Done" ? "Done" : "To Do")]);
      mainFiles.push([`${sfolder}/report.md`, report(sname)]);
      item.strands.push({ letter, name: sname, folder: sfolder });
    }
    braids.push(item);
  }
  commit("refs/heads/main", "chore: the fixture's braids", mainFiles);
  // History on main: braids touched in turn, as merges of finished work do.
  const history = Math.round(60 * Math.max(scale, 0.2));
  for (let i = 0; i < history; i++) {
    const item = pick(braids);
    commit("refs/heads/main", `docs(braids): ${item.number} update ${i}`, [[`${item.folder}/log-2026-11-${String(1 + (i % 28)).padStart(2, "0")}-command${i % 7}.md`, `## 2026-11-01 10:00Z\n\nFound: generated finding ${i}.\n`]]);
  }

  // ---- braid branches: the special braid with a history per strand, and a few other braids with one each.
  const special = braids.find((b) => b.number === SPECIAL) ?? braids[0];
  const branchOf = (item, strand) => (strand === undefined ? `braid/${item.number}-${slug(item.name)}` : `braid/${item.number}/${strand.letter}-${slug(strand.name)}`);
  const withHistory = (item, strand, commits) => {
    const ref = `refs/heads/${branchOf(item, strand)}`;
    const file = strand === undefined ? `${item.folder}/brief.md` : `${strand.folder}/brief.md`;
    for (let i = 0; i < commits; i++) {
      commit(ref, `${i % 4 === 0 ? "feat" : i % 4 === 1 ? "fix" : i % 4 === 2 ? "test" : "docs"}: step ${i} of ${item.number}${strand ? `/${strand.letter}` : ""}`, [
        [`${item.folder}/log-2026-12-${String(1 + (i % 9)).padStart(2, "0")}-step${i}.md`, `## 2026-12-01 10:00Z\n\nTried: generated attempt ${i}.\n`],
        [file, brief(strand === undefined ? item.number : `${item.number}/${strand.letter}`, strand === undefined ? item.name : strand.name, "To Do", `\nStep ${i}.`)],
      ], "refs/heads/main");
    }
  };
  withHistory(special, undefined, Math.round(30 * Math.max(scale, 0.3)));
  for (const strand of special.strands) {
    withHistory(special, strand, Math.round(25 * Math.max(scale, 0.3)));
  }
  const others = braids.filter((b) => b !== special && b.strands.length === 0).slice(-8);
  for (const item of others) {
    withHistory(item, undefined, int(3, 10));
  }

  // ---- braid-inbox: ideas and leftovers (an orphan branch; the first commit starts it).
  const inboxFiles = [];
  const entry = (kind, i) => {
    const id = `2026-1${int(0, 2)}-${String(int(1, 28)).padStart(2, "0")}-${code()}${i}`;
    const status = rand() < 0.15 ? "open" : pick(["taken", "dropped", "dropped"]);
    const lines = ["---", `from: "${String(int(1, braidCount)).padStart(4, "0")}"`, ...(kind === "leftovers" ? ["ref: [\"https://example.invalid/pull/1\"]"] : []), `status: ${status}`, ...(status === "taken" ? ['into: ["0150"]'] : []), ...(status === "dropped" ? ['why: "generated reason"'] : []), ...(kind === "leftovers" ? ["passed: 0"] : []), "---", "", title(), "", `Generated ${kind} entry ${i}: a paragraph of the size real entries have, long enough that reading five hundred of them costs what it costs in a real project, with a few sentences about what was found.`, ""];
    inboxFiles.push([`${kind}/${id}.md`, lines.join("\n")]);
  };
  for (let i = 0; i < ideaCount; i++) entry("ideas", i);
  for (let i = 0; i < leftoverCount; i++) entry("leftovers", i);
  commit("refs/heads/braid-inbox", "chore: the fixture's inbox", inboxFiles);

  // ---- braid-records: request records and lifecycle records. The record as it was before it moved (0191/B) stays on braid-requests.
  const reqFiles = [];
  const seen = new Set();
  for (let i = 0; i < requestCount; i++) {
    let c = code();
    while (seen.has(c)) c = code();
    seen.add(c);
    const open = i >= requestCount - Math.max(3, Math.round(12 * scale));
    const item = pick(braids);
    const events = [{ event: "opened", at: "2026-12-07T02:33:05.493Z", by: "coordinator" }];
    if (!open) events.push({ event: "answered", at: "2026-12-07T02:34:16.843Z", by: "user", text: "Option A." });
    reqFiles.push([`requests/q-${c}.json`, `${JSON.stringify({ code: `q-${c}`, item: item.number, kind: pick(["decision", "question", "review", "look"]), text: title(), context: "Generated context line of a request in the fixture project.", options: ["A", "B"], words: `${pick(ADJ)} ${pick(ANIMAL)}`, by: "coordinator", thread: `mcp:${code()}`, to: "user", doneWhen: "answered", eta: null, events }, null, 2)}\n`]);
  }
  for (const item of braids) {
    const targets = item.strands.length > 0 ? item.strands.map((s) => `${item.number}/${s.letter}`) : [item.number];
    for (const id of targets) {
      reqFiles.push([`lifecycle/${id.replace("/", "-")}.json`, `${JSON.stringify({ id, events: [{ kind: "started", at: "2026-11-25T11:56:36.931Z", thread: `mcp:${code()}`, branch: `braid/${id}` }] }, null, 2)}\n`]);
    }
  }
  commit("refs/heads/braid-requests", "chore: the fixture's request records", reqFiles);
  commit("refs/heads/braid-records", "chore: the first record written after the move", reqFiles.slice(0, 1).map(([file, text]) => [file, `${text}\n`]), `:${lastOf.get("refs/heads/braid-requests")}`);

  out.push("done\n");
  return out.map((p) => (typeof p === "string" ? p : p)).join("");
}

function git(cwd, args, input) {
  const r = spawnSync("git", args, { cwd, input, encoding: "utf8", maxBuffer: 1 << 30, windowsHide: true });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  }
  return r.stdout;
}

/** Builds the fixture project in `outDir` (which must be empty or missing) and returns the repository's path. */
export function makeFixture(outDir, options = {}) {
  if (existsSync(outDir) && readdirSync(outDir).length > 0) {
    throw new Error(`${outDir} is not empty`);
  }
  mkdirSync(outDir, { recursive: true });
  const bare = path.join(outDir, "origin.git");
  const repo = path.join(outDir, "repo");
  git(outDir, ["init", "--bare", "--initial-branch=main", bare]);
  git(bare, ["fast-import", "--quiet"], generateFixtureStream(options));
  git(outDir, ["clone", "--quiet", bare, repo]);
  git(repo, ["config", "user.name", "Fixture"]);
  git(repo, ["config", "user.email", "fixture@example.invalid"]);
  git(repo, ["config", "core.autocrlf", "false"]);
  return repo;
}

/** Removes a fixture folder made by `makeFixture`. */
export function removeFixture(outDir) {
  rmSync(outDir, { recursive: true, force: true });
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const at = args.indexOf(name);
    return at >= 0 ? args[at + 1] : fallback;
  };
  const outDir = value("--out");
  if (outDir === undefined) {
    process.stderr.write("usage: node scripts/make-braid-fixture.mjs --out <empty folder> [--seed 1] [--scale 1]\n");
    process.exit(2);
  }
  const repo = makeFixture(path.resolve(outDir), { seed: Number(value("--seed", "1")), scale: Number(value("--scale", "1")) });
  process.stdout.write(`${repo}\n`);
}
