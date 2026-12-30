// What takes a place (0135/C), from one project's snapshot. Pure.
//
// A place is taken by a story or strand from its first worker's launch until its PR is merged, closed or waits only for the user,
// while an agent or a check runs for it or a sign of its own work is under 2 hours old (0135/L, 0135/M); without one it is quiet and takes none.
// An answer to a request of the item or its braid, and the end of a recorded wait, are signs of work. One whose agent this computer has no
// record of keeps its place for 24 hours.
// Its reviews, fix rounds and CI use the same place, so a worker and its reviewer never count as two. Coordinators, PMs, researchers
// and checkers take none, nor does an item on hold, dropped or back in its programme's line.
import type { Good } from "../board/feed.js";
import { brokenPause, heldAndAsking, needsSomeone } from "../board/question-list.js";
import { dependencyBlock, finished, statusWord, type Status } from "../braids/brief.js";
import type { BraidCard, StrandCard } from "../board/model.js";
import { roleLines, type ModelLine } from "../braids/limits.js";
import type { Lifecycle } from "../braids/lifecycle.js";
import { closing, isQueued, isTimedWait, isWait, outcomeOf, type Request } from "../braids/requests.js";
import { childRole, type ReviewRecord } from "../braids/reviews.js";
import { eventTimes, STALE_MS } from "../braids/stale.js";
import type { Braid, Item } from "../braids/store.js";
import type { BraidRank } from "./order.js";
import { BETWEEN_MS, isWhy, QUIET_MS, type TakenPlace } from "./places.js";

/** What the count reads of a project's snapshot. */
export type PlaceSource = Pick<Good, "braids" | "github" | "t3" | "board"> & { readonly sig: Pick<Good["sig"], "lifecycle" | "closed" | "open" | "waits"> };

/** A started item: it takes a place, or is quiet. */
export interface CountedItem extends TakenPlace {
  /** The provider its worker runs on. */
  readonly provider: string | null;
  readonly quiet: boolean;
  /** When it was first started (ms), from its start and launch records; absent: not known. Not kept in `pace.json`. */
  readonly startedAt?: number;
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
  c.pr?.state === "open" && !c.running && c.activity === null && (c.lane !== "Held" || heldAndAsking(c)) && needsSomeone(c) && c.need?.verb === "asked";

/** The launch records of the item's own workers and reviewers. */
const ownRecords = (records: readonly ReviewRecord[], id: string): ReviewRecord[] => records.filter((r) => r.id === id && (childRole(r) === "worker" || childRole(r) === "review"));

/** The times of an item's own work that need no T3 and no log: its launches, the newest commit on its branch, its events on the record. */
const signsOf = (item: (Item & { readonly committed?: number }) | undefined, own: readonly ReviewRecord[], life: Lifecycle | undefined): number[] => [
  ...own.map((r) => Date.parse(r.at)),
  ...(item?.committed === undefined ? [] : [item.committed * 1000]),
  ...eventTimes(life),
];

/**
 * When the requests were answered and the waits ended (ms), by the request's item (`0050/G`, or `0050` for the braid's own, which counts
 * for each of its items): an answer is work (0135/M). A request withdrawn or dismissed is no answer, nor is an acknowledged look, and a
 * queued record is the line, not a wait that ends. A wait ends when it is recorded met, or when its time passed, also while no board
 * has recorded it yet. `requests` may be the whole record or the closed ones.
 */
export function answeredAt(requests: readonly Request[], now: number): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const r of requests) {
    if (r.to !== undefined && isQueued({ to: r.to, queue: r.queue })) {
      continue;
    }
    const time = /^time:(.+)$/.exec(r.doneWhen)?.[1];
    const due = time === undefined ? Number.NaN : Date.parse(time);
    const end = closing(r);
    const ended = end === null ? Number.NaN : Date.parse(end.at);
    const at =
      r.state === "answered" && outcomeOf(r) !== "acknowledged"
        ? ended
        : r.state === "met" && isWait(r)
          ? Math.min(ended, Number.isNaN(due) ? ended : due)
          : r.state === "open" && isWait(r) && due <= now
            ? due
            : null;
    if (at !== null) {
      out.set(r.id, [...(out.get(r.id) ?? []), at]);
    }
  }
  return out;
}

/** The answers that count for an item: its own and its braid's. */
const answersOf = (answers: ReadonlyMap<string, readonly number[]>, id: string): readonly number[] => [...(answers.get(id) ?? []), ...(id.includes("/") ? (answers.get(id.slice(0, id.indexOf("/"))) ?? []) : [])];

/**
 * What an item waits for, from the open requests and waits on it or its braid: the user before the PM before another braid before a
 * time. A look blocks nothing and a queued record is the line. Absent: nothing is on the record.
 */
export function waitsFor(open: readonly Request[], id: string): string | undefined {
  const braid = id.includes("/") ? id.slice(0, id.indexOf("/")) : id;
  const found = open
    .filter((r) => (r.id === id || r.id === braid) && r.kind !== "look" && !(r.to !== undefined && isQueued({ to: r.to, queue: r.queue })))
    .map((r): readonly [number, string] => {
      if (!isWait(r)) {
        return r.forwarded !== undefined || r.to !== "pm" ? [0, "user"] : [1, "pm"];
      }
      const time = /^time:(.+)$/.exec(r.doneWhen)?.[1];
      return isTimedWait(r) ? [3, `time:${time ?? ""}`] : [2, r.to ?? ""];
    })
    .filter(([, why]) => isWhy(why))
    .sort((a, b) => a[0] - b[0]);
  return found[0]?.[1];
}

/** Whether the item's start is on the record (`braid start`, also the one a launch makes). */
const startedOnRecord = (life: Lifecycle | undefined): boolean => life?.events.some((e) => e.kind === "started") === true;

/** What `workedLately` reads of a project, the same for the board and the commands. */
export interface WorkSource {
  readonly records: readonly ReviewRecord[];
  readonly life: ReadonlyMap<string, Lifecycle>;
  /** When its requests were answered and its waits ended (`answeredAt`). */
  readonly answers: ReadonlyMap<string, readonly number[]>;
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
  return [...signsOf(item, ownRecords(src.records, id), src.life.get(id)), ...answersOf(src.answers, id), ...runs].some(recent) || (item !== undefined && src.logged(item).some(recent));
}

/** Whether the item had a worker before, as far as the record shows: a worker's launch record or its start. */
export const startedBefore = (id: string, src: Pick<WorkSource, "records" | "life">): boolean =>
  src.records.some((r) => r.id === id && childRole(r) === "worker") || startedOnRecord(src.life.get(id));

/** The items of a braid that go on without a free place: started before, and worked on in the last 24 hours. */
export const goingOn = (braid: Braid, src: WorkSource) => (id: string): boolean => startedBefore(id, src) && workedLately(braid, id, src);

/**
 * The started items of one project, those that take a place and the quiet ones. `records` are the project's launch records (`braid launch
 * --child`, `braid review`); `lines` its model lines, for a worker T3 gives no provider for; `logged` gives the times of an item's log
 * entries. The signs of work are the item's own: a launch, a run of its worker or reviewer, a commit on its branch, an event on the
 * record, a log entry, and an answer of the item or its braid (`answeredAt`). One that can't be read (NaN) counts as recent, and so does
 * one in the future (the clock was set back). A Working item whose start is on the record counts as started without a launch record or a
 * thread here; with neither, it keeps its place for 24 hours after its last sign, and without any sign in that time and never an agent
 * or a PR known here it is left out.
 */
export function takenIn(project: string, good: PlaceSource, records: readonly ReviewRecord[], lines: readonly ModelLine[], now: number, logged: (item: Item) => readonly number[]): CountedItem[] {
  const answers = answeredAt(good.sig.closed ?? [], now);
  const asked = [...(good.sig.open ?? []), ...(good.sig.waits ?? [])];
  return good.board.braids.flatMap((b) => {
    // A limit pause (`pause` without `hold`) stops the agents for a while; the work keeps its place.
    // A braid in the line that needs someone has not gone back to wait for its turn, also when a limit shows it in Held: it counts as
    // it did (0205/D).
    const asking = (b.lane === "Queued" && needsSomeone(b)) || heldAndAsking(b);
    if (b.lane === "Done" || b.pause?.hold !== undefined || b.heldWith !== undefined || (!asking && (b.lane === "Queued" || (b.lane === "Held" && (b.pause === null || b.heldFrom === "Queued"))))) {
      return [];
    }
    const braid = good.braids.find((x) => x.number === b.id);
    // The time under a limit pause is no quiet time of the item.
    const until = b.pause === null ? now : Math.min(now, Date.parse(b.pause.record.at) || now);
    const items: readonly (BraidCard | StrandCard)[] = b.strands.length > 0 ? b.strands : [b];
    return items.flatMap((c): CountedItem[] => {
      const item = c === b ? braid : braid?.strands.find((s) => `${b.id}/${s.letter}` === c.id);
      const own = ownRecords(records, c.id);
      const worker = (good.t3.threads.get(c.id) ?? []).find((t) => t.role === "worker");
      const idle = (good.t3.idle?.get(c.id) ?? []).filter((t) => t.role === "worker");
      const onRecord = c.status === "Working" && startedOnRecord(good.sig.lifecycle?.get(c.id));
      const started = worker !== undefined || c.pr?.state === "open" || onRecord || (c.status === "Working" && (idle.length > 0 || own.some((r) => childRole(r) === "worker")));
      const over = c.lane === "Done" || c.pr?.state === "merged" || (c.pr?.state === "closed" && worker === undefined);
      if (!started || over || onlyTheUser(c)) {
        return [];
      }
      const starts = [...(good.sig.lifecycle?.get(c.id)?.events ?? []).flatMap((e) => (e.kind === "started" ? [Date.parse(e.at)] : [])), ...own.map((r) => Date.parse(r.at))].filter(Number.isFinite);
      const place = { project, id: c.id, provider: worker?.provider ?? idle[0]?.provider ?? workerProvider(lines, item?.brief.labels ?? []), ...(starts.length === 0 ? {} : { startedAt: Math.min(...starts) }) };
      // Nothing here shows an agent of it: it may run on another computer, or as a subagent nobody recorded.
      const unseen = onRecord && own.length === 0 && (good.t3.threads.get(c.id) ?? []).length === 0 && (good.t3.idle?.get(c.id) ?? []).length === 0;
      const window = unseen ? STALE_MS : QUIET_MS;
      const recent = (at: number): boolean => until - at < window;
      const signs = [
        ...signsOf(item, own, good.sig.lifecycle?.get(c.id)),
        ...answersOf(answers, c.id),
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
      if (!unread && unseen && c.pr === null) {
        return [];
      }
      if (unread) {
        return [{ ...place, quiet: false, unchecked: true as const }];
      }
      const times = [...signs, ...entries].filter(Number.isFinite);
      const why = waitsFor(asked, c.id);
      return [{ ...place, quiet: true, ...(times.length === 0 ? {} : { since: new Date(Math.max(...times)).toISOString() }), ...(why === undefined ? {} : { why }) }];
    });
  });
}

/** The order's facts of a braid (0135/K): `braid` with its statuses as every reader sees them. */
export function rankOf(project: string, braid: Braid, programme: string | null, records: readonly ReviewRecord[], life: ReadonlyMap<string, Lifecycle>): BraidRank {
  const ids = [braid.number, ...braid.strands.map((s) => `${braid.number}/${s.letter}`)];
  const starts = ids.flatMap((id) => [...(life.get(id)?.events ?? []).flatMap((e) => (e.kind === "started" ? [Date.parse(e.at)] : [])), ...ownRecords(records, id).map((r) => Date.parse(r.at))]).filter(Number.isFinite);
  const left = braid.strands.filter((s) => !finished(statusWord(s.brief.status) ?? s.brief.status)).length;
  return { project, braid: braid.number, programme, ...(starts.length === 0 ? {} : { startedAt: Math.min(...starts) }), left: braid.strands.length === 0 ? 1 : left };
}

/**
 * The braids between two strands (0135/K): a strand was done under 20 minutes ago and another is there to start, under whose id the
 * braid keeps the place it had. Whether it had one is for the caller, which knows the count before.
 */
export function betweenStrands(project: string, good: PlaceSource, lines: readonly ModelLine[], now: number): { readonly project: string; readonly id: string; readonly provider: string | null }[] {
  const word = (s: Status): Status => statusWord(s) ?? s;
  return good.board.braids.flatMap((b) => {
    const inLine = b.queue != null && b.queue.outside !== true;
    if (b.strands.length === 0 || b.lane === "Done" || b.lane === "Queued" || (b.lane === "Held" && !brokenPause(b)) || inLine || b.pause?.hold !== undefined || b.heldWith !== undefined) {
      return [];
    }
    const braid = good.braids.find((x) => x.number === b.id);
    const merged = b.strands.flatMap((c) => {
      if (c.lane !== "Done") {
        return [];
      }
      const done = (good.sig.lifecycle?.get(c.id)?.events ?? []).flatMap((e) => (e.kind === "done" ? [Date.parse(e.at)] : []));
      return [...done, ...(c.pr?.state === "merged" && c.pr.mergedAt !== undefined ? [Date.parse(c.pr.mergedAt)] : [])];
    });
    if (braid === undefined || !merged.some((at) => now - at < BETWEEN_MS)) {
      return [];
    }
    const open = new Map(b.strands.map((c) => [c.id, c.lane === "Done" ? "Done" : word(c.status as Status)]));
    const next = braid.strands.find((s) => {
      const status = open.get(`${braid.number}/${s.letter}`);
      return status !== undefined && status !== "Working" && !finished(status as Status) && dependencyBlock(s.brief.dependencies.filter((d) => open.has(d)), (d) => open.get(d) as Status) === null;
    });
    return next === undefined ? [] : [{ project, id: `${braid.number}/${next.letter}`, provider: workerProvider(lines, next.brief.labels) }];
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
 * The item a braid in the line needs a free place for, with its worker's provider; null when its next step needs none (0135/J). It needs
 * one while it has a strand to start, also beside one that goes on: the launch of that strand is refused without a place, so the take and
 * the board wait with it (0135/P). A strand to start is a Planned one, or a Working one that doesn't go on (`going`, see `goingOn`), whose
 * dependencies among the braid's strands are done. With none, a braid with an item going on only finishes it, and one with every item
 * done has its final PR left. The statuses are as every reader sees them.
 */
export function nextStart(braid: Braid, going: (id: string) => boolean, lines: readonly ModelLine[]): { readonly id: string; readonly provider: string | null } | null {
  const word = (s: Status): Status => statusWord(s) ?? s;
  const items = braid.strands.length > 0 ? braid.strands.map((s) => ({ ...s.brief, id: `${braid.number}/${s.letter}` })) : [{ ...braid.brief, id: braid.number }];
  const open = items.filter((i) => !finished(word(i.status)));
  const status = new Map(items.map((i) => [i.id, word(i.status)]));
  const goes = (i: (typeof open)[number]): boolean => word(i.status) === "Working" && going(i.id);
  // What another braid holds is not this check's: only the order among its own strands counts.
  const free = (i: (typeof open)[number]): boolean => dependencyBlock(i.dependencies.filter((d) => status.has(d)), (d) => status.get(d)) === null;
  const start = open.find((i) => word(i.status) !== "Backlog" && !goes(i) && free(i));
  const next = start ?? (open.some(goes) ? undefined : (open.find(free) ?? open[0]));
  return next === undefined ? null : { id: next.id, provider: workerProvider(lines, next.labels) };
}
