// What takes a place (0135/C), from one project's snapshot. Pure.
//
// A place is taken by a story or strand from its first worker's launch until its PR is merged, closed or waits only for the user,
// while an agent or a check runs for it or a sign of its own work is under 24 hours old (0135/L); without one it is quiet and takes none.
// Its reviews, fix rounds and CI use the same place, so a worker and its reviewer never count as two. Coordinators, PMs, researchers
// and checkers take none, nor does an item on hold, dropped or back in its programme's line.
import type { Good } from "../board/feed.js";
import type { BraidCard, StrandCard } from "../board/model.js";
import { roleLines, type ModelLine } from "../braids/limits.js";
import { childRole, type ReviewRecord } from "../braids/reviews.js";
import { eventTimes, STALE_MS } from "../braids/stale.js";
import type { Item } from "../braids/store.js";
import type { TakenPlace } from "./places.js";

/** What the count reads of a project's snapshot. */
export type PlaceSource = Pick<Good, "braids" | "github" | "t3" | "board"> & { readonly sig: Pick<Good["sig"], "lifecycle"> };

/** A started item: it takes a place, or is quiet. */
export interface CountedItem extends TakenPlace {
  /** The provider its worker runs on. */
  readonly provider: string | null;
  readonly quiet: boolean;
}

/** Why a snapshot can't be counted; null when it can: agents come from T3, a merged or waiting PR from GitHub. */
export function uncountable(good: Pick<Good, "github" | "t3">): string | null {
  if (good.t3.status.state !== "ok") {
    return "T3 can't be read";
  }
  // A board's first reads ask T3 about some of the recorded threads only (0097).
  if ((good.t3.unasked?.size ?? 0) > 0) {
    return "T3 hasn't been asked about every thread yet";
  }
  return good.github.status.state === "ok" || good.github.status.absent === true ? null : "GitHub can't be read";
}

/** Whether the item's open PR waits only for the user: nobody works on it, no check runs, and what is asked is asked of the user. */
const onlyTheUser = (c: BraidCard | StrandCard): boolean =>
  c.pr?.state === "open" && !c.running && c.activity === null && c.lane === "Waiting" && c.need !== null && c.need.verb === "asked" && c.need.kind !== "look";

/**
 * The started items of one project, those that take a place and the quiet ones. `records` are the project's launch records (`braid launch
 * --child`, `braid review`); `lines` its model lines, for a worker T3 gives no provider for; `logged` gives the times of an item's log
 * entries. The signs of work are the item's own: a launch, a run of its worker or reviewer, a commit on its branch, an event on the
 * record, a log entry. One that can't be read (NaN) counts as recent, and so does one in the future (the clock was set back).
 */
export function takenIn(project: string, good: PlaceSource, records: readonly ReviewRecord[], lines: readonly ModelLine[], now: number, logged: (item: Item) => readonly number[]): CountedItem[] {
  return good.board.braids.flatMap((b) => {
    // A limit pause (`pause` without `hold`) stops the agents for a while; the work keeps its place.
    if (b.lane === "Done" || b.lane === "Queued" || b.pause?.hold !== undefined || b.heldWith !== undefined || (b.lane === "Held" && (b.pause === null || b.heldFrom === "Queued"))) {
      return [];
    }
    const braid = good.braids.find((x) => x.number === b.id);
    // The time under a limit pause is no quiet time of the item.
    const until = b.pause === null ? now : Math.min(now, Date.parse(b.pause.record.at) || now);
    const recent = (at: number): boolean => until - at < STALE_MS;
    const items: readonly (BraidCard | StrandCard)[] = b.strands.length > 0 ? b.strands : [b];
    return items.flatMap((c) => {
      const item = c === b ? braid : braid?.strands.find((s) => `${b.id}/${s.letter}` === c.id);
      const own = records.filter((r) => r.id === c.id && (childRole(r) === "worker" || childRole(r) === "review"));
      const worker = (good.t3.threads.get(c.id) ?? []).find((t) => t.role === "worker");
      const idle = (good.t3.idle?.get(c.id) ?? []).filter((t) => t.role === "worker");
      const started = worker !== undefined || c.pr?.state === "open" || (c.status === "Working" && (idle.length > 0 || own.some((r) => childRole(r) === "worker")));
      const over = c.lane === "Done" || c.pr?.state === "merged" || (c.pr?.state === "closed" && worker === undefined);
      if (!started || over || onlyTheUser(c)) {
        return [];
      }
      const place = { project, id: c.id, provider: worker?.provider ?? idle[0]?.provider ?? workerProvider(lines, item?.brief.labels ?? []) };
      const signs = [
        ...own.map((r) => Date.parse(r.at)),
        ...[...own.map((r) => r.thread), ...idle.map((t) => t.id)].flatMap((id) => good.t3.lastRuns?.get(id) ?? []),
        ...(item?.committed === undefined ? [] : [item.committed * 1000]),
        ...eventTimes(good.sig.lifecycle?.get(c.id)),
      ];
      if (worker !== undefined || c.running || c.activity !== null || signs.some(recent)) {
        return [{ ...place, quiet: false }];
      }
      // The logs are read last, and those on a branch only when it has a recent commit: an entry can't be newer than its commit.
      const entries = item !== undefined && (item.source === null || recent((braid?.committed ?? Number.NaN) * 1000)) ? logged(item) : [];
      if (entries.some(recent)) {
        return [{ ...place, quiet: false }];
      }
      const unread = own.some((r) => good.t3.unanswered?.includes(r.thread) === true) || good.github.unread?.ids.includes(c.id) === true || [...signs, ...entries].some(Number.isNaN);
      return [{ ...place, quiet: !unread, ...(unread ? { unchecked: true as const } : {}) }];
    });
  });
}

/** The provider `BRAID.md` gives a worker of these labels; the first worker line when none fits; null without one. */
function workerProvider(lines: readonly ModelLine[], labels: readonly string[]): string | null {
  const label = (key: string): string | null => labels.find((l) => l.startsWith(`${key}:`))?.slice(key.length + 1) ?? null;
  const any = lines.find(isWorker)?.instanceId ?? null;
  try {
    return roleLines(lines, "worker", label("tier"), label("kind"))[0]?.instanceId ?? any;
  } catch {
    return any;
  }
}

export const isWorker = (l: Pick<ModelLine, "role">): boolean => l.role === "worker" || l.role.startsWith("worker.");
