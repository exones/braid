// The page's clicks (src/board/sends.ts): one list for the Questions panel and the cards, kept in local storage until the board says it
// has each one, so a page that was hidden, a board that is away and a reload lose none. Also the Questions panel's open card, which a
// click moves on at once.
import { useEffect, useState, useSyncExternalStore } from "react";
import type { TaggedOutgoing } from "../../src/board/combined.ts";
import { bodyOf, clickIdOf, isSnooze, noToken, parseSends, put as putIn, refusal, resendable, sendKey, settle, stageOf, type Closed, type Send } from "../../src/board/sends.ts";
import { answerRequest, clickId, closeRequest, reload, snoozeAction, type From } from "./api.ts";

const KEY = "braid-sends";

function load(): Send[] {
  try {
    return parseSends(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

let list: readonly Send[] = load();
/** The ids this page still waits a reply for. */
const alive = new Set<string>();
const listeners = new Set<() => void>();
const changed = (): void => listeners.forEach((l) => l());

function write(next: readonly Send[]): void {
  list = next;
  try {
    // What the board has confirmed is not kept in the browser.
    localStorage.setItem(KEY, JSON.stringify(next.filter((s) => s.phase !== "sent")));
  } catch {
    // not remembered: still shown on this page
  }
  changed();
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Puts `next` in place of the entry with its id, if it is still on the list: what the board's read said meanwhile stands. */
const update = (next: Send): void => {
  if (list.some((s) => s.id === next.id)) {
    write(list.map((s) => (s.id === next.id ? next : s)));
  }
};

export const isAlive = (s: Send): boolean => alive.has(s.id);

/** Every send, and a clock that runs while one is on its way. */
export function useSends(): { sends: readonly Send[]; now: number } {
  const sends = useSyncExternalStore(subscribe, () => list, () => list);
  const [now, setNow] = useState(() => Date.now());
  const ticking = sends.some((s) => s.phase !== "failed" && s.phase !== "closed");
  useEffect(() => {
    setNow(Date.now());
    if (!ticking) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking, sends]);
  return { sends, now: Math.max(now, ...sends.map((s) => s.started)) };
}

export const stageNow = (s: Send): Send["phase"] => stageOf(s, alive.has(s.id));

const latest = (project: string, handle: string, snooze: boolean): Send | undefined => list.findLast((s) => s.project === project && s.handle === handle && isSnooze(s) === snooze);

/** The open card of the Questions panel: kept here, so a click moves on before any reply. */
let opened: string | null = null;
export const openCard = (key: string | null): void => {
  opened = key;
  changed();
};
export const openedCard = (): string | null => opened;
export const useOpened = (): string | null => useSyncExternalStore(subscribe, openedCard, openedCard);

/** Sends a click that is on the list and keeps what became of it. Resolves true when the board has it. */
async function deliver(send: Send, refresh: () => void, from?: From): Promise<boolean> {
  if (alive.has(send.id)) {
    return false;
  }
  alive.add(send.id);
  const { lost: _lost, ...rest } = send;
  const base: Send = { ...rest, phase: "sending", note: null, gone: null };
  // Before the request leaves: a page being hidden may get no reply.
  write(putIn(list, base));
  try {
    const body = bodyOf(base);
    if (isSnooze(base)) {
      await snoozeAction(base.project, base.handle.startsWith("pm/") ? { programme: base.handle.slice(3) } : { handle: base.handle }, base.until ?? null, base.id);
    } else if (typeof body["close"] === "string") {
      await closeRequest(base.project, base.handle, body["close"] as "ack" | "dismiss", base.id, from);
    } else {
      await answerRequest(base.project, base.handle, String(body["text"]), base.id, from, base.change);
    }
    alive.delete(base.id);
    update({ ...base, phase: "sent", saved: Date.now() });
    reload();
    return true;
  } catch (e) {
    alive.delete(base.id);
    const message = e instanceof Error ? e.message : String(e);
    // fetch rejects with a TypeError when no reply came (the board is away, the connection dropped): it may have arrived.
    if (e instanceof TypeError) {
      update({ ...base, phase: "kept", lost: true });
    } else if (noToken(message)) {
      update({ ...base, phase: "kept", lost: true, note: "This page is from an earlier run of the board, which refuses it now. Open the board again from the address it printed; the click is kept." });
    } else {
      update({ ...base, ...refusal(message) });
    }
    refresh();
    return false;
  }
}

/** What a click says about itself beside its request and button. */
export interface About {
  readonly of?: string;
  /** The time of the answer this one changes (0194). */
  readonly change?: string;
  /** A second answer after failed tries of the first: the question stays until the reply. */
  readonly again?: boolean;
}

/**
 * Sends an answer, an acknowledgement or a dismissal and keeps it until the board has saved it (0204/A). A request already being sent
 * from this page isn't sent again. Resolves true when it was saved.
 */
export function submit(project: string, handle: string, press: string, label: string, refresh: () => void, _text?: string, from?: From, about: About = {}): Promise<boolean> {
  const before = latest(project, handle, false);
  if (before !== undefined && alive.has(before.id)) {
    return Promise.resolve(false);
  }
  const id = clickIdOf(before, press, label, clickId());
  const send: Send = { project, handle, press, label, started: Date.now(), phase: "sending", note: null, id, ...(about.of === undefined ? {} : { of: about.of }), ...(about.change === undefined ? {} : { change: about.change }), ...(about.again === true ? { again: true } : {}) };
  return deliver(send, refresh, from);
}

/** Snoozes a question or a programme (`until`), or brings it back (null); `label` says which. */
export function snooze(project: string, handle: string, until: string | null, label: string, refresh: () => void, of?: string): Promise<boolean> {
  const before = latest(project, handle, true);
  const id = clickIdOf(before, "snooze", label, clickId());
  return deliver({ project, handle, press: "snooze", label, started: Date.now(), phase: "sending", note: null, id, until, ...(of === undefined ? {} : { of }) }, refresh);
}

/** Sends a kept or refused click again, under the id it had. */
export function sendAgain(id: string, refresh: () => void): void {
  const send = list.find((s) => s.id === id);
  if (send !== undefined) {
    void deliver(send, refresh);
  }
}

export const dropSend = (id: string): void => write(list.filter((s) => s.id !== id));

/** The board's read the clicks are checked against. */
export interface Read {
  /** When it arrived (ms): a new one sends the kept clicks again. */
  readonly at: number;
  readonly open: ReadonlySet<string>;
  readonly rows: readonly TaggedOutgoing[];
  readonly closed: ReadonlyMap<string, Closed>;
}

/** Sends the kept clicks the board doesn't list, for ten minutes after each was made; resolves once each has its reply or failed. */
export function resendKept(rows: readonly TaggedOutgoing[]): Promise<boolean[]> {
  const listed = new Set(rows.map((o) => o.id));
  return Promise.all(list.filter((s) => !listed.has(s.id) && resendable(s, Date.now(), alive.has(s.id))).map((s) => deliver(s, () => undefined)));
}

/**
 * Takes a read of the board: what it has, the page drops; a request that left the list takes its note along; and the clicks the board
 * didn't confirm are sent again, for ten minutes.
 */
export function useSettle(read: Read | null): void {
  const { sends, now } = useSends();
  useEffect(() => {
    if (read === null) {
      return;
    }
    const next = settle(sends, read.open, now, new Set(read.rows.map((o) => o.id)), read.closed);
    if (next.length !== sends.length || next.some((s, i) => s !== sends[i])) {
      write(next);
    }
  }, [read, now, sends]);
  useEffect(() => {
    if (read === null) {
      return;
    }
    resendKept(read.rows);
    // Once for each read that arrives, not for each change of the list.
  }, [read?.at]);
}

export { sendKey };
