// What takes a place (0135/C), from one project's snapshot. Pure.
//
// A place is taken by a story or strand from its first worker's launch until its PR is merged, closed or waits only for the user,
// while an agent or a check runs for it or a sign of its own work is under 24 hours old (0135/L); without one it is quiet and takes none.
// Its reviews, fix rounds and CI use the same place, so a worker and its reviewer never count as two. Coordinators, PMs, researchers
// and checkers take none, nor does an item on hold, dropped or back in its programme's line.
import type { Good } from "../board/feed.js";
import { dependencyBlock, finished, statusWord, type Status } from "../braids/brief.js";
import type { BraidCard, StrandCard } from "../board/model.js";
import { roleLines, type ModelLine } from "../braids/limits.js";
import type { Lifecycle } from "../braids/lifecycle.js";
import { childRole, type ReviewRecord } from "../braids/reviews.js";
import { eventTimes, STALE_MS } from "../braids/stale.js";
import type { Braid, Item } from "../braids/store.js";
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

/** The launch records of the item's own workers and reviewers. */
const ownRecords = (records: readonly ReviewRecord[], id: string): ReviewRecord[] => records.filter((r) => r.id === id && (childRole(r) === "worker" || childRole(r) === "review"));

/** The times of an item's own work that need no T3 and no log: its launches, the newest commit on its branch, its events on the record. */
const signsOf = (item: (Item & { readonly committed?: number }) | undefined, own: readonly ReviewRecord[], life: Lifecycle | undefined): number[] => [
  ...own.map((r) => Date.parse(r.at)),
  ...(item?.committed === undefined ? [] : [item.committed * 1000]),
  ...eventTimes(life),
];

/** What `workedLately` reads of a project, the same for the board and the commands. */
export interface WorkSource {
  readonly records: readonly ReviewRecord[];
  readonly life: ReadonlyMap<string, Lifecycle>;
  readonly now: number;
  /** The times of an item's log entries. */
  readonly logged: (item: Item) => readonly number[];
}

/**
 * Whether an item was worked on in the last 24 hours, so it goes on without a free place; a quiet one needs one like a new item (0135/J).
 * The count can't answer this for a braid in the line, whose items it leaves out. `runs`: when its agents last ran, where the reader has
 * that from T3. A sign that can't be read, or lies in the future, counts as recent, as in the count.
 */
export function workedLately(braid: Braid, id: string, src: WorkSource, runs: readonly number[] = []): boolean {
  const item = id === braid.number ? braid : braid.strands.find((s) => `${braid.number}/${s.letter}` === id);
  const recent = (at: number): boolean => !(src.now - at >= STALE_MS);
  return [...signsOf(item, ownRecords(src.records, id), src.life.get(id)), ...runs].some(recent) || (item !== undefined && src.logged(item).some(recent));
}

/** The items of a braid whose worker is still theirs: one is recorded, and the item isn't quiet. */
export const goingOn = (braid: Braid, src: WorkSource) => (id: string): boolean => src.records.some((r) => r.id === id && childRole(r) === "worker") && workedLately(braid, id, src);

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
      const own = ownRecords(records, c.id);
      const worker = (good.t3.threads.get(c.id) ?? []).find((t) => t.role === "worker");
      const idle = (good.t3.idle?.get(c.id) ?? []).filter((t) => t.role === "worker");
      const started = worker !== undefined || c.pr?.state === "open" || (c.status === "Working" && (idle.length > 0 || own.some((r) => childRole(r) === "worker")));
      const over = c.lane === "Done" || c.pr?.state === "merged" || (c.pr?.state === "closed" && worker === undefined);
      if (!started || over || onlyTheUser(c)) {
        return [];
      }
      const place = { project, id: c.id, provider: worker?.provider ?? idle[0]?.provider ?? workerProvider(lines, item?.brief.labels ?? []) };
      const signs = [
        ...signsOf(item, own, good.sig.lifecycle?.get(c.id)),
        ...[...own.map((r) => r.thread), ...idle.map((t) => t.id)].flatMap((id) => good.t3.lastRuns?.get(id) ?? []),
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
export function workerProvider(lines: readonly ModelLine[], labels: readonly string[]): string | null {
  const label = (key: string): string | null => labels.find((l) => l.startsWith(`${key}:`))?.slice(key.length + 1) ?? null;
  const any = lines.find(isWorker)?.instanceId ?? null;
  try {
    return roleLines(lines, "worker", label("tier"), label("kind"))[0]?.instanceId ?? any;
  } catch {
    return any;
  }
}

export const isWorker = (l: Pick<ModelLine, "role">): boolean => l.role === "worker" || l.role.startsWith("worker.");

/**
 * The item a waiting braid would start next, with its worker's provider; null when its next step needs no place (0135/J): an item of it
 * already has a worker and isn't quiet (its PR, its fixes; `going`, see `goingOn`), or every item is done and the final PR is left. The
 * statuses are as every reader sees them.
 */
export function nextStart(braid: Braid, going: (id: string) => boolean, lines: readonly ModelLine[]): { readonly id: string; readonly provider: string | null } | null {
  const word = (s: Status): Status => statusWord(s) ?? s;
  const items = braid.strands.length > 0 ? braid.strands.map((s) => ({ ...s.brief, id: `${braid.number}/${s.letter}` })) : [{ ...braid.brief, id: braid.number }];
  const open = items.filter((i) => !finished(word(i.status)));
  if (open.length === 0 || open.some((i) => word(i.status) === "Working" && going(i.id))) {
    return null;
  }
  const status = new Map(items.map((i) => [i.id, word(i.status)]));
  // What another braid holds is not this check's: only the order among its own strands counts.
  const next = open.find((i) => dependencyBlock(i.dependencies.filter((d) => status.has(d)), (d) => status.get(d)) === null) ?? open[0];
  return next === undefined ? null : { id: next.id, provider: workerProvider(lines, next.labels) };
}
