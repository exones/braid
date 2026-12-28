// What a button's action is doing, kept outside the button: on the phone its view may not be drawn (0218), and the button
// drawn later is a new one. It must not send a second time while the first is on its way, and must still say what came of it.
import { useSyncExternalStore } from "react";

export interface Flight<T> {
  readonly busy: boolean;
  readonly error: string | null;
  /** What the action returned, and when; null until it succeeded. */
  readonly done: T | null;
  readonly at: number;
}

const IDLE: Flight<never> = { busy: false, error: null, done: null, at: 0 };
const flights = new Map<string, Flight<unknown>>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const put = (key: string, flight: Flight<unknown>): void => {
  flights.set(key, flight);
  listeners.forEach((listener) => listener());
};

export function useFlight<T>(key: string): Flight<T> {
  const read = (): Flight<T> => (flights.get(key) ?? IDLE) as Flight<T>;
  return useSyncExternalStore(subscribe, read, read);
}

/** Runs the action once: nothing while one of the same key is on its way. Resolves true when this one succeeded. */
export async function fly<T>(key: string, action: () => Promise<T>): Promise<boolean> {
  if (flights.get(key)?.busy === true) {
    return false;
  }
  put(key, { ...IDLE, busy: true });
  try {
    put(key, { ...IDLE, done: await action(), at: Date.now() });
    return true;
  } catch (e) {
    put(key, { ...IDLE, error: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

/** Forgets a failure the user closed. */
export function dismiss(key: string): void {
  if ((flights.get(key)?.error ?? null) !== null) {
    land(key);
  }
}

/** Forgets what came of the last action, once the board's read says it itself. One on its way stays. */
export function land(key: string): void {
  if (flights.get(key)?.busy === false) {
    flights.delete(key);
    listeners.forEach((listener) => listener());
  }
}
