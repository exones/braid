// Whether a new story or strand may start (0135/J): with the mode `on`, a worker's launch and a take from the line need a free place.
// `braid launch` takes the place under `pace.json`'s lock, before it makes a branch, so two launches at once never both get the last
// one; the place is let go when no worker is counted within 20 minutes. The acting board gives a free place to one programme at a
// time (a turn), so one PM is told and the others wait. Without a board, a count or a readable file nothing waits, and the caller
// says so in one line.
import { join } from "node:path";
import { ACTING_STALE_MS, actingDir, live, providerKey, readLease } from "../board/acting.js";
import { mainCheckoutOf } from "../braids/worktrees.js";
import { titleRepoName } from "../braids/title.js";
import { braidHome } from "../notify/config.js";
import { readProjects, samePath } from "../projects/list.js";
import { logPace, type PaceRow } from "./log.js";
import type { TakenPlace } from "./places.js";
import { providerState, readPace, updatePace, type Claim, type PaceFile, type ProviderState, type Turn } from "./state.js";

const MIN = 60_000;
/** A count older than this isn't known any more (the tick leaves out a snapshot of that age too). */
export const COUNT_STALE_MS = 5 * MIN;
/** A place taken by a launch whose worker is never counted is let go after this. */
export const CLAIM_MS = 20 * MIN;
/** How long a free place is kept for the programme whose turn it is. */
export const TURN_MS = 30 * MIN;
/** A programme that took nothing isn't told again for the same braid within this, unless the places fill up meanwhile. */
export const PASSED_MS = 4 * 60 * MIN;

export interface GateOptions {
  readonly home?: string;
  readonly now?: Date;
  readonly alive?: (pid: number) => boolean;
}

/** Who asks for a place. */
export interface Ask {
  readonly provider: string;
  readonly project: string;
  /** The item that would start: `0135/J`, or `0033`. */
  readonly item: string;
  readonly programme: string | null;
  /** Its braid had started before. */
  readonly started: boolean;
  /** Items the asker knows are finished, which an older count may still show. */
  readonly finished?: ReadonlySet<string>;
  /** Items the asker knows aren't started: a place counted under one is the one its braid keeps between two strands (0135/K). */
  readonly unstarted?: ReadonlySet<string>;
  /** A relaunch while the braid stands in the line (0135/P): a place's turn is for what waits there, so it stays. */
  readonly fromLine?: true;
}

export interface Counted {
  readonly places: number;
  readonly taken: readonly TakenPlace[];
  /** The turns that keep a free place from the asker: another programme's, or another braid's of its own that the PM took. */
  readonly kept: readonly Turn[];
}

/**
 * `off`: nothing waits (the mode isn't `on`); `unknown`: it goes ahead, with why; `has`: the item has its place already. Of a launch
 * (0135/K): `sentBack`, its braid goes back to its line; `inPlace`, a next strand goes on in its braid's place; `released`, the places
 * the launch's own replaces, and `turn` the programme's turn it used, which `releaseClaim` gives back.
 */
export type Answer =
  | { readonly kind: "off" }
  | { readonly kind: "unknown"; readonly why: string }
  | ({ readonly kind: "has" | "free" | "none"; readonly sentBack?: true; readonly inPlace?: true; readonly released?: readonly TakenPlace[]; readonly turn?: Turn } & Counted);

const same = (a: TakenPlace, b: TakenPlace): boolean => a.project === b.project && a.id === b.id;
const within = (at: string, ms: number, now: number): boolean => Math.abs(now - Date.parse(at)) < ms;
const braidOf = (item: string): string => item.slice(0, 4);

export const liveClaims = (s: Pick<ProviderState, "claims">, now: number): readonly Claim[] => s.claims.filter((c) => within(c.at, CLAIM_MS, now));

/** What takes the places now: the last count and the launches since. */
export function takenNow(s: Pick<ProviderState, "taken" | "claims">, now: number): TakenPlace[] {
  return [...s.taken, ...liveClaims(s, now).filter((c) => !s.taken.some((t) => same(t, c))).map(({ project, id }) => ({ project, id }))];
}

/** The answer from one provider's state, of a board that acts. Pure. */
export function judge(s: ProviderState, ask: Ask, now: number): Answer {
  if (s.places === null) {
    return { kind: "unknown", why: "no board has counted them yet" };
  }
  if (s.takenAt === null || !within(s.takenAt, COUNT_STALE_MS, now)) {
    return { kind: "unknown", why: "the last count is too old" };
  }
  const { places } = s;
  const taken = takenNow(s, now).filter((t) => t.project !== ask.project || ask.finished?.has(t.id) !== true);
  if (taken.some((t) => t.project === ask.project && t.id === ask.item)) {
    return { kind: "has", places, taken, kept: [] };
  }
  const free = places - taken.length;
  if (free > 0 && s.unread.length > 0) {
    return { kind: "unknown", why: `${s.unread.join(", ")} can't be read` };
  }
  const kept = s.turns.filter((t) => {
    const mine = t.project === ask.project && t.programme === ask.programme;
    // A programme may use what it was offered for any of its braids, and a started braid goes before a new one another was offered the place for.
    const open = t.state === "taken" ? mine && t.braid === braidOf(ask.item) : mine || (ask.started && !t.started);
    return !open && within(t.at, TURN_MS, now);
  });
  return { kind: free > kept.length ? "free" : "none", places, taken, kept: free > 0 ? kept : [] };
}

/** A counted place of the braid that no strand works in: the strand is finished, or not started yet (the kept place). */
const spare = (t: TakenPlace, ask: Ask): boolean => ask.finished?.has(t.id) === true || ask.unstarted?.has(t.id) === true;

/**
 * A launch's answer (0135/K): a marked braid's next strand is refused, and a braid whose places are all spare goes on in one of them,
 * also while overbooked. Takes are judged by `judge` alone, so a braid from the line needs a really free place.
 */
function forLaunch(s: ProviderState, ask: Ask, now: number): Answer {
  const answer = judge(s, ask, now);
  if (answer.kind === "off" || answer.kind === "unknown") {
    return answer;
  }
  const counted = s.taken.filter((t) => ofBraid(t, ask));
  // A strand already at work is no next strand.
  if (counted.some((t) => t.goesBack === true) && !counted.some((t) => t.id === ask.item && !spare(t, ask))) {
    return { ...answer, kind: "none", sentBack: true };
  }
  // A launch the count doesn't show yet uses its place already.
  const launched = liveClaims(s, now).some((c) => ofBraid(c, ask) && c.id !== ask.item && ask.finished?.has(c.id) !== true);
  const goesOn = !launched && counted.length > 0 && counted.every((t) => spare(t, ask));
  const kept = answer.kind === "has" && counted.some((t) => t.id === ask.item && spare(t, ask));
  return (answer.kind === "none" && goesOn) || kept ? { ...answer, kind: "has", inPlace: true } : answer;
}

const ofBraid = (t: TakenPlace, ask: Ask): boolean => t.project === ask.project && braidOf(t.id) === braidOf(ask.item);

/** The state to judge by, or why there is none. Reads only. */
function look(provider: string, o: GateOptions): { readonly state: ProviderState } | Extract<Answer, { kind: "off" | "unknown" }> {
  const home = o.home ?? braidHome();
  let pace: PaceFile;
  try {
    pace = readPace(home);
  } catch {
    return { kind: "unknown", why: "pace.json can't be read" };
  }
  if (pace.mode !== "on") {
    return { kind: "off" };
  }
  if (!live(readLease(join(actingDir(home), `${providerKey(provider)}.json`)), o.now ?? new Date(), ACTING_STALE_MS, o.alive)) {
    return { kind: "unknown", why: "no board acts for it" };
  }
  return { state: providerState(pace, provider) };
}

/** Whether a place is free for the asker; nothing is taken. */
export function askPlace(ask: Ask, o: GateOptions = {}): Answer {
  const seen = look(ask.provider, o);
  return "state" in seen ? judge(seen.state, ask, (o.now ?? new Date()).getTime()) : seen;
}

/** Changes one provider's state under the lock, only while the mode is `on`; returns why it couldn't, or null. */
function change(provider: string, o: GateOptions, work: (s: ProviderState) => ProviderState | null): string | null {
  try {
    updatePace((pace) => {
      const next = pace.mode === "on" ? work(providerState(pace, provider)) : null;
      return { pace: next === null ? null : { ...pace, providers: { ...pace.providers, [provider]: next } }, result: undefined };
    }, o.home ?? braidHome());
    return null;
  } catch {
    return "pace.json can't be read or written";
  }
}

const rowOf = (ask: Ask, event: PaceRow["event"], role: string, at: Date, why: string | null, a: Counted | null): PaceRow => ({
  at: at.getTime(), provider: ask.provider, event, why, project: ask.project, item: ask.item, role, placesBefore: a?.places ?? null, placesAfter: a?.places ?? null, taken: a?.taken.length ?? null,
});

/**
 * A worker's launch: takes the place under the lock and logs the start, or logs the refusal and takes nothing. `goes` lets a launch
 * go ahead with no place free: a relaunch of an item worked on in the last 24 hours, or one the user asked for by name.
 */
export function claimPlace(ask: Ask, goes: "relaunch" | "over-places" | null, o: GateOptions = {}): Answer {
  const at = o.now ?? new Date();
  const now = at.getTime();
  const seen = look(ask.provider, o);
  if (!("state" in seen)) {
    return seen;
  }
  let answer: Answer = { kind: "off" };
  let released: readonly TakenPlace[] = [];
  let turn: Turn | undefined;
  const failed = change(ask.provider, o, (s) => {
    answer = forLaunch(s, ask, now);
    if (answer.kind === "none" && answer.sentBack === true && goes === null) {
      // Its place is let go now, so nothing before the next count takes the braid for one that has a place.
      const gone = (t: TakenPlace): boolean => ofBraid(t, ask) && (t.id === ask.item || ask.finished?.has(t.id) === true);
      return { ...s, taken: s.taken.filter((t) => !gone(t)), claims: s.claims.filter((c) => !gone(c)) };
    }
    if (answer.kind === "unknown" || (answer.kind === "none" && goes === null)) {
      return null;
    }
    const mine = (t: Turn): boolean => t.project === ask.project && t.programme === ask.programme;
    // The braid's own turn ends, or else the one its programme was offered.
    const used = ask.fromLine === true ? undefined : s.turns.find((t) => mine(t) && t.braid === braidOf(ask.item)) ?? s.turns.find((t) => mine(t) && t.state !== "taken");
    turn = used;
    const place = { project: ask.project, id: ask.item };
    // The braid's places nobody works in become this launch's, so it never holds two for one.
    released = s.taken.filter((t) => ofBraid(t, ask) && t.id !== ask.item && spare(t, ask));
    return { ...s, taken: s.taken.filter((t) => !released.includes(t)), claims: [...liveClaims(s, now).filter((c) => !same(c, place)), { ...place, at: at.toISOString() }], turns: s.turns.filter((t) => t !== used) };
  });
  if (failed !== null) {
    return { kind: "unknown", why: failed };
  }
  const got = answer as Answer;
  if (got.kind === "none" || got.kind === "free" || got.kind === "has") {
    const why = got.kind === "none" ? (goes ?? (got.kept.length > 0 ? "kept" : null)) : got.kind === "has" && got.inPlace !== true ? "relaunch" : null;
    // A strand going on in its braid's place is a normal launch: its row counts what the others take.
    const before = got.inPlace === true ? { ...got, taken: got.taken.filter((t) => !(ofBraid(t, ask) && spare(t, ask))) } : got;
    logPace([rowOf(ask, got.kind === "none" && goes === null ? "refused" : "launched", "worker", at, why, before)], o.home);
    return { ...got, ...(released.length === 0 ? {} : { released }), ...(turn === undefined ? {} : { turn }) };
  }
  return got;
}

/** Lets go of a place whose launch failed after it, and gives back the places it had replaced and the programme's turn it used. */
export function releaseClaim(ask: Ask, o: GateOptions = {}, released: readonly TakenPlace[] = [], turn?: Turn): void {
  change(ask.provider, o, (s) => {
    const back = turn !== undefined && !s.turns.some((t) => t.project === turn.project && t.programme === turn.programme && t.braid === turn.braid) ? [turn] : [];
    return { ...s, taken: [...s.taken, ...released.filter((r) => !s.taken.some((t) => same(t, r)))], claims: s.claims.filter((c) => !same(c, { project: ask.project, id: ask.item })), turns: [...s.turns, ...back] };
  });
}

/** What a take got: the answer, and how to give the place back (null when it kept none). */
export interface Reserved {
  readonly answer: Answer;
  readonly undo: (() => void) | null;
}

/**
 * A take from the line: judges under the lock and keeps the free place for the braid until its launch, so two takes at once never both
 * get the last one, and nobody else is told of it. A place kept for this braid already stays as it is, and isn't this take's to give back.
 */
export function reserveTurn(ask: Ask & { readonly programme: string }, o: GateOptions = {}): Reserved {
  const at = o.now ?? new Date();
  const seen = look(ask.provider, o);
  if (!("state" in seen)) {
    return { answer: seen, undo: null };
  }
  const braid = braidOf(ask.item);
  const mine = (t: Turn): boolean => t.project === ask.project && t.programme === ask.programme;
  const taken = (t: Turn): boolean => mine(t) && t.state === "taken" && t.braid === braid;
  let answer: Answer = { kind: "off" };
  let replaced: readonly Turn[] | null = null;
  const failed = change(ask.provider, o, (s) => {
    answer = judge(s, ask, at.getTime());
    if (answer.kind !== "free" || s.turns.some((t) => taken(t) && within(t.at, TURN_MS, at.getTime()))) {
      return null;
    }
    const goes = (t: Turn): boolean => mine(t) && (t.state !== "taken" || t.braid === braid);
    replaced = s.turns.filter(goes);
    return { ...s, turns: [...s.turns.filter((t) => !goes(t)), { project: ask.project, programme: ask.programme, braid, started: ask.started, state: "taken", at: at.toISOString() }] };
  });
  if (failed !== null) {
    return { answer: { kind: "unknown", why: failed }, undo: null };
  }
  const before = replaced as readonly Turn[] | null;
  return { answer, undo: before === null ? null : () => void change(ask.provider, o, (s) => ({ ...s, turns: [...s.turns.filter((t) => !taken(t)), ...before] })) };
}

/** Logs a take that got no place (`over` false), or one that went ahead without one. */
export function logTake(ask: Ask, answer: Counted, over: boolean, o: GateOptions = {}): void {
  logPace([rowOf(ask, over ? "given" : "refused", "take", o.now ?? new Date(), over ? "over-places" : answer.kept.length > 0 ? "kept" : null, answer)], o.home);
}

/** The turns of `project` whose PM isn't told yet, with their provider; empty when the mode isn't `on`. */
export function untold(project: string, o: GateOptions = {}): (Turn & { readonly provider: string })[] {
  const now = (o.now ?? new Date()).getTime();
  let pace: PaceFile;
  try {
    pace = readPace(o.home);
  } catch {
    return [];
  }
  return pace.mode !== "on" ? [] : Object.entries(pace.providers).flatMap(([provider, s]) => s.turns.filter((t) => t.project === project && t.state === "new" && within(t.at, TURN_MS, now)).map((t) => ({ ...t, provider })));
}

/** The PM of this turn was told: its time starts now. */
export function markTold(turn: Turn & { readonly provider: string }, o: GateOptions = {}): void {
  const at = o.now ?? new Date();
  let counted: Counted | null = null;
  change(turn.provider, o, (s) => {
    counted = s.places === null ? null : { places: s.places, taken: takenNow(s, at.getTime()), kept: [] };
    return { ...s, turns: s.turns.map((t) => (t.state === "new" && t.project === turn.project && t.programme === turn.programme && t.braid === turn.braid ? { ...t, state: "told", at: at.toISOString() } : t)) };
  });
  logPace([rowOf({ ...turn, item: turn.braid }, "told", "pm", at, null, counted)], o.home);
}

/** The first braid of a programme's line that needs a place to go on (started ones first). */
export interface Waiter {
  readonly project: string;
  readonly programme: string;
  readonly braid: string;
  readonly started: boolean;
  /** Since when it waits (ISO); null when the line doesn't say. */
  readonly since: string | null;
  /** Null: the first provider with places. */
  readonly provider: string | null;
  /** Every braid of the programme, to count the places it has in use. */
  readonly braids: readonly string[];
}

/**
 * Whose turn the free places are: a started braid before a new one, then the programme with fewer places in use, then the one that
 * waited longest. One turn per free place. With `stay` (paused, or a project not counted) nobody new is chosen. Pure.
 */
export function turnsAfter(was: readonly Turn[], input: { readonly places: number | null; readonly taken: readonly TakenPlace[]; readonly waiters: readonly Waiter[]; readonly stay: boolean }, at: Date): Pick<ProviderState, "turns" | "next"> {
  const now = at.getTime();
  const uses = (w: Waiter): number => input.taken.filter((t) => t.project === w.project && w.braids.includes(braidOf(t.id))).length;
  const since = (w: Waiter): number => (w.since === null ? Number.POSITIVE_INFINITY : Date.parse(w.since));
  const order = [...input.waiters].sort((a, b) => Number(b.started) - Number(a.started) || uses(a) - uses(b) || (since(a) === since(b) ? 0 : since(a) - since(b)) || `${a.project} ${a.programme}`.localeCompare(`${b.project} ${b.programme}`));
  const nextOf = (w: Pick<Waiter, "project" | "braid"> | undefined): TakenPlace | null => (w === undefined ? null : { project: w.project, id: w.braid });
  const free = input.places === null ? 0 : input.places - input.taken.length;
  if (free <= 0) {
    return { turns: [], next: nextOf(order[0]) };
  }
  const of = (t: Turn, w: Waiter): boolean => t.project === w.project && t.programme === w.programme;
  const current = (t: Turn): boolean => within(t.at, TURN_MS, now);
  // A taken turn ends with its time; one not taken stays as a memory, so the same PM isn't told again and again.
  const kept = was.filter((t) => (t.state === "taken" ? current(t) : within(t.at, PASSED_MS, now) && order.some((w) => of(t, w))));
  const passed = kept.filter((t) => !current(t));
  const turns = kept.filter(current).slice(0, free);
  const open = order.filter((w) => !passed.some((t) => of(t, w) && t.braid === w.braid));
  for (const w of input.stay ? [] : open) {
    if (turns.length < free && !turns.some((t) => t.state !== "taken" && of(t, w))) {
      turns.push({ project: w.project, programme: w.programme, braid: w.braid, started: w.started, state: "new", at: at.toISOString() });
    }
  }
  return { turns: [...turns, ...passed], next: nextOf(turns.find((t) => t.state !== "taken") ?? open[0]) };
}

/** The served project's name of a checkout, as the acting board names it: its entry in the project list, else the repository's name. */
export function projectName(root: string, home: string = braidHome()): string {
  const main = mainCheckoutOf(root);
  try {
    const listed = main === null ? undefined : readProjects(home).find((p) => samePath(p.path, main));
    return listed?.name ?? titleRepoName(root);
  } catch {
    // An unreadable list is `braid projects`' to report.
    return titleRepoName(root);
  }
}

/** `no free place on Claude: 2 allowed, 3 taken (0027/B, 0031/A, 0033)`; another project's item with its project. */
export function noPlaceWords(ask: Pick<Ask, "provider" | "project">, a: Counted): string {
  const list = a.taken.map((t) => (t.project === ask.project ? t.id : `${t.project} ${t.id}`)).join(", ");
  const kept = a.kept.map((t) => `${t.project === ask.project ? "" : `${t.project} `}${t.braid} of pm/${t.programme} until ${new Date(Date.parse(t.at) + TURN_MS).toISOString().slice(11, 16)}Z`).join(", ");
  return `no free place on ${ask.provider}: ${a.places} allowed, ${a.taken.length} taken${list === "" ? "" : ` (${list})`}${kept === "" ? "" : `, and what is free is kept for ${kept}`}`;
}

/** The one line of a launch or take that goes ahead without knowing the places. */
export const uncheckedWords = (provider: string, why: string): string => `note: the places on ${provider} aren't known (${why}), so nothing waited for one\n`;
