// What the commands of a braid's owner (src/commands/owner.ts) and of a programme's PM (src/commands/programme-run.ts) share: their options,
// the answer that ends with `Next:`, the form of a brief, and where an item is worked on.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gitSync } from "../braids/gitio.js";
import { programmeOf } from "../braids/plan.js";
import { mainCheckout } from "../braids/repo.js";
import { planRuns } from "../braids/sprinters.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { normPath } from "../braids/worktrees.js";
import type { GhRunner } from "../board/github.js";
import { readPlansSync } from "../board/plans.js";
import type { T3Runner } from "../board/t3.js";
import type { SignIn } from "../t3/live.js";
import type { Sources } from "./coordinate.js";
import type { LaunchOptions } from "./launch.js";
import { hostThread } from "./requests.js";
import { mainBranch, worktrees } from "./start.js";
import { normaliseId, UsageError } from "./usage-error.js";

export interface OwnerOptions extends Pick<LaunchOptions, "caches" | "now" | "home" | "traceHome" | "preflight"> {
  readonly gh?: GhRunner;
  readonly t3?: T3Runner;
  readonly signIn?: SignIn | null;
  readonly env?: NodeJS.ProcessEnv;
  readonly sleep?: (ms: number) => Promise<void>;
  /** The worker's gate of BRAID.md; its exit code. */
  readonly gate?: (root: string) => Promise<number>;
  /** Told of each of today's commands run inside, for the trace (the metrics page counts `handover` and the others by name). */
  readonly trace?: (argv: readonly string[], startedAt: number) => void;
  /** What goes out while the command still works. */
  readonly say?: (line: string) => void;
}

export interface OwnerResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly code: number;
}

/** What a command says: its lines, then what comes next. */
export const answer = (lines: readonly (string | null)[], next: string, stderr = "", code = 0): OwnerResult => ({
  stdout: `${lines.filter((l): l is string => l !== null && l.trim() !== "").map((l) => `${l.trimEnd()}\n`).join("")}Next: ${next}\n`,
  stderr,
  code,
});

export const sources = (o: OwnerOptions): Sources => ({
  ...(o.gh === undefined ? {} : { gh: o.gh }),
  ...(o.t3 === undefined ? {} : { t3: o.t3 }),
  ...(o.signIn === undefined ? {} : { signIn: o.signIn }),
});
export const clock = (o: OwnerOptions): { readonly now?: () => Date } => (o.now === undefined ? {} : { now: o.now });
export const me = (o: OwnerOptions): string | null => hostThread(o.env === undefined ? {} : { env: o.env });
export const threadFlag = (o: OwnerOptions): string[] => {
  const thread = me(o);
  return thread === null ? [] : ["--thread", thread];
};
/** The options of the request commands (`ask`, `wait`, `handover`, `queue`). */
export const requestOptions = (o: OwnerOptions) => ({ ...clock(o), ...(o.gh === undefined ? {} : { gh: o.gh }), ...(o.env === undefined ? {} : { env: o.env }), ...(o.home === undefined ? {} : { home: o.home }) });

/** Runs one of today's commands and, when it worked, tells the trace of it. */
export async function inner<T>(o: OwnerOptions, argv: readonly string[], run: () => T | Promise<T>): Promise<T> {
  const startedAt = Date.now();
  const out = await run();
  o.trace?.(argv, startedAt);
  return out;
}

export const firstLineOf = (error: unknown): string => (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";

export const git = (root: string, ...args: string[]) => gitSync(root, args);
export function must(root: string, what: string, ...args: string[]): string {
  const r = git(root, ...args);
  if (r.status !== 0) {
    throw new UsageError(`${what}: ${(r.stderr || r.stdout).trim()}`);
  }
  return r.stdout.trim();
}
export const commitOf = (root: string, ref: string): string | null => {
  const r = git(root, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
  return r.status === 0 ? r.stdout.trim() : null;
};
export const sameFolder = (a: string, b: string): boolean => normPath(a) === normPath(b);

export interface ItemRef {
  readonly id: string;
  readonly number: string;
  readonly letter: string | null;
}

export function itemOf(raw: string | undefined, usage: string): ItemRef {
  if (raw === undefined || !/^\d{1,4}(?:\/[A-Za-z]{1,2})?$/.test(raw)) {
    throw new UsageError(usage);
  }
  const id = normaliseId(raw);
  const [number = "", letter = null] = id.split("/");
  return { id, number, letter };
}

// ---------------------------------------------------------------- the forms

/** What a brief needs: the code reads Goal, and the boxes with a Proof line each under Completion. */
const FORM: readonly (readonly [section: string, text: string])[] = [
  ["Goal", "<what the user gets and why, in one to three sentences>"],
  ["Already decided", "- <what, and by whom>"],
  ["Out of scope", "- <what is left out on purpose>"],
  ["Plan", "<the parts it touches, what others also use of them, the order of work>\nExpected size: about <number> lines."],
  ["Steps", "- [ ] <one step of the work, that leaves something working>"],
  ["Completion", "- [ ] <something the user gets, that can be tried>\n  Proof: <how it will be shown to work>"],
];

export const REPORT_FORM = `<what the user has now, in a few sentences>

Decisions: <the user's answers, then your own, one line each>

## Impact

- <what else this touches or changes for others, or: no impact outside its own code>

## Verified

- <claim>: <what you ran and saw>

## Assumed or not checked

- <claim, and why it wasn't checked, or: none>
`;

const PLACES = [...FORM.map(([, t]) => t), REPORT_FORM].flatMap((t) => t.match(/<[^<>\n]+>/g) ?? []);
/** The open places of the forms still in a text. */
export const unfilled = (text: string): string[] => [...new Set(PLACES)].filter((p) => text.includes(p));

/** Adds the form's sections a brief doesn't have; the text that is there stays as it is. True when it changed the file. */
export function fillForm(file: string): boolean {
  const text = readFileSync(file, "utf8");
  const has = (section: string): boolean => new RegExp(`^##\\s+${section}\\s*$`, "im").test(text) || (section === "Completion" && /^##\s+(?:acceptance|definition of done)\s*$/im.test(text));
  const missing = FORM.filter(([section]) => !has(section));
  if (missing.length === 0) {
    return false;
  }
  writeFileSync(file, `${text.trimEnd()}\n${missing.map(([section, t]) => `\n## ${section}\n\n${t}\n`).join("")}`);
  return true;
}

/** The `From: <link>` lines of a brief, where the wish came from, for whoever is awake to answer there. braid only carries them. */
export function answerThere(brief: string): string | null {
  const from = brief.split(/\r?\n/).flatMap((l) => (/^\s*(?:[-*]\s+)?From:\s*\S/.test(l) ? [`  ${l.trim().replace(/^[-*]\s+/, "")}`] : []));
  return from.length === 0 ? null : `The wish came from elsewhere; answer there as the project's AGENTS.md says:\n${from.join("\n")}`;
}

/** The running programme that has the braid in its rows, as the board ties it. */
export function programmeRunning(root: string, number: string) {
  const plans = readPlansSync(root).flatMap((p) => (!planRuns(p.plan) ? [] : [{ slug: p.slug, plan: p.plan }]));
  return programmeOf(plans, number).running[0] ?? null;
}

// ---------------------------------------------------------------- where an item is worked on

/** The worktree with the item's branch (`braid/0012-<slug>`, `braid/0012/A-<slug>`): the command works there, wherever it was called. */
export function workRoot(root: string, t: ItemRef): { readonly root: string; readonly branch: string } {
  const start = `braid/${t.number}${t.letter === null ? "-" : `/${t.letter}-`}`;
  const found = worktrees(root).filter((w) => w.branch?.startsWith(start) === true);
  const at = found.find((w) => sameFolder(w.path, root)) ?? found[0];
  if (at?.branch == null) {
    throw new UsageError(`${t.id} is checked out nowhere on this computer: braid take ${t.id} first`);
  }
  return { root: resolve(at.path), branch: at.branch };
}

/** A checkout T3 made for this thread and nobody works in yet: linked, on T3's own branch, clean, nothing unpublished. It can carry the braid. */
export function freeHere(root: string): boolean {
  if (sameFolder(root, mainCheckout(root))) {
    return false;
  }
  const branch = git(root, "symbolic-ref", "--short", "-q", "HEAD").stdout.trim();
  return /^(?:coordinator|t3|t3code)\//.test(branch) && git(root, "status", "--porcelain").stdout.trim() === "" && git(root, "rev-list", "--count", "HEAD", "--not", "--remotes").stdout.trim() === "0";
}

/** `origin/<main>` after a fetch; the local main branch in a repository without an origin. */
export function freshMain(root: string): string {
  const main = mainBranch(root);
  git(root, "fetch", "-q", "origin");
  return commitOf(root, `origin/${main}`) === null ? main : `origin/${main}`;
}

/** The item's checkout: the one that has its branch, this thread's free one switched to it, or a new worktree. */
export function checkoutFor(root: string, folderName: string, branch: string, from: string, env: NodeJS.ProcessEnv): string {
  const has = worktrees(root).find((w) => w.branch === branch);
  if (has !== undefined) {
    if (sameFolder(has.path, mainCheckout(root))) {
      throw new UsageError(`${branch} is checked out in the main checkout, where the user may be working: it has to stand on another branch first; nothing was taken`);
    }
    // Someone may have pushed to it since; a folder with own changes stays as it is.
    git(has.path, "merge", "-q", "--ff-only", `origin/${branch}`);
    return resolve(has.path);
  }
  const local = commitOf(root, `refs/heads/${branch}`) !== null;
  const remote = commitOf(root, `refs/remotes/origin/${branch}`) !== null;
  if (freeHere(root)) {
    must(root, `can't switch to ${branch}`, "switch", "-q", ...(local ? [branch] : remote ? ["--track", "-c", branch, `origin/${branch}`] : ["--no-track", "-c", branch, from]));
    return resolve(root);
  }
  let folder = join(agentsDir(root, env), folderName);
  // A leftover of that name stays as it is.
  for (let n = 2; existsSync(folder); n++) {
    folder = join(agentsDir(root, env), `${folderName}-${n}`);
  }
  must(root, `can't make the worktree on ${branch}`, "worktree", "add", "-q", ...(local ? [folder, branch] : remote ? ["--track", "-b", branch, folder, `origin/${branch}`] : ["--no-track", "-b", branch, folder, from]));
  return folder;
}

/** Commits what changed in the item's own folder; anything else stays for the owner to commit. */
export function commitFolder(root: string, folder: string, message: string): void {
  if (git(root, "status", "--porcelain", "--", folder).stdout.trim() !== "") {
    must(root, `can't add ${folder}`, "add", "--", folder);
    must(root, `can't commit ${folder}`, "commit", "-q", "-m", message, "--", folder);
  }
}

export const push = (root: string, branch: string): string => must(root, `can't push ${branch}`, "push", "-q", "-u", "origin", `HEAD:refs/heads/${branch}`);
