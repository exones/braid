// The moves off a hold (0170/D): Queue and To backlog on a Held card, and `braid backlog` of a held braid. Each lifts the braid's own
// hold as Go does and tells the threads; the queue or the record is written first, while the braid is still held, so a write that
// fails leaves it held and nothing resumed.
import { backlogCommand, recordHeldBacklog } from "../commands/moves.js";
import { dropFromLine, queueHeld } from "../commands/queue.js";
import { UsageError } from "../commands/usage-error.js";
import { goBraid, holdsOf, planHeldOf, releasedIn } from "../braids/holds.js";
import type { Pause } from "../braids/pauses.js";
import { recordsFor, sendGo } from "./holding.js";
import { readPlansSync } from "./plans.js";
import type { BoardData } from "./model.js";
import type { GhRunner } from "./github.js";
import { readT3, runT3, type T3, type T3Runner } from "./t3.js";

/** The hold of a braid that a board move can lift, or null when it isn't held; refused when another hold would keep it held. */
export function liftable(root: string, braid: string, verb: string, toBacklog: boolean): Pause | null {
  const held = holdsOf(recordsFor(root, verb), readPlansSync(root), new Date(), releasedIn(root)).get(braid);
  if (held === undefined) {
    return null;
  }
  if (held.fromPlan === true) {
    throw new UsageError(`${verb}: ${braid} is held by programme ${held.programme ?? ""}'s plan; release it with the programme's Go; nothing changed`);
  }
  if (held.heldAll !== undefined) {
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

/** Releases the hold and sends the texts, as Go does; `backlog` words them for a braid that went to the backlog. */
async function release(root: string, braid: string, lift: Lift, backlog: boolean) {
  const gone = goBraid(root, braid);
  if (gone === null) {
    throw new UsageError(`${braid} is not held any more; its place was written`);
  }
  const byPlan = planHeldOf(recordsFor(root, "Go"), readPlansSync(root), new Date(), releasedIn(root));
  return sendGo(lift.t3, root, [gone], null, lift.snapshot, lift.data, null, [], byPlan, lift.gh, backlog);
}

/** Held card → Queue: into the line at `at` (or the end, or where it already is), then released. */
export async function queueFromHeld(root: string, braid: string, at: number | undefined, lift: Lift): Promise<string> {
  queueHeld(root, braid, at, lift.gh === undefined ? {} : { gh: lift.gh });
  const out = await release(root, braid, lift, false);
  return `${braid} released. ${out.text ?? ""}${failedNote(out.failed.length)}`.trim();
}

/** Held card → To backlog: the backlog event, out of the line, then released. */
export async function backlogFromHeld(root: string, braid: string, thread: string | null, lift: Lift): Promise<string> {
  recordHeldBacklog(root, braid, thread, lift.gh);
  dropFromLine(root, braid);
  const out = await release(root, braid, lift, true);
  return `${braid} is in the backlog: its hold is released${failedNote(out.failed.length)}`;
}

const failedNote = (n: number): string => (n === 0 ? "" : ` · ${n} thread${n === 1 ? "" : "s"} could not be told`);

/** `braid backlog <id>`: a held braid goes through `backlogFromHeld` (release, out of the line, backlog), every other item as before. */
export async function backlogAny(root: string, args: readonly string[], o: { readonly t3?: T3Runner; readonly gh?: GhRunner } = {}): Promise<{ stdout: string; stderr: string }> {
  const i = args.indexOf("--thread");
  const thread = i === -1 ? null : (args[i + 1] ?? null);
  const rest = i === -1 ? args : args.filter((_, k) => k !== i && k !== i + 1);
  const id = rest.length === 1 && /^\d{1,4}$/.test(rest[0] ?? "") ? (rest[0] ?? "").padStart(4, "0") : null;
  if (id === null || (i !== -1 && thread === null) || liftable(root, id, "To backlog", true) === null) {
    return backlogCommand(root, args, o.gh === undefined ? {} : { gh: o.gh });
  }
  const run = o.t3 ?? runT3;
  const t3 = await readT3(root, { run });
  const text = await backlogFromHeld(root, id, thread, { t3: run, snapshot: t3.status.state === "ok" ? t3 : undefined, data: null, gh: o.gh });
  return { stdout: `${text}\n`, stderr: "" };
}
