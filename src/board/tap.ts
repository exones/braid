// A tap on the phone that only picks an answer (docs/board.md, "On a phone: one tap never sends"). Pure, so tests can check it
// with a fake clock; web/src/waits.ts runs it in the browser.
import { sendKey, type Closed } from "./sends.js";

export { sendKey };

/** Why nothing was sent: what closed the request, as Decided has it; a withdrawn one isn't listed there. */
export const closedWords = (closed: Closed | undefined): string =>
  closed === undefined ? "it was withdrawn or is no longer open" : closed.outcome !== null ? `${closed.outcome} by you` : `answered by ${closed.by === "pm" ? "the PM" : "you"}: ${closed.answer}`;

/** A tap is ignored when the finger went down this soon after its buttons moved without the user scrolling. */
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
  /** `waiting`: not sent yet; `back`: the user chose Change; `closed`: answered or withdrawn elsewhere, so not sent. */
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
  readonly send: () => void;
}

export interface Clock {
  /** Runs `run` after `ms`; returns what cancels it. */
  readonly later: (ms: number, run: () => void) => () => void;
}

export interface Waits {
  readonly list: () => readonly Wait[];
  readonly subscribe: (listener: () => void) => () => void;
  /** On a phone the tap waits for `send`, without a time limit; elsewhere it is sent at once. A request already waiting is left as it is. */
  readonly start: (tap: Start, phone: boolean) => void;
  /** Sends a waiting tap, once; nothing else does. */
  readonly send: (key: string) => void;
  readonly takeBack: (key: string) => void;
  /** Stops the waits whose request `why` says is closed: nothing is sent. */
  readonly settle: (why: (wait: Wait) => string | null) => void;
  /** Drops a note that nothing was sent. */
  readonly dismiss: (key: string) => void;
}

export function createWaits(clock: Clock): Waits {
  let list: readonly Wait[] = [];
  const listeners = new Set<() => void>();
  /** By key: what cancels the note's timer, and how its tap is sent. */
  const timers = new Map<string, () => void>();
  const sends = new Map<string, Start["send"]>();
  const write = (next: readonly Wait[]): void => {
    list = next;
    for (const l of listeners) {
      l();
    }
  };
  const stop = (key: string): void => {
    timers.get(key)?.();
    timers.delete(key);
    sends.delete(key);
  };
  const remove = (key: string): void => {
    stop(key);
    write(list.filter((w) => w.key !== key));
  };
  /** Keeps the card's note that nothing was sent, for a while. */
  const note = (wait: Wait, state: "back" | "closed", why: string | null): void => {
    stop(wait.key);
    write(list.map((w) => (w.key === wait.key ? { ...w, state, why } : w)));
    // A request that left the list stays until the user has seen why; "taken back" goes by itself.
    if (state === "back") {
      timers.set(wait.key, clock.later(NOTE_MS, () => remove(wait.key)));
    }
  };
  const waiting = (): Wait[] => list.filter((w) => w.state === "waiting");
  return {
    list: () => list,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start: (tap, phone) => {
      if (!phone) {
        tap.send();
        return;
      }
      const key = sendKey(tap.project, tap.handle);
      if (waiting().some((w) => w.key === key)) {
        return;
      }
      stop(key);
      sends.set(key, tap.send);
      const { project, handle, press, label, data } = tap;
      write([...list.filter((w) => w.key !== key), { key, project, handle, press, label, data, state: "waiting", why: null }]);
    },
    send: (key) => {
      if (!waiting().some((w) => w.key === key)) {
        return;
      }
      // The entry is gone before the send starts, so it goes out once.
      const run = sends.get(key);
      remove(key);
      run?.();
    },
    takeBack: (key) => {
      const wait = waiting().find((w) => w.key === key);
      if (wait !== undefined) {
        note(wait, "back", null);
      }
    },
    settle: (why) => {
      for (const w of waiting()) {
        const closed = why(w);
        if (closed !== null) {
          note(w, "closed", closed);
        }
      }
    },
    dismiss: (key) => {
      if (!waiting().some((w) => w.key === key)) {
        remove(key);
      }
    },
  };
}

/** Whether a tap on a group of buttons counts: `top` is their place in the page (scrolling doesn't change it). */
export interface Guard {
  readonly see: (top: number) => void;
  /** The buttons have only now been painted: the time counts from here. A busy page paints long after it adds them. */
  readonly shown: () => void;
  /** `at`: when the finger went down, which a busy page hears later. */
  readonly down: (top: number, at?: number) => void;
  /** Counted from when the finger went down; from now for a click no finger made. `scrolledItself`: when the page last scrolled by itself. */
  readonly allows: (top: number, scrolledItself?: number) => boolean;
}

export function createGuard(now: () => number): Guard {
  let top: number | null = null;
  let movedAt = 0;
  let downAt: number | null = null;
  // Appearing is a move too: a card that opened by itself puts its buttons under a finger meant for something else.
  const see = (at: number): void => {
    if (top === null || Math.abs(at - top) > 1) {
      top = at;
      movedAt = now();
    }
  };
  return {
    see,
    shown: () => {
      movedAt = now();
    },
    down: (at, when = now()) => {
      see(at);
      downAt = when;
    },
    allows: (at, scrolledItself = -Infinity) => {
      see(at);
      const moved = Math.max(movedAt, scrolledItself);
      // A move while the finger was down makes this negative.
      const began = downAt ?? now();
      downAt = null;
      return began - moved >= STILL_MS;
    },
  };
}

/** The names of the buttons a phone tap is recorded for. */
const BUTTONS: ReadonlySet<string> = new Set(["A", "B", "C", "D", "ack", "dismiss", "send", "take-back"]);
/** The numbers of the recording with the range each may have, in the order the log line has them: pixels and milliseconds. */
const PX = [-10_000, 10_000_000] as const;
const MS = [0, 40_000_000_000] as const;
const FIELDS = { pageX: PX, pageY: PX, screenX: PX, screenY: PX, top: PX, height: PX, inner: PX, vv: PX, vvTop: PX, scrollY: PX, openMs: MS, shownMs: MS } as const;
/** A request's handle (braids/words.ts, `handleOf`): words and a code, never a sentence. */
const HANDLE = /^[a-z]{1,20}(-[a-z]{1,20})?-[a-z0-9]{3,8}$/;

/** What a phone tap sends with it: the button, for a Change (`take-back`) what was picked, and the numbers. */
export type Tap = { readonly button: string; readonly of?: string } & { readonly [field in keyof typeof FIELDS]?: number };

/**
 * The line the board's log gets for a phone tap: the request's name, the button and the numbers, nothing else. Whatever
 * isn't a known name or a number in its range is left out; null when there is no request name or button to name.
 */
export function tapLine(handle: unknown, tap: unknown): string | null {
  if (typeof handle !== "string" || !HANDLE.test(handle) || typeof tap !== "object" || tap === null) {
    return null;
  }
  const t = tap as Record<string, unknown>;
  const name = (value: unknown): value is string => typeof value === "string" && BUTTONS.has(value);
  if (!name(t["button"])) {
    return null;
  }
  const numbers = Object.entries(FIELDS).flatMap(([field, [min, max]]) => {
    const value = t[field];
    return typeof value === "number" && value >= min && value <= max ? [`${field}=${Math.round(value * 10) / 10}`] : [];
  });
  return [`tap ${handle}`, `button=${t["button"]}`, ...(name(t["of"]) ? [`of=${t["of"]}`] : []), ...numbers].join(" ");
}
