// The board tells a programme's PM when the line changes (0162/H, docs/board.md "The queue wake"): at each refresh of a running
// board, a braid newly in the line of `pm/<slug>` (or the line reordered) while the programme has a free slot gets the PM's thread one
// short message, so a braid the user queues starts at once instead of at the PM's next wake. The memory is the last line the board saw
// in this run: the first sight of a programme is the baseline, so a board start wakes nobody, and one change wakes once. A take, a
// start or an unqueue only removes braids and wakes nobody; the PM's own change (its commit subject ends with `BY_PM`) wakes nobody;
// no free slot, a held programme or an archived PM thread: nothing is sent and the change is kept as seen. As the wake: send first,
// record after; a failed send is tried again at the next refresh. No board running: nothing is sent, and the PM reads the line at its next wake.
import { gitAsync } from "../braids/gitio.js";
import { BY_PM } from "../braids/planqueue.js";
import { entryId } from "../braids/plan.js";
import type { T3Runner } from "./t3.js";
import type { Waker } from "./wake.js";

/** What changed in a line: the braids that joined it, and whether the braids that stayed changed their order. */
export function lineChange(before: readonly string[], after: readonly string[]): { readonly added: readonly string[]; readonly reordered: boolean } {
  const added = after.filter((b) => !before.includes(b));
  const kept = (line: readonly string[], of: readonly string[]): string[] => line.filter((b) => of.includes(b));
  const a = kept(before, after);
  const b = kept(after, before);
  return { added, reordered: a.some((x, i) => x !== b[i]) };
}

/** The one line the PM gets: what was queued where (or that the line was reordered), the braid now first, and that a slot is free. */
export function queueMessage(slug: string, after: readonly string[], change: ReturnType<typeof lineChange>): string {
  const first = after[0] ?? "";
  const free = "a slot is free";
  if (change.added.length === 1) {
    const braid = change.added[0] ?? "";
    return `Queue: ${braid} queued at place ${after.indexOf(braid) + 1} of pm/${slug}; ${free}.${first === braid ? "" : ` First in line: ${first}.`}`;
  }
  if (change.added.length > 1) {
    return `Queue: ${change.added.join(", ")} queued in pm/${slug}; ${free}. First in line: ${first}.`;
  }
  return `Queue: the line of pm/${slug} was reordered; first in line: ${first}; ${free}.`;
}

export function queueWaker(t3: T3Runner): Waker {
  /** The last line seen per programme in this run. */
  const seen = new Map<string, readonly string[]>();
  return async ({ root, good }, _at, warn) => {
    const cards = new Map(good.board.programmes.map((c) => [c.slug, c]));
    for (const read of good.sig.plans ?? []) {
      const plan = read.plan;
      if (plan === null || plan.state === "done" || plan.state === "stopped") {
        seen.delete(read.slug);
        continue;
      }
      const after = plan.queue.map(entryId);
      const before = seen.get(read.slug);
      if (before === undefined) {
        seen.set(read.slug, after);
        continue;
      }
      const change = lineChange(before, after);
      if (change.added.length === 0 && !change.reordered) {
        seen.set(read.slug, after);
        continue;
      }
      const card = cards.get(read.slug);
      const thread = plan.thread;
      const free = card !== undefined && card.limit !== null && card.running < card.limit && card.held === null && !card.paused;
      const subject = (await gitAsync(root, ["log", "-1", "--format=%s", read.branch])).stdout.trim();
      if (thread === null || !free || subject.endsWith(BY_PM) || good.t3.states?.get(thread) === "archived") {
        seen.set(read.slug, after);
        continue;
      }
      const out = await t3(root, ["thread", "send", thread, queueMessage(read.slug, after, change)]);
      if (out.queued === true) {
        continue;
      }
      if (out.error !== undefined || out.status !== 0) {
        const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
        warn(`the queue wake of pm/${read.slug} failed (${why}); retrying at each refresh`, `queue wake ${read.slug}`);
        continue;
      }
      seen.set(read.slug, after);
    }
  };
}
