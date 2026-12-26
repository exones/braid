// Who is lowest among the braids at work (0135/K): the order the setting `goesBack` gives them, which of their places go back when too
// many are taken, and where a braid sent back stands in its programme's line. Pure (no Node.js): the page can use it too.
import type { TakenPlace } from "./places.js";

/** `started`: the braid that started first is on top. `done`: the one with the fewest strands left is. */
export type GoesBack = "started" | "done";
export const GOES_BACK: readonly GoesBack[] = ["started", "done"];
export const GOES_BACK_WORDS: Record<GoesBack, string> = { started: "started first", done: "closest to done" };

/** What the order reads of a braid. */
export interface BraidRank {
  readonly project: string;
  /** `0135`. */
  readonly braid: string;
  /** Null: in no programme. Such braids of a project count as one group. */
  readonly programme: string | null;
  /** The earliest start of its items on the record (ms); absent: not known, which counts as the latest. */
  readonly startedAt?: number;
  /** Strands not finished; 1 for a story. */
  readonly left: number;
}

const startOf = (r: BraidRank): number => r.startedAt ?? Number.POSITIVE_INFINITY;
const compare = (a: number, b: number): number => (a === b ? 0 : a - b);

/** Sorts the higher braid first. */
export const higher = (rule: GoesBack) => (a: BraidRank, b: BraidRank): number =>
  (rule === "done" ? a.left - b.left : 0) || compare(startOf(a), startOf(b)) || `${a.braid} ${a.project}`.localeCompare(`${b.braid} ${b.project}`);

const braidOf = (item: string): string => item.slice(0, 4);

/**
 * The places that go back, `excess` of them: each time the group with the most places in use gives one, of its lowest braid; of equal
 * groups the one whose lowest braid started last. A place of a braid without a rank is one of a braid that started last.
 */
export function goingBack<T extends TakenPlace>(places: readonly T[], excess: number, ranks: readonly BraidRank[], rule: GoesBack): T[] {
  const rank = (p: TakenPlace): BraidRank => ranks.find((r) => r.project === p.project && r.braid === braidOf(p.id)) ?? { project: p.project, braid: braidOf(p.id), programme: null, left: 1 };
  const groups = new Map<string, { place: T; rank: BraidRank }[]>();
  for (const place of places) {
    const r = rank(place);
    const key = `${r.project}\n${r.programme ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), { place, rank: r }]);
  }
  const order = higher(rule);
  for (const list of groups.values()) {
    list.sort((a, b) => order(a.rank, b.rank) || a.place.id.localeCompare(b.place.id));
  }
  const out: T[] = [];
  while (out.length < excess) {
    const last = (list: readonly { rank: BraidRank }[]): BraidRank => (list[list.length - 1] as { rank: BraidRank }).rank;
    const [key, list] = [...groups].filter(([, l]) => l.length > 0).sort(([x, a], [y, b]) => b.length - a.length || compare(startOf(last(b)), startOf(last(a))) || x.localeCompare(y))[0] ?? [];
    if (key === undefined || list === undefined) {
      break;
    }
    out.push((list.pop() as { place: T }).place);
  }
  return out;
}

/** The place (from 1) of a braid sent back to a line: behind the last started braid there that the rule puts higher, else first. */
export function placeInLine(line: readonly (BraidRank | null)[], self: BraidRank, rule: GoesBack): number {
  const order = higher(rule);
  // `null`: an entry that isn't a started braid.
  return line.reduce((at, r, i) => (r !== null && order(r, self) < 0 ? i + 2 : at), 1);
}
