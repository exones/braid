// Holds (0086/C, docs/cli.md "Pauses"): a deliberate hold lives in one place, `.braid/pauses.json` (src/braids/pauses.ts), one
// record per braid. Everything that must honour a hold (the board's lanes and cards, its limit pause and resume, the nudge, the
// reminders, the wake, the PM's routing, `braid start` and `braid done`) reads holds through `holdsOf` here. A programme's hold is
// one record per open braid of it, tagged with the programme. An older plan file that still says `hold:` or `state: held` and has no
// record tagged with its programme is read the same way, as a fallback, until the PM skill stops writing it (0086/H).
import type { Plan } from "./plan.js";
import { clearPause, editPauses, loadPauses, reasonOf, setPause, type Holder, type Pause } from "./pauses.js";

/** A programme's plan as the holds read it (the board's `PlanRead` fits). */
export interface PlanSource {
  readonly slug: string;
  readonly plan: Plan | null;
}

/** The braids of a plan that are still open: rows with a braid that is neither done nor dropped. */
export function openBraids(plan: Plan): string[] {
  return plan.rows.flatMap((r) => (r.braid === null || r.state === "done" || r.state === "dropped" ? [] : [r.braid]));
}

/** Whether a plan file says it is held (`hold:` or `state: held`), and isn't over. */
export const planSaysHeld = (plan: Plan): boolean => (plan.hold !== null || plan.state === "held") && plan.state !== "done" && plan.state !== "stopped";

/** The hold an older plan's `hold:` / `state: held` puts on one of its braids: by the PM, for the programme. */
function planHold(slug: string, plan: Plan, braid: string, now: Date): Pause {
  return { braid, reason: "hold", words: plan.hold?.words ?? null, provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: plan.thread ?? "", by: "pm", who: "pm", programme: slug, at: plan.hold?.since ?? now.toISOString() };
}

/**
 * The one reader: every hold of a project, by braid. The records' holds first; then, for a plan that says it is held and has no
 * record tagged with its programme, each open braid of it without a hold of its own reads as held by the PM.
 */
export function holdsOf(pauses: readonly Pause[], plans: readonly PlanSource[], now: Date = new Date()): Map<string, Pause> {
  const out = new Map<string, Pause>();
  for (const p of pauses) {
    if (reasonOf(p) === "hold") {
      out.set(p.braid, p);
    }
  }
  const recorded = new Set(pauses.flatMap((p) => (p.programme === undefined ? [] : [p.programme])));
  for (const { slug, plan } of plans) {
    if (plan === null || !planSaysHeld(plan) || recorded.has(slug)) {
      continue;
    }
    for (const braid of openBraids(plan)) {
      if (!out.has(braid)) {
        out.set(braid, planHold(slug, plan, braid, now));
      }
    }
  }
  return out;
}

/** `holdsOf` on the records as `.braid/pauses.json` holds them now. */
export function holdsAt(root: string, plans: readonly PlanSource[], now: Date = new Date()): Map<string, Pause> {
  return holdsOf(loadPauses(root).pauses, plans, now);
}

/** Whether a braid is paused (any record) or held (an older plan's hold too): what `braid start` and `braid accept` route by. */
export function pausedOrHeld(root: string, braid: string, plans: readonly PlanSource[]): boolean {
  const records = loadPauses(root).pauses;
  return records.some((p) => p.braid === braid) || holdsOf(records, plans).has(braid);
}

/** The pause records with every hold over them, by braid: what the board shows. A hold wins over a limit record: it outlives it (D90). */
export function withHolds(plans: readonly PlanSource[], pauses: ReadonlyMap<string, Pause>, now: Date = new Date()): Map<string, Pause> {
  const out = new Map(pauses);
  for (const [braid, hold] of holdsOf([...pauses.values()], plans, now)) {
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

/** Holds one braid (`braid pause <n> --hold`, the board's card Hold): replaces any record of it, a limit pause too. */
export function holdBraid(root: string, braid: string, h: HoldInput): { readonly record: Pause; readonly done: "recorded" | "updated" | "unchanged" } {
  const record = holdRecord(braid, h);
  return { record, done: setPause(root, record) };
}

/** Lifts one braid's hold (`braid resume <n>`, the board's card Go); null when it has none (a limit pause is left alone). */
export function goBraid(root: string, braid: string): Pause | null {
  return clearPause(root, braid, (p) => reasonOf(p) === "hold");
}

export interface ProgrammeHeld {
  /** The braids held for the programme now (new or updated records). */
  readonly held: readonly string[];
  /** The braids already held this way, unchanged. */
  readonly unchanged: readonly string[];
  /** The braids that keep a hold of their own (or another programme's), left alone. */
  readonly kept: readonly Pause[];
}

const sameHold = (a: Pause, b: Pause): boolean => JSON.stringify({ ...a, at: "" }) === JSON.stringify({ ...b, at: "" });

/**
 * Holds a programme (`braid pause --programme`, the board's programme Hold): one hold record per open braid of its plan, tagged with
 * the programme, in one locked write. A braid's own hold stays as it is; a limit record is replaced (a hold outlives a limit).
 */
export function holdProgramme(root: string, slug: string, braids: readonly string[], h: HoldInput): ProgrammeHeld {
  return editPauses(root, (list) => {
    const held: string[] = [];
    const unchanged: string[] = [];
    const kept: Pause[] = [];
    let next = [...list];
    for (const braid of braids) {
      const old = next.find((p) => p.braid === braid);
      if (old !== undefined && reasonOf(old) === "hold" && old.programme !== slug) {
        kept.push(old);
        continue;
      }
      const record = holdRecord(braid, h, slug);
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

/** Lifts a programme's hold (`braid resume --programme`, the board's programme Go): clears the holds tagged with it, and no other record. */
export function goProgramme(root: string, slug: string): Pause[] {
  return editPauses(root, (list) => {
    const gone = list.filter((p) => reasonOf(p) === "hold" && p.programme === slug);
    return { next: gone.length === 0 ? null : list.filter((p) => !gone.includes(p)), out: gone };
  });
}
