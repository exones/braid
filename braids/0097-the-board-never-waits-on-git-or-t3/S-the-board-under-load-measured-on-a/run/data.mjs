// Made-up data for one load run, from a fixed seed: `node data.mjs <work folder> [--scale <0..1>] [--dist <dist folder>]`.
// Writes `<work>/template` (the layout load.mjs reads) and a pristine copy, `<work>/saved`: per project a repository with its braids,
// branches, record branch, inbox, programme plan and recorded threads, and a local bare origin; under `stub/` what the stub `gh` and
// `t3` answer; under `home/.braid` the project list and, with `--dist`, a made-up trace database made by that build's own schema.
// Nothing is read from a real project, `.braid` folder or T3. The sizes are those of this public repository (report.md), scaled.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const SEED = 1;
// The first project is about this repository's size on 2026-12-24; the others are smaller. Numbers of braids, strands, requests, lifecycle files,
// inbox entries, recorded threads and merged PRs.
const PROJECTS = [
  { name: "alpha", braids: 187, strands: 400, requests: 680, inbox: 980, threads: 130, filler: 4000 },
  { name: "beta", braids: 90, strands: 160, requests: 300, inbox: 300, threads: 50, filler: 1500 },
  { name: "gamma", braids: 45, strands: 70, requests: 120, inbox: 100, threads: 24, filler: 600 },
  { name: "delta", braids: 20, strands: 25, requests: 50, inbox: 40, threads: 10, filler: 200 },
];

const args = process.argv.slice(2);
const work = resolve(args[0]);
const flag = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const scale = Number(flag("--scale") ?? 1);
const dist = flag("--dist");

let state = SEED;
const rnd = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (n) => Math.floor(rnd() * n);
const pick = (list) => list[int(list.length)];
const hex = (n) => Array.from({ length: n }, () => "0123456789abcdef"[int(16)]).join("");
const WORDS = "board record braid strand review merge thread answer request limit pause hold queue lane card metric trace plan branch gate check report brief log hand off wake notice sweep clean release accept start launch status project source snapshot read write push fetch lock time slow fast small large first last open closed done".split(" ");
const words = (n) => Array.from({ length: n }, () => pick(WORDS)).join(" ");
const sentence = () => `${words(6 + int(14))}.`.replace(/^./, (c) => c.toUpperCase());
// Markdown of about `bytes` bytes: paragraphs and bullets.
const prose = (bytes) => {
  const out = [];
  for (let n = 0; n < bytes; ) {
    const line = rnd() < 0.3 ? `- ${sentence()} ${sentence()}` : `${sentence()} ${sentence()} ${sentence()}`;
    out.push(line, "");
    n += line.length;
  }
  return out.join("\n");
};
const slug = () => `${pick(WORDS)}-${pick(WORDS)}-${pick(WORDS)}`;
const END = Date.parse("2026-12-20T12:00:00Z");
const DAY = 86_400_000;
const iso = (t) => new Date(t).toISOString();
const git = (cwd, list, input) => {
  const r = spawnSync("git", list, { cwd, encoding: "utf8", maxBuffer: 1 << 28, windowsHide: true, ...(input === undefined ? {} : { input }) });
  if (r.status !== 0) {
    throw new Error(`git ${list.join(" ").slice(0, 80)}: ${(r.stderr || String(r.error)).slice(0, 300)}`);
  }
  return r.stdout;
};

// One `git fast-import` stream: fixed authors and dates, so both sides (and a repeat) get the same commits.
function stream() {
  const out = [];
  let mark = 0;
  const data = (text) => out.push(`data ${Buffer.byteLength(text)}\n${text}\n`);
  return {
    commit(ref, at, message, files, from) {
      mark += 1;
      out.push(`commit ${ref}\nmark :${mark}\ncommitter probe <probe@example.invalid> ${Math.floor(at / 1000)} +0000\n`);
      data(message);
      if (from !== undefined) {
        out.push(`from ${from}\n`);
      }
      for (const [path, text] of files) {
        out.push(`M 100644 inline ${path}\n`);
        data(text);
      }
      return `:${mark}`;
    },
    text: () => out.join(""),
  };
}

const front = (o) => `---\n${Object.entries(o).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n`;
const brief = (item) =>
  front({ id: `'${item.id}'`, title: `'${item.title}'`, status: item.status, labels: `[kind:${item.kind}, tier:${item.tier}]`, dependencies: "[]", ...(item.strand ? { order: item.order } : {}) }) +
  `\n## Goal\n\n${prose(item.strand ? 600 : 1500)}\n## Change\n\n${prose(item.strand ? 1200 : 2500)}\n## Completion\n\n- [${item.status === "Done" ? "x" : " "}] ${sentence()}\n  Proof: ${sentence()}\n`;
const report = () => `# Report\n\n${prose(4500)}\n## Impact\n\n- components: ${sentence()}\n\n## Verified\n\n- ${sentence()}: CI\n\n## Assumed or not checked\n\nnone\n`;
const logFile = (at) => Array.from({ length: 4 + int(4) }, (_, i) => `## ${iso(at + i * 3_600_000).slice(0, 16).replace("T", " ")}Z\n\nFound: ${sentence()} ${sentence()}\n`).join("\n");

const pct = { braid: [["Done", 0.7], ["Planned", 0.17], ["Backlog", 0.05], ["Working", 0.08]], strand: [["Done", 0.72], ["Planned", 0.25], ["Working", 0.03]] };
const statusAt = (kind, share) => {
  let sum = 0;
  return pct[kind].find(([, p]) => (sum += p) >= share)?.[0] ?? "Done";
};

function project(spec, index) {
  const n = (v) => Math.max(2, Math.round(v * scale));
  const root = join(work, "template", "code", spec.name);
  const bare = join(work, "template", "origins", `${spec.name}.git`);
  const stubs = join(work, "template", "stub", spec.name);
  mkdirSync(root, { recursive: true });
  git(root, ["init", "-q", "-b", "main"]);
  const start = END - 90 * DAY;
  const braids = [];
  const total = n(spec.braids);
  let strandsLeft = n(spec.strands);
  for (let i = 1; i <= total; i++) {
    const number = String(i).padStart(4, "0");
    // Later braids are the unfinished ones, as in a real project.
    // The newest braid is always a working one, so that a small run has branches and open PRs too.
    const status = i === total ? "Working" : statusAt("braid", Math.min(0.999, (i - 1) / total + (rnd() - 0.5) * 0.2));
    const b = { id: number, number, title: words(5), slug: slug(), status, kind: rnd() < 0.3 ? "goal" : "story", tier: pick(["S", "M", "L"]), at: start + (i / total) * 85 * DAY, strands: [] };
    if (strandsLeft > 0 && rnd() < 0.45) {
      const count = Math.min(strandsLeft, 2 + int(8));
      strandsLeft -= count;
      for (let s = 0; s < count; s++) {
        const letter = String.fromCharCode(65 + s);
        b.strands.push({ id: `${number}/${letter}`, strand: true, letter, order: s + 1, title: words(5), slug: slug(), kind: "task", tier: pick(["S", "M"]), at: b.at + s * 3_600_000, status: status === "Done" ? "Done" : status === "Working" ? statusAt("strand", s / count) : "Planned" });
      }
    }
    braids.push(b);
  }
  const folder = (b, s) => `braids/${b.number}-${b.slug}${s === undefined ? "" : `/${s.letter}-${s.slug}`}`;
  const main = stream();
  main.commit("refs/heads/main", start - DAY, "chore: start", [
    ["BRAID.md", "---\ngate: npm test\nmain: main\nci:\n  checks: [verify (ubuntu-latest), verify (windows-latest)]\nautonomy: steady\nlimits:\n  handoff-context: 190000\nmodels:\n  coordinator: claude / made-up / effort=medium\n  worker: claude / made-up / effort=medium\n  reviewer: claude / made-up / effort=medium\n  researcher: claude / made-up / effort=medium\n---\n\n# braid for braid agents\n"],
    ["AGENTS.md", prose(4000)],
    [".gitignore", ".braid/\nbraids/**/temp/\n"],
  ]);
  const filler = n(spec.filler);
  let filled = 0;
  for (const b of braids) {
    while (filled < (filler * Number(b.number)) / total) {
      filled += 1;
      main.commit("refs/heads/main", b.at - 1000, `chore: ${words(4)}`, [[`src/f${int(400)}.ts`, `export const v${filled} = "${words(20)}";\n`]]);
    }
    const started = b.status === "Done" || b.status === "Working";
    for (const s of [undefined, ...b.strands]) {
      const item = s ?? b;
      const files = [[`${folder(b, s)}/brief.md`, brief(item)]];
      main.commit("refs/heads/main", item.at, `docs(braids): ${item.id} added`, files);
      if (started && item.status === "Done") {
        const more = [[`${folder(b, s)}/report.md`, report()], [`${folder(b, s)}/log-${iso(item.at).slice(0, 10)}-${hex(8)}.md`, logFile(item.at)]];
        main.commit("refs/heads/main", item.at + DAY, `Merge pull request #${item.pr ?? 0} from braid/${item.id}`, more);
      }
    }
  }
  git(root, ["fast-import", "--quiet"], main.text());

  // The branches of the unfinished work: each with its own brief, report and log on top of main.
  const work2 = stream();
  const branches = [];
  const branchOf = (b, s) => (s === undefined ? `braid/${b.number}-${b.slug}` : `braid/${b.number}/${s.letter}-${s.slug}`);
  for (const b of braids) {
    // Some finished braids still have their branches, as this repository does.
    const kept = b.status === "Done" && rnd() < 0.1;
    if (b.status !== "Working" && !kept) {
      continue;
    }
    for (const s of [undefined, ...b.strands]) {
      const item = s ?? b;
      if (s !== undefined && !kept && item.status === "Planned") {
        continue;
      }
      const name = branchOf(b, s);
      branches.push({ name, item });
      work2.commit(`refs/heads/${name}`, END - int(3 * DAY), `docs(braids): ${item.id} work`, [[`${folder(b, s)}/brief.md`, brief(item)], [`${folder(b, s)}/log-${iso(item.at).slice(0, 10)}-${hex(8)}.md`, logFile(item.at)]], "refs/heads/main^0");
    }
  }

  // Merged and open PRs, numbered in the order of the items.
  const prs = [];
  const items = braids.flatMap((b) => [{ b }, ...b.strands.map((s) => ({ b, s }))]);
  for (const { b, s } of items) {
    const item = s ?? b;
    if (item.status === "Done" || (item.status === "Working" && rnd() < 0.7)) {
      const open = item.status === "Working";
      item.pr = prs.length + 1;
      prs.push({
        number: item.pr,
        url: `https://example.invalid/${spec.name}/pull/${item.pr}`,
        state: open ? "OPEN" : "MERGED",
        headRefName: branchOf(b, s),
        headRefOid: hex(40),
        baseRefName: s === undefined ? "main" : branchOf(b),
        mergedAt: open ? null : iso(item.at + DAY),
        statusCheckRollup: [{ name: "verify (ubuntu-latest)", status: "COMPLETED", conclusion: "SUCCESS" }, { name: "verify (windows-latest)", status: open ? "IN_PROGRESS" : "COMPLETED", conclusion: open ? "" : "SUCCESS" }],
      });
    }
  }

  // The record branch: requests (mostly closed), lifecycle files and a few holds.
  const threadId = () => `mcp:launch:${hex(64)}`;
  const record = [];
  const working = items.filter(({ b, s }) => (s ?? b).status === "Working");
  const requests = n(spec.requests);
  for (let i = 0; i < requests; i++) {
    const open = i >= requests - Math.max(2, Math.round(12 * scale));
    const { b, s } = open && working.length > 0 ? pick(working) : pick(items);
    const item = s ?? b;
    const at = start + (i / requests) * 88 * DAY;
    const code = `q-z${i.toString(36).padStart(3, "0")}`;
    const kind = pick(["question", "decision", "review", "plan", "action"]);
    const events = [{ event: "opened", at: iso(at), by: "coordinator" }];
    if (!open) {
      events.push({ event: "answered", at: iso(at + 3_600_000), by: rnd() < 0.5 ? "user" : "pm", text: sentence() }, { event: "reminded", at: iso(at + 3_700_000), by: "board", text: "answer sent to the asking thread", reason: "recorded in that thread" });
    }
    record.push([`requests/${code}.json`, `${JSON.stringify({ code, item: item.id, kind, text: sentence(), context: prose(900), by: "coordinator", thread: threadId(), to: rnd() < 0.6 ? "pm" : "user", doneWhen: "answered", eta: null, events }, null, 2)}\n`]);
  }
  for (const { b, s } of items) {
    const item = s ?? b;
    if ((item.status === "Done" && rnd() < 0.62) || item.status === "Working") {
      const events = [{ kind: "started", at: iso(item.at), thread: threadId(), branch: branchOf(b, s) }];
      if (item.status === "Done") {
        events.push({ kind: "accepted", at: iso(item.at + DAY / 2), head: hex(40), review: `https://example.invalid/${spec.name}/pull/${item.pr}`, thread: threadId() }, { kind: "done", at: iso(item.at + DAY), pr: item.pr, merge: hex(40), thread: threadId() });
      }
      record.push([`lifecycle/${item.id.replace("/", "-")}.json`, `${JSON.stringify({ id: item.id, events }, null, 2)}\n`]);
    }
  }
  work2.commit("refs/heads/braid-requests", END - DAY / 4, "braid requests", record);
  work2.commit(
    "refs/heads/braid-inbox",
    END - DAY / 4,
    "braid inbox",
    Array.from({ length: n(spec.inbox) }, (_, i) => [`${rnd() < 0.3 ? "leftovers" : "ideas"}/2026-11-${String(1 + (i % 28)).padStart(2, "0")}-${i.toString(36).padStart(4, "0")}.md`, `---\nfrom: "user"\nstatus: ${rnd() < 0.85 ? "dropped\nwhy: \"made up\"" : "open"}\n---\n\n${sentence()}\n\n${prose(700)}`]),
  );
  const rows = braids.filter((b) => b.status !== "Done").slice(0, 20).concat(braids.filter((b) => b.status === "Done").slice(-10));
  const pm = `pm/${spec.name}-program`;
  const plan = front({
    programme: `${spec.name}-program`,
    title: `'${words(4)}'`,
    goal: `'${words(8)}'`,
    thread: threadId(),
    limit: 3,
    state: "running",
    hold: "",
    next: "",
    digest: `'${words(10)}'`,
    rows: `\n${rows.map((b, i) => `  - P${i + 1} | ${b.number} | ${b.title} | ${b.status === "Done" ? "done" : b.status === "Working" ? "running" : "planned"}`).join("\n")}`,
    queue: "",
  }).replaceAll(": \n", ":\n");
  work2.commit(`refs/heads/${pm}`, END - DAY / 8, "docs: plan", [[`${pm}.md`, `${plan}# PM plan\n\n${prose(3000)}`]], "refs/heads/main^0");
  git(root, ["fast-import", "--quiet"], work2.text());

  // The bare origin takes the pushes; the checkout keeps the local branches and remote-tracking refs, as a used clone does.
  mkdirSync(bare, { recursive: true });
  git(bare, ["clone", "-q", "--bare", "--no-hardlinks", root, "."]);
  git(bare, ["remote", "remove", "origin"]);
  git(root, ["remote", "add", "origin", bare]);
  for (const [k, v] of [["user.name", "probe"], ["user.email", "probe@example.invalid"], ["gc.auto", "0"], ["maintenance.auto", "false"], ["core.hooksPath", "no-hooks"]]) {
    git(root, ["config", k, v]);
  }
  git(root, ["fetch", "-q", "origin"]);
  git(root, ["pack-refs", "--all"]);
  git(root, ["repack", "-q", "-a", "-d"]);
  git(root, ["reset", "-q", "--hard", "main"]);
  // The open items' branch tips are the open PRs' heads.
  const tips = new Map(git(root, ["for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads"]).split("\n").filter(Boolean).map((l) => l.split(" ")));
  for (const p of prs) {
    if (p.state === "OPEN") {
      p.headRefOid = tips.get(p.headRefName) ?? p.headRefOid;
    }
  }

  // Recorded threads and what the stub t3 says of them: those of unfinished items run or are idle, the rest completed.
  const threads = [];
  const shows = new Map();
  for (let i = 0; i < n(spec.threads); i++) {
    const current = i % 4 === 0 && working.length > 0;
    const { b, s } = current ? pick(working) : pick(items);
    const item = s ?? b;
    const id = threadId();
    const role = pick(["worker", "worker", "review", "research"]);
    threads.push({ id: item.id, thread: id, at: iso(current ? END - int(DAY) : item.at), role });
    const status = current && rnd() < 0.6 ? "running" : current ? "idle" : "completed";
    shows.set(id, { thread: { threadId: id, status, title: `${spec.name} ${item.id} ${role}`, worktreePath: null, branch: null, pendingRequestCount: 0, providerInstanceId: "claude", model: "made-up", relationshipToParent: "subagent", updatedAt: iso(END - int(DAY)) }, listed: current || rnd() < 0.1 });
  }
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(join(root, ".braid", "reviews.json"), `${JSON.stringify(threads, null, 2)}\n`);

  const put = (path, value) => {
    mkdirSync(join(stubs, path, ".."), { recursive: true });
    writeFileSync(join(stubs, path), JSON.stringify(value));
  };
  const newest = [...prs].reverse();
  put("gh/list-all.json", newest.slice(0, 500));
  put("gh/list-open.json", newest.filter((p) => p.state === "OPEN"));
  put("gh/list-merged.json", newest.filter((p) => p.state === "MERGED").slice(0, 500));
  for (const p of prs) {
    put(`gh/view/${p.number}.json`, p);
    put(`gh/head/${p.headRefName.replaceAll("/", "_")}.json`, [p]);
  }
  put("t3/list.json", [...shows.values()].filter((v) => v.listed).map((v) => v.thread));
  for (const [id, v] of shows) {
    put(`t3/show/${id.replaceAll(":", "_")}.json`, { thread: v.thread });
  }
  const stat = { name: spec.name, braids: braids.length, strands: braids.reduce((a, b) => a + b.strands.length, 0), branches: branches.length + 3, requests, prs: prs.length, openPrs: prs.filter((p) => p.state === "OPEN").length, threads: threads.length, inbox: n(spec.inbox), commits: Number(git(root, ["rev-list", "--all", "--count"]).trim()) };
  console.log(`project ${index + 1}: ${JSON.stringify(stat)}`);
  return { name: spec.name, copy: root, bare, programme: `${spec.name}-program`, threads };
}

// A made-up trace database with the build's own schema: 30 days of calls and events for the Metrics page. Its times end now, not at END:
// the page reads the last 7 days. The first project's programme is the most recently active one, so the page shows the largest.
async function trace(made, home) {
  const { openTrace } = await import(pathToFileURL(resolve(dist, "trace/db.js")).href);
  const file = join(home, "trace.sqlite");
  const db = openTrace(file, new Date(END));
  db.exec("BEGIN");
  const now = Date.now();
  const thread = db.prepare("INSERT INTO threads (thread, sessions, project, programme, braid, strand, role, provider, model, settings, title, tied, first_seen, last_seen) VALUES (?, '', ?, ?, ?, ?, ?, 'claude', ?, '', ?, 'launch', ?, ?)");
  const call = db.prepare("INSERT INTO calls (id, source, granularity, session, agent, thread, project, model, at, input, cache_read, cache_write_5m, cache_write_1h, output, reasoning, context) VALUES (?, 'claude', 'call', ?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?)");
  const event = db.prepare("INSERT INTO events (at, project, programme, braid, strand, kind, actor_thread, duration_ms, exit_code) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 0)");
  const models = ["claude-opus-5", "claude-sonnet-5", "claude-haiku-5"];
  const all = [];
  for (const m of made) {
    for (const t of m.threads) {
      const [braid, strand] = t.id.split("/");
      thread.run(t.thread, m.name, m.programme, braid, strand ?? null, t.role, pick(models), `${m.name} ${t.id}`, now - 30 * DAY, m === made[0] ? now : now - 3_600_000);
      all.push({ ...t, m, braid });
    }
  }
  const calls = Math.max(50, Math.round(120_000 * scale));
  for (let i = 0; i < calls; i++) {
    const t = pick(all);
    const at = now - int(30 * DAY);
    call.run(`c${i}`, t.thread.slice(-12), t.thread, t.m.name, pick(models), at, int(4000), int(90_000), int(6000), int(3000), int(150_000));
  }
  for (let i = 0; i < calls / 20; i++) {
    const t = pick(all);
    event.run(now - int(30 * DAY), t.m.name, t.m.programme, t.braid, pick(["start", "accept", "ask", "answer"]), t.thread, int(9000));
  }
  db.exec("COMMIT");
  db.close();
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: file, keepDays: 3650, since: iso(now - 90 * DAY) }));
  // The page the probe asks for, made once here: a page with no rows would measure nothing.
  const { metricsView } = await import(pathToFileURL(resolve(dist, "board/metrics.js")).href);
  const view = metricsView(null, 7, home, new Date(), { facts: { items: [], itemsNote: "" } });
  const filled = { programme: view.programme, braids: view.braids.length, days: view.days.filter((d) => d.total > 0).length, roles: view.roles.length, bytes: JSON.stringify(view).length };
  console.log(`metrics page: ${JSON.stringify(filled)}`);
  if (view.programme !== made[0].programme || filled.braids === 0 || filled.days < 7) {
    throw new Error("the Metrics page of the data isn't filled");
  }
}

rmSync(join(work, "template"), { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
const home = join(work, "template", "home", ".braid");
mkdirSync(home, { recursive: true });
const made = PROJECTS.map(project);
writeFileSync(join(home, "projects.json"), JSON.stringify({ version: 1, projects: made.map((m) => ({ name: m.name, path: m.copy })) }, null, 2));
writeFileSync(join(work, "template", "map.json"), JSON.stringify(made.map((m) => ({ name: m.name, copy: m.copy, origin: m.bare })), null, 2));
if (dist === undefined) {
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: false, path: join(home, "trace.sqlite") }));
} else {
  await trace(made, home);
}
// The stub `t3` braid finds first: `~/.t3/bin/t3.cmd` of the run's home folder.
const bin = join(work, "template", "home", ".t3", "bin");
mkdirSync(bin, { recursive: true });
writeFileSync(join(bin, "t3.cmd"), '@"%BRAID_STUB_BIN%\\stub.exe" t3 %*\r\n');
rmSync(join(work, "saved"), { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
cpSync(join(work, "template"), join(work, "saved"), { recursive: true });
console.log(`data: done, seed ${SEED}, scale ${scale}`);
