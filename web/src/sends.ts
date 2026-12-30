// The page's clicks (src/board/sends.ts): one list for the Questions panel and the cards, kept in local storage until the board says it
// has each one, so a page that was hidden, a board that is away and a reload lose none. Also the Questions panel's open card, which a
// click moves on at once.
import { useEffect, useState, useSyncExternalStore } from "react";
import type { TaggedOutgoing } from "../../src/board/combined.ts";
import { bodyOf, clickIdOf, isSnooze, noToken, parseSends, put as putIn, refusal, resendable, sendKey, settle, stageOf, type Closed, type Send } from "../../src/board/sends.ts";
import { cardOf, moveLabel, type LaunchName, type MoveName } from "../../src/board/move-words.ts";
import { answerRequest, clickId, closeRequest, postAction, reload, snoozeAction, type From } from "./api.ts";

const KEY = "braid-sends";

/** The ids this page still waits a reply for. */
const alive = new Set<string>();
/** The sends another tab started while this one was open, by the time this one first saw them: that tab waits for their reply. */
const elsewhere = new Map<string, number>();
/** The requests whose first answer failed and is still tried: a second answer to one stays on screen until its reply. */
let unrecorded: ReadonlySet<string> = new Set();
function noteRows(rows: readonly TaggedOutgoing[]): void {
  unrecorded = new Set(rows.flatMap((o) => (o.back && o.state !== "refused" && typeof o.body["handle"] === "string" ? [sendKey(o.project, o.body["handle"])] : [])));
}
/** A send with the time of its latest try, so that another tab sees a resend as a change. */
type Tried = Send & { readonly tried?: number };
/** How long another tab's send is taken to be under way, before this tab takes it for unconfirmed. */
const ELSEWHERE_MS = 30_000;
const listeners = new Set<() => void>();
const changed = (): void => listeners.forEach((l) => l());

/**
 * The list is shared with the board's other tabs through the browser's store, which may also refuse writes (full) or reads. A click
 * missing from the store counts as withdrawn or confirmed elsewhere only when this tab has seen it there; what this tab couldn't write
 * stays here (`unwritten`), is laid over what is read, and goes into the store with the next write that works.
 */
const known = new Set<string>();
/** By id, what the store should hold and doesn't: an entry, or null for one to take out; `base` is what it held then. */
const unwritten = new Map<string, { readonly next: Send | null; readonly base: string | null }>();

/** The stored entries by id; null when the store can't be read. */
function stored(): Map<string, Send> | null {
  try {
    const found = new Map(parseSends(localStorage.getItem(KEY)).map((s) => [s.id, s]));
    for (const id of found.keys()) {
      known.add(id);
    }
    return found;
  } catch {
    return null;
  }
}

/** The unconfirmed clicks as this tab knows them: what is stored, with what it couldn't write. */
function view(found: ReadonlyMap<string, Send>): Map<string, Send> {
  const seen = new Map(found);
  for (const [id, { next, base }] of unwritten) {
    const theirs = found.get(id);
    if (next === null) {
      // Taken out here: it stays out, whatever the store still holds.
      seen.delete(id);
      if (theirs === undefined) {
        unwritten.delete(id);
      }
    } else if (theirs === undefined ? known.has(id) : base !== null && JSON.stringify(theirs) !== base) {
      // Another tab has since taken it out, or changed it: theirs is the newer word.
      unwritten.delete(id);
    } else {
      seen.set(id, next);
    }
  }
  return seen;
}

let list: readonly Send[] = [...(stored() ?? new Map<string, Send>()).values()];

/** Takes in what the other tabs wrote. */
function sync(): void {
  const found = stored();
  if (found === null) {
    return;
  }
  const sent = list.filter((s) => s.phase === "sent");
  const next = [...[...view(found).values()].filter((s) => !sent.some((m) => m.id === s.id)), ...sent];
  for (const s of next) {
    const was = list.find((m) => m.id === s.id) as Tried | undefined;
    // Another tab sends it now, whether it is new here or one this tab took for unconfirmed.
    if (s.phase === "sending" && !alive.has(s.id) && (was === undefined || was.phase !== "sending" || was.tried !== (s as Tried).tried)) {
      elsewhere.set(s.id, Date.now());
    }
  }
  if (next.length !== list.length || next.some((s, i) => JSON.stringify(s) !== JSON.stringify(list[i]))) {
    list = next;
    changed();
  }
}

/** A full store still takes what makes it smaller: what was withdrawn or confirmed here leaves it, so no other tab sends it. */
function takeOut(found: ReadonlyMap<string, Send> | null, target: ReadonlyMap<string, Send>): void {
  const rest = [...(found?.values() ?? [])].filter((s) => target.has(s.id));
  if (found !== null && rest.length < found.size) {
    try {
      localStorage.setItem(KEY, JSON.stringify(rest));
    } catch {
      // It stays stored; this tab remembers that it is out.
    }
  }
}

/** This tab's change, put into what is stored: only what it removes here is removed there, and nothing another tab removed comes back. */
function write(next: readonly Send[]): void {
  const before = new Map(list.map((s) => [s.id, s]));
  const found = stored();
  const target = found === null ? new Map(list.filter((s) => s.phase !== "sent").map((s) => [s.id, s])) : view(found);
  const ops = new Map<string, Send | null>();
  for (const id of before.keys()) {
    if (!next.some((s) => s.id === id)) {
      ops.set(id, null);
    }
  }
  for (const s of next) {
    const was = before.get(s.id);
    if (was !== s && (s.phase === "sent" || was === undefined || was.phase === "sent" || target.has(s.id))) {
      ops.set(s.id, s.phase === "sent" ? null : s);
    }
  }
  for (const [id, op] of ops) {
    if (op === null) {
      target.delete(id);
    } else {
      target.set(id, op);
    }
  }
  try {
    if (found === null) {
      throw new Error("the store can't be read");
    }
    localStorage.setItem(KEY, JSON.stringify([...target.values()]));
    unwritten.clear();
    for (const id of target.keys()) {
      known.add(id);
    }
  } catch {
    takeOut(found, target);
    // Not remembered: kept here, and written with the next change that can be.
    for (const [id, op] of ops) {
      const theirs = found?.get(id);
      unwritten.set(id, { next: op, base: theirs === undefined ? null : JSON.stringify(theirs) });
    }
  }
  list = [...target.values(), ...next.filter((s) => s.phase === "sent")];
  changed();
}

globalThis.addEventListener?.("storage", (e) => {
  if ((e as StorageEvent).key === KEY) {
    sync();
  }
});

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

export const isAlive = (s: Send): boolean => alive.has(s.id) || (s.phase === "sending" && Date.now() - (elsewhere.get(s.id) ?? 0) < ELSEWHERE_MS);

/** Every send, without a clock: it draws again only when a click changes. */
export const useSendList = (): readonly Send[] => useSyncExternalStore(subscribe, () => list, () => list);

/** Every send, and a clock that runs while one is on its way. */
export function useSends(): { sends: readonly Send[]; now: number } {
  const sends = useSendList();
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

export const stageNow = (s: Send): Send["phase"] => stageOf(s, isAlive(s));

const latest = (project: string, handle: string, snooze: boolean): Send | undefined => list.findLast((s) => s.project === project && s.handle === handle && isSnooze(s) === snooze);

/** The open card of the Questions panel: kept here, so a click moves on before any reply. */
let opened: string | null = null;
export const openCard = (key: string | null): void => {
  opened = key;
  changed();
};
export const openedCard = (): string | null => opened;
export const useOpened = (): string | null => useSyncExternalStore(subscribe, openedCard, openedCard);

/** How long a click waits for the reply to the one before it. */
const TURN_MS = 10_000;
/** From this age on a move tells the board how long ago it was pressed (ms). */
const AGED_MS = 1000;
/** After this many rounds of sending it again without a reply a kept move no longer keeps back the later ones of its project. */
const GIVE_WAY = 3;
/** The end of the last click sent in turn, by project: the board makes clicks in the order it gets them. */
const turns = new Map<string, Promise<void>>();
const unanswered = new Map<string, number>();
/** `come`: null with nothing before it: it leaves at once, also from a page that is being closed. */
function turn(project: string): { readonly come: Promise<void> | null; readonly done: () => void } {
  let end = (): void => {};
  const before = turns.get(project);
  let late: ReturnType<typeof setTimeout> | undefined;
  const come = before === undefined ? null : Promise.race([before, new Promise<void>((over) => (late = setTimeout(over, TURN_MS)))]).finally(() => clearTimeout(late));
  const mine = new Promise<void>((over) => (end = over));
  turns.set(project, mine);
  const done = (): void => {
    end();
    if (turns.get(project) === mine) {
      turns.delete(project);
    }
  };
  return { come, done };
}
/** Whether an earlier move of the project is still kept: this one would overtake it. */
const overtakes = (send: Send): boolean =>
  send.action !== undefined && list.some((s) => s.id !== send.id && s.project === send.project && s.action !== undefined && s.started < send.started && resendable(s, Date.now(), isAlive(s)) && (unanswered.get(s.id) ?? 0) < GIVE_WAY);

/** Sends a click that is on the list and keeps what became of it. Resolves true when the board has it. A move goes after those sent before it, and so does what is sent `again`. */
async function deliver(send: Send, refresh: () => void, from?: From, again = false): Promise<boolean> {
  if (alive.has(send.id)) {
    return false;
  }
  alive.add(send.id);
  const mine = again || send.action !== undefined ? turn(send.project) : null;
  const { lost: _lost, ...rest } = send;
  const base: Tried = { ...rest, phase: "sending", note: null, gone: null, tried: Date.now() };
  // Before the request leaves: a page being hidden may get no reply.
  write(putIn(list, base));
  try {
    if (mine !== null && mine.come !== null) {
      await mine.come;
    }
    if (overtakes(base)) {
      alive.delete(base.id);
      update({ ...base, phase: "kept" });
      return false;
    }
    const body = bodyOf(base);
    if (base.action !== undefined) {
      // One that was kept says how long: a Hold made since is not undone by it.
      const age = Date.now() - base.started;
      await postAction(base.action, { project: base.project, ...body, ...(age < AGED_MS ? {} : { age }), click: base.id });
    } else if (isSnooze(base)) {
      await snoozeAction(base.project, base.handle.startsWith("pm/") ? { programme: base.handle.slice(3) } : { handle: base.handle }, base.until ?? null, base.id);
    } else if (typeof body["close"] === "string") {
      await closeRequest(base.project, base.handle, body["close"] as "ack" | "dismiss", base.id, from);
    } else {
      await answerRequest(base.project, base.handle, String(body["text"]), base.id, from, base.change);
    }
    alive.delete(base.id);
    unanswered.delete(base.id);
    update({ ...base, phase: "sent", saved: Date.now() });
    reload();
    return true;
  } catch (e) {
    alive.delete(base.id);
    const message = e instanceof Error ? e.message : String(e);
    // fetch rejects with a TypeError when no reply came (the board is away, the connection dropped): it may have arrived.
    if (again) {
      unanswered.set(base.id, (unanswered.get(base.id) ?? 0) + 1);
    }
    if (e instanceof TypeError) {
      update({ ...base, phase: "kept", lost: true });
    } else if (noToken(message)) {
      update({ ...base, phase: "kept", lost: true, note: "This page is from an earlier run of the board, which refuses it now. Open the board again from the address it printed; the click is kept." });
    } else {
      update({ ...base, ...refusal(message) });
    }
    refresh();
    return false;
  } finally {
    mine?.done();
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
  sync();
  const before = latest(project, handle, false);
  if (before !== undefined && alive.has(before.id)) {
    return Promise.resolve(false);
  }
  const id = clickIdOf(before, press, label, clickId());
  const again = about.again === true || unrecorded.has(sendKey(project, handle));
  const send: Send = { project, handle, press, label, started: Date.now(), phase: "sending", note: null, id, ...(about.of === undefined ? {} : { of: about.of }), ...(about.change === undefined ? {} : { change: about.change }), ...(again ? { again: true } : {}) };
  return deliver(send, refresh, from);
}

/** Snoozes a question or a programme (`until`), or brings it back (null); `label` says which. */
export function snooze(project: string, handle: string, until: string | null, label: string, refresh: () => void, of?: string): Promise<boolean> {
  sync();
  const before = latest(project, handle, true);
  const id = clickIdOf(before, "snooze", label, clickId());
  return deliver({ project, handle, press: "snooze", label, started: Date.now(), phase: "sending", note: null, id, until, ...(of === undefined ? {} : { of }) }, refresh);
}

const keptMoves = (project: string): readonly Send[] =>
  list.filter((s) => s.project === project && s.action !== undefined && resendable(s, Date.now(), isAlive(s))).sort((a, b) => a.started - b.started);

/**
 * Sends a move, a Hold or a Release and keeps it until the board has saved it (0204/C). A refusal is thrown with `dialog`, which shows it;
 * else it stays on its card. A board that doesn't answer isn't a refusal: the click is kept and goes when it is back.
 */
export async function act(project: string, action: MoveName | LaunchName, body: Readonly<Record<string, unknown>>, refresh: () => void, dialog = false): Promise<void> {
  sync();
  const handle = `card ${cardOf(body)}`;
  const label = moveLabel(action, body);
  const id = clickIdOf(latest(project, handle, false), action, label, clickId(), body);
  // What the board didn't answer for goes first, in the order of the clicks.
  for (const s of keptMoves(project)) {
    if (s.id !== id) {
      void deliver(s, refresh);
    }
  }
  // Later than every other, also within one millisecond: the time is the order they go in.
  const started = Math.max(Date.now(), ...list.map((s) => s.started + 1));
  if (await deliver({ project, handle, press: action, label, started, phase: "sending", note: null, id, action, body }, refresh)) {
    return;
  }
  const left = list.find((s) => s.id === id);
  if (dialog && left !== undefined && (left.phase === "failed" || left.phase === "closed")) {
    dropSend(id);
    throw new Error(left.note ?? "The board refused it");
  }
}

/** Sends a kept or refused click again, under the id it had. */
export function sendAgain(id: string, refresh: () => void): void {
  sync();
  const send = list.find((s) => s.id === id);
  if (send !== undefined) {
    // Pressed now: a move isn't as old as its first press any more.
    void deliver(send.action === undefined ? send : { ...send, started: Math.max(Date.now(), ...list.map((s) => s.started + 1)) }, refresh);
  }
}

export const dropSend = (id: string): void => write(list.filter((s) => s.id !== id));

/** The board's read the clicks are checked against. */
export interface Read {
  /** When it arrived (ms): a new one sends the kept clicks again. */
  readonly at: number;
  /** When it was asked (ms): one asked before a click was saved says nothing of that click. */
  readonly began?: number;
  readonly open: ReadonlySet<string>;
  readonly rows: readonly TaggedOutgoing[];
  readonly closed: ReadonlyMap<string, Closed>;
  /** The read's `landed`. */
  readonly landed?: readonly { readonly id: string }[];
}

/**
 * Sends the kept clicks the board doesn't list, for ten minutes after each was made; resolves once each has its reply or failed. Those of a
 * project go one after another, in the order of the clicks: the board records them as it gets them.
 */
export function resendKept(rows: readonly TaggedOutgoing[]): Promise<boolean[]> {
  // What another tab withdrew or had confirmed since is never sent from here.
  sync();
  noteRows(rows);
  const listed = new Set(rows.map((o) => o.id));
  const again = list.filter((s) => !listed.has(s.id) && resendable(s, Date.now(), isAlive(s))).sort((a, b) => a.started - b.started);
  return Promise.all(again.map((s) => deliver(s, () => undefined, undefined, true)));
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
    const next = settle(sends, read.open, now, new Set(read.rows.map((o) => o.id)), read.closed, read.began, new Set((read.landed ?? []).map((o) => o.id)));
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
