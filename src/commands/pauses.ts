// `braid pause <number>` and `braid resume <number>`: the coordinator (or the PM) records that a braid waits for a
// provider's usage window, and clears it. The store is src/braids/pauses.ts; the values come from `braid limits`.
import { finished } from "../braids/brief.js";
import { markNoChange } from "../trace/nochange.js";
import { join } from "node:path";
import { loadKnownBraids, loadLiveBraids } from "../braids/branches.js";
import { LimitsError, readLimits, readModelLines, readProvider, t3Home, type ProviderReading } from "../braids/limits.js";
import { threadShort } from "../braids/logs.js";
import { goAll, goBraid, goProgramme, holdAll, holdBraid, holdProgramme, holdsAt, openBraids, planHeldOf, planHoldReads, planSaysHeld, releasedIn, type HoldInput } from "../braids/holds.js";
import { clearPause, HOLDERS, loadPauses, markResumed, PAUSERS, readablePauses, reasonOf, setPause, takeHoldWarnings, type Holder, type Pause, type Pauser } from "../braids/pauses.js";
import { readGithub, runGh, type GhRunner } from "../board/github.js";
import { sendGo, type GoReply } from "../board/holding.js";
import { readInputs, readStartContext } from "../board/inputs.js";
import { deriveBoard } from "../board/model.js";
import { readPlans, readPlansSync } from "../board/plans.js";
import { pauseView, statusLine } from "../board/pause.js";
import { resumePauses, type ResumeItem } from "../board/resume.js";
import { readSignals } from "../board/signals.js";
import { readT3, runT3, type T3Runner } from "../board/t3.js";
import { titleRepoName } from "../braids/title.js";
import { live } from "./braids.js";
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
}

const PAUSE_USAGE = "usage: braid pause <number> --provider <instanceId> --thread <id> [--window <id>] [--until <iso time>] [--task <scheduled task id>] [--by coordinator|pm|board]  (without --until, with --window too, refused unless braid limits says pause)\n   or: braid pause <number> --hold \"<words>\" --thread <id> [--waits-for \"<what>\"] [--by user|pm|coordinator]  (a deliberate hold: no provider, no resume time)\n   or: braid pause --programme <slug> --hold \"<words>\" [--waits-for \"<what>\"] [--thread <id>] [--by pm|user]  (one hold per open braid of the programme; --thread defaults to the plan's PM thread)";
const RESUME_USAGE = "usage: braid resume <number> [--limit]  (--limit resumes a limit pause only, never a hold: the board's record is cleared and each paused agent gets its resume text)\n   or: braid resume --limit --all  (every board pause of the repository; a PM-run braid's PM is asked)\n   or: braid resume --programme <slug>  (clears the holds made for the programme; a braid's own hold stays)";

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
    return readProvider(options.caches ?? join(t3Home(), "caches"), provider, lines, readLimits(root), now);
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
  const held = holdsAt(root, readPlansSync(root), now).get(braid);
  if (held !== undefined) {
    const recorded = loadPauses(root).pauses.some((p) => p.braid === braid && reasonOf(p) === "hold");
    const words = (held.words ?? "") === "" ? "" : ` (“${held.words ?? ""}”)`;
    throw new UsageError(
      recorded
        ? `${braid} not paused: it is held${words}, and a hold outlives a limit pause; its agents are already stopped. braid resume ${braid} lifts the hold.`
        : `${braid} not paused: the plan of pm/${held.programme ?? ""} holds it${words}, and a hold outlives a limit pause. The PM lifts it (braid resume --programme ${held.programme ?? ""}).`,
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

/** `braid pause --programme <slug> --hold "<words>"`: one hold per open braid of the programme's plan, tagged with it. */
/** Which of these braids read Done (`live`); briefs that can't be read count as open, so the hold still reaches them. */
function doneOf(root: string, numbers: ReadonlySet<string>, gh: GhRunner): string[] {
  try {
    return live(root, loadBraids(root).filter((b) => numbers.has(b.number)), gh).flatMap((b) => (finished(b.brief.status) ? [b.number] : []));
  } catch {
    return [];
  }
}

function holdProgrammeCommand(root: string, slug: string, positionals: readonly string[], values: Values, options: PauseOptions): string {
  const hold = str(values, "hold")?.replace(/\s+/g, " ").trim();
  if (positionals.length !== 0 || hold === undefined || ["provider", "window", "until", "task"].some((k) => str(values, k) !== undefined)) {
    throw new UsageError(`${PAUSE_USAGE}  (--programme takes --hold and no braid number: it holds every open braid of the programme)`);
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
  const thread = str(values, "thread") ?? read.plan.thread ?? undefined;
  if (thread === undefined) {
    throw new UsageError(`--thread is needed: the plan of ${slug} names no PM thread`);
  }
  if (threadShort(thread) === null) {
    throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${thread}`);
  }
  // A sprinter braid is Done as braid reads it (`live`: its merged PR, else the stored status), so a merged one isn't held.
  const tied = new Set((read.sprinters ?? []).map((s) => s.braid));
  const done = new Set(tied.size === 0 ? [] : doneOf(root, tied, options.gh ?? runGh));
  const [marked] = markDone([read], (n) => done.has(n));
  const braids = openBraids(read.plan, marked?.sprinters);
  if (braids.length === 0) {
    return `${slug}: no open braid to hold; nothing changed\n`;
  }
  const h: HoldInput = { words: hold, who, waitsFor: waitsForOf(values), thread, at: options.now ?? new Date() };
  const out = holdProgramme(root, slug, braids, h);
  const lines = [
    ...(out.held.length === 0 ? [] : [`${slug} held: ${out.held.join(", ")} (“${hold}”${h.waitsFor === null ? "" : `; waits for ${h.waitsFor}`})`]),
    ...(out.unchanged.length === 0 ? [] : [`${out.unchanged.join(", ")} already held for ${slug}, unchanged`]),
    ...out.kept.map((p) => `${p.braid}: keeps its own hold (“${p.words ?? ""}”)`),
  ];
  return `${lines.join("\n")}\n`;
}

const PAUSE_ALL_USAGE = 'usage: braid pause --all --hold "<words>" [--waits-for "<what>"] [--thread <id>] [--by user|pm|coordinator]  (Hold all in this repository: one hold per braid that is not Done and has a started item or a running thread; a braid with a recorded hold of its own keeps it and gets Hold all as its second holder (its threads already told get no new text); a braid held only by a plan has its threads told too, but the plan\'s hold stays and Go all doesn\'t release it)';
const ALL_HOLDS_USAGE = "usage: braid resume --all-holds  (Go all: releases only the holds Hold all made, and sends their threads the go text)";

/**
 * Hold all in this repository (0086/F): records one hold per braid the board would hold (`holdAllView`: the board's own read), marked
 * so Go all can release them; a braid with a hold of its own keeps it and gets Hold all as its second holder. The running board sends the hold texts and counts the `Held:` replies, as for any hold.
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
  const read = await readInputs({
    braids: () => loadLiveBraids(root),
    github: () => readGithub(root, options.gh ?? runGh, 0),
    t3: () => readT3(root, { run: options.t3 ?? runT3 }),
    signals: (github) => readSignals(root, github),
    plans: () => readPlans(root),
    start: () => readStartContext(root),
  });
  const view = deriveBoard(titleRepoName(root), read.braids, read.github, read.t3, read.sig, read.start).board.holdAll;
  const blind = read.t3.status.state === "ok" ? "" : `warning: T3 isn't read (${read.t3.status.reason}): a braid with a running thread and no started item is not held\n`;
  const kept = (braids: readonly string[]): string => (braids.length === 0 ? "" : `already held, they keep their own hold and Hold all holds them too: ${braids.join(", ")}\n`);
  const out = view === undefined ? { held: [], joined: [] } : holdAll(root, [...view.braids, ...view.under], { words, who, waitsFor, thread, at: options.now ?? new Date() });
  if (out.held.length + out.joined.length === 0) {
    return `${blind}Hold all: no braid to hold; nothing changed\n`;
  }
  const held = out.held.length === 0 ? "Hold all: no braid newly held\n" : `Hold all: held ${out.held.join(", ")} (“${words}”${waitsFor === null ? "" : `; waits for ${waitsFor}`})\n`;
  const planned = out.held.filter((b) => read.sig.planHeld?.has(b));
  const plan = planned.length === 0 ? "" : `held by their plan too: ${planned.join(", ")}: their threads are told, the plan's hold stays and Go all doesn't release it\n`;
  return `${blind}${held}${plan}${kept(out.joined)}the running board tells their threads and counts the Held: replies; braid resume --all-holds releases these\n`;
}

/** Go all in this repository (0086/F): clears the holds Hold all made, no other record, and sends the go texts through the seam. */
export async function resumeAllHoldsCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid resume", args, { "all-holds": { type: "boolean" } });
  if (positionals.length !== 0 || values["all-holds"] !== true) {
    throw new UsageError(ALL_HOLDS_USAGE);
  }
  readablePauses(root);
  const run = options.t3 ?? runT3;
  // Read before the release: the go texts also reach each braid's coordinator, as T3 names it now.
  const t3 = await readT3(root, { run });
  const { released: gone, stays } = goAll(root);
  if (gone.length + stays.length === 0) {
    return "no hold made by Hold all; nothing changed\n";
  }
  const byPlan = planHeldOf(readablePauses(root), readPlansSync(root), options.now ?? new Date(), releasedIn(root));
  const out = await sendGo(run, root, gone, null, t3.status.state === "ok" ? t3 : undefined, null, null, stays, byPlan, options.gh);
  const free = out.braids.filter((b) => !out.stillHeld.includes(b));
  const planned = out.braids.filter((b) => byPlan.has(b));
  const lines = [
    `released: ${free.length === 0 ? "none" : free.join(", ")}`,
    ...(planned.length === 0 ? [] : [`stays held by its plan, nothing sent: ${planned.join(", ")}`]),
    ...(stays.length === 0 ? [] : [`stays held by another hold: ${stays.join(", ")}`]),
    `sent the go text to ${out.told.length} thread${out.told.length === 1 ? "" : "s"}`,
    ...(out.text === undefined ? [] : [out.text]),
    ...unreachedLines(out),
    ...gone.flatMap((p) => (p.limit?.provider == null ? [] : [`${p.braid} stays paused for ${p.limit.provider} until its resume`])),
  ];
  return noGo(out, `${lines.join("\n")}\n`);
}

/** `braid resume`: clears the braid's pause and prints what it cleared; a braid that isn't paused is left as it is. */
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
  const planHeld = holdsAt(root, readPlansSync(root), now);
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
    const plan = planHeld.get(braid)?.programme;
    if (plan !== undefined) {
      return `${braid} is held by the plan of pm/${plan}; its limit pause stays until the hold goes\n`;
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

export function resumeCommand(root: string, args: readonly string[], options: PauseOptions = {}): string {
  return resumeRecord(root, args, options).text;
}

/** What `braid resume` cleared: its output, and the holds it released with the programme and its PM thread (for the go texts). */
interface Resumed {
  readonly text: string;
  readonly released: readonly Pause[];
  readonly programme: string | null;
  readonly pm: string | null;
}

/**
 * `braid resume <number>` and `braid resume --programme <slug>` from the CLI (0086/H): clears the hold as `resumeCommand` does, then
 * sends the go texts the board's Go sends (`sendGo`): to the hold's threads, the braid's coordinator and its PM. A braid that wasn't
 * held, and a limit record, send nothing (a limit pause resumes by `--limit`).
 */
export async function resumeHoldCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const out = resumeRecord(root, args, options);
  if (out.released.length === 0) {
    return out.text;
  }
  // T3 is read only when a hold went: the go texts also reach each braid's coordinator, as T3 names it (its read doesn't look at holds).
  const run = options.t3 ?? runT3;
  const t3 = await readT3(root, { run });
  const byPlan = planHeldOf(readablePauses(root), readPlansSync(root), options.now ?? new Date(), releasedIn(root));
  const sent = await sendGo(run, root, out.released, out.programme, t3.status.state === "ok" ? t3 : undefined, null, out.pm, [], byPlan, options.gh);
  const lines = [
    ...(sent.text === undefined ? [] : [sent.text]),
    `sent the go text to ${sent.told.length} thread${sent.told.length === 1 ? "" : "s"}`,
    ...(sent.stillHeld.length === 0 ? [] : [`still held, nothing sent for: ${sent.stillHeld.join(", ")}`]),
    ...unreachedLines(sent),
  ];
  return noGo(sent, `${out.text}${lines.join("\n")}\n`);
}

function resumeRecord(root: string, args: readonly string[], options: PauseOptions): Resumed {
  const none = (text: string): Resumed => ({ text, released: [], programme: null, pm: null });
  const { positionals, values } = parse("braid resume", args, { limit: { type: "boolean" }, programme: { type: "string" } });
  const programme = str(values, "programme");
  if (programme !== undefined) {
    if (positionals.length !== 0 || values["limit"] === true) {
      throw new UsageError(RESUME_USAGE);
    }
    readablePauses(root);
    const plans = readPlansSync(root);
    const plan = plans.find((p) => p.slug === programme)?.plan ?? null;
    const planHeld = plan !== null && planHoldReads(programme, plan, releasedIn(root));
    // Read before the release: a hold that is only in the plan has no record to hand to the go texts.
    const before = [...holdsAt(root, plans, options.now ?? new Date()).values()].filter((p) => p.programme === programme);
    const gone = goProgramme(root, programme, options.now ?? new Date(), planHeld);
    const still = plan !== null && planSaysHeld(plan) ? " Its plan still says held: that no longer reads as a hold (a newer hold: would), and the PM should clear it (braid check --plan warns)." : "";
    const under = gone.filter((p) => p.heldAll !== undefined).map((p) => p.braid);
    const all = under.length === 0 ? "" : ` Hold all still holds ${under.join(", ")} (braid resume --all-holds releases that).`;
    const text = gone.length === 0 ? `${programme}: no hold recorded for it${planHeld ? "; let go of the hold its plan says." : "; nothing changed"}${planHeld ? still : ""}\n` : `${programme} resumed: cleared the holds of ${gone.map((p) => p.braid).join(", ")}; a braid's own hold stays.${all}${still}\n`;
    return { text, released: gone.length > 0 ? gone : planHeld ? before : [], programme, pm: plan?.thread ?? null };
  }
  if (positionals.length !== 1) {
    throw new UsageError(RESUME_USAGE);
  }
  const braid = braidOf(root, positionals[0], RESUME_USAGE);
  readablePauses(root);
  const limitOnly = values["limit"] === true;
  const cleared = limitOnly ? clearPause(root, braid, (p) => reasonOf(p) === "limit") : (goBraid(root, braid, options.now ?? new Date()) ?? clearPause(root, braid));
  if (cleared === null && limitOnly && loadPauses(root).pauses.some((p) => p.braid === braid)) {
    return none(`${braid} is held, not paused for a limit; --limit leaves the hold (braid resume ${braid} lifts it)\n`);
  }
  if (cleared === null) {
    markNoChange();
    const plan = holdsAt(root, readPlansSync(root)).get(braid)?.programme;
    return none(plan === undefined ? `${braid} was not paused; nothing changed\n` : `${braid} is held by the plan of pm/${plan}, not by a record; nothing changed (the PM changes the plan, or records the hold with braid pause --programme ${plan} and lifts it with braid resume --programme ${plan})\n`);
  }
  const now = options.now ?? new Date();
  const plan = holdsAt(root, readPlansSync(root), now).get(braid)?.programme;
  const still = plan === undefined ? "" : `; the plan of pm/${plan} still holds it (braid resume --programme ${plan} lets go of that)`;
  if (cleared.reason === "hold") {
    const all = cleared.heldAll === undefined ? "" : "; Hold all still holds it (braid resume --all-holds releases that)";
    return { text: `${braid} resumed: cleared ${statusLine(pauseView(cleared, now), now)}${all}${still}\n`, released: [cleared], programme: null, pm: null };
  }
  const task = cleared.task === null ? "" : `; if scheduled task ${cleared.task} is still set, delete it (delete_scheduled_task) so it doesn't wake ${cleared.thread} later`;
  return none(`${braid} resumed: cleared ${statusLine(pauseView(cleared, now), now)}${task}${still}\n`);
}

/** The failure lines of a go (each thread not told, the coordinator that was told instead) and the board FYI that makes them visible (0156). */
function unreachedLines(reply: GoReply): string[] {
  const handle = reply.fyi;
  return [
    ...reply.failed.map((f) => `not told: ${f.item} ${f.kind} (${f.thread}): ${f.reason}${reply.viaCoordinator.some((v) => v.thread === f.thread) ? "; its coordinator was told instead" : ""}`),
    ...(handle === null ? [] : [`the board shows it as an FYI (${handle})`]),
  ];
}

/** The command's output; refused (exit 1, the text on standard error) only when no thread got the go. */
function noGo(reply: GoReply, text: string): string {
  if (reply.told.length === 0 && reply.failed.length > 0) {
    throw new UsageError(`no thread got the go text:\n${text.trimEnd()}`);
  }
  return text;
}

const HOLD_USAGE = 'usage: braid hold <number> "<words>" --thread <id> [--waits-for "<what>"] [--by user|pm|coordinator]  (holds a braid: it stops where it is and goes back there on braid release)\n   or: braid hold --programme <slug> "<words>" [--waits-for "<what>"] [--thread <id>] [--by pm|user]  (one hold per open braid of the programme)\n   or: braid hold --all "<words>" [--waits-for "<what>"] [--thread <id>] [--by user|pm|coordinator]  (Hold all in this repository)\n  The words are public on braid-requests: a local path, this machine\'s user or host name, a Tailscale name or an IP address is refused.';
const RELEASE_USAGE = "usage: braid release <number>  (lifts the braid's hold; a limit pause it covered stays until its resume)\n   or: braid release --programme <slug>  (lifts the holds made for the programme; a braid's own hold stays)\n   or: braid release --all  (Go all: lifts only the holds Hold all made)";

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
  if (str(values, "thread") === undefined) {
    throw new UsageError(HOLD_USAGE);
  }
  return pauseCommand(root, [positionals[0] ?? "", "--hold", words, ...flags], options);
}

/**
 * `braid release` (0162/C): lifts a hold and sends the go texts, as `braid resume` does for a hold; the braid goes back where it was
 * (Queued, Working or Not started). It never resumes a limit pause: that is `braid resume <n> --limit`, or its own resume time.
 */
export async function releaseCommand(root: string, args: readonly string[], options: PauseOptions = {}): Promise<string> {
  const { positionals, values } = parse("braid release", args, { programme: { type: "string" }, all: { type: "boolean" } });
  const programme = str(values, "programme");
  const all = values["all"] === true;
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
    return resumeHoldCommand(root, ["--programme", programme], options);
  }
  if (positionals.length !== 1) {
    throw new UsageError(RELEASE_USAGE);
  }
  const braid = braidOf(root, positionals[0], RELEASE_USAGE);
  const record = readablePauses(root).find((p) => p.braid === braid);
  if (record !== undefined && reasonOf(record) === "limit") {
    markNoChange();
    return `${braid} is paused for a limit, not held; nothing changed (braid resume ${braid} --limit resumes it)\n`;
  }
  return resumeHoldCommand(root, [braid], options);
}

/** The warnings of this command's hold writes (a record write that stayed on this machine), one line each. */
export const holdWarnings = (): string => takeHoldWarnings().map((w) => `warning: ${w}\n`).join("");
