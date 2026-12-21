// Holds (docs/cli.md "Holds"): who may not work, and why. Three things hold a braid (0180), and `holdsOf` is the one reader of them:
// - a hold of its own: one record on `braid-requests` (src/braids/holdrecord.ts), through the pauses store's view (src/braids/pauses.ts);
// - its programme's hold: the `hold:` line of the plan on `pm/<slug>`, one switch over every open braid of it, later ones and a sprinter's
//   too, with nothing written on them (written by src/board/switch.ts);
// - Hold all: one switch over every open braid, `holds/all.json` on `braid-requests`.
// A braid may be let run despite a switch that stays on (a `despite` release in its own file, later than the switch's hold). What can't
// be read is held. Everything that must honour a hold (the lanes, the limit pause and resume, the nudge, the reminders, the wake, the
// take, `braid start`, `launch` and `accept`) reads it here. Before 0180 a programme's hold was one record per braid, tagged with the
// programme: those still read as that programme's one hold, and its release clears them.
import type { Hold, Plan } from "./plan.js";
import { rowOf, type PlanSource, type SprinterLink } from "./sprinters.js";
import { editPauses, editResumed, knownPauses, loadPauses, patchPauses, patchTold, reasonOf, resumedAt, resumedValue, toldIn, type Holder, type Pause, type ToldOf } from "./pauses.js";
import { loadLifecycle } from "./lifecycle.js";
import { HOLD_ALL, loadPublicHolds, pauseOfPublic, publicOf, UNREADABLE_RUN, type HoldsRead, type PublicHold } from "./holdrecord.js";
import { localPrefixes, scrub } from "./cleanup-request.js";
import { REQUESTS_BRANCH } from "./requests.js";
import { LockError } from "./state.js";
import { hostname, userInfo } from "node:os";

/** A time (ms) kept on this machine per programme, or 0. */
export type Released = (slug: string) => number;
const none: Released = () => 0;
const releaseKey = (slug: string): string => `programme:${slug}`;

/** The release times of a project's programmes, from `.braid/resumed.json`. */
export const releasedIn =
  (root: string): Released =>
  (slug) =>
    resumedAt(root, releaseKey(slug));

/**
 * What releases of a programme ended on this machine (0180): the times of the `hold:` lines they read, and the texts of the copies of the
 * plan they read (a bare `state: held` has no time). A copy of the plan that says one of them no longer holds; a later hold has a new time,
 * or a new text, and does. Two machines' clocks are never compared.
 */
export interface Ended {
  readonly lines: ReadonlySet<number>;
  readonly texts: ReadonlySet<string>;
}
const NOTHING: Ended = { lines: new Set(), texts: new Set() };
const endedKey = (slug: string): string => `programme-ended:${slug}`;
/** The most of each kind kept per programme. */
const KEEP = 50;

/** One copy of a plan as read: the plan and the hash of its text. */
export interface PlanCopy {
  readonly plan: Plan;
  readonly key?: string | undefined;
}

/** The copies of a programme's plan this machine read: the chosen one, and the other where the local and the remote copies diverged. */
export const copiesOf = (read: PlanSource): PlanCopy[] => [...(read.plan === null ? [] : [{ plan: read.plan, key: read.key }]), ...(read.beside === undefined ? [] : [{ plan: read.beside, key: read.besideKey }])];

/** What a release that read these copies ends: every hold line in them, and their texts. */
export const endsOf = (copies: readonly PlanCopy[]): Ended => ({
  lines: new Set(copies.flatMap((c) => (c.plan.hold === null ? [] : [Date.parse(c.plan.hold.since)]))),
  texts: new Set(copies.flatMap((c) => (c.key === undefined ? [] : [c.key]))),
});

/** What releases of `slug` ended here. */
export function endedIn(root: string, slug: string): Ended {
  const v = resumedValue(root, endedKey(slug));
  const o = typeof v === "object" && v !== null ? (v as { lines?: unknown; texts?: unknown }) : {};
  const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);
  return { lines: new Set(strings(o.lines).map((s) => Date.parse(s)).filter((n) => !Number.isNaN(n))), texts: new Set(strings(o.texts)) };
}

/** Records that a release read these copies of the plan and ended what they say. */
export function markEnded(root: string, slug: string, copies: readonly PlanCopy[]): void {
  const now = endsOf(copies);
  if (now.lines.size + now.texts.size === 0) {
    return;
  }
  const was = endedIn(root, slug);
  editResumed(root, endedKey(slug), () => ({
    lines: [...new Set([...was.lines, ...now.lines])].slice(-KEEP).map((n) => new Date(n).toISOString()),
    texts: [...new Set([...was.texts, ...now.texts])].slice(-KEEP),
  }));
}

/** What the holds are read from besides the records and the plans. In one argument, so no reader can leave one of them out. */
export interface HoldFacts {
  /** When a Go of a braid older than 0180 let a programme go; it left the plan's hold as it was. */
  readonly released: Released;
  /** What releases of each programme ended on this machine. */
  readonly ended: (slug: string) => Ended;
  /** When each braid was let run despite a switch that stays on (`HoldsRead.despite`). */
  readonly despite: HoldsRead["despite"];
  /** When each braid's hold was last released by a release from before 0182 (`HoldsRead.freed`). */
  readonly freed: HoldsRead["freed"];
  /** When a braid (or a strand of it) last got a lifecycle event (ms), or 0: its later work. */
  readonly worked: (braid: string) => number;
  /** Hold all, when it is on. */
  readonly all: HoldsRead["all"];
  /** What the board did on this machine for a switch's hold of a braid. */
  readonly told: ToldOf;
  /** The open braids the caller reads about (not Done or Dropped): Hold all, and a plan whose braids aren't known, hold each of them. */
  readonly open: readonly string[];
}

export const NO_FACTS: HoldFacts = { released: none, ended: () => NOTHING, despite: new Map(), freed: new Map(), worked: () => 0, all: null, told: () => ({}), open: [] };

/** The facts of a repository, for these open braids. */
export function factsIn(root: string, open: readonly string[], lifecycle: typeof loadLifecycle = loadLifecycle): HoldFacts {
  const { despite, freed, all } = loadPublicHolds(root);
  // Read once, and only when an old local record asks: each read starts Git.
  let last: Map<string, number> | null = null;
  const worked = (braid: string): number => {
    if (last === null) {
      last = new Map();
      for (const [id, l] of lifecycle(root)) {
        const n = id.split("/")[0] ?? id;
        last.set(n, Math.max(last.get(n) ?? 0, ...l.events.map((e) => Date.parse(e.at) || 0)));
      }
    }
    return last.get(braid) ?? 0;
  };
  return { released: releasedIn(root), ended: (slug) => endedIn(root, slug), despite, freed, worked, all, told: toldIn(root), open };
}

/**
 * Whether a copy of a plan holds by itself: it says held, and no release here ended it (its text, or its line). Nor what a Go from before
 * 0180 let go, which never touched the plan; that Go says nothing of a line written since 0180 (it names who holds), as its release clears it.
 */
export function planHoldReads(slug: string, plan: Plan, facts: Pick<HoldFacts, "released" | "ended"> = NO_FACTS, key?: string): boolean {
  const ended = facts.ended(slug);
  if (!planSaysHeld(plan) || (key !== undefined && ended.texts.has(key))) {
    return false;
  }
  const gone = facts.released(slug);
  if (plan.hold === null) {
    return gone === 0;
  }
  const since = Date.parse(plan.hold.since);
  return !ended.lines.has(since) && (since > gone || readHoldLine(plan.hold.words).who !== null);
}

/** A programme's plan as the holds read it (the board's `PlanRead` fits), with its sprinter braids (0134). */
export type { PlanSource } from "./sprinters.js";

/** The braids of a plan that are still open: rows with a braid that is neither done nor dropped, then the sprinter braids tied to it that are not Done (0134). */
export function openBraids(plan: Plan, sprinters: readonly SprinterLink[] = []): string[] {
  const rows = plan.rows.flatMap((r) => (r.braid === null || r.state === "done" || r.state === "dropped" ? [] : [r.braid]));
  return [...rows, ...sprinters.flatMap((s) => (s.done === true || rows.includes(s.braid) ? [] : [s.braid]))];
}

/** Whether a plan file says it is held (`hold:` or `state: held`), and isn't over. */
export const planSaysHeld = (plan: Plan): boolean => (plan.hold !== null || plan.state === "held") && plan.state !== "done" && plan.state !== "stopped";

const WHO: Readonly<Record<Holder, string>> = { user: "the user", pm: "the PM", coordinator: "the coordinator" };
const LINE = /^(.*) \(held by (the user|the PM|the coordinator)(?:; waits for (.+))?\)$/;

/** A hold as the plan's `hold:` line says it: the line's format is as old readers know it, so who held it and what it waits for are part of the words. */
export const holdLine = (h: Pick<HoldInput, "words" | "who" | "waitsFor" | "at">): Hold => ({ since: h.at.toISOString(), words: `${h.words} (held by ${WHO[h.who]}${h.waitsFor === null ? "" : `; waits for ${h.waitsFor}`})` });

/** `holdLine` read back; a line without that ending was written by hand, by the PM (`who` null). */
export function readHoldLine(words: string): { readonly words: string; readonly who: Holder | null; readonly waitsFor: string | null } {
  const m = LINE.exec(words);
  const who = (Object.keys(WHO) as Holder[]).find((k) => WHO[k] === m?.[2]);
  return m === null || who === undefined ? { words, who: null, waitsFor: null } : { words: m[1] ?? "", who, waitsFor: m[3] ?? null };
}

/** A programme's hold, whatever it is read from. */
export interface SwitchHold {
  readonly slug: string;
  /** Since when (ISO): its plan line's time, or the oldest of its tagged records. */
  readonly since: string;
  readonly words: string | null;
  readonly who: Holder;
  readonly waitsFor: string | null;
  readonly thread: string;
  /** The board tells its threads nothing: the PM wrote the line by hand, or the plan can't be read. */
  readonly quiet: boolean;
  /** Why it only counts as held (an unreadable or diverged plan); null when it says so itself. */
  readonly unknown: string | null;
  /** The plan's own line says it (not only records tagged with it). */
  readonly line: boolean;
  /** Which run of the hold what the board did belongs to: its time, or a fixed word for one without a time (`state: held` with no `hold:`, an unreadable plan). */
  readonly run: string;
  /** It is from before 0180: tagged records, or a plan line that names no holder; a release from before 0182 lets its braid run. */
  readonly old: boolean;
  /** Held again since 0180 with other words or by someone else, over tagged records: what it says is the plan's line. */
  readonly reheld: boolean;
  /** The braids it holds, before those with a hold of their own and those let run despite it. */
  readonly braids: readonly string[];
}

/** The run of a hold that says no time: `since` is then when it is read, so it can't name the run. */
export const NO_TIME = "no time";

const holdsIt = (p: Pause): boolean => reasonOf(p) === "hold";
/** A hold of the braid's own: no programme's and not Hold all's. */
const ownHold = (p: Pause): boolean => holdsIt(p) && p.programme === undefined && p.all === undefined;

/** A record of `.braid/pauses.json` tagged with a programme (from before 0162/C): it holds at most the braid it names. */
const localTagged = (p: Pause): p is Pause & { readonly programme: string } => holdsIt(p) && p.local === true && p.programme !== undefined;

/**
 * Such a record holds nothing once its programme's plan runs with no hold line and the braid worked, or the programme or the braid was
 * released, after it was written. When that can't be told it holds its braid.
 */
function outdated(p: Pause, plans: readonly PlanSource[], facts: HoldFacts): boolean {
  if (!localTagged(p)) {
    return false;
  }
  const read = plans.find((x) => x.slug === p.programme);
  const copies = read === undefined ? [] : copiesOf(read);
  if (read?.unknown != null || copies.length === 0 || !copies.every((c) => c.plan.state === "running" && c.plan.hold === null)) {
    return false;
  }
  const releases = [...facts.despite.values()].map((by) => by.get(p.programme) ?? 0);
  return Math.max(facts.worked(p.braid), facts.released(p.programme), facts.freed.get(p.braid) ?? 0, ...releases) > Date.parse(p.at);
}

/** The records that still say something: an outdated one goes, and a limit pause it kept stands in its place. */
const current = (records: readonly Pause[], plans: readonly PlanSource[], facts: HoldFacts): Pause[] =>
  records.flatMap((p) => (!outdated(p, plans, facts) ? [p] : p.limit === undefined ? [] : [p.limit]));

/** The records among `pauses`: a list `holdsOf` already completed (the board's) gives back what it was read from. */
function recordsOf(pauses: readonly Pause[]): Pause[] {
  return pauses.flatMap((p) => {
    if (p.run !== undefined) {
      return p.limit === undefined ? [] : [p.limit];
    }
    if (p.heldAll?.run !== undefined) {
      const { heldAll: _all, ...rest } = p;
      return [rest];
    }
    return [p];
  });
}

/** The hold of one programme, or null: its plan's line, the records tagged with it from before 0180, or that the plan can't be read. `records`: without the outdated ones (`current`). */
function holdOfProgramme(slug: string, records: readonly Pause[], plans: readonly PlanSource[], facts: HoldFacts, now: Date): SwitchHold | null {
  const read = plans.find((p) => p.slug === slug);
  const all = records.filter((p) => holdsIt(p) && p.programme === slug).sort((a, b) => a.at.localeCompare(b.at));
  // Records only this machine has never make the programme's hold: each holds its own braid (`holdsOf`).
  const tagged = all.filter((p) => !localTagged(p));
  const first = tagged[0];
  // Each copy of the plan on its own (two, where the local and the remote copies diverged): held when either holds, as that copy says.
  const holding = (read === undefined ? [] : copiesOf(read)).find((c) => planHoldReads(slug, c.plan, facts, c.key))?.plan;
  const plan = holding ?? read?.plan ?? null;
  const line = holding !== undefined;
  const unknown = read?.unknown ?? null;
  const named = unknown === null ? [] : (read?.named ?? facts.open.filter((b) => !plans.some((p) => rowOf(p, b))));
  const over = plan !== null && (plan.state === "done" || plan.state === "stopped");
  // What can't be read holds the braids it names, whatever the copy that can be read says (unknown is held).
  const covers = [...new Set([...(plan === null || over ? [] : openBraids(plan, read?.sprinters)), ...named])];
  if (first === undefined && !line && (unknown === null || covers.length === 0)) {
    return null;
  }
  const written = holding?.hold ?? null;
  const old = !line ? first !== undefined : written === null || readHoldLine(written.words).who === null || (first !== undefined && first.at <= written.since);
  const said = written === null ? null : readHoldLine(written.words);
  const reheld = first !== undefined && said !== null && said.who !== null && (said.words !== (first.words ?? "") || said.who !== (first.who ?? (first.by === "board" ? "pm" : first.by)));
  const base = { slug, line, old, reheld, braids: [...new Set([...covers, ...all.map((p) => p.braid)])] };
  const since = holding === undefined ? null : (holding.hold?.since ?? now.toISOString());
  if (first !== undefined && (since === null || first.at <= since)) {
    const own = { words: first.words ?? null, who: first.who ?? (first.by === "board" ? "pm" : first.by), waitsFor: first.waitsFor ?? null };
    return { ...base, since: first.at, run: first.at, ...(reheld && said !== null && said.who !== null ? { words: said.words, who: said.who, waitsFor: said.waitsFor } : own), thread: first.thread, quiet: false, unknown: null };
  }
  if (since !== null && plan !== null && holding !== undefined) {
    const said = holding.hold === null ? null : readHoldLine(holding.hold.words);
    const who = said?.who ?? "pm";
    return { ...base, since, run: holding.hold === null ? NO_TIME : since, words: said?.words ?? null, who, waitsFor: said?.waitsFor ?? null, thread: who === "pm" ? (plan.thread ?? "") : "", quiet: said?.who == null, unknown: null };
  }
  return { ...base, since: now.toISOString(), run: NO_TIME, words: `the plan of pm/${slug} can't be read, so it counts as held: ${unknown ?? ""}`, who: "pm", waitsFor: null, thread: "", quiet: true, unknown };
}

/** The hold of programme `slug` now, or null. */
export const programmeHold = (slug: string, pauses: readonly Pause[], plans: readonly PlanSource[], facts: HoldFacts, now: Date = new Date()): SwitchHold | null => holdOfProgramme(slug, current(recordsOf(pauses), plans, facts), plans, facts, now);

/** Whether `braid` was let run despite the switch `by` (a programme's slug, or `HOLD_ALL`) after it was turned on. */
const runsDespite = (facts: HoldFacts, braid: string, by: string, since: string): boolean => (facts.despite.get(braid)?.get(by) ?? 0) > Date.parse(since);

/** Whether `braid` runs despite this programme's hold: let so since it was turned on, or (a hold older than 0180) released since. */
const runsDespiteHold = (facts: HoldFacts, braid: string, h: SwitchHold): boolean => runsDespite(facts, braid, h.slug, h.since) || (h.old && (facts.freed.get(braid) ?? 0) > Date.parse(h.since));

/** The programme a braid runs despite the hold of, or `HOLD_ALL`, with when it was let; null for one that is held or under no switch. */
export function despiteHold(braid: string, pauses: readonly Pause[], plans: readonly PlanSource[], facts: HoldFacts, now: Date = new Date()): { readonly programme: string | null; readonly at: string } | null {
  const records = current(recordsOf(pauses), plans, facts);
  const freed = facts.freed.get(braid);
  for (const slug of new Set([...(facts.despite.get(braid)?.keys() ?? []), ...(freed === undefined ? [] : plans.map((p) => p.slug))])) {
    const at = facts.despite.get(braid)?.get(slug);
    if (slug === HOLD_ALL) {
      if (facts.all !== null && runsDespite(facts, braid, slug, facts.all.hold.at)) {
        return { programme: null, at: new Date(at ?? 0).toISOString() };
      }
      continue;
    }
    const h = holdOfProgramme(slug, records, plans, facts, now);
    // Freed alone counts only where the plan lists the braid.
    if (h !== null && (at !== undefined || h.braids.includes(braid)) && runsDespiteHold(facts, braid, h)) {
      return { programme: slug, at: new Date(at ?? freed ?? 0).toISOString() };
    }
  }
  return null;
}

/**
 * The one reader: every hold of a project, by braid. A braid's own hold first; then its programme's, then Hold all's, each marked `via`,
 * over every open braid without a hold of its own that wasn't let run despite it. A limit pause of the braid stays under it (`limit`).
 */
export function holdsOf(pauses: readonly Pause[], plans: readonly PlanSource[], now: Date = new Date(), facts: HoldFacts = NO_FACTS): Map<string, Pause> {
  const records = current(recordsOf(pauses), plans, facts);
  const read = new Map<string, SwitchHold | null>();
  const programmeOf = (slug: string): SwitchHold | null => {
    if (!read.has(slug)) {
      read.set(slug, holdOfProgramme(slug, records, plans, facts, now));
    }
    return read.get(slug) ?? null;
  };
  // A local record of a programme that isn't held is a hold of that braid alone.
  const lone = records.filter((p) => localTagged(p) && programmeOf(p.programme) === null).map((p): Pause => ({ ...p, old: true }));
  const out = new Map<string, Pause>([...records.filter(ownHold), ...lone].map((p) => [p.braid, p]));
  const recordOf = new Map(records.map((p) => [p.braid, p]));
  const under = (braid: string): Partial<Pause> => {
    const limit = limitUnder(recordOf.get(braid));
    return limit === undefined ? {} : { limit };
  };
  for (const slug of new Set([...plans.map((p) => p.slug), ...records.flatMap((p) => (holdsIt(p) && p.programme !== undefined ? [p.programme] : []))])) {
    const h = programmeOf(slug);
    for (const braid of h?.braids ?? []) {
      if (h === null || out.has(braid)) {
        continue;
      }
      const r = recordOf.get(braid);
      const says = { words: h.words, who: h.who, waitsFor: h.waitsFor, at: h.since };
      // Held again since 0180, the board tells it as any new hold.
      const old = h.old && !h.reheld ? { old: true as const } : {};
      if (r !== undefined && holdsIt(r) && r.programme === slug) {
        out.set(braid, { ...r, ...says, ...old, via: "programme" });
      } else if (!runsDespiteHold(facts, braid, h)) {
        const p: Pause = { ...holdRecord(braid, { words: h.words ?? "", who: h.who, waitsFor: h.waitsFor, thread: h.thread, at: new Date(h.since) }, slug), ...says, via: "programme", run: h.run, ...old, ...(h.quiet ? { fromPlan: true as const } : {}), ...under(braid) };
        out.set(braid, { ...p, ...facts.told(p) });
      }
    }
  }
  const all = facts.all;
  const marked = records.filter((p) => holdsIt(p) && p.all !== undefined);
  for (const braid of new Set([...marked.map((p) => p.braid), ...(all === null ? [] : [...facts.open, ...out.keys()])])) {
    const r = recordOf.get(braid);
    const had = out.get(braid);
    if (had === undefined && r !== undefined && holdsIt(r) && r.all !== undefined) {
      out.set(braid, { ...r, via: "all" });
      continue;
    }
    // What the board did for the braid under Hold all counts for the hold that joined it, so nobody is told twice; and a hold the board
    // keeps quiet about is told once Hold all is on too.
    const join = (hold: Pause, heldAll: Pause): void => {
      const { fromPlan: _quiet, ...loud } = hold;
      const done = hold.run === undefined || hold.replies !== undefined ? {} : r?.all !== undefined ? delivery(r) : facts.told(heldAll);
      out.set(braid, { ...loud, ...done, heldAll: holderIn(heldAll) });
    };
    if (all === null) {
      // An older braid's Hold all: marks only, no switch.
      if (had !== undefined && had.heldAll === undefined && r?.all !== undefined) {
        join(had, r);
      }
      continue;
    }
    if (runsDespite(facts, braid, HOLD_ALL, all.hold.at)) {
      continue;
    }
    const p: Pause = { ...pauseOfPublic(braid, all.hold), all: all.hold.all ?? all.hold.at, via: "all", run: all.run, ...(all.run === UNREADABLE_RUN ? { fromPlan: true as const } : {}) };
    if (had === undefined) {
      const full = { ...p, ...under(braid) };
      out.set(braid, { ...full, ...facts.told(full) });
    } else if (had.heldAll === undefined) {
      join(had, p);
    }
  }
  return out;
}

/** The switch over a braid, whatever hold of its own it has: its programme's hold (`heldAll`: Hold all too), or Hold all's; null when none is. */
export function switchOver(braid: string, pauses: readonly Pause[], plans: readonly PlanSource[], now: Date = new Date(), facts: HoldFacts = NO_FACTS): Pause | null {
  const records = recordsOf(pauses);
  const own = records.find((p) => p.braid === braid && ownHold(p));
  const p = holdsOf(own === undefined ? records : records.filter((x) => x !== own), plans, now, facts.open.includes(braid) ? facts : { ...facts, open: [...facts.open, braid] }).get(braid);
  // A hold of the braid alone (a local record) is no switch.
  return (p !== undefined && (p.via !== undefined || p.heldAll !== undefined) ? p : undefined) ?? (own?.heldAll === undefined ? null : { ...own.heldAll, via: "all" });
}

/** `holdsOf` on the repository as it is now, for these open braids. */
export function holdsAt(root: string, plans: readonly PlanSource[], open: readonly string[], now: Date = new Date()): Map<string, Pause> {
  return holdsOf(loadPauses(root).pauses, plans, now, factsIn(root, open));
}

/** Whether a braid is paused (any record) or held (by a switch too): what `braid start` and `braid accept` route by. */
export function pausedOrHeld(root: string, braid: string, plans: readonly PlanSource[]): boolean {
  const { pauses: records, note } = loadPauses(root);
  // An unreadable hold file is unknown, and unknown counts as held (0086/F).
  if (note !== null) {
    return true;
  }
  return records.some((p) => p.braid === braid && !holdsIt(p)) || holdsOf(records, plans, new Date(), factsIn(root, [braid])).has(braid);
}

/** The pause records with every hold over them, by braid: what the board shows. A hold wins over a limit record: it outlives it (D90). */
export function withHolds(plans: readonly PlanSource[], pauses: ReadonlyMap<string, Pause>, now: Date = new Date(), facts: HoldFacts = NO_FACTS): Map<string, Pause> {
  const out = new Map(pauses);
  for (const [braid, p] of pauses) {
    if (outdated(p, plans, facts)) {
      if (p.limit === undefined) {
        out.delete(braid);
      } else {
        out.set(braid, p.limit);
      }
    }
  }
  for (const [braid, hold] of holdsOf([...pauses.values()], plans, now, facts)) {
    out.set(braid, hold);
  }
  return out;
}

/**
 * After a release: which of the braids just released another hold still holds, and that hold takes over whom the board told (its targets,
 * replies, stop), so nobody is told again and the last release reaches every thread ever told.
 */
export function stillHeld(root: string, gone: readonly Pause[], plans: readonly PlanSource[], now: Date = new Date()): Set<string> {
  const after = holdsAt(root, plans, gone.map((p) => p.braid), now);
  for (const p of gone) {
    const on = after.get(p.braid);
    const missing = (p.targets ?? []).filter((t) => !(on?.targets ?? []).some((x) => x.thread === t.thread));
    if (on === undefined || p.replies === undefined || (missing.length === 0 && on.replies !== undefined)) {
      continue;
    }
    const { limit: _limit, ...was } = delivery(p);
    const take = (q: Pause): Pause => ({ ...q, ...was, targets: [...(p.targets ?? []), ...(q.targets ?? []).filter((t) => !(p.targets ?? []).some((x) => x.thread === t.thread))] });
    if (on.run === undefined) {
      patchPauses(root, [p.braid], take, holdsIt);
    } else {
      patchTold(root, [on], take);
    }
  }
  return new Set(gone.flatMap((p) => (after.has(p.braid) ? [p.braid] : [])));
}

/** Whether a braid is off because of itself: a hold of its own, or a limit pause (under a switch's hold too). Only that is the Held lane (0180). */
export const heldItself = (p: Pause): boolean => p.via === undefined || p.limit !== undefined;

/** What a hold says: its words, who held it, what it waits for, the thread that recorded it and when. */
export interface HoldInput {
  readonly words: string;
  readonly who: Holder;
  readonly waitsFor: string | null;
  readonly thread: string;
  readonly at: Date;
}

/** A hold's words or what it waits for name a local path, user or host: refused, as the hold record is public (0162/C). A `LockError`, so every command and action says it. */
export class HoldTextError extends LockError {}

/** This machine's user and host names, as a hold's text may not name them: each at least 3 characters (a host's first label too). */
export function machineNames(): string[] {
  const names: string[] = [];
  try {
    names.push(userInfo().username);
  } catch {
    // no user name to read
  }
  const host = hostname();
  names.push(host, host.split(".")[0] ?? "");
  return [...new Set(names.filter((n) => n.length >= 3))];
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A Tailscale machine name (`box.tail1234.ts.net`). */
const TAILSCALE = /(?<![\w-])[\w-]+(?:\.[\w-]+)*\.ts\.net(?![\w-])/i;
/** An IPv4 address. */
const IPV4 = /(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w.]*\d)/;
/** An IPv6 address: eight groups, or a shortened one with `::`. */
const IPV6 = /(?<![\w:])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:)*:(?::?[0-9a-f]{1,4})+)(?![\w:])/i;

/** What in a hold's text names this machine or the network: a local path (as `scrub` finds them), a user or host name, a Tailscale name, an IP address; null when none. */
export function privateIn(text: string, root: string, names: readonly string[] = machineNames()): string | null {
  if (scrub(text, localPrefixes(root, [])) !== text) {
    return "a local path, user or host name";
  }
  for (const name of names) {
    if (new RegExp(`(?<![\\w-])${escape(name)}(?![\\w-])`, "i").test(text)) {
      return "this machine's user or host name";
    }
  }
  if (TAILSCALE.test(text)) {
    return "a Tailscale name";
  }
  if (IPV4.test(text) || IPV6.test(text)) {
    return "an IP address";
  }
  return null;
}

/**
 * Refuses a hold whose words or waits-for would publish on the record branch what `privateIn` finds: a local path, this machine's
 * user or host name, a Tailscale name or an IP address, before anything is written. Anything else that is private (another
 * person's name, a host this machine doesn't know) is the writer's care.
 */
export function checkHoldText(root: string, h: Pick<HoldInput, "words" | "waitsFor">, names: readonly string[] = machineNames()): void {
  for (const [what, text] of [["the hold's words", h.words], ["what the hold waits for", h.waitsFor]] as const) {
    const found = text === null ? null : privateIn(text, root, names);
    if (found !== null) {
      throw new HoldTextError(`${what} would be published on ${REQUESTS_BRANCH} and name ${found}: leave out local paths, user and host names, Tailscale names and IP addresses; nothing was held`);
    }
  }
}

/** The record of a hold. `by` stays in today's `PAUSERS` (the recording thread's kind), so an older `braid` still reads it as a hold. */
export function holdRecord(braid: string, h: HoldInput, programme?: string): Pause {
  const by = h.who === "user" ? (programme === undefined ? "coordinator" : "pm") : h.who;
  return {
    braid,
    reason: "hold",
    words: h.words,
    provider: null,
    window: null,
    label: null,
    usedPercent: null,
    resetsAt: null,
    resumeAt: null,
    task: null,
    thread: h.thread,
    by,
    who: h.who,
    ...(h.waitsFor === null ? {} : { waitsFor: h.waitsFor }),
    ...(programme === undefined ? {} : { programme }),
    at: h.at.toISOString(),
  };
}

/** The limit pause a hold over `old` keeps under it (0086/E): a limit record itself, or the one an earlier hold kept. */
const limitUnder = (old: Pause | undefined): Pause | undefined => (old === undefined ? undefined : reasonOf(old) === "limit" ? old : old.limit);

// One record per braid (0086/F). While Hold all is among its holders there may be two: the record's own fields name one, `heldAll`
// the Hold all. What the board did for the braid (whom it told, who answered, what still runs) and a kept limit pause are the
// record's, so they stay whichever holder comes or goes, and the go texts go when the last one is lifted.

/** What belongs to the braid's record whoever holds it. */
const delivery = (p: Pause): Partial<Pause> => ({
  ...(p.targets === undefined ? {} : { targets: p.targets }),
  ...(p.replies === undefined ? {} : { replies: p.replies }),
  ...(p.stop === undefined ? {} : { stop: p.stop }),
  ...(p.live === undefined ? {} : { live: p.live }),
  ...(p.limit === undefined ? {} : { limit: p.limit }),
});

/** A holder: who holds the braid and why, without the record's delivery state. */
function holderIn(p: Pause): Pause {
  const { targets: _targets, replies: _replies, stop: _stop, live: _live, limit: _limit, heldAll: _heldAll, ...holder } = p;
  return holder;
}

/** The Hold all among `old`'s holders, or none. */
const allIn = (old: Pause | undefined): Pause | undefined => (old === undefined || reasonOf(old) !== "hold" ? undefined : old.all !== undefined ? holderIn(old) : old.heldAll);

/**
 * A hold given over `old`. Where Hold all holds it, the new holder joins that record: Hold all stays a holder, and so does everything
 * the board did. Otherwise it replaces the record, with a limit pause kept under it.
 */
const over = (record: Pause, old: Pause | undefined): Pause => {
  const heldAll = allIn(old);
  if (old !== undefined && heldAll !== undefined) {
    return { ...record, ...delivery(old), heldAll };
  }
  const limit = limitUnder(old);
  return limit === undefined ? record : { ...record, limit };
};

/** The same hold, as its recorder gave it: words, who, what it waits for, the thread and the programme (not when, nor the board's parts). */
const sameHold = (a: Pause, b: Pause): boolean =>
  reasonOf(a) === "hold" && reasonOf(b) === "hold" && a.words === b.words && a.who === b.who && (a.waitsFor ?? null) === (b.waitsFor ?? null) && a.thread === b.thread && a.by === b.by && a.programme === b.programme && a.all === b.all;

/**
 * Holds one braid (`braid pause <n> --hold`, the board's card Hold): replaces any record of it, in one locked write. A limit pause it
 * replaces is kept under the hold (`limit`), so the braid's Go puts it back and the limit's own resume still reaches its agents. The
 * same hold again is `unchanged` and keeps the board's targets and replies (nothing is sent twice). `refuseHeld` (the board's Hold):
 * a braid that already has a hold is left as it is and `held` returned, so two Holds at once can't overwrite each other.
 */
export function holdBraid(root: string, braid: string, h: HoldInput, o: { readonly refuseHeld?: boolean } = {}): { readonly record: Pause; readonly done: "recorded" | "updated" | "unchanged" | "held" } {
  checkHoldText(root, h);
  type Out = { readonly record: Pause; readonly done: "recorded" | "updated" | "unchanged" | "held" };
  return editPauses<Out>(root, (list) => {
    const prior = list.find((p) => p.braid === braid);
    if (prior !== undefined && ownHold(prior) && o.refuseHeld === true) {
      return { next: null, out: { record: prior, done: "held" as const } };
    }
    const record = over(holdRecord(braid, h), prior);
    if (prior !== undefined && sameHold(prior, record)) {
      return { next: null, out: { record: prior, done: "unchanged" as const } };
    }
    return { next: [...list.filter((p) => p.braid !== braid), record], out: { record, done: prior === undefined || !ownHold(prior) ? ("recorded" as const) : ("updated" as const) } };
  });
}

/**
 * The list with the first holder of each of these records lifted: where Hold all holds it too, Hold all is the holder that stays;
 * else the record goes, and a limit pause it kept is put back in its place.
 */
function release(list: readonly Pause[], gone: readonly Pause[]): Pause[] {
  return list.flatMap((p) => {
    if (!gone.includes(p)) {
      return [p];
    }
    if (p.heldAll !== undefined) {
      return [{ ...p.heldAll, ...delivery(p) }];
    }
    return p.limit === undefined ? [] : [p.limit];
  });
}

/**
 * Lifts a braid's own hold (`braid release <n>`, the board's card Go); null when it has none: a limit pause, its programme's hold and Hold
 * all are left alone. A limit pause the hold kept goes back in the same write. A local record tagged with a programme that isn't held
 * (by these plans) is the braid's own.
 */
export function goBraid(root: string, braid: string, plans: readonly PlanSource[] = []): Pause | null {
  return editPauses(root, (list) => {
    const alone = (p: Pause): boolean => localTagged(p) && programmeHold(p.programme, list, plans, factsIn(root, [braid])) === null;
    const old = list.find((p) => p.braid === braid && (ownHold(p) || alone(p)));
    return { next: old === undefined ? null : release(list, [old]), out: old ?? null };
  });
}

/**
 * Lets one braid run while the switches that hold it stay on ("Only <n>", 0180): one `despite` event in its own file, later than the
 * holds it goes against, whatever this machine's clock says. A hold of its own and a record from before 0180 go with it.
 */
export function letRun(root: string, braid: string, o: { readonly programme: string | null; readonly all: boolean; readonly since: string }): void {
  editPauses(root, (list) => {
    const next = list.flatMap((p) => (p.braid !== braid || !holdsIt(p) ? [p] : p.heldAll !== undefined && !o.all ? [{ ...p.heldAll, ...delivery(p) }] : p.limit === undefined ? [] : [p.limit]));
    return { next, out: null, also: { despite: { braid, programme: o.programme, all: o.all, after: Date.parse(o.since) } } };
  });
}

/** Clears the records from before 0180 tagged with a programme, the last step of its release; the records it cleared. */
export function clearTagged(root: string, slug: string): Pause[] {
  if (knownPauses(root).pauses?.some((p) => holdsIt(p) && p.programme === slug) === false) {
    return [];
  }
  return editPauses(root, (list) => {
    const out = list.filter((p) => holdsIt(p) && p.programme === slug);
    return { next: out.length === 0 ? null : release(list, out), out };
  });
}

export interface AllHeld {
  /** The braids Hold all holds now that had no hold. */
  readonly held: readonly string[];
  /** The braids that had a hold of their own: they keep it, and Hold all is their second holder. */
  readonly joined: readonly string[];
}

/**
 * Hold all (0086/F, 0180; `braid hold --all`, the board's header button): `holds/all.json` says every open braid is held, later ones too.
 * The same commit marks each of `braids` (the open ones now) with its own `all` hold, for an older braid, which can't read that file; a
 * braid with a hold of its own keeps it and gets Hold all as its second holder, and a limit record goes under the mark.
 */
export function holdAll(root: string, braids: readonly string[], given: HoldInput): AllHeld {
  checkHoldText(root, given);
  return editPauses<AllHeld>(root, (list, read) => {
    // Later than every release under an earlier Hold all, whatever the clock that wrote it said: else it would read as let run despite this one.
    const past = [...read.despite.values()].map((by) => (by.get(HOLD_ALL) ?? 0) + 1);
    const h = { ...given, at: new Date(Math.max(given.at.getTime(), ...past)) };
    const held: string[] = [];
    const joined: string[] = [];
    const on = publicOf({ ...holdRecord("all", h), all: h.at.toISOString() });
    let next = [...list];
    for (const braid of braids) {
      const old = next.find((p) => p.braid === braid);
      const mine = { ...holdRecord(braid, h), all: h.at.toISOString() };
      if (old !== undefined && reasonOf(old) === "hold") {
        if (old.all === undefined && old.heldAll === undefined) {
          next = next.map((p) => (p === old ? { ...old, heldAll: mine } : p));
          joined.push(braid);
        }
        continue;
      }
      next = [...next.filter((p) => p.braid !== braid), over(mine, old)];
      held.push(braid);
    }
    const also: { all: PublicHold } | null = read.all === null && on !== null ? { all: on } : null;
    return { next: held.length + joined.length === 0 && also === null ? null : next, out: { held, joined }, ...(also === null ? {} : { also }) };
  });
}

export interface AllGone {
  /** The Hold all holds cleared: their threads are free (a limit pause kept under one is back). */
  readonly released: readonly Pause[];
  /** Braids that stay held by a later hold: only the Hold all hold kept under it went. */
  readonly stays: readonly string[];
  readonly on: boolean;
}

/** A record without Hold all as its second holder. */
function withoutAll(p: Pause): Pause {
  const { heldAll: _all, ...rest } = p;
  return rest;
}

/** Go all (0086/F): turns Hold all off and lifts its marks, first or second holder, and no other holder or record; `on`: whether it was on. */
export function goAll(root: string): AllGone {
  return editPauses<AllGone>(root, (list, read) => {
    const released = list.filter((p) => reasonOf(p) === "hold" && p.all !== undefined);
    const under = list.filter((p) => reasonOf(p) === "hold" && p.all === undefined && p.heldAll !== undefined);
    const next = release(list, released).map((p) => (under.includes(p) ? withoutAll(p) : p));
    const on = read.all !== null || released.length + under.length > 0;
    return { next: on ? next : null, out: { released, stays: under.map((p) => p.braid), on }, ...(read.all === null ? {} : { also: { all: null } }) };
  });
}
