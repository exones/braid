import { useEffect, useState, useSyncExternalStore } from "react";
import type { ItemDetail } from "../../src/board/model.ts";
import type { Tap } from "../../src/board/tap.ts";
import { failedRead, readReply, readUrl, type Loaded, type Shown } from "../../src/board/reply.ts";
import { keepLive, type LiveEnv } from "../../src/board/live.ts";
import type { AllBoard } from "../../src/board/combined.ts";
import { tokenOfHash } from "../../src/board/route.ts";
import type { ControlView, Drill, MetricsPageView, TraceView } from "../../src/board/metrics.ts";

export type { InboxData, InboxEntry } from "../../src/board/inbox.ts";
export type { BoardData, BraidCard, ItemDetail, Lane, CoordinatorInfo, MergeInfo, Need, StartInfo, StrandCard, ThreadRole } from "../../src/board/model.ts";
export type { PullRequest } from "../../src/board/github.ts";
export type { LimitsView, ProviderView } from "../../src/board/limits.ts";
export type { WindowReading } from "../../src/braids/limits.ts";
export type { SignInView } from "../../src/t3/words.ts";
export type { AllBoard, ProjectInfo, TaggedCard, TaggedProgramme, TaggedQueueRow } from "../../src/board/combined.ts";

export type { Loaded } from "../../src/board/reply.ts";
export type { DayByRole } from "../../src/trace/stats.ts";
export type { BraidRow, ControlView, Drill, MetricsPageView, Marker, Tile, TraceView } from "../../src/board/metrics.ts";
export type { TraceCall } from "../../src/board/metrics-page.ts";

const get = <T>(url: string): Promise<T> => readUrl<T>(url, (u) => fetch(u));

const TOKEN_KEY = "braid-token";

/** Settled once every new token from the address has been checked against the stored one, in the order they were opened. */
let checked: Promise<void> = Promise.resolve();
/** How long an action waits for a check before it goes on with the stored token. */
const ACTION_WAIT_MS = 5000;
/** How long a check itself may take, for a board on a loaded machine; after that the new token is given up. */
const CHECK_TIMEOUT_MS = 30_000;
/** Counts the token addresses opened: only the latest one's failed check is told. */
let opened = 0;
/** Whether a check got no answer while a later address waited, so was not told: a refusal of that later one tells it. */
let untold = false;

/** What the page says about the last token address: it held no usable token, or the board gave no answer about it. */
export type SignInNote = "incomplete" | "unchecked" | null;
let note: SignInNote = null;
const noteListeners = new Set<() => void>();
function setNote(next: SignInNote): void {
  note = next;
  noteListeners.forEach((listener) => listener());
}
export const signInNote = (): SignInNote => note;
const onNote = (listener: () => void) => {
  noteListeners.add(listener);
  return () => void noteListeners.delete(listener);
};
export const useSignInNote = (): SignInNote => useSyncExternalStore(onNote, signInNote);

/** Replaces the stored token with `token` if the board accepts it; `seq` is the address's place among those opened. */
async function check(token: string, seq: number): Promise<void> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), CHECK_TIMEOUT_MS);
  try {
    const reply = await fetch("/api/session", { headers: { "x-braid-token": token }, signal: abort.signal });
    if (reply.status === 204) {
      sessionStorage.setItem(TOKEN_KEY, token);
      untold = false;
    } else if (reply.status === 403) {
      if (untold && seq === opened) {
        setNote("unchecked");
      }
    } else if (reply.status !== 404) {
      // 404: a listener without this check (the Tailscale page, whose actions need no token).
      throw new Error("no answer about the token");
    }
  } catch {
    // Unreachable or too slow: the stored token stays.
    if (seq === opened) {
      setNote("unchecked");
    } else {
      untold = true;
    }
  } finally {
    clearTimeout(timer);
    if (seq === opened) {
      untold = false;
    }
  }
}

/**
 * Takes the token of a token address (the opened URL, or one opened in the board's own tab; `tokenOfHash`) into session
 * storage and removes it from the address at once, replacing the history entry. A stored token is replaced only by one the
 * board accepts (`GET /api/session`), so an old address leaves the page working.
 */
function takeToken(): void {
  const found = tokenOfHash(location.hash);
  if (found === null) {
    return;
  }
  history.replaceState(null, "", location.pathname + location.search);
  const { token } = found;
  const seq = ++opened;
  setNote(token === null ? "incomplete" : null);
  if (token === null) {
    return;
  }
  if (sessionStorage.getItem(TOKEN_KEY) === null) {
    sessionStorage.setItem(TOKEN_KEY, token);
    return;
  }
  checked = checked.then(() => check(token, seq));
}
takeToken();
// Added when this module loads, so before the page's route listener, which then reads the cleared hash.
globalThis.addEventListener?.("hashchange", () => {
  setNote(null);
  takeToken();
});

/** The session token to send, once any check of a new one is over or has taken too long. */
async function sessionToken(): Promise<string> {
  takeToken();
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([checked, new Promise<void>((resolve) => (timer = setTimeout(resolve, ACTION_WAIT_MS)))]);
  clearTimeout(timer);
  return sessionStorage.getItem(TOKEN_KEY) ?? "";
}

/** Runs the board action `name` on the server with the session token; the reply is the action's result. The body carries the `project` the action is for (docs/board.md, "Several projects"). */
export async function postAction<T = unknown>(name: string, body: object = {}, closing = false): Promise<T> {
  // A page being closed gets no later turn: the stored token at once, and a request that outlives the page.
  const token = closing ? (sessionStorage.getItem(TOKEN_KEY) ?? "") : await sessionToken();
  const response = await fetch(`/api/action/${encodeURIComponent(name)}`, {
    method: "POST",
    // x-braid-request: a header a cross-site page can't send without a CORS preflight; the Tailscale listener requires it (D60).
    headers: { "content-type": "application/json", "x-braid-token": token, "x-braid-request": "1" },
    body: JSON.stringify(body),
    ...(closing ? { keepalive: true } : {}),
  });
  return readReply<T>(response);
}

/** Runs a T3 sign-in action (`login`, `cancel`, `logout`) with the session token, gated like every board action. */
export async function postT3<T = unknown>(verb: "login" | "cancel" | "logout"): Promise<T> {
  const response = await fetch(`/api/t3/${verb}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-braid-token": await sessionToken(), "x-braid-request": "1" },
    body: "{}",
  });
  return readReply<T>(response);
}

/** What the board's `answer` action replies (0082/D): the recorded answer, and whether the asking thread was woken (`wake`: why not). */
export interface Answered {
  readonly ok: true;
  readonly handle: string;
  readonly id: string;
  readonly answer: string;
  readonly woken: boolean;
  readonly wake: string | null;
  /** An `answer` replied while the send to the asking thread still ran; a failure shows as "answer not delivered". */
  readonly telling?: boolean;
  readonly warning: string | null;
}

/** What a click that is saved first replies (0204/A): it is on the board's computer, under the id the page gave it. */
export interface Saved {
  readonly ok: true;
  readonly saved: string;
}

/** A new click's id; `getRandomValues` also works on the plain-http Tailscale address, where `randomUUID` doesn't. */
export const clickId = (): string => `c-${[...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;

/** Tries a click of the board's list again now, a refused one too; takes one back that nothing has begun. */
export const retryOutgoing = (project: string, id: string): Promise<unknown> => postAction("outgoing-retry", { project, id });
export const takeBackOutgoing = (project: string, id: string): Promise<unknown> => postAction("outgoing-take-back", { project, id });
/** Closes a click that came back, on the board's list. */
export const closeOutgoing = (project: string, id: string): Promise<unknown> => postAction("outgoing-close", { project, id });

/** The longest answer the board takes: one line (src/commands/requests.ts `BOARD_ANSWER_MAX`). */
export const ANSWER_MAX = 500;

/**
 * Answers an open request of `project` from the board (0082/D): `text` is an option letter (`A`) or one line of free text, sent at
 * once with no confirmation (D118). A request the board knows as answered, withdrawn or met is refused: the promise rejects with the
 * board's reason, which the page shows; what the record refuses later comes back on the board's list. Text that isn't one line, or is longer than `ANSWER_MAX`, is refused here without a call.
 */
export async function answerRequest(project: string, handle: string, text: string, id: string, { tap, closing }: From = {}, change?: string): Promise<Saved> {
  const answer = text.trim();
  if (answer === "" || /[\r\n]/.test(answer) || answer.length > ANSWER_MAX) {
    throw new Error(`An answer is an option letter or one line of text, at most ${ANSWER_MAX} characters`);
  }
  return postAction<Saved>("answer", { project, id, handle, text: answer, ...(change === undefined ? {} : { change }), ...(tap === undefined ? {} : { tap }) }, closing);
}

/** What is known of a closed request's answer before it is changed (0194): `closed` and the lines in words. */
export interface Facts {
  readonly closed: { readonly at: string };
  readonly lines: readonly string[];
}
export const answerFactsOf = (project: string, handle: string): Promise<{ readonly facts: Facts }> => postAction("answer", { project, handle, facts: true });

/** Snoozes a question (`handle`) or a programme (`programme`, its slug) until an ISO time, or brings it back (`until: null`) (0183/C). */
export function snoozeAction(project: string, target: { readonly handle: string } | { readonly programme: string }, until: string | null, id: string): Promise<Saved> {
  return postAction("snooze", { project, id, ...target, ...(until === null ? { lift: true } : { until }) });
}

/** Closes an open request without an answer (0084/C): `ack` (an FYI, seen) or `dismiss`. */
export function closeRequest(project: string, handle: string, close: "ack" | "dismiss", id: string, { tap, closing }: From = {}): Promise<Saved> {
  return postAction<Saved>("answer", { project, id, handle, close, ...(tap === undefined ? {} : { tap }) }, closing);
}

/** A send from the phone: the tap's numbers for the board's log, and whether the page is being closed. */
export interface From {
  readonly tap?: Tap | undefined;
  readonly closing?: boolean;
}

/** A Take back's numbers, for the board's log; nothing is recorded anywhere else. */
export function tapBack(project: string, handle: string, tap: Tap): Promise<unknown> {
  return postAction("tap", { project, handle, tap }, true);
}

/** Sends again the wakes of an answered request the record has as not delivered. */
export function retryWake(project: string, handle: string): Promise<Answered> {
  return postAction<Answered>("retry", { project, handle });
}

/** A reload request: `n` changes on every one; `fresh` skips the server's short-lived reads. */
export interface Tick {
  readonly n: number;
  readonly fresh: boolean;
}

/** Loads `url` and again on each tick; a null `url` fetches nothing and stays loading. */
function useLoad<T>(url: string | null, tick: Tick): Loaded<T> {
  const [result, setResult] = useState<Shown<T> | null>(null);
  useEffect(() => {
    if (url === null) {
      return;
    }
    let live = true;
    get<T>(tick.fresh ? `${url}${url.includes("?") ? "&" : "?"}fresh=1` : url).then(
      (data) => live && setResult({ url, value: { state: "ready", data, at: Date.now() } }),
      (error: unknown) => live && setResult((shown) => failedRead(shown, url, error)),
    );
    return () => {
      live = false;
    };
  }, [url, tick]);
  return result !== null && result.url === url ? result.value : { state: "loading" };
}

/** The combined board of every project served; the page filters it by the address's `?projects=`. */
export const useAll = (tick: Tick): Loaded<AllBoard> => useLoad<AllBoard>("/api/all", tick);
/** The Metrics page's Overview and By braid data: a programme (null: the most recently active one) over the last `days` days, one provider or all, optionally with the tiles of the range before. */
export const useMetrics = (f: { programme: string | null; days: number; provider: string | null; compare: boolean }, tick: Tick): Loaded<MetricsPageView> =>
  useLoad<MetricsPageView>(`/api/metrics?${metricsQuery(f)}${f.compare ? "&compare=1" : ""}`, tick);
/** A By braid row opened (or, with no group, the heaviest threads of the range). */
export const useDrill = (f: { programme: string | null; days: number; provider: string | null }, group: string | null, tick: Tick, enabled = true): Loaded<Drill> =>
  useLoad<Drill>(!enabled ? null : `/api/metrics/drill?${metricsQuery(f)}${group === null ? "" : `&group=${encodeURIComponent(group)}`}`, tick);
/** One thread call by call on one day (null: none asked yet, nothing fetched). */
export const useTrace = (thread: string | null, day: string | null, tick: Tick): Loaded<TraceView | { readonly note: string }> =>
  useLoad<TraceView | { readonly note: string }>(thread === null ? null : `/api/metrics/trace?thread=${encodeURIComponent(thread)}${day === null ? "" : `&day=${day}`}`, tick);
/** The Control view: the saved baselines and the comparison with one (null: the first). */
export const useControl = (baseline: string | null, tick: Tick): Loaded<ControlView> =>
  useLoad<ControlView>(`/api/metrics/control${baseline === null ? "" : `?baseline=${encodeURIComponent(baseline)}`}`, tick);
function metricsQuery(f: { programme: string | null; days: number; provider: string | null }): string {
  return `days=${f.days}${f.programme === null ? "" : `&programme=${encodeURIComponent(f.programme)}`}${f.provider === null ? "" : `&provider=${encodeURIComponent(f.provider)}`}`;
}
/** One item; with no `project` (an address naming a project that isn't served) nothing is fetched. */
export const useItem = (id: string, project: string | null, tick: Tick): Loaded<ItemDetail> =>
  useLoad<ItemDetail>(project === null ? null : `/api/item?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`, tick);

/** The browser's side of `keepLive`. */
const browser: LiveEnv = {
  openStream: (on) => {
    const events = new EventSource("/api/events");
    events.onopen = on.open;
    events.onmessage = on.message;
    events.onerror = on.error;
    return { closed: () => events.readyState === EventSource.CLOSED, close: () => events.close() };
  },
  now: () => Date.now(),
  visible: () => document.visibilityState === "visible",
  onResume: (resume) => {
    const visibility = () => void (document.visibilityState === "visible" && resume());
    // A first load also fires `pageshow`; only a page brought back from the back-forward cache needs it.
    const shown = (event: PageTransitionEvent) => void (event.persisted && resume());
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", resume);
    window.addEventListener("pageshow", shown);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", resume);
      window.removeEventListener("pageshow", shown);
    };
  },
  setTimeout: (run, ms) => window.setTimeout(run, ms),
  clearTimeout: (timer) => window.clearTimeout(timer as number | undefined),
};

const reloads = new Set<() => void>();
/** Reads the board's snapshot again at once, without a new read of GitHub and T3: after a click was saved. */
export const reload = (): void => reloads.forEach((run) => run());

/** The reload requests: the server pushes one every 30 s and when a braid file changes, and the page asks one itself when it resumes or polls (src/board/live.ts); `refresh` is the button. */
export function useTick(): { tick: Tick; refresh: () => void } {
  const [tick, setTick] = useState<Tick>({ n: 0, fresh: false });
  useEffect(() => keepLive(browser, (fresh) => setTick((t) => ({ n: t.n + 1, fresh }))), []);
  useEffect(() => {
    const run = () => setTick((t) => ({ n: t.n + 1, fresh: false }));
    reloads.add(run);
    return () => void reloads.delete(run);
  }, []);
  return { tick, refresh: () => setTick((t) => ({ n: t.n + 1, fresh: true })) };
}
