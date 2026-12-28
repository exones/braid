// The pace on the acting board (0135/C): once per refresh, for each provider account whose lease this board holds, keep what was
// read of its windows, count the places taken over the served projects, run the rule once, write `pace.json` and the decision log,
// and ask T3 for a new reading when the last one is old (never waiting for it). A board that holds a provider's lease also writes
// the machine thresholds' seed once (src/braids/machine-limits.ts), never from an empty project list and never while a project
// can't be read. With the mode `off` it does nothing but the seed; with `on` it also gives the free places their turns (gate.ts).
// It never starts, stops or holds an agent.
import { join } from "node:path";
import type { Good } from "../board/feed.js";
import type { LimitsView } from "../board/limits.js";
import { mainCheckout } from "../board/t3.js";
import { t3Home } from "../braids/limits.js";
import { ensureMachineLimits, readMachineLimits, unreadableNote } from "../braids/machine-limits.js";
import { loadReviews } from "../braids/reviews.js";
import { logTimes } from "../braids/stale.js";
import { withStatuses } from "../braids/lifecycle.js";
import { planRuns } from "../braids/sprinters.js";
import { braidHome } from "../notify/config.js";
import { COUNT_STALE_MS, liveClaims, takenNow, turnsAfter, type Waiter } from "./gate.js";
import { logPace, type PaceRow } from "./log.js";
import { goingBack, type BraidRank, type GoesBack } from "./order.js";
import { addSpan, decide, middle, overbooked, shareOf, type TakenPlace } from "./places.js";
import { linesOf, pacedProviders, pacedWindows, paceReading, workerProviders, type PacedWindow, type PaceReading } from "./read.js";
import { ASK_EVERY_MS, mayAsk, type Refresher } from "./refresh.js";
import { LOOK_BACK_HOURS } from "./speed.js";
import { providerState, readPace, updatePace, type ProviderState } from "./state.js";
import { betweenStrands, rankOf, takenIn, uncountable, type CountedItem, type PlaceSource } from "./taken.js";

/** One served project with its last snapshot, as the tick reads it. */
export interface PaceProject {
  readonly name: string;
  readonly root: string;
  readonly good: Omit<PlaceSource, "board"> & { readonly sig: Pick<Good["sig"], "now" | "lifecycle" | "plans">; readonly board: PlaceSource["board"] & { readonly limits?: LimitsView | null } };
}

export interface PaceTickOptions {
  readonly home?: string;
  readonly caches?: string;
  /** Every project the board serves now, also one with no snapshot yet; absent: the ones given. */
  readonly served?: readonly { readonly name: string }[];
  /** The braids that wait for a place in the programmes' lines; asked for only with the mode `on`. */
  readonly waiters?: (projects: readonly PaceProject[]) => readonly Waiter[];
  /** Asks T3 for a new reading; absent: never asked. */
  readonly refresh?: Refresher;
  /** Where a failure is told (the board's standard error). */
  readonly warn?: (line: string, once?: string) => void;
}

/** The places taken over the projects, each story or strand once, the started items that are quiet, and the projects that couldn't be counted (a snapshot older than `COUNT_STALE_MS` isn't); with `paced` (the mode is `on`) also the braids between two strands and the order's facts of each braid. */
export function countPlaces(projects: readonly PaceProject[], served: readonly { readonly name: string }[], now: number, paced = false): { readonly taken: CountedItem[]; readonly quiet: CountedItem[]; readonly unread: string[]; readonly between: ReturnType<typeof betweenStrands>; readonly ranks: BraidRank[] } {
  const items = new Map<string, CountedItem>();
  const between: ReturnType<typeof betweenStrands> = [];
  const ranks: BraidRank[] = [];
  const counted = new Set<string>();
  for (const p of projects) {
    if (uncountable(p.good) !== null || now - p.good.sig.now.getTime() > COUNT_STALE_MS) {
      continue;
    }
    counted.add(p.name);
    // One repository may be listed twice, under two names or as a worktree.
    const checkout = mainCheckout(p.root);
    const records = loadReviews(p.root);
    const lines = linesOf([p.root]);
    const life = p.good.sig.lifecycle ?? new Map();
    // Only the pace that acts reads these, so a fault in them never stops the measuring.
    if (paced) {
      const programmes = new Map((p.good.sig.plans ?? []).flatMap((r) => (r.plan !== null && planRuns(r.plan) ? r.plan.rows.flatMap((x) => (x.braid === null ? [] : [[x.braid, r.slug] as const])) : [])));
      between.push(...betweenStrands(p.name, p.good, lines, now));
      ranks.push(...p.good.braids.map((b) => rankOf(p.name, withStatuses(b, life, p.good.github.prs), programmes.get(b.number) ?? null, records, life)));
    }
    for (const t of takenIn(p.name, p.good, records, lines, now, (item) => logTimes(p.root, item))) {
      const key = `${checkout}\n${t.id}`;
      const had = items.get(key);
      if (had === undefined || (had.quiet && !t.quiet)) {
        items.set(key, t);
      }
    }
  }
  const all = [...items.values()];
  return { between, ranks, taken: all.filter((t) => !t.quiet), quiet: all.filter((t) => t.quiet), unread: [...new Set([...served, ...projects].map((p) => p.name))].filter((name) => !counted.has(name)) };
}

/** The window that decides: the long one that would end highest, else the first long one. */
export function deciding(windows: readonly PacedWindow[]): PacedWindow | null {
  const long = windows.filter((w) => w.long);
  return long.reduce<PacedWindow | null>((a, w) => (a === null || (w.forecast !== null && (a.forecast === null || middle(w.forecast) - w.aim > middle(a.forecast) - a.aim)) ? w : a), null);
}

/** The reading is old enough to ask for a new one: over 15 minutes, or from before a window's reset. */
const old = (reading: PaceReading, now: number): boolean =>
  reading.measured && reading.ageMinutes !== null && (reading.ageMinutes * 60_000 > ASK_EVERY_MS || reading.windows.some((w) => w.resetsAt !== null && Date.parse(w.resetsAt) <= now));

/** Runs one tick for the providers `acts` says this board holds. Never throws: a failure is warned and the next tick tries again. */
export function paceTick(projects: readonly PaceProject[], at: Date, acts: (provider: string | null) => boolean, opts: PaceTickOptions = {}): void {
  const home = opts.home ?? braidHome();
  const caches = opts.caches ?? join(t3Home(), "caches");
  const warn = opts.warn ?? (() => {});
  const roots = projects.map((p) => p.root);
  let lines;
  let machine;
  try {
    lines = linesOf(roots);
    // The seed is written once and for good, so only by a board that holds a provider's acting lease and serves a project.
    const accounts = [...lines.map((l) => l.instanceId), ...projects.flatMap((p) => (p.good.board.limits?.providers ?? []).map((v) => v.instanceId))];
    const writes = projects.length > 0 && accounts.some((id) => acts(id));
    machine = writes ? ensureMachineLimits(home, roots[0] ?? null, at) : readMachineLimits(home, roots[0] ?? null);
  } catch (error) {
    warn(`the machine thresholds couldn't be read or written (${error instanceof Error ? error.message : String(error)})`, "machine-limits");
    return;
  }
  if (machine.error !== null) {
    warn(`note: ${machine.error}; the defaults are used and the file is left as it is`, `machine-limits ${machine.error}`);
  }
  for (const u of machine.unreadable) {
    warn(unreadableNote(u), `machine-limits unreadable ${u.name} ${u.why}`);
  }
  const now = at.getTime();
  const rows: PaceRow[] = [];
  let ask: string[] = [];
  try {
    const { mode } = readPace(home);
    if (mode === "off") {
      return;
    }
    const waiters = mode === "on" ? (opts.waiters?.(projects) ?? []) : [];
    // A count acts only when the mode was `on` before it too: what it reads for that was read on the first mode (0135/N).
    const { taken, quiet, unread, between, ranks } = countPlaces(projects, opts.served ?? [], now, mode === "on");
    const paused = new Set(projects.flatMap((p) => (p.good.board.limits?.providers ?? []).filter((v) => v.state === "paused").map((v) => v.instanceId)));
    const workers = workerProviders(lines);
    ask = updatePace((pace) => {
      const ids = [...new Set([...pacedProviders(lines), ...Object.keys(pace.providers)])].filter((id) => acts(id));
      if (pace.mode === "off" || ids.length === 0) {
        return { pace: null, result: [] };
      }
      const providers: Record<string, ProviderState> = { ...pace.providers };
      const due: string[] = [];
      for (const id of ids) {
        const was = providerState(pace, id);
        const reading = paceReading(id, lines, machine, pace.settings, at, caches, roots[0] ?? null);
        const mine = (items: readonly CountedItem[]): Counting[] => items.filter((t) => t.provider === id || (t.provider === null && id === workers[0])).map(({ provider: _p, quiet: _q, ...t }) => t);
        const next = stepOf(id, was, { reading, windows: pacedWindows(was, reading, pace.settings, at), taken: mine(taken), quiet: mine(quiet), unread, runs: workers.includes(id), paused: paused.has(id), waiters: mode === "on" && pace.mode === "on" ? waiters.filter((w) => (w.provider ?? workers[0]) === id) : null, claiming: pace.mode === "on", between: between.filter((t) => t.provider === id || (t.provider === null && id === workers[0])).map(({ provider: _p, ...t }) => t), ranks }, pace.settings, at);
        providers[id] = next.state;
        rows.push(...next.rows);
        if (pace.settings.refresh && old(reading, now) && mayAsk(was.asked, "board", now)) {
          due.push(id);
        }
      }
      return { pace: { ...pace, providers }, result: due };
    }, home);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    warn(`the pace is off this refresh: ${why}`, `pace ${why}`);
    return;
  }
  logPace(rows, home);
  const { refresh } = opts;
  for (const id of refresh === undefined ? [] : ask) {
    // Not awaited: the reading comes with a later refresh of the board.
    void refresh?.(id, "board").catch((error: unknown) => warn(`asking T3 for a new usage reading failed (${error instanceof Error ? error.message : String(error)})`, "pace-refresh"));
  }
}

interface StepInput {
  readonly reading: PaceReading;
  readonly windows: readonly PacedWindow[];
  readonly taken: readonly Counting[];
  readonly quiet: readonly TakenPlace[];
  readonly unread: readonly string[];
  /** The provider runs workers in one of the projects. */
  readonly runs: boolean;
  readonly paused: boolean;
  /** Who waits for a place; null: nothing waits (the mode isn't `on`). */
  readonly waiters: readonly Waiter[] | null;
  /** Launches take places (the mode is `on` now, also turned on during this count): their claims stay. */
  readonly claiming: boolean;
  /** The braids between two strands, with the next strand's id (0135/K). */
  readonly between?: readonly TakenPlace[];
  /** The order's facts of the braids (0135/K). */
  readonly ranks?: readonly BraidRank[];
}

/** A counted item as the step reads it: `startedAt` tells a new one from one that comes back, and is not kept. */
type Counting = TakenPlace & { readonly startedAt?: number };

const samePlace = (a: TakenPlace, b: TakenPlace): boolean => a.project === b.project && a.id === b.id;

/**
 * The taken items with `back` set on those that came back and took the count over the number, and the ones newly so. A returning item
 * was started before the last count and held no place at it; an item started since is new, and what it adds is never called
 * overbooking. An item keeps its mark until no returning item is over any more.
 */
function marked(was: ProviderState, taken: readonly Counting[], places: number | null): { readonly taken: readonly TakenPlace[]; readonly newly: readonly TakenPlace[] } {
  const lastCount = was.takenAt === null ? Number.NaN : Date.parse(was.takenAt);
  const before = (t: TakenPlace): TakenPlace | undefined => was.taken.find((x) => samePlace(x, t));
  const fresh = (t: Counting): boolean => before(t) === undefined && t.startedAt !== undefined && t.startedAt > lastCount;
  const kept = taken.filter((t) => before(t)?.back === true);
  const returning = Number.isNaN(lastCount)
    ? []
    : taken.filter((t) => before(t) === undefined && !was.unread.includes(t.project) && !fresh(t) && (t.startedAt !== undefined || was.quiet.some((q) => samePlace(q, t))));
  const room = places === null ? 0 : Math.max(0, taken.length - taken.filter(fresh).length - places - kept.length);
  const newly = returning.slice(0, room);
  const back = new Set<TakenPlace>([...kept, ...newly]);
  const plain = taken.map(({ startedAt: _s, ...t }): TakenPlace => t);
  const out = taken.map((t, i): TakenPlace => (back.has(t) ? { ...(plain[i] as TakenPlace), back: true } : (plain[i] as TakenPlace)));
  return overbooked(out, places) > 0 ? { taken: out, newly } : { taken: plain, newly: [] };
}

/** One provider's step: what is kept of its windows, its places, and the rows of the log. Pure. */
export function stepOf(provider: string, was: ProviderState, input: StepInput, settings: Parameters<typeof decide>[1] & { readonly goesBack?: GoesBack }, at: Date): { readonly state: ProviderState; readonly rows: readonly PaceRow[] } {
  const now = at.getTime();
  const iso = at.toISOString();
  const rows: PaceRow[] = [];
  const row = (event: PaceRow["event"], extra: Partial<PaceRow>): void => void rows.push({ at: now, provider, event, placesBefore: was.places, placesAfter: was.places, ...extra });
  const windows = { ...was.windows };
  for (const w of input.windows) {
    windows[w.window.id] = w.measure;
    // A session's reset every few hours isn't worth a row.
    if (w.event !== null && w.long) {
      row(w.event, { window: w.window.id, usedBefore: w.before, usedAfter: w.window.usedPercent });
    }
  }
  if (!input.runs) {
    return { state: { ...was, windows }, rows };
  }
  // A braid between two strands keeps the place it had at the last count (0135/K): never one it had let go, and only with the pace on.
  const sameBraid = (a: TakenPlace, b: TakenPlace): boolean => a.project === b.project && a.id.slice(0, 4) === b.id.slice(0, 4);
  const held = (input.waiters === null ? [] : (input.between ?? [])).filter((k) => !input.taken.some((t) => sameBraid(t, k)) && was.taken.some((t) => sameBraid(t, k)));
  const counted: readonly Counting[] = [...input.taken, ...held];
  // The time since the last count belongs to what was counted then.
  const lastCount = was.takenAt === null ? Number.NaN : Date.parse(was.takenAt);
  const wasFull = was.places !== null && was.unread.length === 0 && was.taken.length >= was.places && now > lastCount && now - lastCount <= COUNT_STALE_MS;
  const kept = now - LOOK_BACK_HOURS * 3_600_000;
  const full = wasFull ? addSpan(was.full, [lastCount, now], kept) : was.full.filter((s) => s[1] >= kept && s[0] <= now);
  const long = input.windows.filter((w) => w.long);
  // The first number counts as a change too: the wait and the measuring start with it. One in the future (the clock was set back) counts as made now.
  const change = was.change !== null && Date.parse(was.change.at) > now ? { ...was.change, at: iso } : was.change;
  const shares = long.filter((w) => w.speed.low !== null).map((w) => shareOf(full, w.speed.since, w.speed.until));
  const made = decide(
    {
      places: was.places,
      taken: input.unread.length > 0 ? null : counted.length,
      changedAt: change === null ? null : Date.parse(change.at),
      now,
      paused: input.paused,
      fresh: input.reading.fresh,
      windows: long,
      fullShare: shares.length === 0 ? 0 : Math.min(...shares),
    },
    settings,
  );
  const by = deciding(input.windows);
  const numbers = { taken: counted.length, window: by?.window.id ?? null, speedLow: by?.speed.low ?? null, speedHigh: by?.speed.high ?? null, forecastLow: by?.forecast?.low ?? null, forecastHigh: by?.forecast?.high ?? null };
  let { noted } = was;
  const moved = made.places !== null && made.places !== was.places;
  if (moved) {
    row(made.why === "start" ? "start" : "places", { ...numbers, why: made.why, placesAfter: made.places });
    noted = null;
  } else if (made.why === "room-free" || made.why === "no-reading") {
    if (noted !== made.why) {
      row(made.why, { ...numbers, why: made.why });
      noted = made.why;
    }
  } else if (noted === "no-reading" && input.reading.fresh) {
    noted = null;
  }
  const { taken, newly } = marked(was, counted, made.places);
  const over = overbooked(taken, made.places);
  const wasOver = overbooked(was.taken, was.places);
  // The count at work in these rows leaves out what new items add, so `taken` less `placesAfter` is by how many returning items are over.
  const overRow = { placesBefore: made.places, placesAfter: made.places, taken: (made.places ?? 0) + over };
  if (over > 0) {
    for (const t of newly) {
      row("overbooked", { ...overRow, project: t.project, item: t.id });
    }
    if (newly.length === 0 && over !== wasOver) {
      row("overbooked", overRow);
    }
  } else if (wasOver > 0) {
    row("overbooked-end", overRow);
  }
  // A launch's place is its own until the count shows it.
  // A kept place doesn't end its launch's claim: the worker may not be counted when the 20 minutes are over.
  const claims = !input.claiming ? [] : liveClaims(was, now).filter((c) => !input.taken.some((t) => t.project === c.project && t.id === c.id));
  const line = input.waiters === null ? { turns: [], next: null } : turnsAfter(was.turns, { places: made.places, taken: takenNow({ taken, claims }, now), waiters: input.waiters, stay: input.paused || input.unread.length > 0 }, at);
  // Too many at work: the lowest are marked to go back after their step. Only while the pace is on and every project is counted.
  const marks = input.waiters !== null && !input.paused && input.unread.length === 0 && made.places !== null;
  const atWork = takenNow({ taken, claims }, now);
  // A mark is kept on a counted place only, so a launch the count doesn't show yet counts towards the excess and takes none.
  const back = marks ? goingBack(taken, atWork.length - (made.places as number), input.ranks ?? [], settings.goesBack ?? "started") : [];
  const stored = taken.map((t): TakenPlace => (back.some((b) => b.project === t.project && b.id === t.id) ? { ...t, goesBack: true } : t));
  return {
    state: { claims, ...line, places: made.places, change: moved ? { at: iso, from: was.places, to: made.places as number, why: made.why } : change, taken: stored, quiet: input.quiet, takenAt: iso, unread: input.unread, full, windows, asked: was.asked, noted },
    rows,
  };
}
