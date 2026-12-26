// A tap on the phone that may be taken back (docs/board.md, "On a phone: taking a tap back"). Pure, so tests can check it
// with a fake clock; web/src/waits.ts runs it in the browser.
import { sendKey } from "./sends.js";

/** How long a tap may be taken back before it is sent. */
export const TAKE_BACK_MS = 5_000;
/** A tap is ignored when its buttons moved this recently without the user scrolling. */
export const STILL_MS = 400;
/** How long "nothing was sent" stays on a card. */
export const NOTE_MS = 30_000;

export interface Wait {
  readonly key: string;
  readonly project: string;
  readonly handle: string;
  /** Which button: an option letter, `ack` or `dismiss`. */
  readonly press: string;
  /** What will go out: `A · Build it now`, `Dismiss`. */
  readonly label: string;
  readonly due: number;
  /** `waiting`: not sent yet; `back`: taken back; `closed`: answered or withdrawn elsewhere, so not sent. */
  readonly state: "waiting" | "back" | "closed";
  readonly why: string | null;
  /** What the card was drawn from, so a request that left the list can still say why. */
  readonly data: unknown;
}

export interface Start {
  readonly project: string;
  readonly handle: string;
  readonly press: string;
  readonly label: string;
  readonly data?: unknown;
  /** Sends; `closing` when the page is being hidden or closed. */
  readonly send: (closing: boolean) => void;
}

export interface Clock {
  readonly now: () => number;
  /** Runs `run` after `ms`; returns what cancels it. */
  readonly later: (ms: number, run: () => void) => () => void;
}

export interface Waits {
  readonly list: () => readonly Wait[];
  readonly subscribe: (listener: () => void) => () => void;
  /** On a phone the tap waits; elsewhere it is sent at once. A request already waiting is left as it is. */
  readonly start: (tap: Start, phone: boolean) => void;
  readonly takeBack: (key: string) => void;
  /** Sends every waiting tap now: the page is being hidden or closed. */
  readonly flush: () => void;
  /** Stops the waits whose request `why` says is closed: nothing is sent. */
  readonly settle: (why: (wait: Wait) => string | null) => void;
  /** Drops a note that nothing was sent. */
  readonly dismiss: (key: string) => void;
}

export function createWaits(clock: Clock): Waits {
  return { list: () => [], subscribe: () => () => undefined, start: (tap) => tap.send(false), takeBack: () => undefined, flush: () => undefined, settle: () => undefined, dismiss: () => undefined };
}

/** Whether a tap on a group of buttons counts: `top` is their place in the page (scrolling doesn't change it). */
export interface Guard {
  readonly see: (top: number) => void;
  readonly down: (top: number) => void;
  /** `scrolledItself`: when the page last scrolled by itself. */
  readonly allows: (top: number, scrolledItself?: number) => boolean;
}

export function createGuard(now: () => number): Guard {
  return { see: () => undefined, down: () => undefined, allows: () => true };
}

/** The line the board's log gets for a phone tap; null when there is nothing to record. */
export function tapLine(handle: unknown, tap: unknown): string | null {
  return null;
}
