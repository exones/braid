// The commands of a braid's owner, the one agent that plans, builds and delivers it: `braid take`, `request-place`, `request-review` and
// `deliver`. Each says what the owner wants and runs today's commands for it (`new`, `launch`, `accept`, `handover`, `clean`), so the same
// records are written and the board sees no difference. Every one may be run again without a second effect, also after the old commands
// were used by hand, and each ends with `Next:`.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { artifactsDir } from "../braids/artifacts.js";
import { finished, parseBrief } from "../braids/brief.js";
import { loadKnownBraids } from "../braids/branches.js";
import { checkBraids } from "../braids/check.js";
import { reportProblem } from "../braids/evidence.js";
import { lastMove, loadLifecycle } from "../braids/lifecycle.js";
import { threadShort } from "../braids/logs.js";
import { checkPublicText, publicLinesFor } from "../braids/private-text.js";
import { mainCheckout, originRepoName } from "../braids/repo.js";
import { closing, CONTEXT_MAX, loadRecord, loadRequests, REQUESTS_BRANCH, type Request } from "../braids/requests.js";
import { loadReviews } from "../braids/reviews.js";
import { sprinterLinks } from "../braids/sprinters.js";
import { locked, renameRetry } from "../braids/state.js";
import type { Braid, Item } from "../braids/store.js";
import { threadTitle, titleRepoName } from "../braids/title.js";
import { handleOf } from "../braids/words.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { workFolder } from "../braids/worktrees.js";
import { slugify } from "../braids/write.js";
import { runGh, type GhRunner } from "../board/github.js";
import { t3Note } from "../board/t3.js";
import { braidHome } from "../notify/config.js";
import { autonomyCommand } from "./autonomy.js";
import { ALWAYS_THE_USERS, ownerMayDecide } from "./owner-autonomy.js";
import { ownerOf, saysMerge } from "../braids/owners.js";
import { noteOwner, tellPm } from "./owners.js";
import { sincePlanned } from "./since-planned.js";
import { dropScratch, scratchFolder, SCRATCH_RULE } from "./scratch.js";
import { recordStatuses } from "./braids.js";
import { cleanCommand } from "./clean.js";
import { read } from "./coordinate.js";
import { acceptCommand, gh, openBoxes, retryingReads, view } from "./done.js";
import { find, newBraid, parse, str } from "./edit.js";
import { gateCommand } from "./gate.js";
import { handoffCommand } from "./handoff.js";
import { launchCommand, NO_PLACE_EXIT, type LaunchOptions } from "./launch.js";
import { PAUSE_EXIT } from "./limits.js";
import {
  answer, answerThere, checkoutFor, clock, commitFolder, commitOf, fillForm, firstLineOf, freeHere, freshMain, git, inner, itemOf, me, must, programmeRunning, push, REPORT_FORM, requestOptions, sources,
  threadFlag, unfilled, workRoot, type ItemRef, type OwnerOptions, type OwnerResult,
} from "./owner-common.js";
import { prWaitCommand } from "./pr-wait.js";
import { answerCommand, handoverCommand, withdrawCommand } from "./requests.js";
import { resultPage } from "./result-page.js";
import { mainBranch, plain, tip, worktrees } from "./start.js";
import { UsageError } from "./usage-error.js";
import { waitForCommand } from "./waitfor.js";

/** After this many reviews the open points go to whoever merges. */
export const REVIEW_ROUNDS = 3;
/** One wait for the checks stays under the longest command an agent's host lets run. */
const CHECKS_MINUTES = "25";

/** What the owner is told only when its braid is in a programme. */
const IN_A_PROGRAMME = `This braid is part of a programme. Its PM decides what runs and when it is merged; \`braid deliver\` hands your work there by itself. Your questions still go to the user. The PM hears from you only when
- your plan touches something another running braid also changes, or that others build on,
- the job grows past about twice what was planned, or should become several,
- something outside your braid blocks you, and the PM can move it,
- your question would change a rule of the project (AGENTS.md, BRAID.md), or its answer holds for other braids too; the PM brings it to the user if it is the user's,
- a brief planned a while ago no longer fits what is in main now: its goal, a decision in it, or all of it is there already,
- the PM merges here without the user, and the third review still left something open:
braid ask <braid_id> "<what>" --to pm --context-file <context_file>`;

const openOn = (root: string, id: string): Request[] => loadRequests(root).filter((r) => r.id === id);
/** Whether the user has to answer it: asked of them, or brought to them by the PM. */
const usersOwn = (r: Request): boolean => r.forwarded !== undefined || r.to === undefined || r.to === "user";

/** The item as the checkout has it, with its braid. */
function itemAt(root: string, id: string, command: string): { readonly item: Item; readonly braid: Braid } {
  const braids = loadKnownBraids(root, id.slice(0, 4));
  const { item } = find(braids, id, command);
  return { item, braid: braids.find((b) => b.number === id.slice(0, 4)) as Braid };
}

// ---------------------------------------------------------------- take

const TAKE_USAGE = 'usage: braid take <braid_id>  or  braid take --new "<short_title>"';

/** `braid take`: this job is mine. Finds or makes the braid and the folder to work in, and prints all its owner needs to go on. */
export async function takeCommand(root: string, args: readonly string[], opts: OwnerOptions = {}): Promise<OwnerResult> {
  const { positionals, values } = parse("braid take", args, { new: { type: "string" } });
  const title = str(values, "new");
  if (title === undefined ? positionals.length !== 1 : positionals.length > 0) {
    throw new UsageError(TAKE_USAGE);
  }
  return title === undefined ? await takeExisting(root, itemOf(positionals[0], TAKE_USAGE), opts) : await takeNew(root, title, opts);
}

/** The open braid of the same name, if there is one; it may so far be only a branch in a worktree. */
export function sameName(root: string, slug: string): string | null {
  const known = loadKnownBraids(root).find((b) => b.folder.endsWith(`-${slug}`) && b.folder.length === "braids/0000-".length + slug.length && !finished(b.brief.status));
  return known?.number ?? worktrees(root).flatMap((w) => new RegExp(`^braid/(\\d{4})-${slug}$`).exec(w.branch ?? "")?.[1] ?? [])[0] ?? null;
}

export interface MadeBraid {
  readonly number: string;
  /** `braids/0231-export-invoices`. */
  readonly folder: string;
  readonly branch: string;
  /** The checkout it was made in. */
  readonly root: string;
  readonly stderr: string;
}

/** A new braid on its own branch from main, in a new worktree or, for its owner, this thread's free checkout; `braid new` gives the number. */
export async function makeBraid(root: string, title: string, owner: boolean, opts: OwnerOptions): Promise<MadeBraid> {
  const env = opts.env ?? process.env;
  const base = freshMain(root);
  const there = sameName(root, slugify(title, "braid"));
  if (there !== null) {
    throw new UsageError(`there is already ${there} with this name: braid take ${there}; nothing was created`);
  }
  const here = owner && freeHere(root);
  const before = git(root, "symbolic-ref", "--short", "-q", "HEAD").stdout.trim();
  const parent = agentsDir(root, env);
  mkdirSync(parent, { recursive: true });
  const first = here ? root : mkdtempSync(join(parent, "new-"));
  try {
    must(root, "can't make the folder for the braid", ...(here ? ["switch", "-q", "--detach", base] : ["worktree", "add", "-q", "--detach", first, base]));
    const made = await inner(opts, ["new", title], () => newBraid(first, [title]));
    const [, number = "", folder = ""] = /^Created (\d{4}) (braids\/\S+)/m.exec(made.stdout) ?? [];
    const branch = `braid/${folder.slice("braids/".length)}`;
    must(first, `can't make the branch ${branch}`, "switch", "-q", "--no-track", "-c", branch);
    // The number is known only now. A folder that can't be renamed (a program has it open) keeps its name: nothing reads it.
    const named = join(parent, workFolder(number, null));
    const moved = !here && !existsSync(named) && git(root, "worktree", "move", first, named).status === 0;
    return { number, folder, branch, root: resolve(moved ? named : first), stderr: made.stderr };
  } catch (error) {
    if (here) {
      git(root, "switch", "-q", before);
    } else {
      git(root, "worktree", "remove", "--force", first);
      rmSync(first, { recursive: true, force: true });
    }
    throw error;
  }
}

const nowOf = (o: OwnerOptions): Date => (o.now ?? (() => new Date()))();

async function takeNew(root: string, title: string, opts: OwnerOptions): Promise<OwnerResult> {
  const made = await makeBraid(root, title, true, opts);
  const { number } = made;
  noteOwner(root, number, opts);
  fillForm(join(made.root, made.folder, "brief.md"));
  // On the branch from the start, so every other command and session finds it.
  commitFolder(made.root, made.folder, `docs(braids): ${number} ${title}`);
  return answer(
    [`${number} ${title}`, ...where(root, made.root, made.folder, { id: number, number, letter: null }, title, opts), ownerMayDecide(made.root, number, parseBrief(readFileSync(join(made.root, made.folder, "brief.md"), "utf8"), `${made.folder}/brief.md`, number), nowOf(opts))],
    `write ${made.folder}/brief.md (the form is in it) and commit it; ask the user what is expensive to change later; then braid request-place ${number}`,
    made.stderr,
  );
}

const where = (root: string, folder: string, item: string, t: Pick<ItemRef, "id" | "number" | "letter">, title: string, opts: OwnerOptions): string[] => [
  `Folder: ${folder} (work only there)`,
  `Scratch folder: ${scratchFolder(root, folder, t, opts)} (${SCRATCH_RULE})`,
  `Brief: ${item}/brief.md`,
  `Title of this thread: ${threadTitle(titleRepoName(root), t.id, "coordinator", title)} (in T3: t3_thread_update, unless it has it)`,
];

/** The hand-off of the owner before; null when none was written. */
function handoffOf(root: string, number: string): string | null {
  try {
    return `\nHand-off of the owner before you:\n${handoffCommand(root, [number])}`;
  } catch {
    return null;
  }
}

/** Whether the branch holds more than its plan; also true when Git can't tell. */
function hasCode(folder: string, from: string): boolean {
  const own = git(folder, "diff", "--name-only", `${from}...HEAD`);
  return own.status !== 0 || own.stdout.split(/\r?\n/).some((f) => f !== "" && !f.startsWith("braids/"));
}

/**
 * A braid may have waited in the line for weeks: while its branch holds only its plan (`braids/`), take brings it up to the branch it came
 * from, so its owner doesn't plan on old code. Says what it did; null when there was nothing to do or something is built already.
 */
function bringUp(folder: string, from: string): string | null {
  const behind = Number(git(folder, "rev-list", "--count", `HEAD..${from}`).stdout.trim() || "0");
  const clean = git(folder, "status", "--porcelain", "--untracked-files=no").stdout.trim() === "";
  if (behind === 0 || !clean || hasCode(folder, from)) {
    return null;
  }
  const name = from.replace(/^origin\//, "");
  const commits = `${behind} ${behind === 1 ? "commit" : "commits"}`;
  if (git(folder, "merge", "-q", "-m", `chore: merge ${name}`, from).status === 0) {
    return `Its branch was ${commits} behind ${name}; ${name} is merged in now.`;
  }
  git(folder, "merge", "--abort");
  return `Its branch is ${commits} behind ${name}, and merging ${name} in conflicts: do that first.`;
}

async function takeExisting(root: string, t: ItemRef, opts: OwnerOptions): Promise<OwnerResult> {
  const { id, number, letter } = t;
  const base = freshMain(root);
  const w = await read(root, number, "take", { ...sources(opts), braidOf: number, noDoneDates: true });
  const { item } = find([w.braid], id, "braid take");
  const card = letter === null ? w.card : w.card.strands.find((s) => s.id === id);
  const ended = card?.status === "Dropped" ? "dropped" : card?.lane === "Done" ? "done" : null;
  if (ended !== null) {
    throw new UsageError(`${id} is ${ended}; nothing was taken`);
  }
  // Another agent works on it: the older skills' coordinator, worker or sprinter, or another owner.
  const worker = (w.t3.threads.get(id) ?? []).find((a) => a.role === "worker")?.id;
  const sprinter = letter === null ? sprinterLinks(loadReviews(root)).get(number)?.thread : undefined;
  const other = [letter === null ? w.t3.coordinators?.get(number)?.id : undefined, worker, sprinter !== undefined && w.t3.states?.get(sprinter) === "running" ? sprinter : undefined].find((a) => a !== undefined && a !== me(opts));
  if (other !== undefined) {
    throw new UsageError(`${id} is being worked on by another agent (thread ${other}); nothing was taken`);
  }
  const known = ownerOf(root, number) === me(opts);
  noteOwner(root, number, opts);
  const own = tip(w.refs.filter((r) => r.number === number && r.letter === letter));
  const above = tip(w.refs.filter((r) => r.number === number && r.letter === null));
  if (letter !== null && above === undefined) {
    throw new UsageError(`braid ${number} has no branch yet: braid take ${number} first`);
  }
  const branch = own === undefined ? `braid/${letter === null ? item.folder.slice("braids/".length) : `${number}/${item.folder.slice(item.folder.lastIndexOf("/") + 1)}`}` : plain(own);
  const from = letter === null ? base : (above?.branch ?? base);
  const folder = checkoutFor(root, workFolder(number, letter), branch, from, opts.env ?? process.env);
  const file = join(folder, item.folder, "brief.md");
  const started = lastMove(loadLifecycle(root).get(id))?.kind === "started";
  const pr = w.github.prs.get(id);
  const brought = pr === undefined ? bringUp(folder, from) : null;
  const added = !started && pr === undefined && existsSync(file) && fillForm(file);
  const text = existsSync(file) ? readFileSync(file, "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "") : item.brief.body;
  // The one who built it knows what it was built on; a new owner doesn't.
  const built = hasCode(folder, from);
  const inProgramme = programmeRunning(root, number) !== null;
  const since = letter !== null || pr !== undefined || (built && known) ? null : sincePlanned({ id, folder, brief: `${item.folder}/brief.md`, text, main: base, built, programme: inProgramme, now: nowOf(opts) });
  const open = openOn(root, id);
  const merge = open.find((r) => r.kind === "review");
  // An FYI (`look`) needs no answer, so nothing waits for it.
  const asked = open.find((r) => r.kind !== "look" && (usersOwn(r) || r.to === "pm"));
  const review = `braid request-review ${id}`;
  const next =
    merge !== undefined ? `end your turn: ${handleOf(merge)} waits for the merge`
    : asked !== undefined ? `end your turn: ${handleOf(asked)} waits for an answer, and the board wakes you`
    : pr?.state === "open" ? `read the newest comments on ${pr.url}; fix what is worth it and ${review}, or braid deliver ${id} --file <result_page_file>`
    : letter === null && w.braid.strands.length > 0 ? `go on with its strands, one after the other (braid take ${id}/<letter>); then the whole: ${review}`
    : started ? `go on building; then ${review}`
    : `${unfilled(text).length > 0 ? `complete ${item.folder}/brief.md and commit it; ask the user what is expensive to change later; then ` : ""}braid request-place ${id}`;
  const first = since === null || merge !== undefined || asked !== undefined ? "" : "check the brief against what came in since (above); then ";
  return answer(
    [
      `${id} ${item.brief.title}`,
      ...where(root, folder, item.folder, t, item.brief.title, opts),
      brought,
      pr === undefined ? null : `Pull request: ${pr.url} (${pr.state})`,
      open.length === 0 ? null : `Open:\n${open.map((r) => `  ${handleOf(r)}: ${r.text} (${usersOwn(r) ? "the user's" : r.to === "pm" ? "the PM's" : "a wait"})`).join("\n")}`,
      answerThere(text),
      `\n${text.trim()}`,
      since,
      added ? "\n(The brief lacked parts: their form is at its end.)" : null,
      started && !existsSync(join(folder, item.folder, "report.md")) ? `\nThe report, ${item.folder}/report.md, when it works. ${ITS_FORM}` : null,
      handoffOf(root, number),
      ownerMayDecide(folder, number, w.braid.brief, nowOf(opts)),
      !inProgramme ? null : `\n${IN_A_PROGRAMME.replace("<braid_id>", id)}`,
    ],
    `${first}${next}`,
    t3Note(w.t3),
  );
}

// ---------------------------------------------------------------- request-place

/** Brief, report and logs are public with the branch and the pull request: no local paths, no names of people or computers. */
function publishable(root: string, branch: string, item: Item): void {
  const files = readdirSync(join(root, item.folder)).filter((f) => f.endsWith(".md"));
  checkPublicText(root, branch, files.map((f) => [`${item.folder}/${f}`, readFileSync(join(root, item.folder, f), "utf8"), () => onGithub(root, [branch], `${item.folder}/${f}`)] as const), "nothing was pushed");
}

/** What GitHub has of a file, as last fetched: on these branches and on main. */
const onGithub = (root: string, branches: readonly string[], path: string): string =>
  [...branches, mainBranch(root)].map((b) => git(root, "show", `refs/remotes/origin/${b}:${path}`)).filter((r) => r.status === 0).map((r) => r.stdout).join("\n");

/** The branches a push of this item publishes: its own, and for a strand its braid's, which GitHub needs as the base of the pull request. */
function branchesOf(root: string, branch: string, t: ItemRef, braid: Braid): readonly string[] {
  const above = `braid/${braid.folder.slice("braids/".length)}`;
  return t.letter !== null && commitOf(root, `refs/heads/${above}`) !== null ? [above, branch] : [branch];
}

/** Refuses private words in the commits a push would publish: every commit counts, also what a later one took out again. */
function pushable(root: string, branches: readonly string[]): void {
  for (const [i, branch] of branches.entries()) {
    const log = must(root, "can't read the commits to push", "-c", "core.quotePath=false", "log", "-p", "--no-color", "--no-ext-diff", "--no-renames", "--format=", `refs/heads/${branch}`, "--not", "--remotes", ...branches.slice(0, i).map((b) => `refs/heads/${b}`), "--", "braids");
    const files = new Map<string, string[]>();
    let lines: string[] = [];
    let header = false;
    for (const l of log.split(/\r?\n/)) {
      if (l.startsWith("diff --git ")) {
        header = true;
      } else if (header && l.startsWith("+++ ")) {
        const path = l.slice("+++ b/".length);
        files.set(path, (lines = files.get(path) ?? []));
      } else if (l.startsWith("@@ ")) {
        header = false;
      } else if (!header && l.startsWith("+")) {
        lines.push(l.slice(1));
      }
    }
    const what = (path: string): string => `${path} in a commit of ${branch} not pushed yet (rewording the file isn't enough: git commit --amend, or git reset --soft to the last pushed commit and commit again)`;
    checkPublicText(root, branch, [...files].map(([path, added]) => [what(path), added.join("\n"), () => onGithub(root, branches, path)] as const), "nothing was pushed");
  }
}

/** Pushes the item's branch; for a strand its braid's too, which GitHub needs as the base of the pull request. */
function pushItem(root: string, branch: string, t: ItemRef, braid: Braid): void {
  const branches = branchesOf(root, branch, t, braid);
  const above = `braid/${braid.folder.slice("braids/".length)}`;
  const both = branches.length === 2;
  pushable(root, branches);
  // A merged strand moved it on GitHub: then GitHub has all of this copy, and there is nothing to push.
  const remote = `refs/remotes/origin/${above}`;
  const there = both && git(root, "fetch", "-q", "origin", `+refs/heads/${above}:${remote}`).status === 0 && git(root, "merge-base", "--is-ancestor", `refs/heads/${above}`, remote).status === 0;
  if (both && !there) {
    must(root, `can't push ${above}`, "push", "-q", "origin", `refs/heads/${above}:refs/heads/${above}`);
  }
  push(root, branch);
}

const launchOptions = (o: OwnerOptions): LaunchOptions => ({
  ...clock(o),
  src: sources(o),
  ...(o.gh === undefined ? {} : { gh: o.gh }),
  ...(o.t3 === undefined ? {} : { t3: o.t3 }),
  ...(o.signIn === undefined ? {} : { signIn: o.signIn }),
  ...(o.caches === undefined ? {} : { caches: o.caches }),
  ...(o.home === undefined ? {} : { home: o.home }),
  ...(o.traceHome === undefined ? {} : { traceHome: o.traceHome }),
  ...(o.preflight === undefined ? {} : { preflight: o.preflight }),
});

/** What a launch refused for a limit or for want of a place says; null for one that went ahead. Something always wakes the owner again. */
function refused(root: string, id: string, out: OwnerResult, again: string, opts: OwnerOptions): OwnerResult | null {
  if (out.code !== PAUSE_EXIT && out.code !== NO_PLACE_EXIT) {
    return null;
  }
  const what = out.code === PAUSE_EXIT ? "the end of a usage limit" : "a free place";
  // In a programme's line its PM is told of the free place and starts the braid again; otherwise an hour's wait does it.
  const inLine = out.code === NO_PLACE_EXIT && out.stderr.includes("waits in its programme's line");
  if (!inLine && !openOn(root, id).some((r) => r.to === "self" && r.text === what)) {
    waitForCommand(root, [id, what, "--until", "1h", ...threadFlag(opts)], requestOptions(opts));
  }
  const words = out.stderr.trim().split("\n").filter((l) => !l.includes("is in no line, so nobody is told"));
  return answer([...words, inLine ? null : "The board wakes you in an hour."], `end your turn; woken, run ${again} again`, "", out.code);
}

/** `braid request-place`: may I start building? The limits, the free place and the start on record, as for a worker's launch, without an agent. */
export async function requestPlaceCommand(root: string, args: readonly string[], opts: OwnerOptions = {}): Promise<OwnerResult> {
  const { positionals } = parse("braid request-place", args, {});
  const t = itemOf(positionals.length === 1 ? positionals[0] : undefined, "usage: braid request-place <braid_id>");
  const { id } = t;
  const at = workRoot(root, t);
  const { item, braid } = itemAt(at.root, id, "braid request-place");
  if (t.letter === null && braid.strands.length > 0) {
    throw new UsageError(`${id} has strands, and each asks for its own place: braid request-place ${id}/<letter>`);
  }
  const gaps = unfilled(readFileSync(join(at.root, item.folder, "brief.md"), "utf8"));
  if (gaps.length > 0) {
    throw new UsageError(`${item.folder}/brief.md still has open places: ${gaps.join(", ")}; fill them in or take the line out, then run this again`);
  }
  publishable(at.root, at.branch, item);
  commitFolder(at.root, item.folder, `docs(braids): plan ${id}`);
  pushItem(at.root, at.branch, t, braid);
  const argv = ["launch", id, "--role", "worker", ...threadFlag(opts)];
  // `launch` prints the input for a worker's agent; the owner builds it itself, so that stays unsaid.
  const out = await launchCommand(at.root, argv.slice(1), { ...launchOptions(opts), owner: true });
  const no = refused(root, id, out, `braid request-place ${id}`, opts);
  if (no !== null) {
    return no;
  }
  opts.trace?.(argv, Date.now());
  return answer([`${id} may be built.`, `\nThe report, ${item.folder}/report.md, when it works. ${ITS_FORM}`], `build it in ${at.root}, tick each box you have seen work, write ${item.folder}/report.md, commit; then braid request-review ${id}. It runs the whole gate: before it, run only the tests of what you change, and start it in the background`, out.stderr);
}

// ---------------------------------------------------------------- request-review

interface Asked {
  readonly id: string;
  readonly head: string;
  readonly pr: number;
  /** When the review was asked for, ISO. */
  readonly at: string;
}

const askedFile = (root: string): string => join(mainCheckout(root), ".braid", "asked-reviews.json");

function readAsked(file: string): Asked[] {
  try {
    const all: unknown = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(all) ? (all as Partial<Asked>[]).filter((a): a is Asked => typeof a?.id === "string" && typeof a.head === "string" && typeof a.at === "string" && typeof a.pr === "number") : [];
  } catch {
    return []; // none was asked yet
  }
}

/** The reviews asked for an item, oldest first. */
const askedReviews = (root: string, id: string): Asked[] => readAsked(askedFile(root)).filter((a) => a.id === id);

/** `instead`: the request nobody answered, whose place this one takes. */
function recordAsked(root: string, asked: Asked, instead: Asked | null): void {
  const file = askedFile(root);
  locked(
    file,
    () => {
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify([...readAsked(file).filter((a) => instead === null || a.id !== instead.id || a.at !== instead.at || a.head !== instead.head), asked], null, 2)}\n`);
      renameRetry(tmp, file);
    },
    "the record of asked reviews",
  );
}

/** Files nobody has to look at again: the braid's own folder, and texts that instruct no agent. */
const isText = (path: string): boolean => path.startsWith("braids/") || (/\.md$/i.test(path) && !/(?:^|\/)(?:\.agents\/|\.claude\/|autonomy\/|(?:AGENTS|CLAUDE|BRAID|SKILL)\.md$)/i.test(path));

/** The files changed between two commits that need a look; null when it can't be told. */
function toReview(root: string, from: string, to: string): string[] | null {
  const r = from === to ? null : git(root, "diff", "--name-only", from, to);
  return r === null ? [] : r.status !== 0 ? null : r.stdout.split(/\r?\n/).filter((f) => f !== "" && !isText(f));
}

interface PrRef {
  readonly number: number;
  readonly url: string;
  readonly state: string;
  readonly isDraft?: boolean;
}

/** The pull request of a branch: the open one, else the newest. */
function prOf(run: GhRunner, root: string, branch: string): PrRef | null {
  const found = JSON.parse(gh(run, root, ["pr", "list", "--head", branch, "--state", "all", "--json", "number,url,state,isDraft"], `can't list the pull requests of ${branch}`)) as PrRef[];
  return found.find((p) => p.state === "OPEN") ?? found.sort((a, b) => b.number - a.number)[0] ?? null;
}

/** The subject of the newest commit that changed more than the braid's folder, else the item's name; always with the id. */
function prTitle(root: string, base: string, item: Item): string {
  const r = git(root, "log", "-1", "--no-merges", "--format=%s", `origin/${base}..HEAD`, "--", ".", ":(exclude)braids");
  const title = (r.status === 0 ? r.stdout.trim() : "") || item.brief.title;
  return title.includes(item.brief.id) ? title : `${title} (${item.brief.id})`;
}

/**
 * Makes the pull request with the owner's report as its text; a later call never rewrites what stands there. It is a draft, so GitHub
 * lets nobody merge it, until `deliver` says it is ready. GitHub has no drafts for private projects of a free account: there it is a plain one.
 */
function makePr(run: GhRunner, root: string, base: string, branch: string, item: Item, text: string): PrRef {
  const folder = mkdtempSync(join(tmpdir(), "braid-pr-"));
  try {
    const body = join(folder, "body.md");
    writeFileSync(body, text);
    const create = ["pr", "create", "--base", base, "--head", branch, "--title", prTitle(root, base, item), "--body-file", body];
    try {
      gh(run, root, [...create, "--draft"], "can't make the pull request");
    } catch (error) {
      if (!/draft pull requests are not supported/i.test(error instanceof Error ? error.message : "")) {
        throw error;
      }
      gh(run, root, create, "can't make the pull request");
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  const pr = prOf(run, root, branch);
  if (pr === null) {
    throw new UsageError(`GitHub made the pull request of ${item.brief.id} but doesn't list it yet; run this again`);
  }
  return pr;
}

/** Work on a delivered pull request goes on: a draft again, where GitHub has drafts. Without them nothing is lost: a merge is for one commit. */
function backToDraft(run: GhRunner, root: string, pr: PrRef): void {
  if (pr.isDraft !== true) {
    run(root, ["pr", "ready", String(pr.number), "--undo"]);
  }
}

/** The workflows that skip a draft: what they say about one is no result. `deaf`: those that marking it ready doesn't start. */
function draftSkippers(root: string): { readonly all: readonly string[]; readonly deaf: readonly string[] } {
  const dir = join(root, ".github", "workflows");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.ya?ml$/i.test(f)).map((f) => ({ f, text: readFileSync(join(dir, f), "utf8") })) : [];
  const skip = files.filter(({ text }) => /\bpull_request\.draft\b/.test(text));
  return { all: skip.map(({ f }) => f), deaf: skip.filter(({ text }) => !/\bready_for_review\b/.test(text)).map(({ f }) => f) };
}

/** How often, and how many seconds apart, a pull request just marked ready is asked whether its checks have started. */
const READY_POLLS = 30;
const READY_POLL_SECONDS = 10;

/** Marks a draft ready and waits until the checks that skipped it have started anew; false, and a draft again, when none does. */
async function readyAndStarted(run: GhRunner, root: string, pr: PrRef, sleep: (ms: number) => Promise<void>): Promise<boolean> {
  const runs = (): readonly string[] => {
    const out = JSON.parse(gh(run, root, ["pr", "view", String(pr.number), "--json", "statusCheckRollup"], `can't read the checks of pull request #${pr.number}`)) as { statusCheckRollup?: readonly { name?: string; context?: string; startedAt?: string; detailsUrl?: string }[] | null };
    return (out.statusCheckRollup ?? []).map((c) => [c.name ?? c.context, c.startedAt, c.detailsUrl].join(" "));
  };
  const before = new Set(runs());
  gh(run, root, ["pr", "ready", String(pr.number)], `can't mark pull request #${pr.number} as ready`);
  for (let i = 0; i < READY_POLLS; i++) {
    await sleep(READY_POLL_SECONDS * 1000);
    if (runs().some((r) => !before.has(r))) {
      return true;
    }
  }
  run(root, ["pr", "ready", String(pr.number), "--undo"]);
  return false;
}

/** The form as `take` and `request-place` show it, before the report is written, and a refusal for a report without its parts. */
const ITS_FORM = `Its form:\n\n${REPORT_FORM}`;

/** What a reviewer shouldn't have to find: boxes, report and form. */
function notReadyYet(root: string, item: Item): string[] {
  const file = join(root, item.folder, "report.md");
  if (!existsSync(file)) {
    return [`${item.folder}/report.md is missing. ${ITS_FORM}`];
  }
  const report = readFileSync(file, "utf8");
  const boxes = openBoxes(readFileSync(join(root, item.folder, "brief.md"), "utf8"));
  const problem = reportProblem(report);
  return [
    ...(boxes.length === 0 ? [] : [`boxes not ticked: ${boxes.join("; ")} (tick what you have seen work; a goal that changed is the user's)`]),
    ...(unfilled(report).length === 0 ? [] : [`report.md still has open places: ${unfilled(report).join(", ")}`]),
    ...(problem === null ? [] : [`report.md ${problem}. ${ITS_FORM}`]),
    ...checkBraids(root).errors.filter((e) => e.replaceAll("\\", "/").includes(`${item.folder}/`)),
  ];
}

/** `braid request-review`: look at it. Checks what a reviewer shouldn't have to, makes the pull request, and prints the reviewer's first message. */
export async function requestReviewCommand(root: string, args: readonly string[], opts: OwnerOptions = {}): Promise<OwnerResult> {
  const { positionals, values } = parse("braid request-review", args, { again: { type: "boolean" } });
  const t = itemOf(positionals.length === 1 ? positionals[0] : undefined, "usage: braid request-review <braid_id> [--again]");
  const { id, number, letter } = t;
  const at = workRoot(root, t);
  const here = at.root;
  const { item, braid } = itemAt(here, id, "braid request-review");
  const loose = git(here, "status", "--porcelain").stdout.split(/\r?\n/).filter((l) => l !== "").map((l) => l.slice(3).replace(/^"|"$/g, "")).filter((p) => !p.startsWith("braids/"));
  if (loose.length > 0) {
    throw new UsageError(`not committed: ${loose.join(", ")}; commit it or take it out, then run this again`);
  }
  const wrong = notReadyYet(here, item);
  if (wrong.length > 0) {
    throw new UsageError(`${id} isn't ready for a review:\n${wrong.map((l) => `- ${l}`).join("\n")}`);
  }
  publishable(here, at.branch, item);
  commitFolder(here, item.folder, `docs(braids): report for ${id}`);
  // Before the gate, which takes minutes: what the push at the end would refuse.
  pushable(here, branchesOf(here, at.branch, t, braid));

  // The same commit again is the same question, not a new round.
  const head = must(here, "can't read the branch", "rev-parse", "HEAD");
  const run = retryingReads(opts.gh ?? runGh);
  const asked = askedReviews(root, id);
  const last = asked.at(-1);
  const again = last?.head === head;
  // A request nobody answered was no review: this one takes its place and covers all it covered.
  const answers = last === undefined || again ? null : reviewSince(run, here, last);
  const unanswered = last !== undefined && answers !== null && answers.said === null ? last : null;
  const other = answers?.other ?? null;
  const before = unanswered === null ? asked : asked.slice(0, -1);
  const round = again ? before.length : before.length + 1;
  if (last !== undefined && !again) {
    if (toReview(here, last.head, head)?.length === 0 && !(unanswered !== null && values["again"] === true)) {
      pushItem(here, at.branch, t, braid);
      if (unanswered !== null && other !== null) {
        return answer([`Only texts changed since the review asked for at ${last.at}, and ${notNamed(other, last)}.`], `wait for the reviewer, or if it has finished, ${POST_AGAIN}; only if it is gone: braid request-review ${id} --again`);
      }
      if (unanswered !== null) {
        return answer([`Only texts changed since the review asked for at ${last.at}, and that one has no answer yet: it still counts for this.`], `wait for it; only if that reviewer is gone: braid request-review ${id} --again`);
      }
      return answer(["Since the last review only texts changed, so none is needed."], `braid deliver ${id} --file <result_page_file>`);
    }
    if (round > REVIEW_ROUNDS && values["again"] !== true) {
      return answer(
        [`${id} had ${before.length} reviews, and that many are not an approval. Whoever merges decides now.`],
        `braid ask ${id} "<what is still open>" with what works, what is open and why${programmeRunning(root, number) === null ? "" : " (--to pm when the PM merges here without the user)"}, and end your turn; on a yes to one more: braid request-review ${id} --again`,
        "",
        1,
      );
    }
  }
  if (!again) {
    opts.say?.("running the gate");
    const code = await (opts.gate ?? ((r: string) => gateCommand(r, [])))(here);
    if (code !== 0) {
      return answer([`The gate failed (exit ${code}); nothing was pushed.`], `fix it, then braid request-review ${id}`, "", 1);
    }
  }
  const found = prOf(run, here, at.branch);
  if (found !== null && found.state !== "OPEN") {
    throw new UsageError(`pull request #${found.number} of ${id} is ${found.state.toLowerCase()}; nothing was asked`);
  }
  if (found !== null && !again) {
    backToDraft(run, here, found);
  }
  pushItem(here, at.branch, t, braid);
  const pr = found ?? makePr(run, here, letter === null ? mainBranch(here) : `braid/${braid.folder.slice("braids/".length)}`, at.branch, item, readFileSync(join(here, item.folder, "report.md"), "utf8"));

  const previous = before.at(again ? -2 : -1);
  const focus = [
    ...(previous === undefined ? [] : [`only what changed since ${previous.head.slice(0, 8)}, and the points still open in the last review`]),
    ...(letter === null && braid.strands.length > 0 ? ["each strand was reviewed, so look at what they do together"] : []),
  ].join("; ");
  // What was let through as harmless, by its owner or in another braid's log: the reviewer looks at it too.
  const called = publicLinesFor(here, join(here, item.folder));
  const judged = called.length === 0 ? "" : `\nThe logs say these are no private details, look whether that is true: ${called.join("; ")}.`;
  const argv = ["launch", id, "--role", "review", "--pr", String(pr.number), ...threadFlag(opts), ...(focus === "" ? [] : ["--focus", focus])];
  const out = await launchCommand(here, argv.slice(1), { ...launchOptions(opts), head, scratch: `Scratch folder: ${scratchFolder(root, here, t, opts, true)} (${SCRATCH_RULE}).\nBegin your answer with OK or CHANGES and the commit you checked, like \`OK at ${head.slice(0, 8)}\`: it counts only for that commit.${judged}\nAlways the user's: ${ALWAYS_THE_USERS}. If the change does one of these, and the report says neither that they agreed nor that they will be asked, that is BLOCKING.` });
  const no = refused(root, id, out, `braid request-review ${id}`, opts);
  if (no !== null) {
    return no;
  }
  opts.trace?.(argv, Date.now());
  if (!again) {
    recordAsked(root, { id, head, pr: pr.number, at: (opts.now ?? (() => new Date()))().toISOString() }, unanswered);
  }
  return answer(
    [`Pull request${found === null ? " made" : ""}: ${pr.url}`, again ? `Asked already at ${last.at} for this commit: start a reviewer only if that one is gone.` : null,
      unanswered === null ? null : `The review asked for at ${unanswered.at} (${unanswered.head.slice(0, 8)}) has no answer${other === null ? "" : ` for that commit (${other.url} names another or none)`}, so it doesn't count, and this one covers what it covered. Stop that reviewer first if it still runs: its answer would be for the older commit.`, `Review ${round} of at most ${REVIEW_ROUNDS}. The input for delegate_task:`, out.stdout],
    `call delegate_task with it, then braid launch ${id} --role review --child <thread_id_it_gives>, and end your turn; the reviewer's answer wakes you`,
    out.stderr,
  );
}

// ---------------------------------------------------------------- deliver

const DELIVER_USAGE = "usage: braid deliver <braid_id> --file <result_page_file>  or, after the yes, braid deliver <braid_id> --merge <commit>";

interface Comment {
  readonly body: string;
  readonly createdAt: string;
  readonly url: string;
  readonly authorAssociation?: string;
}

interface Answers {
  /** The newest answer for the commit asked about. */
  readonly said: Comment | null;
  /** Without one: the newest answer that names another commit or none, such as a late one of the reviewer before. */
  readonly other: Comment | null;
}

/** The reviewers' answers since the review was asked for: comments on the pull request that start with OK or CHANGES. */
function reviewSince(run: GhRunner, root: string, asked: Asked): Answers {
  const out = JSON.parse(gh(run, root, ["pr", "view", String(asked.pr), "--json", "comments"], `can't read the comments on #${asked.pr}`)) as { comments?: Comment[] };
  // A minute's grace: the two clocks are not the same.
  const all = (out.comments ?? []).filter((c) => Date.parse(c.createdAt) >= Date.parse(asked.at) - 60_000 && !STRANGERS.has(c.authorAssociation ?? "") && verdictOf(c.body) !== null);
  // A commit with the same code will do: the owner may have pushed a text since.
  const said = all.filter((c) => commitsNamed(c.body).some((n) => asked.head.startsWith(n) || toReview(root, asked.head, n)?.length === 0)).at(-1) ?? null;
  return { said, other: said === null ? (all.at(-1) ?? null) : null };
}

/** The commit an answer is for, `OK at 1a2b3c4d`; without that form, those its first line names. Of a range it is the end. */
function commitsNamed(body: string): string[] {
  const line = body.trim().split(/\r?\n/)[0] ?? "";
  const own = /^\W*(?:OK|CHANGES)\W+at\W+(?:[0-9a-f]{7,40}\.{2,3})?([0-9a-f]{7,40})\b/.exec(line)?.[1];
  return own !== undefined ? [own] : [...line.matchAll(/\b(?:[0-9a-f]{7,40}\.{2,3})?([0-9a-f]{7,40})\b/g)].map((m) => m[1] ?? "");
}

const notNamed = (other: Comment, asked: Asked): string => `the answer ${other.url} doesn't name ${asked.head.slice(0, 8)}, the commit asked about, in its first line, so it may be for an older one`;
const POST_AGAIN = "have it post its answer again with the commit it checked";

/** Anyone may comment on a public pull request; the review is never theirs. */
const STRANGERS: ReadonlySet<string> = new Set(["NONE", "FIRST_TIMER", "FIRST_TIME_CONTRIBUTOR", "CONTRIBUTOR", "MANNEQUIN"]);

/** What a comment says as a review: its first word, or the heading of the older reviewer skill. */
function verdictOf(body: string): "ok" | "changes" | null {
  const older = /^\W*Review of .+?\u2014\s*(not blocking|blocking)/.exec(body)?.[1];
  return /^\W*OK\b/.test(body) || older === "not blocking" ? "ok" : /^\W*CHANGES\b/.test(body) || older === "blocking" ? "changes" : null;
}

/** The summary as the merge request's context: in labelled parts, not too long. Pictures stay on the page. */
export function contextOf(summary: string, end = ""): string {
  const text = summary
    .replace(/^﻿/, "")
    .replace(/\r\n/g, "\n")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/^#{1,4}\s+(.+?)\s*$/gm, "**$1**")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const labelled = /^\s*(?:[-*]\s+)?\*\*[^*]+\*\*/m.test(text) ? text : `**What you have now:** ${text}`;
  const last = end === "" ? "" : `\n\n${end}`;
  if (labelled.length + last.length <= CONTEXT_MAX) {
    return `${labelled}${last}`;
  }
  const more = `\n\n**More:** on the result page in the chat.${last}`;
  const cut = labelled.slice(0, CONTEXT_MAX - more.length);
  return `${cut.slice(0, Math.max(cut.lastIndexOf("\n"), CONTEXT_MAX / 2))}${more}`;
}

const acceptOptions = (o: OwnerOptions) => ({ ...sources(o), ...clock(o), ...(o.sleep === undefined ? {} : { sleep: o.sleep }), ...(o.say === undefined ? {} : { progress: o.say }) });

/** `braid deliver`: it is finished. Waits for the checks, accepts it, makes the result page, and merges it or hands it to whoever merges. */
export async function deliverCommand(root: string, args: readonly string[], cwd: string, opts: OwnerOptions = {}): Promise<OwnerResult> {
  const { positionals, values } = parse("braid deliver", args, { file: { type: "string" }, merge: { type: "string" } });
  const t = itemOf(positionals.length === 1 ? positionals[0] : undefined, DELIVER_USAGE);
  const file = str(values, "file");
  const commit = str(values, "merge");
  if (file !== undefined && commit === undefined) {
    return await handOn(root, t, resolve(cwd, file), opts);
  }
  if (commit !== undefined && file === undefined) {
    return await mergeNow(root, t, commit, opts);
  }
  throw new UsageError(DELIVER_USAGE);
}

async function handOn(root: string, t: ItemRef, file: string, opts: OwnerOptions): Promise<OwnerResult> {
  const { id, number, letter } = t;
  if (!existsSync(file)) {
    throw new UsageError(`can't read the summary ${file}; nothing changed`);
  }
  const summary = readFileSync(file, "utf8");
  const plainContext = contextOf(summary);
  // Before anything is recorded: the request it goes into is public.
  checkPublicText(root, REQUESTS_BRANCH, [["the summary", plainContext]], "nothing changed");
  const at = workRoot(root, t);
  const { item } = itemAt(at.root, id, "braid deliver");
  const review = `braid request-review ${id}`;
  const fail = (why: string): never => {
    throw new UsageError(`${id} not delivered: ${why}; nothing changed`);
  };
  const run = retryingReads(opts.gh ?? runGh);
  const ref = prOf(run, at.root, at.branch) ?? fail(`it has no pull request: ${review}`);
  const last = askedReviews(root, id).at(-1) ?? fail(`it had no review: ${review}`);
  if (ref.state !== "OPEN") {
    fail(`pull request #${ref.number} is ${ref.state.toLowerCase()}${ref.state === "MERGED" ? ` (braid accept ${id} puts that on record)` : ""}`);
  }
  const head = view(run, at.root, ref.number).headRefOid;
  if (commitOf(at.root, "HEAD") !== head || git(at.root, "status", "--porcelain").stdout.trim() !== "") {
    fail(`your folder isn't what the pull request has (${head.slice(0, 7)}): commit, then ${review}`);
  }
  const unseen = toReview(at.root, last.head, head);
  if (unseen === null || unseen.length > 0) {
    fail(`changed since the last review: ${unseen?.join(", ") ?? "it can't be told what"}; ${review}`);
  }
  const { said: counted, other } = reviewSince(run, at.root, last);
  const said = counted ?? fail(other === null ? `the reviewer hasn't answered on ${ref.url} yet (a comment that starts with OK or CHANGES)` : `${notNamed(other, last)}: wait for the newest reviewer, or if it has finished, ${POST_AGAIN}`);

  // What the reviewer still wants and the owner didn't do is never merged without a look.
  const agreed = verdictOf(said.body) === "ok";
  const context = agreed ? plainContext : contextOf(summary, `**The reviewer asked for changes:** ${said.url}. What was done about it is above or answered there.`);

  const page = (foot: string): string => {
    const out = join(artifactsDir(opts.home ?? braidHome()), originRepoName(root), number, letter === null ? "result.html" : `result-${letter}.html`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, resultPage({ id, title: item.brief.title, markdown: summary, folder: dirname(file), foot }));
    return out;
  };
  const show = (path: string): string => `show the user ${path} (in T3: html_render with its path)`;
  const open = openOn(root, id).find((r) => r.kind === "review" && r.head === head);
  if (open !== undefined) {
    return answer([`${id} is delivered already: ${handleOf(open)} waits for the merge.`], `${show(page(`Waits for the merge: ${ref.url}`))}, unless you did; end your turn`);
  }

  // Checks that skip drafts have checked nothing yet: they start when it is marked ready, so that comes before the wait.
  const skippers = ref.isDraft === true ? draftSkippers(at.root) : { all: [], deaf: [] };
  if (skippers.deaf.length > 0) {
    fail(`.github/workflows/${skippers.deaf.join(", ")} skips drafts and doesn't start when one is marked ready, so nothing would be checked: add ready_for_review to the types of its pull_request trigger, then ${review}`);
  }
  const early = skippers.all.length > 0;
  if (early && !(await readyAndStarted(run, at.root, ref, opts.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)))))) {
    return answer([`${id} not delivered: ${skippers.all.join(", ")} skips drafts, and no check started in ${(READY_POLLS * READY_POLL_SECONDS) / 60} minutes after ${ref.url} was marked ready. It is a draft again.`], "look at the project's checks on GitHub, then run the same braid deliver again", "", 3);
  }

  opts.say?.("waiting for the checks on GitHub");
  const wait = ["pr", "wait", String(ref.number), "--item", id, "--head", head, "--timeout", CHECKS_MINUTES];
  const checks = await inner(opts, wait, () => prWaitCommand(at.root, wait.slice(2), { gh: run, ...(opts.sleep === undefined ? {} : { sleep: opts.sleep }) }));
  if (checks.code !== 0) {
    if (early && checks.code === 1) {
      run(at.root, ["pr", "ready", String(ref.number), "--undo"]);
    }
    const next = checks.code === 3 ? "run the same braid deliver again; it goes on waiting" : checks.code === 1 ? `find out why, fix it, then ${review}` : `look at ${ref.url}, then run the same braid deliver again`;
    return answer([checks.stdout], next, "", checks.code);
  }

  if (ref.isDraft === true && !early) {
    gh(run, at.root, ["pr", "ready", String(ref.number)], `can't mark pull request #${ref.number} as ready`);
  }

  // A merge asked for an older commit is void now; while it is open nothing new could be asked.
  for (const old of openOn(root, id).filter((r) => r.kind === "review")) {
    const argv = ["withdraw", handleOf(old), "--why", `changed since; asked again at ${head.slice(0, 7)}`];
    await inner(opts, argv, () => withdrawCommand(at.root, argv.slice(1)));
  }
  const programme = letter === null ? programmeRunning(root, number) : null;
  const accept = ["accept", id, "--head", head, "--review", said.url, ...threadFlag(opts)];
  const from = answerThere(item.brief.body);
  if (programme === null && agreed && mergesItself(at.root, number, letter)) {
    const argv = [...accept, "--merge", "--preset"];
    const merged = await inner(opts, argv, () => acceptCommand(at.root, argv.slice(1), acceptOptions(opts)));
    return answer(
      [merged, await tidy(root, t, opts), from],
      letter === null ? `${show(page(`Merged: ${ref.url}`))}; that is the end` : `reread the rest of the plan of ${number}: does it still fit? Then its next strand, or the whole`,
    );
  }
  // A strand is accepted with its merge, so only the request goes out before the yes.
  const accepted = letter !== null ? null : await inner(opts, accept, () => acceptCommand(at.root, accept.slice(1), acceptOptions(opts)));
  const hand = ["handover", id, "--head", head, "--context", context, ...(programme === null ? [] : ["--to", "pm"]), ...threadFlag(opts)];
  const handed = await inner(opts, hand, () => handoverCommand(at.root, hand.slice(1), requestOptions(opts)));
  const told = programme === null ? null : await tellPm(at.root, id, `${id} ${item.brief.title} is delivered and waits for you: ${ref.url}. braid programme take ${programme.slug} says what you may merge.`, opts);
  // The recap `handover` prints below its own lines is for the coordinator's message, which the page replaces.
  return answer(
    [accepted, handed.split("\n\n")[0] ?? "", told, from],
    `${show(page(programme === null ? `Waits for your merge on the board: ${ref.url}` : `The programme merges it: ${ref.url}`))} and end your turn; ${programme === null ? "the board wakes you with the yes" : "its PM merges it or brings it to the user"}`,
  );
}

/** Whether the braid's own autonomy lets its owner merge this pull request; `accept --preset` checks it again, on the base too. */
function mergesItself(root: string, number: string, letter: string | null): boolean {
  const merge = /^merge:\s*(\S+)/m.exec(autonomyCommand(root, [number]))?.[1];
  return merge === "all" || (merge === "strands" && letter !== null);
}

/** Clears what the agents of a merged braid leave, their checkouts and the branch. The folder in use stays for the board's clean-up. */
async function tidy(root: string, t: ItemRef, opts: OwnerOptions): Promise<string | null> {
  if (t.letter !== null) {
    return null;
  }
  const argv = ["clean", t.number, "--yes"];
  try {
    await inner(opts, argv, () => cleanCommand(mainCheckout(root), argv.slice(1), { ...sources(opts), ...(opts.home === undefined ? {} : { home: opts.home }) }, opts.env ?? process.env, opts.now ?? (() => new Date())));
    const open = dropScratch(root, t.number, opts);
    return `Cleaned up what the agents left${open.length === 0 ? "" : `, except the scratch folder${open.length === 1 ? "" : "s"} ${open.join(", ")}: a program still has a file open there. Stop it if you started it`}.`;
  } catch (error) {
    return `The clean-up didn't finish (${firstLineOf(error)}); the merge stands.`;
  }
}

/** `--merge <commit>`: the user's or the PM's yes to exactly that commit. */
async function mergeNow(root: string, t: ItemRef, commit: string, opts: OwnerOptions): Promise<OwnerResult> {
  const { id, number, letter } = t;
  if (!/^[0-9a-f]{7,40}$/i.test(commit)) {
    throw new UsageError(`--merge needs the commit the yes was for; got: ${commit}`);
  }
  const running = letter === null ? programmeRunning(root, number) : null;
  const mine = me(opts);
  const byPm = running !== null && mine !== null && threadShort(mine) === threadShort(running.plan.thread ?? undefined);
  const { item } = itemAt(root, id, "braid deliver");
  const finish = async (merged: string): Promise<OwnerResult> => {
    const tidied = await tidy(root, t, opts);
    // The user's Merge goes to the braid's owner, so the PM hears of the free place only from here.
    const told =
      running === null || byPm
        ? null
        : await tellPm(root, id, `${id} ${item.brief.title} is merged into main. Next: braid programme start-next ${running.slug}`, opts, "tell the user that the next braid waits for the PM");
    return answer(
      [merged, tidied, answerThere(item.brief.body), told],
      byPm ? `braid programme start-next ${running?.slug ?? ""}` : letter === null ? "tell the user in one line that it is merged; that is the end" : `go on with the next strand of ${number}, or with the whole`,
    );
  };
  const reviews = loadRecord(root).requests.filter((r) => r.id === id && r.kind === "review");
  const pr = reviews.at(-1)?.pr;
  // Merged on GitHub itself: nobody's yes is needed any more, only what follows a merge.
  if (pr != null && view(retryingReads(opts.gh ?? runGh), root, pr).state === "MERGED") {
    return await finish(await inner(opts, ["accept", id, ...threadFlag(opts)], () => acceptCommand(root, [id, ...threadFlag(opts)], acceptOptions(opts))));
  }
  const request = reviews.filter((r) => r.head?.startsWith(commit.toLowerCase()) === true).at(-1);
  if (request === undefined || request.state === "withdrawn") {
    throw new UsageError(`${id} not merged: ${commit.slice(0, 7)} ${request === undefined ? "was never delivered" : "is no longer asked for"}, so no yes can be for it: braid deliver ${id} --file <result_page_file>; nothing changed`);
  }
  const ownYes = `a yes of the user's (the board's Merge, or their words here) is recorded first: braid answer ${handleOf(request)} "Merge it: <their_words>" --from user, then this again`;
  const said = request.state === "answered" ? closing(request) : null;
  if (said !== null && !saysMerge(said.text ?? "")) {
    throw new UsageError(`${id} not merged: the answer to ${handleOf(request)} was "${firstLineOf(said.text ?? "")}", which is no plain yes. If it asks for a change, make it, and braid deliver ${id} --file <result_page_file> asks again; if it is a yes: braid answer ${handleOf(request)} "Merge it: <their_words>" --change --from user; nothing changed`);
  }
  // A request to the PM stays the PM's until the user answered it: only the PM's own thread lets it in, by the programme's autonomy, which
  // `accept --programme` checks, and never a programme's first braid.
  const pms = request.to === "pm" && request.forwarded === undefined && said?.by !== "user";
  if (pms && !byPm) {
    throw new UsageError(`${id} not merged: it is with the PM (${handleOf(request)}), who merges it or brings it to the user; ${ownYes}; nothing changed`);
  }
  if (pms && running !== null) {
    // Also the braids finished before the record held a `done` event: their briefs say so.
    const status = recordStatuses(root);
    if (!running.plan.rows.some((r) => r.braid !== null && r.braid !== number && status.get(r.braid) === "Done")) {
      throw new UsageError(`${id} not merged: it is the first braid of pm/${running.slug}, and the user merges that one whatever the autonomy says: braid forward ${handleOf(request)} --note "<your_remark_in_one_line>"; ${ownYes}; nothing changed`);
    }
  }
  if (byPm && request.state === "open" && request.forwarded !== undefined) {
    throw new UsageError(`${id} not merged: it waits for the user (${handleOf(request)}), and the board brings their yes to its owner; ${ownYes}; nothing changed`);
  }
  const last = askedReviews(root, id).at(-1);
  const link = last === undefined ? undefined : reviewSince(retryingReads(opts.gh ?? runGh), root, last).said?.url;
  if (request.state === "open" && request.forwarded !== undefined) {
    // What was brought to the user stays theirs until it is answered: this is the answer.
    const yes = ["answer", handleOf(request), `Merge #${request.pr ?? ""} at ${commit}`, "--from", "user", ...threadFlag(opts)];
    await inner(opts, yes, () => answerCommand(root, root, yes.slice(1), requestOptions(opts)));
  }
  const argv = ["accept", id, "--head", commit, "--merge", ...(pms ? ["--programme"] : []), ...(link === undefined ? [] : ["--review", link]), ...threadFlag(opts)];
  let merged: string;
  try {
    merged = await inner(opts, argv, () => acceptCommand(root, argv.slice(1), acceptOptions(opts)));
  } catch (error) {
    // The board tells the PM of a yes only by the merge that follows it, so one that doesn't follow is told here.
    if (running !== null && !byPm) {
      await tellPm(root, id, `${id} ${item.brief.title} isn't merged yet, though the user said yes: ${firstLineOf(error)}. Its owner is on it; you hear when it is merged`, opts);
    }
    throw error;
  }
  return await finish(merged);
}
