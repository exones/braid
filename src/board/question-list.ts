// The order of the Questions panel (docs/board.md, "The Questions panel"): the ranks, the order inside them and which
// question opens next. Pure and free of Node imports, so the server and the page share it.
import { ageOf } from "./time.js";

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

/**
 * Whether a card needs someone (0205/D): a question, a merge or an alarm of it or of a strand that isn't Done; an FYI asks nothing. It
 * is no lane: the pace, the programmes' slots and Working's counts go by it beside the lane.
 */
export function needsSomeone(card: { readonly lane: string; readonly need?: { readonly kind: string; readonly who?: string | null } | null; readonly strands?: readonly { readonly id: string; readonly lane: string }[] }): boolean {
  const need = card.need;
  return card.lane !== "Done" && need != null && need.kind !== "look" && !(card.strands ?? []).some((s) => s.id === need.who && s.lane === "Done");
}

/** A need with the ones under it, as far as `brokenPause` reads it. */
interface NeedChain {
  readonly kind: string;
  readonly also?: NeedChain;
}

/**
 * Whether a pause of the card needs the user (a weekly limit, a failed or partial pause, a resume long overdue), wherever its alarm
 * stands: under a question, under another alarm, on the braid itself or on a strand. Or the card's headline is a stall.
 */
export function brokenPause(card: { readonly need?: NeedChain | null; readonly ownNeed?: NeedChain | null; readonly strands?: readonly { readonly need?: NeedChain | null }[] }): boolean {
  const limit = (need: NeedChain | null | undefined): boolean => need != null && (need.kind === "limit" || limit(need.also));
  return card.need?.kind === "stalled" || limit(card.need) || limit(card.ownNeed) || (card.strands ?? []).some((s) => limit(s.need));
}

/**
 * A Held card the slots and places count as they count one that needs someone (0205/D): its pause needs the user, or it is a braid of
 * the line that needs someone and that a provider's limit turned from Queued to Held.
 */
export function heldAndAsking(card: Parameters<typeof brokenPause>[0] & Parameters<typeof needsSomeone>[0] & { readonly heldByLimit?: string | null; readonly pause?: unknown }): boolean {
  return card.lane === "Held" && (brokenPause(card) || (card.heldByLimit != null && card.pause == null && needsSomeone(card)));
}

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
// Grouping and filtering of the Questions panel (0166/A). `rankQuestions` stays the urgency order; these sit beside it.

/** How the panel groups its requests: by owner (project, then programme or braid; the default), kind, urgency, or not at all. */
export const GROUP_BYS = ["owner", "kind", "urgency", "none"] as const;
export type GroupBy = (typeof GROUP_BYS)[number];
export const DEFAULT_GROUP: GroupBy = "owner";

/** The kind words a request is counted and grouped by (its `act`), in the one order every list and chip reads them. */
export const KIND_ORDER = ["decide", "do", "merge", FYI] as const;
/** Who asked: the PM, or a coordinator (and the threads it runs). */
export const ASKERS = ["pm", "coordinator"] as const;
export type Asker = (typeof ASKERS)[number];

/** What a programme's request is about (0183/B): the braid or strand (null for a plan row with no braid yet), the row it was asked about, and the title of the one named. */
export interface About {
  readonly id: string | null;
  readonly row: string | null;
  readonly title: string;
}

/** Why a question is out of the list (0183/B, decision 8): its braid is held, queued or not started, and the line its row says. */
export interface Inactive {
  readonly why: "held" | "queued" | "not started";
  readonly note: string;
}

/** The badges that are shown only when true (0183/B, decision 10). */
export const BADGES = ["stops braid", "can't start", "stops programme"] as const;
export type Badge = (typeof BADGES)[number];

/** A snoozed question's snooze as the panel reads it (0183/C): until when, its own or its programme's, since when. */
export interface Snoozed {
  readonly until: string;
  readonly by: "question" | "programme";
  readonly at: string;
}

/** Whether a question is snoozed now (0183/C); a question without the field (an older server) isn't. */
export const isSnoozed = (q: { readonly snoozed?: Snoozed | null }): boolean => q.snoozed != null;

/** Whether a question is in the list and the counts: neither snoozed nor in Not active. A question without the fields (an older server) is. */
export const isActive = (q: { readonly inactive?: Inactive | null; readonly snoozed?: Snoozed | null }): boolean => q.inactive == null && !isSnoozed(q);

/** Whom a request belongs to: its programme (a programme's own request, or a braid in one), its braid (null for a programme's own), and the title of whichever is named. */
export interface Owner {
  readonly programme: string | null;
  readonly braid: string | null;
  readonly title: string;
}

/** The fields grouping and filtering read; `TaggedQuestion` has them all. */
export interface Groupable extends Rankable {
  readonly project: string;
  readonly act: string;
  readonly who: string;
  readonly text: string;
  readonly escalated: string | null;
  readonly t3: boolean;
  readonly age: string;
  readonly owner: Owner;
  /** Null: a row that is no question (src/board/rows.ts) was asked by nobody. */
  readonly asker: Asker | null;
  readonly inactive?: Inactive | null;
  readonly snoozed?: Snoozed | null;
}

/** Escalated requests and T3 approvals: pinned on top in every grouping. */
export const isPinned = (q: { readonly escalated: string | null; readonly t3: boolean }): boolean => q.escalated !== null || q.t3;

/** Who asked: the question's field, set where the request is read (0183/B, leftover 0v6n), never read from its text. */
export const askerOf = (q: { readonly asker: Asker | null }): Asker | null => q.asker;

/** `<project>/<slug>` and `<project>/<braid number>`: the values of the programme and braid filters, so equal slugs in two projects stay apart. */
export const programmeKey = (q: { readonly project: string; readonly owner: Owner }): string | null => (q.owner.programme === null ? null : `${q.project}/${q.owner.programme}`);
export const braidKey = (q: { readonly project: string; readonly owner: Owner }): string | null => (q.owner.braid === null ? null : `${q.project}/${q.owner.braid}`);

/** The owner's code a row shows (0166/E): the braid (`0006`) or strand (`0004/B`) it belongs to or is about, the plan row (`P82`) it is about, `PM` for a programme's own request. */
export const ownerCode = (q: { readonly id: string; readonly programme: string | null; readonly about?: About | null }): string => (q.programme !== null ? (q.about?.id ?? q.about?.row ?? "PM") : q.id);

/** Each filter is a set of accepted values; an empty set accepts everything. `search` matches code, text, who and owner title, case ignored. */
export interface QuestionFilter {
  readonly projects: readonly string[];
  readonly programmes: readonly string[];
  readonly braids: readonly string[];
  readonly kinds: readonly string[];
  readonly askers: readonly Asker[];
  readonly search: string;
}

export const NO_FILTER: QuestionFilter = { projects: [], programmes: [], braids: [], kinds: [], askers: [], search: "" };

export const isFiltered = (f: QuestionFilter): boolean => f.projects.length + f.programmes.length + f.braids.length + f.kinds.length + f.askers.length > 0 || f.search.trim() !== "";

const accepts = <T>(set: readonly T[], value: T | null): boolean => set.length === 0 || (value !== null && set.includes(value));

/** The requests the filters accept; all of them combine (a request must pass each filter that is set). */
export function filterQuestions<T extends Groupable>(questions: readonly T[], f: QuestionFilter): T[] {
  const needle = f.search.trim().toLowerCase();
  return questions.filter(
    (q) =>
      accepts(f.projects, q.project) &&
      accepts(f.programmes, programmeKey(q)) &&
      accepts(f.braids, braidKey(q)) &&
      accepts(f.kinds, q.act) &&
      accepts(f.askers, askerOf(q)) &&
      (needle === "" || [q.handle, q.text, q.who, q.owner.title].some((t) => t.toLowerCase().includes(needle))),
  );
}

/**
 * The one count of the Questions panel (0166/E): the active requests the filter accepts, FYIs included; Not active ones are out of it
 * (0183/B). The header, the "x of N" line, the collapsed rail and the phone's Requests tab all read it, so no two of them can disagree.
 */
export const shownCount = <T extends Groupable>(questions: readonly T[], f: QuestionFilter): number => filterQuestions(questions.filter(isActive), f).length;

/** The questions of the list and of the folded Not active (0183/B) and Snoozed (0183/C) groups, each in the panel's urgency order. Snoozed beats Not active (decision 16). */
export function splitActive<T extends Rankable & { readonly inactive?: Inactive | null; readonly snoozed?: Snoozed | null }>(questions: readonly T[]): { readonly active: T[]; readonly notActive: T[]; readonly snoozed: T[] } {
  const all = rankQuestions(questions);
  return { active: all.filter(isActive), notActive: all.filter((q) => !isActive(q) && !isSnoozed(q)), snoozed: all.filter(isSnoozed) };
}

/** The Snoozed group (0183/C): the questions snoozed by themselves, then one part per snoozed programme with the questions it covers; each part soonest end first. */
export function snoozedGroups<T extends { readonly snoozed?: Snoozed | null; readonly project: string; readonly owner: Owner }>(questions: readonly T[]): { readonly own: T[]; readonly programmes: { readonly key: string; readonly project: string; readonly programme: string; readonly until: string; readonly items: T[] }[] } {
  const until = (q: T): string => q.snoozed?.until ?? "";
  const own = questions.filter((q) => q.snoozed?.by === "question").sort((a, b) => until(a).localeCompare(until(b)));
  const keys = [...new Set(questions.flatMap((q) => (q.snoozed?.by === "programme" && q.owner.programme !== null ? [`${q.project}/${q.owner.programme}`] : [])))].sort();
  return {
    own,
    programmes: keys.map((key) => {
      const items = questions.filter((q) => q.snoozed?.by === "programme" && `${q.project}/${q.owner.programme ?? ""}` === key);
      const first = items[0];
      return { key, project: first?.project ?? "", programme: first?.owner.programme ?? "", until: first === undefined ? "" : until(first), items };
    }),
  };
}

/** The braids a filter names that have no open request among `questions`: the panel says so in a line of its own. */
export const idleBraids = (questions: readonly { readonly project: string; readonly owner: Owner }[], f: QuestionFilter): string[] => f.braids.filter((b) => !questions.some((q) => braidKey(q) === b));

export interface QuestionGroup<T> {
  /** Stable across reads, for the collapsed state. */
  readonly key: string;
  readonly label: string;
  /** `project`, `programme`, `braid`, `kind`, `rank` or `all`: what the header draws. */
  readonly of: "project" | "programme" | "braid" | "kind" | "rank" | "all";
  readonly items: readonly T[];
  /** The age of its oldest request (`3h`). */
  readonly oldest: string;
  /** Owner grouping: a project's programmes and braids. */
  readonly children: readonly QuestionGroup<T>[];
}

const byNewest = <T extends Groupable>(a: T, b: T): number => Date.parse(b.since) - Date.parse(a.since) || String(a.handle).localeCompare(String(b.handle));

/** The age text of the request that reached the user first. */
const oldestOf = (items: readonly Groupable[]): string => items.reduce((a, q) => (Date.parse(q.since) < Date.parse(a.since) ? q : a)).age;

const group = <T extends Groupable>(key: string, label: string, of: QuestionGroup<T>["of"], items: readonly T[], children: readonly QuestionGroup<T>[] = []): QuestionGroup<T> => ({ key, label, of, items: [...items].sort(byNewest), oldest: oldestOf(items), children });

/**
 * The panel's list: `pinned` (escalated and T3, most urgent first, then newest) and the groups of the rest. Urgency grouping
 * has no separate pinned box: escalated and T3 are its first two groups. Every group lists its requests newest first.
 */
export function groupQuestions<T extends Groupable>(questions: readonly T[], by: GroupBy): { readonly pinned: T[]; readonly groups: QuestionGroup<T>[] } {
  if (by === "urgency") {
    const groups = RANKS.flatMap((r) => {
      const items = questions.filter((q) => q.rank === r);
      return items.length === 0 ? [] : [group(`rank:${r}`, RANK_LABEL[r], "rank", items)];
    });
    return { pinned: [], groups };
  }
  const pinned = rankQuestions(questions.filter(isPinned));
  const rest = questions.filter((q) => !isPinned(q));
  if (rest.length === 0) {
    return { pinned, groups: [] };
  }
  if (by === "none") {
    return { pinned, groups: [group("all", "Newest first", "all", rest)] };
  }
  if (by === "kind") {
    return { pinned, groups: KIND_ORDER.flatMap((k) => (rest.some((q) => q.act === k) ? [group(`kind:${k}`, k, "kind", rest.filter((q) => q.act === k))] : [])) };
  }
  const projects = [...new Set(rest.map((q) => q.project))].sort();
  const groups = projects.map((p) => {
    const mine = rest.filter((q) => q.project === p);
    const programmes = [...new Set(mine.flatMap((q) => (q.owner.programme === null ? [] : [q.owner.programme])))].sort();
    const braids = [...new Set(mine.filter((q) => q.owner.programme === null).map((q) => q.owner.braid ?? ""))].sort();
    const children = [
      ...programmes.map((s) => group(`${p}/p:${s}`, `programme ${s}`, "programme", mine.filter((q) => q.owner.programme === s))),
      ...braids.map((b) => {
        const items = mine.filter((q) => q.owner.programme === null && (q.owner.braid ?? "") === b);
        return group(`${p}/b:${b}`, `braid ${b} ${items[0]?.owner.title ?? ""}`.trim(), "braid", items);
      }),
    ];
    return group(p, p, "project", mine, children);
  });
  return { pinned, groups };
}

/**
 * The requests as the panel shows them, top to bottom (0183/B, leftover d1u8): the pinned ones, the groups that are open (`shut`
 * holds the keys of the folded ones; a folded project hides its programmes and braids too), then Not active when it is unfolded.
 * After an answer the next question is taken from this order only, so it never opens out of sight.
 */
export function visibleOrder<T>(grouped: { readonly pinned: readonly T[]; readonly groups: readonly QuestionGroup<T>[] }, shut: ReadonlySet<string>, notActive: readonly T[], notActiveOpen: boolean, snoozed: readonly T[] = [], snoozedOpen = false): T[] {
  const open = (g: QuestionGroup<T>): T[] => (shut.has(g.key) ? [] : g.children.length > 0 ? g.children.flatMap(open) : [...g.items]);
  return [...grouped.pinned, ...grouped.groups.flatMap(open), ...(notActiveOpen ? notActive : []), ...(snoozedOpen ? snoozed : [])];
}

/** One kind's share of a card's open requests: the act word and how many. */
export interface KindCount {
  readonly act: string;
  readonly count: number;
}

/**
 * The count chip's numbers (0166/B, 0166/C): the open requests by their act, in `KIND_ORDER` (decide, do, merge, FYI), kinds with
 * none left out. An act the board doesn't know counts after them, so the parts always add up to the total.
 */
export function countByKind(acts: readonly (string | undefined)[]): KindCount[] {
  const known: readonly string[] = KIND_ORDER;
  const other = [...new Set(acts.filter((a): a is string => a !== undefined && !known.includes(a)))].sort();
  return [...known, ...other].flatMap((act) => {
    const count = acts.filter((a) => a === act).length;
    return count === 0 ? [] : [{ act, count }];
  });
}

/** A bold label (`**Where**`, `__Where__`), the source of the patterns for a line of a context that opens a part. */
export const BOLD = "(?<bold>\\*\\*|__)[^\\n]+?\\k<bold>";

/** An option that starts with its own letter (`A: both`, `A) both`), without it: the letter is shown beside it already. */
export function withoutOwnLetter(option: string, letter: string): string {
  const rest = option.replace(new RegExp(`^(?:\\(${letter}\\)\\s*|${letter}\\s*[:)]\\s*|${letter}\\s*\\.\\s+)`), "");
  return rest === "" ? option : rest;
}

/** A recorded `A. A: both` answer as `A. both`, for showing it; the record stays as it is. */
export const onceLettered = (answer: string): string => answer.replace(/^([A-D])\. ([\s\S]*)$/, (_all, letter: string, rest: string) => `${letter}. ${withoutOwnLetter(rest, letter)}`);

/**
 * The requests a count chip stands for: the board's open requests of one programme (`<project>/<slug>`) or braid
 * (`<project>/<number>`), picked exactly as the panel's `?qprogramme=` and `?qbraid=` filters pick them, so the chip and the
 * filtered panel always agree (FYIs, a finished programme's requests and a braid's own included).
 */
export function ownerQuestions<T extends Groupable>(questions: readonly T[], owner: { readonly programme: string } | { readonly braid: string }): T[] {
  // A programme's chip leaves Not active out unless all it has is Not active; a braid card's own chip counts it (0183/B, decision 9). Neither counts a snoozed one (0183/C): the card shows its badge.
  const shown = filterQuestions(questions.filter((q) => !isSnoozed(q)), "programme" in owner ? { ...NO_FILTER, programmes: [owner.programme] } : { ...NO_FILTER, braids: [owner.braid] });
  const active = shown.filter(isActive);
  return "programme" in owner && active.length > 0 ? active : shown;
}

/** The chip's words: `❓ 3 · 2 decide · 1 do`; "" when there is none. */
export function chipText(acts: readonly (string | undefined)[]): string {
  const kinds = countByKind(acts);
  return kinds.length === 0 ? "" : `❓ ${kinds.reduce((n, k) => n + k.count, 0)} · ${kinds.map((k) => `${k.count} ${k.act}`).join(" · ")}`;
}

/**
 * What a question of a project says while the latest read of it failed: the board shown is an older one, so the question may
 * be closed already. Null when the read succeeded or there is no board at all.
 */
export function staleReadNote(info: { readonly failure: string | null; readonly readAt: string | null; readonly ageMs: number | null }): string | null {
  return info.failure === null || info.readAt === null ? null : `Read failed: shown as read ${ageOf(info.ageMs)} ago, it may be closed already`;
}
