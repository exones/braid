import "./support/git-pin.ts";
// The commands of a braid's owner (`take`, `request-place`, `request-review`, `deliver`) and of a programme's PM (`programme take|add-braid|
// start-next|log`), run through on a real repository with a fake GitHub and T3: what they write is what the commands inside them write.
import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, load, ok, resetGithubMemory, scratch, world } from "./support/done-fixtures.ts";

interface Out {
  stdout: string;
  stderr: string;
  code: number;
}
type Run = (root: string, args: string[], opts: object) => Promise<Out>;
const owner = (await load("../../dist/commands/owner.js")) as { takeCommand: Run; requestPlaceCommand: Run; requestReviewCommand: Run; deliverCommand: (root: string, args: string[], cwd: string, opts: object) => Promise<Out>; contextOf: (s: string) => string };
const { dropScratch, scratchFolder } = (await load("../../dist/commands/scratch.js")) as { dropScratch: (root: string, number: string, opts: object) => string[]; scratchFolder: (root: string, checkout: string, t: object, opts: object, reviewer?: boolean) => string };
const { queueCommand } = (await load("../../dist/commands/queue.js")) as { queueCommand: (root: string, args: string[], opts: object) => unknown };
const { programmeCommand } = (await load("../../dist/commands/programme.js")) as { programmeCommand: (root: string, args: string[], now: Date) => string };
const { programmeRunCommand, standingOwner } = (await load("../../dist/commands/programme-run.js")) as { programmeRunCommand: (root: string, args: string[], cwd: string, opts: object) => Promise<Out>; standingOwner: (root: string, t3: unknown, number: string) => Promise<string | undefined> };
const { loadRequests, openRequest } = (await load("../../dist/braids/requests.js")) as { openRequest: (root: string, r: object) => unknown; loadRequests: (root: string) => { id: string; code: string; kind: string; to?: string; pm?: string; context?: string; head?: string; text: string }[] };
const { loadLifecycle } = (await load("../../dist/braids/lifecycle.js")) as { loadLifecycle: (root: string) => Map<string, { events: { kind: string; review?: string }[] }> };
const { wakePm } = (await load("../../dist/commands/owners.js")) as { wakePm: (root: string, args: string[], since: Date, opts: object) => Promise<string | null> };
const { forwardCommand, answerOrChange, withdrawCommand } = (await load("../../dist/commands/requests.js")) as { withdrawCommand: (root: string, args: string[]) => string; forwardCommand: (root: string, args: string[], opts: object) => string; answerOrChange: (root: string, cwd: string, args: string[], opts: object) => Promise<string> };
const { newStrand } = (await load("../../dist/commands/edit.js")) as { newStrand: (root: string, args: string[]) => unknown };
const { htmlOf } = (await load("../../dist/commands/result-page.js")) as { htmlOf: (s: string, folder: string) => string };

const caches = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
const NOW = new Date("2026-11-21T18:05:00.000Z");
const OWNER = "mcp:launch:aaaaaaaa-2345-4678-9abc-def012345678";
const PM = "mcp:launch:bbbbbbbb-2345-4678-9abc-def012345678";

/** The fixtures' project with the models `launch` needs, a fake `gh` that also makes pull requests and holds review comments. */
function project(preset = "") {
  const w = world(preset);
  const main = join(w.root, "..", "maincopy");
  git(w.root, "worktree", "add", "-q", "--detach", main, "origin/main");
  const md = join(main, "BRAID.md");
  writeFileSync(md, readFileSync(md, "utf8").replaceAll("\r\n", "\n").replace(/\n---\n/, "\nmodels:\n  coordinator: claude_ok / claude-opus-5-5 / effort=medium\n  worker: claude_ok / claude-sonnet-5-5 / effort=medium\n  reviewer: claude_ok / claude-sonnet-5-5 / effort=medium; skill braid-reviewer\n---\n"));
  git(main, "commit", "-q", "-am", "models");
  git(main, "push", "-q", "origin", "HEAD:main");
  git(w.root, "fetch", "-q", "origin");
  git(w.root, "worktree", "remove", "--force", main);
  git(w.root, "checkout", "-q", "-B", "main", "origin/main");
  const reviews: { body: string; createdAt: string; url: string }[] = [];
  const bodies: string[] = [];
  const drafts = new Set<number>();
  const gh = (root: string, args: readonly string[]) => {
    if (args[1] === "ready") {
      const pr = Number(args[2]);
      args.includes("--undo") ? drafts.add(pr) : drafts.delete(pr);
      return ok("");
    }
    if (args[1] === "list" && args.includes("number,url,state,isDraft")) {
      const r = w.opts.gh(root, args);
      return { ...r, stdout: JSON.stringify((JSON.parse(r.stdout) as { number: number }[]).map((x) => ({ ...x, isDraft: drafts.has(x.number) }))) };
    }
    if (args[1] === "create") {
      if (args.includes("--draft")) {
        drafts.add(21 + bodies.length);
      }
      const at = (flag: string) => args[args.indexOf(flag) + 1] ?? "";
      bodies.push(`${at("--title")}\n${readFileSync(at("--body-file"), "utf8")}`);
      w.prs.push({ number: 20 + bodies.length, branch: at("--head"), base: at("--base"), state: "OPEN", checks: "SUCCESS", mergeable: "MERGEABLE" });
      return ok("");
    }
    return args[1] === "view" && args.at(-1) === "comments" ? ok({ comments: reviews }) : w.opts.gh(root, args);
  };
  const home = mkdtempSync(join(scratch, "home-"));
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode: "off", settings: {}, providers: {} }));
  const gates: string[] = [];
  const traced: string[] = [];
  const opts = {
    ...w.opts, gh, caches, home, now: () => NOW,
    env: { ...process.env, T3CODE_THREAD_ID: OWNER },
    gate: (root: string) => Promise.resolve(gates.push(root) * 0),
    trace: (argv: readonly string[]) => void traced.push(argv[0] ?? ""),
  };
  return { ...w, opts, reviews, bodies, drafts, gates, traced, home };
}

const write = (root: string, path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const BODY = "\n## Goal\n\nThe invoice as PDF.\n\n## Plan\n\nOne part.\nExpected size: about 20 lines.\n\n## Completion\n\n- [ ] A button makes the PDF\n  Proof: pressed it\n\nFrom: https://tracker.example/214\n";
const REPORT = "Invoices can be exported.\n\nCloses #214\n\n## Impact\n\n- no impact outside its own code\n\n## Verified\n\n- the button: pressed it\n\n## Assumed or not checked\n\n- none\n";
const folderOf = (out: Out) => /^Folder: (.+?) \(/m.exec(out.stdout)?.[1] ?? "";
const events = (root: string, id: string) => (loadLifecycle(root).get(id)?.events ?? []).map((e) => e.kind);

/** A braid taken, planned and built, ready for its review. */
async function built(p: ReturnType<typeof project>, title = "Export invoices") {
  const taken = await owner.takeCommand(p.root, ["--new", title], p.opts);
  const dir = folderOf(taken);
  const id = /^(\d{4}) /.exec(taken.stdout)?.[1] ?? "";
  const item = /^Brief: (\S+)\/brief\.md/m.exec(taken.stdout)?.[1] ?? "";
  const brief = join(dir, item, "brief.md");
  writeFileSync(brief, `${/^---\r?\n[\s\S]*?\n---\r?\n/.exec(readFileSync(brief, "utf8"))?.[0] ?? ""}${BODY}`);
  resetGithubMemory();
  await owner.requestPlaceCommand(dir, [id], p.opts);
  write(dir, "pdf.txt", "one\n");
  writeFileSync(brief, readFileSync(brief, "utf8").replace("- [ ]", "- [x]"));
  write(dir, `${item}/report.md`, REPORT);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "feat: invoices as PDF");
  resetGithubMemory();
  return { dir, id, item, brief };
}
/** The commit the newest pull request has, as its reviewer names it. */
const pushed = (p: ReturnType<typeof project>) => git(p.root, "rev-parse", `origin/${p.prs.at(-1)?.branch ?? ""}`).trim().slice(0, 8);
const answered = (p: ReturnType<typeof project>, text = `OK at ${pushed(p)}. Ran it`) => void p.reviews.push({ body: text, createdAt: NOW.toISOString(), url: "https://x/pr#c9" });

test("one braid from the goal to merged, with what today's commands record", async () => {
  const p = project();
  const taken = await owner.takeCommand(p.root, ["--new", "Export invoices"], p.opts);
  const dir = folderOf(taken);
  assert.match(taken.stdout, /^0003 Export invoices\n/);
  assert.match(dir, /0003$/);
  const scratchpad = /^Scratch folder: (.*?) \(/m.exec(taken.stdout)?.[1] ?? "";
  assert.match(scratchpad, /[\\/]scratch[\\/][^\\/]+[\\/]0003$/);
  writeFileSync(join(scratchpad, "try.log"), "x\n");
  mkdirSync(join(dirname(scratchpad), "0004"));
  assert.equal(git(dir, "branch", "--show-current"), "braid/0003-export-invoices");
  assert.match(taken.stdout, /Title of this thread: 🧠 \S+ 0003 coordinator: Export invoices/);
  assert.match(taken.stdout, /What you may decide/);
  assert.match(taken.stdout, /\nNext: write braids\/0003-export-invoices\/brief\.md/);
  await assert.rejects(owner.takeCommand(p.root, ["--new", "Export invoices"], p.opts), /already 0003 with this name/);
  await assert.rejects(owner.requestPlaceCommand(p.root, ["3"], p.opts), /still has open places: <what the user gets/);

  const brief = join(dir, "braids/0003-export-invoices/brief.md");
  writeFileSync(brief, `${/^---\r?\n[\s\S]*?\n---\r?\n/.exec(readFileSync(brief, "utf8"))?.[0] ?? ""}${BODY}`);
  appendFileSync(brief, "\n## Steps\n\n- [x] The page\n- [ ] The button\n");
  // Called from the main checkout it still works in the braid's own folder.
  const place = await owner.requestPlaceCommand(p.root, ["3"], p.opts);
  assert.equal(place.code, 0);
  // The form of the report is shown before it is written: an owner who wrote it without read the command's source for it.
  assert.match(place.stdout, /^0003 may be built\.\n\nThe report, braids\/0003-export-invoices\/report\.md, when it works\. Its form:\n[\s\S]*## Assumed or not checked[\s\S]*\nNext: build it in /);
  assert.deepEqual(events(p.root, "0003"), ["reserved", "started"]);
  assert.match(p.show("braid/0003-export-invoices", "braids/0003-export-invoices/brief.md"), /The invoice as PDF/);
  assert.equal((await owner.requestPlaceCommand(p.root, ["3"], p.opts)).code, 0);
  assert.deepEqual(events(p.root, "0003"), ["reserved", "started"], "asked twice, started once");

  // What a reviewer shouldn't have to find is said before the pull request is made.
  write(dir, "pdf.txt", "one\n");
  await assert.rejects(owner.requestReviewCommand(dir, ["3"], p.opts), /not committed: pdf\.txt/);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "feat: invoices as PDF");
  await assert.rejects(owner.requestReviewCommand(dir, ["3"], p.opts), /report\.md is missing/);
  write(dir, "braids/0003-export-invoices/report.md", "Invoices can be exported.\n");
  await assert.rejects(owner.requestReviewCommand(dir, ["3"], p.opts), /report\.md lacks [^]*Its form:[^]*## Verified/);
  write(dir, "braids/0003-export-invoices/report.md", REPORT);
  await assert.rejects(owner.requestReviewCommand(dir, ["3"], p.opts), /boxes not ticked: A button makes the PDF/);
  writeFileSync(brief, readFileSync(brief, "utf8").replace("- [ ]", "- [x]"));
  const resumed = await owner.takeCommand(p.root, ["3"], p.opts);
  assert.match(resumed.stdout, /\nSteps done: 1 of 2\n[\s\S]*\nNext: go on with the step "The button"; then braid request-review 0003/);
  await assert.rejects(owner.requestReviewCommand(dir, ["3"], p.opts), /steps not ticked: The button/);
  writeFileSync(brief, readFileSync(brief, "utf8").replace("- [ ]", "- [x]"));
  resetGithubMemory();
  const review = await owner.requestReviewCommand(dir, ["3"], p.opts);
  assert.equal(p.gates.length, 1);
  assert.equal(p.bodies.length, 1);
  assert.match(p.bodies[0] ?? "", /^Export invoices \(0003\)\nInvoices can be exported\.\n\nCloses #214\n/, "the text is the owner's own");
  assert.match(review.stdout, /Review 1 of at most 3/);
  const input = JSON.parse(/\{[\s\S]*\n\}/.exec(review.stdout)?.[0] ?? "") as { task: string; target: { model: string } };
  assert.match(input.task, /\nScratch folder: .*0003-review \(/);
  assert.match(input.task, /\nAlways the user's: security .*loosening tests.*that is BLOCKING\./);
  assert.match(input.task, /braid reviewer for 0003\. Use the braid-reviewer skill/);
  assert.match(input.task, new RegExp(`, head ${git(dir, "rev-parse", "HEAD").slice(0, 8)}\\.`), "the commit just pushed, whatever GitHub still says");
  assert.doesNotMatch(input.task, /Focus/);
  resetGithubMemory();
  const again = await owner.requestReviewCommand(dir, ["3"], p.opts);
  assert.match(again.stdout, /Review 1 of at most 3/);
  assert.deepEqual([p.bodies.length, p.gates.length], [1, 1], "the same commit: no second pull request, gate or round");

  const summary = join(scratch, "summary.md");
  writeFileSync(summary, "Invoices can be exported as PDF.\n\n## How to try it\n\n- press **Export**\n");
  await assert.rejects(owner.deliverCommand(dir, ["3", "--file", summary], dir, p.opts), /reviewer hasn't answered/);
  answered(p);
  resetGithubMemory();
  const delivered = await owner.deliverCommand(dir, ["3", "--file", summary], dir, p.opts);
  const page = /show the user (.+?) \(in T3/.exec(delivered.stdout)?.[1] ?? "";
  assert.ok(existsSync(page), delivered.stdout);
  assert.match(readFileSync(page, "utf8"), /<h1>Export invoices<\/h1>[\s\S]*<h2>How to try it<\/h2>/);
  assert.match(delivered.stdout, /From: https:\/\/tracker\.example\/214/);
  assert.match(delivered.stdout, /end your turn; the board wakes you with the yes/);
  const open = loadRequests(p.root).filter((r) => r.id === "0003");
  assert.deepEqual(open.map((r) => [r.kind, r.to]), [["review", undefined]]);
  assert.match(open[0]?.context ?? "", /^Invoices can be exported as PDF\.\n\n\*\*How to try it\*\*/);
  assert.equal(loadLifecycle(p.root).get("0003")?.events.find((e) => e.kind === "accepted")?.review, "https://x/pr#c9");
  resetGithubMemory();
  assert.match((await owner.deliverCommand(dir, ["3", "--file", summary], dir, p.opts)).stdout, /delivered already/);
  assert.equal(loadRequests(p.root).filter((r) => r.id === "0003").length, 1);
  assert.ok(p.traced.includes("handover"), "the metrics count it");

  resetGithubMemory();
  const merged = await owner.deliverCommand(dir, ["3", "--merge", open[0]?.head ?? ""], dir, p.opts);
  assert.equal(p.merges.length, 1);
  assert.match(merged.stdout, /merged PR #21/);
  assert.ok(events(p.root, "0003").includes("done"));
  assert.match(merged.stdout, /that is the end\n$/);
  assert.equal(existsSync(scratchpad), false, "what the agents made on the way goes with the merge");
  assert.equal(existsSync(join(dirname(scratchpad), "0004")), true, "another braid's stays");
  resetGithubMemory();
  await assert.rejects(owner.takeCommand(p.root, ["3"], p.opts), /0003 is done; nothing was taken/);
});

test("a pull request merged on GitHub itself is finished like any other", async () => {
  const p = project();
  const { dir, id } = await built(p);
  await owner.requestReviewCommand(dir, [id], p.opts);
  answered(p);
  resetGithubMemory();
  write(scratch, "gh.md", "Done.\n");
  await owner.deliverCommand(dir, [id, "--file", join(scratch, "gh.md")], dir, p.opts);
  const head = loadRequests(p.root).find((r) => r.id === id)?.head ?? "";
  git(dir, "push", "-q", "origin", "HEAD:main");
  for (const pr of p.prs) {
    pr.state = "MERGED";
  }
  resetGithubMemory();
  const out = await owner.deliverCommand(dir, [id, "--merge", head], dir, p.opts);
  assert.equal(p.merges.length, 0, "nobody merges it again");
  assert.match(out.stdout, /that is the end\n$/);
  assert.ok(events(p.root, id).includes("done"));
});

test("a later review sees only what changed; texts need none; after three whoever merges is asked", async () => {
  const p = project();
  const b = await built(p);
  // Asked again before anyone answered: still the first review, and of everything.
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  write(b.dir, "docs/early.md", "early\n");
  git(b.dir, "add", "-A");
  git(b.dir, "commit", "-q", "-m", "docs: early");
  resetGithubMemory();
  assert.match((await owner.requestReviewCommand(b.dir, [b.id], p.opts)).stdout, /has no answer yet: it still counts[^]*only if that reviewer is gone: braid request-review/);
  write(b.dir, "pdf.txt", "early\n");
  git(b.dir, "commit", "-q", "-am", "fix: early");
  resetGithubMemory();
  const early = await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.match(early.stdout, /has no answer, so it doesn't count[^]*Review 1 of at most 3/);
  assert.doesNotMatch(early.stdout, /only what changed since/);
  answered(p);
  const first = git(b.dir, "rev-parse", "HEAD").slice(0, 8);
  const change = (path: string) => {
    write(b.dir, path, "");
    appendFileSync(join(b.dir, path), `${path} ${git(b.dir, "rev-parse", "HEAD")}\n`);
    git(b.dir, "add", "-A");
    git(b.dir, "commit", "-q", "-m", "fix: it");
    resetGithubMemory();
  };
  change("docs/guide.md");
  assert.match((await owner.requestReviewCommand(b.dir, [b.id], p.opts)).stdout, /only texts changed, so none is needed/);
  change(".agents/skills/x/SKILL.md");
  const second = await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.match(second.stdout, /Review 2 of at most 3/);
  assert.ok(second.stdout.includes(`Focus: only what changed since ${first}, and the points still open in the last review.`), second.stdout);
  answered(p);
  change("pdf.txt");
  assert.match((await owner.requestReviewCommand(b.dir, [b.id], p.opts)).stdout, /Review 3 of at most 3/);
  answered(p);
  change("pdf.txt");
  const fourth = await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.equal(fourth.code, 1);
  assert.match(fourth.stdout, /had 3 reviews.*\nNext: braid ask/);
  // Code nobody has seen is never delivered.
  const summary = join(scratch, "s2.md");
  writeFileSync(summary, "Done.\n");
  git(b.dir, "push", "-q");
  await assert.rejects(owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts), /changed since the last review: pdf\.txt/);
  assert.equal((await owner.requestReviewCommand(b.dir, [b.id, "--again"], p.opts)).code, 0);
});

test("a word its owner calls harmless in the log goes out, and the reviewer is told to look at it", async () => {
  const p = project();
  const b = await built(p);
  const report = join(b.dir, b.item, "report.md");
  writeFileSync(report, `${readFileSync(report, "utf8")}\nTried with Resolve 21.2.0.5.\n`);
  await assert.rejects(owner.requestReviewCommand(b.dir, [b.id], p.opts), /21\.2\.0\.5 may be harmless/);
  writeFileSync(join(b.dir, b.item, "log-2027-01-01-c0001111.md"), "## 2027-01-01 10:00Z\n\nPublic: 21.2.0.5, Resolve's version\n");
  const asked = await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.equal(asked.code, 0);
  assert.match(asked.stdout, /no private details, look whether that is true: 21\.2\.0\.5, Resolve's version/);
});

test("an answer counts only for the commit it names, so a late OK of the reviewer before lets no newer code through", async () => {
  const p = project();
  const b = await built(p);
  const summary = join(scratch, "named.md");
  writeFileSync(summary, "Done.\n");
  const deliver = () => owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts);
  const next = (path: string, text: string) => {
    write(b.dir, path, text);
    git(b.dir, "add", "-A");
    git(b.dir, "commit", "-q", "-m", "fix: it");
    resetGithubMemory();
  };
  const asked = await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  const old = pushed(p);
  assert.match(asked.stdout, new RegExp(`Begin your answer with OK or CHANGES and the commit you checked, like \\W+OK at ${old}`));
  next("pdf.txt", "two\n");
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  const now = pushed(p);
  assert.notEqual(now, old);
  answered(p, `OK at ${old}. Ran it; ${now} came in since`);
  answered(p, "OK, ran it");
  resetGithubMemory();
  await assert.rejects(deliver(), new RegExp(`doesn't name ${now}[^]*have it post its answer again`));
  next("docs/late.md", "late\n");
  assert.match((await owner.requestReviewCommand(b.dir, [b.id], p.opts)).stdout, /Only texts changed[^]*doesn't name[^]*wait for the reviewer/);
  // Of a range its end counts; and the pull request may have got a text since.
  answered(p, `OK. Looked only at ${old}..${now}.`);
  resetGithubMemory();
  assert.equal((await deliver()).code, 0);
});

test("a pull request is a draft until it is delivered, and again while work on it goes on; without drafts it is a plain one", async () => {
  const p = project();
  const b = await built(p);
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.deepEqual([...p.drafts], [21], "made as a draft");
  const summary = join(scratch, "draft.md");
  writeFileSync(summary, "Done.\n");
  answered(p);
  resetGithubMemory();
  assert.equal((await owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts)).code, 0);
  assert.deepEqual([...p.drafts], [], "delivered: may be merged");
  write(b.dir, "pdf.txt", "two\n");
  git(b.dir, "commit", "-q", "-am", "fix: it");
  resetGithubMemory();
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.deepEqual([...p.drafts], [21], "a draft again");

  const free = project();
  const f = await built(free);
  const gh = (root: string, args: readonly string[]) => (args.includes("--draft") ? { status: 1, stdout: "", stderr: "pull request create failed: GraphQL: Draft pull requests are not supported in this repository. (createPullRequest)" } : free.opts.gh(root, args));
  assert.match((await owner.requestReviewCommand(f.dir, [f.id], { ...free.opts, gh })).stdout, /^Pull request made: /);
  assert.deepEqual([free.bodies.length, free.drafts.size], [1, 0]);
});

test("where a workflow skips drafts the pull request is a plain one, and a draft made by hand is never merged on its skipped checks", async () => {
  const p = project("free");
  const b = await built(p);
  write(b.dir, ".github/workflows/ci.yml", "on: pull_request\njobs:\n  test:\n    if: ${{ !github.event.pull_request.draft }}\n");
  git(b.dir, "add", "-A");
  git(b.dir, "commit", "-q", "-m", "ci: skip drafts");
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.deepEqual([p.bodies.length, p.drafts.size], [1, 0], "made, and no draft");
  const summary = join(scratch, "skips.md");
  writeFileSync(summary, "Done.\n");
  const deliver = () => {
    resetGithubMemory();
    return owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts);
  };
  // Somebody makes it a draft: its checks were skipped, which GitHub shows as passed.
  p.drafts.add(21);
  Object.assign(p.prs.at(-1) ?? {}, { checks: "SKIPPED" });
  answered(p);
  await assert.rejects(deliver(), /is a draft, and ci\.yml skips drafts, so nothing was checked: mark it ready \(gh pr ready 21\)/);
  assert.equal(p.merges.length, 0);
  // New commits: it is ready before they are pushed, and stays no draft.
  write(b.dir, "pdf.txt", "two\n");
  git(b.dir, "commit", "-q", "-am", "fix: it");
  resetGithubMemory();
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  assert.equal(p.drafts.size, 0);
  Object.assign(p.prs.at(-1) ?? {}, { checks: "SUCCESS" });
  answered(p);
  assert.equal((await deliver()).code, 0);
  assert.deepEqual([p.merges.length, p.drafts.size], [1, 0]);
});

test("where a workflow skips drafts, a pull request marked ready by hand with its checks skipped is merged by the user only", async () => {
  const p = project("free");
  const b = await built(p);
  const summary = join(scratch, "skipped.md");
  writeFileSync(summary, "Done.\n");
  write(b.dir, ".github/workflows/ci.yml", "on: pull_request\njobs:\n  test:\n    if: ${{ !github.event.pull_request.draft }}\n");
  git(b.dir, "add", "-A");
  git(b.dir, "commit", "-q", "-m", "ci: skip drafts");
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  Object.assign(p.prs.at(-1) ?? {}, { checks: "SKIPPED" });
  answered(p);
  resetGithubMemory();
  const out = await owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts);
  assert.match(out.stdout, /^These checks were skipped, so the user merges it: verify\.$/m);
  assert.equal(p.merges.length, 0);
  const asked = loadRequests(p.root).filter((r) => r.id === b.id && r.kind === "review");
  assert.deepEqual(asked.map((r) => r.to ?? "user"), ["user"]);
  assert.match(asked[0]?.context ?? "", /\*\*These checks were skipped:\*\* verify\./);
  // Their yes merges it.
  resetGithubMemory();
  const head = asked[0]?.head ?? "";
  await answerOrChange(p.root, p.root, [asked[0]?.code ?? "", "Merge it", "--from", "user"], p.opts);
  await owner.deliverCommand(b.dir, [b.id, "--merge", head], b.dir, p.opts);
  assert.equal(p.merges.length, 1);

  // Without such a workflow a skipped check is the project's own choice.
  const q = project("free");
  const c = await built(q);
  await owner.requestReviewCommand(c.dir, [c.id], q.opts);
  Object.assign(q.prs.at(-1) ?? {}, { checks: "SKIPPED" });
  answered(q);
  resetGithubMemory();
  await owner.deliverCommand(c.dir, [c.id, "--file", summary], c.dir, q.opts);
  assert.equal(q.merges.length, 1);
});

test("a braid's owner is the thread that took it, until T3 says it is gone or archived", async () => {
  const p = project();
  await built(p);
  const t3 = (status: number, stdout: string, stderr = "") => () => Promise.resolve({ status, stdout, stderr });
  const at = (run: unknown) => standingOwner(p.root, run, "0003");
  assert.equal(await at(t3(0, JSON.stringify({ thread: { threadId: OWNER, status: "idle" } }))), OWNER);
  assert.equal(await at(t3(0, JSON.stringify({ thread: { threadId: OWNER, status: "idle", archivedAt: "2026-11-21T18:00:00Z" } }))), undefined);
  assert.equal(await at(t3(1, "", `Thread ${OWNER} was not found`)), undefined);
  await assert.rejects(at(t3(1, "", "connect ECONNREFUSED")), /doesn't say whether the thread of 0003 is still there: connect ECONNREFUSED/);
  assert.equal(await standingOwner(p.root, t3(1, "", "never asked"), "0009"), undefined, "nobody took it here");
});

test("a failed gate or check stops it, and a private detail in the summary is refused before anything is recorded", async () => {
  const p = project();
  const b = await built(p);
  const failed = await owner.requestReviewCommand(b.dir, [b.id], { ...p.opts, gate: () => Promise.resolve(2) });
  assert.match(failed.stdout, /The gate failed \(exit 2\); nothing was pushed\.\nNext: fix it/);
  assert.equal(p.bodies.length, 0);
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  answered(p);
  const summary = join(scratch, "s3.md");
  writeFileSync(summary, "See C:\\Users\\someone\\x.png\n");
  await assert.rejects(owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts), /the summary/);
  writeFileSync(summary, "Done.\n");
  (p.prs.at(-1) as { checks: string }).checks = "FAILURE";
  resetGithubMemory();
  const out = await owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts);
  assert.equal(out.code, 1);
  assert.match(out.stdout, /Next: find out why, fix it, then braid request-review/);
  assert.ok(!events(p.root, b.id).includes("accepted"));
});

test("a braid whose autonomy merges all is merged by its owner; another agent's braid isn't taken", async () => {
  const p = project("free");
  const b = await built(p);
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  answered(p);
  const summary = join(scratch, "s4.md");
  writeFileSync(summary, "Done.\n");
  // What came after the review: code stops it; a line in the braid's own log, committed or not, goes along.
  const log = readdirSync(join(b.dir, "braids")).filter((f) => f.startsWith(`${b.id}-`)).map((f) => `braids/${f}/log-2026-11-21-late.md`)[0] ?? "";
  write(b.dir, log, "Decided: one.\n");
  write(b.dir, "late.txt", "code\n");
  resetGithubMemory();
  await assert.rejects(owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts), /your folder isn't what the pull request has/);
  rmSync(join(b.dir, "late.txt"));
  git(b.dir, "add", "-A");
  git(b.dir, "commit", "-q", "-m", "docs: log");
  write(b.dir, log, "Decided: one.\nDecided: two.\n");
  resetGithubMemory();
  const out = await owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts);
  assert.equal(p.merges.length, 1, out.stdout);
  assert.match(p.show("main", log), /Decided: two\./);
  assert.deepEqual(loadRequests(p.root).filter((r) => r.id === b.id), []);
  assert.match(out.stdout, /that is the end/);

  p.setThreads([{ threadId: "mcp:launch:cccccccc-1", status: "running", title: "🧠 remote 0002 coordinator: T 0002", branch: "x", _at: "elsewhere" }]);
  resetGithubMemory();
  await assert.rejects(owner.takeCommand(p.root, ["2"], p.opts), /being worked on by another agent \(thread mcp:launch:cccccccc-1\)/);
  p.setThreads([]);
  const taken = await owner.takeCommand(p.root, ["2"], p.opts);
  assert.match(taken.stdout, /Pull request: u\/6 \(open\)[\s\S]*Next: read the newest comments on u\/6/);
  assert.equal(git(folderOf(taken), "branch", "--show-current"), "braid/0002-story");
  assert.match((await owner.takeCommand(p.root, ["2"], p.opts)).stdout, /0002 T 0002/, "taken again by the same agent");
});

test("braid programme pm finds the PM, also one that never said it is", async () => {
  const p = project();
  const pm = { ...p.opts, env: { ...process.env, T3CODE_THREAD_ID: PM } };
  await programmeRunCommand(p.root, ["take", "--new", "Invoice export"], p.root, pm);
  const title = `🧭 ${/Title of this thread: 🧭 (.+?) \(in T3/.exec((await programmeRunCommand(p.root, ["take", "invoice-export"], p.root, pm)).stdout)?.[1] ?? ""}`;
  const find = (threads: object[], down = false) => {
    const t3 = (_r: string, args: readonly string[]) => {
      const one = (threads as { threadId: string }[]).find((t) => t.threadId === args[2]);
      return Promise.resolve(down ? { status: 1, stdout: "", stderr: "down" } : args[1] === "list" ? ok({ threads }) : one === undefined ? { status: 1, stdout: "", stderr: "no such thread" } : ok({ thread: one }));
    };
    return programmeRunCommand(p.root, ["pm"], p.root, { ...p.opts, t3 });
  };
  const mine = { threadId: PM, title, link: "[PM](t3-thread://1)", status: "completed" };
  const other = { threadId: "b", title, link: "[Other](t3-thread://2)", status: "completed" };
  assert.match((await find([mine])).stdout, /Programme invoice-export: Invoice export\n {2}PM: \[PM\]\(t3-thread:\/\/1\), idle\nNext: nothing/);
  assert.match((await find([{ ...mine, archived: true }, other])).stdout, /PM: gone\. [^]*is archived\.\n {2}Another thread has the PM's title: \[Other\]\(t3-thread:\/\/2\)\nNext: if that thread is the PM, it runs braid programme take invoice-export/);
  assert.match((await find([{ ...other, title: "🧭 x pm: Something else" }])).stdout, /is not in T3\.\nNext: a new thread in the project's folder/);
  const down = await find([mine], true);
  assert.equal(down.code, 1);
  assert.match(down.stdout, /T3 can't be read/);
});

test("what the reviewer wants changed isn't merged without a look, a stranger's comment is no review, and a no is no yes", async () => {
  const p = project("free");
  const b = await built(p);
  const report = join(b.dir, b.item, "report.md");
  // A notice needs no answer, so an owner goes on; a question it waits for.
  const asks = (kind: string) => openRequest(p.root, { id: b.id, kind, text: `a ${kind}`, context: "", at: NOW.toISOString(), thread: null });
  asks("look");
  assert.doesNotMatch((await owner.takeCommand(p.root, [b.id], p.opts)).stdout, /waits for an answer/);
  writeFileSync(report, REPORT.replace("pressed it", "ran C:\\Users\\someone\\x.exe"));
  git(b.dir, "commit", "-q", "-am", "docs: report");
  await assert.rejects(owner.requestReviewCommand(b.dir, [b.id], p.opts), /report\.md would be published/);
  assert.equal(p.bodies.length, 0);
  writeFileSync(report, REPORT);
  git(b.dir, "commit", "-q", "-am", "docs: report again");
  await assert.rejects(owner.requestReviewCommand(b.dir, [b.id], p.opts), /report\.md in a commit of braid\/\S+ not pushed yet .*git commit --amend/, "the commit before still holds it");
  assert.deepEqual(p.gates, [], "said before the gate runs");
  git(b.dir, "reset", "-q", "--soft", "HEAD~2");
  await owner.requestReviewCommand(b.dir, [b.id], p.opts);
  const summary = join(scratch, "s6.md");
  writeFileSync(summary, "Done.\n");
  p.reviews.push({ body: "OK, looks fine", createdAt: NOW.toISOString(), url: "https://x/pr#c1", authorAssociation: "NONE" } as never);
  resetGithubMemory();
  await assert.rejects(owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts), /reviewer hasn't answered/);
  answered(p, `**Review of ${b.id} at ${pushed(p)}** \u2014 blocking`);
  const out = await owner.deliverCommand(b.dir, [b.id, "--file", summary], b.dir, p.opts);
  assert.equal(p.merges.length, 0, out.stdout);
  // The notice, which nobody acknowledged, blocked nothing and is still there.
  const notice = loadRequests(p.root).find((x) => x.id === b.id && x.kind === "look");
  assert.ok(notice);
  await answerOrChange(p.root, p.root, [notice.code, "--ack"], p.opts);
  const asked = loadRequests(p.root).find((x) => x.id === b.id);
  assert.match(asked?.context ?? "", /asked for changes:\*\* https:\/\/x\/pr#c9/);
  for (const [i, text] of ["Fix the button colour first, then merge it", "OK (but only after Monday)", `Merge #21 at ${asked?.head ?? ""} only after Monday`].entries()) {
    await answerOrChange(p.root, p.root, [i === 0 ? b.id : asked?.code ?? "", text, "--from", "user", ...(i === 0 ? [] : ["--change"])], p.opts);
    await assert.rejects(owner.deliverCommand(b.dir, [b.id, "--merge", asked?.head ?? ""], b.dir, p.opts), /which is no plain yes/, text);
  }
  assert.equal(p.merges.length, 0);
});

test("a strand's pull request finds its braid's branch on GitHub", async () => {
  const p = project();
  const dir = folderOf(await owner.takeCommand(p.root, ["--new", "Big one"], p.opts));
  assert.equal(git(dir, "status", "--porcelain"), "", "the brief is on the branch");
  newStrand(dir, ["3", "First part"]);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "docs(braids): strand");
  resetGithubMemory();
  const taken = await owner.takeCommand(p.root, ["3/A"], p.opts);
  const strand = folderOf(taken);
  const brief = join(strand, /^Brief: (\S+)/m.exec(taken.stdout)?.[1] ?? "");
  writeFileSync(brief, `${/^---\r?\n[\s\S]*?\n---\r?\n/.exec(readFileSync(brief, "utf8"))?.[0] ?? ""}${BODY}`);
  // The braid's branch is pushed with the strand's, so its commits are read too, and the refusal names it.
  write(dir, "braids/0003-big-one/log-x.md", "seen on 203.0.113.7\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "docs(braids): log");
  await assert.rejects(owner.requestPlaceCommand(strand, ["3/A"], p.opts), /log-x\.md in a commit of braid\/0003-big-one not pushed yet .*203\.0\.113\.7/);
  git(dir, "reset", "-q", "--hard", "HEAD~1");
  await owner.requestPlaceCommand(strand, ["3/A"], p.opts);
  assert.match(git(p.root, "ls-remote", "origin"), /refs\/heads\/braid\/0003-big-one\n[\s\S]*refs\/heads\/braid\/0003\/A-first-part/);

  // A merged strand moves the braid's branch on GitHub past the local copy.
  const merged = join(p.root, "..", "merged");
  git(p.root, "worktree", "add", "-q", "--detach", merged, "origin/braid/0003-big-one");
  write(merged, "other.txt", "one\n");
  git(merged, "add", "-A");
  git(merged, "commit", "-q", "-m", "Merge a strand");
  git(merged, "push", "-q", "origin", "HEAD:refs/heads/braid/0003-big-one");
  const tip = git(merged, "rev-parse", "HEAD");
  assert.equal((await owner.requestPlaceCommand(strand, ["3/A"], p.opts)).code, 0);
  assert.ok(git(p.root, "ls-remote", "origin", "refs/heads/braid/0003-big-one").startsWith(tip), "and stays as GitHub has it");
});

test("T3's own free checkout carries the braid; someone's checkout is left alone", async () => {
  const p = project();
  const mine = join(p.root, "..", "t3-made");
  git(p.root, "worktree", "add", "-q", "-b", "coordinator/0003-x", mine, "origin/main");
  const taken = await owner.takeCommand(mine, ["--new", "Here"], p.opts);
  assert.equal(git(mine, "branch", "--show-current"), "braid/0003-here");
  assert.ok(existsSync(join(mine, "braids/0003-here/brief.md")), taken.stdout);
  const other = join(p.root, "..", "someone");
  git(p.root, "worktree", "add", "-q", "-b", "feat/mine", other, "origin/main");
  const next = await owner.takeCommand(other, ["--new", "There"], p.opts);
  assert.equal(git(other, "branch", "--show-current"), "feat/mine");
  assert.match(folderOf(next), /000\d$/);
});

test("a programme: planned, started in order, delivered to its PM, the first braid merged by the user", async () => {
  const p = project();
  const pm = { ...p.opts, env: { ...process.env, T3CODE_THREAD_ID: PM } };
  const started: string[] = [];
  const starter = { free: () => Promise.resolve(2 - started.length), start: (n: string) => Promise.resolve({ link: null, warning: null, n: started.push(n) }), takeOver: (n: string) => Promise.resolve({ link: null, warning: null, n: takenOver.push(n) }), tell: () => Promise.resolve(false) };
  const takenOver: string[] = [];
  const run = (...args: string[]) => programmeRunCommand(p.root, args, p.root, { ...pm, starter });
  const plan = () => p.show("pm/invoice-export", "pm/invoice-export.md");

  assert.match((await run("take", "--new", "Invoice export")).stdout, /^Programme invoice-export: Invoice export\n/);
  await assert.rejects(run("take", "--new", "Invoice export"), /already a programme invoice-export/);
  write(scratch, "plan.md", "# Order\n\nFirst the PDF, needed by 12 January.\n");
  await run("log", "invoice-export", "--file", join(scratch, "plan.md"));
  await run("log", "invoice-export", "Only PDF, no XML");
  await run("log", "invoice-export", "Only PDF, no XML");
  write(scratch, "whole.md", plan());
  await assert.rejects(run("log", "invoice-export", "--file", join(scratch, "whole.md")), /whole plan file; --file replaces only/);
  assert.match((await run("limit", "invoice-export", "3")).stdout, /^At most 3 of invoice-export run at once now/);
  assert.match((await run("limit", "invoice-export", "3")).stdout, /that already/);
  assert.match(plan(), /^limit: 3$/m);
  await assert.rejects(run("limit", "invoice-export", "0"), /from 1 to 99/);
  await run("limit", "invoice-export", "2");
  assert.match(plan(), /## Plan\n\n### Order\n\nFirst the PDF, needed by 12 January\.\n\n## Decisions\n\n- 2026-11-21: Only PDF, no XML/);
  assert.equal(plan().match(/Only PDF, no XML/g)?.length, 1, "said once");

  write(scratch, "brief.md", "The invoice as PDF.\n\nFrom: https://tracker.example/214\n");
  const add = (title: string, ...more: string[]) => run("add-braid", "invoice-export", title, "--brief", join(scratch, "brief.md"), ...more);
  assert.match((await add("First: the PDF")).stdout, /^0003 First: the PDF is planned and last in the line/);
  assert.match((await add("First: the PDF")).stdout, /in the plan already/);
  assert.match((await add("Second", "--after", "3")).stdout, /^0004 Second .*waits until 0003 is merged/);
  await assert.rejects(add("Third", "--after", "9"), /no such braid/);
  assert.match(plan(), /rows:\n {2}- "P1 \| 0003 \| First: the PDF \| planned"\n {2}- P2 \| 0004 \| Second \| planned\nqueue:\n {2}- 0003 \S+\n {2}- 0004 /);

  write(scratch, "hand.md", "Waiting for the PDF.\n");
  await run("log", "invoice-export", "--hand-off", join(scratch, "hand.md"));
  assert.match((await run("log", "invoice-export", "--hand-off", join(scratch, "hand.md"))).stdout, /already/);
  assert.match((await run("take", "invoice-export")).stdout, /Hand-off of the PM before you \(2026-11-21T180500Z-limit\.md\):\nWaiting for the PDF\./);

  const go = await run("start-next", "invoice-export");
  assert.deepEqual(started, ["0003"], go.stdout);
  assert.match(go.stdout, /^0003 First: the PDF: started\.\nskipped 0004: .*0003.*\n/);
  assert.match((await run("take", "invoice-export")).stdout, /0004 Second: Planned, place 1 in the line/);

  // One setting for the programme and its braids: `careful` and no setting are the same as `steady`.
  const mine = async () => (resetGithubMemory(), /What you may decide[^]*?main: .*$/m.exec((await owner.takeCommand(p.root, ["3"], p.opts)).stdout)?.[0] ?? "");
  const pms = async () => /What you and the owners[^]*?main: .*$/m.exec((await run("take", "invoice-export")).stdout)?.[0] ?? "";
  assert.match(await mine(), /^What you may decide \(autonomy steady, with the programme invoice-export\):\n- Always the user's[^]*\n- Expensive .*: ask the user\.\n- The merge into main: the user's/);
  assert.match(await pms(), /\(autonomy steady\)[^]*: the user's\.\n- The merge into main: the user's/);
  programmeCommand(p.root, ["autonomy", "invoice-export", "free", "--by", "user"], NOW);
  assert.match(await mine(), /^What you may decide \(autonomy free, [^]*: yours too; log it, and tell the PM when it affects other braids\.\n- The merge into main: the PM's/);
  assert.match(await pms(), /\(autonomy free\)[^]*main: yours, except the programme's first braid/);
  const settings = join(folderOf(await owner.takeCommand(p.root, ["3"], p.opts)), "braids/0003-first-the-pdf/brief.md");
  const before = readFileSync(settings, "utf8");
  writeFileSync(settings, before.replace(/^delivery: .*$/m, "$&\nautonomy: steady"));
  git(dirname(settings), "commit", "-qam", "docs: stricter");
  assert.match(await mine(), /\(autonomy steady, /, "a braid's own setting may be stricter");
  writeFileSync(settings, before);
  git(dirname(settings), "commit", "-qam", "docs: as the programme");
  programmeCommand(p.root, ["autonomy", "invoice-export", "none", "--by", "user"], NOW);

  // The owner, in its own thread: the brief from the PM, the form for the rest, and when to tell the PM.
  resetGithubMemory();
  const taken = await owner.takeCommand(p.root, ["3"], p.opts);
  assert.match(taken.stdout, /The invoice as PDF\.[\s\S]*## Completion[\s\S]*This braid is part of a programme/);
  assert.match(taken.stdout, /- your question would change a rule of the project \(AGENTS\.md, BRAID\.md\), or its answer holds for other braids too; the PM brings it to the user/);
  const dir = folderOf(taken);
  const item = "braids/0003-first-the-pdf";
  const brief = join(dir, item, "brief.md");
  writeFileSync(brief, `${/^---\r?\n[\s\S]*?\n---\r?\n/.exec(readFileSync(brief, "utf8"))?.[0] ?? ""}${BODY.replace("- [ ]", "- [x]")}`);
  await owner.requestPlaceCommand(dir, ["3"], p.opts);
  // Back in the line after it has started, and its thread is gone: a new owner goes on with it.
  queueCommand(p.root, ["3", "--at", "1", "--programme", "invoice-export"], pm);
  assert.match((await run("start-next", "invoice-export")).stdout, /^0003 First: the PDF: goes on with a new owner, its thread was gone\./);
  assert.deepEqual([started, takenOver], [["0003"], ["0003"]]);
  write(dir, "pdf.txt", "one\n");
  write(dir, `${item}/report.md`, REPORT);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "feat: pdf");
  // The brief still names a PM of before: the plan's is asked.
  const withOld = join(dir, "braids", readdirSync(join(dir, "braids")).find((f) => f.startsWith("0003-")) ?? "", "brief.md");
  appendFileSync(withOld, "\nPM-run (thread mcp:launch:cccccccc-2345-4678-9abc-def012345678): security always ask.\n");
  git(dir, "commit", "-q", "-am", "docs: the PM of before");
  resetGithubMemory();
  await owner.requestReviewCommand(dir, ["3"], p.opts);
  answered(p);
  write(scratch, "s5.md", "Done.\n");
  resetGithubMemory();
  const sends: string[][] = [];
  const t3 = (r: string, args: readonly string[], input?: string) => (args[1] === "send" ? Promise.resolve(ok(sends.push([args[2] ?? "", input ?? ""]))) : p.opts.t3(r, args));
  const out = await owner.deliverCommand(dir, ["3", "--file", join(scratch, "s5.md")], dir, { ...p.opts, t3 });
  assert.deepEqual(sends.map((s) => s[0]), [PM], "the PM is woken at once");
  assert.match(sends[0]?.[1] ?? "", /^0003 .* is delivered and waits for you: \S+ braid programme take invoice-export says/);
  assert.match(out.stdout, /its PM merges it or brings it to the user/);
  const open = loadRequests(p.root).filter((r) => r.id === "0003");
  assert.deepEqual(open.map((r) => [r.kind, r.to, r.pm]), [["review", "pm", PM]], "the PM is found in the plan");
  assert.match((await run("take", "invoice-export")).stdout, /Waits for you:\n {2}\S+ \(0003\): review PR #21/);

  // A question of the owner wakes the PM too; one of a thread that took no braid, or an FYI, doesn't.
  sends.length = 0;
  const ask = (kind: string, thread: string) => openRequest(p.root, { id: "0003", kind, text: "Which format?", context: "Why.", at: NOW.toISOString(), thread, to: "pm", pm: PM });
  const wake = () => wakePm(dir, ["3", "x", "--to", "pm"], NOW, { ...p.opts, t3 });
  ask("question", "someone");
  ask("look", OWNER);
  assert.equal(await wake(), null);
  assert.deepEqual(sends, []);
  ask("question", OWNER);
  assert.equal(await wake(), null);
  assert.deepEqual(sends.map((s) => s[0]), [PM]);
  assert.match(sends[0]?.[1] ?? "", /^0003 asks you: Which format\? braid requests (\S+) prints it; answer with braid answer \1 "<your_answer>" --from pm\.$/);
  assert.match((await wakePm(dir, ["--to", "pm"], NOW, { ...p.opts, t3: () => Promise.resolve({ status: 1, stdout: "", stderr: "down" }) })) ?? "", /can't be reached \(down\)/);
  for (const r of loadRequests(p.root).filter((x) => x.text === "Which format?")) {
    withdrawCommand(p.root, [r.code, "--why", "test"]);
  }

  const head = open[0]?.head ?? "";
  resetGithubMemory();
  await assert.rejects(owner.deliverCommand(p.root, ["3", "--merge", head], p.root, pm), /first braid of pm\/invoice-export, and the user merges that one/);
  // Nor does its owner, before the PM brought it to the user; and after that the PM can't give the yes in the user's place.
  await assert.rejects(owner.deliverCommand(dir, ["3", "--merge", head], dir, p.opts), /it is with the PM \(.*braid answer/);
  forwardCommand(p.root, ["3", "--note", "fine"], pm);
  await assert.rejects(owner.deliverCommand(p.root, ["3", "--merge", head], p.root, pm), /it waits for the user/);
  assert.equal(p.merges.length, 0);

  // The user wants something else after all, while it waits for their merge: built, reviewed and brought again; the old yes is void.
  write(dir, "pdf.txt", "two\n");
  git(dir, "commit", "-q", "-am", "fix: as the user said");
  resetGithubMemory();
  await owner.requestReviewCommand(dir, ["3"], p.opts);
  answered(p);
  resetGithubMemory();
  await owner.deliverCommand(dir, ["3", "--file", join(scratch, "s5.md")], dir, p.opts);
  const newer = loadRequests(p.root).filter((r) => r.id === "0003");
  assert.deepEqual(newer.map((r) => [r.kind, r.to, r.head === head]), [["review", "pm", false]]);
  await assert.rejects(owner.deliverCommand(dir, ["3", "--merge", head], dir, p.opts));
  const head2 = newer[0]?.head ?? "";
  // A braid of the programme finished before the record held such events: then this is no first merge, and the autonomy decides.
  const aside = join(p.root, "..", "aside");
  git(p.root, "fetch", "-q", "origin");
  git(p.root, "worktree", "add", "-q", "--detach", aside, "origin/main");
  write(aside, "braids/0090-older/brief.md", "---\nid: '0090'\ntitle: Older\nstatus: Done\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nOld.\n");
  git(aside, "add", "-A");
  git(aside, "commit", "-q", "-m", "docs(braids): older");
  git(aside, "push", "-q", "origin", "HEAD:main");
  git(aside, "checkout", "-q", "--detach", "origin/pm/invoice-export");
  const planFile = join(aside, "pm/invoice-export.md");
  writeFileSync(planFile, readFileSync(planFile, "utf8").replace(/^rows:\r?\n/m, "$&  - P90 | 0090 | Older | done\n"));
  git(aside, "commit", "-q", "-am", "docs(pm): older");
  git(aside, "push", "-q", "origin", "HEAD:pm/invoice-export");
  git(p.root, "worktree", "remove", "--force", aside);
  git(p.root, "fetch", "-q", "origin");
  git(p.root, "merge", "-q", "--ff-only", "origin/main");
  resetGithubMemory();
  await assert.rejects(owner.deliverCommand(p.root, ["3", "--merge", head2], p.root, pm), /only merge: all lets the PM merge|runs on/);
  // Checks that a workflow skips for drafts never ran: that is the user's merge too.
  write(dir, ".github/workflows/ci.yml", "if: ${{ !github.event.pull_request.draft }}\n");
  Object.assign(p.prs.at(-1) ?? {}, { checks: "SKIPPED" });
  await assert.rejects(owner.deliverCommand(p.root, ["3", "--merge", head2], p.root, pm), /these checks were skipped: verify, so the user merges it \(a PM brings it to them: braid forward 0003 /);
  Object.assign(p.prs.at(-1) ?? {}, { checks: "SUCCESS" });
  rmSync(join(dir, ".github"), { recursive: true });
  forwardCommand(p.root, ["3", "--note", "now with two"], pm);
  await assert.rejects(owner.deliverCommand(dir, ["3", "--merge", "abcdef1"], dir, p.opts), /was never delivered/);
  sends.length = 0;
  await owner.deliverCommand(dir, ["3", "--merge", head2], dir, { ...p.opts, t3 });
  assert.equal(p.merges.length, 1);
  assert.deepEqual(sends, [[PM, "0003 First: the PDF is merged into main. Next: braid programme start-next invoice-export"]], "the PM hears of the free place");
  assert.match((await run("take", "invoice-export")).stdout, /Done: 0090 Older, 0003 First: the PDF/);
  await run("start-next", "invoice-export");
  assert.deepEqual(started, ["0003", "0004"], "what waited for it starts after its merge");
  // Its branch was made before that merge: take brings main in, once.
  const fourth = (await owner.takeCommand(p.root, ["4"], p.opts)).stdout;
  assert.match(fourth, /^Its branch was \d+ commits behind main; main is merged in now\.$/m);
  assert.match(fourth, /^Planned today\. Came into main since then:\n[\s\S]*ask the PM \(braid ask 0004 [\s\S]*\nNext: check the brief against what came in since \(above\); then /m);
  assert.ok(existsSync(join(/^Folder: (.+) \(work only there\)$/m.exec(fourth)?.[1] ?? "", "braids/0090-older/brief.md")));
  assert.doesNotMatch((await owner.takeCommand(p.root, ["4"], p.opts)).stdout, /behind main/);
});

test("a braid that doesn't start goes back to the front of the line", async () => {
  const p = project();
  const pm = { ...p.opts, env: { ...process.env, T3CODE_THREAD_ID: PM } };
  const starter = { free: () => Promise.resolve(2), start: () => Promise.reject(new Error("T3 is not running")), tell: () => Promise.resolve(false) };
  const run = (...args: string[]) => programmeRunCommand(p.root, args, p.root, { ...pm, starter });
  await run("take", "--new", "Plan B");
  write(scratch, "b.md", "x\n");
  const url = git(p.root, "remote", "get-url", "--push", "origin");
  git(p.root, "remote", "set-url", "--push", "origin", join(scratch, "nowhere"));
  await assert.rejects(run("add-braid", "plan-b", "One", "--brief", join(scratch, "b.md")), /can't push/);
  git(p.root, "remote", "set-url", "--push", "origin", url);
  assert.match((await run("add-braid", "plan-b", "One", "--brief", join(scratch, "b.md"))).stdout, /^0003 One is planned/, "the same braid, not a second one");
  const out = await run("start-next", "plan-b");
  assert.equal(out.code, 1);
  assert.match(out.stdout, /didn't start \(T3 is not running\) and is first in the line again/);
  assert.match(p.show("pm/plan-b", "pm/plan-b.md"), /queue:\n {2}- 0003/);
});

test("scratch: in BRAID.md moves the agents' own files, and one inside the project is never committed", () => {
  const p = project();
  const t = { number: "0003", letter: "B" };
  const say = (value: string) => writeFileSync(join(p.root, "BRAID.md"), `---\nscratch: ${value}\n---\n`);
  const home = p.opts.home;
  say("~/agents");
  assert.match(scratchFolder(p.root, p.root, t, p.opts, true), /[\\/]agents[\\/][^\\/]+[\\/]0003-B-review$/);
  say(join(home, "elsewhere"));
  const folder = scratchFolder(p.root, p.root, t, p.opts);
  assert.ok(folder.startsWith(join(home, "elsewhere")) && existsSync(folder));
  assert.deepEqual([dropScratch(p.root, "0003", p.opts), existsSync(folder)], [[], false]);
  say("temp");
  const inside = scratchFolder(p.root, p.root, t, p.opts);
  assert.equal(inside, join(p.root, "temp"));
  writeFileSync(join(inside, "try.log"), "x\n");
  assert.doesNotMatch(git(p.root, "status", "--porcelain"), /temp/);
  for (const bad of [".", "../out", ".git/x"]) {
    say(bad);
    assert.throws(() => scratchFolder(p.root, p.root, t, p.opts), /no folder inside the project/, bad);
  }
  say("braids");
  assert.throws(() => scratchFolder(p.root, p.root, t, p.opts), /"braids" holds files of the project/);
  assert.equal(existsSync(join(p.root, "braids", ".gitignore")), false);
  say("Braids");
  assert.throws(() => scratchFolder(p.root, p.root, t, p.opts), /"Braids" holds files of the project/, "another case is the same folder on Windows");
});

test("the page and the request's text from one summary", () => {
  assert.equal(owner.contextOf("All good."), "**What you have now:** All good.");
  const long = owner.contextOf(`## Part\n\n${"- a fact\n".repeat(900)}`);
  assert.ok(long.length <= 4000 && long.endsWith("on the result page in the chat."));
  assert.equal(owner.contextOf("**A:** b\n\n![shot](C:/x/y.png)"), "**A:** b");
  const html = htmlOf("| a | b |\n|---|---|\n| `<x>` | **2** |\n\n1. one\n2. two\n\n<script>", ".");
  assert.match(html, /<th>a<\/th>[\s\S]*<td><code>&lt;x&gt;<\/code><\/td><td><strong>2<\/strong><\/td>[\s\S]*<ol>\n<li>one<\/li>[\s\S]*&lt;script&gt;/);
  writeFileSync(join(scratch, "clip.mp4"), "x");
  assert.equal(htmlOf("![adding one](clip.mp4)", scratch), '<p>\n<video src="data:video/mp4;base64,eA==" aria-label="adding one" controls muted playsinline></video>\n</p>');
});
