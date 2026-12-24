// The slot controller (0135, decision 4 with S2 and S3, Q1): one step from a provider's slots, the agents of the slotted roles
// in use, and its gap. Pure: the acting board's tick calls it with the state from `pace.json` and writes what it returns.
//   - +1 under pace, +2 wildly under, never above in use + 1 (which also brings idle slots down to in use + 1: the decay);
//     on pace, only that decay; −1 over; considerably over straight to 1 (to 0 with `floor 0`); never below the floor;
//   - at most one move per `period`, and only on a reading newer than the last move's (one stale reading moves once);
//   - no gap, no in-use count or no fresh reading: no move; while the provider is paused for its limit: no move, and after
//     the resume the slots start from in use.
import { bandOf, DEFAULT_BANDS, type Band, type Bands } from "./window.js";

export interface ControllerSettings {
  readonly bands: Bands;
  /** Milliseconds between two moves. */
  readonly periodMs: number;
  /** 1 (the default), or 0 for a second machine on the same accounts (Q1). */
  readonly floor: 0 | 1;
}

export const DEFAULT_CONTROLLER: ControllerSettings = { bands: DEFAULT_BANDS, periodMs: 15 * 60_000, floor: 1 };

export interface SlotState {
  /** Null before the first step: it starts at in use (at least the floor, at least 1 with floor 1). */
  readonly slots: number | null;
  /** When the slots last moved (ms); null when never. */
  readonly lastMove: number | null;
  /** The reading (T3's `checkedAt`, ms) the last move was made on; null when never. */
  readonly lastReading: number | null;
  /** Whether the provider was paused for its limit at the last step. */
  readonly paused: boolean;
}

export const NEW_SLOTS: SlotState = { slots: null, lastMove: null, lastReading: null, paused: false };

export interface StepInput {
  readonly gap: number | null;
  /** Workers and reviewers working on the provider; null when the T3 snapshot failed. */
  readonly inUse: number | null;
  /** When T3 checked the reading the gap comes from (ms); null with no reading. */
  readonly readingAt: number | null;
  /** The provider is paused for its limit (a board pause record names it). */
  readonly paused: boolean;
  readonly now: number;
}

export type StepWhy = "move" | "start" | "resume" | "paused" | "no-pace" | "in-use-unknown" | "same-reading" | "period" | "steady";

export interface StepResult {
  readonly state: SlotState;
  readonly before: number | null;
  readonly after: number;
  readonly band: Band | null;
  /** Why the slots moved or not: `move` and `resume` and `start` change them. */
  readonly why: StepWhy;
}

const startAt = (inUse: number, floor: 0 | 1): number => Math.max(floor, inUse, floor === 1 ? 1 : 0);

/** The target of one move from `slots` in `band`, before the floor (S3: under and on pace never above in use + 1). */
export function target(slots: number, band: Band, inUse: number, floor: 0 | 1): number {
  const cap = inUse + 1;
  switch (band) {
    case "wildly-under":
      return Math.min(slots + 2, cap);
    case "under":
      return Math.min(slots + 1, cap);
    case "on":
      return Math.min(slots, cap);
    case "over":
      return slots - 1;
    case "considerably-over":
      return floor === 0 ? 0 : 1;
  }
}

export function step(state: SlotState, input: StepInput, settings: ControllerSettings = DEFAULT_CONTROLLER): StepResult {
  const floor = settings.floor;
  const band = input.gap === null ? null : bandOf(input.gap, settings.bands);
  const keep = (why: StepWhy, s: SlotState = state): StepResult => ({ state: s, before: state.slots, after: s.slots ?? startAt(input.inUse ?? 0, floor), band, why });
  if (input.paused) {
    return keep("paused", { ...state, paused: true });
  }
  if (input.inUse === null) {
    return keep("in-use-unknown");
  }
  if (state.slots === null || state.paused) {
    // The first step, and the first after a resume, start from in use (S3); the move counts for the period.
    const slots = startAt(input.inUse, floor);
    return { state: { slots, lastMove: input.now, lastReading: input.readingAt ?? state.lastReading, paused: false }, before: state.slots, after: slots, band, why: state.slots === null ? "start" : "resume" };
  }
  if (input.gap === null || band === null || input.readingAt === null) {
    return keep("no-pace");
  }
  if (state.lastReading !== null && input.readingAt <= state.lastReading) {
    return keep("same-reading");
  }
  if (state.lastMove !== null && input.now - state.lastMove < settings.periodMs) {
    return keep("period");
  }
  const next = Math.max(floor, target(state.slots, band, input.inUse, floor));
  if (next === state.slots) {
    return keep("steady");
  }
  return { state: { slots: next, lastMove: input.now, lastReading: input.readingAt, paused: false }, before: state.slots, after: next, band, why: "move" };
}

/** A reading's drop: a window whose used share fell by `points` or more with the same reset (S4); logged, read as it comes. */
export const DROP_POINTS = 20;

export interface WindowMark {
  readonly used: number;
  readonly resetsAt: string | null;
}

/** The windows whose reading fell by `DROP_POINTS` or more since `before` with the same reset. */
export function readingDrops(before: Readonly<Record<string, WindowMark>>, now: Readonly<Record<string, WindowMark>>): string[] {
  return Object.entries(now).flatMap(([id, w]) => {
    const was = before[id];
    return was !== undefined && was.resetsAt !== null && was.resetsAt === w.resetsAt && was.used - w.used >= DROP_POINTS ? [id] : [];
  });
}
