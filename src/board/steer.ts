// The board's pause for provider limits (0064, 0074/C, docs/board.md "Provider limits"), the pure part: which threads a braid's pause
// reaches, the texts the board sends them by code, how a reply reads, the resume messages and the limit pushes. src/board/steerer.ts runs them.
import { leftOf, percent } from "../braids/percent.js";
import type { ProviderReading } from "../braids/limits.js";
import type { Pause, PauseTarget, Replies } from "../braids/pauses.js";
import { clock, noAnswerItem, repliesText } from "./pause.js";
import type { T3 } from "./t3.js";

/** What the board knows of a PM: its thread and the braids its plan lists. */
export interface PmThread {
  readonly thread: string;
  readonly braids: readonly string[];
}

/**
 * The threads a braid's pause reaches on `provider`, from the board's T3 snapshot (0074/C; the 0060 contract): the threads of the braid
 * and its strands that work now (workers, and every thread recorded in `.braid/reviews.json` whatever its role: reviewers, researchers,
 * subagent workers), its running coordinator, and then its coordinator even when idle (it would launch new work). None when nothing of
 * the braid works on the provider: an Outline, a braid with no started item or whose agents all finished gets no pause. Idle workers,
 * archived threads and threads on other providers are never targets. A thread whose provider T3 doesn't name is left out.
 * `provider` null (a hold, 0080/E): every provider.
 */
export function targetsOf(braid: string, provider: string | null, t3: T3, project: string): PauseTarget[] {
  const out: PauseTarget[] = [];
  const add = (t: PauseTarget, on: string | null | undefined): void => {
    if ((provider === null || on === provider) && t3.states?.get(t.thread) !== "archived" && !out.some((o) => o.thread === t.thread)) {
      out.push(t);
    }
  };
  const mine = (key: string) => key === braid || key.startsWith(`${braid}/`);
  const running = t3.coordinators?.get(braid);
  if (running !== undefined) {
    add({ thread: running.id, kind: "coordinator", item: braid, project, link: running.link }, running.provider);
  }
  for (const [key, threads] of t3.threads) {
    if (mine(key)) {
      for (const t of threads) {
        add({ thread: t.id, kind: t.role, item: key, project, link: t.link ?? t3.links?.get(t.id) ?? null }, t.provider);
      }
    }
  }
  if (out.length === 0) {
    return out;
  }
  const idle = t3.idleCoordinators?.get(braid);
  if (running === undefined && idle !== undefined && (provider === null || idle.provider === provider) && t3.states?.get(idle.id) !== "archived") {
    out.unshift({ thread: idle.id, kind: "coordinator", item: braid, project, link: idle.link });
  }
  return out;
}

/** The PM threads (not archived) whose plan lists this braid: they get the board's summary, and the resume. */
export function pmsOf(braid: string, t3: T3, pms: readonly PmThread[], project: string): PauseTarget[] {
  return pms
    .filter((pm) => pm.braids.includes(braid) && t3.states?.get(pm.thread) !== "archived")
    .map((pm) => ({ thread: pm.thread, kind: "pm", item: pm.braids.join(","), project, link: t3.links?.get(pm.thread) ?? null }));
}

/** The window over the threshold, as the reading names it: `Session`, `Weekly`. */
export function overWindow(r: ProviderReading): ProviderReading["windows"][number] | null {
  return r.windows.find((w) => w.id === r.pauseWindow) ?? null;
}

/** The pause text of a worker, reviewer, researcher or subagent: the board sends it by code and reads the reply in the thread. */
export function workerPause(provider: string, window: string, resume: string): string {
  return `Pause for ${provider} ${window} until ${resume}. Finish or undo your current step; never stop mid-commit. A running command may already have moved to the background: let it finish. Commit and push your WIP, log a checkpoint (\`braid log --checkpoint\`), then end your turn with the line \`Paused: <id> at <sha>\` (your item id and head commit) as the last line of your message; the board reads it in this thread. Start no new work until a resume message; if something wakes you meanwhile (a background command, a PR watch), note it, include your item's CI result in a short reply if that is what woke you, and end your turn again.`;
}

/** A coordinator's: its agents were messaged directly, so it launches nothing and answers for the braid. */
export function coordinatorPause(braid: string, provider: string, window: string, resume: string): string {
  return `Pause for ${provider} ${window} until ${resume}: the board is pausing braid ${braid}'s agents on ${provider} and has messaged them directly. Launch nothing on ${provider}, schedule no resume and run no \`braid pause\`: the board records the pause and sends your resume message. End your turn with the line \`Paused: ${braid}\` as the last line of your message; the board reads it in this thread.`;
}

/** The PM's one summary (direct pause, tell the PM): which braids, the provider and window, until when. It needs no reply. */
export function pmSummary(braids: readonly string[], provider: string, window: string, resume: string): string {
  return `Direct pause: the board paused braid${braids.length === 1 ? "" : "s"} ${braids.join(", ")} on ${provider} (${window}) until ${resume}, messaging each working agent and coordinator itself. Launch nothing on ${provider} until the resume. No reply is needed.`;
}

/** Every hold text starts so (`Hold from the user: …`); the count reads replies only after the last one. */
export const HOLD_HEAD = "Hold from ";

/** Who a hold or Go text says it comes from. */
export const fromWho = (who: string | undefined): string => (who === "pm" ? "the PM" : who === "coordinator" ? "the coordinator" : "the user");

/** What a hold text says of the hold itself: its words and what it waits for. */
export interface HoldWords {
  readonly who: string | undefined;
  readonly words: string;
  readonly waitsFor: string | null | undefined;
}

const heldFor = (h: HoldWords): string => `(“${h.words}”${h.waitsFor == null || h.waitsFor === "" ? "" : `; waits for ${h.waitsFor}`})`;
const STOPPED = " The board stopped your running turn and tasks: don't restart them until Go.";

/**
 * A hold's text (0086/E) for one thread of the braid, self-contained like the pause texts: who holds, the words, then what to do and
 * the `Held:` line the board counts. `stopped`: signed in, the board stopped the thread first (0080/E), and T3 invites a stopped
 * parent to restart its tasks, so the text says not to.
 */
export function holdText(t: Pick<PauseTarget, "kind" | "item">, braid: string, h: HoldWords, stopped = false): string {
  const head = `${HOLD_HEAD}${fromWho(h.who)}: braid ${braid} is held ${heldFor(h)}.${stopped ? STOPPED : ""}`;
  if (t.kind === "coordinator") {
    return `${head} The board has told the braid's working threads itself. Start, launch and merge nothing, schedule nothing and run no \`braid resume\`: Go comes from the board. End the turn with the line \`Held: ${braid}\` as the last line of your message. Until Go, note any wake and end the turn.`;
  }
  return `${head} Stop at a clean point: finish or undo the current step, commit and push, log a checkpoint, start nothing new, and end the turn with the line \`Held: ${t.item} <head>\` (your head commit) as the last line of your message. Until Go, note any wake and end the turn.`;
}

/** The PM's one hold text for its braids held in one refresh (and the programme, when the hold is the programme's). It needs no reply. */
export function pmHoldText(braids: readonly string[], programme: string | null, h: HoldWords): string {
  const what = `${programme === null ? "" : `programme ${programme} and `}braid${braids.length === 1 ? "" : "s"} ${braids.join(", ")}`;
  return `${HOLD_HEAD}${fromWho(h.who)}: ${what} ${braids.length === 1 && programme === null ? "is" : "are"} held ${heldFor(h)}. The board has told their working threads and coordinators itself. Start, launch and merge nothing for them${programme === null ? "" : " and start no planned row"} until Go; Go comes from the board. No reply is needed.`;
}

/** Every Go text starts so. */
export const GO_HEAD = "Go from ";

/**
 * A Go's text for one thread that was told of the hold (0086/E). `limit`: the provider a limit pause under the hold still waits for;
 * the thread stays paused until that pause's own resume message.
 */
export function goText(t: Pick<PauseTarget, "kind" | "item">, braid: string, who: string | undefined, limit: string | null = null): string {
  const head = `${GO_HEAD}${fromWho(who)}: braid ${braid}'s hold is released.`;
  if (limit !== null) {
    return `${head} It stays paused for ${limit} until its resume message; start nothing yet.`;
  }
  return t.kind === "coordinator" ? `${head} Go on where you left off.` : `${head} Continue ${t.item} from your checkpoint.`;
}

/** The go text of a braid nobody had started: a release is no Start (0182). */
export function goUnstartedText(braid: string, who: string | undefined): string {
  return `${GO_HEAD}${fromWho(who)}: braid ${braid}'s hold is released. It was never started: start nothing for it until your PM's or the user's Start, and end your turn.`;
}

/**
 * To the PM, once: the working braids under a hold from before the upgrade, which nobody told and nothing stopped (0182). `alone`: old
 * records on this machine hold just these braids, and the programme is not held.
 */
export function pmUntoldText(braids: readonly string[], programme: string, words: string, alone: boolean): string {
  const said = words === "" ? "" : ` (${words})`;
  const who = `${braids.length === 1 ? `Braid ${braids.join(", ")} is` : `Braids ${braids.join(", ")} are`} working and ${braids.length === 1 ? "was" : "were"} never told of it, so the board sent no Hold and stopped nothing.`;
  return alone
    ? `Hold taken over on upgrade: old hold records on this machine${said} hold braid${braids.length === 1 ? "" : "s"} ${braids.join(", ")}, each alone; programme pm/${programme} is not held by them. ${who} To let one run: braid release <n>.`
    : `Hold taken over on upgrade: programme pm/${programme} reads held${said} by a hold from before the upgrade. ${who} To let one run: braid release <n> --only.`;
}

/** Who sent it to the backlog, when that is known: `braid backlog` is run by a user or an agent (0170/D). */
const backlogHead = (who: "user" | null): string => (who === null ? "Backlog:" : `Backlog from ${fromWho(who)}:`);

/** The text of a hold lifted by moving the braid to the backlog (0170/D): not a Go, since nothing resumes. */
export function backlogText(braid: string, who: "user" | null): string {
  return `${backlogHead(who)} braid ${braid}'s hold is released and the braid went to the backlog. Don't resume its work: start, launch and merge nothing for it, and end your turn.`;
}

/** The PM's text for a held braid sent to the backlog. */
export function pmBacklogText(braids: readonly string[], who: "user" | null): string {
  return `${backlogHead(who)} braid${braids.length === 1 ? "" : "s"} ${braids.join(", ")} went from the hold to the backlog and ${braids.length === 1 ? "is" : "are"} out of the line. Don't start ${braids.length === 1 ? "it" : "them"}. No reply is needed.`;
}

/** A braid's place in its programme's line after a Go (0171, `placeForGo`): `place` null when the Go could not put it back. */
export interface GoLine {
  readonly braid: string;
  readonly slug: string;
  readonly place: number | null;
  readonly moved: boolean;
}

/** The coordinator's go text for a braid that is back in its programme's line: it starts nothing until the PM's continue (0171). */
export function goLineText(braid: string, line: GoLine, who: string | undefined): string {
  const at = line.place === null ? `It could not be put back in the queue of pm/${line.slug}; the PM will place it.` : `It is back in the queue of pm/${line.slug} at place ${line.place}.`;
  return `${GO_HEAD}${fromWho(who)}: braid ${braid}'s hold is released. ${at} Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.`;
}

/** What the PM's go text says of the line: the braids the Go moved (the line changed), those that keep their place, those it could not place. */
function lineNote(lines: readonly GoLine[]): string {
  return [...new Set(lines.map((l) => l.slug))]
    .map((slug) => {
      const mine = lines.filter((l) => l.slug === slug);
      const moved = mine.filter((l) => l.moved && l.place !== null).map((l) => `${l.braid} is at place ${l.place}`);
      const kept = mine.filter((l) => !l.moved && l.place !== null).map((l) => `${l.braid} keeps place ${l.place}`);
      const lost = mine.filter((l) => l.place === null).map((l) => `${l.braid} could not be put in it`);
      return ` The queue of pm/${slug}${moved.length > 0 ? " changed" : ""}: ${[...moved, ...kept, ...lost].join(", ")}.`;
    })
    .join("");
}

/** The PM's one Go text for its braids released at once (and the programme). It needs no reply. */
export function pmGoText(braids: readonly string[], programme: string | null, who: string | undefined, limited: readonly { readonly braid: string; readonly provider: string }[] = [], lines: readonly GoLine[] = []): string {
  const what = `${programme === null ? "" : `programme ${programme} and `}braid${braids.length === 1 ? "" : "s"} ${braids.join(", ")}`;
  if (braids.length === 0) {
    return `${GO_HEAD}${fromWho(who)}: programme ${programme ?? ""} is released from the hold; no braid of it had anything to go on with. No reply is needed.`;
  }
  const stays = limited.map((l) => ` ${l.braid} stays paused for ${l.provider} until its resume.`).join("");
  return `${GO_HEAD}${fromWho(who)}: ${what} ${braids.length === 1 && programme === null ? "is" : "are"} released from the hold; the board has told their threads.${stays}${lineNote(lines)} Go on with them in your order. No reply is needed.`;
}

/**
 * The threads a hold reaches (0086/E): `targetsOf` on every provider, and the braid's coordinator even when it is idle and nothing
 * else of the braid works (it would launch new work). Archived threads never.
 */
export function holdTargets(braid: string, t3: T3, project: string): PauseTarget[] {
  const out = targetsOf(braid, null, t3, project);
  const idle = t3.idleCoordinators?.get(braid);
  if (out.length === 0 && idle !== undefined && t3.states?.get(idle.id) !== "archived") {
    out.push({ thread: idle.id, kind: "coordinator", item: braid, project, link: idle.link });
  }
  return out;
}

/** Whether a message holds a `Held:` line (a hold's reply), as `pausedLine` reads `Paused:`. */
export function heldLine(text: string): boolean {
  return /^[\s`*>_-]*Held:\s*\S+/m.test(text);
}

/** Whether a message holds a `Paused:` line (`Paused: 0074/C at 1a2b3c4`, `Paused: 0074`), in any line, also in code marks or bold. */
export function pausedLine(text: string): boolean {
  return /^[\s`*>_-]*Paused:\s*\S+/m.test(text);
}

/** The message to the PM thread (or, for a braid without a PM, its coordinator) when a pause didn't reach everyone: the safety net. */
export function escalation(braids: readonly string[], provider: string, r: Replies): string {
  const how = r.outcome === "failed" ? `failed (${r.reason ?? "no send went through"})` : repliesText(r);
  return `The board's pause of ${braids.join(", ")} for ${provider}: ${how}. The agents listed may still be running on ${provider}: check their threads and pause them by hand if needed. No reply is needed.`;
}

/** The resume message of one paused thread: workers and children their checkpoint, coordinators and PMs where they left off. */
export function resumeMessage(t: PauseTarget, provider: string): string {
  if (t.kind === "coordinator") {
    return `Resume: ${t.item} was paused by the board for ${provider}; go on where you left off`;
  }
  if (t.kind === "pm") {
    return `Resume: ${t.item.split(",").join(", ")} were paused by the board for ${provider}; go on where you left off`;
  }
  return `Resume: continue ${t.item} from your checkpoint`;
}

/** Why a resume happens, in the words of the ask: the button, the resume time, a fresh reading back above the threshold, a window gone. */
const RESUME_WHY: Record<string, string> = {
  now: "Resume now, from the board (the user asked)",
  timer: "The window is open again (its resume time came)",
  early: "The window is back above its threshold",
  gone: "The paused window no longer applies to the provider's models",
  cli: "Resume asked for with braid resume --limit",
};

/**
 * The one message the PM gets when the board resumes braids it runs (0074/D: direct pause, PM-led resume): why, which braids, and
 * the command that resumes each, in the PM's order. `pauser`: the record is a `braid pause` of the coordinator or PM itself, which
 * clears it with `braid resume`.
 */
export function resumeAsk(braids: readonly string[], provider: string, why: string, usage: string | null, pauser = false): string {
  const head = `${RESUME_WHY[why] ?? RESUME_WHY["now"] ?? ""}: ${provider}${usage === null ? "" : ` reads ${usage}`}.`;
  const list = `Paused braid${braids.length === 1 ? "" : "s"}: ${braids.join(", ")}.`;
  return pauser
    ? `${head} ${list} Run braid resume ${braids.join(", ")}, delete its resume task if one is set, and go on. No reply is needed.`
    : `${head} ${list} Resume each, in your order: braid resume <number> --limit (it clears the board's record and sends each agent its resume text by code). No reply is needed.`;
}

/** A limit push (docs/board.md, "Notifications"): one per event and provider, its key kept in `notified.json`. */
export interface LimitPush {
  readonly key: string;
  readonly title: string;
  readonly body: string;
  readonly tags: readonly string[];
  readonly priority: "high" | "default" | "low";
  /** The T3 app link of the push's Thread action; null for none. */
  readonly thread: string | null;
}

/** Every limit push key starts with this; the need notifier keeps them (they outlive the snapshot that sent them). */
export const LIMIT_KEY = "pause:";

/** The key of one pause: provider, window and the reset it waits for. */
export const pauseKey = (p: Pick<Pause, "provider" | "window" | "resetsAt" | "resumeAt">): string => `${LIMIT_KEY}${p.provider ?? ""}:${p.window ?? ""}:${p.resetsAt ?? p.resumeAt ?? ""}`;

const braidsOf = (records: readonly Pause[]): string => [...new Set(records.map((r) => r.braid))].sort().join(", ");

export type LimitEvent = "paused" | "failed" | "resumed" | "extended" | "weekly";

/** The push of an event over the board's records of one pause (one provider), per mockup 6 of 0064/A. */
export function limitPush(event: LimitEvent, records: readonly Pause[], now: Date, extra: { readonly thread?: string | null; readonly roles?: readonly string[]; readonly due?: string | null; readonly usage?: string | null } = {}): LimitPush | null {
  const first = records[0];
  if (first === undefined) {
    return null;
  }
  const provider = first.provider ?? "";
  const key = pauseKey(first);
  const braids = braidsOf(records);
  const resume = first.resumeAt === null ? "?" : clock(first.resumeAt, now);
  const window = `${first.label ?? first.window ?? ""}${first.usedPercent === null ? "" : ` ${percent(leftOf(first.usedPercent))}% left`}`;
  const thread = extra.thread ?? null;
  const answered = records.reduce((n, r) => n + (r.replies?.answered ?? 0), 0);
  const total = records.reduce((n, r) => n + (r.replies?.total ?? 0), 0);
  switch (event) {
    case "paused":
      return { key: `${key}:paused`, title: `${provider} paused until ${resume}`, body: `${braids}: ${answered} of ${total} agents paused.\nResumes at ${resume} after a re-check.`, tags: ["double_vertical_bar"], priority: "low", thread: null };
    case "failed": {
      // A partial pause pushes as failed too (0074/C): an agent without an answer may still be using the provider.
      const missing = records.flatMap((r) => r.replies?.noAnswer ?? []);
      const reason = records.find((r) => r.replies?.reason != null)?.replies?.reason ?? null;
      const what = answered === 0 && reason !== null ? `The pause failed: ${reason}.` : `${answered} of ${total} agents paused; no answer: ${missing.map(noAnswerItem).join(", ")}.`;
      return { key: `${key}:failed`, title: `${provider}: pause ${answered === 0 ? "failed" : `reached ${answered}/${total}`}`, body: `${what} ${braids} may still be running on ${provider}.`, tags: ["x"], priority: "high", thread };
    }
    case "resumed": {
      const usage = extra.usage === null || extra.usage === undefined ? "" : `${extra.usage} after the reset. `;
      return extra.due === null || extra.due === undefined
        ? { key: `${key}:resumed`, title: `${provider} resumed`, body: `${usage}${braids} go${records.length === 1 ? "es" : ""} on.`, tags: ["arrow_forward"], priority: "default", thread: null }
        : { key: `${key}:resumed`, title: `${provider} resumed (was due ${extra.due})`, body: `No board ran at ${extra.due}. Re-checked at start: ${usage}${braids} go${records.length === 1 ? "es" : ""} on.`, tags: ["arrow_forward"], priority: "default", thread: null };
    }
    case "extended":
      return { key: `${key}:extended:${first.resetsAt ?? first.resumeAt ?? ""}`, title: `${provider} still over: resumes ${resume}`, body: `${window} at the resume time. ${braids} stay${records.length === 1 ? "s" : ""} paused.`, tags: ["double_vertical_bar"], priority: "default", thread: null };
    case "weekly":
      return {
        key: `${key}:weekly`,
        title: `${provider} weekly limit: needs you`,
        body: `${window} until ${first.resetsAt === null ? resume : clock(first.resetsAt, now)}. ${braids} paused.\nWait for the reset, or move ${(extra.roles ?? []).length === 0 ? "its roles" : (extra.roles ?? []).join(", ")} to another provider in BRAID.md models.`,
        tags: ["scales"],
        priority: "high",
        thread,
      };
  }
}

/** The key of one blind spell (0074/E): the provider and when its cache was last updated, so a spell pushes once and a later spell again. */
export const blindKey = (provider: string, since: string): string => `${LIMIT_KEY}blind:${provider}:${since}`;

/** The push for a provider that has gone blind: nothing pauses on it until it reads again. `agents` are the braids and items running on it. */
export function blindPush(provider: string, since: string, why: string, agents: readonly string[], now: Date): LimitPush {
  const using = agents.length === 0 ? "" : ` Running on it: ${agents.join(", ")}.`;
  return { key: blindKey(provider, since), title: `${provider}: limits blind since ${clock(since, now)}`, body: `${why}. Nothing pauses on ${provider} while it is blind.${using}`, tags: ["warning"], priority: "high", thread: null };
}

/** Whether a pause waits for a weekly window: by its window id (`seven_day…`) or its label. */
export const weeklyPause = (p: Pick<Pause, "window" | "label">): boolean => /seven_day|week/i.test(`${p.window ?? ""} ${p.label ?? ""}`);
