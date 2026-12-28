// The moves off a hold (0170/D): Queue and To backlog on a Held card, and `braid backlog` of a held braid. Each lifts the braid's own
// hold as Go does and tells the threads; the queue or the record is written first, while the braid is still held, so a write that
// fails leaves it held and nothing resumed.
import { parse, str } from "../commands/args.js";
import { backlogCommand, recordHeldBacklog } from "../commands/moves.js";
import { dropFromLine, queueHeld } from "../commands/queue.js";
import { saidAs, UsageError } from "../commands/usage-error.js";
import { clickMade, clickStep } from "../braids/gitbranch.js";
import { goBraid, holdsAt, stillHeld } from "../braids/holds.js";
import { claimOwed, type Pause } from "../braids/pauses.js";
import { knowsHeads, oweAll, recordsFor, sendGo } from "./holding.js";
import { readPlansSync } from "./plans.js";
import type { BoardData } from "./model.js";
import type { GhRunner } from "./github.js";
import { runT3, type T3, type T3Runner } from "./t3.js";
import type { SignIn } from "../t3/live.js";
import { defaultSignIn, readSnapshot } from "../t3/read.js";

/**
 * The hold of its own that a board move can lift, or null: not held, or held only by a switch (its programme's hold, Hold all), which the
 * move leaves on: the braid keeps its place or goes to the backlog as any other. Refused under Hold all, unless that was made after the
 * move (`under`), and over a limit pause.
 */
export function liftable(root: string, braid: string, verb: string, toBacklog: boolean, under = false): Pause | null {
  recordsFor(root, verb);
  const held = holdsAt(root, readPlansSync(root), [braid]).get(braid);
  if (held === undefined || held.via !== undefined) {
    return null;
  }
  if (held.heldAll !== undefined && !under) {
    throw new UsageError(`${verb}: Hold all also holds ${braid}; Go all first; nothing changed`);
  }
  if (toBacklog && held.limit !== undefined) {
    throw new UsageError(`${verb}: ${braid} is also paused for a usage limit; resume it first (braid resume ${braid} --limit); nothing changed`);
  }
  return held;
}

interface Lift {
  readonly t3: T3Runner;
  readonly snapshot: T3 | undefined;
  readonly data: BoardData | null;
  readonly gh?: GhRunner | undefined;
}
/** A move that a later Hold passed (0204/C): made as any other, and the hold stays. */
export type Stays = "stays";

/** Releases the hold and sends the texts, as Go does; `backlog` words them for a braid that went to the backlog, and says who sent it there. */
async function release(root: string, braid: string, lift: Lift, backlog: false | { readonly who: "user" | null }) {
  const held = holdsAt(root, readPlansSync(root), [braid]).get(braid);
  const undo = oweAll(root, held === undefined || held.heldAll !== undefined ? [] : [held], lift.snapshot, lift.data);
  const claim = claimOwed(root, [braid]);
  try {
    const gone = clickStep("release", () => goBraid(root, braid, readPlansSync(root)));
    if (gone === null) {
      throw new UsageError(`${braid} is not held any more; its place was written`);
    }
    // Its programme may still hold it: then nobody is told to go.
    return await sendGo(lift.t3, root, [gone], null, lift.snapshot, lift.data, null, [], stillHeld(root, [gone], readPlansSync(root)), lift.gh, backlog);
  } catch (error) {
    if (clickMade(root, "release") === null) {
      undo();
    }
    throw error;
  } finally {
    claim.done();
  }
}

/** Held card → Queue: into the line at `at` (or the end, or where it already is), then released. */
export async function queueFromHeld(root: string, braid: string, at: number | undefined, lift: Lift, hold?: Stays): Promise<string> {
  if (hold === undefined) {
    knowsHeads(root, [braid], lift.snapshot, "Queue");
  }
  if (clickMade(root, "line") === null) {
    clickStep("line", () => queueHeld(root, braid, at, lift.gh === undefined ? {} : { gh: lift.gh }));
  }
  if (hold !== undefined) {
    return `${braid} is in the line, still held`;
  }
  const out = await release(root, braid, lift, false);
  return `${braid} released. ${out.text ?? ""}${failedNote(out.failed.length)}`.trim();
}

/**
 * Held card → To backlog: the backlog event, out of the line, then released. `who` null (`braid backlog`, which a user or an agent
 * runs) names nobody in the texts. A step that fails after the event says what was done: a retry completes the rest.
 */
export async function backlogFromHeld(root: string, braid: string, thread: string | null, who: "user" | null, lift: Lift, hold?: Stays): Promise<string> {
  if (hold === undefined) {
    knowsHeads(root, [braid], lift.snapshot, "To backlog");
  }
  if (clickMade(root, "backlog") === null) {
    clickStep("backlog", () => recordHeldBacklog(root, braid, thread, lift.gh));
  }
  let step = "it could not be taken out of the line, and it is still held";
  try {
    if (clickMade(root, "line") === null) {
      clickStep("line", () => dropFromLine(root, braid));
    }
    if (hold !== undefined) {
      return `${braid} is in the backlog, still held`;
    }
    step = "its hold could not be released";
    const out = await release(root, braid, lift, { who });
    return `${braid} is in the backlog: its hold is released${failedNote(out.failed.length)}`;
  } catch (error) {
    const why = error instanceof Error ? error.message.split("\n")[0] : String(error);
    throw saidAs(error, `${braid} is recorded as Backlog, but ${step}: ${why}. Do To backlog again to finish.`);
  }
}

const failedNote = (n: number): string => (n === 0 ? "" : ` · ${n} thread${n === 1 ? "" : "s"} could not be told`);

/** `braid backlog <id>`: a held braid goes through `backlogFromHeld` (release, out of the line, backlog), every other item as before. */
export async function backlogAny(root: string, args: readonly string[], o: { readonly t3?: T3Runner; readonly gh?: GhRunner; readonly signIn?: SignIn | null } = {}): Promise<{ stdout: string; stderr: string }> {
  // Parsed as `backlogCommand` parses, so both forms of `--thread` are taken; what it would refuse is left to it.
  const { positionals, values } = parse("braid backlog", args, { thread: { type: "string" } });
  const thread = str(values, "thread") ?? null;
  const id = positionals.length === 1 && /^\d{1,4}$/.test(positionals[0] ?? "") ? (positionals[0] ?? "").padStart(4, "0") : null;
  if (id === null || thread === "" || thread?.startsWith("-") === true || liftable(root, id, "To backlog", true) === null) {
    return backlogCommand(root, args, o.gh === undefined ? {} : { gh: o.gh });
  }
  const run = o.t3 ?? runT3;
  // Over the sign-in first, as the other commands read (0097/A); a test with its own runner has none.
  const t3 = await readSnapshot(root, { run, signIn: defaultSignIn(o.signIn, o.t3) });
  const text = await backlogFromHeld(root, id, thread, null, { t3: run, snapshot: t3.status.state === "ok" ? t3 : undefined, data: null, gh: o.gh });
  return { stdout: `${text}\n`, stderr: "" };
}
