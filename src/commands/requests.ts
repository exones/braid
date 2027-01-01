// `braid handover`, `braid ask`, `braid answer`, `braid withdraw` and `braid requests`: the coordinator
// records that it needs someone (a request), and closes it again. The record is src/braids/requests.ts.
import { markNoChange, noteOldCopy } from "../trace/nochange.js";
import { gitSync } from "../braids/gitio.js";
import { threadShort } from "../braids/logs.js";
import { braidAt, loadKnownBraids } from "../braids/branches.js";
import { fetchBranch, fetchBranchAsync, git } from "../braids/gitbranch.js";
import { readFileSync } from "node:fs";
import { BOLD, kindWord } from "../board/question-list.js";
import { statusWord } from "../braids/brief.js";
import { holdsAt } from "../braids/holds.js";
import { reasonOf } from "../braids/pauses.js";
import { acknowledgeEnding, addEvent, age, askerOf, BRAID_TO, isQueued, closing, CODE, CONTEXT_MAX, conditionEnding, dismissEnding, endRequest, endRequestAsync, OPTION_LETTERS, optionAnswer, optionLines, forwardRequest, handleOf, resolveName, isT3Request, isTimedWait, isWait, holding, KINDS, loadRecord, loadRecordAsync, loadRequests, openRequest, outcomeOf, programmeOf, REQUESTS, REQUESTS_BRANCH, unblocksOf, viewAll, type Asker, type Conditions, type Ending, type Kind, type PrNow, type Request, type Tell, type Who } from "../braids/requests.js";
import { checkPublicText, type PublicField } from "../braids/private-text.js";
import { loadBraids, type Braid } from "../braids/store.js";
import { loadLifecycle, loadLifecycleAsync, viewLifecycle, withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import { fetchBranchCached } from "../board/fetchcache.js";
import { readCacheMs } from "../board/ghcache.js";
import { readGithub, readPrStates, runGh, type GhRunner, type PullRequest } from "../board/github.js";
import { answerFacts, type AnswerFacts, type FactReads } from "../board/answerfacts.js";
import { mainCheckout, runT3, showThread, type T3Runner } from "../board/t3.js";
import { normPath } from "../braids/worktrees.js";
import { clock } from "../board/pause.js";
import { actWord } from "../board/record.js";
import { readPlansSync } from "../board/plans.js";
import { braidDoneOn, followerOf } from "../board/wake.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { ciAll, ciChecks } from "./coordinate.js";
import { checksProblem, checksRefusal, view } from "./done.js";
import { find, parse, readText, str } from "./edit.js";
import { mainBranch } from "./start.js";
import { loadReviews, recordReview, type ChildRole } from "../braids/reviews.js";
import { planRuns, sprinterLinks } from "../braids/sprinters.js";
import { recapCommand } from "./facts.js";
import { programmeSnoozedLine } from "./snoozed-line.js";
import { viewSnoozes, type SnoozesRead } from "../braids/snoozes.js";
import type { BranchView } from "../braids/gitbranch.js";
import type { SignIn } from "../t3/live.js";

/** Refuses a command's texts that name a private detail, before anything is written (0093/B). A lone option letter names nothing, so it always passes. */
const publicText = (root: string, fields: readonly PublicField[], nothing = "nothing changed"): void => checkPublicText(root, REQUESTS_BRANCH, fields, nothing);

/** A push that didn't happen: the request is on the local branch, and the next write pushes it. */
const warned = (warning: string | null): string => (warning === null ? "" : `warning: ${warning}\n`);

export interface RequestOptions {
  /** Where `braid ask` prints what it can say before it reads GitHub; without it that is part of what it returns. */
  readonly say?: (text: string) => void;
  readonly gh?: GhRunner;
  /** The clock, for ages; replaced in tests. */
  readonly now?: () => Date;
  /** The environment, for the T3 thread a command runs in; replaced in tests. */
  readonly env?: NodeJS.ProcessEnv;
  /** Where warnings go (standard error); replaced in tests. */
  readonly warn?: (line: string) => void;
}

export function threadOf(values: Parameters<typeof str>[0]): string | null {
  const thread = str(values, "thread");
  if (threadShort(thread) === null) {
    throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${thread ?? ""}`);
  }
  return thread ?? null;
}

/** The thread this command runs in, as the host gives it to an agent (T3 sets `T3CODE_THREAD_ID`); null outside one. */
export function hostThread(opts: RequestOptions): string | null {
  const id = (opts.env ?? process.env)["T3CODE_THREAD_ID"];
  return id === undefined || id === "" || threadShort(id) === null ? null : id;
}

/** A request that opened with something missing says so loudly on standard error. */
const loud = (opts: RequestOptions, line: string): void => (opts.warn ?? ((text: string) => void process.stderr.write(text)))(`WARNING: ${line}\n`);

/** The refusal of a request or handover without context: whoever answers it may come from another project, without the chat. */
const needsContext = (command: string): string => `${command}: a request needs context: give --context-file <file>|- (or --context <text>) with the project and programme, the item in plain words, what is asked and why, what was checked and what the answer unblocks, readable without the chat and with no local paths, user names or host names; nothing opened`;

/** The longest context that may stay one block; a longer one needs parts that open with a bold label. */
const CONTEXT_PLAIN_MAX = 400;

/** The refusal of a long context without parts, with the layout to copy. */
const needsParts = (command: string, length: number): string => `${command}: the context has ${length} characters and no bold label; past ${CONTEXT_PLAIN_MAX} it is written in short parts, each opening with one, lists for more than two facts; nothing opened. Write it like this:

**Where**: <the project and programme; the item in plain words>

**What this is about**: <what is asked and why>

**What was checked**:
- <fact>
- <fact>

**What your answer unblocks**: <what happens next>`;

/** A bold label opening a part: the first thing of a line, after a list marker too. */
const BOLD_LABEL = new RegExp(`^[ \\t]*(?:(?:[-*+]|\\d+\\.)[ \\t]+)?${BOLD}`, "m");

/** A request without an asking thread opens all the same (a person may ask from a terminal), said loudly on standard error. */
function warnNoThread(opts: RequestOptions, handle: string, id: string, again: string): void {
  loud(opts, `${handle} (${id}) names no asking thread, so no one is woken when it is answered. A request can't gain a thread later: if an agent waits for it, ${again}`);
}

/** The braid's exception line names its PM: `PM-run (thread <id>)`. */
const PM_RUN = /PM-run \(thread ([^\s)]+)\)/;

/**
 * Braid `number` wherever braid can see it: this checkout, its braid and plan branches (as `braid view`),
 * then `origin/<main>`, where a merged story is after its branch is gone and before this checkout pulls it.
 */
function braidOf(root: string, number: string): Braid | undefined {
  return loadKnownBraids(root, number).find((b) => b.number === number) ?? braidAt(root, `origin/${mainBranch(root)}`, number) ?? undefined;
}

/**
 * Braid `number` when this checkout has it, with no `git` process: enough to say that an item exists, which is all most
 * request commands ask. Undefined when it isn't here or a brief can't be read; `braidOf` then looks on the branches.
 */
function braidHere(root: string, number: string): Braid | undefined {
  try {
    return loadBraids(root).find((b) => b.number === number);
  } catch {
    return undefined;
  }
}

/** The PM's thread: named by the braid's brief (`PM-run (thread <id>)`), its sprinter's launch, or the running programme it is a row of; null without one. */
export function pmOfBraid(root: string, id: string): string | null {
  const braid = braidOf(root, id.slice(0, 4));
  if (braid === undefined) {
    return null;
  }
  // The brief's line wins; else the PM a sprinter of the braid was launched under (0134), the newest launch when several.
  const named = PM_RUN.exec(braid.brief.body)?.[1] ?? sprinterLinks(loadReviews(root)).get(braid.number)?.pm;
  // Neither says it: the running programme whose rows hold the braid, as the board ties it (`braid take` writes no such line).
  return named ?? readPlansSync(root).find((p) => planRuns(p.plan) && p.plan.rows.some((r) => r.braid === braid.number && r.state !== "dropped"))?.plan?.thread ?? null;
}

/**
 * `--to user|pm|<braid number>`: whom the request is for. `pm` needs the PM's thread: from the braid's
 * `PM-run (thread <id>)` line, else from its sprinter's launch record; it fails (opening nothing) without
 * either. A braid number is another braid's coordinator, stored as the number; nothing routes it yet.
 */
function addressee(root: string, values: Parameters<typeof str>[0], id: string): { to?: string; pm?: string } {
  const to = str(values, "to");
  if (to === undefined || to === "user") {
    return {};
  }
  if (/^\d{1,4}$/.test(to)) {
    const number = to.padStart(4, "0");
    if (braidHere(root, number) === undefined && braidOf(root, number) === undefined) {
      throw new UsageError(`${id} not opened: --to ${to}: no braid ${number}; nothing changed`);
    }
    return { to: number };
  }
  if (to !== "pm") {
    throw new UsageError(`--to is user, pm or a braid number; got: ${to}`);
  }
  const pm = pmOfBraid(root, id);
  if (pm === null) {
    throw new UsageError(`${id} not opened: --to pm needs the PM's thread: braid ${id.slice(0, 4)}'s brief has no "PM-run (thread <id>)" line and no sprinter of it was launched under a PM (braid launch --role sprinter --thread <pm>), and no running programme has it in its rows; nothing changed`);
  }
  return { to: "pm", pm };
}

/** `--done-when answered|pr:<n>|braid:<number>|time:<iso>`, normalised; `answered` when not given. */
function doneWhenFlag(values: Parameters<typeof str>[0]): string {
  const raw = str(values, "done-when");
  if (raw === undefined || raw === "answered") {
    return "answered";
  }
  const pr = /^pr:#?(\d+)$/.exec(raw);
  if (pr !== null) {
    return `pr:${Number(pr[1])}`;
  }
  const braid = /^braid:(\d{1,4})$/.exec(raw);
  if (braid !== null) {
    return `braid:${(braid[1] ?? "").padStart(4, "0")}`;
  }
  const time = /^time:(.+)$/.exec(raw)?.[1];
  if (time !== undefined && /^\d{4}-\d{2}-\d{2}/.test(time) && !Number.isNaN(Date.parse(time))) {
    return `time:${new Date(time).toISOString()}`;
  }
  throw new UsageError(`--done-when is answered, pr:<n>, braid:<number> or time:<iso>; got: ${raw}`);
}

/**
 * The item's id (`0015` or `0015/C`), checked against the braids braid can see (`braidOf`); an id the
 * record already has requests for is known too, though its braid is out of sight here.
 */
export function itemId(root: string, raw: string | undefined, command: string): string {
  const number = raw === undefined ? undefined : /^(\d{1,4})(?:\/|$)/.exec(raw)?.[1]?.padStart(4, "0");
  const here = number === undefined ? undefined : braidHere(root, number);
  if (here !== undefined) {
    try {
      return find([here], raw, command).item.brief.id;
    } catch {
      // A strand this checkout doesn't have yet: the branches may.
    }
  }
  const braid = number === undefined ? undefined : braidOf(root, number);
  try {
    return find(braid === undefined ? [] : [braid], raw, command).item.brief.id;
  } catch (error) {
    const id = raw !== undefined && /^\d{1,4}(?:\/[A-Za-z]{1,2})?$/.test(raw) ? normaliseId(raw) : null;
    if (id !== null && loadRecord(root).requests.some((r) => r.id === id)) {
      return id;
    }
    throw error;
  }
}

/**
 * `braid review <id> --thread <thread id>`, run by the coordinator right after it launched the reviewer as a T3 subagent: records the
 * thread with the folder and branch T3 gives for it at that moment (`t3 thread show`: `worktreePath`, `branch`), so the board and
 * `braid status` count it as the item's reviewer while it runs, and `braid clean` removes that checkout after the merge without asking
 * T3 again. When T3 has no folder for it yet, or can't be read, the thread is recorded without one and `braid clean` asks T3 later.
 * A checkout that isn't the child's own (`notOwn`, or a research child's) is not recorded as one; the thread is, so the board still sees it.
 */
export async function reviewCommand(root: string, args: readonly string[], opts: RequestOptions & { readonly t3?: T3Runner; readonly signIn?: SignIn | null } = {}): Promise<string> {
  const { positionals, values } = parse("braid review", args, { thread: { type: "string" } });
  const thread = str(values, "thread");
  if (positionals.length !== 1 || thread === undefined) {
    throw new UsageError("usage: braid review <id> --thread <thread id>  (the reviewer's child thread id, from delegate_task; a PM's checker: braid review pm/<slug> --thread <thread id>)");
  }
  threadOf(values);
  // A PM's live checker is recorded on its programme (`pm/<slug>`): T3 lists no subagent threads, so this is how the board sees it run (0071/C).
  const pm = /^pm\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(positionals[0] ?? "");
  const id = pm ? (positionals[0] ?? "") : itemId(root, positionals[0], "braid review");
  return recordChild(root, id, thread, "review", pm, opts);
}

/**
 * How a child thread is read: over the stored sign-in first, the `t3` command line when that gives no answer (0097/N). "T3 doesn't know
 * the thread" is an answer and starts no `t3` process; a refused or unanswered read is not.
 */
async function signedFirst(opts: { readonly t3?: T3Runner; readonly signIn?: SignIn | null }): Promise<T3Runner> {
  // Loaded here: of the request commands only recording a child reads T3 over the sign-in.
  const { defaultSignIn, signedShowRunner } = await import("../t3/read.js");
  const commandLine = opts.t3 ?? runT3;
  const signIn = defaultSignIn(opts.signIn, opts.t3);
  if (signIn === null) {
    return commandLine;
  }
  // The signed runner asks the command line itself when there is no sign-in: its answer, also "no answer", isn't asked for twice.
  let asked = 0;
  const signed = signedShowRunner(signIn, (...call) => {
    asked += 1;
    return commandLine(...call);
  });
  return async (root, args, input, options) => {
    const before = asked;
    const answer = await signed(root, args, input, options);
    return asked === before && answer.status === null && answer.error !== undefined ? commandLine(root, args, input, options) : answer;
  };
}

/**
 * Why a checkout T3 gives for a child isn't its own. `refuse` when the folder is another thread's: the main checkout, the caller's, another recorded
 * thread's (its own or the one it keeps) or its parent's (0159/A); `kept` when only the branch is theirs: the branch checked out in the main checkout
 * or the caller's, another record's branch, or the parent's. Null when it is the child's own.
 */
async function notOwn(run: T3Runner, root: string, thread: string, parent: string | null, folder: string, branch: string | null): Promise<{ readonly refuse: string } | { readonly kept: string } | null> {
  const f = normPath(folder);
  const dirs = [[mainCheckout(root), "the main checkout"], [root, "the caller's own checkout"]] as const;
  for (const [dir, name] of dirs) {
    if (f === normPath(dir)) {
      return { refuse: name };
    }
  }
  const records = loadReviews(root).filter((r) => r.thread !== thread);
  const holder = records.find((r) => [r.folder, r.kept?.folder].some((x) => x != null && normPath(x) === f));
  if (holder !== undefined) {
    return { refuse: `the checkout of ${holder.role ?? "review"} thread ${holder.thread} of ${holder.id}` };
  }
  const p = parent === null ? null : await showThread(run, root, parent);
  if (p?.worktreePath != null && normPath(p.worktreePath) === f) {
    return { refuse: `its parent thread ${parent}'s checkout` };
  }
  for (const [dir, name] of dirs) {
    if (branch !== null && git(dir, ["symbolic-ref", "--short", "-q", "HEAD"]).stdout.trim() === branch) {
      return { kept: `${name} is on its branch ${branch}` };
    }
  }
  const other = branch === null ? undefined : records.find((r) => r.branch === branch);
  if (other !== undefined) {
    return { kept: `thread ${other.thread} is recorded with that checkout or branch` };
  }
  return branch !== null && p?.branch === branch ? { kept: `its parent thread ${parent} has the same checkout or branch` } : null;
}
/** Records a child thread of the item with its role and the checkout T3 gives for it (`braid review`, `braid launch --child`). */
export async function recordChild(root: string, id: string, thread: string, role: ChildRole, pm: boolean, opts: RequestOptions & { readonly t3?: T3Runner; readonly signIn?: SignIn | null; readonly pmThread?: string } = {}): Promise<string> {
  const at = (opts.now ?? (() => new Date()))();
  // A researcher and a sprinter are launched `shared`: T3 gives the parent's checkout as its folder, which is not the child's to remove.
  const shared = role === "research" || role === "sprinter";
  const run = await signedFirst(opts);
  const where = await showThread(run, root, thread);
  const folder = pm ? null : (where?.worktreePath ?? null);
  const branch = where?.branch ?? null;
  const own = folder === null || shared ? null : await notOwn(run, root, thread, where?.parent ?? null, folder, branch);
  if (own !== null && "refuse" in own) {
    // A child recorded with another thread's folder would have braid clean remove that folder after the merge (0159/A): refused, nothing recorded.
    throw new UsageError(
      `T3 gives ${role} thread ${thread} the checkout ${folder}, which is ${own.refuse}: nothing was recorded. A ${role === "review" ? "reviewer" : role} needs a checkout of its own (delegate_task with isolation: worktree); a shared researcher is no review: braid launch ${id} --role research --child ${thread}`,
    );
  }
  const why = folder === null ? null : shared ? `${role === "sprinter" ? "a sprinter" : "a research child"} shares its parent's checkout` : own === null ? null : own.kept;
  const added = recordReview(root, id, thread, at.toISOString(), folder === null ? null : why === null ? { folder, branch } : { kept: { folder, why } }, role, opts.pmThread ?? null);
  let what: string;
  if (shared) {
    what = "shared checkout: no folder or branch recorded";
  } else if (folder === null) {
    what = `no checkout yet (${where === null ? "T3 doesn't know the thread or can't be read" : "T3 gives no folder"}); braid clean will ask T3`;
  } else if (why !== null) {
    what = `no folder or branch recorded; braid clean keeps checkout ${folder}: ${why}`;
  } else {
    what = `checkout ${folder}${branch === null ? "" : `, branch ${branch}`}`;
  }
  return `${id}: ${role} thread ${thread} ${added ? "recorded" : "already recorded"} (${what})
`;
}

/** The record as the write that opens a request finds it (before it), for what the command prints: no second read of it after (0097/C, 0097/H). */
interface Seen {
  readonly snoozes: SnoozesRead;
  readonly requests: readonly Request[];
  readonly lifecycle: ReadonlyMap<string, Lifecycle>;
}

function recordSeen(): { readonly peek: (view: BranchView) => void; readonly read: () => Seen | undefined } {
  let seen: Seen | undefined;
  return {
    peek: (view) => {
      view.readMany(view.paths()); // one `cat-file` for all that follows, the write's own reads too
      seen = { snoozes: viewSnoozes(view), requests: viewAll(view).requests, lifecycle: viewLifecycle(view) };
    },
    read: () => seen,
  };
}

export async function handoverCommand(root: string, args: readonly string[], opts: RequestOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid handover", args, { head: { type: "string" }, thread: { type: "string" }, to: { type: "string" }, context: { type: "string" }, "context-file": { type: "string" } });
  const head = str(values, "head");
  if (positionals.length !== 1 || head === undefined) {
    throw new UsageError("usage: braid handover <id> --head <sha> --context-file <file>|-|--context <text> [--thread <id>] [--to user|pm]  (past 400 characters the context is in parts that each open with a bold label)");
  }
  if (!/^[0-9a-fA-F]{7,40}$/.test(head)) {
    throw new UsageError(`--head needs a commit sha (7 to 40 hex digits); got: ${head}`);
  }
  const context = contextFlag(values, "braid handover");
  if (context === undefined) {
    throw new UsageError(needsContext("braid handover"));
  }
  publicText(root, [["the context", context]], "nothing opened");
  const thread = threadOf(values) ?? hostThread(opts);
  const id = itemId(root, positionals[0], "braid handover");
  const route = addressee(root, values, id);
  const run = opts.gh ?? runGh;
  const github = readGithub(root, run, 0);
  if (github.status.state !== "ok") {
    throw new UsageError(`${id} not handed over: GitHub could not be read (${github.status.reason}); nothing changed`);
  }
  const found = github.prs.get(id);
  if (found === undefined) {
    throw new UsageError(`${id} not handed over: it has no PR; nothing changed`);
  }
  const pr = view(run, root, found.number);
  const fail = (why: string) => {
    throw new UsageError(`${id} not handed over: ${why}; nothing changed`);
  };
  if (pr.state !== "OPEN") {
    fail(`PR #${pr.number} is ${pr.state.toLowerCase()}`);
  }
  if (!pr.headRefOid.startsWith(head.toLowerCase())) {
    fail(`PR #${pr.number}'s head is ${pr.headRefOid.slice(0, 7)}, not ${head}`);
  }
  const notes: string[] = [];
  const checks = checksProblem(ciChecks(root), pr, { root, run, notes }, ciAll(root));
  if (checks !== null) {
    fail(checksRefusal(checks.why));
  }
  const at = (opts.now ?? (() => new Date()))();
  const seen = recordSeen();
  const opened = openRequest(root, { id, kind: "review", text: `review PR #${pr.number} at ${pr.headRefOid.slice(0, 7)}`, at: at.toISOString(), thread, pr: pr.number, head: pr.headRefOid, context, ...route }, seen.peek);
  // The fix a warning names keeps where this handover went.
  const toFlag = route.to === undefined ? "" : ` --to ${route.to}`;
  if (thread === null) {
    warnNoThread(opts, opened.handle, id, `run braid handover ${id} --head ${head}${toFlag} --context-file <file>|- --thread <your thread id> again (it replaces this one).`);
  }
  // The request just opened and the ones it replaced carry no answer, so the recap's decisions read the same from the record before it.
  const recap = await recapCommand(root, [id], { gh: run, requests: seen.read()?.requests });
  return `${notes.map((n) => `${n}\n`).join("")}${opened.handle} ${id}: review request ${route.to === "pm" ? "to the PM " : ""}opened for PR #${pr.number} at ${pr.headRefOid}\n${programmeSnoozedLine(root, id, at, seen.read()?.snoozes)}${warned(opened.warning)}\n${recap}`;
}

/** Whether the project has this `pm/<slug>` branch, local or on `origin`. */
export function programmeBranch(root: string, slug: string): boolean {
  return ["refs/heads", "refs/remotes/origin"].some((ns) => gitSync(root, ["rev-parse", "--verify", "--quiet", `${ns}/pm/${slug}`]).status === 0);
}

/** `--by coordinator|pm`: who asks. A programme id (`pm/<slug>`) is always the PM's. */
function askerFlag(values: Parameters<typeof str>[0], programme: boolean): Asker {
  const by = str(values, "by");
  if (by !== undefined && by !== "coordinator" && by !== "pm") {
    throw new UsageError(`--by is coordinator or pm; got: ${by}`);
  }
  if (programme && by === "coordinator") {
    throw new UsageError("a programme request (pm/<slug>) is the PM's: drop --by coordinator");
  }
  return programme ? "pm" : (by ?? "coordinator");
}

/** `--context <text>` or `--context-file <path|->` of `braid ask` and `handover`: the request's context, Markdown kept as written, at most `CONTEXT_MAX` characters; undefined without either. */
function contextFlag(values: Parameters<typeof str>[0], command = "braid ask"): string | undefined {
  const text = str(values, "context");
  const file = str(values, "context-file");
  if (text !== undefined && file !== undefined) {
    throw new UsageError(`${command}: give --context or --context-file, not both`);
  }
  if (file === "-" && str(values, "file") === "-") {
    throw new UsageError(`${command}: --file - and --context-file - both read standard input; give one of them a file`);
  }
  let raw = text;
  if (file === "-") {
    if (process.stdin.isTTY) {
      throw new UsageError("--context-file - reads standard input; pipe the context in");
    }
    raw = readFileSync(0, "utf8");
  } else if (file !== undefined) {
    try {
      raw = readFileSync(file, "utf8");
    } catch {
      throw new UsageError(`can't read ${file}`);
    }
  }
  const context = raw?.replace(/\r\n/g, "\n").trim();
  if (context === undefined || context === "") {
    return undefined;
  }
  if (context.length > CONTEXT_MAX) {
    throw new UsageError(`${command}: the context has ${context.length} characters, more than ${CONTEXT_MAX}; shorten it; nothing opened`);
  }
  if (context.length > CONTEXT_PLAIN_MAX && !BOLD_LABEL.test(context)) {
    throw new UsageError(needsParts(command, context.length));
  }
  return context;
}

/** `--option <text>`, repeated: the likely answers in order, one line each, one to four. */
function optionsFlag(values: Parameters<typeof str>[0]): string[] | undefined {
  const raw = values["option"];
  const given = Array.isArray(raw) ? raw.map((o) => String(o).replace(/\s+/g, " ").trim()) : [];
  if (given.length === 0) {
    return undefined;
  }
  if (given.length > OPTION_LETTERS.length) {
    throw new UsageError(`braid ask: at most ${OPTION_LETTERS.length} --option (A to D); got ${given.length}; nothing opened`);
  }
  if (given.some((o) => o === "")) {
    throw new UsageError("braid ask: an --option must not be empty; nothing opened");
  }
  return given;
}

/** What `--about` of `braid ask pm/<slug>` names, checked (0183/B): a row of the programme's plan (`P12`), or a braid or strand the project has. Refused with nothing opened otherwise. */
function aboutFlag(root: string, values: Parameters<typeof str>[0], slug: string | null): string | undefined {
  const raw = str(values, "about");
  if (raw === undefined) {
    return undefined;
  }
  if (slug === null) {
    throw new UsageError("--about is for a programme's request (braid ask pm/<slug> … --about <braid|strand|row>): a braid's request is already about its item; nothing opened");
  }
  const given = raw.trim();
  if (/^p\d+$/i.test(given)) {
    const row = `P${given.slice(1)}`;
    const plan = readPlansSync(root).find((p) => p.slug === slug)?.plan ?? null;
    if (plan === null) {
      throw new UsageError(`--about ${row}: pm/${slug}'s plan can't be read, so the row can't be checked; nothing opened`);
    }
    if (!plan.rows.some((r) => r.row === row)) {
      throw new UsageError(`--about ${row}: pm/${slug}'s plan has no row ${row}; nothing opened`);
    }
    return row;
  }
  if (!/^\d{1,4}(?:\/[A-Za-z]{1,2})?$/.test(given)) {
    throw new UsageError(`--about is a braid (0004), a strand (0004/B) or a row of the programme's plan (P12); got: ${raw}; nothing opened`);
  }
  const id = normaliseId(given);
  const braid = braidOf(root, id.slice(0, 4));
  if (braid === undefined) {
    throw new UsageError(`--about ${id}: no braid ${id.slice(0, 4)}; nothing opened`);
  }
  if (id.includes("/") && !braid.strands.some((x) => x.brief.id === id)) {
    throw new UsageError(`--about ${id}: braid ${braid.number} has no strand ${id}; nothing opened`);
  }
  return id;
}

/**
 * The line `braid ask pm/<slug>` prints without `--about` (0183/B, decision 6): the question is the programme's own; when its text
 * names exactly one braid, strand or row the programme has, the line suggests that `--about`. Nothing is read from the text otherwise.
 */
function aboutHint(root: string, slug: string, text: string, handle: string): string {
  const plan = readPlansSync(root).find((p) => p.slug === slug)?.plan ?? null;
  const named = [...new Set([...text.matchAll(/(?<![\w/])(\d{4}(?:\/[A-Z]{1,2})?|P\d+)(?![\w/])/g)].map((m) => m[1] ?? ""))].filter((t) =>
    t.startsWith("P") ? (plan?.rows.some((r) => r.row === t) ?? false) : braidOf(root, t.slice(0, 4)) !== undefined,
  );
  const own = `about: the programme itself (no --about), so it stays in the panel while pm/${slug} runs`;
  const one = named.length === 1 ? named[0] : undefined;
  return one === undefined ? own : `${own}; the text names ${one}: if it is about ${one}, withdraw it (braid withdraw ${handle} --why "about ${one}") and ask again with --about ${one}`;
}

/** The line for a programme's question about a braid that isn't running, asked without `--before-start`: the panel folds it (`inactiveOf`). */
function foldedLine(root: string, about: string, at: Date): string | null {
  const number = about.slice(0, 4);
  const status = braidOf(root, number)?.brief.status;
  if (status === undefined || (statusWord(status) ?? status) === "Done") {
    return null;
  }
  const plans = readPlansSync(root);
  const pause = holdsAt(root, plans, [number], at).get(number);
  const queued = plans.some((p) => p.plan !== null && planRuns(p.plan) && p.plan.queue.some((e) => (e.braid ?? p.plan?.rows.find((r) => r.row === e.row)?.braid) === number));
  // A braid paused for a usage limit is not held: its questions stay.
  const why = pause !== undefined ? (reasonOf(pause) === "hold" ? "held" : null) : queued ? "queued" : status === "Planned" || status === "Backlog" ? "not started" : null;
  return why === null ? null : `folded: braid ${number} is ${why}, so this question is shown folded under Not active, out of the count; --before-start keeps it in view`;
}

/** The PM thread `thread:` of programme `slug`'s plan; null without a slug, a plan or the line. */
const planThread = (root: string, slug: string | null): string | null => (slug === null ? null : (readPlansSync(root).find((p) => p.slug === slug)?.plan?.thread ?? null));

export function askCommand(root: string, args: readonly string[], opts: RequestOptions = {}): string {
  const { positionals, values } = parse("braid ask", args, { kind: { type: "string" }, key: { type: "string" }, thread: { type: "string" }, file: { type: "string" }, to: { type: "string" }, by: { type: "string" }, "done-when": { type: "string" }, context: { type: "string" }, "context-file": { type: "string" }, option: { type: "string", multiple: true }, about: { type: "string" }, "before-start": { type: "boolean" } });
  const given = str(values, "kind") ?? "question";
  // `fyi` is how it reads; the stored kind stays `look`, the older spelling (D128).
  const kind = given === "fyi" ? "look" : given;
  if (!KINDS.includes(kind as Kind) || kind === "review") {
    throw new UsageError(`--kind is question, decision, plan, action or fyi (a review comes from braid handover); got: ${given}`);
  }
  const context = contextFlag(values);
  const options = optionsFlag(values);
  const file = str(values, "file");
  if (positionals.length !== (file === undefined ? 2 : 1)) {
    throw new UsageError(`${ASK_USAGE}  (or the text from --file -)`);
  }
  const thread = threadOf(values);
  const doneWhen = doneWhenFlag(values);
  const slug = programmeOf(positionals[0] ?? "");
  const by = askerFlag(values, slug !== null);
  if (by === "pm" && str(values, "to") !== undefined) {
    throw new UsageError("--to is for a coordinator's request; a PM request is already the user's");
  }
  if (slug !== null && !programmeBranch(root, slug)) {
    throw new UsageError(`pm/${slug} is not a programme of this project: no branch pm/${slug}, local or on origin; nothing opened`);
  }
  const id = slug === null ? itemId(root, positionals[0], "braid ask") : `pm/${slug}`;
  const about = aboutFlag(root, values, slug);
  const beforeStart = values["before-start"] === true;
  const text = (file === undefined ? (positionals[1] ?? "") : readText({ file })).replace(/\s+/g, " ").trim();
  if (text === "") {
    throw new UsageError("braid ask: the text of what is needed must not be empty");
  }
  const key = str(values, "key");
  // `--done-when` and `--about` are checked forms (a number or a time), so they carry no words of the caller.
  publicText(root, [["the text", text], ...(options ?? []).map((o, i): PublicField => [`option ${OPTION_LETTERS[i] ?? "?"}`, o]), ["the context", context], ["--key", key]], "nothing opened");
  // `--to self`: a timed wait (0075/G). The coordinator waits on purpose until a time; nobody is asked, and the board's time wake ends it.
  const self = str(values, "to") === "self";
  if (self && !doneWhen.startsWith("time:")) {
    throw new UsageError("--to self is a timed wait: give --done-when time:<iso>; nothing opened");
  }
  const route = by === "pm" ? {} : self ? { to: "self" } : addressee(root, values, id);
  // The asking thread: --thread, else the host's; a PM request about a braid takes its brief's PM-run line before the host's.
  // A programme request from a plain terminal takes the PM its plan names, or nobody would ever be woken.
  const asking = by === "pm" ? (thread ?? (slug === null ? pmOfBraid(root, id) : null) ?? hostThread(opts) ?? planThread(root, slug)) : (thread ?? hostThread(opts));
  // Only a real wait (`--to <number>`, `--to self`) needs none: a `--done-when braid:` request without `--to` still asks someone.
  if (context === undefined && !isWait(route)) {
    throw new UsageError(needsContext("braid ask"));
  }
  const at = (opts.now ?? (() => new Date()))();
  const seen = recordSeen();
  const opened = openRequest(root, { id, ...(by === "pm" ? { by } : {}), kind: kind as Kind, text, ...(context === undefined ? {} : { context }), ...(options === undefined ? {} : { options }), ...(key === undefined ? {} : { key }), at: at.toISOString(), thread: asking, ...route, doneWhen, ...(about === undefined ? {} : { about }), ...(beforeStart ? { beforeStart: true as const } : {}) }, seen.peek);
  if (asking === null && !self) {
    warnNoThread(opts, opened.handle, id, `braid withdraw ${opened.handle} --why "no thread", then braid ask ${id} … --thread <your thread id>.`);
  }
  // "…opened, replacing calm-heron-q2ra": the open wait this wait withdrew (a question withdraws nothing).
  const replacing = opened.replaced.length === 0 ? "" : `, replacing ${opened.replaced.join(", ")}`;
  // Said only once the push is on origin, and at once: what follows reads GitHub (0097/N).
  const saved = opened.pushed
    ? "saved on origin\n"
    : opened.unsure === true
      ? "not known to be on origin: the push was cut off and may have arrived, or may still arrive; the request is on this machine\n"
      : "not saved on origin yet: the request is only on this machine\n";
  const tell = (first: string): string => {
    opts.say?.(first);
    return opts.say === undefined ? first : "";
  };
  if (self) {
    return `${tell(`${opened.handle} ${id}: timed wait opened${replacing}, waiting until ${clock(doneWhen.slice(5), at)} (the board's wake ends it; nobody is asked): ${text}\n${saved}`)}${warned(opened.warning)}`;
  }
  const asked = { code: opened.code, id, kind: kind as Kind, doneWhen, ...(route.to === undefined ? {} : { to: route.to }) };
  const whom = by === "pm" ? "from the PM " : route.to === "pm" ? "to the PM " : route.to !== undefined ? `to braid ${route.to} ` : "";
  const first = tell(`${opened.handle} ${id}: ${kindWord(kind)} request ${whom}opened${replacing}${doneWhen === "answered" ? "" : ` (done when ${doneWhen})`}: ${text}\n${saved}`);
  // A look request blocks nothing, so it reads no braid, no PR and no record again (0097/C).
  const gist = asked.kind === "look" ? actWord(asked, new Date()) : blocksLine(root, asked, opts.gh ?? runGh, seen.read(), opened.replaced);
  // A plan row resolves to its braid once it has one.
  const aboutBraid = about?.startsWith("P") === true ? readPlansSync(root).find((p) => p.slug === slug)?.plan?.rows.find((r) => r.row === about)?.braid : about;
  const folded = aboutBraid === undefined || aboutBraid === null || beforeStart || kind === "plan" ? null : foldedLine(root, aboutBraid, at);
  const facts = [...(about !== undefined ? [`about ${about}`, ...(folded === null ? [] : [folded])] : slug !== null ? [aboutHint(root, slug, text, opened.handle)] : []), ...(beforeStart ? ["before start: shown while its braid is queued, held or not started"] : [])];
  const extra = [...optionLines({ ...(options === undefined ? {} : { options }) }), ...(context === undefined ? [] : [`context stored (${context.length} characters)`]), ...facts].map((l) => `${l}\n`).join("");
  return `${first}${extra}${gist}\n${programmeSnoozedLine(root, id, at, seen.read()?.snoozes)}${warned(opened.warning)}`;
}

const ASK_USAGE = 'usage: braid ask <id>|pm/<slug> "<what is needed>" [--kind question|decision|plan|action|fyi] [--option <text>]... --context-file <file>|-|--context <text> [--key <stop case>] [--thread <id>] [--to user|pm|<braid number>|self] [--done-when answered|pr:<n>|braid:<number>|time:<iso>] [--by coordinator|pm] [--about <braid>|<strand>|<row>] [--before-start]  (--about only with pm/<slug>: what the question of the programme is about; --before-start: the braid cannot start without the answer; context is required, except for a wait on another braid or a timed wait, and past 400 characters its parts each open with a bold label; --to self --done-when time:<iso>: a timed wait, nobody asked)';

/** Whether `braid forward` can hand it on: a coordinator's question to the PM, not forwarded yet. */
const forwardable = (r: Request): boolean => askerOf(r) === "coordinator" && !isWait(r) && r.to === "pm" && r.forwarded === undefined;

/**
 * The request `braid forward` means: the one a name or code gives, else the item's only one still to forward (several are
 * listed and refused); with none to forward, one that says why. Undefined when the item has none open.
 */
function forwardTarget(root: string, raw: string): { id: string; open: Request | undefined } {
  try {
    // One to forward in the record here: the write checks it against origin, so no fetch of its own (0097/N).
    const here = forwardHere(root, raw);
    if (here.open !== undefined && forwardable(here.open)) {
      return here;
    }
  } catch (error) {
    if (!(error instanceof UsageError)) {
      throw error;
    }
  }
  // "Nothing to forward", "several" and "no such request" are only said of the record as origin has it.
  current(root);
  return forwardHere(root, raw);
}

/** `forwardTarget` from the record as this checkout has it. */
function forwardHere(root: string, raw: string): { id: string; open: Request | undefined } {
  if (!idLike(raw)) {
    const code = namedCode(root, raw, "braid forward");
    const r = loadRecord(root).requests.find((x) => x.code === code) ?? fail(`braid forward: no request ${code}; nothing changed`);
    if (r.state !== "open" || askerOf(r) !== "coordinator") {
      return fail(`braid forward: ${handleOf(r)} (${r.id}) is ${r.state !== "open" ? `already ${r.state}` : "the PM's own"}; nothing changed`);
    }
    return { id: r.id, open: r };
  }
  const id = itemId(root, raw, "braid forward");
  const own = loadRequests(root).filter((r) => r.id === id && askerOf(r) === "coordinator");
  const waiting = own.filter(forwardable);
  if (waiting.length > 1) {
    return fail(`braid forward: ${id} has ${waiting.length} requests to forward: ${waiting.map(listed).join(", ")}; give the name; nothing changed`);
  }
  // A wait to another braid is never forwarded: the coordinator's question is.
  return { id, open: waiting[0] ?? own.find((r) => !isWait(r)) ?? own[0] };
}

/** `braid forward <name|code>|<id> [--note <text>]`: the PM hands a request on to the user; it reaches the user (marked on the braid's card, or for a braid a programme runs as the PM asking in the programme's Needs you) at once, and is pushed, while the braid is paused or held only after `braid resume`. */
export function forwardCommand(root: string, args: readonly string[], opts: RequestOptions = {}, again = false): string {
  const { positionals, values } = parse("braid forward", args, { note: { type: "string" } });
  if (positionals.length !== 1) {
    throw new UsageError("usage: braid forward <name|code>|<id> [--note <text>]");
  }
  const note = str(values, "note")?.replace(/\s+/g, " ").trim();
  publicText(root, [["--note", note]]);
  const { id, open } = forwardTarget(root, positionals[0] ?? "");
  if (open === undefined) {
    throw new UsageError(`${id}: no open request to forward`);
  }
  if (!forwardable(open)) {
    const whose = isTimedWait(open) ? "a timed wait" : open.to !== undefined && BRAID_TO.test(open.to) ? `for braid ${open.to}'s coordinator` : `already the user's${open.forwarded === undefined ? "" : " (forwarded)"}`;
    markNoChange();
    return `${id}: the ${kindWord(open.kind)} request is ${whose}; nothing changed\n`;
  }
  const given = note === undefined || note === "" ? undefined : note;
  const done = forwardRequest(root, id, (opts.now ?? (() => new Date()))().toISOString(), given, open.code, idLike(positionals[0] ?? ""));
  if (done.request === null) {
    // It changed on origin since this checkout read it; the write fetched, so say what stands there now.
    if (again) {
      throw new UsageError(`${id}: the request changed while it was forwarded; run braid forward again; nothing changed`);
    }
    return forwardCommand(root, args, opts, true);
  }
  return `${id}: ${kindWord(open.kind)} request forwarded to the user${given === undefined ? "" : `: ${given}`}\n${programmeSnoozedLine(root, id)}${warned(done.warning)}`;
}

/** `user`, `pm`, `coordinator`, `board` as the words a line says. */
const WHO: Readonly<Record<Who, string>> = { user: "the user", pm: "the PM", coordinator: "the coordinator", board: "the board" };

/** Every braid braid knows, each item with the status it reads as (from its lifecycle and, when given, the PRs). */
function statused(root: string, prs: ReadonlyMap<string, PullRequest> = new Map(), life = loadLifecycle(root)): Braid[] {
  return loadKnownBraids(root).map((b) => withStatuses(b, life, prs));
}

/** What a request unblocks and its act word on one line: `blocks 0072/B, 0072/C · decide`, or just `decide` when nothing waits on it; a wait: `waits for 0077`. */
function unblockLine(r: Pick<Request, "code" | "id" | "kind" | "to" | "doneWhen" | "key">, requests: readonly Request[], braids: readonly Braid[]): string {
  const blocked = unblocksOf(r, braids, requests);
  return `${blocked.length === 0 ? "" : `blocks ${blocked.join(", ")} · `}${actWord(r, new Date())}`;
}

/** `unblockLine` for a request just opened, from the record the write saw, without the requests it replaced. */
function blocksLine(root: string, asked: Parameters<typeof unblockLine>[0], gh: GhRunner, seen: Seen | undefined, replaced: readonly string[]): string {
  const open = seen === undefined ? loadRequests(root) : seen.requests.filter((r) => r.state === "open" && !replaced.includes(handleOf(r)));
  return unblockLine(asked, open, statused(root, prsOf(root, gh), seen?.lifecycle));
}

/** A q-code in any letter case, with any punctuation after it (`Q-L9EN.`), lower-cased; null for anything else. */
function strictCode(raw: string): string | null {
  const code = raw.trim().toLowerCase().replace(/[^a-z0-9]+$/, "");
  return CODE.test(code) ? code : null;
}

/** An item id (`15`, `0015/c`) or a programme (`pm/<slug>`): these keep their meaning (but see `digitCode`). */
const idLike = (raw: string): boolean => /^\d{1,4}(?:\/[A-Za-z]{1,2})?$/.test(raw) || programmeOf(raw) !== null;

/**
 * Codes opened before 0078/P may be four digits. Given bare, one means its request only when no braid and no
 * request's item has that number; otherwise null, and it keeps meaning the item.
 */
function digitCode(root: string, raw: string): string | null {
  if (!/^\d{4}$/.test(raw)) {
    return null;
  }
  current(root);
  const { requests } = loadRecord(root);
  const code = `q-${raw}`;
  return requests.some((r) => r.code === code) && !requests.some((r) => r.id.slice(0, 4) === raw) && braidOf(root, raw) === undefined ? code : null;
}

/** The record as origin has it, for what is said before any write; when it can't be fetched the command says its answer is from the old copy. */
function current(root: string): void {
  const fetched = fetchBranch(root, REQUESTS);
  if (fetched.state === "offline") {
    noteOldCopy(REQUESTS.branch, fetched.why);
  }
}

const fail = (message: string): never => {
  throw new UsageError(message);
};

/**
 * The code of the request a name means (src/braids/words.ts `resolveName`): a q-code as given; otherwise the record as
 * origin has it is read and the handle, the words with the suffix, the suffix (any request) or the words alone (an open
 * one) looked up, loosely. Several matched: refused with their handles, nothing changed. Null when nothing matched.
 */
function codeOf(root: string, raw: string, command: string): string | null {
  const code = strictCode(raw);
  if (code !== null) {
    return code;
  }
  current(root);
  return matched(loadRecord(root).requests, raw, command);
}

/** The code of the request `raw` names among `requests`; null when none, a refusal when several. */
function matched(requests: readonly Request[], raw: string, command: string): string | null {
  const found = resolveName(raw, requests);
  if (found === null) {
    return null;
  }
  if ("several" in found) {
    const list = found.several.map((r) => `${handleOf(r)} (${r.id}, ${r.state})`).join(", ");
    return fail(`${command}: "${raw}" names ${found.several.length} requests: ${list}; give the whole name; nothing changed`);
  }
  return found.one.code;
}

/**
 * The code of a full handle (`yellow-bear-5asx`) the record at the local refs already has, or null. A handle's code is never
 * used again, so it names the same request as the record on origin, and the write that follows checks its state against origin
 * (a push lands only on a tip it has seen, and a refusal is said only after a fetch, 0097/N): no fetch of its own is needed (0097/C). The PM's own request about an item is left to `codeOf`: whom its answer wakes is read
 * from the lifecycle files, which should be fresh. A wait is left to it too: what refuses or ends a wait reads its state first,
 * and one closed elsewhere must be refused as closed.
 */
function knownCode(requests: readonly Request[], raw: string): string | null {
  const name = raw.trim().toLowerCase();
  const found = requests.find((r) => handleOf(r) === name);
  return found === undefined || isWait(found) || (found.forwarded === undefined && askerOf(found) === "pm" && programmeOf(found.id) === null) ? null : found.code;
}

/** `namedCode` for a command that goes on to write the request: `knownCode` first. */
const writtenCode = (root: string, raw: string, command: string): string => knownCode(loadRecord(root).requests, raw) ?? namedCode(root, raw, command);

/** `codeOf`, refusing a name nothing matched. */
export const namedCode = (root: string, raw: string, command: string): string => codeOf(root, raw, command) ?? fail(`${command}: no request named ${raw}; nothing changed`);

/** The PRs of the project when GitHub can be read, else none: only an item's Done reading needs them. */
function prsOf(root: string, run: GhRunner, cacheMs?: number): ReadonlyMap<string, PullRequest> {
  const g = readGithub(root, run, undefined, cacheMs);
  if (g.status.state === "unavailable" && g.status.absent !== true) {
    process.stderr.write(`note: GitHub could not be read (${g.status.reason}); statuses are as stored\n`);
  }
  return g.status.state === "ok" ? g.prs : new Map();
}

/** One of several open requests, as a refusal lists it: its name, whose it is and its kind. */
function listed(r: Request): string {
  const whose = askerOf(r) === "pm" ? "the PM's" : "the coordinator's";
  const what = isQueued(r) ? " queue" : isTimedWait(r) ? " timed wait" : isWait(r) ? `, waiting on braid ${r.to ?? ""}` : ` ${kindWord(r.kind)}`;
  return `${handleOf(r)} (${whose}${what})`;
}

/** The code of the one open request a name, a code or an id means; an id with several open is refused, listing them. */
function target(root: string, raw: string, values: Parameters<typeof str>[0], command: string): { code: string; id: string } | { none: string } {
  const named = idLike(raw) ? digitCode(root, raw) : writtenCode(root, raw, command);
  if (named !== null) {
    if (str(values, "by") !== undefined) {
      throw new UsageError(`${command}: --by is for an id; the code ${raw} names one request`);
    }
    return { code: named, id: "" };
  }
  const slug = programmeOf(raw);
  const by = str(values, "by") === undefined && slug === null ? undefined : askerFlag(values, slug !== null);
  const id = slug === null ? (/^\d{1,4}(?:\/[A-Za-z]{1,2})?$/.test(raw) ? normaliseId(raw) : itemId(root, raw, command)) : `pm/${slug}`;
  // Someone else may have opened or closed one: read the record as it is on origin.
  current(root);
  const open = loadRequests(root).filter((r) => r.id === id && (by === undefined || askerOf(r) === by));
  if (open.length > 1) {
    // Only the name tells them apart, unless one asker has exactly one open.
    const askers = open.map(askerOf);
    const byHelps = new Set(askers).size > 1 && askers.some((a) => askers.indexOf(a) === askers.lastIndexOf(a));
    const list = [...open].sort((a, b) => Number(askerOf(a) === "pm") - Number(askerOf(b) === "pm")).map(listed).join(", ");
    throw new UsageError(`${id} has ${open.length} open requests: ${list}; give the name${byHelps ? ", or --by coordinator|pm" : ""}; nothing changed`);
  }
  const [one] = open;
  if (one !== undefined) {
    return { code: one.code, id };
  }
  if (slug === null) {
    itemId(root, id, command);
  }
  const others = by === undefined ? [] : loadRequests(root).filter((r) => r.id === id && askerOf(r) !== by);
  const [other] = others;
  const hint = other === undefined ? "" : ` (the ${askerOf(other) === "pm" ? "PM's" : "coordinator's"} ${others.length === 1 ? "is" : "are"} open: ${others.map(handleOf).join(", ")})`;
  markNoChange();
  return { none: `${id}: no open ${by === "pm" ? "PM " : ""}request${hint}\n` };
}

/** Closes the request `target` found; a request already closed is refused, naming its state and who closed it. */
function end(root: string, found: { code: string; id: string }, command: string, ending: Ending | ((r: Request) => Ending)): { request: Request; warning: string | null } {
  return ended(endRequest(root, found.code, ending), found.code, command);
}

/** The refusal of an answer to a closed request, with the request: `answerOrChange` adds what a change would mean. */
class ClosedError extends UsageError {
  constructor(message: string, readonly request: Request, logged?: string) {
    super(message, logged);
  }
}

/** What `end` makes of the write's result: no such request, or one already closed, is refused; `what`: the refusal also says the answer or reason it was closed with (the page shows it). */
function ended(done: ReturnType<typeof endRequest>, code: string, command: string, what = false): { request: Request; warning: string | null } {
  if (done === null) {
    throw new UsageError(`${command}: no request ${code} on ${REQUESTS.branch}; nothing changed`);
  }
  if (!done.ended) {
    const last = closing(done.request);
    const words = (text: string): string => `${command}: ${handleOf(done.request)} (${done.request.id}) is already ${done.request.state}${last === null ? "" : ` by ${WHO[last.by] ?? last.by} at ${stamp(last.at)}${text}`}; nothing changed`;
    throw new ClosedError(words(what && last?.text !== undefined ? `: ${oneLine(last.text)}` : ""), done.request, words(""));
  }
  return done;
}

/** `2026-11-23 12:05Z`. */
const stamp = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;

/** The text of `--file` or `--log` (the same: a file, or `-` for standard input); undefined without either. */
function answerText(values: Parameters<typeof str>[0]): string | undefined {
  const file = str(values, "file");
  const log = str(values, "log");
  if (file !== undefined && log !== undefined) {
    throw new UsageError("braid answer: --log is the same as --file; give one");
  }
  const from = file ?? log;
  if (from === undefined) {
    return undefined;
  }
  const text = readText({ file: from }).trim();
  return text === "" ? undefined : text;
}

const ANSWER_USAGE = "usage: braid answer <name|code>|<id>|pm/<slug> [<answer>|<option letter> [--change] | --ack | --dismiss] [--from user|pm|coordinator] [--reason <text>] [--file <file>|-] [--by coordinator|pm] [--thread <id>]  (--ack: the user saw an FYI; --dismiss: the user closes it without an answer; a wait takes no --from: met when its condition holds; without --from a request --to pm that wasn't forwarded is recorded as the PM's answer, any other as the user's; --change: a new answer to a closed request, given by its name, the user's unless --from pm)";

/** What a "done when" is checked against here: GitHub's PRs, and main as origin has it (offline, the last fetched one). */
function conditions(root: string, requests: readonly Pick<Request, "doneWhen">[], run: GhRunner, now: Date, cacheMs?: number, unread: (why: string) => void = () => {}): Conditions {
  // Only a request waiting on a PR needs GitHub, and only when there is one.
  const pr = (number: number): PrNow => {
    try {
      const found = view(run, root, number);
      return { state: found.state, headRefOid: found.headRefOid };
    } catch (error) {
      unread(error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error));
      return null;
    }
  };
  const main = mainBranch(root);
  if (requests.some((r) => r.doneWhen.startsWith("braid:"))) {
    git(root, ["fetch", "-q", "origin", main]);
  }
  const prs = () => {
    const g = readGithub(root, run, undefined, cacheMs);
    if (g.status.state === "unavailable" && g.status.absent !== true) {
      unread(g.status.reason);
    }
    return g.status.state === "ok" ? g.prs : null;
  };
  return { pr, braidDone: braidDoneOn(root, main, prs), now };
}

/**
 * How `braid answer` ends a wait (`isWait`), which asks neither the user nor the PM: `met`, by the coordinator, when its
 * condition holds now, refused otherwise. A wait on another braid without a condition (done when answered) ends with
 * that coordinator's answer, recorded as the coordinator's.
 */
function waitEnding(root: string, r: Request, text: string | undefined, opts: RequestOptions): Ending {
  if (r.doneWhen === "answered") {
    return { state: "answered", who: "coordinator", ...(text === undefined ? {} : { text }) };
  }
  let silent = "";
  const e = conditionEnding(r, conditions(root, [r], opts.gh ?? runGh, (opts.now ?? (() => new Date()))(), undefined, (why) => (silent ||= why)));
  if (e?.state !== "met") {
    return fail(`braid answer: ${handleOf(r)} (${r.id}) is a wait and its condition (done when ${r.doneWhen}) doesn't hold now${silent === "" ? "" : `: GitHub didn't answer (${silent})`}. A wait ends when its condition holds (the board closes it and wakes the asker); \`braid withdraw ${handleOf(r)} --why <reason>\` ends one no longer needed; nothing changed`);
  }
  return { ...e, who: "coordinator" };
}

/**
 * `braid answer`: records the answer on the request record, with who answered (`--from`, the user by
 * default; a wait: `waitEnding`) and the PM's reason. It writes only to braid-records, never to a braid branch, so a PR head stays
 * where it was. `--log` is the old name of `--file`.
 */
export function answerCommand(root: string, _cwd: string, args: readonly string[], opts: RequestOptions = {}): string {
  const { positionals, values } = parse("braid answer", args, { log: { type: "string" }, file: { type: "string" }, thread: { type: "string" }, by: { type: "string" }, from: { type: "string" }, reason: { type: "string" }, ack: { type: "boolean" }, dismiss: { type: "boolean" } });
  if (positionals.length !== 1 && positionals.length !== 2) {
    throw new UsageError(ANSWER_USAGE);
  }
  threadOf(values);
  const close = values["ack"] === true ? "--ack" : values["dismiss"] === true ? "--dismiss" : null;
  if (values["ack"] === true && values["dismiss"] === true) {
    throw new UsageError("braid answer: give --ack or --dismiss, not both");
  }
  if (close !== null && (positionals.length === 2 || ["file", "log", "from", "reason"].some((k) => str(values, k) !== undefined))) {
    throw new UsageError(`braid answer: ${close} is the user's own and carries no answer: drop the text, --file, --from and --reason`);
  }
  // No --from: the PM for an unforwarded `--to pm` request (answerEnding reads it inside the write), else the user.
  const given0 = str(values, "from");
  const from = given0 ?? "user";
  if (from !== "user" && from !== "pm" && from !== "coordinator") {
    throw new UsageError(`--from is user, pm or coordinator; got: ${from}`);
  }
  const reason = str(values, "reason")?.replace(/\s+/g, " ").trim();
  // A wait is looked at first (0162/H): its refusals name what ends it, and no combination of --from and --reason points to another refused one.
  const found = target(root, positionals[0] ?? "", values, "braid answer");
  const wait = "none" in found ? undefined : loadRecord(root).requests.find((r) => r.code === found.code && r.state === "open" && isWait(r));
  if (wait !== undefined && isQueued(wait)) {
    throw new UsageError(`braid answer: ${handleOf(wait)} (${wait.id}) is a wait for the PM's go, which no answer ends: \`braid wait ${wait.id.slice(0, 4)} --lift --by pm\` lifts it (the PM's go); nothing changed`);
  }
  if (wait !== undefined && (str(values, "from") !== undefined || reason !== undefined)) {
    throw new UsageError(`braid answer: ${handleOf(wait)} (${wait.id}) is a wait, which asks neither the user nor the PM: drop --from and --reason; nothing changed`);
  }
  if (wait === undefined && from === "pm" && (reason === undefined || reason === "")) {
    throw new UsageError("--from pm needs --reason <text>: why the PM answered so");
  }
  if (wait === undefined && from !== "pm" && reason !== undefined) {
    throw new UsageError("--reason is the PM's: add --from pm");
  }
  const given = positionals[1]?.trim();
  if (given !== undefined && (str(values, "file") !== undefined || str(values, "log") !== undefined)) {
    throw new UsageError("braid answer: give the answer as text or with --file, not both");
  }
  const text = given === undefined ? answerText(values) : given === "" ? undefined : given;
  publicText(root, [["the answer", text], ["--reason", reason]]);
  if ("none" in found) {
    return found.none;
  }
  // A closed wait goes on to `end`, which names who closed it.
  if (wait !== undefined && close !== null) {
    throw new UsageError(`braid answer: ${handleOf(wait)} (${wait.id}) is a wait, which asks no one: \`braid withdraw ${handleOf(wait)} --why <reason>\` ends it; nothing changed`);
  }
  const ending: Ending | ((r: Request) => Ending) = close !== null ? closeEnding(close, "braid answer") : wait === undefined ? answerEnding(given0 === undefined ? undefined : (from as "user" | "pm" | "coordinator"), text, reason) : waitEnding(root, wait, text, opts);
  // The thread this answer is recorded in needs no wake; every other that waits for it is owed one (src/board/wake.ts).
  const recorder = str(values, "thread") ?? hostThread(opts);
  const lifecycle = loadLifecycle(root);
  const done = end(root, found, "braid answer", telling(ending, { recorder, follower: (r) => followerOf(r, lifecycle) }));
  const name = `${handleOf(done.request)} ${done.request.id}`;
  const last = closing(done.request);
  const outcome = outcomeOf(done.request);
  if (close !== null && outcome !== null) {
    return `${name}: ${outcome} by the user${outcome === "dismissed" ? "; the board tells the asking thread once" : ""}\n${warned(done.warning)}`;
  }
  if (last?.event === "met") {
    return `${name}: met: ${last.text ?? ""} (the board sends no wake for a wait closed by hand${text === undefined ? "" : "; your text isn't recorded"})\n${warned(done.warning)}`;
  }
  return `${name}: answered by ${WHO[last?.by ?? (from as Who)]}${last?.text === undefined ? "" : `: ${oneLine(last.text)}`}\n${warned(done.warning)}`;
}

/** The ending `braid answer` records: a lone letter of a stored option (`A`, any case) records that option's text, read from the record inside the write. */
const answerEnding =
  (who: "user" | "pm" | "coordinator" | undefined, text: string | undefined, reason: string | undefined) =>
  (r: Request): Ending => {
    // A lone letter that names none of the stored options is a slip, not an answer: refused inside the write.
    const letter = /^\s*([a-z])\s*[.)]?\s*$/i.exec(text ?? "")?.[1];
    const options = r.options ?? [];
    if (letter !== undefined && options.length === 0) {
      throw new UsageError(`${handleOf(r)} (${r.id}) has no options, so ${letter.toUpperCase()} alone isn't an answer; say it in words (for example "${letter.toUpperCase()}: <what you mean>"); nothing changed`);
    }
    if (letter !== undefined && optionAnswer(r, text ?? "") === text) {
      const has = OPTION_LETTERS.slice(0, options.length).join(", ");
      throw new UsageError(`${handleOf(r)} (${r.id}) has no option ${letter.toUpperCase()} (it has ${has}): give one of them, or the answer in words; nothing changed`);
    }
    return { state: "answered", who: who ?? (r.to === "pm" && r.forwarded === undefined ? "pm" : "user"), ...(text === undefined ? {} : { text: optionAnswer(r, text) }), ...(reason === undefined ? {} : { reason }) };
  };

/** Why a request takes no changed or late answer (0194/B), as the end of a refusal; null when it does. */
const unchangeable = (r: Request): string | null =>
  r.state === "open" ? "is still open: answer it without a change" : isWait(r) ? "is a wait, which asks no one" : isT3Request(r) ? "is a T3 approval or question, which is answered in T3" : null;

/**
 * The ending of a changed or late answer (0194/B), checked against the request as the write finds it: the user changes any answer, the PM
 * only its own (or answers a withdrawn or met request), and the answer the request already has is nothing to change.
 */
const changeEnding =
  (who: "user" | "pm", text: string, reason: string | undefined, command: string) =>
  (r: Request): Ending => {
    const refuse = (why: string): never => fail(`${command}: ${handleOf(r)} (${r.id}) ${why}; nothing changed`);
    const why = unchangeable(r);
    if (why !== null) {
      return refuse(why);
    }
    const last = closing(r);
    if (who === "pm" && last !== null && (last.by === "user" || (last.event === "answered" && last.by !== "pm"))) {
      return refuse(`was closed by ${WHO[last.by]} at ${stamp(last.at)}, and the PM changes only its own answers: ask the user`);
    }
    const ending = answerEnding(who, text, reason)(r);
    return last?.event === "answered" && oneLine(last.text ?? "") === oneLine(ending.text ?? "") ? refuse(`already has that answer, by ${WHO[last.by]} at ${stamp(last.at)}`) : ending;
  };

/** What the write of a change makes of its result: a closing event newer than the one it was based on refuses it and shows itself. */
function changedOver(done: ReturnType<typeof endRequest>, code: string, command: string): { request: Request; warning: string | null } {
  if (done !== null && !done.ended) {
    const last = closing(done.request);
    const words = (text: string): string => `${command}: ${handleOf(done.request)} (${done.request.id}) was closed again meanwhile${last === null ? "" : `: ${last.event} by ${WHO[last.by]} at ${stamp(last.at)}${text}`}. Look at that first, then change it if you still want to; nothing changed`;
    throw new UsageError(words(last?.text === undefined ? "" : `: ${oneLine(last.text)}`), words(""));
  }
  return ended(done, code, command);
}

/** An ending that also records who is still to hear it. */
export const telling =
  (ending: Ending | ((r: Request) => Ending), tell: Tell) =>
  (r: Request): Ending => ({ ...(typeof ending === "function" ? ending(r) : ending), tell });

export type AnswerOptions = RequestOptions & { readonly t3?: T3Runner };

/**
 * How `braid answer` reads the facts of a change: one `t3 thread show`, GitHub's pull requests as they are now (never from the short
 * cache or an earlier read: a PR merged a moment ago must not read as open), this checkout's briefs. Each is read once.
 */
function factReads(root: string, opts: AnswerOptions): FactReads {
  let thread: ReturnType<FactReads["thread"]> | undefined;
  let github: ReturnType<FactReads["github"]> | undefined;
  let lifecycle: ReturnType<FactReads["lifecycle"]> | undefined;
  return {
    thread: (id) => (thread ??= showThread(opts.t3 ?? runT3, root, id)),
    github: () => (github ??= readPrStates(root, opts.gh ?? runGh)),
    braid: (number) => braidHere(root, number),
    lifecycle: () => (lifecycle ??= loadLifecycle(root)),
  };
}

const factLines = (f: AnswerFacts | null): string => (f?.lines ?? []).map((l) => `  ${l}\n`).join("");

/**
 * `braid answer` as the command line runs it: `answerCommand`, whose refusal of a closed request also says what is known about the
 * answer it has and how to change it, or with `--change` the change itself (0194/B).
 */
export async function answerOrChange(root: string, cwd: string, args: readonly string[], opts: AnswerOptions = {}): Promise<string> {
  if (args.includes("--change")) {
    return changeCommand(root, args, opts);
  }
  try {
    return answerCommand(root, cwd, args, opts);
  } catch (error) {
    if (!(error instanceof ClosedError) || unchangeable(error.request) !== null) {
      throw error;
    }
    throw new UsageError(`${error.message}\n${factLines(await answerFacts(error.request, factReads(root, opts)))}To ${error.request.state === "answered" ? "change the answer" : "answer it all the same"}: braid answer ${handleOf(error.request)} <answer> --change`);
  }
}

/** `braid answer <name|code> <answer> --change [--from pm --reason <why>]`: one more `answered` event on a closed request, printed with what was known of the old one. */
async function changeCommand(root: string, args: readonly string[], opts: AnswerOptions): Promise<string> {
  const command = "braid answer --change";
  const { positionals, values } = parse("braid answer", args, { change: { type: "boolean" }, log: { type: "string" }, file: { type: "string" }, thread: { type: "string" }, from: { type: "string" }, reason: { type: "string" }, ack: { type: "boolean" }, dismiss: { type: "boolean" }, by: { type: "string" } });
  if (values["ack"] === true || values["dismiss"] === true || str(values, "by") !== undefined) {
    throw new UsageError(`${command}: takes a new answer to one request by its name: drop --ack, --dismiss and --by; nothing changed`);
  }
  const [raw, given, ...rest] = positionals;
  const fromFile = str(values, "file") !== undefined || str(values, "log") !== undefined;
  if (raw === undefined || rest.length > 0 || (given !== undefined && fromFile)) {
    throw new UsageError(ANSWER_USAGE);
  }
  threadOf(values);
  const from = str(values, "from") ?? "user";
  if (from !== "user" && from !== "pm") {
    throw new UsageError(`${command}: --from is user or pm; got: ${from}`);
  }
  const reason = str(values, "reason")?.replace(/\s+/g, " ").trim();
  if ((from === "pm") !== (reason !== undefined && reason !== "")) {
    throw new UsageError(from === "pm" ? "--from pm needs --reason <text>: why the PM answered so" : "--reason is the PM's: add --from pm");
  }
  const text = given === undefined ? answerText(values) : given.trim();
  if (text === undefined || text === "") {
    throw new UsageError(`${command}: give the new answer; nothing changed`);
  }
  publicText(root, [["the answer", text], ["--reason", reason]]);
  const code = idLike(raw) ? (digitCode(root, raw) ?? fail(`${command}: ${raw} is an item; give the request's name or code (yellow-bear-5asx, 5asx or q-5asx); nothing changed`)) : writtenCode(root, raw, "braid answer");
  const local = (): Request | undefined => loadRecord(root).requests.find((x) => x.code === code);
  let r = local();
  if (r === undefined || r.state === "open") {
    // It may have been closed elsewhere since this checkout last read the record.
    current(root);
    r = local();
  }
  if (r === undefined) {
    return fail(`${command}: no request ${code} on ${REQUESTS.branch}; nothing changed`);
  }
  const ending = changeEnding(from, text, reason, command);
  // Refused before GitHub and T3 are asked, but of the record as origin has it; the write checks it again.
  try {
    ending(r);
  } catch (error) {
    if (!(error instanceof UsageError)) {
      throw error;
    }
    current(root);
    r = local() ?? r;
    ending(r);
  }
  const reads = factReads(root, opts);
  await answerFacts(r, reads);
  const recorder = str(values, "thread") ?? hostThread(opts);
  const lifecycle = loadLifecycle(root);
  const done = changedOver(endRequest(root, code, telling(ending, { recorder, follower: (x) => followerOf(x, lifecycle) }), closing(r)?.at), code, command);
  const last = closing(done.request);
  // From the record as the write fetched it: another machine's board may have told the agent since this checkout last read it.
  const before = { ...done.request, state: r.state, events: done.request.events.slice(0, last === null ? undefined : done.request.events.lastIndexOf(last)) };
  const facts = await answerFacts(before, reads);
  return `${handleOf(done.request)} ${done.request.id}: ${r.state === "answered" ? "answer changed" : "answered late"} by ${WHO[last?.by ?? from]}: ${oneLine(last?.text ?? "")}\n${warned(done.warning)}Before the change:\n${factLines(facts)}`;
}

/** `--ack` or `--dismiss` as an ending, read inside the write: only an FYI is acknowledged. */
const closeEnding =
  (close: "--ack" | "--dismiss", command: string) =>
  (r: Request): Ending => {
    if (close === "--dismiss") {
      return dismissEnding();
    }
    if (r.kind !== "look") {
      throw new UsageError(`${command}: only an FYI is acknowledged; ${handleOf(r)} (${r.id}) is a ${r.kind}: answer or dismiss it; nothing changed`);
    }
    return acknowledgeEnding();
  };

/** What the board's page asks of a request: an answer (a line of text or an option letter), or to acknowledge or dismiss it. */
export type BoardReply = { readonly text: string } | { readonly close: "ack" | "dismiss" };

/** A click of the page that is recorded later than it was made (0204/A): its id and time. */
export interface ClickRef {
  readonly id: string;
  readonly at: string;
}

/** The answer's text as it is recorded, null for a closing; more than one line, nothing or too much is refused. */
function replyText(reply: BoardReply): string | null {
  const answer = "text" in reply ? reply.text.trim() : null;
  if (answer !== null && (answer === "" || /[\r\n]/.test(answer) || answer.length > BOARD_ANSWER_MAX)) {
    throw new UsageError(`Answer: one line of text or an option letter, at most ${BOARD_ANSWER_MAX} characters`);
  }
  return answer;
}

/** How a reply of the page ends its request, with the time of its click; `over`: `boardAnswer`'s. The ending refuses what the request doesn't take. */
export function boardEnding(reply: BoardReply, over?: string, at?: string): (r: Request) => Ending {
  const answer = replyText(reply);
  if (over !== undefined && answer === null) {
    throw new UsageError("Answer: a change is a new answer, not an acknowledgement or a dismissal; nothing changed");
  }
  const ending = answer === null ? closeEnding((reply as { close: "ack" | "dismiss" }).close === "ack" ? "--ack" : "--dismiss", "Answer") : over === undefined ? answerEnding("user", answer, undefined) : changeEnding("user", answer, undefined, "Answer");
  return (r) => ({ ...ending(r), ...(at === undefined ? {} : { at }) });
}

/** Refuses a wait: it asks no one. */
function refuseWait(r: Request | undefined): void {
  if (r !== undefined && r.state === "open" && isWait(r)) {
    throw new UsageError(`Answer: ${handleOf(r)} (${r.id}) is a wait, which asks no one: it ends when its condition holds; nothing changed`);
  }
}

/** Refuses what the record would refuse of a reply, by the request as the board last read it: no `git` runs (0204/A). */
export function refuseReply(r: Request, reply: BoardReply, over?: string): void {
  refuseWait(r);
  if (over === undefined && r.state !== "open") {
    ended({ request: r, ended: false, warning: null }, r.code, "Answer", true);
  }
  boardEnding(reply, over)(r);
  if (over !== undefined && closing(r)?.at !== over) {
    changedOver({ request: r, ended: false, warning: null }, r.code, "Answer");
  }
}

/** What the page shows before a change (0194/B): `answerFacts`, with the board's own reads. A request that takes no change is refused with the reason. */
export async function boardFacts(root: string, handle: string, reads: FactReads): Promise<{ readonly request: Request; readonly facts: AnswerFacts }> {
  // Another machine's board may have told the agent a moment ago; offline, the local record is what there is.
  await fetchBranchAsync(root, REQUESTS);
  const found = await boardRequest(root, handle, "Answer");
  const request = reads.outgoing?.(found) ?? found;
  const why = unchangeable(request);
  const facts = why === null ? await answerFacts(request, reads) : null;
  return facts === null ? fail(`Answer: ${handleOf(request)} (${request.id}) ${why ?? "is still open"}; nothing changed`) : { request, facts };
}

/** The longest answer the board's page sends (0082/D): one line. */
export const BOARD_ANSWER_MAX = 500;

/** The code a name or code of the page means; a name nothing matches is refused. */
export async function boardCode(root: string, handle: string, command: string): Promise<string> {
  const name = handle.trim();
  const code = strictCode(name);
  if (code !== null) {
    return code;
  }
  await fetchBranchAsync(root, REQUESTS);
  return matched((await loadRecordAsync(root)).requests, name, command) ?? fail(`${command}: no request ${handle} in this project; nothing changed`);
}

/** The request of this project's record the page's Retry, or its Change, names. */
export async function boardRequest(root: string, handle: string, command = "Retry"): Promise<Request> {
  const code = await boardCode(root, handle, command);
  return (await loadRecordAsync(root)).requests.find((x) => x.code === code) ?? fail(`${command}: no request ${handle} in this project; nothing changed`);
}

/**
 * The board's `answer` action (0082/D): the user's answer from the board's page, recorded as `braid answer <handle> <text>`
 * records it (`by: user`, a lone letter as its option). `handle` names a request of this project's record (its name or code);
 * a wait, which asks no one, and a request already answered, withdrawn or met are refused with the reason. A UsageError
 * is the refusal the page shows. Runs in the board process, so every `git` call is asynchronous.
 * `over`: a changed or late answer (0194/B), the time of the closing event the page showed; a newer one refuses it.
 * `click`: the saved click it records (0204/A): the event has its time, the commit its id.
 */
export async function boardAnswer(root: string, handle: string, reply: BoardReply, over?: string, click?: ClickRef): Promise<{ readonly request: Request; readonly warning: string | null }> {
  const ending = boardEnding(reply, over, click?.at);
  const code = knownCode((await loadRecordAsync(root)).requests, handle) ?? (await boardCode(root, handle, "Answer"));
  refuseWait((await loadRecordAsync(root)).requests.find((x) => x.code === code));
  const lifecycle = await loadLifecycleAsync(root);
  const done = await endRequestAsync(root, code, telling(ending, { recorder: null, follower: (x) => followerOf(x, lifecycle) }), over, click?.id);
  return over === undefined ? ended(done, code, "Answer", true) : changedOver(done, code, "Answer");
}

/** `braid withdraw <code>|<id> --why <reason>`: the asker no longer needs it; it stays on the record as withdrawn. */
export function withdrawCommand(root: string, args: readonly string[]): string {
  const { positionals, values } = parse("braid withdraw", args, { why: { type: "string" }, by: { type: "string" } });
  const why = str(values, "why")?.replace(/\s+/g, " ").trim();
  if (positionals.length !== 1 || why === undefined || why === "") {
    throw new UsageError("usage: braid withdraw <name|code>|<id>|pm/<slug> --why <reason> [--by coordinator|pm]");
  }
  publicText(root, [["--why", why]]);
  const found = target(root, positionals[0] ?? "", values, "braid withdraw");
  if ("none" in found) {
    return found.none;
  }
  const done = end(root, found, "braid withdraw", (r) => ({ state: "withdrawn", who: askerOf(r), text: why }));
  return `${handleOf(done.request)} ${done.request.id}: withdrawn: ${why}\n${warned(done.warning)}`;
}

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

const ETA_USAGE = 'usage: braid eta <name|code> <duration|time> ["<why>"] [--by coordinator|pm]  (a duration: 2h, 90m, 1h30m, 2d; a time: 16:30, or 2026-11-24T09:00; a time with no zone is this machine\'s local time, and the answer names the zone)';

/**
 * When an estimate given as `2h`, `90m`, `1h30m`, `2d` (from now), `16:30` (today, or tomorrow once it has passed)
 * or an ISO time (`2026-11-24T09:00`) comes, as ISO; null when it is none of them or an ISO time already past.
 */
export function etaAt(raw: string, now: Date): string | null {
  const d = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?$/.exec(raw);
  if (d !== null && raw !== "") {
    const ms = ((Number(d[1] ?? 0) * 24 + Number(d[2] ?? 0)) * 60 + Number(d[3] ?? 0)) * 60_000;
    return ms > 0 ? new Date(now.getTime() + ms).toISOString() : null;
  }
  const t = /^(\d{1,2}):(\d{2})$/.exec(raw);
  if (t !== null) {
    const [h, m] = [Number(t[1]), Number(t[2])];
    if (h > 23 || m > 59) {
      return null;
    }
    const at = new Date(now);
    at.setHours(h, m, 0, 0);
    if (at.getTime() <= now.getTime()) {
      at.setDate(at.getDate() + 1);
    }
    return at.toISOString();
  }
  const iso = /^\d{4}-\d{2}-\d{2}/.test(raw) ? Date.parse(raw) : Number.NaN;
  return Number.isNaN(iso) || iso <= now.getTime() ? null : new Date(iso).toISOString();
}

/** The machine's time zone at `at`, as `local time, UTC+02:00`: what a bare `16:30` was read in. */
export function zoneOf(at: Date): string {
  const off = -at.getTimezoneOffset();
  const abs = Math.abs(off);
  return `local time, UTC${off < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/** `in 40 min`, `in 2h 10m`, `in 1d 3h`. */
function inSpan(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) {
    return `in ${min} min`;
  }
  const [big, small, a, b] = min < 1440 ? [Math.floor(min / 60), min % 60, "h", "m"] : [Math.floor(min / 1440), Math.floor((min % 1440) / 60), "d", "h"];
  return `in ${big}${a}${small === 0 ? "" : ` ${small}${b}`}`;
}

/**
 * `braid eta <code> <duration|time> ["<why>"]`: the addressee of an open request says when it expects to get to it. Sets the
 * request's `eta` and appends an `eta` event with the why; a later call moves it. The running board reminds no sooner, and
 * reads the wait as stalled once it passes. By the coordinator, or the PM for a request to the PM (`--by` to say otherwise).
 */
export function etaCommand(root: string, args: readonly string[], opts: RequestOptions = {}): string {
  const { positionals, values } = parse("braid eta", args, { by: { type: "string" } });
  const [given, raw, ...rest] = positionals;
  if (given === undefined || raw === undefined || rest.length > 1) {
    throw new UsageError(ETA_USAGE);
  }
  const code = idLike(given) ? digitCode(root, given) ?? fail(`braid eta: ${given} is an item; give the request's name or code (yellow-bear-5asx, 5asx or q-5asx)`) : writtenCode(root, given, "braid eta");
  const now = (opts.now ?? (() => new Date()))();
  const at = etaAt(raw, now);
  if (at === null) {
    throw new UsageError(`braid eta: ${raw} is not a duration or a time to come (2h, 90m, 1h30m, 2d, 16:30 or 2026-11-24T09:00)`);
  }
  const by = str(values, "by");
  if (by !== undefined && by !== "coordinator" && by !== "pm") {
    throw new UsageError(`--by is coordinator or pm; got: ${by}`);
  }
  const why = rest[0] === undefined ? "" : oneLine(rest[0]);
  publicText(root, [["the why", why]]);
  // Someone else may have moved it or closed it: who it is by, and what it was before, are read inside the write.
  let before: string | null = null;
  const done = addEvent(root, code, (was) => {
    before = was.eta;
    const who: Who = by === "pm" || by === "coordinator" ? by : was.to === "pm" ? "pm" : "coordinator";
    return { event: "eta", at: now.toISOString(), by: who, text: at, ...(why === "" ? {} : { reason: why }) };
  });
  if (done === null) {
    throw new UsageError(`braid eta: no request ${code} on ${REQUESTS.branch}; nothing changed`);
  }
  const r = done.request;
  if (!done.added) {
    const last = closing(r);
    throw new UsageError(`braid eta: ${handleOf(r)} is ${r.state}${last === null ? "" : ` (closed ${stamp(last.at)})`}; an estimate is only for an open request; nothing changed`);
  }
  const whom = whomOf(r).trim();
  return `${handleOf(r)} (${r.id}${whom === "" ? "" : `, ${whom}`}): expected by ${clock(at, now)} (${inSpan(Date.parse(at) - now.getTime())}; ${zoneOf(new Date(at))})${before === null || before === at ? "" : `; was ${clock(before, now)}`}\n${warned(done.warning)}`;
}

/** Whom a request is for, as `braid requests` says it. */
function whomOf(r: Request): string {
  return askerOf(r) === "pm" ? "from the PM  " : r.forwarded !== undefined ? "forwarded by the PM  " : r.to === "pm" ? "to the PM  " : isQueued(r) ? `queued for the PM's go${r.queue.until === null ? "" : ` until ${stamp(r.queue.until)}`}  ` : isTimedWait(r) ? `waiting until ${stamp(r.doneWhen.slice(5))}  ` : r.to !== undefined && BRAID_TO.test(r.to) ? `to braid ${r.to}  ` : "";
}

/** Who an event is by; an estimate's coordinator is named by its braid (the addressee's), as the board's details panel says. */
function whoOf(r: Request, event: string, by: Who): string {
  return by === "coordinator" && event === "eta" ? `the ${BRAID_TO.test(r.to ?? "") ? (r.to ?? "") : r.id.slice(0, 4)} coordinator` : (WHO[by] ?? by);
}

/** One request with every event: `braid requests <code>`. */
function history(r: Request, unblocks: string): string {
  const facts = [
    `asked by ${WHO[askerOf(r)]}`,
    isQueued(r) ? "queued for the PM's go, nobody asked" : isTimedWait(r) ? "a timed wait, nobody asked" : `for ${r.to === undefined || r.to === "user" ? "the user" : r.to === "pm" ? "the PM" : `braid ${r.to}`}`,
    `done when ${r.doneWhen}`,
    ...(r.key === undefined ? [] : [`stop case ${r.key}`]),
    ...(r.pr === undefined ? [] : [`PR #${r.pr}${r.head === undefined ? "" : ` at ${r.head.slice(0, 7)}`}`]),
    ...(r.thread === null ? [] : [`thread ${r.thread}`]),
    ...(r.eta === null ? [] : [`eta ${r.eta}`]),
    ...(r.about === undefined ? [] : [`about ${r.about}`]),
    ...(r.beforeStart === true ? ["before start"] : []),
  ];
  const events = r.events.map((e) => `${stamp(e.at)}  ${e.event.padEnd(9)}  ${whoOf(r, e.event, e.by)}${e.text === undefined ? "" : `: ${oneLine(e.text)}`}${e.reason === undefined ? "" : ` (reason: ${e.reason})`}`);
  const options = optionLines(r).map((l) => `${l}\n`).join("");
  const context = r.context === undefined ? "" : `context:\n${r.context.split("\n").map((l) => `  ${l}`.trimEnd()).join("\n")}\n`;
  return `${handleOf(r)}  ${r.id}  ${isTimedWait(r) ? "wait" : kindWord(r.kind)}  ${r.state}${r.state === "open" && !isTimedWait(r) ? `  ${unblocks}` : ""}\n${r.text}\n${options}${context}${facts.join("; ")}\n${events.join("\n")}\n`;
}

/** One closed request on a line: code, item, kind, state, when, who, the request, and the answer or reason. */
function closedLine(r: Request): string {
  const last = closing(r);
  const said = last?.text === undefined ? "" : ` -> ${oneLine(last.text)}`;
  const reason = last?.reason === undefined ? "" : ` (reason: ${last.reason})`;
  return `${handleOf(r)}  ${r.id}  ${isTimedWait(r) ? "wait" : kindWord(r.kind)}  ${r.state}  ${last === null ? "" : `${stamp(last.at)}  by ${WHO[last.by] ?? last.by}`}  ${r.text}${said}${reason}`;
}

/** What `braid requests` says of what a request is about (0183/B): `about 0004/B  `, `before start  `, or nothing. */
const aboutOf = (r: Request): string => `${r.about === undefined ? "" : `about ${r.about}  `}${r.beforeStart === true ? "before start  " : ""}`;

/** Under a request's line in `braid requests`: its options as `A. …` lines and, when it has one, that its context is stored. */
const extras = (r: Request): string => [...optionLines(r), ...(r.context === undefined ? [] : ["context stored: braid requests <name> prints it"])].map((l) => `\n    ${l}`).join("");

const REQUESTS_USAGE = "usage: braid requests [<name|code>] [--closed [--since <YYYY-MM-DD>]]";

export function requestsCommand(root: string, args: readonly string[], opts: RequestOptions = {}): string {
  const { positionals, values } = parse("braid requests", args, { closed: { type: "boolean" }, since: { type: "string" } });
  const given = positionals[0];
  const closed = values["closed"] === true;
  const since = str(values, "since");
  if (given !== undefined && idLike(given) && digitCode(root, given) === null) {
    throw new UsageError(`braid requests: ${given} is an item; give the request's name or code (yellow-bear-5asx, 5asx or q-5asx)`);
  }
  if (positionals.length > 1 || (given !== undefined && closed) || (since !== undefined && !closed)) {
    throw new UsageError(REQUESTS_USAGE);
  }
  if (since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    throw new UsageError(`--since needs a date (YYYY-MM-DD); got: ${since}`);
  }
  // Fetched first, outside any lock, as `braid inbox` does; offline, the local copy is listed. A fetch up to 30 s old counts (`--fresh`: fetch now); a test's `gh` always fetches.
  const fetched = opts.gh === undefined ? fetchBranchCached(root, REQUESTS, readCacheMs()) : fetchBranch(root, REQUESTS);
  const offline = fetched.state === "offline" ? `warning: can't fetch ${REQUESTS.branch} from origin (${fetched.why}); listing the local copy\n` : "";
  const skipped = () =>
    loadRecord(root)
      .problems.map((p) => `warning: skipped ${p.file}: ${p.message}\n`)
      .join("");
  if (given !== undefined) {
    const code = codeOf(root, given, "braid requests");
    const r = loadRecord(root).requests.find((x) => x.code === code);
    if (r === undefined) {
      throw new UsageError(`no request ${code ?? `named ${given}`} on ${REQUESTS.branch}`);
    }
    return `${offline}${history(r, unblockLine(r, loadRequests(root), statused(root, prsOf(root, opts.gh ?? runGh, opts.gh === undefined ? readCacheMs() : undefined))))}`;
  }
  if (closed) {
    const done = loadRecord(root)
      .requests.filter((r) => r.state !== "open" && (since === undefined || (closing(r)?.at.slice(0, 10) ?? "") >= since))
      .sort((a, b) => (closing(b)?.at ?? "").localeCompare(closing(a)?.at ?? ""));
    return `${offline}${skipped()}${done.length === 0 ? `no closed requests${since === undefined ? "" : ` since ${since}`}\n` : `${done.map(closedLine).join("\n")}\n`}`;
  }
  const run = opts.gh ?? runGh;
  const list: Request[] = loadRequests(root);
  const now = (opts.now ?? (() => new Date()))();
  // The list is for reading: GitHub's pull requests may be up to 30 s old (`--fresh`: now). Answering a wait reads them now.
  const maxAge = opts.gh === undefined ? readCacheMs() : undefined;
  const ends = holding(list, conditions(root, list, run, now, maxAge));
  const braids = statused(root, prsOf(root, run, maxAge));
  if (list.length === 0) {
    return `${offline}${skipped()}no open requests\n`;
  }
  const when = (r: Request): string => (r.doneWhen === "answered" || r.kind === "review" || isTimedWait(r) ? "" : `done when ${r.doneWhen}  `);
  const eta = (r: Request): string => (r.eta === null ? "" : `expected by ${clock(r.eta, now)}  `);
  // A condition that holds is still open: only the running board's tick closes it (and wakes the asker).
  const holds = (r: Request): string => (ends.get(r.code)?.state === "met" ? "condition holds: the board wakes the asker  " : ends.has(r.code) ? "condition holds: the board withdraws it  " : "");
  return `${offline}${skipped()}${[...list].sort((a, b) => a.at.localeCompare(b.at)).map((r) => `${handleOf(r)}  ${r.id}  ${isTimedWait(r) ? "wait" : kindWord(r.kind)}  ${age(r.at, now)}  ${isTimedWait(r) ? "" : `${unblockLine(r, list, braids)}  `}${whomOf(r)}${aboutOf(r)}${when(r)}${eta(r)}${holds(r)}${r.text}${extras(r)}`).join("\n")}\n`;
}
