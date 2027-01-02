import { spawn } from "node:child_process";
import { paceTick, type PaceProject, type PaceTickOptions } from "../pace/tick.js";
import { refresher, type AskOutcome, type Refresher } from "../pace/refresh.js";
import { PACE_MODES, type PaceMode } from "../pace/state.js";
import { goesBackAction } from "../board/goes-back.js";
import { projectName } from "../pace/gate.js";
import { loadReviews, type ReviewRecord } from "../braids/reviews.js";
import { gitAsync } from "../braids/gitio.js";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, statSync, watch, type FSWatcher } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { loadLiveBraidsAsync, treeOf } from "../braids/branches.js";
import { FormatError } from "../braids/frontmatter.js";
import { loadLifecycleAsync } from "../braids/lifecycle.js";
import type { Braid, Item, Tree, WorkingFiles } from "../braids/store.js";
import { loadTree } from "../braids/store.js";
import { readWorkingTree } from "../braids/worktree.js";
import { apiBraids, apiGithub, apiPanelSignals, apiPanelTree, apiPlans, apiProblems, apiSignals, apiT3, apiTree, DEMO_START, demoBraids, demoGithub, demoInbox, demoLimits, demoPlans, demoProblems, demoRows, demoRowsGithub, demoRowsPlans, demoRowsT3, demoRowsTree, demoShown, demoT3, demoTree, EMPTY_INBOX, notesProblems } from "../board/demo.js";
import { combine, projectInfo, projectsParam, tagProgrammes, type Held } from "../board/combined.js";
import { feed, READ_TIMEOUT_MS, type Feed, type Good } from "../board/feed.js";
import { noticeGate, type NoticeGate, type NoticeRunner } from "../board/notices.js";
import { steerer, type Steerer } from "../board/steerer.js";
import { ACTING_STALE_MS, actingBoard, providerKey, repoLease, type ActingBoard } from "../board/acting.js";
import { step } from "../board/action-steps.js";
import { moveKinds } from "../board/move-clicks.js";
import { MOVES } from "../board/move-words.js";
import { threadedAction, type ThreadedName } from "../board/action-thread.js";
import { retryWakes, startPageWake, steps, waker, type Coordinators } from "../board/wake.js";
import { doneRecorder } from "../board/record-done.js";
import { t3Requests } from "../board/t3-requests.js";
import { nudger } from "../board/nudge.js";
import { lineCoordinatorWaker, queueWaker, waitersOf } from "../board/queuewake.js";
import { readValve, t3dbUsage, valve, valveLimits, type UsageOf, type UsageSource, type ValveLimits, type ValveRecords } from "../board/valve.js";
import { reminder } from "../board/remind.js";
import { userFirst } from "../board/userfirst.js";
import { queueSweeper } from "../board/sweep-queue.js";
import { swampMark, worklistStore, type WorklistStore } from "../board/worklist.js";
import { queuesWhile, t3QueueSource, t3RunsSource, waitingIn, type QueueSource, type RunsSource } from "../usage/t3queue.js";
import { snoozeTeller } from "../board/snoozetell.js";
import { snoozeAction } from "./snooze.js";
import { answerAsk, answerKind, listAction, savedAction, snoozeKind, withAnswers } from "./clicks.js";
import { mergeKind, startKind } from "../board/launch-clicks.js";
import { notInstalled } from "../board/timeout.js";
import { ended, outgoing, type Answer, type Outgoing, type OutgoingOptions } from "../board/outgoing.js";
import { demoOutgoing } from "../board/demo-outgoing.js";
import { limitPusher } from "../notify/notifier.js";
import { inboxOfAsync, type InboxData } from "../board/inbox.js";
import { withAcceptedPrsAsync } from "../board/accepted-prs.js";
import { readGithubAsync, readPrStatesAsync, runGhAsync, type Github, type GhRunnerAsync, type PullRequest } from "../board/github.js";
import { requireAnswered, Unanswered } from "../board/ghfailure.js";
import { coordinatorWarning, deriveBoard, mergeOf, toCard, toDetail, withUnblocks, type BoardData, type StartContext } from "../board/model.js";
import { failureReader, type Failure } from "../board/failure.js";
import { signedSend } from "../board/signed-send.js";
import { boardT3, type T3Hub } from "../board/t3-mcp.js";
import { tidier } from "../board/tidy.js";
import { sweeper } from "../board/sweep.js";
import { readInputs, readStartContext } from "../board/inputs.js";

export { readStartContext };
import { t3codeUrl } from "../board/marks.js";
import { claudeWaitWarnings } from "../braids/claude-settings.js";
import { diskWatch } from "../board/disk.js";
import { problemLine, readinessAsync, type Problem } from "../braids/readiness.js";
import { ROLES, threadTitle, titleRepoName } from "../braids/title.js";
import { readSignalsAsync, writeBroke, type ReadSignals } from "../board/signals.js";
import { fetchBranchAsync } from "../braids/gitbranch.js";
import { PublicTextError } from "../braids/private-text.js";
import { askerOf, closing, handleOf, REQUESTS, retryable } from "../braids/requests.js";
import { openItemRequests } from "../board/record.js";
import { boardAnswer, boardFacts, boardRequest, type ClickRef } from "./requests.js";
import type { FactReads } from "../board/answerfacts.js";
import { readLimitsView, type LimitsView } from "../board/limits.js";
import { markResumed, patchPause, reasonOf, type Pause } from "../braids/pauses.js";
import { resumeMode } from "../board/pause.js";
import { recordsFor } from "../board/holding.js";
import { withAutonomy } from "../board/autonomy.js";
import { autonomyWaker } from "../board/autonomywake.js";
import { readPlans, type PlanRead } from "../board/plans.js";
import { factsIn, holdsOf } from "../braids/holds.js";
import { gitDirsByFiles } from "../braids/repo.js";
import { FIRST_SHOWS, IDEA_BRANCH, ideaPlanning, mainCheckout, readT3, runT3, showThread, type PrChecks, type T3, type T3Runner } from "../board/t3.js";
import { readTailnet, runTailscale, TailscaleNotReady, tailnetAddress, tailnetHostPlausible, tailnetHosts, whoisGate, type Gate, type Tailnet, type TailscaleRunner } from "../board/tailnet.js";
import { NotNow, normaliseId, UsageError } from "./usage-error.js";
import { notifyLine } from "./notify.js";
import { readConfig, tokenOf } from "../notify/config.js";
import { ntfySender } from "../notify/sender.js";
import { callbackPage, SignInError } from "../t3/oauth.js";
import { keyringStore, NoSecretStore } from "../t3/secret.js";
import { readSettings } from "../t3/settings.js";
import { boardSignIn, demoSignIn, type BoardSignIn } from "../t3/signin.js";
import { statusLine, type T3Push } from "../t3/words.js";
import { readProjects, type Project } from "../projects/list.js";
import { notifier, type Notifier } from "../notify/notifier.js";
import { liveAddresses, PROBE_MS, removeAddress, SESSION_PATH, VERSION_HEADER, writeAddress, type Probe } from "../board/address.js";
import { readVersion } from "../version.js";
import { traceTicker } from "../trace/ticker.js";
import { answerKey, kept, metricsControl, metricsDrill, metricsTrace, metricsView, sampleMetrics, warmMetrics } from "../board/metrics.js";
import { logLoopDelay } from "../board/loop-delay.js";
import { tapLine } from "../board/tap.js";
import { serviceLog, stopWithConsole } from "./service.js";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

/** A warning that prints once per key and text: a changed reason is said again. One without a key always prints. */
export function keyedWarn(write: (line: string) => void = (l) => void process.stderr.write(l)): (line: string, once?: string) => void {
  const told = new Set<string>();
  return (line, once) => {
    const key = `${once ?? ""}\n${line}`;
    if (once !== undefined && told.has(key)) {
      return;
    }
    told.add(key);
    write(`braid board: ${line}\n`);
  };
}

/** `dist/web`, next to the compiled `dist/commands/board.js`. */
export function defaultWebDir(): string {
  return fileURLToPath(new URL("../web", import.meta.url));
}

interface Reply {
  readonly status: number;
  readonly body: string | Buffer;
  /** A refusal's words for the log, when the page's quote what somebody wrote. */
  readonly logged?: string | undefined;
}

function json(status: number, body: unknown): Reply {
  return { status, body: JSON.stringify(body) };
}

/** The bytes of answers asked for again unchanged, by the value they say: turning megabytes into JSON holds the event loop, so it is done once per value (0097/D). */
const written = new WeakMap<object, Buffer>();
function bytesOf(value: object): Buffer {
  const bytes = written.get(value) ?? Buffer.from(JSON.stringify(value));
  written.set(value, bytes);
  return bytes;
}

/** Each project's entry in the project list as JSON without its age, the one part that isn't of its snapshot. */
const infos = new WeakMap<object, { readonly of: readonly unknown[]; readonly text: string }>();
/** `projectInfo` of each project as a JSON list: the inbox in it is most of the bytes, so an entry is written once per snapshot (0097/D). */
function infosJson(all: readonly Held[], now: number): string {
  const one = (h: Held): string => {
    if (h.board === undefined) {
      return JSON.stringify(projectInfo(h, now));
    }
    const of = [h.name, h.readAt, h.failure];
    let had = infos.get(h.board);
    if (had === undefined || !had.of.every((x, i) => x === of[i])) {
      had = { of, text: JSON.stringify({ ...projectInfo(h, now), ageMs: undefined }).slice(0, -1) };
      infos.set(h.board, had);
    }
    return `${had.text},"ageMs":${h.readAt === null ? "null" : Math.max(0, now - h.readAt)}}`;
  };
  return `[${all.map(one).join(",")}]`;
}

/** Where the board gets its data: the repository, `gh` and `t3`, or the built-in samples. */
export interface Sources {
  readonly repo: string;
  /** Sample data (`--demo`): the Metrics page reads no trace database and no item facts. */
  readonly sample?: boolean;
  /** A stored last-good read the feed starts from (the demo's failing `mail` project); the first real read runs after it. */
  readonly seed?: Sources;
  braids(): Braid[] | Promise<Braid[]>;
  github(): Github | Promise<Github>;
  t3(prs?: PrChecks): Promise<T3>;
  signals(github: Github): ReadSignals | Promise<ReadSignals>;
  /** Adds the PRs of accepted items that `github` lacks (0167); absent: none are added. */
  accepted?(github: Github, lifecycle: ReadSignals["lifecycle"], braids: readonly Braid[]): Github | Promise<Github>;
  /** Why idle threads of open items failed, by thread id; absent: none. A failed read gives none. */
  failures?(t3: T3, braids: readonly Braid[]): Promise<ReadonlyMap<string, Failure>>;
  /** Fetches `braid-records` from origin; the board calls it only on a fresh read (the Refresh button), alongside GitHub and T3, and reads the local refs otherwise. Absent: never fetched. */
  fetchRequests?(): Promise<unknown>;
  /** The plans of the project's programmes (`pm/*` branches); absent: none. A failed read gives none. */
  plans?(): Promise<PlanRead[]>;
  tree(item: Item): Tree;
  /** A folder whose changes refresh the page; null for none. */
  readonly watch: string | null;
  /** The repository's Git directory (the common one): a change of a `pm/*` ref there, as a queue write commits, refreshes the page; absent: not watched. */
  readonly refs?: string | null;
  /** The signed-in T3 read (0080/F): told of a change under `watch`, and told how to refresh the project on T3's events. */
  readonly live?: { stale(): void; subscribe(refresh: () => void): () => void };
  /** What BRAID.md says about the main branch and the coordinator's model. */
  start(): StartContext;
  /** The providers' usage against their thresholds, from T3's caches (no `t3` call); absent: not shown. */
  limits?(t3: T3, pauses: ReadonlyMap<string, Pause>, prs?: ReadonlyMap<string, PullRequest>): LimitsView | null;
  /** The recorded launches of workers and reviewers, which the Working lane's order reads for a braid's start (0135/N); absent: none. */
  launches?(): readonly ReviewRecord[];
  /** The size valve's limits, records and usage source, for the long-thread marks (src/board/valve.ts); absent or null: no marks. */
  valve?(): { readonly limits: ValveLimits; readonly records: ValveRecords; readonly usage: UsageOf | null } | null;
  /** The "too much for one thread" mark of a coordinator's or PM's thread (src/board/worklist.ts), null for none; absent: no marks. */
  swamped?(thread: string): string | null;
  /** The open inbox entries; `fetch` (the Refresh button) fetches `braid-inbox` from origin first. */
  inbox(fetch: boolean): InboxData | Promise<InboxData>;
  /** The T3 project folder (the main checkout). */
  project(): string;
  /** What stops the folder from working as a braid project, given the GitHub read (null: GitHub unchecked); absent: nothing does (the demo shows its own). */
  readiness?(github: Github | null): Problem[] | Promise<Problem[]>;
  /** Warnings for the board that leave the project ready (the Claude wait settings); absent: none. */
  warnings?(): string[];
  /** The action registered under `name`, or undefined. `POST /api/action/<name>` runs it. */
  action(name: string): Action | undefined;
  /** The clicks saved on this computer on their way to the record (src/board/outgoing.ts); absent: the board's actions save none (the demo). */
  readonly outgoing?: Outgoing;
  /** Tells the outgoing list that this board sends hold texts, and how to have it do so now (0204/C); a board that sends none doesn't call it. */
  readonly steered?: (poke: () => void) => void;
  /** Hands each complete snapshot to the notifier (docs/board.md, "Notifications"); returns at once. Absent: no pushes (the demo). */
  readonly notify?: ((board: BoardData) => void) & { readonly outgoing?: Notifier["outgoing"] };
  /** Hands each complete snapshot to the board's limits pause (docs/board.md, "Provider limits"); returns at once. Absent: the board pauses nothing (`--no-pause`, the demo, tests). */
  readonly act?: (good: Good) => void;
}

/** What an action does with the JSON body of its request; its result is the JSON reply. */
/** `known`: the last good read, at once (no wait for a first one): a refusal it already knows is made without reading anything (0097/E). */
export type Action = (body: unknown, board?: () => Promise<BoardData | null>, known?: () => Good | undefined) => unknown;

/** The request header that carries the session token. */
export const TOKEN_HEADER = "x-braid-token";

const MERGE_BODY = /^[0-9a-f]{7,40}$/;

/** What the coordinator is sent for the page's Merge; src/board/userfirst.ts knows it by these words. */
export const mergeMessage = (pr: number, head: string): string => `Merge #${pr} at ${head}, from the board.`;

/**
 * Merge on request: asks the coordinator that handed the PR over to merge it. Nothing is merged here.
 * The body is `{ id, head }`, the item and the head commit the confirmation showed; the server reads
 * GitHub and the requests again and refuses (400, with the reason) unless the item still has an open
 * review request with a coordinator thread, its PR still has that head, and its checks are green. Then it
 * sends that thread `Merge #<n> at <head>, from the board.` with `t3 thread send`.
 */
export function mergeAction(src: Sources, root: string, t3: T3Runner): Action {
  return async (body, _board, known) => {
    const ask = await mergeAsk(src, body, known);
    const sent = await step("merge", "send", () => t3(root, ["thread", "send", ask.thread, ask.message]));
    if (sent.error !== undefined || sent.status !== 0) {
      const first = (sent.stderr.trim().split("\n")[0] ?? "") || sent.error?.message || "t3 failed";
      throw new UsageError(`Not asked: ${first}`);
    }
    return { ok: true, id: ask.id, pr: ask.pr, head: ask.head, message: ask.message };
  };
}

/** Every check of a Merge on fresh reads, and whom to ask what: nothing is sent. */
export async function mergeAsk(src: Sources, body: unknown, known?: () => Good | undefined, later = false) {
  const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  if (typeof b["id"] !== "string" || typeof b["head"] !== "string" || !MERGE_BODY.test(b["head"])) {
    throw new UsageError("merge needs { id, head }: the item and the head commit the confirmation showed");
  }
  const id = normaliseId(b["id"]);
  const shown = b["head"];
  refuseKnownClosedPr(known?.(), id, shown);
  const { github, t3: read, sig } = await step("merge", "read", () => readInputs(src));
  // Behind a click nothing is refused for what GitHub didn't say: it is tried again (0204/D).
  if (later && github.status.state !== "ok") {
    throw new NotNow("Merge: GitHub couldn't be read");
  }
  // The review itself: a question asked after it hides it from the card, not from the Questions panel's Merge.
  const review = openItemRequests(sig).find((r) => r.id === id && r.kind === "review" && askerOf(r) === "coordinator");
  const merge = mergeOf(id, github, sig, read, review);
  if (merge === null) {
    throw new UsageError(`Merge: ${id} has no open review request`);
  }
  if (merge.reason !== null) {
    throw new UsageError(`Merge: ${merge.reason}`);
  }
  const current = [...github.prs.values()].find((p) => p.number === merge.pr)?.head ?? merge.head;
  if (current === undefined || current === null || !current.startsWith(shown)) {
    throw new UsageError(`Not merged: the PR head moved. You confirmed ${shown.slice(0, 7)}, the PR is now ${(current ?? "unknown").slice(0, 7)}. Check the new commit, then ask again.`);
  }
  const thread = review?.thread ?? null;
  if (thread === null) {
    throw new UsageError("Merge: no coordinator thread on the review request");
  }
  return { id, pr: merge.pr, head: current, thread, message: mergeMessage(merge.pr, current) };
}

/** The reads are REFRESH_MS apart: one older than two of them missed its turn. */
const RECENT_READ_MS = 60_000;

/**
 * The refusal the board's last read already knows: the PR of the item's review request, or the one at the confirmed head, is merged
 * or closed. Anything it can't decide (no read or an old one, GitHub unread, a PR it doesn't know, checks, a moved head) goes on to
 * the full check: a closed PR may have been reopened.
 */
function refuseKnownClosedPr(good: Good | undefined, id: string, shown: string): void {
  if (good?.at === undefined || Date.now() - good.at > RECENT_READ_MS || good.github.status.state !== "ok") {
    return;
  }
  const review = openItemRequests(good.sig).find((r) => r.id === id && r.kind === "review" && askerOf(r) === "coordinator");
  const prs = [...good.github.prs.values()];
  const pr = review?.kind === "review" && review.pr !== undefined ? prs.find((p) => p.number === review.pr) : prs.find((p) => p.head?.startsWith(shown) === true);
  if (pr !== undefined && pr.state !== "open") {
    throw new UsageError("Merge: the PR isn't open");
  }
}

const jsonOf = (text: string): Record<string, unknown> | null => {
  try {
    const v: unknown = JSON.parse(text);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};
const strOf = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const asObj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** The first message of a new coordinator: the brief's own words, then where its worktree stands. */
export function coordinatorMessage(id: string, start: { base: string; branch: string; planned: boolean }): string {
  const where = `This worktree is on \`${start.branch}\`, started from \`${start.base}\`: `;
  return `Use the braid skill and run ${id}.

${
    start.planned
      ? `${where}you are resuming a braid you didn't plan: read the braid skill's "Resuming" first. Switch to the braid branch (\`git switch ${start.base.replace(/^origin\//, "")}\`). If that fails because it is checked out elsewhere, keep working on \`${start.branch}\`, merged up to the braid branch, or \`braid ask\`.`
      : `${where}the item already exists in braids/ on the main branch and has no braid branch yet. Detail it or run it as its state says; don't plan it again.`
  }`;
}

export interface GitResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}
/** Runs `git` in a folder; Start's fetch and branch checks go through it. It may answer later: the board keeps serving while `git` runs. */
export type GitRunner = (root: string, args: readonly string[]) => GitResult | Promise<GitResult>;
export const runGit: GitRunner = async (root, args) => {
  const r = await gitAsync(root, args);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};

const firstLine = (r: GitResult): string => r.stderr.trim().split("\n")[0] || "git failed";

/** Every branch name, local and on origin. A listing that fails is a `Start: <reason>` refusal: a name is never guessed free. */
async function takenBranches(git: GitRunner, root: string, who = "Start"): Promise<Set<string>> {
  const local = await git(root, ["branch", "--list", "--format=%(refname:short)"]);
  const remote = await git(root, ["ls-remote", "--heads", "origin"]);
  if (local.status !== 0 || remote.status !== 0) {
    throw new UsageError(`${who}: branches can't be listed (${firstLine(local.status !== 0 ? local : remote)})`);
  }
  const names = new Set(local.stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== ""));
  for (const m of remote.stdout.matchAll(/\srefs\/heads\/(\S+)/g)) {
    names.add(m[1] ?? "");
  }
  return names;
}

/**
 * Start: launches a new coordinator thread for a To Do braid with `t3 thread start`, with no model flags
 * (T3 uses the project's default), the first message on standard input and a worktree from the braid branch
 * or main branch after a fetch (the name gets -2, -3 when taken). The body is `{ id }`. The server
 * recomputes the card from fresh reads and refuses (400, `Start: <reason>`) when Start is off. After the launch
 * it reads the thread and warns when its provider or model differ from BRAID.md's coordinator.
 */
export function startAction(src: Sources, root: string, t3: T3Runner, git: GitRunner = runGit): Action {
  return async (body) => {
    const plan = await startAsk(src, root, git, body);
    const out = await launch(src, root, t3, plan, fromBase(plan));
    if (out.state !== "sent") {
      throw new UsageError(`Not started: ${out.why}`);
    }
    return { ok: true, id: plan.id, thread: out.thread, link: out.link, base: plan.base, branch: plan.branch, planned: plan.planned, warning: out.warning };
  };
}

/** Every check of a Start on fresh reads, the fetch and a free branch name: nothing is launched. */
async function startAsk(src: Sources, root: string, git: GitRunner, body: unknown) {
  const raw = typeof body === "object" && body !== null ? (body as Record<string, unknown>)["id"] : undefined;
  if (typeof raw !== "string") {
    throw new UsageError("start needs { id }: the braid to start");
  }
  const id = normaliseId(raw);
  const { braids, github, t3: read, sig, start: ctx } = await readInputs(src);
  // The board's card, not the braid's alone: Hold all turns Start off for the whole project (0086/F).
  const card = deriveBoard(src.repo, braids, github, read, sig, ctx).board.braids.find((c) => c.id === id);
  if (card === undefined) {
    throw new UsageError(`Start: no braid ${id}`);
  }
  // A hold needs no PR, so it is said before GitHub's silence.
  const held = card.pause?.hold !== undefined ? `${id} is held; Go releases it` : card.heldWith !== undefined && (card.lane === "To Do" || card.lane === "Queued") ? card.start.reason : null;
  if (held !== null) {
    throw new UsageError(`Start: ${held}`);
  }
  // Start decides from the PRs of the braid and of what it depends on: one GitHub didn't answer for isn't read as stored here.
  const mine = braids.find((b) => b.number === id);
  const about = new Set([id, ...(mine === undefined ? [] : [mine, ...mine.strands]).flatMap((i) => i.brief.dependencies.map((d) => d.slice(0, 4)))]);
  const ids = github.unread?.ids.filter((x) => about.has(x.slice(0, 4))) ?? [];
  const { unread, ...whole } = github;
  try {
    requireAnswered(ids.length === 0 ? whole : { ...whole, unread: { ids, reason: unread?.reason ?? "" } });
  } catch (e) {
    throw e instanceof Unanswered ? new NotNow(`Start: ${e.message.replace(/nothing changed$/, "nothing was started")}`) : e;
  }
  if (card.start.reason !== null) {
    throw new UsageError(`Start: ${card.start.reason}`);
  }
  const fetched = await git(root, ["fetch", "origin"]);
  if (fetched.status !== 0) {
    throw new NotNow(`Start: git fetch failed (${firstLine(fetched)})`);
  }
  // A braid branch only this checkout has can't come from origin; the main branch must.
  let base = card.start.base;
  if ((await git(root, ["rev-parse", "--verify", "--quiet", base])).status !== 0) {
    const local = base.replace(/^origin\//, "");
    if (!card.start.planned || (await git(root, ["rev-parse", "--verify", "--quiet", local])).status !== 0) {
      throw new UsageError(`Start: ${base} not found after the fetch`);
    }
    base = local;
  }
  const taken = await takenBranches(git, root);
  let branch = card.start.branch;
  for (let n = 2; taken.has(branch); n++) {
    branch = `${card.start.branch}-${n}`;
  }
  if (!/^[\w./-]+$/.test(base) || !/^[\w./-]+$/.test(branch)) {
    throw new UsageError(`Start: the branch names ${base} and ${branch} are not plain`);
  }
  return { id, base, branch, planned: card.start.planned, title: card.title, ctx };
}

/** How Start launches: a worktree of its own from the base, and the brief's first message. */
const fromBase = (plan: { id: string; base: string; branch: string; planned: boolean }) => ({ where: ["--worktree", plan.base, "--branch", plan.branch], message: coordinatorMessage(plan.id, plan) });

/** The title of a launched coordinator's thread. It goes through cmd.exe on Windows: no quote or shell character may reach it. */
const coordinatorTitle = (repo: string, id: string, title: string): string => threadTitle(repo, id, "coordinator", title).replace(/["%^&|<>!\s]+/g, " ").trim();

/**
 * A new owner for a braid that has started and whose own thread is gone (deleted, or archived): `braid programme start-next` comes here instead
 * of Start, which is for To Do braids. It starts in the project's folder, with no worktree: `braid take` finds the braid's own.
 */
export async function startOwner(src: Sources, root: string, t3: T3Runner, raw: string): Promise<{ readonly link: string | null; readonly warning: string | null }> {
  const id = normaliseId(raw);
  const { braids, github, t3: read, sig, start: ctx } = await readInputs(src);
  const card = deriveBoard(src.repo, braids, github, read, sig, ctx).board.braids.find((c) => c.id === id);
  if (card === undefined) {
    throw new UsageError(`no braid ${id}`);
  }
  const message = `Use the braid skill. You are the new owner of braid ${id}; the thread of the one before you is gone, its work is not. Start with \`braid take ${id}\`: it names the folder to work in and what is there already. Change nothing in the folder you start in.`;
  const out = await launch(src, root, t3, { id, title: card.title, ctx }, { where: [], message });
  if (out.state !== "sent") {
    throw new UsageError(`${out.why}`);
  }
  return { link: out.link, warning: out.warning };
}

/** `t3 thread start` for a coordinator: `lost` when no reply came (it may have launched), `refused` when T3 said no or there is no `t3`. */
async function launch(src: Sources, root: string, t3: T3Runner, plan: { id: string; title: string; ctx: StartContext }, how: { readonly where: readonly string[]; readonly message: string }): Promise<Answer & { why?: string; lost?: boolean }> {
  const title = coordinatorTitle(src.repo, plan.id, plan.title);
  const args = ["thread", "start", src.project(), "-", "--title", title, ...how.where, "--json"];
  const started = await t3(root, args, how.message);
  if (started.error !== undefined || started.status !== 0) {
    const why = (started.stderr.trim().split("\n")[0] ?? "") || started.error?.message || "t3 failed";
    // No exit status: it was killed or timed out, so T3 may have taken it.
    return started.status === null && !(started.error !== undefined && notInstalled(started.error)) ? { state: "lost", why } : { state: "refused", why };
  }
  const out = jsonOf(started.stdout);
  const thread = strOf(out?.["threadId"]) ?? strOf(out?.["id"]) ?? strOf(asObj(out?.["thread"])?.["threadId"]);
  let warning: string | null = null;
  let link: string | null = strOf(out?.["link"]);
  if (thread !== null) {
    const shown = jsonOf((await t3(root, ["thread", "show", thread, "--json"])).stdout);
    const t = asObj(shown?.["thread"]) ?? shown;
    if (t !== null) {
      link = strOf(t["link"]) ?? link;
      warning = coordinatorWarning({ provider: strOf(t["providerInstanceId"]), model: strOf(t["model"]) }, plan.ctx);
    }
  }
  return { state: "sent", thread, link, warning };
}

/** The first message of a coordinator launched by Promote to Braid: plan a braid from this idea, nothing more. */
export function promoteMessage(idea: { id: string; title: string; text: string }): string {
  const full = [idea.title, idea.text].filter((t) => t !== "").join("\n\n");
  const quoted = full.split("\n").map((l) => (l === "" ? ">" : `> ${l}`)).join("\n");
  return `Use the braid skill and plan a braid from the idea ${idea.id}: ${idea.title}.

The idea, in full:

${quoted}

This came from the board's Promote to Braid, which is the user's request to plan this idea (not to start it). Plan as usual: ask for the plan's approval; once it is approved, take the idea out of the inbox with \`braid inbox take ${idea.id} --into <braid ids>\`.
`;
}

/**
 * Promote to Braid: launches a coordinator thread that plans a braid from an open idea. The body is `{ id }`, an idea id.
 * The server reads the inbox again (with a fetch of `braid-inbox`) and refuses (400, `Promote: <reason>`) when the
 * entry isn't an open idea, T3 isn't reachable or a coordinator for the idea runs. Then, like Start: fetch, a free
 * branch `coordinator/idea-<id>` from `origin/<main>`, `t3 thread start` with no model flags, the model warning.
 * Nothing is written to `braid-inbox`: the coordinator takes the idea after the plan is approved.
 */
export function promoteAction(src: Sources, root: string, t3: T3Runner, git: GitRunner = runGit): Action {
  return async (body) => {
    const raw = typeof body === "object" && body !== null ? (body as Record<string, unknown>)["id"] : undefined;
    if (typeof raw !== "string" || raw === "") {
      throw new UsageError("promote needs { id }: the idea to promote");
    }
    const inbox = await src.inbox(true);
    const idea = inbox.ideas.find((i) => i.id === raw);
    if (idea === undefined) {
      throw new UsageError(`Promote: no open idea ${raw}${inbox.leftovers.some((l) => l.id === raw) ? " (it is a leftover; leftovers go through sweeps)" : ""}`);
    }
    const state = await src.t3();
    if (state.status.state !== "ok") {
      throw new UsageError(`Promote: T3 isn't reachable (${state.status.reason})`);
    }
    if (ideaPlanning(state, idea.id) !== null) {
      throw new UsageError(`Promote: a coordinator is already planning idea ${idea.id}`);
    }
    const ctx = src.start();
    const base = `origin/${ctx.main}`;
    const fetched = await git(root, ["fetch", "origin"]);
    if (fetched.status !== 0) {
      throw new UsageError(`Promote: git fetch failed (${firstLine(fetched)})`);
    }
    if ((await git(root, ["rev-parse", "--verify", "--quiet", base])).status !== 0) {
      throw new UsageError(`Promote: ${base} not found after the fetch`);
    }
    const taken = await takenBranches(git, root, "Promote");
    const wanted = `${IDEA_BRANCH}${idea.id}`;
    let branch = wanted;
    for (let n = 2; taken.has(branch); n++) {
      branch = `${wanted}-${n}`;
    }
    if (!/^[\w./-]+$/.test(base) || !/^[\w./-]+$/.test(branch)) {
      throw new UsageError(`Promote: the branch names ${base} and ${branch} are not plain`);
    }
    // The title goes through cmd.exe on Windows: no quote or shell character may reach it.
    const title = `${ROLES.coordinator} ${src.repo} idea coordinator: ${idea.title}`.replace(/["%^&|<>!\s]+/g, " ").trim();
    const args = ["thread", "start", src.project(), "-", "--title", title, "--worktree", base, "--branch", branch, "--json"];
    const started = await t3(root, args, promoteMessage(idea));
    if (started.error !== undefined || started.status !== 0) {
      const first = (started.stderr.trim().split("\n")[0] ?? "") || started.error?.message || "t3 failed";
      throw new UsageError(`Not started: ${first}`);
    }
    const out = jsonOf(started.stdout);
    const thread = strOf(out?.["threadId"]) ?? strOf(out?.["id"]) ?? strOf(asObj(out?.["thread"])?.["threadId"]);
    let warning: string | null = null;
    let link: string | null = strOf(out?.["link"]);
    if (thread !== null) {
      const shown = jsonOf((await t3(root, ["thread", "show", thread, "--json"])).stdout);
      const t = asObj(shown?.["thread"]) ?? shown;
      if (t !== null) {
        link = strOf(t["link"]) ?? link;
        warning = coordinatorWarning({ provider: strOf(t["providerInstanceId"]), model: strOf(t["model"]) }, ctx);
      }
    }
    return { ok: true, id: idea.id, thread, link, base, branch, warning };
  };
}

export type Opener = (url: string) => Promise<void>;

/** Opens a URL with the OS (the T3 desktop app registers `t3code:`): no shell string is built, the URL is one argument. */
export const openWithOs: Opener = (url) =>
  new Promise((done, fail) => {
    const [cmd, args] = process.platform === "win32" ? (["cmd", ["/c", "start", "", url]] as const) : process.platform === "darwin" ? (["open", [url]] as const) : (["xdg-open", [url]] as const);
    const child = spawn(cmd, args, { stdio: "ignore", detached: true, windowsHide: true });
    child.once("error", fail);
    child.once("spawn", () => {
      child.unref();
      done();
    });
  });

export { t3codeUrl };

/**
 * Open thread: opens the item's thread in the T3 desktop app. The body is `{ id }`, a braid or strand, or
 * `{ id, thread: "coordinator" }`, a braid whose coordinator thread to open (running, else the newest idle one).
 * Without `thread` the server picks by the same rule as the board's button (a strand's thread; a braid's agent
 * thread, else its coordinator). The link comes from the snapshot (T3 is read fresh only when the snapshot has
 * none), so a client can't pass a URL (any `url` or `link` in the body is ignored). Refuses (400) when there is
 * no such thread, for a strand with `thread`, or for another `thread` value.
 */
async function openIdea(src: Sources, idea: unknown, snapshot: Parameters<Action>[1], open: Opener): Promise<unknown> {
  if (typeof idea !== "string" || idea === "") {
    throw new UsageError("open needs { idea }: the idea whose planning thread to open");
  }
  // The link comes from the snapshot, else from T3 read again; a client never passes one.
  let link = (await snapshot?.())?.inbox.ideas.find((i) => i.id === idea)?.planning?.link ?? null;
  if (link === null) {
    link = ideaPlanning(await src.t3(), idea)?.link ?? null;
  }
  if (link === null) {
    throw new UsageError(`Open thread: no coordinator is planning idea ${idea}`);
  }
  const url = t3codeUrl(link);
  if (url === null) {
    throw new UsageError(`Open thread: T3's link isn't one the app can open (${link})`);
  }
  try {
    await open(url);
  } catch (e) {
    throw new UsageError(`Open thread: the OS couldn't open ${url} (${e instanceof Error ? e.message : "failed"})`);
  }
  return { ok: true, idea, url };
}

/** Opens a programme's PM thread; the link comes from the snapshot's programmes only. */
async function openProgramme(slug: unknown, snapshot: Parameters<Action>[1], open: Opener): Promise<unknown> {
  if (typeof slug !== "string" || slug === "") {
    throw new UsageError("open needs { programme }: the slug of the programme whose PM thread to open");
  }
  const link = (await snapshot?.())?.programmes.find((p) => p.slug === slug)?.link ?? null;
  if (link === null) {
    throw new UsageError(`Open thread: programme ${slug} has no PM thread T3 knows`);
  }
  const url = t3codeUrl(link);
  if (url === null) {
    throw new UsageError(`Open thread: T3's link isn't one the app can open (${link})`);
  }
  try {
    await open(url);
  } catch (e) {
    throw new UsageError(`Open thread: the OS couldn't open ${url} (${e instanceof Error ? e.message : "failed"})`);
  }
  return { ok: true, programme: slug, url };
}

/**
 * "Leave it" on an alarm row (0205/C): the row's faults are marked in `.braid/broke.json`, so the row leaves the panel, the count
 * and the pushes until those faults end. Local, needs no git, and works at once.
 */
export function leaveAction(root: string, now: () => Date = () => new Date()): Action {
  return async (body, board, known) => {
    const name = typeof body === "object" && body !== null ? (body as { name?: unknown }).name : undefined;
    const row = (known?.()?.board ?? (await board?.()))?.rows?.find((r) => r.name === name && r.leave.length > 0);
    if (row === undefined) {
      throw new UsageError("that row is gone, or has no Leave it: reload the board");
    }
    for (const key of row.leave) {
      writeBroke(root, key, now().toISOString());
    }
    return { ok: true };
  };
}

export function openAction(src: Sources, open: Opener = openWithOs): Action {
  return async (body, snapshot) => {
    const fields = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const idea = fields["idea"];
    if (idea !== undefined) {
      return openIdea(src, idea, snapshot, open);
    }
    if (fields["programme"] !== undefined) {
      return openProgramme(fields["programme"], snapshot, open);
    }
    const raw = fields["id"];
    if (typeof raw !== "string") {
      throw new UsageError("open needs { id }: the braid or strand whose thread to open");
    }
    // `thread: "coordinator"` asks for the braid's coordinator thread instead of its agent's; the link is still the server's pick.
    const want = fields["thread"];
    if (want !== undefined && want !== "coordinator") {
      throw new UsageError('open: thread can only be "coordinator"');
    }
    const id = normaliseId(raw);
    const [number, letter] = id.split("/");
    // The snapshot has the card (and so the braid) already: the braids are loaded again only when it doesn't.
    const known = (await snapshot?.())?.braids.find((c) => c.id === number);
    const loaded = known === undefined ? (await src.braids()).find((b) => b.number === number) : undefined;
    if (known === undefined && loaded === undefined) {
      throw new UsageError(`Open thread: no braid ${number}`);
    }
    if (want === "coordinator" && letter !== undefined) {
      throw new UsageError(`Open thread: ${id} is a strand; only a braid has a coordinator thread`);
    }
    type OpenCard = { thread: string | null; coordinator: { link: string | null } | null; strands: readonly { id: string; thread: string | null }[] };
    const linkOf = (card: OpenCard): string | null =>
      want === "coordinator" ? (card.coordinator?.link ?? null) : letter === undefined ? (card.thread ?? card.coordinator?.link ?? null) : (card.strands.find((s) => s.id === id)?.thread ?? null);
    // A thread's link doesn't change: the snapshot has it. Only when it has none is T3 read again.
    let link = known === undefined ? null : linkOf(known);
    if (link === null) {
      const read = await readInputs(src);
      const braid = read.braids.find((b) => b.number === number);
      if (braid === undefined) {
        throw new UsageError(`Open thread: no braid ${number}`);
      }
      link = linkOf(toCard(braid, read.github, read.t3, read.sig, read.start));
    }
    if (link === null) {
      throw new UsageError(`Open thread: ${id} has no ${want === "coordinator" ? "coordinator " : ""}thread`);
    }
    const url = t3codeUrl(link);
    if (url === null) {
      throw new UsageError(`Open thread: T3's link isn't one the app can open (${link})`);
    }
    try {
      await open(url);
    } catch (e) {
      throw new UsageError(`Open thread: the OS couldn't open ${url} (${e instanceof Error ? e.message : "failed"})`);
    }
    return { ok: true, id, url };
  };
}

/**
 * Resume now (0074/D): the button on a paused braid's card (`{ braid }`) or a paused programme's card (`{ programme }`). It marks each
 * limit record of it with a resume asked for (`resuming`, not yet tried); the acting board sends it through the one resume path at
 * once (this board is poked) or at its next refresh: a braid without a PM resumes directly, a PM-run braid or a programme asks the
 * PM. A hold is never touched: the action refuses a braid that is held. A later Go (P5's holds) reuses this action with its reason.
 */
export function resumeAction(root: string, now: () => Date = () => new Date()): Action {
  return async (body, board) => {
    const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const why = typeof b["reason"] === "string" && b["reason"] !== "" ? b["reason"] : "now";
    let braids: string[];
    if (typeof b["braid"] === "string" && /^\d{4}$/.test(b["braid"])) {
      braids = [b["braid"]];
    } else if (typeof b["programme"] === "string" && b["programme"] !== "") {
      const data = board === undefined ? null : await board();
      const p = data?.programmes.find((x) => x.slug === b["programme"]);
      if (p === undefined) {
        throw new UsageError(`Resume now: no programme ${String(b["programme"])}`);
      }
      braids = [...p.braids];
    } else {
      throw new UsageError("resume needs { braid } (a braid number) or { programme } (a programme's slug)");
    }
    // Holds through the one reader (0086/C): a braid an older plan file still holds is held too, and its limit record waits with it.
    const all = recordsFor(root, "Resume now");
    const holds = holdsOf(all, await readPlans(root).catch(() => []), now(), factsIn(root, braids));
    const records = all.filter((p) => braids.includes(p.braid) && (reasonOf(p) === "hold" || !holds.has(p.braid)));
    if (braids.length === 1 && holds.has(braids[0] ?? "")) {
      throw new UsageError(`Resume now: ${braids[0] ?? ""} is held, not paused for a limit; a hold is lifted by its own Go`);
    }
    const at = now().toISOString();
    const marked = records
      .filter((p) => reasonOf(p) === "limit")
      .flatMap((p) => {
        const direct = typeof b["programme"] === "string" ? false : resumeMode(p) === "direct";
        const r = patchPause(root, p.braid, (q) => ({ ...q, resuming: { why, at, direct, askedAt: null, failedSince: q.resuming?.failedSince ?? null, lastTry: null, error: q.resuming?.error ?? null } }));
        return r === null ? [] : [r];
      });
    if (marked.length === 0) {
      throw new UsageError(`Resume now: ${braids.join(", ")} ${braids.length === 1 ? "is" : "are"} not paused for a limit`);
    }
    // The board pauses these providers again only on a reading checked after this click: a cache from before a reset can't undo it.
    markResumed(root, [...new Set(marked.flatMap((p) => (p.provider === null ? [] : [p.provider])))], new Date(at));
    return { ok: true, braids: marked.map((p) => p.braid), mode: marked.every((p) => p.resuming?.direct === true) ? "direct" : "pm" };
  };
}

/**
 * Retry (0084/G): sends again every wake of an answered request the record has as not delivered, { handle }, and records
 * how it went. A request with nothing to send again (delivered, or no asking thread) is refused.
 */
export function retryAction(states: () => ReadonlyMap<string, string> | undefined, root: string, t3: NoticeRunner, now: () => Date = () => new Date(), read: () => Coordinators | undefined = () => undefined): Action {
  return async (body) => {
    const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    if (typeof b["handle"] !== "string" || b["handle"].trim() === "") {
      throw new UsageError("retry needs { handle }: the request's name or code");
    }
    const r = await boardRequest(root, b["handle"]);
    if (!retryable(r)) {
      throw new UsageError(`Retry: ${handleOf(r)} (${r.id}) has no wake to send again; nothing changed`);
    }
    const wake = await retryWakes(t3, root, r, now(), archivedBy(states, root, t3), read());
    return { ok: true, handle: handleOf(r), id: r.id, woken: wake.woken, wake: wake.why, warning: null };
  };
}

/** Whether a thread is archived: the board's last T3 read says, else, for a thread that read doesn't name, one `thread show` of it. */
const archivedBy = (states: () => ReadonlyMap<string, string> | undefined, root: string, t3: T3Runner) => async (thread: string): Promise<boolean> =>
  (states()?.get(thread) ?? (await showThread(t3, root, thread).catch(() => null))?.status) === "archived";

/**
 * Answer (0082/D): the user answers an open request from the board's page, `{ handle, text }` (a request of the project the
 * body names; `text` an option letter or one line), or closes it with `{ handle, close: "ack" | "dismiss" }` (0084/C).
 * Recorded as `braid answer <handle> <text>` (or `--ack`, `--dismiss`) records it, as the user's (`boardAnswer`), then the
 * asking thread is woken at once, whoever the request was for (`startPageWake`), and so is a request's follower; an acknowledgement
 * wakes no asker. The reply doesn't wait for the send (0097/E): `telling` says it is under way, and a send that fails is on the
 * record as "answer not delivered". What is known without a send (held, archived, no thread) is in the reply. A request
 * no longer open, a wait, or a handle this project's record doesn't have is refused with the reason. Both listeners, no
 * confirmation (the user, 2026-11-27).
 *
 * Whether the asking thread is archived comes from the states of the board's last T3 read (`states`), else, for a thread
 * that read doesn't name, from one `thread show` of it: a whole read on the request path can take a minute (0077/J).
 *
 * A closed request takes a new answer (0194/B): `{ handle, facts: true }` gives what is known of the one it has (`answerFacts`) and
 * writes nothing; `{ handle, text, change: <that answer's time, facts.closed.at> }` records the new one, refused when a newer one came meanwhile.
 *
 * The page's own answers are saved first (0204/A, `savedAction`): the outgoing list then runs this with the saved `click`, whose time and id
 * the record gets, and waits for the send too.
 */
export function answerAction(states: () => ReadonlyMap<string, string> | undefined, root: string, t3: NoticeRunner, now: () => Date = () => new Date(), read: () => Coordinators | undefined = () => undefined, reads: Partial<FactReads> = {}): (...args: [...Parameters<Action>, click?: ClickRef]) => Promise<{ readonly ok: true; readonly handle: string; readonly id: string; readonly warning?: string | null; readonly [more: string]: unknown }> {
  return async (body, _board, known, click) => {
    const b = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    if (b["facts"] === true && typeof b["handle"] === "string") {
      const { request, facts } = await boardFacts(root, b["handle"], {
        thread: (id) => showThread(t3, root, id),
        github: () => ({ status: { state: "unavailable", reason: "not read" }, prs: new Map() }),
        braid: () => undefined,
        lifecycle: () => loadLifecycleAsync(root),
        ...reads,
      });
      return { ok: true, handle: handleOf(request), id: request.id, facts };
    }
    const { handle, reply, change } = answerAsk(root, body);
    if (change === undefined) {
      refuseKnownClosed(known?.(), handle.trim());
    }
    const done = await step("answer", "record", () => boardAnswer(root, handle, reply, change, click));
    const r = done.request;
    const wake = startPageWake(t3, root, r, now(), archivedBy(states, root, t3), read());
    const sent = step("answer", "wake", () => wake.done).finally(() => void wakes.delete(sent));
    wakes.add(sent);
    if (click !== undefined) {
      await sent;
    }
    const asked = await wake.asked;
    const told = asked === "telling" ? { woken: false, wake: null, telling: true } : { woken: asked.woken, wake: asked.why };
    return { ok: true, handle: handleOf(r), id: r.id, answer: closing(r)?.text ?? "", ...told, warning: done.warning };
  };
}

/** The wakes of page answers that still run after their reply (0097/E). */
const wakes = new Set<Promise<void>>();

/** Resolves once no wake of a page answer runs; for a caller that must see how one went. */
export const pageWakes = async (): Promise<void> => {
  while (wakes.size > 0) {
    await Promise.all(wakes);
  }
};

/** An answer of a request the board's last read lists as decided, and not as open, is refused at once, in the words of the full check. */
function refuseKnownClosed(good: Good | undefined, handle: string): void {
  const named = (r: { readonly handle: string; readonly code: string }): boolean => r.handle === handle || r.code === handle;
  const done = good?.board.decided.find(named);
  if (done === undefined || good?.board.questions.some(named) === true) {
    return;
  }
  const state = done.outcome === "dismissed" ? "withdrawn" : "answered";
  const words = (what: string): string => `Answer: ${done.handle} (${done.id}) is already ${state} by ${done.by === "pm" ? "the PM" : "the user"} at ${done.at.slice(0, 10)} ${done.at.slice(11, 16)}Z${what}; nothing changed`;
  throw new UsageError(words(done.outcome === null ? `: ${done.answer}` : ""), words(""));
}

/** The pace of this refresh, shared by the projects' reads: it is the machine's. Cleared at each refresh, the timed one and one somebody asked for, and once T3 read the usage again. */
const sharedPace = new Map<string, NonNullable<LimitsView["pace"]>>();
/** By served project, the strands GitHub shows merged, with when (ms). */
const mergedStrands = new Map<string, ReadonlyMap<string, number>>();

export function repoSources(root: string, gh: GhRunnerAsync = runGhAsync, t3: T3Runner = runT3, hub?: T3Hub, notices?: NoticeGate, boardUsage: () => UsageOf | null = () => null, swamped?: (thread: string) => string | null, clicks: OutgoingOptions = {}): Sources {
  // The main checkout is found with git once per root and cached: asked here, when the project is set up, so no read, wake or action runs that git.
  mainCheckout(root);
  // Signed in to T3, the reads go over MCP (src/board/t3-mcp.ts); signed out, or with no hub, by the t3 command line.
  const signed = hub?.project(root);
  const cli = (prs?: PrChecks): Promise<T3> => readT3(root, { run: t3, firstShows: FIRST_SHOWS, ...(prs === undefined ? {} : { prs }) });
  // The working tree as the last read saw it: one read serves the braids, the readiness check and the item pages.
  let working: Promise<WorkingFiles> | undefined;
  let seen: WorkingFiles | undefined;
  const readTree = (): Promise<WorkingFiles> => (working = readWorkingTree(root).then((tree) => (seen = tree)));
  // The last good T3 read, for the answer action, and the last read of the braids, for the facts of a changed answer (GitHub is asked again: a merge a moment ago must show).
  let lastT3: T3 | undefined;
  // The leftover line and the low-disk warning (0088/H): read in the background at most every 5 minutes, never on the read path.
  const disk = diskWatch(root);
  let lastBraids: readonly Braid[] | undefined;
  const src: Sources = {
    repo: titleRepoName(root),
    braids: async () => (lastBraids = await loadLiveBraidsAsync(root, undefined, readTree(), true)) as Braid[],
    github: () => readGithubAsync(root, gh),
    t3: (prs) => (signed?.read(() => cli(prs), prs) ?? cli(prs)).then((read) => (read.status.state === "ok" ? (lastT3 = read) : read)),
    signals: (github) => readSignalsAsync(root, github),
    accepted: (github, lifecycle, braids) => withAcceptedPrsAsync(root, github, lifecycle ?? new Map(), gh, braids),
    fetchRequests: () => fetchBranchAsync(root, REQUESTS),
    plans: async () => withAutonomy(root, await readPlans(root)),
    failures: failureReader(t3, root, signed?.errorOf),
    ...(signed === undefined ? {} : { live: signed }),
    limits: (threads, pauses, prs) => {
      // The merged strands of this project, for the places the pace keeps before their `done` record (0135/N).
      if (prs !== undefined) {
        mergedStrands.set(projectName(root), new Map([...prs].flatMap(([id, p]) => (id.includes("/") && p.state === "merged" && p.mergedAt !== undefined ? [[id, Date.parse(p.mergedAt)] as const] : []))));
      }
      return readLimitsView(root, threads, pauses, new Date(), undefined, undefined, sharedPace, mergedStrands);
    },
    launches: () => {
      try {
        return loadReviews(root);
      } catch {
        return []; // the lifecycle's start events still order them
      }
    },
    valve: () => {
      try {
        return { limits: valveLimits(root), records: readValve(root), usage: boardUsage() };
      } catch {
        return null; // a BRAID.md limits error is shown by the limits view
      }
    },
    ...(swamped === undefined ? {} : { swamped }),
    // An item page is asked for only after a good read, so the working tree's files are there already.
    tree: (item) => (item.source === null && seen !== undefined ? seen : treeOf(root, item)),
    watch: join(root, "braids"),
    refs: gitDirsByFiles(root)?.common ?? null,
    start: () => readStartContext(root),
    inbox: (fetch) => inboxOfAsync(root, fetch),
    project: () => mainCheckout(root),
    readiness: (github) => readinessAsync(root, github, working ?? readTree()),
    warnings: () => [...claudeWaitWarnings(root), ...disk()],
    action: (name) => (Object.hasOwn(actions, name) ? actions[name] : undefined),
  };
  // The actions that write run in a thread of their own: no `git`, `gh` or lock wait of theirs holds the board (0097/E).
  const threaded = (names: readonly ThreadedName[]): Record<string, Action> => Object.fromEntries(names.map((name) => [name, threadedAction(root, name, t3, () => lastT3)]));
  const answerNow = answerAction(() => lastT3?.states, root, notices?.direct ?? t3, undefined, () => lastT3, { github: () => readPrStatesAsync(root, gh), braid: async (number) => (lastBraids ?? (await src.braids())).find((x) => x.number === number), outgoing: (r) => withAnswers(root, r, list.going("answer"), true) });
  const snoozeNow = snoozeAction(root);
  // The page's answers and snoozes are saved on this computer first and recorded, pushed and told behind the reply (0204/A).
  const list = outgoing(root, {
    answer: answerKind(root, (body, click) => answerNow(body, undefined, undefined, click), (r) => retryWakes(notices?.direct ?? t3, root, r, new Date(), archivedBy(() => lastT3?.states, root, t3), lastT3)),
    snooze: snoozeKind(root, (body, click) => step("snooze", "record", () => snoozeNow(body, click)), notices?.run ?? t3),
    merge: mergeKind({ ask: (body) => mergeAsk(src, body, undefined, true), refuse: (good, id, head) => refuseKnownClosedPr(good, id, head), t3, root }),
    start: startKind({ ask: (body) => startAsk(src, root, runGit, body), launch: (plan) => launch(src, root, t3, plan, fromBase(plan)), context: () => src.start(), project: () => src.project(), title: (plan) => coordinatorTitle(src.repo, plan.id, plan.title), t3, root }),
    ...moveKinds(root, { act: (name) => threadedAction(root, name, t3, () => lastT3), t3: notices?.run ?? t3, steer: () => steer }),
  }, clicks);
  let steer: (() => void) | null = null;
  const saveAnswer = savedAction(list, "answer");
  const actions: Readonly<Record<string, Action>> = { "pace-goes-back": goesBackAction(() => sharedPace.clear()), "alarm-leave": leaveAction(root), merge: savedAction(list, "merge", "click"), start: savedAction(list, "start", "click"), promote: promoteAction(src, root, t3), open: openAction(src), ...threaded(["resume", "close", "autonomy", "drop"]), ...Object.fromEntries(MOVES.map((name) => [name, savedAction(list, name, "click")])), answer: (body) => ((body as { facts?: unknown } | null)?.facts === true ? answerNow(body) : saveAnswer(body)), snooze: savedAction(list, "snooze"), "outgoing-retry": listAction(list.retry), "outgoing-take-back": listAction(list.takeBack), "outgoing-close": listAction(list.close), retry: retryAction(() => lastT3?.states, root, notices?.direct ?? t3, undefined, () => lastT3) };
  return Object.assign(src, { outgoing: list, steered: (poke: () => void) => void (steer = poke) });
}

/** The notifier of a repository's board, with the per-user settings; a no-op when the main checkout can't be found. Only `runBoard` adds it, so tests of the board never read `~/.braid`. */
/** The board's limits pause of one project: its snapshots go to the board-wide steerer, and its limits say which board acts (0074/B). */
function acting(name: string, root: string, own: Sources, steer: Steerer, leases: ActingBoard | null): Sources {
  const inner = own.limits;
  const limits =
    inner === undefined || leases === null
      ? inner
      : (threads: T3, pauses: ReadonlyMap<string, Pause>, prs?: ReadonlyMap<string, PullRequest>): LimitsView | null => {
          const view = inner(threads, pauses, prs);
          if (view === null) {
            return null;
          }
          const repo = repoLease(root);
          return { ...view, acting: leases.lines([{ key: repo.key, label: own.repo }, ...view.providers.map((p) => ({ key: providerKey(p.instanceId), label: p.instanceId }))]) };
        };
  // Resume now and Hold go out at once: the steerer is poked after the action writes the records (it acts only for the keys it holds). A
  // Hold is a click of the outgoing list: its runner pokes once the hold is on the record.
  own.steered?.(() => steer.poke());
  const action = (name: string): Action | undefined => {
    const a = own.action(name);
    return a === undefined || name !== "resume"
      ? a
      : async (body, board, known) => {
          const out = await a(body, board, known);
          steer.poke();
          return out;
        };
  };
  return { ...own, ...(limits === undefined ? {} : { limits }), action, act: (good) => steer.observe({ name, root, repo: own.repo, folder: () => own.project() }, good) };
}

/** The steerer's pace step (0135/C): the tick over the projects the board serves now, with its warning, who waits for a place, and T3 asked for old readings. */
export const paceHook =
  (o: Omit<PaceTickOptions, "served"> & { readonly served: () => readonly { readonly name: string }[] }) =>
  (projects: readonly (PaceProject & { readonly good: Good })[], at: Date, acts: (provider: string | null) => boolean): void => {
    const served = o.served();
    const mine = projects.filter((p) => served.some((s) => s.name === p.name));
    paceTick(mine, at, acts, { waiters: () => waitersOf(mine), ...o, served });
  };

const ASK_SAID: Readonly<Record<AskOutcome["state"], string>> = {
  read: "T3 read the usage again",
  failed: "T3 gave no new reading; the panel says why",
  "too-soon": "braid asked T3 less than a minute ago",
  off: "asking T3 for a new reading is off (braid pace set refresh on)",
};

/** The panel's "Read again" (`pace-read`), beside a project's own actions: only for a provider the board shows. */
export function withPaceRead(own: Sources, refresh: Refresher): Sources {
  const read: Action = async (body, board) => {
    const provider = typeof body === "object" && body !== null ? (body as { provider?: unknown }).provider : undefined;
    const shown = (await board?.())?.limits?.pace?.providers.find((p) => p.instanceId === provider);
    if (shown === undefined) {
      throw new UsageError("name a provider the limits panel shows");
    }
    const { state } = await refresh(shown.instanceId, "user");
    if (state === "read") {
      sharedPace.clear();
    }
    return { ok: state === "read", state, said: ASK_SAID[state] };
  };
  return { ...own, action: (name) => (name === "pace-read" ? read : own.action(name)) };
}

/** The start line of the limits pause: which mode is on. */
export function limitsLine(mode: "demo" | "off" | "on"): string {
  if (mode === "demo") {
    return "Limits: shown only (demo: nothing is paused)";
  }
  if (mode === "off") {
    return "Limits: shown only (--no-pause: the board pauses and resumes nothing, and sends no wake, reminder, nudge or hand-off ask)";
  }
  return "Limits: pauses the working agents when a window is down to its threshold by sending each its pause text, counts their replies and resumes them after the reset (--no-pause turns this off, and the wakes, reminders, nudges and hand-off asks)";
}

export function boardNotifier(root: string): NonNullable<Sources["notify"]> {
  try {
    return notifier({ file: join(mainCheckout(root), ".braid", "notified.json") });
  } catch {
    return () => {};
  }
}

/** The samples of `braid board --demo`: no repository, `gh` or `t3` is touched. */
/** The demo's action: nothing is done. `BRAID_DEMO_ACTION_MS` makes it reply late, as a slow record write does, to see what the page shows meanwhile. */
const demoAction: Action = async () => {
  const late = Number(process.env["BRAID_DEMO_ACTION_MS"] ?? 0);
  if (late > 0) {
    await new Promise((done) => setTimeout(done, late));
  }
  return { ok: true, demo: true };
};

/** What "Change it to mine" shows on the demo board. */
const demoFacts = () => ({ closed: { at: new Date(Date.now() - 3 * 3600_000).toISOString() }, lines: ["Answered by the PM 3 h ago: Yes, net of refunds.", "The agent was told and has worked since (sample)."] });

/** The demo project as `braid board --demo` serves it: `demoSources` and the samples that show every kind of panel row (0205/C). */
export function demoRowsSources(t3Down = false, notReady = false, paceMode: PaceMode = "on"): Sources {
  return {
    ...demoSources(t3Down, notReady, paceMode),
    braids: () => loadTree(demoRowsTree()),
    github: () => demoRowsGithub(),
    t3: () => Promise.resolve(demoRowsT3(t3Down)),
    signals: () => demoRows(),
    plans: () => Promise.resolve(demoRowsPlans()),
    tree: () => demoRowsTree(),
  };
}

export function demoSources(t3Down = false, notReady = false, paceMode: PaceMode = "on"): Sources {
  const list = demoOutgoing();
  /** The list's own buttons work on the demo's list. */
  const listed: Readonly<Record<string, (id: string) => Promise<void>>> = { "outgoing-retry": list.retry, "outgoing-take-back": list.takeBack, "outgoing-close": list.close };
  return {
    outgoing: list,
    ...(notReady ? { readiness: () => demoProblems() } : {}),
    repo: "demo",
    sample: true,
    braids: demoBraids,
    github: () => demoGithub(),
    t3: () => Promise.resolve(demoT3(t3Down)),
    limits: (threads, pauses) => demoLimits(threads, pauses, new Date(), paceMode),
    signals: () => demoShown(),
    plans: () => Promise.resolve(demoPlans()),
    tree: () => demoTree(),
    watch: null,
    start: () => DEMO_START,
    inbox: () => demoInbox(),
    project: () => ".",
    // A demo board accepts every action and fakes the result; nothing is written.
    action: (name) => {
      const own = listed[name];
      if (name === "answer") {
        return async (body) => ((body as { facts?: unknown }).facts === true ? { ok: true, facts: demoFacts() } : demoAction(body));
      }
      return own === undefined
        ? demoAction
        : async (body) => {
            await own(String((body as { id?: unknown }).id));
            return { ok: true, demo: true };
          };
    },
  };
}

function tokenMatches(given: string | string[] | undefined, token: string): boolean {
  if (typeof given !== "string") {
    return false;
  }
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

const MAX_BODY = 64 * 1024;

function readBody(req: IncomingMessage): Promise<string | null> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        resolveBody(null);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/** The request header every board page sends with an action; a cross-site page can't send it without a CORS preflight, which the board never grants. */
export const REQUEST_HEADER = "x-braid-request";

/** Where a request came in: the local listener (Host, Origin and the run's token, D50) or the Tailscale one (whois, Host, Origin and the request header, D60). */
type Listener = { readonly kind: "local"; readonly origin: () => string; readonly token: string } | { readonly kind: "tailnet"; readonly hosts: () => readonly string[]; readonly gate: Gate };

const TAILNET_REFUSED = "The board couldn't confirm through Tailscale who is asking (or this isn't the Host the board listens on), so it refused this request. Refresh the page; the board asks again.";
const HOST_REFUSED = "This request didn't come from this board's own page (its Host or Origin doesn't match), so the board refused it. Use the page that `braid board` opened.";

/**
 * Whether any request on the local listener may be served: its Host must be `127.0.0.1:<port>` or `localhost:<port>`
 * with the board's own port, so a page on another name that resolves to 127.0.0.1 (DNS rebinding) reads nothing.
 * Actions are stricter still (`hostOk`: only the address the page was opened on).
 */
export const localHostOk = (origin: string, host: string | undefined): boolean => {
  const port = origin.slice(origin.lastIndexOf(":") + 1);
  const given = (host ?? "").toLowerCase();
  return port !== "" && (given === `127.0.0.1:${port}` || given === `localhost:${port}`);
};

const hostOk = (listener: Listener, host: string | undefined): boolean =>
  host !== undefined && (listener.kind === "local" ? host === listener.origin().slice("http://".length) : listener.hosts().includes(host.toLowerCase()));

/** The project an action names: its `Sources` and its snapshot; a string is the refusal. */
type Pick = (body: unknown) => { readonly src: Sources; readonly board: () => Promise<BoardData | null>; readonly known: () => Good | undefined } | string;

/**
 * Runs `POST /api/action/<name>`: on the local listener only the page this run opened may call it; on the Tailscale listener,
 * a board page on it. The body's `project` names the project the action is for (`pick` resolves it among the served ones).
 */
/**
 * The board's log of actions (stderr, which the service keeps): each one that arrives, and how it ended, with the route and the
 * peer, so a press that does nothing on a phone can be traced. Never a token or a header; a refusal's words are logged as they are, and
 * one for a request already closed quotes its recorded answer or reason.
 */
function actionLog(req: IncomingMessage, listener: Listener): (words: string) => void {
  const path = (req.url ?? "").split(/[?#]/)[0] ?? "";
  const peer = `${listener.kind === "tailnet" ? "tailscale" : "local"} ${req.socket.remoteAddress ?? "unknown peer"}`;
  return (words) => void process.stderr.write(`braid board: ${new Date().toISOString()} POST ${path.slice(0, 80)} from ${peer}: ${words.replace(/\s+/g, " ").slice(0, 400)}\n`);
}

/** `postAction`, logged: arrived, then done, refused (with the reason) or failed, and a page that went away before the reply. */
async function loggedAction(req: IncomingMessage, res: ServerResponse, url: URL, listener: Listener, pick: Pick): Promise<Reply> {
  const written = actionLog(req, listener);
  // A Change (button=take-back) writes its one line, the tap's; no "arrived" and "done" around it, and a refusal without its words,
  // which could quote what was sent.
  const quiet = url.pathname === "/api/action/tap";
  const log = (words: string): void => {
    if (!quiet) {
      written(words);
    }
  };
  const began = Date.now();
  const after = (): string => `after ${((Date.now() - began) / 1000).toFixed(1)} s`;
  log("arrived");
  res.once("close", () => {
    if (!res.writableFinished) {
      log(`the page went away ${after()}, before the reply`);
    }
  });
  try {
    const out = await postAction(req, url, listener, pick, written);
    const why = out.status === 200 ? "" : `: ${out.logged ?? String((JSON.parse(String(out.body)) as { error?: unknown }).error ?? "")}`;
    if (out.status === 200) {
      log(`done ${after()}`);
    } else {
      written(`refused ${out.status} ${after()}${quiet ? "" : why}`);
    }
    return out;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    written(`failed ${after()}: ${message}`);
    // In words, so the page can say it; a bare "error" told no one anything.
    return json(500, { error: `The board couldn't do it: ${message.split("\n")[0] ?? "unknown error"}` });
  }
}

async function postAction(req: IncomingMessage, url: URL, listener: Listener, pick: Pick, log: (words: string) => void): Promise<Reply> {
  const refusal = actionRefused(req, listener);
  if (refusal !== null) {
    return refusal;
  }
  const name = decodeURIComponent(url.pathname.slice("/api/action/".length));
  if (listener.kind === "tailnet" && name === "open") {
    return json(403, { error: "Open thread opens T3 on the machine running the board; on the phone the thread's app link opens your own T3 app" });
  }
  const text = await readBody(req);
  if (text === null) {
    return json(413, { error: "body too large" });
  }
  let body: unknown;
  try {
    body = text === "" ? {} : JSON.parse(text);
  } catch {
    return json(400, { error: "body is not JSON" });
  }
  const target = pick(body);
  if (typeof target === "string") {
    return json(400, { error: target });
  }
  // A tap from the phone layout leaves its numbers in this log, whatever becomes of the answer (docs/board.md).
  if (name === "answer" || name === "tap") {
    const sent = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    const line = tapLine(sent["handle"], sent["tap"]);
    if (line !== null) {
      log(line);
    }
  }
  if (name === "tap") {
    return json(200, { ok: true });
  }
  const action = target.src.action(name);
  if (action === undefined) {
    return json(404, { error: `no action ${name}` });
  }
  try {
    return json(200, await action(body, target.board, target.known));
  } catch (error) {
    if (error instanceof UsageError || error instanceof PublicTextError) {
      return { ...json(400, { error: error.message }), logged: error instanceof PublicTextError ? "the text names a private detail; nothing was recorded" : error.logged };
    }
    throw error;
  }
}

/** Why an action request may not run (the board's own page only: Host, Origin, and the run's token or the Tailscale request header); null when it may. */
function actionRefused(req: IncomingMessage, listener: Listener): Reply | null {
  const host = req.headers.host;
  const origin = req.headers.origin;
  if (!hostOk(listener, host) || (origin !== undefined && origin.toLowerCase() !== `http://${(host ?? "").toLowerCase()}`)) {
    return json(403, { error: HOST_REFUSED });
  }
  if (listener.kind === "tailnet") {
    if (req.headers[REQUEST_HEADER] !== "1") {
      return json(403, { error: `The request is missing the ${REQUEST_HEADER} header that this board's page sends, so the board refused it. Reload the board page.` });
    }
  } else {
    const given = req.headers[TOKEN_HEADER];
    if (typeof given !== "string" || given === "") {
      return json(403, { error: "This page has no token for this board run. Open the URL that `braid board` printed (it ends in #token=...), or the one `braid board --url` prints." });
    }
    if (!tokenMatches(given, listener.token)) {
      return json(403, { error: "This page's token is from another `braid board` run (a second tab, or a tab kept across a board restart). Open the URL that `braid board` printed now, or the one `braid board --url` prints." });
    }
  }
  return null;
}

/** The board's T3 sign-in routes. */
export const T3_CALLBACK_PATH = "/t3/callback";

/**
 * `POST /api/t3/<login|cancel|logout>` (docs/board.md, "T3 sign-in"): gated like every action. `login` starts a sign-in
 * from the host only (the approval page must open where T3 runs); from the Tailscale listener it starts nothing. `logout`
 * works from both: it only takes access away. The reply never holds the token.
 */
async function t3Action(req: IncomingMessage, url: URL, listener: Listener, signin: BoardSignIn, origin: string): Promise<Reply> {
  const refusal = actionRefused(req, listener);
  if (refusal !== null) {
    return refusal;
  }
  const verb = url.pathname.slice("/api/t3/".length);
  try {
    switch (verb) {
      case "login":
        if (listener.kind === "tailnet") {
          return json(403, { error: "Sign in from the board on the PC, or run braid t3 login: T3's approval page has to open where T3 runs." });
        }
        return json(200, { ...(await signin.start(`${origin}${T3_CALLBACK_PATH}`)), view: signin.view() });
      case "cancel":
        signin.cancel();
        return json(200, { view: signin.view() });
      case "logout": {
        const out = await signin.signOut();
        return json(200, { ...out, view: signin.view() });
      }
      default:
        return json(404, { error: `no T3 action ${verb}` });
    }
  } catch (error) {
    if (error instanceof SignInError || error instanceof NoSecretStore) {
      return json(400, { error: error.message, view: signin.view() });
    }
    throw error;
  }
}

/** How often open pages are told to refresh. */
export const REFRESH_MS = 30_000;
/** How often the board looks whether the trace database changed, to read the Metrics page's figures again before anyone asks. */
const WARM_EVERY_MS = 5_000;
/** The stop step takes the live list of the refresh that just ran (0080/E, 0080/F). */
const LIVE_FOR_STOP_MS = 10_000;
/** How long `Started.close()` waits for the server's close event. */
const CLOSE_TIMEOUT_MS = 10_000;

/** The second listener of `braid board --host`: a Tailscale address, the names it answers to and the identity check. */
export interface TailnetListen {
  /** The address to bind: one of this machine's Tailscale IPs (tests bind 127.0.0.1). */
  readonly address: string;
  /** The MagicDNS name, or null. */
  readonly name: string | null;
  readonly gate: Gate;
}

export interface Started {
  readonly server: Server;
  readonly url: string;
  readonly token: string;
  /** The Tailscale listener's server and URL (`http://<MagicDNS name>:<port>/`); closing `server` closes it too. */
  readonly tailnet?: { readonly server: Server; readonly url: string };
  /** Ends the work on the outgoing clicks (0204/A): the step that runs is waited for, at most 10 s; what is left goes when a board runs again. */
  readonly settle: () => Promise<void>;
  /** Closes the server (and the Tailscale listener) and resolves once the HTTP server's `close` event has fired (interval and watchers torn down; a stuck close rejects after 10 s) and the read in flight has ended, so no `git`, `gh` or `t3` it started still runs. */
  close(): Promise<void>;
}

/** Listens on `address`, on `port` when it is free there, else on a free port; `strict` (an explicit `--port`) refuses a port in use instead. */
function listen(server: Server, address: string, port: number, strict = false): Promise<number> {
  const at = (p: number) =>
    new Promise<number>((done, fail) => {
      const failed = (e: Error) => fail(e);
      server.once("error", failed);
      server.listen(p, address, () => {
        server.off("error", failed);
        done((server.address() as AddressInfo).port);
      });
    });
  return port === 0 ? at(0) : at(port).catch((e: NodeJS.ErrnoException) => (e.code === "EADDRINUSE" && !strict ? at(0) : Promise.reject(e)));
}

const inUse = (port: number, address: string, e: unknown): Error =>
  (e as NodeJS.ErrnoException).code === "EADDRINUSE" ? new UsageError(`--port ${port} is already in use on ${address}; pick another port`) : e instanceof Error ? e : new Error(String(e));

/** One project the board serves: its name (from the project list, else the repository's) and where its data comes from. */
export interface Member {
  readonly name: string;
  readonly src: Sources;
}

/** The projects to serve, asked again at each refresh: a project gone from it is dropped and sends nothing more. */
export type Roster = () => readonly Member[];

/** What `pick` says when an action names no project, or one that isn't served. */
export function unknownProject(asked: unknown, names: readonly string[]): string {
  const served = names.length === 0 ? "none" : names.join(", ");
  if (asked === undefined) {
    return `Name the project this action is for: { project: <name> } (served: ${served})`;
  }
  return typeof asked === "string" && /[\\/:]/.test(asked)
    ? `An action names a listed project, never a folder path (served: ${served})`
    : `No project ${typeof asked === "string" ? asked : JSON.stringify(asked)} on this board (served: ${served})`;
}

/**
 * Starts the board server on 127.0.0.1 with a free port. Resolves once it is listening. `served` is one project's
 * `Sources` (served under its repository name) or a roster of projects, each with its own snapshot cycle
 * (src/board/feed.ts), watcher and notifier. Pages listen to `/api/events` and refetch on each message: every
 * `refreshMs` while the server runs, at once when a file under a project's `braids/` changes, and when a project's
 * read stored something. Actions are `POST /api/action/<name>` with `{ project, ... }` and need the run's session
 * `token` (a random one unless given) in the `x-braid-token` header. With `tailnet`, a second listener serves the
 * same board on a Tailscale address (D60): every request passes the whois gate and a Host check first, actions need
 * the `x-braid-request` header instead of the token, and `open` is refused. `fixedPort` (`--port`) is the port of
 * both listeners; one that is in use is refused (UsageError) and nothing stays listening.
 */
export function startBoardWith(
  served: Sources | Roster,
  webDir: string = defaultWebDir(),
  refreshMs: number = REFRESH_MS,
  token: string = randomBytes(24).toString("hex"),
  tailnet?: TailnetListen,
  fixedPort = 0,
  timeoutMs: number = READ_TIMEOUT_MS,
  signin?: BoardSignIn,
  traceTick?: () => void,
): Promise<Started> {
  const base = resolve(webDir);
  const single: readonly Member[] = typeof served === "function" ? [] : [{ name: served.repo, src: served }];
  const roster: Roster = typeof served === "function" ? served : () => single;
  const clients = new Set<ServerResponse>();
  let closed = false;
  const push = () => {
    if (closed) {
      return;
    }
    for (const c of clients) {
      c.write("data: refresh\n\n");
    }
  };
  type Entry = { readonly feed: Feed; watcher?: FSWatcher; refsWatcher?: FSWatcher; debounce?: NodeJS.Timeout; unsubscribe?: () => void };
  let feeds = new Map<string, Entry>();
  const watchFolder = (entry: Entry): void => {
    const changed = (): void => {
      entry.feed.src.live?.stale();
      clearTimeout(entry.debounce);
      entry.debounce = setTimeout(() => void entry.feed.refresh(), 200);
      entry.debounce.unref();
    };
    watchRefs(entry, changed);
    const folder = entry.feed.src.watch;
    if (folder === null || !existsSync(folder)) {
      return;
    }
    try {
      const watcher = watch(folder, { recursive: true }, (event, name) => {
        // Reading the braids can report a change of a folder itself (Windows); that is no edit: an edit also reports its file.
        if (event === "change" && name !== null) {
          void stat(join(folder, name)).then((s) => (s.isDirectory() ? undefined : changed()), changed);
          return;
        }
        changed();
      });
      watcher.on("error", () => {});
      watcher.unref();
      entry.watcher = watcher;
    } catch {
      // The timed refresh still runs.
    }
  };
  /** A queue write (the board's, or `braid queue` on this machine) only moves a `pm/*` ref, which the braids folder doesn't see. */
  const watchRefs = (entry: Entry, changed: () => void): void => {
    const refs = entry.feed.src.refs === undefined || entry.feed.src.refs === null ? null : join(entry.feed.src.refs, "refs");
    if (refs === null || !existsSync(refs)) {
      return;
    }
    try {
      const watcher = watch(refs, { recursive: true }, (_event, name) => {
        if (name === null || /^(heads|remotes[\\/]origin)[\\/]pm[\\/]/.test(name)) {
          changed();
        }
      });
      watcher.on("error", () => {});
      watcher.unref();
      entry.refsWatcher = watcher;
    } catch {
      // The timed refresh still runs.
    }
  };
  /** Projects dropped from the roster: close() still waits for a read of theirs that runs. */
  const dropped: Entry[] = [];
  const drop = (entry: Entry): void => {
    dropped.push(entry);
    void entry.feed.src.outgoing?.stop();
    entry.feed.close();
    clearTimeout(entry.debounce);
    entry.watcher?.close();
    entry.refsWatcher?.close();
    entry.unsubscribe?.();
  };
  /** Takes the roster as it is now: new projects start reading, removed ones stop (a read still running stores and sends nothing). */
  const sync = (): void => {
    if (closed) {
      return;
    }
    let members: readonly Member[];
    try {
      members = roster();
    } catch {
      return; // the roster can't be read now: keep serving the projects as they were
    }
    const next = new Map<string, Entry>();
    for (const m of members) {
      const had = feeds.get(m.name);
      if (had !== undefined && had.feed.src === m.src) {
        next.set(m.name, had);
        continue;
      }
      if (had !== undefined) {
        drop(had);
      }
      const entry: Entry = { feed: feed(m.src, { timeoutMs, changed: push }) };
      watchFolder(entry);
      // T3's events (0080/F) refresh the project at once; the feed runs one read at a time and queues at most one more.
      if (m.src.live !== undefined) {
        entry.unsubscribe = m.src.live.subscribe(() => void entry.feed.refresh());
      }
      m.src.outgoing?.start({
        changed: () => {
          pushOutgoing(entry);
          push();
        },
        refresh: () => void entry.feed.refresh(),
        good: () => entry.feed.good(),
      });
      next.set(m.name, entry);
    }
    for (const [name, entry] of feeds) {
      if (next.get(name) !== entry) {
        drop(entry);
      }
    }
    feeds = next;
  };
  /** The push for clicks on their way for ten minutes (0204/B), and its removal once they are out; one that came back or left a note isn't on its way. */
  const pushOutgoing = (entry: Entry): void => {
    const { outgoing: list, notify } = entry.feed.src;
    if (list === undefined || notify?.outgoing === undefined) {
      return;
    }
    // A Start or a Merge that T3 has is out: the card says what it waits for.
    const at = list.rows(entry.feed.good()).filter((o) => !ended(o) && o.unread !== true && o.ask?.sent !== true).map((o) => o.at);
    notify.outgoing(entry.feed.src.repo, at);
  };
  const refreshAll = (): void => {
    sharedPace.clear();
    // Tracing (0132/A): starts `braid trace collect` in its own process at most every 5 minutes; never awaited.
    traceTick?.();
    sync();
    for (const entry of feeds.values()) {
      pushOutgoing(entry);
      void entry.feed.refresh();
    }
  };
  sync();
  // A demo board shows no real data: its Metrics page has none.
  const sample = (): boolean => [...feeds.values()].some((e) => e.feed.src.sample === true);
  // Under the test runner the board reads nothing of the user's home: a test that wants it calls `warmMetrics` with its own.
  const warm = (): void => {
    if (process.env.NODE_TEST_CONTEXT === undefined && !sample()) {
      warmMetrics();
    }
  };
  setTimeout(warm, 0).unref();
  const held = async (name: string, f: Feed): Promise<Held> => ({ name, repo: f.src.repo, board: f.good()?.board, readAt: f.readAt(), failure: f.failure(), problems: f.good() === undefined && f.failure() !== null ? ((await f.src.readiness?.(null)) ?? []) : [] });
  /** The cards, programmes and questions of `/api/all` as last combined, for the projects and the snapshots they came from: they change only with a refresh, and each open page asks for them. */
  let combined: { readonly of: readonly unknown[]; readonly rest: object }[] = [];
  const combinedOf = (all: readonly Held[]): object => {
    const of = all.flatMap((h) => [h.name, h.board]);
    const had = combined.find((c) => c.of.length === of.length && c.of.every((x, i) => x === of[i]));
    if (had !== undefined) {
      return had.rest;
    }
    const { projects: _projects, remote: _remote, missing: _missing, ...rest } = combine(all, false);
    // A few selections of projects at once; one whose snapshot was replaced goes with the next ones.
    combined = [{ of, rest }, ...combined].slice(0, 4);
    return rest;
  };
  /** Answers `/api/board`, `/api/item`, `/api/all` and `/api/projects` from the snapshots: nothing is read from GitHub or T3 here. */
  const answer = async (url: URL, remote: boolean): Promise<Reply> => {
    const fresh = url.searchParams.get("fresh") === "1";
    if (fresh) {
      sharedPace.clear();
      sync();
    }
    if (url.pathname === "/api/all" || url.pathname === "/api/projects") {
      const asked = url.pathname === "/api/all" ? projectsParam(url.searchParams.get("projects")) : null;
      const chosen = (asked ?? [...feeds.keys()]).flatMap((n) => {
        const entry = feeds.get(n);
        return entry === undefined ? [] : [[n, entry.feed] as const];
      });
      // A first read is never waited for (0097/E): the project is answered with nothing read, which the page shows as being read.
      // `fresh` waits for a new read of the projects whose reads have ended before.
      await Promise.all(chosen.map(([, f]) => (fresh && (f.good() !== undefined || f.failure() !== null) ? f.ready(true) : f.seeded)));
      const now = Date.now();
      const all = await Promise.all(chosen.map(([n, f]) => held(n, f)));
      const own = `{"remote":${remote},"projects":${infosJson(all, now)}`;
      if (url.pathname === "/api/projects") {
        return { status: 200, body: `${own}}` };
      }
      // One object of two: what is of this moment, and the kept bytes of the rest without their opening brace.
      const outgoing = chosen.flatMap(([n, f]) => (f.src.outgoing?.rows(f.good()) ?? []).map((row) => ({ ...row, project: n })));
      const landed = chosen.flatMap(([n, f]) => {
        const good = f.good();
        return good === undefined ? [] : (f.src.outgoing?.landed(good) ?? []).map(({ id, at, action, body, label }) => ({ id, at, action, body, label, project: n }));
      });
      const head = JSON.stringify({ missing: (asked ?? []).filter((n) => !feeds.has(n)), t3SignIn: signin?.view() ?? null, outgoing, ...(landed.length === 0 ? {} : { landed }) });
      return { status: 200, body: Buffer.concat([Buffer.from(`${own},${head.slice(1, -1)},`), bytesOf(combinedOf(all)).subarray(1)]) };
    }
    if (url.pathname === "/api/metrics" || url.pathname === "/api/metrics/drill" || url.pathname === "/api/metrics/trace" || url.pathname === "/api/metrics/control") {
      // Read-only: the trace database's own file; the page's item facts (strands merged) come from the checkout and GitHub at most every 5 minutes. A page's answer is kept 20 s (the page asks every 30 s and again on each filter): it is seconds of reading.
      const days = Number(url.searchParams.get("days") ?? "7");
      const programme = url.searchParams.get("programme");
      if (sample()) {
        return json(200, sampleMetrics(url.pathname, url.searchParams.get("group")));
      }
      const view: unknown = kept<unknown>(answerKey(url.pathname, url.searchParams), fresh, () => {
        if (url.pathname === "/api/metrics/control") {
          return metricsControl(url.searchParams.get("baseline"));
        }
        if (url.pathname === "/api/metrics/trace") {
          return metricsTrace(url.searchParams.get("thread") ?? "", url.searchParams.get("day"));
        }
        if (url.pathname === "/api/metrics/drill") {
          return metricsDrill(programme, days, url.searchParams.get("group"), url.searchParams.get("provider"));
        }
        return metricsView(programme, days, undefined, undefined, { provider: url.searchParams.get("provider"), compare: url.searchParams.get("compare") === "1", reuse: !fresh });
      });
      return typeof view === "object" && view !== null ? { status: 200, body: bytesOf(view) } : json(200, view);
    }
    if (url.pathname !== "/api/board" && url.pathname !== "/api/item") {
      return json(404, { error: "no such endpoint" });
    }
    // No project: the first one (the page itself always names the project).
    const asked = url.searchParams.get("project");
    const name = asked ?? feeds.keys().next().value;
    const entry = name === undefined ? undefined : feeds.get(name);
    if (name === undefined || entry === undefined) {
      return json(404, { error: asked === null ? "no project is served" : unknownProject(asked, [...feeds.keys()]) });
    }
    await entry.feed.ready(fresh);
    const good = entry.feed.good();
    try {
      if (good === undefined) {
        throw entry.feed.error();
      }
      if (url.pathname === "/api/board") {
        const readAt = entry.feed.readAt();
        return json(200, { ...good.board, programmes: tagProgrammes(name, good.board.programmes), remote, project: name, readAt: readAt === null ? null : new Date(readAt).toISOString(), failure: entry.feed.failure() });
      }
      const raw = url.searchParams.get("id");
      if (raw === null) {
        return json(400, { error: "id is required" });
      }
      const id = normaliseId(raw);
      const [number, letter] = id.split("/");
      const braid = good.braids.find((b) => b.number === number);
      const item = letter === undefined ? braid : braid?.strands.find((s) => s.letter === letter);
      if (braid === undefined || item === undefined) {
        return json(404, { error: `no item ${id}` });
      }
      return json(200, toDetail(entry.feed.src.tree(item), braid, item, good.github, good.t3, withUnblocks(good.braids, good.github, good.sig), good.start));
    } catch (error) {
      if (error instanceof UsageError) {
        return json(400, { error: error.message });
      }
      if (error instanceof FormatError) {
        return json(500, { error: `${error.file}: ${error.message}. Run braid check.` });
      }
      throw error;
    }
  };
  /** The project an action is for: the body's `project`, a served name; with one project served it may be left out. Never a folder. */
  const pick: Pick = (body) => {
    const asked = typeof body === "object" && body !== null ? (body as Record<string, unknown>)["project"] : undefined;
    const names = [...feeds.keys()];
    const name = asked === undefined && names.length === 1 ? names[0] : asked;
    const entry = typeof name === "string" ? feeds.get(name) : undefined;
    if (entry === undefined) {
      return unknownProject(asked, names);
    }
    return {
      src: entry.feed.src,
      board: async () => {
        await entry.feed.ready(false);
        return entry.feed.good()?.board ?? null;
      },
      known: () => entry.feed.good(),
    };
  };
  let timer: NodeJS.Timeout | undefined;
  let warmTimer: NodeJS.Timeout | undefined;
  let origin = "";
  let hosts: string[] = [];
  const handle = async (req: IncomingMessage, res: ServerResponse, listener: Listener): Promise<void> => {
    try {
      if (listener.kind === "tailnet") {
        // Fail closed: who the peer is comes first, then whether it asked for this listener by name.
        const allowed = await listener.gate(req.socket.remoteAddress ?? "", req.socket.remotePort ?? 0);
        if (!allowed || !hostOk(listener, req.headers.host)) {
          if (req.method === "POST") {
            actionLog(req, listener)(allowed ? "refused 403: not this listener's Host" : "refused 403: Tailscale didn't confirm the owner");
          }
          const api = (req.url ?? "").startsWith("/api/");
          res.writeHead(403, { "content-type": api ? (TYPES[".json"] ?? "") : "text/plain", "cache-control": "no-store" }).end(api ? JSON.stringify({ error: TAILNET_REFUSED }) : "forbidden");
          return;
        }
      } else if (!localHostOk(listener.origin(), req.headers.host)) {
        // The page, the board data, the events and the actions alike: only this board's own address (DNS rebinding).
        const api = (req.url ?? "").startsWith("/api/");
        res.writeHead(403, { "content-type": api ? (TYPES[".json"] ?? "") : "text/plain" }).end(api ? JSON.stringify({ error: HOST_REFUSED }) : "forbidden");
        return;
      }
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (req.method === "POST" && url.pathname.startsWith("/api/t3/")) {
        const out = signin === undefined ? json(404, { error: "this board has no T3 sign-in" }) : await t3Action(req, url, listener, signin, origin);
        res.writeHead(out.status, { "content-type": TYPES[".json"] ?? "", "cache-control": "no-store" }).end(out.body);
        push();
        return;
      }
      if (url.pathname === T3_CALLBACK_PATH) {
        // T3's answer to a sign-in from the button: loopback only and no board token (T3 redirects the browser here); the
        // pending click's own state is the check, once, within 5 minutes. Anything else is 404. Nothing of it is logged.
        const answer = listener.kind === "local" && signin !== undefined && req.method === "GET" ? await signin.callback(url.searchParams) : ({ status: 404 } as const);
        if (answer.status === 404) {
          res.writeHead(404, { "content-type": "text/plain", "cache-control": "no-store" }).end("not found");
          return;
        }
        res.writeHead(answer.status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" }).end(callbackPage(answer.ok, answer.words));
        push();
        return;
      }
      if (req.method === "POST" && url.pathname.startsWith("/api/action/")) {
        const out = await loggedAction(req, res, url, listener, pick);
        res.writeHead(out.status, { "content-type": TYPES[".json"] ?? "", "cache-control": "no-store" }).end(out.body);
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405).end();
        return;
      }
      if (url.pathname === SESSION_PATH && listener.kind === "local") {
        // Whether this run is the one an address file names (`braid board --url`): 204 for this run's token, else 403. It reads nothing.
        const given = req.headers[TOKEN_HEADER];
        const ok = typeof given === "string" && tokenMatches(given, listener.token);
        // The 204 also names the version this board started from (`braid board service status`).
        res.writeHead(ok ? 204 : 403, ok ? { "cache-control": "no-store", [VERSION_HEADER]: boardVersion() } : { "cache-control": "no-store" }).end();
        return;
      }
      if (url.pathname === "/api/events") {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
        res.write(": open\n\n");
        clients.add(res);
        req.on("close", () => clients.delete(res));
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        const out = await answer(url, listener.kind === "tailnet");
        res.writeHead(out.status, { "content-type": TYPES[".json"] ?? "", "cache-control": "no-store" }).end(out.body);
        return;
      }
      const file = resolve(base, `.${decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)}`);
      if (!file.startsWith(base + sep) || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { "content-type": "text/plain" }).end("not found");
        return;
      }
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { "content-type": "text/plain" });
      }
      res.end("error");
    }
  };
  const local: Listener = { kind: "local", origin: () => origin, token };
  const server = createServer((req, res) => void handle(req, res, local));
  const remote = tailnet === undefined ? undefined : createServer((req, res) => void handle(req, res, { kind: "tailnet", hosts: () => hosts, gate: tailnet.gate }));
  const stop = (): void => {
    closed = true;
    clearInterval(timer);
    clearInterval(warmTimer);
    signin?.close();
    for (const entry of feeds.values()) {
      drop(entry);
    }
  };
  server.on("close", () => {
    stop();
    if (remote?.listening === true) {
      remote.close();
      remote.closeAllConnections();
    }
  });
  return (async () => {
    const port = await listen(server, "127.0.0.1", fixedPort, fixedPort !== 0).catch((e: unknown) => {
      stop();
      throw fixedPort !== 0 ? inUse(fixedPort, "127.0.0.1", e) : e;
    });
    origin = `http://127.0.0.1:${port}`;
    let shared: Started["tailnet"];
    if (remote !== undefined && tailnet !== undefined) {
      try {
        const remotePort = await listen(remote, tailnet.address, port, fixedPort !== 0);
        hosts = tailnetHosts(tailnet.address, tailnet.name, remotePort).map((h) => h.toLowerCase());
        shared = { server: remote, url: `http://${hosts[hosts.length - 1] ?? ""}/` };
      } catch (e) {
        server.close();
        if (fixedPort !== 0) {
          throw inUse(fixedPort, tailnet.address, e);
        }
        throw new UsageError(`--host: can't listen on ${tailnet.address} (${e instanceof Error ? e.message : "failed"})`);
      }
    }
    timer = setInterval(refreshAll, refreshMs);
    timer.unref();
    // The Metrics page's reads are redone within seconds of a collect writing (a stat and a count when nothing changed), not at the next refresh.
    warmTimer = setInterval(warm, WARM_EVERY_MS);
    warmTimer.unref();
    const settle = async (): Promise<void> => void (await Promise.all([...feeds.values(), ...dropped].map((entry) => entry.feed.src.outgoing?.stop())));
    const close = async (): Promise<void> => {
      await settle();
      if (server.listening) {
        // The server's close event runs stop(): the interval and the watchers are gone once it has fired.
        const closedEvent = new Promise<void>((done, fail) => {
          const timeout = setTimeout(() => fail(new Error(`the board did not close within ${CLOSE_TIMEOUT_MS / 1000} s`)), CLOSE_TIMEOUT_MS);
          timeout.unref();
          server.once("close", () => {
            clearTimeout(timeout);
            done();
          });
        });
        server.close();
        server.closeAllConnections();
        await closedEvent;
      }
      // A read that runs (and the one queued after it) still has children in its repository; wait for every project's, dropped ones included.
      await Promise.all([...feeds.values(), ...dropped].map((entry) => entry.feed.idle()));
    };
    return { server, url: `${origin}/`, token, settle, close, ...(shared === undefined ? {} : { tailnet: shared }) };
  })();
}

/** Starts the board for the repository at `root` alone. */
export function startBoard(root: string, webDir: string = defaultWebDir(), gh: GhRunnerAsync = runGhAsync, t3: T3Runner = runT3, refreshMs: number = REFRESH_MS, tailnet?: TailnetListen, fixedPort = 0): Promise<Started> {
  return startBoardWith(repoSources(root, gh, t3), webDir, refreshMs, undefined, tailnet, fixedPort);
}

/**
 * Opens `url` in the default browser; a failure only means the user opens it by hand.
 * Windows goes through `start` (openWithOs): explorer.exe given an http URL with a `#token=` fragment opens a folder window instead.
 */
export function openBrowser(url: string): void {
  openWithOs(url).catch(() => {});
}

/** `--host <address>`'s Tailscale listener: the address checked against `tailscale status`, refused (UsageError) before anything listens. */
export async function tailnetListen(host: string, tailscale: TailscaleRunner = runTailscale): Promise<TailnetListen & { readonly owner: string }> {
  return listenOn(host, await readTailnet(tailscale), tailscale);
}

function listenOn(host: string, tailnet: Tailnet, tailscale: TailscaleRunner): TailnetListen & { readonly owner: string } {
  const address = tailnetAddress(host, tailnet);
  return { address, name: tailnet.name, owner: tailnet.owner, gate: whoisGate(tailnet.owner, tailscale) };
}

/** How often the service's run asks Tailscale again while it isn't ready. */
export const TAILNET_RETRY_MS = 10_000;

/** The seams of `tailnetWhenReady`; tests pass their own. */
export interface TailnetWait {
  readonly sleep?: (ms: number) => Promise<void>;
  /** A line for the log (the service's standard error). */
  readonly say?: (line: string) => void;
  /** Ends the process when the task's console goes away; returns its undo. */
  readonly watch?: () => () => void;
  readonly retryMs?: number;
}

/**
 * `tailnetListen` for `--service` (the task's run): right after a boot or a logon Tailscale is often not connected yet
 * (on Windows, without unattended mode, tailscaled connects only once its tray app starts, minutes after the logon), and
 * a refused run would leave the board down until the task's next 5-minute start. So while Tailscale isn't ready
 * (`TailscaleNotReady`: tailscaled not answering, not Running, no address yet) the run waits for it, asking again every
 * `retryMs` and logging the reason at the start and at each change; a stopped task still ends the wait. It waits with
 * no deadline: the board without its `--host` isn't what the task was installed for. What waiting can't change refuses
 * at once, as before: an address that can never be this machine's (`tailnetHostPlausible`), no `tailscale` command, an
 * unreadable answer, a tagged node, no owner; and, once Tailscale answers, another machine's address or name.
 */
export async function tailnetWhenReady(host: string, tailscale: TailscaleRunner = runTailscale, wait: TailnetWait = {}): Promise<TailnetListen & { readonly owner: string }> {
  const sleep = wait.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const say = wait.say ?? ((line: string) => void process.stderr.write(line));
  const retryMs = wait.retryMs ?? TAILNET_RETRY_MS;
  tailnetHostPlausible(host);
  let unwatch: (() => void) | undefined;
  let reason: string | undefined;
  try {
    for (;;) {
      let tailnet: Tailnet;
      try {
        tailnet = await readTailnet(tailscale);
      } catch (e) {
        if (!(e instanceof TailscaleNotReady)) {
          throw e;
        }
        if (e.reason !== reason) {
          reason = e.reason;
          say(`braid board: Tailscale isn't ready, waiting for it (asking every ${retryMs / 1000} s): ${reason}\n`);
        }
        // The task's console going away (the task stopped) ends the wait; undone once it is over, so a later refusal still exits.
        unwatch ??= (wait.watch ?? (() => stopWithConsole(() => process.exit(0))))();
        await sleep(retryMs);
        continue;
      }
      if (unwatch !== undefined) {
        say("braid board: Tailscale is ready\n");
      }
      return listenOn(host, tailnet, tailscale);
    }
  } finally {
    unwatch?.();
  }
}

/** `gh`, `t3`, the project list and the notifiers as `braid board` runs them; tests pass stubs. */
export interface Runners {
  readonly gh?: GhRunnerAsync;
  readonly t3?: T3Runner;
  /** The project list, read at the start and again at each refresh; `readProjects()` unless given. */
  readonly projects?: () => readonly Project[];
  /** A project's notifier, given its main checkout; `boardNotifier` unless given. */
  readonly notifier?: (root: string) => NonNullable<Sources["notify"]>;
  /** This board's acting leases (0074/B); `actingBoard` in `~/.braid/acting` unless given. */
  readonly acting?: ActingBoard;
  /** The board's T3 sign-in; null for none. Unless given, a real run reads the OS secret store, and a run with an injected `t3` (tests) has none. */
  readonly signin?: BoardSignIn | null;
  /** `--service`: the seams of the wait for Tailscale (`tailnetWhenReady`). */
  readonly tailnetWait?: TailnetWait;
  /** `--service`: the folder of its log; `~/.braid` unless given. */
  readonly serviceHome?: string;
  /** The setup checks' lines (`braid doctor`), printed once the board runs; none unless given. */
  readonly setup?: (projects: readonly { readonly name: string; readonly root: string }[]) => Promise<readonly string[]>;
  /** The size valve's usage source (contexts and prompt caches); unless given, a real run reads T3's local database and a run with an injected `t3` (tests) has none. */
  readonly usage?: UsageSource;
  /** The messages waiting in T3's threads; unless given, read as `usage` is: from T3's local database, or not at all with an injected `t3`. */
  readonly queue?: QueueSource;
  /** The worklists (0196/B) and T3's word on single messages; unless given, a real run has `~/.braid/worklists` and T3's local database, and a run with an injected `t3` (tests) moves nothing. */
  readonly worklist?: { readonly store: WorklistStore; readonly runs: RunsSource };
}

/** Sends a T3 sign-in push through `braid notify`'s settings; with notifications off or not set up there is nothing to send. */
export function t3Pusher(): (push: T3Push) => Promise<void> {
  const send = ntfySender();
  return async (push) => {
    const config = readConfig();
    if (config === null || !config.enabled) {
      return;
    }
    await send(config, { title: push.title, body: push.body, tags: ["key"], priority: "high", thread: null, sequence: "braid-t3-signin" }, tokenOf());
  };
}

/** The four sample projects of `braid board --demo`: the full sample (`demo`), a small one (`api`), one whose reads fail after the first (`mail`) and one that isn't ready (`notes`). */
export function demoMembers(t3Down = false, notReady = false, paceMode: PaceMode = "on"): Member[] {
  const accept: Sources["action"] = () => demoAction;
  const small = (repo: string, braids: () => Braid[], github: () => Github, signals: () => ReadSignals, tree: () => Tree, problems: () => Problem[] | null, plans: () => PlanRead[] = () => []): Sources => {
    const listed = problems();
    return {
      ...(listed === null ? {} : { readiness: () => listed }),
      sample: true,
      repo,
      braids,
      github,
      t3: () => Promise.resolve(apiT3()),
      signals,
      plans: () => Promise.resolve(plans()),
      tree,
      watch: null,
      start: () => DEMO_START,
      inbox: () => EMPTY_INBOX,
      project: () => ".",
      action: accept,
    };
  };
  // `mail`: every read fails, behind a stored last-good snapshot (`seed`), so even the first page shows the board with the failed-read marks.
  const working = small("mail", apiBraids, apiGithub, () => apiSignals(), apiTree, () => null);
  const mail: Sources = {
    ...working,
    seed: working,
    braids: () => {
      throw new Error("the mail repository can't be read (demo: a read that failed)");
    },
  };
  return [
    { name: "demo", src: demoRowsSources(t3Down, notReady, paceMode) },
    { name: "api", src: small("api", () => loadTree(apiPanelTree(), [], true), apiGithub, () => apiPanelSignals(), apiPanelTree, apiProblems, apiPlans) },
    { name: "mail", src: mail },
    { name: "notes", src: small("notes", () => [], () => ({ status: { state: "ok" }, prs: new Map() }), () => ({ ...apiSignals(), requests: new Map() }), apiTree, notesProblems) },
  ];
}

/** Takes `--flag <value>` out of `args`: the value (undefined when the flag is absent) and the rest. */
function valueFlag(args: readonly string[], flag: string, need: string): { value: string | undefined; rest: readonly string[] } {
  const at = args.indexOf(flag);
  if (at === -1) {
    return { value: undefined, rest: args };
  }
  const value = args[at + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new UsageError(`${flag} needs ${need}`);
  }
  return { value, rest: [...args.slice(0, at), ...args.slice(at + 2)] };
}

export async function runBoard(root: string, args: readonly string[], tailscale: TailscaleRunner = runTailscale, run: Runners = {}): Promise<Started> {
  const flags = ["--no-open", "--no-pause", "--service", "--demo", "--demo-t3-down", "--demo-not-ready"];
  const { value: host, rest: afterHost } = valueFlag(args, "--host", "an address: tailscale, this machine's Tailscale IP or its MagicDNS name");
  const pat = afterHost.indexOf("--port");
  const portArg = pat === -1 ? undefined : afterHost[pat + 1];
  if (pat !== -1 && (portArg === undefined || !/^\d+$/.test(portArg) || Number(portArg) < 1 || Number(portArg) > 65535)) {
    throw new UsageError("--port needs a port number from 1 to 65535");
  }
  const fixedPort = portArg === undefined ? 0 : Number(portArg);
  const afterPort = pat === -1 ? afterHost : [...afterHost.slice(0, pat), ...afterHost.slice(pat + 2)];
  const { value: only, rest: afterProject } = valueFlag(afterPort, "--project", "a project name from the project list (braid projects list)");
  const { value: demoPaceMode, rest } = valueFlag(afterProject, "--demo-pace", "a pace mode: on, shadow or off");
  if (demoPaceMode !== undefined && !PACE_MODES.includes(demoPaceMode as PaceMode)) {
    throw new UsageError(`--demo-pace needs a pace mode: on, shadow or off; got: ${demoPaceMode}`);
  }
  const unknown = rest.filter((a) => !flags.includes(a));
  if (unknown.length > 0) {
    throw new UsageError(`braid board takes only ${flags.join(", ")}, --host <address>, --port <n>, --project <name>, --demo-pace <mode>; got: ${unknown.join(" ")}`);
  }
  // `--service`: the run of `braid board service`'s task (0067/B). Its output also goes to ~/.braid/board-<port>.log,
  // opened first so even a refused start says why, and it stops when its headless console closes (the task stopped).
  const service = args.includes("--service");
  if (service && fixedPort === 0) {
    throw new UsageError("--service needs --port <n>: its log and its address file are per port");
  }
  if (service) {
    serviceLog(fixedPort, boardVersion(), run.serviceHome);
  }
  const t3Down = args.includes("--demo-t3-down");
  const notReady = args.includes("--demo-not-ready");
  const demo = args.includes("--demo") || t3Down || notReady || demoPaceMode !== undefined;
  // The list is read before anything listens: one braid can't read stops the start (ProjectsFileError, exit 2).
  const listed = run.projects ?? (() => readProjects());
  const list = demo ? [] : listed();
  const several = demo || list.length > 0;
  if (only !== undefined && !several) {
    throw new UsageError("--project picks a project from the project list, and the list is empty; add projects with braid projects add");
  }
  const names = demo ? demoMembers().map((m) => m.name) : list.map((p) => p.name);
  if (only !== undefined && !names.includes(only)) {
    throw new UsageError(`--project: no project ${only} in the list (${names.join(", ")})`);
  }
  // Checked before anything listens: a wrong address starts nothing. The task's run waits for a Tailscale not yet connected (after a boot).
  const tailnet = host === undefined ? undefined : service ? await tailnetWhenReady(host, tailscale, run.tailnetWait) : await tailnetListen(host, tailscale);
  const webDir = defaultWebDir();
  if (!existsSync(join(webDir, "index.html"))) {
    throw new UsageError("the board page is not built; run npm run build");
  }
  if (service || process.env["BRAID_BOARD_TIMINGS"] === "1") {
    logLoopDelay((line) => void process.stderr.write(line));
  }
  const gh = run.gh ?? runGhAsync;
  const t3 = run.t3 ?? runT3;
  const boardUsage: UsageSource = run.usage ?? (run.t3 === undefined ? t3dbUsage() : () => null);
  const notifierOf = run.notifier ?? boardNotifier;
  // The limits pause and the wake (the click-only rule's exceptions): never in the demo, off with --no-pause. The pause's pushes go through each project's notified.json.
  const pausing = !demo && !args.includes("--no-pause");
  const pushers = new Map<string, ReturnType<typeof limitPusher>>();
  const pusherOf = (root: string): ReturnType<typeof limitPusher> => {
    const file = join(mainCheckout(root), ".braid", "notified.json");
    const pusher = pushers.get(file) ?? limitPusher({ file });
    pushers.set(file, pusher);
    return pusher;
  };
  // One acting board per provider account and per repository on this machine (0074/B): the leases in ~/.braid/acting.
  let port: number | null = null;
  const leases = pausing ? (run.acting ?? actingBoard({ staleMs: ACTING_STALE_MS, port: () => port })) : null;
  // The T3 sign-in, made further down: signed in, the board reads T3 over MCP and hears its events (0080/F), and the pause and the
  // hold stop the braid's working threads first (0080/E). One hub: one live list per refresh, one set of event readers.
  let signedIn: BoardSignIn | undefined;
  const hub = boardT3({ client: () => signedIn?.client() ?? null, ready: () => signedIn?.read() ?? Promise.resolve() });
  // The board's notices to one thread go out as one message per window (src/board/notices.ts).
  // Signed out, the queues count as unknown: nothing can be edited or reordered, and the board sends and reminds as ever.
  const queues: QueueSource = run.queue ?? (run.t3 === undefined ? t3QueueSource() : () => null);
  const queue = queuesWhile(() => (signedIn?.client() ?? null) !== null, queues);
  const notices = noticeGate(t3, { clicked: signedSend(() => signedIn?.client() ?? null, t3), warn: (l) => void process.stderr.write(`braid board: ${l}\n`), queue: { view: queue, mcp: () => signedIn?.client() ?? null } });
  const worklist = run.worklist ?? (run.t3 === undefined ? { store: worklistStore(), runs: t3RunsSource } : null);
  const swamped = worklist === null ? undefined : (thread: string): string | null => {
    const view = queue();
    if (view === null) {
      return null; // signed out of T3 or its database unreadable: no sweep keeps the alarm up to date
    }
    try {
      return swampMark(worklist.store, thread, waitingIn(view, thread), new Date());
    } catch {
      return null; // the sweep names a file that can't be read
    }
  };
  const paceWarn = keyedWarn();
  // Asking T3 for a usage reading and stepping the pace: only in a real run, so no test asks the real T3 or writes ~/.braid/pace.json.
  const asking = demo || run.t3 !== undefined ? null : refresher();
  let servedNow = (): readonly { readonly name: string }[] => [{ name: titleRepoName(root) }];
  const steer = pausing
    ? steerer({
        t3,
        notices: notices.run,
        flush: notices.flush,
        mcp: () => signedIn?.client() ?? null,
        live: () => hub.live(LIVE_FOR_STOP_MS),
        wake: steps(doneRecorder(), t3Requests(notices.run), waker(notices.run), reminder(notices.run, queue, (thread) => (swamped?.(thread) ?? null) !== null), snoozeTeller(notices.run), nudger(notices.run, async (root, thread) => (await showThread(notices.run, root, thread))?.activeRun != null), queueWaker(notices.run), lineCoordinatorWaker(notices.run), autonomyWaker(notices.run), valve({ t3: notices.run, mcp: () => signedIn?.client() ?? null, limits: valveLimits, usage: boardUsage }), userFirst(() => signedIn?.client() ?? null, queue), ...(worklist === null ? [] : [queueSweeper({ mcp: () => signedIn?.client() ?? null, queue, runs: worklist.runs, store: worklist.store, ...(run.notifier === undefined ? { push: (root, p) => pusherOf(root)(p) } : {}) })]), tidier({ mcp: () => signedIn?.client() ?? null }), sweeper({ mcp: () => signedIn?.client() ?? null })),
        ...(leases === null ? {} : { acting: leases }),
        ...(asking === null ? {} : { pace: paceHook({ served: () => servedNow(), warn: paceWarn, refresh: asking }) }),
        ...(run.notifier === undefined
          ? {
              push: (root: string, p: Parameters<ReturnType<typeof limitPusher>>[0]) => pusherOf(root)(p),
              // The failed pushes wait in each project's notified.json; the repository's acting board sends them (also after a restart).
              retry: (root: string) => pusherOf(root).retry(),
            }
          : {}),
      })
    : null;
  const act = (name: string, root: string, own: Sources): Sources => {
    const src = asking === null ? own : withPaceRead(own, asking);
    return steer === null ? src : acting(name, root, src, steer, leases);
  };
  // The problems printed at startup are each first snapshot's own: no second read of GitHub.
  const firsts: { name: string; problems: Promise<Problem[]> }[] = [];
  const printing = (name: string, own: Sources): Sources => {
    const inner = own.readiness;
    if (inner === undefined) {
      return own;
    }
    let found: (problems: Problem[]) => void = () => {};
    firsts.push({ name, problems: new Promise<Problem[]>((done) => (found = done)) });
    return { ...own, readiness: async (github) => { const problems = await inner(github); found(problems); return problems; } };
  };
  let served: Sources | Roster;
  if (!several) {
    served = printing("", act(titleRepoName(root), root, { ...repoSources(root, gh, t3, hub, notices, boardUsage, swamped), notify: notifierOf(root) }));
  } else if (demo) {
    const members = demoMembers(t3Down, notReady, demoPaceMode as PaceMode | undefined ?? "on").filter((m) => only === undefined || m.name === only).map((m) => ({ ...m, src: printing(m.name, m.src) }));
    served = () => members;
  } else {
    // One Sources and one notifier per listed project, kept while its name and path stay; the list is read again at each refresh.
    let cache = new Map<string, Member>();
    let listedNow: readonly Project[] = list;
    servedNow = () => listedNow.filter((p) => only === undefined || p.name === only);
    const repoNames = new Map<string, string>();
    const repoOf = (p: Project): string => {
      const known = repoNames.get(p.path);
      if (known !== undefined) {
        return known;
      }
      const name = titleRepoName(p.path);
      repoNames.set(p.path, name);
      return name;
    };
    // Two listed projects with the same repository name would send pushes that read the same: those name their project instead.
    const withNotify = (p: Project, own: Sources): Sources => {
      const inner = notifierOf(p.path);
      const shared = (repo: string): string => (listedNow.filter((q) => repoOf(q) === repo).length > 1 ? p.name : repo);
      const notify = Object.assign((board: BoardData) => inner({ ...board, repo: shared(board.repo) }), {
        outgoing: (repo: string, at: readonly string[]) => inner.outgoing?.(shared(repo), at),
      });
      return { ...own, notify };
    };
    const membersOf = (projects: readonly Project[], first = false): Member[] => {
      const next = new Map<string, Member>();
      listedNow = projects;
      const members = projects
        .filter((p) => only === undefined || p.name === only)
        .map((p) => {
          const key = `${p.name}\0${p.path}`;
          const member = cache.get(key) ?? { name: p.name, src: ((s: Sources) => (first ? printing(p.name, s) : s))(act(p.name, p.path, withNotify(p, repoSources(p.path, gh, t3, hub, notices, boardUsage, swamped)))) };
          next.set(key, member);
          return member;
        });
      cache = next;
      return members;
    };
    let current = membersOf(list, true);
    let warned = false;
    served = () => {
      try {
        current = membersOf(listed());
        warned = false;
      } catch (error) {
        if (!warned) {
          process.stderr.write(`braid board: the project list can't be read (${error instanceof Error ? error.message : String(error)}); serving the projects as they were\n`);
          warned = true;
        }
      }
      return current;
    };
  }
  // The T3 sign-in (docs/board.md, "T3 sign-in"): the OS store read at the start and at most once a minute; no T3 call on a timer.
  const signin = demo ? demoSignIn() : run.signin !== undefined ? (run.signin ?? undefined) : run.t3 === undefined ? boardSignIn({ store: keyringStore(), settings: () => readSettings(), send: t3Pusher() }) : undefined;
  signedIn = signin;
  const listening = await startBoardWith(served, webDir, REFRESH_MS, undefined, tailnet, fixedPort, READ_TIMEOUT_MS, signin, demo || run.t3 !== undefined ? undefined : traceTicker()).catch((e: unknown) => {
    signin?.close();
    throw e;
  });
  port = Number(new URL(listening.url).port);
  // A board that stops gives its leases up at once, so another board acts from its next refresh.
  const started: Started =
    leases === null
      ? listening
      : (() => {
          const release = (): void => leases.release();
          // On a stop signal the leases go too; the signal is raised again only when no other handler (keepAddress's) does it.
          const onSignal = (signal: NodeJS.Signals): void => {
            detach();
            release();
            if (process.listenerCount(signal) === 0) {
              process.kill(process.pid, signal);
            }
          };
          const detach = (): void => {
            process.off("exit", release);
            for (const s of STOP_SIGNALS) {
              process.off(s, onSignal);
            }
          };
          process.once("exit", release);
          for (const s of STOP_SIGNALS) {
            process.once(s, onSignal);
          }
          return {
            ...listening,
            close: async () => {
              detach();
              release();
              await listening.close();
            },
          };
        })();
  // The token rides in the fragment, which the browser sends neither to a server nor in a Referer.
  const url = `${started.url}#token=${started.token}`;
  // A real run also leaves its address in ~/.braid for a board with no console (D94); the demo writes nothing.
  // A stop signal ends the board once the click it is working on has come to the end of its step.
  const stopped = demo ? started : keepAddress(started, url, undefined, (signal) => void started.settle().finally(() => process.kill(process.pid, signal)));
  if (service) {
    // The exit handler keepAddress set removes the address file. Standard input may have been paused by the wait for
    // Tailscale; this resumes it, and a console already gone still delivers its end then.
    stopWithConsole(() => void started.settle().finally(() => process.exit(0)));
  }
  process.stdout.write(`braid board${demo ? " (demo: sample data; nothing is read or written)" : ""}: ${url}\n`);
  if (several) {
    process.stdout.write(`Projects: ${only ?? names.join(", ")}\n`);
  }
  if (started.tailnet !== undefined && tailnet !== undefined) {
    process.stdout.write(`On Tailscale: ${started.tailnet.url}\nOnly ${tailnet.owner}'s own devices (no tagged nodes) may open it; Open thread there uses the T3 app on the phone.\n`);
  }
  process.stdout.write(demo ? "Notifications: none in the demo\n" : `${notifyLine(readConfig())}\n`);
  process.stdout.write(`${limitsLine(demo ? "demo" : pausing ? "on" : "off")}\n`);
  if (signin !== undefined) {
    await signin.read(true).catch(() => {});
    process.stdout.write(`${statusLine(signin.view(), new Date())}${demo ? " (demo)" : ""}\n`);
  }
  process.stdout.write("Press Ctrl+C to stop.\n");
  if (!args.includes("--no-open")) {
    openBrowser(url);
  }
  // One line per problem, once each project's first snapshot has read them (a project whose read hangs is skipped at the timeout).
  const late = new Promise<null>((done) => setTimeout(() => done(null), READ_TIMEOUT_MS).unref());
  const found = await Promise.all(firsts.map(async (f) => ({ name: f.name, problems: (await Promise.race([f.problems, late])) ?? [] })));
  for (const f of found) {
    for (const p of f.problems) {
      process.stdout.write(`${several ? `${f.name}: ` : ""}${problemLine(p)}\n`);
    }
  }
  if (run.setup !== undefined && !demo) {
    const projects = several ? list.filter((p) => only === undefined || p.name === only).map((p) => ({ name: p.name, root: p.path })) : [{ name: "", root }];
    // The board already serves: a check that fails must not end it.
    try {
      for (const line of await run.setup(projects)) {
        process.stdout.write(`${line}\n`);
      }
    } catch (error) {
      process.stderr.write(`braid board: the setup checks failed (${error instanceof Error ? error.message : String(error)}); braid doctor shows them\n`);
    }
  }
  return stopped;
}

let version: string | undefined;
/** This braid's version, read once. */
function boardVersion(): string {
  version ??= readVersion();
  return version;
}

/** The signals that stop a board from its console or its service manager; the address file goes before the process does. */
const STOP_SIGNALS: readonly NodeJS.Signals[] = process.platform === "win32" ? ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] : ["SIGINT", "SIGTERM", "SIGHUP"];

/**
 * Writes the run's address file (D94) and removes it when the board stops: `close()`, a normal exit, or a stop signal,
 * which is raised again once the file is gone so the process ends as it did before. A process killed outright
 * (TerminateProcess, SIGKILL) leaves the file; `braid board --url` then finds no board answering with its token.
 * A file that can't be written is reported on standard error, and the board runs on without it.
 */
export function keepAddress(started: Started, url: string, home?: string, raise: (signal: NodeJS.Signals) => void = (s) => process.kill(process.pid, s)): Started {
  const port = Number(new URL(started.url).port);
  try {
    writeAddress(port, url, home);
  } catch (error) {
    process.stderr.write(`braid board: the address file can't be written (${error instanceof Error ? error.message : String(error)}); braid board --url won't find this board\n`);
    return started;
  }
  const remove = (): void => removeAddress(port, url, home);
  const detach = (): void => {
    process.off("exit", remove);
    for (const s of STOP_SIGNALS) {
      process.off(s, onSignal);
    }
  };
  function onSignal(signal: NodeJS.Signals): void {
    remove();
    detach();
    raise(signal);
  }
  process.once("exit", remove);
  for (const s of STOP_SIGNALS) {
    process.once(s, onSignal);
  }
  return {
    ...started,
    close: async () => {
      detach();
      remove();
      await started.close();
    },
  };
}

/** `braid board --url [--port <n>]`: the address of each board running for this user, from its address file (D94). */
export async function boardUrl(args: readonly string[], home?: string, probe?: Probe): Promise<{ code: number; stdout: string; stderr: string }> {
  const rest = args.filter((a) => a !== "--url");
  let port: number | undefined;
  if (rest.length > 0) {
    const value = rest[1] ?? "";
    if (rest.length !== 2 || rest[0] !== "--port" || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
      throw new UsageError(`braid board --url takes only --port <n> (a port number from 1 to 65535); got: ${rest.join(" ")}`);
    }
    port = Number(value);
  }
  const live = (await liveAddresses(home, probe)).filter((a) => port === undefined || a.port === port);
  if (live.length === 0) {
    return { code: 1, stdout: "", stderr: `no braid board is running${port === undefined ? "" : ` on port ${port}`} for this user; start one with braid board\n` };
  }
  const slow = live.filter((a) => a.state === "busy").map((a) => `the board on port ${a.port} answers slowly (no answer within ${PROBE_MS / 1000} s)\n`);
  return { code: 0, stdout: live.map((a) => `${a.url}\n`).join(""), stderr: slow.join("") };
}
