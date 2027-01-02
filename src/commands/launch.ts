// `braid launch <id> --role worker|review|research`: what a coordinator does before `delegate_task`, in one call: the limits check
// for the role's model, a worker's branch (no worktree), and the `delegate_task` input printed as JSON. With `--child <thread id>` it
// records the child `delegate_task` returned. It prints and launches nothing through T3: it only asks `t3` for its version (0100/D).
import { finished, statusWord } from "../braids/brief.js";
import { loadKnownBraids } from "../braids/branches.js";
import { LimitsError, readModelLines, roleLines, type ModelLine } from "../braids/limits.js";
import { gitSync } from "../braids/gitio.js";
import { liftQueue, loadRecord } from "../braids/requests.js";
import { lineOf, lineRefusal, pmWaitCommand, unqueueOnStart } from "./queue.js";
import { childRole, loadReviews, type ChildRole } from "../braids/reviews.js";
import { planRuns } from "../braids/sprinters.js";
import { readPlansSync } from "../board/plans.js";
import { threadTitle, titleRepoName } from "../braids/title.js";
import { keyOfBranch, runGh, type GhRunner } from "../board/github.js";
import { liveDeciding } from "./braids.js";
import { requireAnswered } from "../board/ghfailure.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { read, type Sources } from "./coordinate.js";
import { view } from "./done.js";
import { itemBranch, parsePrRef, requireItemPr } from "./pr-ref.js";
import { find, parse, str } from "./edit.js";
import { limitsCommand, PAUSE_EXIT } from "./limits.js";
import { itemId, recordChild } from "./requests.js";
import { t3Note, type T3Runner } from "../board/t3.js";
import type { SignIn } from "../t3/live.js";
import { refuseHeld, startBranch, target } from "./start.js";
import { claimPlace, noPlaceWords, projectName, releaseClaim, uncheckedWords, type Ask } from "../pace/gate.js";
import { paceMode } from "../pace/state.js";
import { answeredAt, rankOf, startedBefore, workedLately } from "../pace/taken.js";
import { placeInLine, type BraidRank } from "../pace/order.js";
import type { Turn } from "../pace/state.js";
import { readPace } from "../pace/state.js";
import type { PullRequest } from "../board/github.js";
import type { TakenPlace } from "../pace/places.js";
import type { Braid } from "../braids/store.js";
import { loadLifecycle, withStatuses } from "../braids/lifecycle.js";
import { logTimes } from "../braids/stale.js";
import { programmeOf, recordThread } from "../trace/record.js";
import { traceRole, type ThreadRow } from "../trace/threads.js";

const USAGE = "usage: braid launch <id> --role worker|review|research|sprinter [--thread <coordinator thread id>] [--over-places] [--pr <n>|<PR url>] [--focus <text>] [--question <text>] [--decision <text>] [--time-box <text>] | braid launch <id> --role sprinter --thread <PM thread id> [--child <thread id>] | braid launch <id> --role <role> --child <thread id>";

/** The role's key in BRAID.md `models`, its `delegate_task` role, isolation, title role and skill. */
const ROLES = {
  worker: { models: "worker", task: "implementation", isolation: "worktree", title: "worker", skill: "braid-worker" },
  review: { models: "reviewer", task: "review", isolation: "worktree", title: "review", skill: "braid-reviewer" },
  research: { models: "researcher", task: "research", isolation: "shared", title: "research", skill: "braid-researcher" },
  // A fast-lane sprinter: a subagent of the PM on the coordinator's model (`models.sprinter` when BRAID.md has one), holding no branch (its worker does).
  sprinter: { models: "coordinator", task: "implementation", isolation: "shared", title: "sprinter", skill: "braid" },
} as const;

/** The most fast-lane fixes in flight under one PM thread. */
export const FAST_LANE_CAP = 3;
/** The sprinter reads the braid skill's fast-lane reference by skill, not by a repository path that other projects lack. */
const FAST_REFERENCE = "the braid skill's fast-lane reference (references/fast-lane.md in the braid skill folder)";

/** A worker's launch with no free place (0135/J). */
export const NO_PLACE_EXIT = 4;

export interface LaunchOptions {
  /** The provider caches folder, as `braid limits` reads it. */
  readonly caches?: string;
  readonly now?: () => Date;
  readonly src?: Sources;
  readonly gh?: GhRunner;
  readonly t3?: T3Runner;
  /** The stored T3 sign-in for `--child`; unset: the stored one with the real `t3`, none with a test's runner. */
  readonly signIn?: SignIn | null;
  /** Where `trace.json` is read (default `~/.braid`). */
  readonly traceHome?: string;
  /** Where the machine thresholds are read (default `~/.braid`). */
  readonly home?: string;
  /** `braid request-place`: the braid's owner builds it itself, so the limits and the place are those of its own model (`models.coordinator`), not a worker's. */
  readonly owner?: boolean;
  /** `braid request-review`: the folder where the reviewer puts what it makes, as a line of its task. */
  readonly scratch?: string;
  /** `braid request-review`: the commit it just pushed. GitHub may still name the one before it. */
  readonly head?: string;
  /** Why nothing may start here (`braid doctor`'s quick checks); none when absent. */
  readonly preflight?: (root: string) => Promise<readonly string[]>;
}

export interface LaunchResult {
  readonly stdout: string;
  readonly stderr: string;
  readonly code: number;
}

export async function launchCommand(root: string, args: readonly string[], opts: LaunchOptions = {}): Promise<LaunchResult> {
  const { positionals, values } = parse("braid launch", args, {
    role: { type: "string" },
    thread: { type: "string" },
    pr: { type: "string" },
    focus: { type: "string" },
    question: { type: "string" },
    decision: { type: "string" },
    "time-box": { type: "string" },
    child: { type: "string" },
    "over-places": { type: "boolean" },
  });
  // BRAID.md calls the role `reviewer`, so both names are taken (0214).
  const role = str(values, "role") === "reviewer" ? "review" : str(values, "role");
  if (role !== undefined && !Object.hasOwn(ROLES, role)) {
    throw new UsageError(`unknown role ${role}: worker, review, research or sprinter\n${USAGE}`);
  }
  if (positionals.length !== 1 || role === undefined) {
    throw new UsageError(USAGE);
  }
  const over = values["over-places"] === true;
  if (over && role !== "worker") {
    throw new UsageError(`--over-places goes with --role worker: no other role waits for a place\n${USAGE}`);
  }
  const r = ROLES[role as ChildRole];
  const child = str(values, "child");
  if (child !== undefined) {
    const pmThread = role === "sprinter" ? str(values, "thread") : undefined;
    if (role === "sprinter" && (pmThread === undefined || pmThread === "")) {
      throw new UsageError("braid launch --role sprinter --child needs --thread <the PM's thread id> (the cap counts by it); nothing was recorded");
    }
    const childId = itemId(root, positionals[0], "braid launch");
    const stdout = await recordChild(root, childId, child, role as ChildRole, false, { ...(opts.now === undefined ? {} : { now: opts.now }), ...(opts.t3 === undefined ? {} : { t3: opts.t3 }), ...(opts.signIn === undefined ? {} : { signIn: opts.signIn }), ...(pmThread === undefined ? {} : { pmThread }) });
    recordThread(() => launchedRow(root, childId, child, role as ChildRole, (opts.now ?? (() => new Date()))()), opts.traceHome);
    return { stdout, stderr: "", code: 0 };
  }

  const id = normaliseId(positionals[0] ?? "");
  const [number = "", letter = null] = id.split("/");
  const item = find(loadKnownBraids(root, number), id, "braid launch").item;
  const label = (key: string) => item.brief.labels.find((l) => l.startsWith(`${key}:`))?.slice(key.length + 1) ?? null;

  // The fast lane: a story braid labelled `sprinter`, tier S, launched under a PM's thread, at most three in flight under it.
  let warning = "";
  if (role === "sprinter") {
    fastLaneCheck(root, id, item.brief.labels, item.brief.title, str(values, "thread"), opts.gh ?? runGh);
    checkedOutCheck(root, id);
    warning = programmeWarning(root, str(values, "thread") ?? "");
  }
  // A worker's read of the project, made once. When each Done item was done is a history walk that nothing here shows (0152/F).
  let project: Awaited<ReturnType<typeof read>> | undefined;
  const readProject = async () => (project ??= await read(root, number, "launch", { ...(opts.src ?? {}), noDoneDates: true, braidOf: number }));
  /** Whether the item goes on without a free place: it had a worker or its PR, and was worked on in the last 24 hours. */
  const goesOn = (w: Awaited<ReturnType<typeof read>>, now: Date): boolean => {
    const records = loadReviews(root);
    const card = (w.card.strands.length > 0 ? w.card.strands : [w.card]).find((c) => c.id === id);
    const life = loadLifecycle(root);
    // As the take and the board see it (`goingOn`), and an open PR says the same.
    const had = card?.pr?.state === "open" || startedBefore(id, { records, life });
    const runs = records.filter((x) => x.id === id && ["worker", "review"].includes(childRole(x))).flatMap((x) => w.t3.lastRuns?.get(x.thread) ?? []);
    // An item not worked on in the last 24 hours holds no place, so it waits like a new one (0135/L). An answer is work (0135/M).
    return had && (card?.running === true || workedLately(w.braid, id, { records, life, answers: answeredAt(loadRecord(root).requests, now.getTime()), now: now.getTime(), logged: (item) => logTimes(root, item) }, runs));
  };
  /** A relaunch that leaves its braid where it stands in the line. */
  let fromLine = false;
  // A started braid standing in its programme's line starts no new worker until the PM's continue takes it out (0171, decision 4).
  // With the pace on, an item that goes on is relaunched all the same: finishing never waits, and only a strand to start waits (0135/P).
  if (role === "worker") {
    // A held braid is refused as held, naming the hold, before the line's own refusal, which would not say why (0187/C, ro45).
    refuseHeld(root, number);
    const refusal = lineRefusal(root, number, opts.gh ?? runGh);
    if (refusal !== null) {
      fromLine = paceMode(opts.home) === "on" && goesOn(await readProject(), (opts.now ?? (() => new Date()))());
      if (!fromLine) {
        throw new UsageError(refusal);
      }
    }
  }
  const refused = (await opts.preflight?.(root)) ?? [];
  if (refused.length > 0) {
    throw new UsageError(`braid launch: ${refused.join("; ")}; nothing was started (braid doctor checks the rest)`);
  }
  const modelsKey = role === "sprinter" && readModelLines(root).some((l) => l.role === "sprinter" || l.role.startsWith("sprinter.")) ? "sprinter" : opts.owner === true && role === "worker" ? "coordinator" : r.models;

  // 1. The limits check for the role's model.
  const checked = limitsCommand(root, ["--role", modelsKey, ...(label("tier") === null ? [] : ["--tier", label("tier") ?? ""]), ...(label("kind") === null ? [] : ["--kind", label("kind") ?? ""])], { ...(opts.caches === undefined ? {} : { caches: opts.caches }), ...(opts.now === undefined ? {} : { now: opts.now() }), ...(opts.home === undefined ? {} : { home: opts.home }) });
  if (checked.code === PAUSE_EXIT) {
    return { stdout: "", stderr: `${checked.stdout}nothing was started: the provider is paused\n`, code: PAUSE_EXIT };
  }
  let line: ModelLine[];
  try {
    line = roleLines(readModelLines(root), modelsKey, label("tier"), label("kind"));
  } catch (error) {
    throw error instanceof LimitsError ? new UsageError(error.message) : error;
  }
  if (line.length !== 1 || line[0]?.model == null) {
    throw new UsageError(`BRAID.md models.${modelsKey} gives ${line.length} lines for ${id}; give the item a tier:<S|M|L> or kind:<kind> label (or one plain model line)`);
  }
  const model = line[0];
  const thread = str(values, "thread") ?? null;
  const need = (what: string, v: string | undefined): string => {
    if (v === undefined || v === "") {
      throw new UsageError(`braid launch --role ${role} needs ${what}; nothing was started`);
    }
    return v;
  };

  // 2. The worker's branch; the reviewer's PR; the researcher's question. Anything missing fails before a branch is made.
  let task: string;
  if (role === "worker") {
    const w = await readProject();
    requireAnswered(w.github);
    const t = target(w, letter);
    // The place comes before the branch, so a refusal leaves nothing behind. An item that isn't ready gets `startBranch`'s own words.
    const own = w.refs.some((x) => x.number === number && x.letter === letter);
    const gate = { now: (opts.now ?? (() => new Date()))(), ...(opts.home === undefined ? {} : { home: opts.home }) };
    const cards = w.card.strands.length > 0 ? w.card.strands : [w.card];
    const ask: Ask = {
      provider: model.instanceId,
      project: projectName(root, opts.home),
      item: id,
      programme: programmeOf(root, number),
      started: (statusWord(w.card.status) ?? w.card.status) === "Working" || w.card.done > 0,
      finished: new Set(cards.filter((c) => c.lane === "Done").map((c) => c.id)),
      unstarted: new Set(cards.filter((c) => c.lane !== "Done" && (statusWord(c.status) ?? c.status) !== "Working").map((c) => c.id)),
    };
    let released: readonly TakenPlace[] | undefined;
    let turn: Turn | undefined;
    if (own || t.why === null) {
      const again = goesOn(w, gate.now);
      const place = claimPlace(fromLine ? { ...ask, fromLine } : ask, over ? "over-places" : again ? "relaunch" : null, gate);
      if (place.kind === "none" && !over && !again) {
        const sent = place.sentBack === true;
        const said = sent ? `${number} goes back to the queue: more braids are at work on ${ask.provider} than it has places (${place.places}), and it is among the lowest` : noPlaceWords(ask, place);
        return { stdout: "", stderr: `${warning}${said}. Nothing launched.\n${backInLine(root, number, opts, sent ? sentBackPlace(root, number, w.github.prs, opts.home) : undefined)}`, code: NO_PLACE_EXIT };
      }
      if (place.kind === "has" || place.kind === "free" || place.kind === "none") {
        ({ released, turn } = place);
      }
      // A marked braid's relaunch, fix or review goes ahead without a word: it goes back at its next step.
      warning += place.kind === "unknown" ? uncheckedWords(ask.provider, place.why) : place.kind === "none" && (place.sentBack !== true || over) ? `${noPlaceWords(ask, place)}; launched all the same (${over ? "--over-places" : "it had its place before"})\n` : "";
    }
    let b;
    try {
      b = startBranch(root, w, t, id, letter, false, thread);
    } catch (error) {
      releaseClaim(ask, gate, released, turn);
      throw error;
    }
    warning += t3Note(w.t3);
    const sha = b.commit.slice(0, 8);
    task = [
      `You are the braid worker for ${id}. Use the ${r.skill} skill (sibling folder of the braid skill).`,
      `Brief: \`braid view ${id}\`. Branch: ${b.branch} at ${sha}. Open the PR into ${b.base}.`,
      `Switch T3's checkout to the branch: \`git fetch\`, \`git switch ${b.branch}\`.`,
      "Your thread id: `parentThreadId` from `orchestrator_capabilities`. Your final message is your report: send nothing with `t3_thread_send`.",
      "End your run with `PR <url>, head <sha>, checks <state>`.",
    ].join("\n");
  } else if (role === "review") {
    const raw = need("--pr <n>", str(values, "pr"));
    const ref = parsePrRef(raw);
    if (ref === null) {
      throw new UsageError(`--pr needs a PR number or a PR URL (https://github.com/<owner>/<repo>/pull/<n>); got: ${raw}`);
    }
    const pr = view(opts.gh ?? runGh, root, ref.number, ref.repo);
    const note = requireItemPr(ref, pr, id, itemBranch(root, id, "launch"), root);
    warning += note === null ? "" : `${note}\n`;
    task = [
      `You are the braid reviewer for ${id}. Use the ${r.skill} skill (sibling folder of the braid skill).`,
      `PR: ${pr.url}, head ${(opts.head ?? pr.headRefOid).slice(0, 8)}.${str(values, "focus") === undefined ? "" : ` Focus: ${str(values, "focus")}.`}`,
      ...(opts.scratch === undefined ? [] : [opts.scratch]),
    ].join("\n");
    // A branch that reads as the item's (`braid/<number>-<other slug>`) is its own PR to `accept`, so it is reviewed in full.
    if (note !== null && keyOfBranch(pr.headRefName) !== id) {
      task += `\nThis is an extra PR of ${id}, not the item's own: Completion boxes this PR doesn't claim and that are unfinished aren't blocking.`;
    }
  } else if (role === "sprinter") {
    task = [
      `You are the sprinter for ${id}, a fast-lane fix. Use the ${r.skill} skill and ${FAST_REFERENCE}.`,
      `Brief: \`braid view ${id}\`. The PM's thread: ${thread ?? ""}. Launch the worker and the reviewer with \`braid launch\`, wait for CI, and report ready to merge to the PM; the merge stays the user's.`,
    ].join("\n");
  } else {
    task = [
      `You are a braid researcher for ${id}. Use the ${r.skill} skill (sibling folder of the braid skill).`,
      `Question: ${need("--question <text>", str(values, "question"))}. Decision it feeds: ${str(values, "decision") ?? `the plan of ${id}`}. Time box: ${str(values, "time-box") ?? "20 minutes"}. Source ids start at S1.`,
    ].join("\n");
  }

  // An item that measures or compares (its own `experiment` label, or a strand's braid's) has its worker and reviewer load braid-experimenter too.
  const braidLabels = loadKnownBraids(root, number).find((b) => b.number === number)?.brief.labels ?? [];
  if (role !== "research" && [...item.brief.labels, ...braidLabels].includes("experiment")) {
    task += "\nAlso use the braid-experimenter skill (sibling folder): this item measures or compares.";
  }

  const input = {
    role: r.task,
    isolation: r.isolation,
    mode: "async",
    title: threadTitle(titleRepoName(root), id, r.title, item.brief.title),
    target: { providerInstanceId: model.instanceId, model: model.model, options: model.options },
    task,
  };
  // The go has come (0145): the braid's open queue is lifted where the launch happens, so nobody has a step to forget.
  // A start of a braid still in its programme's line takes it out (0162/B, decision 17): a worker's or sprinter's launch; a reviewer's or
  // researcher's leaves the line alone, so the current step's review runs while the braid keeps its place (0171, decision 4).
  const unqueued = !fromLine && (role === "worker" || role === "sprinter") ? unqueueOnStart(root, number) : "";
  return { stdout: `${JSON.stringify(input, null, 2)}\n`, stderr: `${warning}${fromLine ? "" : liftOnLaunch(root, number, role, id, opts.now)}${unqueued}`, code: 0 };
}

/** Puts a braid refused for want of a place in its programme's line, as `braid wait --for pm` does; what it says of that. */
function backInLine(root: string, number: string, opts: LaunchOptions, at?: number): string {
  try {
    if (lineOf(root, number) === null) {
      pmWaitCommand(root, [number, "a free place", "--for", "pm", ...(at === undefined ? [] : ["--at", String(at)])], { ...(opts.now === undefined ? {} : { now: opts.now }), ...(opts.gh === undefined ? {} : { gh: opts.gh }) });
    }
    return `${number} waits in its programme's line; its PM is told when a place is free.\n`;
  } catch (error) {
    return `${number} is in no line, so nobody is told when a place is free: launch it again later, or with --over-places when the user asked for it by name (${error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error)}).\n`;
  }
}

/**
 * Where a braid sent back stands in its programme's line (0135/K): behind the started braids there that the setting puts higher.
 * Undefined, the end of the line, when the braid is in no running programme or a file can't be read.
 */
function sentBackPlace(root: string, number: string, prs: ReadonlyMap<string, PullRequest>, home: string | undefined): number | undefined {
  try {
    const plan = readPlansSync(root).map((p) => p.plan).find((p) => planRuns(p) && p.rows.some((r) => r.braid === number));
    const rule = readPace(home).settings.goesBack;
    const life = loadLifecycle(root);
    const records = loadReviews(root);
    const braids = new Map(loadKnownBraids(root).map((b) => [b.number, withStatuses(b, life, prs)]));
    const rank = (b: Braid): BraidRank => rankOf("", b, null, records, life);
    const started = (b: Braid): boolean => (statusWord(b.brief.status) ?? b.brief.status) === "Working" || b.strands.some((s) => (statusWord(s.brief.status) ?? s.brief.status) === "Done");
    const self = braids.get(number);
    if (plan === undefined || plan === null || self === undefined) {
      return undefined;
    }
    const line = plan.queue.map((e) => {
      const b = e.braid === null ? undefined : braids.get(e.braid);
      return b !== undefined && started(b) ? rank(b) : null;
    });
    return placeInLine(line, rank(self), rule);
  } catch {
    return undefined;
  }
}

/** Lifts braid `number`'s open queue for a launch; what it lifted, or why it couldn't, as a line for standard error. */
function liftOnLaunch(root: string, number: string, role: string, id: string, now: (() => Date) | undefined): string {
  try {
    const out = liftQueue(root, number, "coordinator", `launched ${role} ${id}`, (now ?? (() => new Date()))());
    return `${out.lifted.length === 0 ? "" : `lifted the queue of ${number}: ${out.lifted.join(", ")}\n`}${out.warning === null ? "" : `warning: ${out.warning}\n`}`;
  } catch (error) {
    return `warning: the wait of ${number} for the PM's go couldn't be lifted (${error instanceof Error ? error.message : String(error)}); run braid wait ${number} --lift\n`;
  }
}

/**
 * A sprinter's worker switches T3's checkout to the story's branch, which git refuses while another worktree has it checked out
 * (idea 2026-12-06-fn1w): the launch is refused first, naming the folder.
 */
function checkedOutCheck(root: string, id: string): void {
  const r = gitSync(root, ["worktree", "list", "--porcelain"]);
  if (r.status !== 0) {
    return;
  }
  const story = new RegExp(`^braid/${id}-[^/]+$`);
  for (const block of r.stdout.split(/\r?\n\r?\n/)) {
    const folder = /^worktree (.*)$/m.exec(block)?.[1]?.trim();
    const branch = /^branch refs\/heads\/(.*)$/m.exec(block)?.[1]?.trim();
    if (folder !== undefined && branch !== undefined && story.test(branch)) {
      throw new UsageError(
        `braid launch --role sprinter: ${branch} is checked out in ${folder}, so the sprinter's worker can't switch to it; push it and free it first (git worktree remove "${folder}", or git -C "${folder}" switch --detach); nothing was started`,
      );
    }
  }
}

/** The warning when no running programme's plan names the PM thread: the board then ties the sprinter to no programme (0134). */
function programmeWarning(root: string, thread: string): string {
  const named = readPlansSync(root).some((p) => planRuns(p.plan) && p.plan.thread === thread);
  return named ? "" : `warning: no running programme has the PM thread ${thread} in its plan, so the board ties this sprinter to none\n`;
}

/** The fast lane's refusals: the item is a tier S `sprinter` story, `--thread` (the PM's) is given, and fewer than three fast-lane fixes are in flight under that PM. */
function fastLaneCheck(root: string, id: string, labels: readonly string[], title: string, thread: string | undefined, gh: GhRunner): void {
  const has = (l: string) => labels.includes(l);
  if (id.includes("/") || !has("kind:story") || !has("tier:S") || !has("sprinter")) {
    throw new UsageError(`braid launch --role sprinter: ${id} (${title}) is no sprinter item: it must be a story braid labelled kind:story, tier:S and sprinter (not fast, the label is renamed); nothing was started`);
  }
  if (thread === undefined || thread === "") {
    throw new UsageError(`braid launch --role sprinter needs --thread <the PM's thread id>; nothing was started`);
  }
  const fixes = [
    ...new Set(
      loadReviews(root)
        .filter((r) => childRole(r) === "sprinter" && r.pm === thread && r.id !== id)
        .map((r) => r.id),
    ),
  ];
  // Done as every reader sees it: the record, the merged PR and the stored status (`live`), not the stored status alone. Only the fixes are read.
  const braids = liveDeciding(root, loadKnownBraids(root).filter((b) => fixes.includes(b.number)), gh);
  const inFlight = [
    ...fixes,
  ].filter((fixId) => {
    // A dropped fix frees its slot like a merged one (0162/A): `finished`.
    const b = braids.find((x) => x.number === fixId);
    return b === undefined || !finished(b.brief.status);
  });
  if (inFlight.length >= FAST_LANE_CAP) {
    throw new UsageError(`braid launch --role sprinter: ${FAST_LANE_CAP} fast-lane fixes are already in flight under this PM (${inFlight.join(", ")}); finish one (merged, or Done) before starting ${id}; nothing was started`);
  }
}

/** The trace row of a launched child (0132/A): its item, role, and the provider, model and settings BRAID.md gives that role for the item's tier and kind. */
function launchedRow(root: string, id: string, thread: string, role: ChildRole, at: Date): ThreadRow {
  const [number = "", letter = null] = id.split("/");
  const item = find(loadKnownBraids(root, number), id, "braid launch").item;
  const label = (key: string) => item.brief.labels.find((l) => l.startsWith(`${key}:`))?.slice(key.length + 1) ?? null;
  const r = ROLES[role];
  let model: ModelLine | null = null;
  try {
    const lines = readModelLines(root);
    const key = role === "sprinter" && lines.some((l) => l.role === "sprinter" || l.role.startsWith("sprinter.")) ? "sprinter" : r.models;
    const found = roleLines(lines, key, label("tier"), label("kind"));
    model = found.length === 1 ? (found[0] ?? null) : null;
  } catch {
    model = null;
  }
  const repo = titleRepoName(root);
  return {
    thread,
    project: repo,
    programme: programmeOf(root, number),
    braid: number,
    strand: letter,
    role: traceRole(r.title),
    provider: model?.instanceId ?? null,
    model: model?.model ?? null,
    settings: model === null ? null : JSON.stringify(model.options),
    title: threadTitle(repo, id, r.title, item.brief.title),
    tied: "launch",
    at: at.getTime(),
  };
}
