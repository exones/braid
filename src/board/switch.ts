// The switches (0180): hold a programme, release it, and let one braid run while it stays held. `braid hold`, `braid release` and the
// board's Hold and Go both come here, so a click and a command write the same thing. A programme's hold is the `hold:` line of its plan,
// written with the line of the queue in one commit on `pm/<slug>` (`editHold`); nothing is written on its braids. It reaches `origin` or it
// isn't made. A release clears the plan first and the records from before 0180 after it, so one that stops half way still reads held,
// and a second try finishes it. "Only" writes the braid's release first and takes it out of the line after.
import { loadKnownBraids } from "../braids/branches.js";
import type { Braid } from "../braids/store.js";
import { finished, statusWord } from "../braids/brief.js";
import { checkHoldText, clearTagged, factsIn, goBraid, heldItself, holdLine, holdsAt, holdsOf, letRun, markEnded, copiesOf, NO_TIME, openBraids, programmeHold, stillHeld, switchOver, type Despite, type HoldInput, type SwitchHold } from "../braids/holds.js";
import { readablePauses, type Pause } from "../braids/pauses.js";
import { entryId, parsePlan, planPath, type Plan, type QueueEntry } from "../braids/plan.js";
import { clickMade, clickStep, git } from "../braids/gitbranch.js";
import { GitError } from "../braids/numbers.js";
import { editHold, insertAt, type HoldWrite } from "../braids/planqueue.js";
import { planRuns } from "../braids/sprinters.js";
import { holdGh, live, liveDeciding, liveHolding } from "../commands/braids.js";
import { dropFromLine, goOf, liftInLine, liftLines, type GoPlace } from "../commands/queue.js";
import { NotNow, saidAs, UsageError } from "../commands/usage-error.js";
import { runGh, type GhRunner } from "./github.js";
import { runningOf } from "./holdall.js";
import { readPlansSync, type PlanRead } from "./plans.js";
import { sureOf, type T3 } from "./t3.js";

const firstLine = (error: unknown): string => (error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error));

/** The braids of these that started and aren't over, in number order: what has a place in the line besides the Planned ones. */
function startedOf(braids: readonly Braid[]): string[] {
  const word = (s: Braid["brief"]["status"]): string => statusWord(s) ?? s;
  return braids
    .filter((b) => word(b.brief.status) === "Working" || (word(b.brief.status) === "Planned" && b.strands.some((s) => word(s.brief.status) === "Done")))
    .map((b) => b.number)
    .sort();
}

const planFor = (plans: readonly PlanRead[], slug: string): PlanRead & { readonly plan: Plan } => {
  const read = plans.find((p) => p.slug === slug);
  if (read === undefined) {
    throw new UsageError(`no programme ${slug}: no pm/${slug} branch with a plan`);
  }
  if (read.plan === null) {
    throw new UsageError(`programme ${slug}: ${read.error ?? "plan unreadable"}; repair the plan first, until then its braids read held; nothing changed`);
  }
  return { ...read, plan: read.plan };
};

export interface HeldProgramme {
  readonly done: "held" | "updated" | "unchanged" | "already";
  readonly hold: SwitchHold;
  /** The open braids it holds now. */
  readonly braids: readonly string[];
  /** The open braids with a hold of their own, or paused for a limit: each keeps that. */
  readonly own: readonly Pause[];
  /** The started braids the same commit put at the front of the line. */
  readonly placed: readonly string[];
  /** The braids it holds that GitHub didn't answer for: held as if open. */
  readonly unanswered: readonly string[];
}

/**
 * Holds a programme with one commit on `pm/<slug>`: the `hold:` line, and its started braids at the front of the line with the hold's time,
 * so each goes there when its step ends. Held already: the same words change nothing, other words change the line and keep its time;
 * `refuseHeld` (the board) leaves it as it is (`already`). `anew`: a new hold in place of the one there, as if that had been released (`runs`: whose
 * agents run, so they left the line) with `first` before the others.
 */
export function holdProgramme(root: string, slug: string, h: HoldInput, o: { readonly refuseHeld?: boolean; readonly gh?: GhRunner; readonly plans?: readonly PlanRead[]; readonly anew?: { readonly first?: string | undefined; readonly runs: (braid: string) => boolean } | undefined } = {}): HeldProgramme {
  checkHoldText(root, h, undefined, `pm/${slug}`);
  const read = planFor(o.plans ?? readPlansSync(root), slug);
  const open = openBraids(read.plan, read.sprinters);
  const records = readablePauses(root);
  const facts = factsIn(root, open);
  const now = programmeHold(slug, records, [read], facts, h.at);
  const old = now === null || now.unknown !== null ? null : now;
  const held = o.anew === undefined ? old : null;
  const state = (plan: PlanRead): Pick<HeldProgramme, "braids" | "own"> => {
    const holds = holdsOf(readablePauses(root), [plan], h.at, factsIn(root, open));
    const mine = [...holds.values()].filter((p) => p.via === "programme" && p.programme === slug);
    return { braids: mine.map((p) => p.braid).sort(), own: [...holds.values()].filter((p) => p.via === undefined && open.includes(p.braid)) };
  };
  if (held !== null && (o.refuseHeld === true || (held.words === h.words && held.who === h.who && held.waitsFor === h.waitsFor))) {
    return { done: o.refuseHeld === true ? "already" : "unchanged", hold: held, ...state(read), placed: [], unanswered: [] };
  }
  // Later than everything it must cover, whatever the clock of the machine that wrote that says: a braid let run despite the last hold is held again.
  const past = [...facts.despite.values()].map((by) => by.get(slug) ?? 0);
  let start = Math.max(h.at.getTime(), ...[...past, ...(old === null ? [] : [Date.parse(old.since)])].map((x) => x + 1));
  // Never the time of a line a release here ended: that line reads as let go.
  while (facts.ended(slug).lines.has(start)) {
    start += 1;
  }
  const since = held !== null ? new Date(held.since) : new Date(start);
  const holds = holdsOf(records, [read], h.at, facts);
  const itself = (b: string): boolean => {
    const p = holds.get(b) ?? records.find((x) => x.braid === b);
    // A local record of this programme is part of its hold, not a hold of the braid's own.
    return p !== undefined && heldItself(p) && !(p.local === true && p.programme === slug);
  };
  // Which braids started comes from their PRs. A hold neither refuses nor waits long for them (`liveHolding`).
  const asked = held === null && planRuns(read.plan) ? open.filter((b) => !itself(b)) : [];
  const known = asked.length === 0 ? null : liveHolding(root, loadKnownBraids(root).filter((b) => asked.includes(b.number)), holdGh(o.gh ?? runGh));
  const started = known === null ? [] : startedOf(known.braids);
  let placed: string[] = [];
  try {
    editHold(root, slug, (plan) => {
      const anew = old === null ? undefined : o.anew;
      const left = plan.queue.flatMap((e) => (e.braid !== null && e.since === plan.hold?.since && anew?.runs(e.braid) === true ? [e.braid] : []));
      let queue: readonly QueueEntry[] = plan.queue.filter((e) => e.braid === null || !left.includes(e.braid));
      const first = anew?.first;
      if (first !== undefined && anew?.runs(first) !== true && plan.rows.some((r) => r.braid === first)) {
        queue = insertAt(queue, queue.find((e) => e.braid === first) ?? { braid: first, since: h.at.toISOString() }, 1);
      }
      placed = [...new Set([...started, ...left])].sort().filter((b) => plan.rows.some((r) => r.braid === b) && !queue.some((e) => e.braid === b));
      const front = placed.map((braid): QueueEntry => ({ braid, since: since.toISOString() }));
      return { hold: holdLine({ ...h, at: since }), queue: [...front, ...queue], message: `held${placed.length === 0 ? "" : `, queue ${placed.join(",")} at the front`}` };
    });
  } catch (error) {
    throw saidAs(error, `programme ${slug}: nothing was held: ${firstLine(error)}`);
  }
  if (placed.length > 0) {
    // A step of its own: another try looks for the hold's commit on the plan's branch by the step `hold`.
    clickStep("records", () => liftInLine(root, slug, placed, h.who));
  }
  if (old !== null && held === null) {
    // What a release of the old one ends: no copy of the plan that still has it holds, and no record of it is left.
    clickStep("records", () => clearTagged(root, slug));
    markEnded(root, slug, copiesOf(read));
  }
  // As this commit left it: the plan read above with the new line.
  // A copy with a new line: no longer the text a release here may have ended.
  const { key: _ended, ...copy } = read;
  const after: PlanRead = { ...copy, plan: { ...read.plan, hold: holdLine({ ...h, at: since }) } };
  const hold = programmeHold(slug, readablePauses(root), [after], factsIn(root, open), h.at);
  if (hold === null) {
    throw new UsageError(`programme ${slug}: the hold was written to pm/${slug} but doesn't read as held here; check it with braid check --plan`);
  }
  const covered = state(after);
  return { done: held === null ? "held" : "updated", hold, ...covered, placed, unanswered: (known?.unanswered ?? []).filter((b) => covered.braids.includes(b)) };
}

export interface ReleasedProgramme {
  /** Null when the programme wasn't held and only old local records of it were cleared. */
  readonly hold: SwitchHold | null;
  /** The braids that are free now, each as it was held: with whom the board told. */
  readonly gone: readonly Pause[];
  /** The braids another hold still holds (Hold all). */
  readonly stays: readonly string[];
  /** Where each free braid stands in the line; one whose agents still run left it and stays Working. */
  readonly line: readonly GoPlace[];
  /** The PM's thread, as the plan names it. */
  readonly pm: string | null;
}

/** What a Go or a release says when the snapshot can't say what runs of these braids (`sureOf`): the next read of T3 asks. While T3 can't be read the board keeps its last good snapshot, so the refusal stays until then. */
export const askAgain = (braids: readonly string[]): string => `T3 has to be asked about every thread of ${braids.join(", ")} first; try again after the next refresh that can read T3`;

/**
 * Releases a programme; null when it isn't held. One commit on `pm/<slug>` clears the `hold:` line: the braids the hold put in the line
 * whose agents still run leave it, the other started ones stay first for the PM's continue, and `first` goes before them. Then the
 * records from before 0180 go. T3 unread: who runs isn't known, so nobody leaves the line.
 * T3 not asked about every thread of one of the braids (`sureOf`, the running board's snapshot only): refused before anything is written.
 * `since`: the braids with a hold of their own made after this release was asked for (0204/C): they get their place, and stay held.
 */
export function releaseProgramme(root: string, slug: string, o: { readonly t3?: T3 | undefined; readonly first?: string | undefined; readonly gh?: GhRunner | undefined; readonly now?: Date; readonly since?: ReadonlySet<string> } = {}): ReleasedProgramme | null {
  const now = o.now ?? new Date();
  const plans = readPlansSync(root);
  const records = readablePauses(root);
  const read = plans.find((p) => p.slug === slug);
  const open = read?.plan == null ? [] : openBraids(read.plan, read.sprinters);
  const facts = factsIn(root, open);
  const hold = programmeHold(slug, records, plans, facts, now);
  // Of the braids this release frees, another hold (Hold all) may still hold some: they stay, and nobody is told they are free.
  const split = (before: readonly Pause[]): Pick<ReleasedProgramme, "gone" | "stays"> => {
    const still = stillHeld(root, before, readPlansSync(root), now);
    return { gone: before.filter((p) => !still.has(p.braid)), stays: before.filter((p) => still.has(p.braid)).map((p) => p.braid) };
  };
  if (hold === null) {
    // Local records of it (from before 0162/C) hold at most their own braids; this release still clears them.
    const mine = [...holdsOf(records, plans, now, facts).values()].filter((p) => p.local === true && p.programme === slug);
    return clearTagged(root, slug).length === 0 ? null : { hold: null, ...split(mine), line: [], pm: read?.plan?.thread ?? null };
  }
  const holds = holdsOf(records, plans, now, facts);
  const before = [...holds.values()].filter((p) => p.via === "programme" && p.programme === slug);
  const first = o.first;
  let write: HoldWrite | null = null;
  const placed = new Set<string>();
  const ended = new Set<string>();
  if (read !== undefined) {
    const plan = planFor(plans, slug).plan;
    const gh = o.gh ?? runGh;
    if (first !== undefined) {
      const braid = liveDeciding(root, loadKnownBraids(root, first), gh).find((b) => b.number === first);
      const status = braid === undefined ? "not found" : (statusWord(braid.brief.status) ?? braid.brief.status);
      const own = holds.get(first);
      const why = !plan.rows.some((r) => r.braid === first) ? `it has no row in the plan of pm/${slug}` : status !== "Planned" && status !== "Working" ? `it is ${status}` : own !== undefined && own.via === undefined && o.since?.has(first) !== true ? `it has a hold of its own (braid release ${first})` : null;
      if (why !== null) {
        throw new UsageError(`${first} can't go first: ${why}; nothing was released`);
      }
    }
    const t3 = o.t3?.status.state === "ok" ? o.t3 : undefined;
    const sure = (braids: readonly string[]): void => {
      const not = t3 === undefined ? [] : [...new Set(braids)].filter((b) => !sureOf(t3, root, b));
      if (not.length > 0) {
        throw new NotNow(`programme ${slug}: nothing was released: ${askAgain(not)}`);
      }
    };
    sure([...before.map((p) => p.braid), ...plan.queue.flatMap((e) => (e.braid === null ? [] : [e.braid])), ...(first === undefined ? [] : [first])]);
    const runs = (b: string): boolean => {
      sure([b]);
      return t3 !== undefined && runningOf(b, t3).length > 0;
    };
    const placing = [...before, ...[...holds.values()].filter((p) => p.via === undefined && o.since?.has(p.braid) === true && open.includes(p.braid))];
    const stopped = placing.filter((p) => p.limit === undefined && !runs(p.braid)).map((p) => p.braid);
    // Every braid the release frees is read, so GitHub refuses before anything is written, not under the go texts.
    const freed = planRuns(plan) ? liveDeciding(root, loadKnownBraids(root).filter((b) => placing.some((p) => p.braid === b.number)), gh) : [];
    // A finished one has nothing to start: it gets no place, and one it had is given up.
    const over = new Set(freed.filter((b) => finished(b.brief.status)).map((b) => b.number));
    over.forEach((b) => ended.add(b));
    const idle = startedOf(freed).filter((b) => stopped.includes(b));
    try {
      write = editHold(root, slug, (tip) => {
        placed.clear();
        const kept = tip.queue.filter((e) => e.braid === null || (!over.has(e.braid) && (e.since !== tip.hold?.since || !runs(e.braid))));
        const front = idle.filter((b) => tip.rows.some((r) => r.braid === b) && !kept.some((e) => e.braid === b));
        let queue: QueueEntry[] = [...front.map((braid) => ({ braid, since: now.toISOString() })), ...kept];
        front.forEach((b) => placed.add(b));
        if (first !== undefined && !runs(first)) {
          const was = queue.find((e) => e.braid === first);
          if (was === undefined || queue[0] !== was) {
            placed.add(first);
          }
          queue = insertAt(queue, was ?? { braid: first, since: now.toISOString() }, 1);
        }
        const moved = queue.map(entryId).join(",") === tip.queue.map(entryId).join(",") ? "" : `, queue order ${queue.map(entryId).join(",") || "empty"}`;
        return { hold: null, queue, message: `released${moved}` };
      });
    } catch (error) {
      throw error instanceof UsageError ? error : new NotNow(`programme ${slug}: nothing was released: ${firstLine(error)}`);
    }
    if (placed.size > 0) {
      clickStep("records", () => liftInLine(root, slug, [...placed], "user"));
    }
  }
  clickStep("records", () => clearTagged(root, slug));
  const was = write?.before ?? null;
  // What this release read ends: every copy of the plan and its hold line, and the tip it cleared.
  markEnded(root, slug, [...(read === undefined ? [] : copiesOf(read)), ...(was === null ? [] : [{ plan: was }])]);
  const { gone, stays } = split(before);
  const queue = write?.plan.queue ?? [];
  return {
    hold,
    gone,
    stays,
    line: before.flatMap((p): GoPlace[] => {
      const place = queue.findIndex((e) => e.braid === p.braid) + 1;
      return place === 0 || stays.includes(p.braid) || ended.has(p.braid) ? [] : [{ braid: p.braid, slug, place, moved: placed.has(p.braid) }];
    }),
    pm: read?.plan?.thread ?? null,
  };
}

/**
 * What was left of a release whose commit `made` on `pm/<slug>` an earlier try of the same click made (0204/C): the old records cleared, and
 * the hold it ended marked here. A hold made since has a time of its own and stays.
 */
export function finishRelease(root: string, slug: string, made: string): void {
  const text = git(root, ["show", `${made}^:${planPath(slug)}`]);
  if (text.status !== 0) {
    throw new GitError(`the plan of pm/${slug} before its release can't be read: ${text.stderr.trim()}`);
  }
  clickStep("records", () => clearTagged(root, slug));
  markEnded(root, slug, [{ plan: parsePlan(text.stdout, planPath(slug)) }]);
  liftLines(root);
}

/** Where a braid stands for a go text: finished (Done or Dropped), or never started. */
export type Idle = "done" | "dropped" | "unstarted";

/**
 * `Idle` of these braids; others, and unread ones, are absent. It runs after the release is written, so it doesn't refuse: what
 * the record and the briefs know stands when GitHub doesn't answer for one of them.
 */
export function idleBraids(root: string, numbers: readonly string[], gh: GhRunner = runGh): ReadonlyMap<string, Idle> {
  try {
    return idleOf(live(root, loadKnownBraids(root).filter((b) => numbers.includes(b.number)), gh));
  } catch {
    return new Map();
  }
}

/** `idleBraids` of braids already read with their live statuses. */
export function idleOf(braids: readonly Braid[]): ReadonlyMap<string, Idle> {
  const word = (s: Braid["brief"]["status"]): string => statusWord(s) ?? s;
  return new Map(
    braids.flatMap((b): [string, Idle][] => {
      const is = word(b.brief.status);
      const unstarted = (is === "Planned" || is === "Outline") && !b.strands.some((s) => ["Done", "Working"].includes(word(s.brief.status)));
      return finished(b.brief.status) ? [[b.number, is === "Dropped" ? "dropped" : "done"]] : unstarted ? [[b.number, "unstarted"]] : [];
    }),
  );
}

/** What holds a braid besides a hold of its own: its programme, Hold all (since when), or both; null when neither does. */
export function switchesOver(root: string, braid: string, plans: readonly PlanRead[], now: Date = new Date()): { readonly programme: SwitchHold | null; readonly all: string | null } | null {
  const records = readablePauses(root);
  const facts = factsIn(root, [braid]);
  const p = switchOver(braid, records, plans, now, facts);
  if (p === null) {
    return null;
  }
  return { programme: p.via === "programme" && p.programme !== undefined ? programmeHold(p.programme, records, plans, facts, now) : null, all: p.via === "all" ? p.at : (p.heldAll?.at ?? null) };
}

/** The switches over a braid but for those of `later` (`pm/<slug>`, `all`), as a braid is let run despite them; null when no other is. */
export function switchesBut(root: string, braid: string, plans: readonly PlanRead[], later: ReadonlySet<string>, now: Date): Despite | null {
  const on = switchesOver(root, braid, plans, now);
  const programme = on?.programme == null || later.has(`pm/${on.programme.slug}`) ? null : on.programme;
  const all = later.has("all") ? null : (on?.all ?? null);
  const since = [programme?.since, all].filter((x) => x != null).sort().at(-1);
  return since === undefined ? null : { programme: programme?.slug ?? null, all: all !== null, since };
}

/**
 * "Only <n>": the braid runs while its programme (and Hold all) stays held; it leaves the line. It returns the braid as it was held, for the
 * go texts, and the go for its coordinator (`next`). Run again after a step failed, it finishes what is missing. `later`: the switches turned
 * on after it was asked for (0204/C, `pm/<slug>`, `all`), which it leaves on over the braid.
 */
export function letOnly(root: string, braid: string, now: Date = new Date(), gh: GhRunner = runGh, later: ReadonlySet<string> = new Set()): { readonly gone: Pause; readonly programme: string | null; readonly all: boolean; readonly over: boolean; readonly next: string } {
  const plans = readPlansSync(root);
  const over = switchesOver(root, braid, plans, now);
  if (over === null) {
    const inLine = plans.some((p) => planRuns(p.plan) && p.plan.queue.some((e) => e.braid === braid));
    if (inLine && (factsIn(root, [braid]).despite.get(braid)?.size ?? 0) > 0 && !holdsAt(root, plans, [braid], now).has(braid)) {
      dropFromLine(root, braid);
      throw new UsageError(`${braid} already runs despite the hold; it is out of the line now`);
    }
    throw new UsageError(`${braid} is held by no programme and not by Hold all, so --only has nothing to leave on (braid release ${braid} lifts its own hold); nothing changed`);
  }
  const again = over.programme !== null && later.has(`pm/${over.programme.slug}`);
  const hold = again ? null : over.programme;
  const all = later.has("all") ? null : over.all;
  if (hold?.unknown != null) {
    throw new UsageError(`${braid}: ${hold.unknown}: whether pm/${hold.slug} is held isn't known, so no braid of it is let run; repair the plan first; nothing changed`);
  }
  const before = holdsAt(root, plans, [braid], now).get(braid) as Pause;
  // Read before anything is written: the go for its coordinator says whether it starts or continues.
  const known = liveDeciding(root, loadKnownBraids(root, braid), gh).find((b) => b.number === braid);
  if (hold !== null && (!hold.line || hold.run === NO_TIME)) {
    // Held only by records from before 0180, or by a bare `state: held`: the programme gets its switch, with a time, first. Else letting
    // its last tagged braid run would end its hold, and nothing would say that this braid was let run after it.
    try {
      editHold(root, hold.slug, (plan) => ({ hold: holdLine({ words: hold.words === null || hold.words === "" ? "held" : hold.words, who: hold.who, waitsFor: hold.waitsFor, at: new Date(hold.since) }), queue: plan.queue, message: "held" }));
    } catch (error) {
      throw saidAs(error, `${braid}: nothing was released: ${firstLine(error)}`);
    }
  }
  const since = [hold?.since, all ?? undefined].filter((x) => x !== undefined).sort().at(-1) ?? now.toISOString();
  // Out of the line while it is still held, so nobody who sees it free reads it as queued (0190/L).
  // The later Hold of its programme keeps the place of one that started.
  if (clickMade(root, "line") === null && !(again && known !== undefined && startedOf([known]).length > 0)) {
    clickStep("line", () => dropFromLine(root, braid));
  }
  try {
    clickStep("release", () => (hold === null && all === null ? void goBraid(root, braid, plans) : letRun(root, braid, { programme: hold?.slug ?? null, all: all !== null, since })));
  } catch (error) {
    throw saidAs(error, `${braid}: it was not let run and is still held, though it may be out of its programme's line by now: ${firstLine(error)}. Run braid release ${braid} --only again (braid queue ${braid} puts it back in the line instead)`);
  }
  return { gone: before, programme: hold?.slug ?? null, all: all !== null, over: known !== undefined && finished(known.brief.status), next: goOf(braid, known, hold?.slug ?? "", "it runs despite the hold") };
}

/** Why `braid release <n>` alone won't do for a braid a switch holds: what holds it, and the commands that say what is meant (the board asks, the command never guesses). */
export function askWhich(braid: string, over: NonNullable<ReturnType<typeof switchesOver>>): string {
  const slug = over.programme?.slug;
  const both = over.all !== null;
  return slug !== undefined
    ? `${braid} is held with its programme pm/${slug}${both ? " and by Hold all" : ""}${over.programme?.words ? ` (${over.programme.words})` : ""}; nothing changed. Say which:\n  braid release ${braid} --only   (only ${braid} runs; pm/${slug}${both ? " and Hold all stay" : " stays"} held)\n  braid release --programme ${slug} --first ${braid}   (the programme's hold ends, ${braid} goes first in its line)${both ? "\n  braid release --all   (Go all: Hold all ends)" : ""}`
    : `${braid} is held by Hold all; nothing changed. Say which:\n  braid release ${braid} --only   (only ${braid} runs; Hold all stays on)\n  braid release --all   (Go all)`;
}
