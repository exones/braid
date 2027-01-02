// Hold and Go from the board (0086/E, docs/board.md "Hold and Go"): the `hold` and `go` actions of a braid's card and a programme's
// card. A braid's Hold is a record (`holdBraid`), a programme's its plan's `hold:` line (`holdProgramme`, src/board/switch.ts, 0180), as the user's, with no thread of its own; the acting
// board's steerer then sends each thread its hold text through the one seam and counts the `Held:` replies (src/board/steerer.ts).
// Go clears the hold through `goBraid` / `releaseProgramme`, or lets one braid run despite it with `letOnly` (a limit pause kept under the hold goes back), then sends the go texts through
// the seam itself: to the threads that were told of the hold, the braid's coordinator and its PM (the user's Go outranks the PM's
// hold, Q6). A send that fails is in the reply, never hidden. Go is the only board action that clears a hold.
import { HOLD_ALL, primeHolds } from "../braids/holdrecord.js";
import { loadKnownBraids } from "../braids/branches.js";
import { heldAsOpen, holdGh, liveDeciding, liveHolding } from "../commands/braids.js";
import { finished } from "../braids/brief.js";
import { livePm } from "./programme.js";
import { NotNow, UsageError } from "../commands/usage-error.js";
import { clickMade, clickStep, onClick } from "../braids/gitbranch.js";
import { factsIn, goAll, goBraid, holdAll, holdBraid, holdsOf, openBraids, stillHeld, type HoldInput } from "../braids/holds.js";
import { askAgain, askWhich, finishRelease, holdProgramme, idleBraids, letOnly, releaseProgramme, switchesBut, switchesOver, type Idle } from "./switch.js";
import { claimOwed, knownPauses, oweGo, owedGoes, reasonOf, settleOwed, type Owed, type Pause, type PauseTarget } from "../braids/pauses.js";
import { sameThread } from "../braids/logs.js";
import { openRequest } from "../braids/requests.js";
import { holderOf } from "./pause.js";
import { ARCHIVED, limitReaches, releasedText, reportUnreached } from "./released.js";
import { deliver } from "./deliver.js";
import { runningOf } from "./holdall.js";
import type { BoardData } from "./model.js";
import type { Over } from "./outgoing.js";
import { markDone } from "../braids/sprinters.js";
import { readPlans, readPlansSync, type PlanRead } from "./plans.js";
import { backlogText, GO_HEAD, pmBacklogText, pmGoText, pmsOf, type PmThread } from "./steer.js";
import { dropFromLine, liftLines, placeForGo, type GoPlace } from "../commands/queue.js";
import { Unanswered } from "./ghfailure.js";
import { runGh, type GhRunner } from "./github.js";
import { sureOf, type T3, type T3Runner } from "./t3.js";

export { limitReaches, reportUnreached };

/** An action as `src/commands/board.ts` registers it: the JSON body in, the JSON reply out. */
export type BoardAction = (body: unknown, board?: () => Promise<BoardData | null>) => Promise<unknown>;

/** The longest reason or "waits for" the board records. */
export const WORDS_MAX = 500;

type Json = Record<string, unknown>;
const bodyOf = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** What a Go told and what it couldn't. */
export interface Told {
  readonly item: string;
  readonly kind: PauseTarget["kind"];
  readonly thread: string;
}
export interface GoReply {
  readonly ok: true;
  readonly braids: readonly string[];
  readonly told: readonly Told[];
  readonly failed: readonly (Told & { readonly reason: string })[];
  /** Threads the go text could not reach (they are also in `failed`) whose braid's coordinator got a go naming them instead (0156). */
  readonly viaCoordinator: readonly (Told & { readonly reason: string; readonly coordinator: string })[];
  /** The handle of the FYI request that shows the failures on the board; null when none failed or it couldn't be written. */
  readonly fyi: string | null;
  /** The providers whose limit pause stays after the Go. */
  readonly limits: readonly string[];
  /** Braids another hold keeps held: no go text went for them (0086/F). */
  readonly stillHeld: readonly string[];
  /** Released braids that are Done or Dropped: no go text and no place in the line, as `text` says (0097/M, 0190/N); absent when none is. */
  readonly finished?: readonly string[];
  /** Where each released braid of a programme stands in its line (0171); absent when none is. */
  readonly line?: readonly GoPlace[];
  /** What the board's toast says of them. */
  readonly text?: string;
  /** What the card of a click still tells the user once it is out. */
  readonly say?: string;
}

/** The records a Hold or a Go decides on: refused, in words, while the hold file is unreadable (0086/F). */
export function recordsFor(root: string, verb: string): readonly Pause[] {
  const { pauses, note } = knownPauses(root);
  if (pauses === null) {
    throw new NotNow(`${verb}: the hold file is unreadable, so nothing changed: ${note}. Repair the file, then try again`);
  }
  return pauses;
}

/** Which braid, programme, or all of the project's (Hold all and Go all, 0086/F) a body names; a refusal otherwise. */
export function targetOf(b: Json, verb: string): { readonly braid: string } | { readonly programme: string } | { readonly all: true } {
  if (b["all"] === true) {
    return { all: true };
  }
  if (typeof b["braid"] === "string" && /^\d{4}$/.test(b["braid"])) {
    return { braid: b["braid"] };
  }
  if (typeof b["programme"] === "string" && b["programme"] !== "") {
    return { programme: b["programme"] };
  }
  throw new UsageError(`${verb} needs { braid } (a braid number), { programme } (a programme's slug) or { all: true }`);
}

/** The cards of the later Holds that passed this click of the board's list (0204/C: `0412`, `pm/<slug>`, `all`); none for any other caller. */
export const laterOf = (b: Json): ReadonlySet<string> => new Set(Array.isArray(b["later"]) ? (b["later"] as string[]) : []);

/** The read plan of a programme (with its sprinters), refused when it isn't there or can't be read. */
function readOf(plans: readonly PlanRead[], slug: string, verb: string): PlanRead & { readonly plan: NonNullable<PlanRead["plan"]> } {
  const read = plans.find((p) => p.slug === slug);
  if (read === undefined || read.plan === null) {
    throw new UsageError(`${verb}: no readable plan for programme ${slug}`);
  }
  return { ...read, plan: read.plan };
}

/** A card the board shows finished for another reason than a drop: its PR may say so, which a hold asks GitHub again. */
const shownDone = (c: { readonly lane: string; readonly status: string }): boolean => c.status !== "Dropped" && (c.lane === "Done" || c.status === "Done");

/** Of these braids the board shows Done, those GitHub didn't answer for and nothing confirmed: a hold takes them as open. */
function silentOf(root: string, numbers: readonly string[], gh: GhRunner): ReadonlySet<string> {
  const braids = numbers.length === 0 ? [] : loadKnownBraids(root).filter((b) => numbers.includes(b.number));
  return new Set(braids.length === 0 ? [] : liveHolding(root, braids, gh).unanswered);
}

/** The part of a Hold's reply that names the braids held as if open; nothing when GitHub answered for all. */
function silentReply(braids: readonly string[]): { readonly unanswered?: readonly string[]; readonly text?: string; readonly say?: string } {
  const text = heldAsOpen(braids);
  return text === null ? {} : { unanswered: [...braids].sort(), text, say: text };
}

/** The time of the hold on the record, for the board's list: by it a click that waited knows which press made it. */
const madeAt = (made: string | undefined): { readonly made?: string } => (made === undefined || !onClick() ? {} : { made });

/** What a Hold all or a Go all has to say has no card: an FYI on the first of its braids, by number (0204/C). Only for a click, whose reply nobody reads. */
function sayAll(root: string, what: string, braids: readonly string[], say: string | undefined): void {
  const id = [...braids].sort()[0];
  if (say === undefined || id === undefined || !onClick()) {
    return;
  }
  try {
    openRequest(root, { id, kind: "look", text: what, context: say, at: new Date().toISOString(), thread: null });
  } catch {
    // The hold or the go is made; only the note of it isn't.
  }
}

/**
 * Hold (0086/E): `{ braid | programme | all, words, waitsFor? }`. `all` (0086/F) holds every braid of the project that the board's
 * `holdAll` view lists (not Done, with a started item or a running thread; one with a recorded hold keeps it and gets Hold all as its
 * second holder; one held only by a plan has its threads told and keeps the plan's hold). The reason is required. A braid that is Done, already held, or not on
 * the board is refused; so is a programme already held or with no open braid. Recorded as the user's hold with no thread of its own,
 * so the steerer tells every thread, the coordinator and the PM.
 */
export function holdAction(root: string, now: () => Date = () => new Date(), gh?: GhRunner, snapshot: () => T3 | undefined = () => undefined): BoardAction {
  return async (body, board) => {
    await primeHolds(root);
    const b = bodyOf(body);
    const target = targetOf(b, "hold");
    const words = text(b["words"]);
    const waits = text(b["waitsFor"]);
    if (words === "") {
      throw new UsageError("Hold: give a reason");
    }
    if (words.length > WORDS_MAX || waits.length > WORDS_MAX) {
      throw new UsageError(`Hold: the reason and "waits for" are at most ${WORDS_MAX} characters`);
    }
    const done = clickMade(root, "hold");
    if (done !== null) {
      if (b["over"] !== undefined && "programme" in target) {
        finishRelease(root, target.programme, done);
      }
      liftLines(root);
      return { ok: true };
    }
    const at = now();
    const plans = await readPlans(root).catch(() => []);
    const named = "braid" in target ? [target.braid] : [];
    const holds = holdsOf(recordsFor(root, "Hold"), plans, at, factsIn(root, named));
    const h: HoldInput = { words, who: "user", waitsFor: waits === "" ? null : waits, thread: "", at };
    // It passed a click that would have ended the hold still there (0204/C): a new hold, as if that click had been made (`Over`).
    const over = b["over"] === undefined ? undefined : (b["over"] as Over);
    if ("all" in target) {
      const view = (board === undefined ? null : await board())?.holdAll;
      if (view === undefined) {
        throw new NotNow("Hold all: the board has not read this project yet; try again");
      }
      // Every open braid, so an older braid on another machine, which knows no switch, reads each of them held too (0180). One the
      // board shows Done only by what GitHub didn't answer for is open too.
      const shown = (await board?.())?.braids ?? [];
      const silent = silentOf(root, shown.filter(shownDone).map((c) => c.id), holdGh(gh ?? runGh));
      const open = [...new Set([...(view.open ?? [...view.braids, ...view.under]), ...silent])];
      if ((over === undefined && factsIn(root, []).all !== null) || open.length === 0) {
        throw new UsageError(`Hold all: ${open.length === 0 ? "no open braid here to hold" : "it is on already; Go all releases it"}`);
      }
      const out = clickStep("hold", () => holdAll(root, open, h, over !== undefined));
      const { say, ...said } = silentReply([...out.held, ...out.joined].filter((b) => silent.has(b)));
      sayAll(root, "Hold all took braids as open", said.unanswered ?? [], say);
      return { ok: true, braids: out.held, kept: out.joined, limit: null, ...said, ...madeAt(factsIn(root, []).all?.hold.at) };
    }
    if ("braid" in target) {
      const data = board === undefined ? null : await board();
      const card = data?.braids.find((c) => c.id === target.braid);
      if (data !== null && card === undefined) {
        throw new UsageError(`Hold: no braid ${target.braid} on the board`);
      }
      // A card shown Done is asked about again: without GitHub's answer the braid is held as if open.
      const silent = card !== undefined && shownDone(card) ? silentOf(root, [target.braid], holdGh(gh ?? runGh)) : new Set<string>();
      if (!silent.has(target.braid) && (card?.lane === "Done" || (card !== undefined && finished(card.status)))) {
        throw new UsageError(`Hold: ${target.braid} is ${card?.status === "Dropped" ? "dropped" : "Done"}`);
      }
      // Under its programme's hold it may still get a hold of its own, which then outlives the programme's release.
      const old = holds.get(target.braid);
      if (old !== undefined && old.via === undefined && over === undefined) {
        throw new UsageError(`Hold: ${target.braid} is already held by ${holderOf(old)}; Go releases it`);
      }
      // Refused under the pauses lock too: two Holds at once can't overwrite each other.
      const despite = over?.only === undefined ? null : switchesBut(root, target.braid, plans, new Set(over.only), at);
      const { record, done: how } = clickStep("hold", () => holdBraid(root, target.braid, h, { refuseHeld: over === undefined, despite }));
      if (how === "held") {
        throw new UsageError(`Hold: ${target.braid} is already held by ${holderOf(record)}; Go releases it`);
      }
      return { ok: true, braids: [target.braid], kept: [], limit: record.limit?.provider ?? null, ...silentReply([...silent]), ...madeAt(record.at) };
    }
    const slug = target.programme;
    // A sprinter braid the board shows Done (its PR merged) is not held with its programme.
    const cards = (board === undefined ? null : await board())?.braids ?? [];
    const isDone = (c: (typeof cards)[number]): boolean => c.lane === "Done" || finished(c.status);
    const tied = new Set((plans.find((p) => p.slug === slug)?.sprinters ?? []).map((s) => s.braid));
    const hold = holdGh(gh ?? runGh);
    const silent = silentOf(root, cards.filter((c) => tied.has(c.id) && shownDone(c)).map((c) => c.id), hold);
    const read = readOf(markDone(plans, (n) => !silent.has(n) && cards.some((c) => c.id === n && isDone(c))), slug, "Hold");
    if (openBraids(read.plan, read.sprinters).length === 0) {
      throw new UsageError(`Hold: programme ${slug} has no open braid to hold`);
    }
    const t3 = snapshot();
    const anew = over === undefined ? undefined : { first: over.first, runs: (b: string) => t3?.status.state === "ok" && runningOf(b, t3).length > 0 };
    const out = clickStep("hold", () => holdProgramme(root, slug, h, { refuseHeld: over === undefined, anew, plans: [read], gh: hold }));
    await primeHolds(root);
    if (out.done === "already") {
      throw new UsageError(`Hold: programme ${slug} is already held; Go releases it`);
    }
    return { ok: true, braids: out.braids, kept: out.own.map((p) => p.braid), limit: null, ...silentReply([...new Set([...out.unanswered, ...out.braids.filter((b) => silent.has(b))])]), ...madeAt(out.hold.since) };
  };
}

/** The PM threads of the board's programmes, for `pmsOf`. */
const pmThreads = (data: BoardData | null): PmThread[] => (data?.programmes ?? []).flatMap((p) => (p.thread === null || !livePm(p) ? [] : [{ thread: p.thread, braids: p.braids }]));

/** Whom the go of a released hold is for: the threads told of it (not one whose send failed), the braid's coordinator, and each PM of the braid. */
function goFor(p: Pause, snapshot: T3 | undefined, data: BoardData | null, pmOfProgramme: string | null): { readonly threads: readonly PauseTarget[]; readonly pms: readonly string[] } {
  const bad = new Set(p.replies?.failed ?? []);
  const coordinator = snapshot?.coordinators?.get(p.braid) ?? snapshot?.idleCoordinators?.get(p.braid);
  const threads: PauseTarget[] = [...(p.targets ?? []).filter((t) => t.kind !== "pm" && !bad.has(t.thread))];
  if (coordinator !== undefined && snapshot?.states?.get(coordinator.id) !== "archived" && !threads.some((t) => t.thread === coordinator.id)) {
    threads.unshift({ thread: coordinator.id, kind: "coordinator", item: p.braid });
  }
  const pms = [
    ...(p.targets ?? []).filter((t) => t.kind === "pm" && !bad.has(t.thread)).map((t) => t.thread),
    ...(pmOfProgramme === null ? [] : [pmOfProgramme]),
    ...(snapshot === undefined ? [] : pmsOf(p.braid, snapshot, pmThreads(data), "").map((t) => t.thread)),
  ];
  return { threads, pms: [...new Set(pms)] };
}

/**
 * Before these holds are released, everybody their go is for is owed it (0204/C), also a thread that was told of no hold, as it recorded it
 * itself: a board killed after that write sends what this release didn't. Returns how to take back what it added, for a release that isn't made.
 */
export function oweAll(root: string, held: readonly Pause[], snapshot: T3 | undefined, data: BoardData | null, pmOfProgramme: string | null = null): () => void {
  const owed = new Set(owedGoes(root).map((o) => `${o.braid} ${o.thread}`));
  const add = held.flatMap((p): Owed[] => {
    const { threads, pms } = goFor(p, snapshot, data, pmOfProgramme);
    return [...threads.map((t) => ({ braid: p.braid, thread: t.thread, kind: t.kind, item: t.item })), ...pms.map((thread) => ({ braid: p.braid, thread, kind: "pm" as const, item: p.braid }))];
  }).filter((o) => !owed.has(`${o.braid} ${o.thread}`));
  if (add.length > 0) {
    oweGo(root, add, false);
  }
  return () => add.forEach((o) => settleOwed(root, [o.braid], o.thread));
}

/**
 * The go texts of these released holds (0086/E), sent through the seam: each counted thread that was told of the hold (not one whose
 * send failed) and the braid's coordinator get theirs; each PM, the programme's or the one whose plan lists the braid, one text, unless
 * it is the PM's own thread that releases them (`caller`): the command's output says the same.
 */
export async function sendGo(t3: T3Runner, root: string, released: readonly Pause[], programme: string | null, snapshot: T3 | undefined, data: BoardData | null, pmOfProgramme: string | null, stays: readonly string[] = [], held: ReadonlySet<string> = new Set(), gh?: GhRunner, backlog: false | { readonly who: "user" | null } = false, placed?: readonly GoPlace[], caller: string | null = null): Promise<GoReply> {
  // A braid another hold still holds (its programme's, Hold all's) stays held, so nobody is told they are free (0086/F).
  const holds = (p: Pause): boolean => held.has(p.braid);
  // Any release tells a never started braid to start nothing, and wakes nobody for a Done or Dropped one (0182, 0097/M, 0190/N).
  const idle = backlog ? new Map<string, Idle>() : idleBraids(root, released.map((p) => p.braid), gh);
  // A finished braid has nothing to start: no go text and no place in the line, and the reply says why.
  const over = released.filter((p) => !holds(p) && (idle.get(p.braid) === "done" || idle.get(p.braid) === "dropped")).map((p) => p.braid);
  const gone = released.filter((p) => !holds(p) && !over.includes(p.braid));
  for (const braid of over) {
    try {
      dropFromLine(root, braid);
    } catch {
      // The hold is cleared already; a line that can't be written keeps the braid, and the next take passes a finished one.
    }
  }
  const stillHeld = [...new Set([...stays, ...released.filter(holds).map((p) => p.braid)])];
  const told: Told[] = [];
  const failed: (Told & { reason: string })[] = [];
  const via: (Told & { reason: string; coordinator: string })[] = [];
  const send = async (t: Told, words: string, braids: readonly string[]): Promise<boolean> => {
    // A hold file that stops reading while the go texts go out (0086/F): no further one is sent, and the reply says so.
    if (knownPauses(root).pauses === null) {
      failed.push({ ...t, reason: "the hold file is unreadable" });
      return false;
    }
    // One retry inside `deliver`; a thread that still can't be reached is reported, never silently dropped. An archived one never can be, so nothing is sent.
    const out = snapshot?.states?.get(t.thread) === "archived" ? { ok: false as const, reason: ARCHIVED } : await deliver(t3, root, t.thread, words);
    if (out.ok) {
      told.push(t);
    } else {
      failed.push({ ...t, reason: out.reason });
    }
    // Told, or reported as not told: nothing more is owed to it.
    settleOwed(root, braids, t.thread);
    return out.ok;
  };
  // Back in the line before anyone is told, so each text can say where (0171, decision 8). A line that can't be read or written
  // never stops the go: the hold is already cleared.
  let line: readonly GoPlace[] = placed ?? [];
  try {
    line = backlog || placed !== undefined ? line : placeForGo(root, gone.map((p) => p.braid), gh === undefined ? {} : { gh });
  } catch {
    line = [];
  }
  const pms = new Map<string, string[]>();
  const done = new Set<string>();
  for (const p of gone) {
    const place = line.find((l) => l.braid === p.braid);
    const { threads, pms: theirs } = goFor(p, snapshot, data, pmOfProgramme);
    // A limit pause kept under the hold stays: only the threads its own resume reaches are told to wait for it; the others go on.
    const waits = limitReaches(p.limit);
    const lost: (Told & { reason: string })[] = [];
    for (const t of threads) {
      if (!done.has(t.thread)) {
        done.add(t.thread);
        const at = { item: t.item, kind: t.kind, thread: t.thread };
        const limit = waits.has(t.thread) ? (p.limit?.provider ?? null) : null;
        // A braid back in the line: its coordinator starts nothing until the PM's continue; a held agent finishes its step (0171).
        const words = backlog ? backlogText(p.braid, backlog.who) : releasedText(p.braid, t, { limit, unstarted: idle.get(p.braid) === "unstarted", line: place ?? null });
        if (!(await send(at, words, [p.braid])) && t.kind !== "coordinator") {
          lost.push({ ...at, reason: failed[failed.length - 1]?.reason ?? "t3 failed" });
        }
      }
    }
    // A worker or child thread the go couldn't reach: the braid's coordinator gets a go naming it, so the item doesn't wait unnoticed (0156).
    const head = threads.find((t) => t.kind === "coordinator")?.thread;
    if (!backlog && lost.length > 0 && head !== undefined && !failed.some((f) => f.thread === head)) {
      const names = lost.map((l) => `${l.item} (thread ${l.thread})`).join(", ");
      const note = `${GO_HEAD}the user: braid ${p.braid}'s hold is released, but the go text could not reach ${names}. Check ${lost.length === 1 ? "that thread" : "those threads"} and resume the work (a worker whose thread is archived needs a new one).`;
      if (await send({ item: p.braid, kind: "coordinator", thread: head }, note, [])) {
        via.push(...lost.map((l) => ({ ...l, coordinator: head })));
      }
    }
    for (const pm of theirs) {
      pms.set(pm, [...(pms.get(pm) ?? []), p.braid]);
    }
  }
  // Every freed braid Done: its PM still hears of the release.
  if (programme !== null && !backlog && pmOfProgramme !== null && gone.length === 0 && released.some((p) => !holds(p))) {
    pms.set(pmOfProgramme, []);
  }
  for (const [pm, braids] of pms) {
    const all = [...new Set(braids)].sort();
    if (sameThread(pm, caller)) {
      settleOwed(root, all, pm);
      continue;
    }
    const limited = gone.flatMap((p) => (all.includes(p.braid) && p.limit?.provider != null ? [{ braid: p.braid, provider: p.limit.provider }] : []));
    await send({ item: braids.join(",") || `pm/${programme ?? ""}`, kind: "pm", thread: pm }, backlog ? pmBacklogText(all, backlog.who) : pmGoText(all, programme, "user", limited, line.filter((l) => all.includes(l.braid))), all);
  }
  // What else was owed for the freed braids (a thread this go doesn't name) is over too, unless the hold file stopped reading.
  if (knownPauses(root).pauses !== null) {
    const freed = released.filter((p) => !holds(p));
    // A thread whose hold text failed isn't named above: it stays owed, so the board sends it the go.
    const missed = new Set(freed.flatMap((p) => (p.replies?.failed ?? []).map((thread) => `${p.braid} ${thread}`)));
    settleOwed(root, freed.map((p) => p.braid), null, false, (o) => missed.has(`${o.braid} ${o.thread}`));
  }
  const fyi = reportUnreached(root, { failed, viaCoordinator: via }, [...pms].find(([, braids]) => braids.includes(failed[0]?.item.slice(0, 4) ?? ""))?.[0] ?? pmOfProgramme);
  const say = over.map((b) => `${b} is ${idle.get(b) === "dropped" ? "dropped" : "done"}: its hold is cleared, nothing to start`).join(" · ");
  const said = [
    ...(say === "" ? [] : [say]),
    ...line.map((l) => (l.place === null ? `${l.braid} could not be put back in the queue: ${l.error ?? "unknown"}` : `${l.braid} is back in the queue at place ${l.place}`)),
  ].join(" · ");
  return { ok: true, ...(over.length === 0 ? {} : { finished: over }), ...(line.length === 0 ? {} : { line }), ...(said === "" ? {} : { text: said }), ...(say === "" ? {} : { say }), braids: released.map((p) => p.braid), stillHeld, told, failed, viaCoordinator: via, fyi, limits: [...new Set(gone.flatMap((p) => (p.limit?.provider == null ? [] : [p.limit.provider])))] };
}

/** A Go puts these braids back in the line by their PRs: refused before anything is lifted when GitHub doesn't answer for them. */
function decidable(root: string, braids: readonly string[], gh: GhRunner | undefined): void {
  liveDeciding(root, loadKnownBraids(root).filter((b) => braids.includes(b.number)), gh);
}

const NOTHING: GoReply = { ok: true, braids: [], told: [], failed: [], viaCoordinator: [], fyi: null, limits: [], stillHeld: [] };

/**
 * Go (0086/E): `{ braid | programme | all }`. `all` (Go all, 0086/F) clears only the holds Hold all made. A braid's Go
 * clears its own hold; one held only by a switch is refused, naming the choices, unless `only` lets just it run while the switch stays on
 * (0180). A programme's Go ends its one hold, with `first` at the front of its line. A limit pause kept under a hold goes back and stays.
 */
export function goAction(root: string, t3: T3Runner, snapshot: () => T3 | undefined, now: () => Date = () => new Date(), gh?: GhRunner): BoardAction {
  return async (body, board) => {
    await primeHolds(root);
    const target = targetOf(bodyOf(body), "go");
    // Released by an earlier try of this click, which was cut off before it could say so: what is still owed to the agents, the click's tell sends.
    const made = clickMade(root, "release");
    if (made !== null) {
      if ("programme" in target) {
        finishRelease(root, target.programme, made);
        await primeHolds(root);
      }
      return NOTHING;
    }
    const at = now();
    const b = bodyOf(body);
    const later = laterOf(b);
    if ("programme" in target && later.has(`pm/${target.programme}`)) {
      return NOTHING; // the later Hold of it took its place in the line's change too
    }
    const plans = await readPlans(root).catch(() => []);
    const records = recordsFor(root, "all" in target ? "Go all" : "Go");
    const data = board === undefined ? null : await board();
    const open = "braid" in target ? [target.braid] : (data?.braids ?? []).filter((c) => c.lane !== "Done" && !finished(c.status)).map((c) => c.id);
    const holds = holdsOf(records, plans, at, factsIn(root, open));
    // Under a later Hold nobody is free.
    const stays = "braid" in target ? later.size > 0 : later.has("all");
    const frees = [...holds.values()].filter((p) => !stays && ("all" in target ? p.via === "all" : "braid" in target ? p.braid === target.braid && (b["only"] === true || p.heldAll === undefined) : p.via === "programme" && p.programme === target.programme && p.heldAll === undefined));
    const undo = oweAll(root, frees, snapshot(), data, "programme" in target ? (data?.programmes.find((p) => p.slug === target.programme)?.thread ?? null) : null);
    // The running board leaves the go texts of these to this action; its claim ends with it (0190/L).
    const claim = claimOwed(root, "braid" in target ? [target.braid] : null);
    try {
      return await release();
    } catch (error) {
      if (clickMade(root, "release") === null) {
        undo();
      }
      throw error;
    } finally {
      claim.done();
    }
    async function release(): Promise<GoReply> {
      if ("all" in target) {
        // Who was held by it, with whom the board told, as it was before: some have no record of their own.
        const under = [...holds.values()].filter((p) => p.via === "all" || p.heldAll !== undefined);
        const place = (which: (p: Pause) => boolean): readonly GoPlace[] => lineFirst(root, under.filter((p) => which(p) && switchesOver(root, p.braid, plans, at)?.programme == null).map((p) => p.braid), gh);
        if (later.has("all")) {
          // Held anew by a later Hold all: only the places of those it freed; one let run despite it had none to come back to.
          const ran = factsIn(root, open).despite;
          place((p) => p.via === "all" && ran.get(p.braid)?.has(HOLD_ALL) !== true);
          return NOTHING;
        }
        knowsHeads(root, under.map((p) => p.braid), snapshot(), "Go all");
        decidable(root, under.map((p) => p.braid), gh);
        const placed = place((p) => p.via === "all" || later.has(p.braid));
        if (!clickStep("release", () => goAll(root)).on) {
          throw new UsageError("Go all: no hold made by Hold all here");
        }
        const still = stillHeld(root, under, readPlansSync(root), at);
        const { say, ...out } = await sendGo(t3, root, under.filter((p) => p.via === "all"), null, snapshot(), data, null, under.filter((p) => p.via !== "all" && still.has(p.braid)).map((p) => p.braid), still, gh, false, placed);
        sayAll(root, "Go all cleared the holds of finished braids", out.finished ?? [], say);
        return out;
      }
      if ("braid" in target) {
        const h = holds.get(target.braid);
        if (h === undefined) {
          throw new UsageError(`Go: ${target.braid} is not held${records.some((p) => p.braid === target.braid && reasonOf(p) === "limit") ? "; it is paused for a limit (Resume now)" : ""}`);
        }
        if (later.has(target.braid)) {
          // A later Hold of the braid stays: what is left is its place, or that it has none (that Hold wrote what an "Only" lets it run despite).
          if (b["only"] === true) {
            clickStep("line", () => dropFromLine(root, target.braid));
          } else if (switchesBut(root, target.braid, plans, later, at) === null) {
            lineFirst(root, [target.braid], gh);
          }
          return NOTHING;
        }
        knowsHeads(root, [target.braid], snapshot(), "Go");
        if (b["only"] === true) {
          const out = letOnly(root, target.braid, at, gh, later);
          await primeHolds(root);
          // It runs now: no place in the line for its go text.
          return sendGo(t3, root, [out.gone], null, snapshot(), data, null, [], stillHeld(root, [out.gone], readPlansSync(root), at), gh, false, []);
        }
        const over = h.via === undefined ? null : switchesOver(root, target.braid, plans, at);
        if (over !== null) {
          // The page asks which is meant ({ only } or { programme, first }); a plain Go never guesses (0180).
          throw new UsageError(`Go: ${askWhich(target.braid, over)}`);
        }
        // Placed only when this Go frees it: another hold over it keeps it where it is.
        const placed = switchesBut(root, target.braid, plans, later, at) === null ? lineFirst(root, [target.braid], gh) : [];
        // Nothing to place: its PRs still decide what it is told. A place's own read has refused already.
        if (placed.length === 0) {
          decidable(root, [target.braid], gh);
        }
        const gone = clickStep("release", () => goBraid(root, target.braid, plans));
        if (gone === null) {
          throw new UsageError(`Go: ${target.braid} is not held`);
        }
        return sendGo(t3, root, [gone], null, snapshot(), data, null, [], stillHeld(root, [gone], readPlansSync(root), at), gh, false, placed);
      }
      const slug = target.programme;
      const first = b["first"];
      if (first !== undefined && (typeof first !== "string" || !/^\d{4}$/.test(first))) {
        throw new UsageError("Go: first is a braid number like 0310");
      }
      const t3Now = snapshot();
      const out = clickStep("release", () => releaseProgramme(root, slug, { t3: t3Now, first, gh, now: at, since: later }));
      await primeHolds(root);
      if (out === null) {
        throw new UsageError(`Go: programme ${slug} is not held`);
      }
      const pm = data?.programmes.find((p) => p.slug === slug)?.thread ?? out.pm;
      return sendGo(t3, root, out.gone, slug, t3Now, data, pm, out.stays, new Set(out.stays), gh, false, out.line);
    }
  };
}

/**
 * Refuses a release of braids whose coordinator the snapshot doesn't show while T3 wasn't asked about every thread of theirs (`sureOf`): a
 * sprinter, recorded and not listed, may be the coordinator the go text is for.
 */
export function knowsHeads(root: string, braids: readonly string[], t3: T3 | undefined, verb: string): void {
  const not = t3?.status.state !== "ok" ? [] : braids.filter((b) => t3.coordinators?.has(b) !== true && t3.idleCoordinators?.has(b) !== true && !sureOf(t3, root, b));
  if (not.length > 0) {
    throw new NotNow(`${verb}: nothing was released: ${askAgain(not)}`);
  }
}

/**
 * The line written while the braids are still held (0190/L), so whoever sees a hold gone reads their places too. A line that can't
 * be read or written never stops the go; GitHub not answering for a braid to place refuses it, with nothing lifted (0097/M).
 */
export function lineFirst(root: string, braids: readonly string[], gh?: GhRunner): readonly GoPlace[] {
  try {
    return braids.length === 0 ? [] : clickStep("line", () => placeForGo(root, braids, gh === undefined ? {} : { gh }));
  } catch (error) {
    if (error instanceof Unanswered || onClick()) {
      throw error;
    }
    return [];
  }
}
