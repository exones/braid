// The PM's commands of a programme: `braid programme take`, `add-braid`, `start-next`, `limit` and `log`. The plan (`pm/<slug>.md` on `pm/<slug>`) is
// written by them, never by hand, and braids start the way the board's Start does it. Like the owner's commands (src/commands/owner.ts) each
// may be run again without a second effect and ends with `Next:`.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { finished, parseBrief } from "../braids/brief.js";
import { fetchBranch, writeBranch } from "../braids/gitbranch.js";
import { addItem, addRow, parsePlan, planPath, type Plan } from "../braids/plan.js";
import { BY_PM, planBranch } from "../braids/planqueue.js";
import { checkPublicText } from "../braids/private-text.js";
import { ownerOf } from "../braids/owners.js";
import { mainCheckout } from "../braids/repo.js";
import { loadRequests, type Request } from "../braids/requests.js";
import { planRuns } from "../braids/sprinters.js";
import { titleRepoName } from "../braids/title.js";
import { handleOf } from "../braids/words.js";
import { workFolder } from "../braids/worktrees.js";
import { setSection, slugify } from "../braids/write.js";
import { readInputs } from "../board/inputs.js";
import { deriveBoard } from "../board/model.js";
import { readPlansSync } from "../board/plans.js";
import { runT3Slow, showAnswered, showThread, statusOf, type T3Runner } from "../board/t3.js";
import { recordStatuses } from "./braids.js";
import { repoSources, startAction, startOwner } from "./board.js";
import { parse, str } from "./edit.js";
import { answer, answerThere, checkoutFor, commitFolder, commitOf, firstLineOf, freshMain, git, me, must, push, requestOptions, type OwnerOptions, type OwnerResult } from "./owner-common.js";
import { pmMayDecide } from "./owner-autonomy.js";
import { makeBraid, sameName, type MadeBraid } from "./owner.js";
import { queueCommand } from "./queue.js";
import { UsageError } from "./usage-error.js";

/** What `start-next` needs of the running board's world: the free slots, and how a braid's agent is started or told to go on. */
export interface Starter {
  /** How many more braids may run under the programme's limit; null without a limit, 0 while it is held or paused. */
  free(slug: string): Promise<number | null>;
  /** A new thread for the braid, as the board's Start makes it; its link, and a warning when it runs on another model than BRAID.md's. */
  start(number: string): Promise<{ readonly link: string | null; readonly warning: string | null }>;
  /** A new owner for a started braid whose own thread is gone. */
  takeOver(number: string): Promise<{ readonly link: string | null; readonly warning: string | null }>;
  /** Sends the text to the braid's own thread; false when it has none. */
  tell(number: string, text: string): Promise<boolean>;
}

export type ProgrammeOptions = OwnerOptions & { readonly starter?: Starter };

const USAGE = `usage: braid programme take <programme_name>
       braid programme take --new "<short_title>"
       braid programme pm [<programme_name>]
       braid programme add-braid <programme_name> "<short_title>" --brief <brief_file> [--after <braid_id>]
       braid programme start-next <programme_name>
       braid programme limit <programme_name> <number>
       braid programme log <programme_name> "<text>" | --file <plan_file> | --hand-off <file>`;

export async function programmeRunCommand(root: string, args: readonly string[], cwd: string, opts: ProgrammeOptions = {}): Promise<OwnerResult> {
  const { positionals, values } = parse("braid programme", args, { new: { type: "string" }, brief: { type: "string" }, after: { type: "string" }, file: { type: "string" }, "hand-off": { type: "string" } });
  const [sub, name, text, ...more] = positionals;
  const title = str(values, "new");
  const brief = str(values, "brief");
  const after = str(values, "after");
  const file = str(values, "file");
  const handOff = str(values, "hand-off");
  const only = (...allowed: string[]): boolean => more.length === 0 && Object.keys(values).every((k) => allowed.includes(k));
  const slug = (name ?? "").replace(/^pm\//, "");
  if (sub === "take" && text === undefined && only("new") && (name === undefined) !== (title === undefined)) {
    return title === undefined ? await takeProgramme(root, slug, opts) : newProgramme(root, title, opts);
  }
  if (sub === "pm" && text === undefined && only()) {
    return await findPm(root, name === undefined ? null : slug, opts);
  }
  if (sub === "add-braid" && name !== undefined && text !== undefined && brief !== undefined && only("brief", "after")) {
    return await addBraid(root, slug, text, resolve(cwd, brief), after, opts);
  }
  if (sub === "start-next" && name !== undefined && text === undefined && only()) {
    return await startNext(root, slug, opts);
  }
  if (sub === "limit" && name !== undefined && text !== undefined && only()) {
    return setLimit(root, slug, text);
  }
  if (sub === "log" && name !== undefined && text === undefined && handOff !== undefined && only("hand-off")) {
    return logHandOff(root, slug, resolve(cwd, handOff), opts);
  }
  if (sub === "log" && name !== undefined && (text === undefined) !== (file === undefined) && only("file")) {
    return logProgramme(root, slug, text, file === undefined ? undefined : resolve(cwd, file), opts);
  }
  throw new UsageError(USAGE);
}

/** The plan as origin and this clone have it now; refused when there is none or it no longer runs. */
function planNow(root: string, slug: string): Plan {
  fetchBranch(root, planBranch(slug));
  const found = readPlansSync(root).find((p) => p.slug === slug);
  if (found === undefined) {
    throw new UsageError(`no programme ${slug}; the running ones: ${readPlansSync(root).filter((p) => planRuns(p.plan)).map((p) => p.slug).join(", ") || "none"}; nothing changed`);
  }
  if (found.plan === null) {
    throw new UsageError(`the plan of ${slug} can't be read (braid check --plan names the line); nothing changed`);
  }
  const { plan } = found;
  if (plan.state === "done" || plan.state === "stopped") {
    throw new UsageError(`programme ${slug} is ${plan.state}; nothing changed`);
  }
  return plan;
}

/** One change of the plan file, made on the newest copy, committed and pushed. `change` gives null when there is nothing to do. */
function editPlan(root: string, slug: string, message: string, change: (text: string, plan: Plan) => string | null): { readonly changed: boolean; readonly warning: string } {
  const path = planPath(slug);
  const out = writeBranch(
    root,
    planBranch(slug),
    (view) => {
      const text = view.readMany([path])[0] ?? null;
      if (text === null) {
        throw new UsageError(`pm/${slug} has no ${path}; nothing changed`);
      }
      const next = change(text, parsePlan(text, path));
      if (next === null || next === text) {
        return { files: new Map(), message: "" };
      }
      // A change that breaks the plan is refused here, before it is written.
      parsePlan(next, path);
      return { files: new Map([[path, next]]), message: `docs(pm): ${slug} ${message}${BY_PM}` };
    },
    { checkedOut: "remote" },
  );
  return { changed: out.commit !== null, warning: out.warning === null ? "" : `warning: ${out.warning}\n` };
}

const publicText = (root: string, slug: string, what: string, text: string): void => checkPublicText(root, `pm/${slug}`, [[what, text]], "nothing changed");

// ---------------------------------------------------------------- take

const threadTitleOf = (root: string, title: string): string => `Title of this thread: 🧭 ${titleRepoName(root)} pm: ${title} (in T3: t3_thread_update, unless it has it)`;

function newProgramme(root: string, title: string, opts: ProgrammeOptions): OwnerResult {
  const slug = slugify(title, "programme");
  publicText(root, slug, "the title", title);
  const base = freshMain(root);
  if (commitOf(root, `pm/${slug}`) !== null || commitOf(root, `origin/pm/${slug}`) !== null) {
    throw new UsageError(`there is already a programme ${slug}: braid programme take ${slug}; nothing was created`);
  }
  const text = `---
programme: ${slug}
title: ${JSON.stringify(title)}
goal: ${JSON.stringify(title)}
thread: ${me(opts) ?? ""}
limit: 2
state: running
hold:
next:
digest:
rows:
queue:
---
# ${title}

## Plan

## Decisions
`;
  const path = planPath(slug);
  parsePlan(text, path);
  // The branch starts from main, as every branch of the project does.
  git(root, "branch", "--no-track", `pm/${slug}`, base);
  const out = writeBranch(root, planBranch(slug), () => ({ files: new Map([[path, text]]), message: `docs(pm): ${slug} new programme${BY_PM}` }), { checkedOut: "remote" });
  return answer(
    [`Programme ${slug}: ${title}`, threadTitleOf(root, title), `Two braids run at once; braid programme limit ${slug} <number> changes that.`],
    `cut the goal into braids and ask the user: braid ask pm/${slug} ...; after the yes: braid programme log ${slug} --file <plan_file>, then braid programme add-braid ${slug} "<short_title>" --brief <brief_file> for each`,
    out.warning === null ? "" : `warning: ${out.warning}\n`,
  );
}

/** A section of the plan; its last `keep` lines when it is a long list. */
function section(text: string, name: string, keep = 60): string | null {
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => l.trim().toLowerCase() === `## ${name.toLowerCase()}`);
  if (at === -1) {
    return null;
  }
  const end = lines.findIndex((l, i) => i > at && /^#{1,2}\s/.test(l));
  const body = lines.slice(at + 1, end === -1 ? undefined : end).join("\n").trim().split("\n");
  const shown = body.length > keep ? [`(${body.length - keep} older lines left out)`, ...body.slice(-keep)] : body;
  return shown.join("\n").trim() === "" ? null : `\n${name}:\n${shown.join("\n")}`;
}

async function takeProgramme(root: string, slug: string, opts: ProgrammeOptions): Promise<OwnerResult> {
  const plan = planNow(root, slug);
  const mine = me(opts);
  let warning = "";
  if (mine !== null && plan.thread !== mine) {
    // One PM per programme: the board wakes the thread the plan names.
    const t3 = opts.t3 ?? runT3Slow;
    const before = plan.thread === null ? null : await showThread(t3, root, plan.thread);
    if (plan.thread !== null && before === null && (await showThread(t3, root, mine)) === null) {
      throw new UsageError(`T3 can't be read, so it isn't known whether the PM of ${slug} (thread ${plan.thread}) is at work; nothing was taken`);
    }
    if (before?.status === "running" || before?.status === "working") {
      throw new UsageError(`programme ${slug} has a PM at work (thread ${plan.thread ?? ""}); nothing was taken`);
    }
    warning = editPlan(root, slug, "another PM thread", (text) => text.replace(/^thread:.*$/m, `thread: ${mine}`)).warning;
  }
  const ref = `${commitOf(root, `origin/pm/${slug}`) === null ? "" : "origin/"}pm/${slug}`;
  const text = git(root, "show", `${ref}:${planPath(slug)}`).stdout;
  const status = recordStatuses(root);
  const requests = loadRequests(root);
  const here = plan.rows.filter((r) => r.state !== "dropped" && (r.braid === null || status.get(r.braid) !== "Dropped"));
  const isDone = (number: string | null): boolean => number !== null && status.get(number) === "Done";
  const on = (number: string | null): Request[] => (number === null ? [] : requests.filter((r) => r.id.slice(0, 4) === number));
  const withPm = (r: Request): boolean => r.to === "pm" && r.forwarded === undefined;
  const rows = here.filter((r) => !isDone(r.braid)).map((r) => {
    const place = plan.queue.findIndex((e) => e.braid === r.braid && r.braid !== null) + 1;
    const waits = on(r.braid).map((q) => `${handleOf(q)} waits for ${withPm(q) ? "you" : q.to === undefined || q.to === "user" || q.forwarded !== undefined ? "the user" : "its time"}`);
    return `  ${r.braid ?? r.row} ${r.title}: ${r.braid === null ? "no braid yet" : (status.get(r.braid) ?? r.state)}${place === 0 ? "" : `, place ${place} in the line`}${waits.length === 0 ? "" : `; ${waits.join(", ")}`}`;
  });
  const finishedRows = here.filter((r) => isDone(r.braid)).map((r) => `${r.braid ?? ""} ${r.title}`);
  const numbers = new Set(here.flatMap((r) => r.braid ?? []));
  const yours = requests.filter((r) => withPm(r) && numbers.has(r.id.slice(0, 4)));
  return answer(
    [
      `Programme ${slug}: ${plan.title}`,
      threadTitleOf(root, plan.title),
      plan.goal === plan.title ? null : `Goal: ${plan.goal}`,
      section(text, "Goal"),
      section(text, "Plan"),
      section(text, "Decisions"),
      newestHandOff(root, slug, ref),
      plan.hold === null ? null : `\nHeld since ${plan.hold.since}: ${plan.hold.words}`,
      rows.length === 0 ? "\nNo braid is open." : `\nBraids (at most ${plan.limit ?? "any number"} at once):\n${rows.join("\n")}`,
      finishedRows.length === 0 ? null : `Done: ${finishedRows.join(", ")}`,
      yours.length === 0 ? null : `\nWaits for you:\n${yours.map((r) => `  ${handleOf(r)} (${r.id}): ${r.text}`).join("\n")}`,
      `\n${pmMayDecide(root, plan.autonomy, (opts.now ?? (() => new Date()))())}`,
    ],
    plan.rows.length === 0 ? `cut the goal into braids and ask the user; then braid programme log ${slug} --file <plan_file>`
    : yours.length > 0 ? "what waits for you, the oldest first (braid requests <request_name> prints one)"
    : plan.queue.length > 0 ? `braid programme start-next ${slug}`
    : rows.length > 0 ? "end your turn; the board wakes you"
    : "all its braids are done: let a helper try the whole goal on main as a user would",
    warning,
  );
}

// ---------------------------------------------------------------- pm

/** The PM's title without the programme's: every PM thread of the project starts with it. */
const pmTitle = (root: string): string => `🧭 ${titleRepoName(root)} pm: `;

/** `braid programme pm`: where the PM of each running programme is. The plan names its thread; when that one is gone, a thread with the PM's title may be a PM that never ran `take`. */
async function findPm(root: string, slug: string | null, opts: ProgrammeOptions): Promise<OwnerResult> {
  const plans = slug === null ? readPlansSync(root).flatMap((p) => (planRuns(p.plan) ? [{ slug: p.slug, plan: planNow(root, p.slug) }] : [])) : [{ slug, plan: planNow(root, slug) }];
  if (plans.length === 0) {
    return answer(["No programme runs here."], 'braid programme take --new "<short_title>" starts one');
  }
  const t3 = opts.t3 ?? runT3Slow;
  const listed = await t3(root, ["thread", "list", "--project", mainCheckout(root), "--json"]);
  const rows = listed.error === undefined && listed.status === 0 ? rowsOf(listed.stdout) : null;
  if (rows === null) {
    return answer([...plans.map((p) => `${p.slug}: thread ${p.plan.thread ?? "not recorded"}, as its plan says`), "T3 can't be read, so it isn't known whether it is still there."], "the same again when T3 answers", "", 1);
  }
  const lines: string[] = [];
  const todo: string[] = [];
  for (const { slug: name, plan } of plans) {
    const own = plan.thread === null ? null : await showThread(t3, root, plan.thread);
    const there = own !== null && own.status !== "archived";
    const link = (id: string, title: string, url: string | null): string => url ?? `${title} (thread ${id})`;
    lines.push(`Programme ${name}: ${plan.title}`);
    lines.push(
      there ? `  PM: ${link(plan.thread ?? "", "", own.link)}, ${own.status === "running" ? "at work" : "idle"}`
      : plan.thread === null ? "  PM: none recorded"
      : `  PM: gone. The plan names thread ${plan.thread}, which is ${own === null ? "not in T3" : "archived"}.`,
    );
    // Only the programme's own title, so another programme's PM is never offered.
    const others = rows.filter((r) => r.id !== plan.thread && r.title === `${pmTitle(root)}${plan.title}`);
    lines.push(...others.map((r) => `  Another thread has the PM's title: ${link(r.id, r.title, r.link)}`));
    if (!there) {
      todo.push(others.length > 0 ? `if that thread is the PM, it runs braid programme take ${name}` : `a new thread in the project's folder with "Use the braid-pm skill for the programme ${name}" becomes its PM`);
    } else if (others.length > 0) {
      todo.push(`${name} has one PM, the first thread; to move it to the other, that one runs braid programme take ${name}`);
    }
  }
  return answer(lines, todo.length === 0 ? "nothing, the PM is there" : todo.join("; "));
}

/** The threads `t3 thread list --json` names that aren't archived; null when it can't be read. */
function rowsOf(stdout: string): { readonly id: string; readonly title: string; readonly link: string | null }[] | null {
  try {
    const raw: unknown = JSON.parse(stdout);
    const list: unknown = Array.isArray(raw) ? raw : (raw as { threads?: unknown } | null)?.threads;
    return (Array.isArray(list) ? (list as Record<string, unknown>[]) : []).flatMap((t) => {
      const id = t["threadId"] ?? t["id"];
      return typeof id !== "string" || typeof t["title"] !== "string" || statusOf(t) === "archived" ? [] : [{ id, title: t["title"], link: typeof t["link"] === "string" ? t["link"] : null }];
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- limit

/** How many braids of the programme may run at once. A lower limit stops nothing that runs. */
function setLimit(root: string, slug: string, given: string): OwnerResult {
  if (!/^[1-9]\d?$/.test(given)) {
    throw new UsageError(`the limit is a whole number of braids from 1 to 99; got: ${given}; nothing changed`);
  }
  planNow(root, slug);
  const out = editPlan(root, slug, `limit ${given}`, (text, plan) =>
    plan.limit === Number(given) ? null : /^limit:/m.test(text) ? text.replace(/^limit:.*$/m, `limit: ${given}`) : text.replace(/^state:/m, `limit: ${given}${text.includes("\r\n") ? "\r\n" : "\n"}state:`),
  );
  return answer([out.changed ? `At most ${given} of ${slug} run at once now. What runs goes on.` : "It is that already."], `braid programme start-next ${slug}`, out.warning);
}

// ---------------------------------------------------------------- log

function logProgramme(root: string, slug: string, text: string | undefined, file: string | undefined, opts: ProgrammeOptions): OwnerResult {
  planNow(root, slug);
  if (file !== undefined) {
    if (!existsSync(file)) {
      throw new UsageError(`can't read ${file}; nothing changed`);
    }
    // It becomes one section of the plan, so its own headings go one level down.
    const given = readFileSync(file, "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n");
    if (/^---\n[^]*?^programme:/m.test(given)) {
      throw new UsageError(
        'this is a whole plan file; --file replaces only the section "## Plan". The line, the limit and the decisions have their own commands: braid programme --help; nothing changed',
      );
    }
    const plan = given.replace(/^#{1,2}\s+/gm, "### ").trim();
    publicText(root, slug, "the plan", plan);
    const out = editPlan(root, slug, "plan", (t) => setSection(t, "Plan", plan));
    return answer([out.changed ? `The plan of ${slug} is on record.` : "It says that already."], `braid programme add-braid ${slug} "<short_title>" --brief <brief_file> for each braid, in order`, out.warning);
  }
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  if (line === "") {
    throw new UsageError(USAGE);
  }
  publicText(root, slug, "the text", line);
  const day = (opts.now ?? (() => new Date()))().toISOString().slice(0, 10);
  const item = `- ${day}: ${line}`;
  const out = editPlan(root, slug, "decision", (t) => (t.split(/\r?\n/).includes(item) ? null : addItem(t, "Decisions", item)));
  return answer([out.changed ? "On record." : "It says that already."], "go on", out.warning);
}

const handOffs = (slug: string): string => `pm/${slug}/handoffs`;

/** The newest hand-off of the PMs before, with its age in its name; null when none was written. */
function newestHandOff(root: string, slug: string, ref: string): string | null {
  const names = git(root, "ls-tree", "--name-only", `${ref}:${handOffs(slug)}`);
  const name = names.status !== 0 ? undefined : names.stdout.split(/\r?\n/).filter((n) => n.endsWith(".md")).sort().at(-1);
  return name === undefined ? null : `\nHand-off of the PM before you (${name}):\n${git(root, "show", `${ref}:${handOffs(slug)}/${name}`).stdout.trim()}`;
}

/** The hand-off the board asks for before it starts a fresh session: a file beside the plan, where the board looks for it. */
function logHandOff(root: string, slug: string, file: string, opts: ProgrammeOptions): OwnerResult {
  planNow(root, slug);
  if (!existsSync(file)) {
    throw new UsageError(`can't read ${file}; nothing changed`);
  }
  const text = readFileSync(file, "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n").trim();
  if (text === "") {
    throw new UsageError(`${file} is empty; nothing changed`);
  }
  publicText(root, slug, "the hand-off", text);
  const name = `${(opts.now ?? (() => new Date()))().toISOString().slice(0, 19).replaceAll(":", "")}Z-limit.md`;
  const out = writeBranch(
    root,
    planBranch(slug),
    (view) => {
      const last = view.paths().filter((p) => p.startsWith(`${handOffs(slug)}/`)).sort().at(-1);
      return last !== undefined && view.read(last)?.trim() === text ? { files: new Map(), message: "" } : { files: new Map([[`${handOffs(slug)}/${name}`, `${text}\n`]]), message: `docs(pm): ${slug} hand-off${BY_PM}` };
    },
    { checkedOut: "remote" },
  );
  return answer([out.commit === null ? "It says that already." : "On record; the next session gets it with braid programme take."], "end your turn", out.warning === null ? "" : `warning: ${out.warning}\n`);
}

// ---------------------------------------------------------------- add-braid

/** The braid an earlier try made and couldn't push or put into the plan: same name, same brief, in no plan. Null when there is none. */
function madeBefore(root: string, title: string, given: string, opts: ProgrammeOptions): MadeBraid | null {
  const slug = slugify(title, "braid");
  const number = sameName(root, slug);
  if (number === null || readPlansSync(root).some((p) => p.plan?.rows.some((r) => r.braid === number) === true)) {
    return null;
  }
  const folder = `braids/${number}-${slug}`;
  const branch = `braid/${number}-${slug}`;
  const ref = [branch, `origin/${branch}`].find((r) => commitOf(root, r) !== null);
  if (ref === undefined || !git(root, "show", `${ref}:${folder}/brief.md`).stdout.replace(/\r\n/g, "\n").includes(given)) {
    return null;
  }
  return { number, folder, branch, root: checkoutFor(root, workFolder(number, null), branch, ref, opts.env ?? process.env), stderr: "" };
}

async function addBraid(root: string, slug: string, title: string, file: string, after: string | undefined, opts: ProgrammeOptions): Promise<OwnerResult> {
  const plan = planNow(root, slug);
  if (!existsSync(file)) {
    throw new UsageError(`can't read the brief ${file}; nothing changed`);
  }
  const given = readFileSync(file, "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n").trim();
  if (given === "" || /^---\n/.test(given)) {
    throw new UsageError("the brief is the text alone, without front matter: the goal, what is decided and by whom, what is left out; nothing changed");
  }
  publicText(root, slug, "the brief", given);
  const next = `braid programme add-braid ${slug} for the next one, or braid programme start-next ${slug}`;
  const same = plan.rows.find((r) => r.title === title.replaceAll("|", "/") && r.state !== "dropped");
  if (same?.braid != null && !finished(recordStatuses(root).get(same.braid) ?? "Planned")) {
    return answer([`${same.braid} ${title} is in the plan already; nothing changed.`], next);
  }
  const first = after === undefined ? null : after.padStart(4, "0");
  if (first !== null && !plan.rows.some((r) => r.braid === first)) {
    throw new UsageError(`--after ${after ?? ""}: no such braid in pm/${slug}; nothing changed`);
  }

  const before = madeBefore(root, title, given, opts);
  const made = before ?? (await makeBraid(root, title, false, opts));
  const path = join(made.root, made.folder, "brief.md");
  const brief = /^##\s+Goal\s*$/m.test(given) ? given : `## Goal\n\n${given}`;
  const head = readFileSync(path, "utf8").trimEnd();
  const text = `${first === null ? head : head.replace(/^dependencies: .*$/m, `dependencies: ['${first}']`)}${before === null ? `\n\n${brief}` : ""}\n`;
  parseBrief(text, `${made.folder}/brief.md`, made.number);
  writeFileSync(path, text);
  commitFolder(made.root, made.folder, `docs(braids): plan ${made.number}`);
  push(made.root, made.branch);
  // Its owner gets a folder of its own, and Git lets a branch be checked out once.
  must(root, `can't remove the folder ${made.number} was made in`, "worktree", "remove", "--force", made.root);
  git(root, "branch", "-q", "-D", made.branch);

  const since = (opts.now ?? (() => new Date()))().toISOString();
  const out = editPlan(root, slug, `add ${made.number}`, (t, p) => {
    if (p.rows.some((r) => r.braid === made.number)) {
      return null;
    }
    // An older plan may hold its place already, as a row without a braid.
    const row = p.rows.find((r) => r.braid === null && r.state !== "dropped" && r.title === title.replaceAll("|", "/"))?.row ?? `P${Math.max(0, ...p.rows.map((r) => Number(r.row.slice(1)))) + 1}`;
    return addRow(t, { row, braid: made.number, title, state: "planned" }, [...p.queue, { braid: made.number, since }]);
  });
  return answer([`${made.number} ${title} is planned and last in the line of ${slug}${first === null ? "" : `; it waits until ${first} is merged`}.`, answerThere(brief)], next, `${made.stderr}${out.warning}`);
}

// ---------------------------------------------------------------- start-next

/**
 * The thread that took the braid, while T3 still has it. The thread list finds an owner by its title only, and one that took the braid in
 * a thread of another name would get a second owner beside it.
 */
export async function standingOwner(root: string, t3: T3Runner, number: string): Promise<string | undefined> {
  const thread = ownerOf(root, number);
  if (thread === null) {
    return undefined;
  }
  const r = await t3(root, ["thread", "show", thread, "--json"]);
  if (!showAnswered(r)) {
    throw new UsageError(`T3 doesn't say whether the thread of ${number} is still there: ${r.stderr.trim().split("\n")[0] || r.error?.message || "no answer"}`);
  }
  if (r.status !== 0) {
    return undefined; // T3 has no such thread any more
  }
  const shown = JSON.parse(r.stdout) as Record<string, unknown>;
  return statusOf((shown["thread"] ?? shown) as Record<string, unknown>) === "archived" ? undefined : thread;
}

/** The real starter: one read of the board's inputs for the slots, and the board's own Start. */
function boardStarter(root: string, opts: ProgrammeOptions): Starter {
  const t3 = opts.t3 ?? runT3Slow;
  const src = repoSources(root, undefined, t3);
  let coordinators: (number: string) => string | undefined = () => undefined;
  let unread: string | null = null;
  return {
    async free(slug) {
      const { braids, github, t3: read, sig, start } = await readInputs(src);
      unread = read.status.state === "ok" ? null : read.status.reason;
      coordinators = (n) => (read.coordinators?.get(n) ?? read.idleCoordinators?.get(n))?.id;
      const card = deriveBoard(src.repo, braids, github, read, sig, start).board.programmes.find((p) => p.slug === slug);
      return card === undefined || card.held !== null || card.paused ? 0 : card.limit === null ? null : Math.max(0, card.limit - card.running);
    },
    async start(number) {
      const out = (await startAction(src, root, t3)({ id: number })) as { link: string | null; warning: string | null };
      return { link: out.link, warning: out.warning };
    },
    takeOver: (number) => startOwner(src, root, t3, number),
    async tell(number, text) {
      if (unread !== null) {
        throw new UsageError(`T3's threads can't be read: ${unread}`);
      }
      const thread = coordinators(number) ?? (await standingOwner(root, t3, number));
      if (thread === undefined) {
        return false;
      }
      const sent = await t3(root, ["thread", "send", thread, text]);
      if (sent.error !== undefined || sent.status !== 0) {
        throw new UsageError(sent.stderr.trim().split("\n")[0] || sent.error?.message || "t3 failed");
      }
      return true;
    },
  };
}

/** Starts as many braids of the line as the programme's limit and the places allow; the line itself says why one stays. */
async function startNext(root: string, slug: string, opts: ProgrammeOptions): Promise<OwnerResult> {
  const plan = planNow(root, slug);
  const waits = (lines: readonly string[], stderr = "", code = 0): OwnerResult => answer(lines, "end your turn; the board wakes you", stderr, code);
  if (plan.hold !== null) {
    return waits([`${slug} is held: ${plan.hold.words}. Nothing was started.`]);
  }
  if (plan.queue.length === 0) {
    return waits(["The line is empty; nothing was started."]);
  }
  const starter = opts.starter ?? boardStarter(mainCheckout(root), opts);
  const free = await starter.free(slug);
  if (free === 0) {
    return waits([`${plan.limit ?? 0} braids may run at once and no more fits now (or the programme is paused); nothing was started.`]);
  }
  const lines: string[] = [];
  let stderr = "";
  // A line without a limit ends by itself: every take removes one.
  for (let i = 0; i < (free ?? plan.queue.length); i++) {
    const taken = queueCommand(root, ["--take", "--programme", slug], requestOptions(opts));
    const number = taken.stdout.trim();
    if (number === "") {
      lines.push(...taken.stderr.trim().split("\n"));
      break;
    }
    const title = plan.rows.find((r) => r.braid === number)?.title ?? "";
    const go = /send its coordinator "([^]*)"\n/.exec(taken.stderr)?.[1];
    try {
      const begun = /^continue /m.test(taken.stderr);
      if (begun && go !== undefined && (await starter.tell(number, go))) {
        lines.push(`${number} ${title}: told to go on.`);
        continue;
      }
      const out = await (begun ? starter.takeOver(number) : starter.start(number));
      lines.push(`${number} ${title}: ${begun ? "goes on with a new owner, its thread was gone" : "started"}${out.link === null ? "" : `, ${out.link}`}.`);
      stderr += out.warning === null ? "" : `warning: ${number}: ${out.warning}\n`;
    } catch (error) {
      queueCommand(root, [number, "--at", "1", "--programme", slug], requestOptions(opts));
      return waits([...lines, `${number} ${title} didn't start (${firstLineOf(error)}) and is first in the line again. If its thread is there all the same, take it out: braid unqueue ${number}`], stderr, 1);
    }
  }
  return waits(lines, stderr);
}
