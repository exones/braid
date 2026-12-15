// The order of the Questions panel (docs/board.md, "The Questions panel"): the ranks, the order inside them and which
// question opens next. Pure and free of Node imports, so the server and the page share it.

/**
 * What a question blocks, in the panel's order: escalated to the user; a thread waiting in T3 for an approval or an answer (0086/K); stops a braid or programme entirely; blocks several
 * items; blocks one; blocks nothing (an open question on a Done item); an FYI (kind `look`, the folded group).
 */
export const RANKS = ["escalated", "t3", "stops", "several", "one", "none", "look"] as const;
export type Rank = (typeof RANKS)[number];

/** The group of the T3 approvals and questions (0086/K), on the board and in the Questions panel. */
export const T3_GROUP = "Waits for your approval in T3";
/** The one action of a T3 approval or question: its thread's link. */
export const OPEN_IN_T3 = "Open the thread in T3 ↗";

/** The cards of one lane, as the lane shows them. */
export const laneCards = <T extends { readonly lane: string; readonly queue?: { readonly place: number } | null }>(cards: readonly T[], lane: string): T[] => {
  const shown = cards.filter((c) => c.lane === lane);
  // The Queued lane (0162): in the order of the line, next first; a held or unplaced card last.
  return lane === "Queued" ? [...shown].sort((a, b) => (a.queue?.place ?? Number.MAX_SAFE_INTEGER) - (b.queue?.place ?? Number.MAX_SAFE_INTEGER)) : shown;
};

/** The one count of what needs you (0086/K): the Needs You lane's cards. The lane's header and the programmes strip both read it, so they can't disagree. */
export const needsYouCount = (cards: readonly { readonly lane: string }[]): number => laneCards(cards, "Waiting").length;

/** How the user reads the stored kind `look` (D128): every such word comes from here. */
export const FYI = "FYI";

export const RANK_LABEL: Readonly<Record<Rank, string>> = {
  escalated: "Escalated to you",
  t3: T3_GROUP,
  stops: "Stops a braid or programme",
  several: "Blocks several items",
  one: "Blocks one item",
  none: "Blocks nothing",
  look: FYI,
};

/** The word the user reads for a request's kind: the stored kind, except `look`, which reads FYI. */
export const kindWord = (kind: string): string => (kind === "look" ? FYI : kind);

export interface Rankable {
  readonly rank: Rank;
  readonly blocks: readonly string[];
  /** When it reached the user (ISO). */
  readonly since: string;
  readonly handle: string;
}

/** By rank; inside "several" the one that blocks more comes first; then the newest first. */
export function rankQuestions<T extends Rankable>(questions: readonly T[]): T[] {
  return [...questions].sort(
    (a, b) =>
      RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank) ||
      (a.rank === "several" ? b.blocks.length - a.blocks.length : 0) ||
      Date.parse(b.since) - Date.parse(a.since) ||
      String(a.handle).localeCompare(String(b.handle)),
  );
}

/** The ranked list (what the rail counts) and the folded FYIs, both in order. */
export function splitQuestions<T extends Rankable>(questions: readonly T[]): { readonly ranked: T[]; readonly looks: T[] } {
  const all = rankQuestions(questions);
  return { ranked: all.filter((q) => q.rank !== "look"), looks: all.filter((q) => q.rank === "look") };
}

/**
 * The question to open after `answered` was answered: the next one in `order` (the keys as they were shown), else the first
 * one still there; null when none is left.
 */
export function nextAfter(order: readonly string[], answered: string): string | null {
  const at = order.indexOf(answered);
  return order[at + 1] ?? order.find((k) => k !== answered) ?? null;
}

/** What Decided shows of a request the user closed without answering: who did what, and what the asker heard. */
export const OUTCOME_LABEL = { acknowledged: "acknowledged by you", dismissed: "dismissed by you" } as const;
export const outcomeText = (outcome: "acknowledged" | "dismissed", handle: string): string =>
  outcome === "acknowledged" ? "Seen. Nobody was woken." : `No answer. The asking thread is told once: "${handle} dismissed by the user without an answer; if you still need it, ask again with what changed."`;