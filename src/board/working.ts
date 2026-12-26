// The Working lane's order and counts (0135/N, docs/board.md "Working"): the order the pace's setting gives the braids of one group
// (src/pace/order.ts), and how many of them are at work or waiting. Pure (no Node.js): the page uses it.
import { higher, type BraidRank, type GoesBack } from "../pace/order.js";

/** What the order and the counts read of a Working card; `rank` and `atWork` are the server's (src/board/rank.ts). */
export interface WorkingCard {
  readonly project: string;
  readonly id: string;
  readonly rank?: { readonly startedAt?: number; readonly left: number };
  readonly atWork?: boolean;
}

const rankOf = (c: WorkingCard): BraidRank => ({ project: c.project, braid: c.id, programme: null, left: c.rank?.left ?? 1, ...(c.rank?.startedAt === undefined ? {} : { startedAt: c.rank.startedAt }) });

/** The cards of one programme, the highest first: the position in the badge is the index, from 1. */
export function sortWorking<T extends WorkingCard>(cards: readonly T[], rule: GoesBack): T[] {
  const order = higher(rule);
  return [...cards].sort((a, b) => order(rankOf(a), rankOf(b)));
}

export interface WorkingCounts {
  readonly atWork: number;
  readonly waiting: number;
  /** A PM's small fixes beside its limit: counted apart. */
  readonly smallFixes: number;
}

/** Null when it can't be told of every card: T3 wasn't read. */
export function workingCounts<T extends WorkingCard>(cards: readonly T[], smallFix: (c: T) => boolean): WorkingCounts | null {
  if (cards.some((c) => c.atWork === undefined)) {
    return null;
  }
  const fixes = cards.filter(smallFix);
  const rest = cards.filter((c) => !smallFix(c));
  const atWork = rest.filter((c) => c.atWork === true).length;
  return { atWork, waiting: rest.length - atWork, smallFixes: fixes.length };
}

/** `· 1 small fix`; empty without one. */
export const smallFixWords = (n: number): string => (n === 0 ? "" : ` · ${n} small fix${n === 1 ? "" : "es"}`);
