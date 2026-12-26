// The page's sends (src/board/sends.ts): one list for the Questions panel and the cards, kept in local storage so a reload
// in the middle of a send still shows it as sending.
import { useEffect, useState, useSyncExternalStore } from "react";
import type { TaggedOutgoing } from "../../src/board/combined.ts";
import { clickIdOf, parseSends, refusal, sendKey, settle, stageOf, type Send } from "../../src/board/sends.ts";
import { answerRequest, clickId, closeRequest, reload, type From } from "./api.ts";

const KEY = "braid-sends";

function load(): Send[] {
  try {
    return parseSends(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

let list: readonly Send[] = load();
/** The sends this page still waits a reply for. */
const alive = new Set<string>();
const listeners = new Set<() => void>();

function write(next: readonly Send[]): void {
  list = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // not remembered: still shown on this page
  }
  for (const l of listeners) {
    l();
  }
}

const keyed = (s: Send): string => sendKey(s.project, s.handle);
const put = (next: Send): void => write([...list.filter((s) => keyed(s) !== keyed(next)), next]);

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Every send, and a clock that runs while one is under way or about to leave. */
export function useSends(): { sends: readonly Send[]; now: number; stage: (s: Send) => ReturnType<typeof stageOf> } {
  const sends = useSyncExternalStore(subscribe, () => list, () => list);
  const [now, setNow] = useState(() => Date.now());
  const ticking = sends.some((s) => s.phase === "sending" || s.gone !== null);
  useEffect(() => {
    setNow(Date.now());
    if (!ticking) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking, sends]);
  return { sends, now: Math.max(now, ...sends.map((s) => s.started)), stage: (s) => stageOf(s, Math.max(now, s.started), alive.has(keyed(s))) };
}

/** Why a saved click came back, or isn't recorded a minute after it was made. */
export const backWords = (o: Pick<TaggedOutgoing, "state" | "error">): string => (o.state === "refused" ? (o.error ?? "refused") : `not recorded yet${o.error === null ? "" : ` (${o.error})`}; the board goes on trying`);

/** The open requests of the latest read: sends of requests no longer open are marked, and dropped later; `outgoing`: the board's list, for those that came back. */
export function useSettle(open: ReadonlySet<string> | null, outgoing: readonly TaggedOutgoing[]): void {
  const { sends, now } = useSends();
  useEffect(() => {
    if (open === null) {
      return;
    }
    const next = settle(sends, open, now, new Map(outgoing.flatMap((o) => (o.back ? [[o.id, backWords(o)] as const] : []))));
    if (next.length !== sends.length || next.some((s, i) => s !== sends[i] && (s.gone !== sends[i]?.gone || s.phase !== sends[i]?.phase))) {
      write(next);
    }
  }, [open, outgoing, now, sends]);
}

export const dropSend = (s: Send): void => write(list.filter((x) => keyed(x) !== keyed(s)));

/**
 * Sends an answer, an acknowledgement or a dismissal and keeps what became of it. The board replies once it has saved it (0204/A), and
 * the page then shows it as recorded; after a refusal `refresh` reads everything again. A request already being sent from this page isn't
 * sent again. Resolves true when it was saved.
 */
export async function submit(project: string, handle: string, press: string, label: string, refresh: () => void, text?: string, from?: From): Promise<boolean> {
  const key = sendKey(project, handle);
  if (alive.has(key)) {
    return false;
  }
  const id = clickIdOf(list.find((s) => keyed(s) === key), press, label, clickId());
  const base: Send = { project, handle, press, label, started: Date.now(), phase: "sending", note: null, gone: null, id };
  alive.add(key);
  put(base);
  try {
    await (press === "ack" || press === "dismiss" ? closeRequest(project, handle, press, id, from) : answerRequest(project, handle, text ?? press, id, from));
    alive.delete(key);
    // Whom it is told, and what goes wrong later, the board's list says.
    put({ ...base, phase: "sent", telling: true });
    reload();
    return true;
  } catch (e) {
    alive.delete(key);
    const message = e instanceof Error ? e.message : String(e);
    // fetch rejects with a TypeError when no reply came (the connection dropped, the phone slept): the record may still be written.
    put({ ...base, ...(e instanceof TypeError ? { phase: "failed" as const, lost: true as const, note: `no reply from the board (${message}). It may have arrived; pressing again sends it once.` } : refusal(message)) });
    refresh();
    return false;
  }
}
