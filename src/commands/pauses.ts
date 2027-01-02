// `braid pause <number>` and `braid resume <number>`: the coordinator (or the PM) records that a braid waits for a
// provider's usage window, and clears it. The store is src/braids/pauses.ts; the values come from `braid limits`.
import { finished } from "../braids/brief.js";
import { markNoChange, noteOldCopy } from "../trace/nochange.js";
import { join } from "node:path";
import { loadKnownBraids, loadLiveBraids } from "../braids/branches.js";
import { LimitsError, readLimits, readModelLines, readProvider, t3Home, type ProviderReading } from "../braids/limits.js";
import { limitsHere } from "../braids/machine-limits.js";
import { threadShort } from "../braids/logs.js";
import { fetchProblem } from "../braids/numbers.js";
import { REQUESTS } from "../braids/requests.js";
import { factsIn, goAll, goBraid, holdAll, holdBraid, holdsAt, holdsOf, stillHeld, type HoldInput } from "../braids/holds.js";
import { askWhich, holdProgramme, letOnly, releaseProgramme, switchesOver } from "../board/switch.js";
import { claimOwed, clearPause, HOLDERS, loadPauses, markResumed, PAUSERS, readablePauses, reasonOf, setPause, takeHoldWarnings, type Holder, type Pause, type Pauser } from "../braids/pauses.js";
import { runGh, type GhRunner } from "../board/github.js";
import { lineFirst, sendGo, type GoReply } from "../board/holding.js";
import { ARCHIVED, sendOwed } from "../board/released.js";
import { readInputs, readStartContext } from "../board/inputs.js";
import { deriveBoard } from "../board/model.js";
import { readPlans, readPlansSync } from "../board/plans.js";
import { pauseView, statusLine } from "../board/pause.js";
import { resumePauses, type ResumeItem } from "../board/resume.js";
import { readSignals } from "../board/signals.js";
import { runT3, type T3, type T3Runner } from "../board/t3.js";
import type { SignIn } from "../t3/live.js";
import { defaultSignIn, readSnapshot } from "../t3/read.js";
import { titleRepoName } from "../braids/title.js";
import { heldAsOpen, holdGh, liveDeciding, liveHolding } from "./braids.js";
import { UsageError } from "./usage-error.js";
import { loadBraids } from "../braids/store.js";
import { markDone } from "../braids/sprinters.js";
import { parse, str } from "./args.js";

export interface PauseOptions {
  /** Runs `t3` (the resume sends of `--limit`); the real CLI unless given. */
  readonly t3?: T3Runner;
  /** Runs `gh` (`braid pause --all` reads which braids are Done); the real CLI unless given. */
  readonly gh?: GhRunner;
  /** T3's caches folder; defaults to `$T3CODE_HOME/caches`, else `~/.t3/caches`. */
  readonly caches?: string;
  readonly now?: Date;
  /** Where the machine thresholds are read (`~/.braid` unless given). */
  readonly home?: string;
  /** The sign-in the T3 read tries first (0097/A); absent: the stored one, unless `t3` is given; null: none. */
  readonly signIn?: SignIn | null;
  /** Where the calling thread's id is read; `process.env` unless given. */
  readonly env?: NodeJS.ProcessEnv;
}

/** The thread this command runs in: what it does itself it isn't told again. */
const caller = (options: PauseOptions): string | null => (options.env ?? process.env)["T3CODE_THREAD_ID"] || null;

/** The T3 read of a pause command: over the sign-in first, then the `t3` command line. */
const snapshot = (root: string, options: PauseOptions): Promise<T3> => readSnapshot(root, { ...(options.t3 === undefined ? {} : { run: options.t3 }), signIn: defaultSignIn(options.signIn, options.t3) });

const PAUSE_USAGE = "usage: braid pause <number> --provider <instanceId> --thread <id> [--window <id>] [--until <iso time>] [--task <scheduled task id>] [--by coordinator|pm|board]  (without --until, with --window too, refused unless braid limits says pause)\n   or: braid pause <number> --hold \"<words>\" --thread <id> [--waits-for \"<what>\"] [--by user|pm|coordinator]  (a deliberate hold: no provider, no resume time)\n   or: braid pause --programme <slug> --hold \"<words>\" [--waits-for \"<what>\"] [--thread <id>] [--by pm|user]  (the programme's one hold: the hold: line of its plan on pm/<slug>, over every open braid of it, later ones too)";
const RESUME_USAGE = "usage: braid resume <number> [--limit]  (--limit resumes a limit pause only, never a hold: the board's record is cleared and each paused agent gets its resume text)\n   or: braid resume --limit --all  (every board pause of the repository; a PM-run braid's PM is asked)\n   or: braid resume --programme <slug> [--first <number>]  (ends the programme's hold; a braid's own hold stays)";

/** The braid number of `0061` or `61`, checked against the braids `braid view` finds (this checkout's and those that live only on their branch). */
function braidOf(root: string, raw: string | undefined, usage: string): string {
  const m = raw === undefined ? null : /^(\d{1,4})$/.exec(raw);
  if (m === null) {
    throw new UsageError(`${usage}  (a braid number like 0061, not a strand: a pause holds the whole braid)`);
  }
  const number = (m[1] ?? "").padStart(4, "0");
  if (!loadKnownBraids(root, number).some((b) => b.number === number)) {
    throw new UsageError(`no braid ${number}`);
  }
  return number;
}

function reading(root: string, provider: string, options: PauseOptions, now: Date): ProviderReading {
  try {
    const lines = readModelLines(root).filter((l) => l.instanceId === provider);
    if (lines.length === 0) {
      throw new UsageError(`BRAID.md models names no provider ${provider}`);
    }
    return readProvider(options.caches ?? join(t3Home(), "caches"), provider, lines, limitsHere(root, options.home), now);
  } catch (error) {
    if (error instanceof LimitsError) {
      throw new UsageError(error.message);
    }
    throw error;
  }
}

/**
 * `braid pause`: without `--until`, the window and the resume time come from `braid limits` for the provider, and it is refused
 * unless the verdict is `pause`. `--window` only picks the window (its reset plus the buffer) and lifts no refusal; only
 * `--until` sets the resume time and pauses whatever the verdict. Pausing again with the same values changes nothing; other values replace the record.
 */
export function pauseCommand(root: string, args: readonly string[], options: PauseOptions = {}): string {
  const { positionals, values } = parse("braid pause", args, {
    provider: { type: "string" },
    window: { type: "string" },
    until: { type: "string" },
    task: { type: "string" },
    thread: { type: "string" },
    by: { type: "string" },
    hold: { type: "string" },
    "waits-for": { type: "string" },
    programme: { type: "string" },
  });
  const programme = str(values, "programme");
  if (programme !== undefined) {
    return holdProgrammeCommand(root, programme, positionals, values, options);
  }
  const provider = str(values, "provider");
  const thread = str(values, "thread");
  const hold = str(values, "hold");
  if (hold !== undefined && (provider !== undefined || str(values, "window") !== undefined || str(values, "until") !== undefined || str(values, "task") !== undefined)) {
    throw new UsageError("--hold takes no --provider, --window, --until or --task: a hold has no provider and no resume time");
  }
  if (positionals.length !== 1 || (provider === undefined && hold === undefined) || thread === undefined) {
    throw new UsageError(PAUSE_USAGE);
  }
  if (threadShort(thread) === null) {
    throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${thread}`);
  }
  if (hold === undefined && str(values, "waits-for") !== undefined) {
    throw new UsageError("--waits-for goes with --hold: a limit pause waits for its resume time");
  }
  const by = (str(values, "by") ?? "coordinator") as Pauser;
  if (hold !== undefined ? !(HOLDERS as readonly string[]).includes(by) : !PAUSERS.includes(by)) {
    throw new UsageError(`--by is ${(hold !== undefined ? HOLDERS : PAUSERS).join(", ")}; got: ${by}`);
  }
  const words = hold?.replace(/\s+/g, " ").trim();
  if (words === "") {
    throw new UsageError("--hold needs the words of the hold");
  }
  const until = str(values, "until");
  if (until !== undefined && Number.isNaN(Date.parse(until))) {
    throw new UsageError(`--until needs an ISO time such as 2026-11-21T21:05:00Z; got: ${until}`);
  }
  const braid = braidOf(root, positionals[0], PAUSE_USAGE);
  const now = options.now ?? new Date();
  if (words !== undefined) {
    const { record: held, done } = holdBraid(root, braid, { words, who: by as Holder, waitsFor: waitsForOf(values), thread, at: now });
    const line = statusLine(pauseView(held, now), now);
    return done === "unchanged" ? `${braid} already held, unchanged: ${line}
` : `${braid} ${done === "recorded" ? "held" : "hold updated"}: ${line}
`;
  }
  if (provider === undefined) {
    throw new UsageError(PAUSE_USAGE);
  }
  // A hold outlives a limit: a braid has one record, so a limit pause would replace the hold and its resume would end it.
  // Every hold through the one reader (0086/C): an older plan's own hold refuses it too.
  const held = holdsAt(root, readPlansSync(root), [braid], now).get(braid);
  if (held !== undefined) {
    const words = (held.words ?? "") === "" ? "" : ` (“${held.words ?? ""}”)`;
    throw new UsageError(
      held.via === undefined
        ? `${braid} not paused: it is held${words}, and a hold outlives a limit pause; its agents are already stopped. braid resume ${braid} lifts the hold.`
        : held.via === "all"
          ? `${braid} not paused: Hold all holds it${words}, and a hold outlives a limit pause. braid release --all lifts it.`
          : `${braid} not paused: it is held with its programme pm/${held.programme ?? ""}${words}, and a hold outlives a limit pause. braid release --programme ${held.programme ?? ""} lifts it.`,
    );
  }
  const r = reading(root, provider, options, now);
  const windowId = str(values, "window") ?? r.pauseWindow;
  const window = windowId === null ? undefined : r.windows.find((w) => w.id === windowId);
  if (until === undefined) {
    if (r.verdict !== "pause") {
      throw new UsageError(`${braid} not paused: braid limits says ${r.verdict} for ${provider}${r.reason === null ? "" : ` (${r.reason})`}; give --until <time> to pause anyway`);
    }
    if (window === undefined) {
      throw new UsageError(`${braid} not paused: ${provider} has no window ${windowId ?? ""} (windows: ${r.windows.map((w) => w.id).join(", ")})`);
    }
  }
  const limits = readLimits(root);
  const resumeAt =
    until !== undefined
      ? new Date(until).toISOString()
      : str(values, "window") === undefined
        ? (r.resumeAt ?? "")
        : window?.resetsAt == null
          ? (r.resumeAt ?? "")
          : new Date(Date.parse(window.resetsAt) + limits.buffer * 60_000).toISOString();
  const pause: Pause = {
    braid,
    provider,
    window: window?.id ?? windowId ?? null,
    label: window?.label ?? null,
    usedPercent: window?.usedPercent ?? null,
    resetsAt: window?.resetsAt ?? null,
    resumeAt,
    task: str(values, "task") ?? null,
    thread,
    by,
    at: now.toISOString(),
  };
  const done = setPause(root, pause);
  const line = statusLine(pauseView(pause, now), now);
  return done === "unchanged" ? `${braid} already paused, unchanged: ${line}\n` : `${braid} ${done === "recorded" ? "paused" : "pause updated"}: ${line}\n`;
}

type Values = Parameters<typeof str>[0];

/** `--waits-for`'s text, one line; null when not given. */
function waitsForOf(values: Values): string | null {
  const w = str(values, "waits-for")?.replace(/\s+/g, " ").trim();
  if (w === "") {
    throw new UsageError("--waits-for needs what the hold waits for");
  }
  return w ?? null;
}

/** Which of these braids are done for a hold (`liveHolding`), and which GitHub didn't answer for; briefs that can't be read count as open, so the hold still reaches them. */
function doneOf(root: string, numbers: ReadonlySet<string>, gh: GhRunner): { readonly done: string[]; readonly unanswered: readonly string[] } {
  try {
    const read = liveHolding(root, loadBraids(root).filter((b) => numbers.has(b.number)), gh);
    return { done: read.braids.flatMap((b) => (finished(b.brief.status) ? [b.number] : [])), unanswered: read.unanswered };
  } catch {
    return { done: [], unanswered: [] };
  }
}

/** `braid pause --programme <slug> --hold "<words>"` and `braid hold --programme`: the programme's one hold (0180, src/board/switch.ts). */
function holdProgrammeCommand(root: string, slug: string, positionals: readonly string[], values: Values, options: PauseOptions): string {
  const hold = str(values, "hold")?.replace(/\s+/g, " ").trim();
  if (positionals.length !== 0 || hold === undefined || ["provider", "window", "until", "task"].some((k) => str(values, k) !== undefined)) {
    throw new UsageError(`${PAUSE_USAGE}  (--programme takes --hold and no braid number: it holds the programme, every open braid of it with it)`);
  }
  if (hold === "") {
    throw new UsageError("--hold needs the words of the hold");
  }
  const who = (str(values, "by") ?? "pm") as Holder;
  if (who !== "user" && who !== "pm") {
    throw new UsageError(`--by with --programme is pm or user; got: ${who}`);
  }
  const read = readPlansSync(root).find((p) => p.slug === slug);
  if (read === undefined) {
    throw new UsageError(`no programme ${slug}: no pm/${slug} branch with a plan`);
  }
  if (read.plan === null) {
    throw new UsageError(`programme ${slug}: ${read.error ?? "plan unreadable"}`);
  }
  const thread = str(values, "thread") ?? read.plan.thread ?? "";
  if (thread !== "" && threadShort(thread) === null) {
    throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${thread}`);
  }
  // A sprinter braid is Done as braid reads it (`live`: its merged PR, else the stored status), so a merged one isn't held.
  const tied = new Set((read.sprinters ?? []).map((s) => s.braid));
  const gh = holdGh(options.gh ?? runGh);
  const sprinted = tied.size === 0 ? { done: [], unanswered: [] } : doneOf(root, tied, gh);
  const done = new Set(sprinted.done);
  const [marked] = markDone([read], (n) => done.has(n));
  const h: HoldInput = { words: hold, who, waitsFor: waitsForOf(values), thread, at: options.now ?? new Date() };
  const out = holdProgramme(root, slug, h, { plans: marked === undefined ? [] : [marked], gh });
  const says = `(“${hold}”${h.waitsFor === null ? "" : `; waits for ${h.waitsFor}`})`;
  const over = out.braids.length === 0 ? "no open braid of it now; one added later is held" : `${out.braids.join(", ")}, and every braid added later`;
  const open = heldAsOpen([...new Set([...out.unanswered, ...sprinted.unanswered.filter((b) => out.braids.includes(b))])]);
  const lines = [
    out.done === "unchanged" ? `${slug} already held, unchanged: ${over}` : `${slug} ${out.done === "held" ? "held" : "hold updated"} ${says}: ${over}`,
    ...(out.placed.length === 0 ? [] : [`at the front of its line when their step ends: ${out.placed.join(", ")}`]),
    ...out.own.map((p) => (reasonOf(p) === "hold" ? `${p.braid}: keeps its own hold (“${p.words ?? ""}”)` : `${p.braid}: stays paused for ${p.provider ?? "a limit"}`)),
    ...(open === null ? [] : [open]),
  ];
  return `${lines.join("\n")}\n`;
}

const PAUSE_ALL_USAGE = 'usage: braid pause --all --hold "<words>" [--waits-for "<what>"] [--thread <id>] [--by user|pm|coordinator]  (Hold all in this repository: one switch over every braid that is not Done, later ones too; a braid with a hold of its own, or of its programme, keeps that as well, and Go all leaves it held)';
const ALL_HOLDS_USAGE = "usage: braid resume --all-holds  (Go all: releases only the holds Hold all made, and sends their threads the go text)";

/**
 * Hold all in this repository (0086/F, 0180): one switch over every open braid, as the board reads them (`holdAllView`); a braid with a
 * hold of its own keeps it under it. The running board sends the hold texts and counts the `Held:` replies, as for any hold.
 */
export async function pauseAllCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid pause", args, { all: { type: "boolean" }, hold: { type: "string" }, "waits-for": { type: "string" }, thread: { type: "string" }, by: { type: "string" } });
  const words = str(values, "hold")?.replace(/\s+/g, " ").trim();
  if (positionals.length !== 0 || words === undefined || words === "") {
    throw new UsageError(PAUSE_ALL_USAGE);
  }
  const who = (str(values, "by") ?? "user") as Holder;
  if (!(HOLDERS as readonly string[]).includes(who)) {
    throw new UsageError(`--by is ${HOLDERS.join(", ")}; got: ${who}`);
  }
  const thread = str(values, "thread") ?? "";
  if (thread !== "" && threadShort(thread) === null) {
    throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${thread}`);
  }
  const waitsFor = waitsForOf(values);
  readablePauses(root);
  // Which braids are open is read from their PRs too; a hold neither refuses nor waits long for them (`liveHolding`).
  const known = liveHolding(root, loadKnownBraids(root), holdGh(options.gh ?? runGh));
  const read = await readInputs({
    braids: () => loadLiveBraids(root),
    github: () => known.github,
    t3: () => snapshot(root, options),
    signals: (github) => readSignals(root, github),
    plans: () => readPlans(root),
    start: () => readStartContext(root),
  });
  const view = deriveBoard(titleRepoName(root), read.braids, read.github, read.t3, read.sig, read.start).board.holdAll;
  const kept = (braids: readonly string[]): string => (braids.length === 0 ? "" : `already held, they keep their own hold and Hold all holds them too: ${braids.join(", ")}\n`);
  const at = options.now ?? new Date();
  if (factsIn(root, []).all !== null) {
    return "Hold all is on already; nothing changed (braid release --all releases it)\n";
  }
  // A braid GitHub didn't answer for is held too, whatever its stored status says.
  const unanswered = new Set(known.unanswered);
  const open = [...new Set([...(view?.open ?? []), ...read.braids.map((b) => b.number).filter((n) => unanswered.has(n))])];
  if (open.length === 0) {
    return "Hold all: no open braid to hold; nothing changed\n";
  }
  const out = holdAll(root, open, { words, who, waitsFor, thread, at });
  const held = out.held.length === 0 ? "Hold all: no braid newly held\n" : `Hold all: held ${out.held.join(", ")} (“${words}”${waitsFor === null ? "" : `; waits for ${waitsFor}`})\n`;
  const planned = out.held.filter((b) => read.sig.pauses?.get(b)?.via === "programme");
  const plan = planned.length === 0 ? "" : `held by their programme too: ${planned.join(", ")}: that hold stays after Go all\n`;
  const silent = heldAsOpen([...out.held, ...out.joined].filter((b) => unanswered.has(b)));
  return `${held}${plan}${kept(out.joined)}${silent === null ? "" : `${silent}\n`}a braid added later is held too; the running board tells their threads and counts the Held: replies; braid release --all releases them\n`;
}

/** Go all in this repository (0086/F): clears the holds Hold all made, no other record, and sends the go texts through the seam. */
export async function resumeAllHoldsCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid resume", args, { "all-holds": { type: "boolean" } });
  if (positionals.length !== 0 || values["all-holds"] !== true) {
    throw new UsageError(ALL_HOLDS_USAGE);
  }
  readablePauses(root);
  const claim = claimOwed(root, null);
  try {
    return await goAllClaimed(root, options, claim.done);
  } finally {
    claim.done();
  }
}

async function goAllClaimed(root: string, options: PauseOptions, unclaim: () => void, looked = false): Promise<string> {
  const run = options.t3 ?? runT3;
  // Read before the release: the go texts also reach each braid's coordinator, as T3 names it now.
  const t3 = await snapshot(root, options);
  const now = options.now ?? new Date();
  // Every open braid, and each finished one Hold all holds by a record of its own: its release is said too.
  const recorded = readablePauses(root).filter((p) => p.all !== undefined || p.heldAll !== undefined).map((p) => p.braid);
  const braids = [...new Set([...liveDeciding(root, loadKnownBraids(root), options.gh ?? runGh).filter((b) => !finished(b.brief.status)).map((b) => b.number), ...recorded])];
  // Who is held by it now, with whom the board told: a braid added after it has no record of its own.
  const under = [...holdsAt(root, readPlansSync(root), braids, now).values()].filter((p) => p.via === "all" || p.heldAll !== undefined);
  // The line first, while they are still held (0190/L).
  const placed = under.length === 0 ? [] : lineFirst(root, under.filter((p) => p.via === "all" && switchesOver(root, p.braid, readPlansSync(root), now)?.programme == null).map((p) => p.braid), options.gh);
  if (!goAll(root).on) {
    if (!looked) {
      lookAtOrigin(root);
      return goAllClaimed(root, options, unclaim, true);
    }
    return owedLine(root, "no hold made by Hold all; nothing changed\n", null, options, unclaim);
  }
  const still = stillHeld(root, under, readPlansSync(root), now);
  const gone = under.filter((p) => !still.has(p.braid));
  const planned = under.filter((p) => still.has(p.braid) && p.via === "programme").map((p) => p.braid);
  const stays = under.filter((p) => still.has(p.braid) && p.via !== "programme").map((p) => p.braid);
  const out = await sendGo(run, root, gone, null, t3.status.state === "ok" ? t3 : undefined, null, null, [...planned, ...stays], still, options.gh, false, placed, caller(options));
  const free = out.braids;
  const lines = [
    `released: ${free.length === 0 ? "none" : free.join(", ")}`,
    ...(planned.length === 0 ? [] : [`stays held with its programme, nothing sent: ${planned.join(", ")}`]),
    ...(stays.length === 0 ? [] : [`stays held by its own hold: ${stays.join(", ")}`]),
    `sent the go text to ${out.told.length} thread${out.told.length === 1 ? "" : "s"}`,
    ...(out.text === undefined ? [] : [out.text]),
    ...unreachedLines(out),
    ...gone.flatMap((p) => (p.limit?.provider == null ? [] : [`${p.braid} stays paused for ${p.limit.provider} until its resume`])),
  ];
  return noGo(out, `${lines.join("\n")}\n`);
}

/**
 * A release with nothing left to do sends again only the go texts known not to have arrived (0190/L). Its output is `head`, then who
 * was reached and who was not; refused as `noGo` does when T3 took none of them.
 */
async function owedLine(root: string, head: string, braids: readonly string[] | null, options: PauseOptions, unclaim: () => void): Promise<string> {
  // This command's own claim goes first: the entries are claimed again, one sender at a time.
  unclaim();
  // Refused when GitHub doesn't answer (0097/M): a braid that finished by now is told nothing (0190/N), and no answer can't say it.
  const read = (numbers: readonly string[]) => ({ braids: liveDeciding(root, numbers.flatMap((n) => loadKnownBraids(root, n)), options.gh ?? runGh), prs: new Map() });
  const sent = await sendOwed({ t3: options.t3 ?? runT3 }, root, braids, read, options.now ?? new Date());
  const told = [...sent.told];
  const lines = [
    ...(told.length === 0 ? [] : [`sent the go text to ${told.length} thread${told.length === 1 ? "" : "s"} it had not reached`]),
    ...unreachedLines({ failed: sent.failed, viaCoordinator: [], fyi: null }),
    ...[...sent.fyis].map((handle) => `the board shows it as an FYI (${handle})`),
  ];
  return noGo({ told, failed: sent.failed }, head + lines.map((l) => `${l}\n`).join(""));
}

/**
 * `braid resume <number> --limit` and `braid resume --limit --all` (0074/D): the board's one resume path. One braid: its limit record
 * is resumed directly (each paused agent gets its resume text by code, then the record is cleared; the PM runs this for a braid it
 * runs). `--all`: every board pause of the repository, a PM-run braid by one message to its PM. A send that fails stays pending on
 * the record and the acting board retries it at each refresh. A hold is never touched.
 */
export async function resumeLimitCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid resume", args, { limit: { type: "boolean" }, all: { type: "boolean" } });
  const all = values["all"] === true;
  if (values["limit"] !== true || (all ? positionals.length !== 0 : positionals.length !== 1)) {
    throw new UsageError(RESUME_USAGE);
  }
  const now = options.now ?? new Date();
  const records = readablePauses(root);
  // A hold outlives a limit pause (D90): a braid an older plan file still holds keeps its limit record until the hold goes.
  const planHeld = holdsOf(records, readPlansSync(root), now, factsIn(root, records.map((p) => p.braid)));
  let items: ResumeItem[];
  if (all) {
    items = records.filter((p) => p.by === "board" && reasonOf(p) === "limit" && !planHeld.has(p.braid)).map((pause) => ({ root, pause }));
    if (items.length === 0) {
      return "no board pause to resume\n";
    }
  } else {
    const braid = braidOf(root, positionals[0], RESUME_USAGE);
    const record = records.find((p) => p.braid === braid);
    if (record === undefined) {
      markNoChange();
      return `${braid} was not paused; nothing changed\n`;
    }
    if (reasonOf(record) === "hold") {
      return `${braid} is held, not paused for a limit; --limit leaves the hold (braid resume ${braid} lifts it)\n`;
    }
    const over = planHeld.get(braid);
    if (over !== undefined) {
      return `${braid} is held ${over.via === "programme" ? `with its programme pm/${over.programme ?? ""}` : "by Hold all"}; its limit pause stays until the hold goes\n`;
    }
    items = [{ root, pause: record }];
  }
  // Like Resume now: no new pause of these providers until a reading checked after now.
  markResumed(root, [...new Set(items.flatMap((i) => (i.pause.provider === null ? [] : [i.pause.provider])))], now);
  const out = await resumePauses(items, { t3: options.t3 ?? runT3, now, why: "cli", ...(all ? {} : { direct: true }) });
  const lines: string[] = [];
  for (const c of out.cleared) {
    const p = c.pause;
    const to = out.sent.get(p.braid) ?? [];
    const task = p.task === null ? "" : `; if scheduled task ${p.task} is still set, delete it (delete_scheduled_task) so it doesn't wake ${p.thread} later`;
    lines.push(`${p.braid} resumed: ${to.length === 0 ? "" : `sent the resume text to ${to.join(", ")}; `}cleared ${statusLine(pauseView(p, now), now)}${task}`);
  }
  for (const a of out.asked) {
    lines.push(`${a.pause.braid}: asked ${a.pause.by === "board" ? "the PM" : `the ${a.pause.by} ${a.pause.thread}`} to resume it`);
  }
  for (const n of out.pending) {
    const p = loadPauses(root).pauses.find((x) => x.braid === n.pause.braid) ?? n.pause;
    const agents = (p.targets ?? []).filter((t) => t.kind !== "pm");
    const reached = p.resuming?.direct === true ? ` (${agents.filter((t) => (p.resumed ?? []).includes(t.thread)).length} of ${agents.length} sent)` : "";
    lines.push(`${p.braid}: resume pending: T3 unreachable${reached}${p.resuming?.error == null ? "" : `: ${p.resuming.error}`}. The board retries at each refresh.`);
  }
  const held = all ? [...planHeld.values()].map((p) => `${p.braid}: held, left alone`) : [];
  return `${[...lines, ...held].join("\n")}\n`;
}

/**
 * `braid resume <number>` and `braid release <number> [--only]`: a limit pause is cleared; the braid's own hold is lifted and the go texts
 * the board's Go sends go out (`sendGo`): to the hold's threads, the braid's coordinator and its PM. A braid held only by a switch (its
 * programme's hold, Hold all) is refused with the commands that say what is meant, and nothing changes (0180); `--only` is one of them.
 */
async function releaseBraid(root: string, braid: string, only: boolean, options: PauseOptions): Promise<string> {
  // The running board leaves this braid's go texts to this command (0190/L).
  const claim = claimOwed(root, [braid]);
  try {
    return await releaseClaimed(root, braid, only, options, claim.done);
  } finally {
    claim.done();
  }
}

async function releaseClaimed(root: string, braid: string, only: boolean, options: PauseOptions, unclaim: () => void): Promise<string> {
  readablePauses(root);
  const now = options.now ?? new Date();
  const by = (over: NonNullable<ReturnType<typeof switchesOver>>): string => (over.programme === null ? "Hold all" : `its programme pm/${over.programme.slug}`);
  let gone: Pause;
  let said: string;
  let placed: Parameters<typeof sendGo>[11];
  if (only) {
    const out = letOnly(root, braid, now, options.gh);
    gone = out.gone;
    said = out.over ? "" : `${braid} runs despite the hold: ${[...(out.programme === null ? [] : [`pm/${out.programme}`]), ...(out.all ? ["Hold all"] : [])].join(" and ")} ${out.programme !== null && out.all ? "stay" : "stays"} held, until its next hold\n${out.next}`;
  } else {
    // Whether anything holds it: an outdated local record holds nothing, so clearing it sends no text and moves nothing in the line.
    const hold = holdsAt(root, readPlansSync(root), [braid], now).get(braid);
    const held = hold !== undefined;
    // Freed by this release: its place in the line is written first, while it is still held (0190/L).
    placed = held && switchesOver(root, braid, readPlansSync(root), now) === null ? lineFirst(root, [braid], options.gh) : [];
    if (placed.length === 0 && hold !== undefined && hold.via === undefined && reasonOf(hold) === "hold") {
      // No place to write: its go text is still decided from its PRs, so it is refused before the hold is lifted.
      liveDeciding(root, loadKnownBraids(root, braid), options.gh ?? runGh);
    }
    const cleared = goBraid(root, braid, readPlansSync(root));
    if (cleared !== null && !held) {
      return `${braid} was not held: an old record that held nothing is cleared; nothing was sent\n`;
    }
    const over = switchesOver(root, braid, readPlansSync(root), now);
    if (cleared === null) {
      if (over !== null) {
        throw new UsageError(askWhich(braid, over));
      }
      const limit = clearPause(root, braid);
      if (limit === null) {
        markNoChange();
        return owedLine(root, `${braid} was not paused; nothing changed\n`, [braid], options, unclaim);
      }
      const task = limit.task === null ? "" : `; if scheduled task ${limit.task} is still set, delete it (delete_scheduled_task) so it doesn't wake ${limit.thread} later`;
      return `${braid} resumed: cleared ${statusLine(pauseView(limit, now), now)}${task}\n`;
    }
    gone = cleared;
    said = `${braid} resumed: cleared ${statusLine(pauseView(cleared, now), now)}${over === null ? "" : `; it stays held with ${by(over)}`}\n`;
  }
  // T3 is read only when a hold went: the go texts also reach each braid's coordinator, as T3 names it (its read doesn't look at holds).
  const run = options.t3 ?? runT3;
  const t3 = await snapshot(root, options);
  const sent = await sendGo(run, root, [gone], null, t3.status.state === "ok" ? t3 : undefined, null, null, [], stillHeld(root, [gone], readPlansSync(root), now), options.gh, false, only ? [] : placed, caller(options));
  return noGo(sent, `${said}${sentLines(sent)}`);
}

/** What a go sent: where the braids stand in the line, how many threads were told, who stays held and who couldn't be reached. */
function sentLines(sent: GoReply): string {
  const lines = [
    ...(sent.text === undefined ? [] : [sent.text]),
    `sent the go text to ${sent.told.length} thread${sent.told.length === 1 ? "" : "s"}`,
    ...(sent.stillHeld.length === 0 ? [] : [`still held, nothing sent for: ${sent.stillHeld.join(", ")}`]),
    ...unreachedLines(sent),
  ];
  return `${lines.join("\n")}\n`;
}

/** `braid resume --programme <slug>` and `braid release --programme <slug> [--first <n>]` (0180): ends the programme's hold and sends the go texts. */
async function releaseProgrammeCommand(root: string, slug: string, first: string | undefined, usage: string, options: PauseOptions): Promise<string> {
  const claim = claimOwed(root, null);
  try {
    return await programmeReleased(root, slug, first, usage, options, claim.done);
  } finally {
    claim.done();
  }
}

async function programmeReleased(root: string, slug: string, first: string | undefined, usage: string, options: PauseOptions, unclaim: () => void, looked = false): Promise<string> {
  const front = first === undefined ? undefined : braidOf(root, first, usage);
  readablePauses(root);
  const run = options.t3 ?? runT3;
  // Read before the release: a braid whose agents still run leaves the line and stays Working.
  const t3 = await snapshot(root, options);
  const out = releaseProgramme(root, slug, { t3, first: front, gh: options.gh, now: options.now ?? new Date() });
  if (out === null) {
    if (!looked) {
      lookAtOrigin(root);
      return programmeReleased(root, slug, first, usage, options, unclaim, true);
    }
    if (front !== undefined) {
      throw new UsageError(`${slug} is not held; nothing changed (braid queue ${front} --at 1 puts ${front} first in its line)`);
    }
    markNoChange();
    return owedLine(root, `${slug}: not held; nothing changed\n`, null, options, unclaim);
  }
  const said = `${slug} released${out.gone.length === 0 ? "" : `: ${out.gone.map((p) => p.braid).join(", ")}`}; a braid's own hold stays\n`;
  const sent = await sendGo(run, root, out.gone, slug, t3.status.state === "ok" ? t3 : undefined, null, out.pm, out.stays, new Set(out.stays), options.gh, false, out.line, caller(options));
  return noGo(sent, `${said}${sentLines(sent)}`);
}

/**
 * A release says there is nothing to lift, or refuses for that, only of the holds as origin has them (D0097.4): one fetch of `origin`, where
 * the record and the plans' branches are. When it fails, the command line ends by saying the answer is as of the last fetch.
 */
function lookAtOrigin(root: string): void {
  const problem = fetchProblem(root);
  if (problem !== null) {
    noteOldCopy(REQUESTS.branch, problem.why);
  }
}

/** `lookAtOrigin` where the clone shows nothing for this release of one braid to lift: no hold over it, or with `--only` no switch. */
function lookUnlessHeld(root: string, braid: string, only: boolean, now: Date = new Date()): void {
  const plans = readPlansSync(root);
  if (!holdsAt(root, plans, [braid], now).has(braid) || (only && switchesOver(root, braid, plans, now) === null)) {
    lookAtOrigin(root);
  }
}

/** `braid resume <number>` and `braid resume --programme <slug>`: as `braid release`, and a limit pause too. */
export async function resumeHoldCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid resume", args, { programme: { type: "string" }, first: { type: "string" } });
  const programme = str(values, "programme");
  const first = str(values, "first");
  if (positionals.length !== (programme === undefined ? 1 : 0) || (first !== undefined && programme === undefined)) {
    throw new UsageError(RESUME_USAGE);
  }
  if (programme !== undefined) {
    return releaseProgrammeCommand(root, programme, first, RESUME_USAGE, options);
  }
  const braid = braidOf(root, positionals[0], RESUME_USAGE);
  lookUnlessHeld(root, braid, false, options.now);
  return releaseBraid(root, braid, false, options);
}

/** The failure lines of a go (each thread not told, the coordinator that was told instead) and the board FYI that makes them visible (0156). */
function unreachedLines(reply: Pick<GoReply, "failed" | "viaCoordinator" | "fyi">): string[] {
  const handle = reply.fyi;
  return [
    ...reply.failed.map((f) => `not told: ${f.item} ${f.kind} (${f.thread}): ${f.reason}${reply.viaCoordinator.some((v) => v.thread === f.thread) ? "; its coordinator was told instead" : ""}`),
    ...(handle === null ? [] : [`the board shows it as an FYI (${handle})`]),
  ];
}

/**
 * The command's output; refused (exit 1, the text on standard error) only when no thread got the go. Threads known to be archived are no
 * failure: nobody works there, and whoever goes on with the braid starts anew.
 */
function noGo(reply: { readonly told: readonly unknown[]; readonly failed: readonly { readonly reason: string }[] }, text: string): string {
  if (reply.told.length > 0 || reply.failed.length === 0) {
    return text;
  }
  // ARCHIVED where the board knew it, T3's own sentence where the send found out.
  if (reply.failed.every((f) => f.reason === ARCHIVED || /^Thread \S+ is archived\b/.test(f.reason))) {
    return `${text}Nobody works there any more; a new agent goes on with it.\n`;
  }
  throw new UsageError(`no thread got the go text:\n${text.trimEnd()}`);
}

const HOLD_USAGE = 'usage: braid hold <number> "<words>" [--thread <id>] [--waits-for "<what>"] [--by user|pm|coordinator]  (holds a braid: it stops where it is and goes back there on braid release)\n   or: braid hold --programme <slug> "<words>" [--waits-for "<what>"] [--thread <id>] [--by pm|user]  (the programme\'s one hold, over every open braid of it, later ones too)\n   or: braid hold --all "<words>" [--waits-for "<what>"] [--thread <id>] [--by user|pm|coordinator]  (Hold all in this repository)\n  The words are public (braid-records, pm/<slug>): a local path, this machine\'s user or host name, a Tailscale name or an IP address is refused.';
const RELEASE_USAGE = "usage: braid release <number>  (lifts the braid's hold; a limit pause it covered stays until its resume)\n   or: braid release <number> --only  (its programme, or Hold all, stays held; only this braid runs, until the next hold)\n   or: braid release --programme <slug> [--first <number>]  (ends the programme's hold, with that braid first in its line; a braid's own hold stays)\n   or: braid release --all  (Go all: ends Hold all and leaves every other hold)";

/**
 * `braid hold` (0162/C): the hold named after the state it moves to. The same records and texts as `braid pause --hold`,
 * `braid pause --programme <slug> --hold` and `braid pause --all --hold`, with the words as the last argument.
 */
export async function holdCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid hold", args, { thread: { type: "string" }, by: { type: "string" }, "waits-for": { type: "string" }, programme: { type: "string" }, all: { type: "boolean" } });
  const programme = str(values, "programme");
  const all = values["all"] === true;
  const words = positionals.at(-1);
  if (words === undefined || (programme !== undefined && all) || positionals.length !== (programme !== undefined || all ? 1 : 2)) {
    throw new UsageError(HOLD_USAGE);
  }
  const flags = (["thread", "by", "waits-for"] as const).flatMap((k) => {
    const v = str(values, k);
    return v === undefined ? [] : [`--${k}`, v];
  });
  if (all) {
    return pauseAllCommand(root, ["--all", "--hold", words, ...flags], options);
  }
  if (programme !== undefined) {
    return pauseCommand(root, ["--programme", programme, "--hold", words, ...flags], options);
  }
  // Without --thread it is the caller's own: the thread T3 runs this command in.
  const own = process.env["T3CODE_THREAD_ID"];
  if (str(values, "thread") === undefined && (own === undefined || threadShort(own) === null)) {
    throw new UsageError(HOLD_USAGE);
  }
  return pauseCommand(root, [positionals[0] ?? "", "--hold", words, ...flags, ...(str(values, "thread") === undefined ? ["--thread", own ?? ""] : [])], options);
}

/**
 * `braid release` (0162/C): lifts a hold and sends the go texts, as `braid resume` does for a hold; the braid goes back where it was
 * (Queued, Working or Not started). It never resumes a limit pause: that is `braid resume <n> --limit`, or its own resume time.
 */
export async function releaseCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid release", args, { programme: { type: "string" }, all: { type: "boolean" }, only: { type: "boolean" }, first: { type: "string" } });
  const programme = str(values, "programme");
  const all = values["all"] === true;
  const only = values["only"] === true;
  const first = str(values, "first");
  if ((only && (all || programme !== undefined)) || (first !== undefined && programme === undefined)) {
    throw new UsageError(RELEASE_USAGE);
  }
  if (all) {
    if (positionals.length !== 0 || programme !== undefined) {
      throw new UsageError(RELEASE_USAGE);
    }
    return resumeAllHoldsCommand(root, ["--all-holds"], options);
  }
  if (programme !== undefined) {
    if (positionals.length !== 0) {
      throw new UsageError(RELEASE_USAGE);
    }
    return releaseProgrammeCommand(root, programme, first, RELEASE_USAGE, options);
  }
  if (positionals.length !== 1) {
    throw new UsageError(RELEASE_USAGE);
  }
  const braid = braidOf(root, positionals[0], RELEASE_USAGE);
  lookUnlessHeld(root, braid, only, options.now);
  const record = readablePauses(root).find((p) => p.braid === braid);
  if (record !== undefined && reasonOf(record) === "limit" && !only && switchesOver(root, braid, readPlansSync(root), options.now) === null) {
    markNoChange();
    return `${braid} is paused for a limit, not held; nothing changed (braid resume ${braid} --limit resumes it)\n`;
  }
  return releaseBraid(root, braid, only, options);
}

/** The warnings of this command's hold writes (a record write that stayed on this machine), one line each. */
export const holdWarnings = (): string => takeHoldWarnings().map((w) => `warning: ${w}\n`).join("");
