// Holds (0086/C, docs/cli.md "Pauses"): a deliberate hold lives in one place, the record branch `braid-requests` (0162/C,
// src/braids/holdrecord.ts, read and written through the pauses store's view in src/braids/pauses.ts), one record per braid. Everything that must honour a hold (the board's lanes and cards, its limit pause and resume, the nudge, the
// reminders, the wake, the PM's routing, `braid start` and `braid done`) reads holds through `holdsOf` here. A programme's hold is
// one record per open braid of it, tagged with the programme. An older plan file that still says `hold:` or `state: held` and has no
// record tagged with its programme is read the same way, as a fallback, until the PM skill stops writing it (0086/H). A Go for the
// programme (`goProgramme`, or the release of its last tagged hold) stamps `programme:<slug>` in `.braid/resumed.json`: from then
// on the plan's hold reads again only when its `hold:` time is newer, so a stale plan hold never comes back.
import type { Plan } from "./plan.js";
import type { PlanSource, SprinterLink } from "./sprinters.js";
import { editPauses, knownPauses, loadPauses, markResumed, readablePauses, reasonOf, resumedAt, type Holder, type Pause } from "./pauses.js";
import { localPrefixes, scrub } from "./cleanup-request.js";
import { REQUESTS_BRANCH } from "./requests.js";
import { LockError } from "./state.js";
import { hostname, userInfo } from "node:os";

/** When a programme's hold was last let go (ms), or 0: the plan fallback reads only a plan hold newer than this. */
export type Released = (slug: string) => number;
const none: Released = () => 0;
const releaseKey = (slug: string): string => `programme:${slug}`;

/** The release times of a project's programmes, from `.braid/resumed.json`. */
export const releasedIn =
  (root: string): Released =>
  (slug) =>
    resumedAt(root, releaseKey(slug));

/** Records that a programme's hold was let go at `at`, so its plan's older `hold:` / `state: held` no longer reads. */
export function markReleased(root: string, slug: string, at: Date): void {
  markResumed(root, [releaseKey(slug)], at);
}

/** Whether an older plan's own hold still reads: it says held and is newer than the last Go (the caller checks for tagged records). */
export function planHoldReads(slug: string, plan: Plan, released: Released = none): boolean {
  const gone = released(slug);
  return planSaysHeld(plan) && (gone === 0 || (plan.hold !== null && Date.parse(plan.hold.since) > gone));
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

/** The hold an older plan's `hold:` / `state: held` puts on one of its braids: by the PM, for the programme. */
function planHold(slug: string, plan: Plan, braid: string, now: Date): Pause {
  return { braid, reason: "hold", words: plan.hold?.words ?? null, provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: plan.thread ?? "", by: "pm", who: "pm", programme: slug, at: plan.hold?.since ?? now.toISOString(), fromPlan: true };
}

/**
 * The one reader: every hold of a project, by braid. The records' holds first; then, for a plan that says it is held and has no
 * record tagged with its programme, each open braid of it without a hold of its own reads as held by the PM.
 */
export function holdsOf(pauses: readonly Pause[], plans: readonly PlanSource[], now: Date = new Date(), released: Released = none): Map<string, Pause> {
  const out = new Map<string, Pause>();
  for (const p of pauses) {
    if (reasonOf(p) === "hold") {
      out.set(p.braid, p);
    }
  }
  const recorded = new Set(pauses.flatMap((p) => (p.programme === undefined ? [] : [p.programme])));
  for (const { slug, plan, sprinters } of plans) {
    if (plan === null || recorded.has(slug) || !planHoldReads(slug, plan, released)) {
      continue;
    }
    for (const braid of openBraids(plan, sprinters)) {
      if (!out.has(braid)) {
        out.set(braid, planHold(slug, plan, braid, now));
      }
    }
  }
  return out;
}

/**
 * The braids an older plan's own hold holds, whatever Hold all recorded for them (0086/F): Hold all tells their threads but isn't
 * their holder, so nothing tells them to go while the plan still holds them.
 */
export function planHeldOf(pauses: readonly Pause[], plans: readonly PlanSource[], now: Date = new Date(), released: Released = none): Set<string> {
  const others = pauses.filter((p) => p.fromPlan !== true && p.all === undefined);
  return new Set([...holdsOf(others, plans, now, released)].flatMap(([braid, p]) => (p.fromPlan === true ? [braid] : [])));
}

/**
 * Whether an older plan's hold would still hold a braid once its own hold record is lifted (0170/D). The plan of the programme its
 * own hold is tagged with doesn't: releasing that record releases it, or other records tagged with it already outrank it.
 */
export function planStillHolds(braid: string, pauses: readonly Pause[], plans: readonly PlanSource[], now: Date = new Date(), released: Released = none): boolean {
  const own = pauses.find((p) => p.braid === braid && reasonOf(p) === "hold");
  const rest = pauses.filter((p) => p.braid !== braid);
  return planHeldOf(rest, plans.filter((s) => s.slug !== own?.programme), now, released).has(braid);
}

/** `holdsOf` on the records as `.braid/pauses.json` holds them now. */
export function holdsAt(root: string, plans: readonly PlanSource[], now: Date = new Date()): Map<string, Pause> {
  return holdsOf(loadPauses(root).pauses, plans, now, releasedIn(root));
}

/** Whether a braid is paused (any record) or held (an older plan's hold too): what `braid start` and `braid accept` route by. */
export function pausedOrHeld(root: string, braid: string, plans: readonly PlanSource[]): boolean {
  const { pauses: records, note } = loadPauses(root);
  // An unreadable hold file is unknown, and unknown counts as held (0086/F).
  if (note !== null) {
    return true;
  }
  return records.some((p) => p.braid === braid) || holdsOf(records, plans, new Date(), releasedIn(root)).has(braid);
}

/** The pause records with every hold over them, by braid: what the board shows. A hold wins over a limit record: it outlives it (D90). */
export function withHolds(plans: readonly PlanSource[], pauses: ReadonlyMap<string, Pause>, now: Date = new Date(), released: Released = none): Map<string, Pause> {
  const out = new Map(pauses);
  for (const [braid, hold] of holdsOf([...pauses.values()], plans, now, released)) {
    out.set(braid, hold);
  }
  return out;
}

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
  type Out = { readonly record: Pause; readonly done: "recorded" | "updated" | "unchanged" | "held"; readonly old: string | undefined };
  const out = editPauses<Out>(root, (list) => {
    const prior = list.find((p) => p.braid === braid);
    if (prior !== undefined && reasonOf(prior) === "hold" && o.refuseHeld === true) {
      return { next: null, out: { record: prior, done: "held" as const, old: undefined } };
    }
    const record = over(holdRecord(braid, h), prior);
    if (prior !== undefined && sameHold(prior, record)) {
      return { next: null, out: { record: prior, done: "unchanged" as const, old: undefined } };
    }
    return { next: [...list.filter((p) => p.braid !== braid), record], out: { record, done: prior === undefined ? ("recorded" as const) : ("updated" as const), old: prior?.programme } };
  });
  // Replacing a programme's last tagged hold is its release too: the plan's older hold must not come back.
  if (out.old !== undefined && noneLeft(root, out.old)) {
    markReleased(root, out.old, h.at);
  }
  return { record: out.record, done: out.done };
}
/** Whether no record is tagged with this programme any more; false while the hold file is unreadable (unknown is no release, 0086/F). */
const noneLeft = (root: string, slug: string): boolean => knownPauses(root).pauses?.some((p) => p.programme === slug) === false;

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
 * Lifts one braid's hold (`braid resume <n>`, the board's card Go); null when it has none (a limit pause is left alone). A limit
 * pause the hold kept goes back in the same write. The release of a programme's last tagged hold counts as the programme's Go, so its
 * plan's older hold doesn't hold every braid again.
 */
export function goBraid(root: string, braid: string, at: Date = new Date()): Pause | null {
  if (!readablePauses(root).some((p) => p.braid === braid && reasonOf(p) === "hold")) {
    return null;
  }
  const gone = editPauses(root, (list) => {
    const old = list.find((p) => p.braid === braid && reasonOf(p) === "hold");
    return { next: old === undefined ? null : release(list, [old]), out: old ?? null };
  });
  const slug = gone?.programme;
  if (slug !== undefined && noneLeft(root, slug)) {
    markReleased(root, slug, at);
  }
  return gone;
}

export interface AllHeld {
  /** The braids Hold all holds now that had no hold. */
  readonly held: readonly string[];
  /** The braids that had a hold of their own: they keep it, and Hold all is their second holder. */
  readonly joined: readonly string[];
}

/**
 * Hold all (0086/F, `braid pause --all`, the board's header button): one hold per braid, marked `all`, in one locked write. A braid
 * with a hold of its own keeps it and gets Hold all as its second holder; a limit record goes under the new hold.
 */
export function holdAll(root: string, braids: readonly string[], h: HoldInput): AllHeld {
  checkHoldText(root, h);
  return editPauses<AllHeld>(root, (list) => {
    const held: string[] = [];
    const joined: string[] = [];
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
    return { next: held.length + joined.length === 0 ? null : next, out: { held, joined } };
  });
}

export interface AllGone {
  /** The Hold all holds cleared: their threads are free (a limit pause kept under one is back). */
  readonly released: readonly Pause[];
  /** Braids that stay held by a later hold: only the Hold all hold kept under it went. */
  readonly stays: readonly string[];
}

/** A record without Hold all as its second holder. */
function withoutAll(p: Pause): Pause {
  const { heldAll: _all, ...rest } = p;
  return rest;
}

/** Go all (0086/F): lifts Hold all as a holder, first or second, and no other holder or record. */
export function goAll(root: string): AllGone {
  return editPauses<AllGone>(root, (list) => {
    const released = list.filter((p) => reasonOf(p) === "hold" && p.all !== undefined);
    const under = list.filter((p) => reasonOf(p) === "hold" && p.all === undefined && p.heldAll !== undefined);
    const next = release(list, released).map((p) => (under.includes(p) ? withoutAll(p) : p));
    return { next: released.length + under.length === 0 ? null : next, out: { released, stays: under.map((p) => p.braid) } };
  });
}

export interface ProgrammeHeld {
  /** The braids held for the programme now (new or updated records). */
  readonly held: readonly string[];
  /** The braids already held this way, unchanged. */
  readonly unchanged: readonly string[];
  /** The braids that keep a hold of their own (or another programme's), left alone. */
  readonly kept: readonly Pause[];
  /** `refuseHeld`: the programme already had a hold, so nothing was written. */
  readonly already?: boolean;
}

/**
 * Holds a programme (`braid pause --programme`, the board's programme Hold): one hold record per open braid of its plan, tagged with
 * the programme, in one locked write. A braid's own hold stays as it is; a limit record is kept under the hold (`limit`, put back by
 * its Go). `refuseHeld` (the board's Hold): a programme that already has a tagged hold is left as it is (`already`).
 */
export function holdProgramme(root: string, slug: string, braids: readonly string[], h: HoldInput, o: { readonly refuseHeld?: boolean } = {}): ProgrammeHeld {
  checkHoldText(root, h);
  return editPauses<ProgrammeHeld>(root, (list) => {
    if (o.refuseHeld === true && list.some((p) => reasonOf(p) === "hold" && p.programme === slug)) {
      return { next: null, out: { held: [], unchanged: [], kept: [], already: true } };
    }
    const held: string[] = [];
    const unchanged: string[] = [];
    const kept: Pause[] = [];
    let next = [...list];
    for (const braid of braids) {
      const old = next.find((p) => p.braid === braid);
      // A Hold all hold isn't "the braid's own": the programme joins it as a holder (0086/F).
      if (old !== undefined && reasonOf(old) === "hold" && old.programme !== slug && old.all === undefined) {
        kept.push(old);
        continue;
      }
      const record = over(holdRecord(braid, h, slug), old);
      if (old !== undefined && sameHold(old, record)) {
        unchanged.push(braid);
        continue;
      }
      next = [...next.filter((p) => p.braid !== braid), record];
      held.push(braid);
    }
    return { next: held.length === 0 ? null : next, out: { held, unchanged, kept } };
  });
}

/**
 * Lifts a programme's hold (`braid resume --programme`, the board's programme Go): clears the holds tagged with it, and no other
 * record. When it cleared some, or `planHeld` (the plan's own hold still reads), it marks the programme released, so an older plan's
 * `hold:` / `state: held` no longer reads (a newer `hold:` does). A Go that changes nothing records nothing.
 */
export function goProgramme(root: string, slug: string, at: Date = new Date(), planHeld = false): Pause[] {
  const gone = editPauses(root, (list) => {
    const out = list.filter((p) => reasonOf(p) === "hold" && p.programme === slug);
    return { next: out.length === 0 ? null : release(list, out), out };
  });
  if (gone.length > 0 || planHeld) {
    markReleased(root, slug, at);
  }
  return gone;
}
