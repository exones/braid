// What the page keeps of its own clicks (docs/board.md, "While it sends"): an answer, an acknowledgement, a dismissal, a snooze or a move, from
// the press until the board says it has it. A click the board doesn't confirm stays in the browser under its id and is sent again when
// the board answers; what the board has, its outgoing list says (src/board/outgoing-view.ts). Pure, so tests can check it;
// web/src/sends.ts keeps the list in the browser's local storage and sends.
import { onceLettered } from "./question-list.js";

/** How long a click the board didn't confirm is sent again by itself; after that the page asks. */
export const KEEP_MS = 10 * 60_000;
/** How long a saved click still hides its question, for a read that began before the board saved it. */
export const SENT_MS = 30_000;
/** How long the text of a refused click stays on its card once the request has left the list. */
export const KEPT_MS = 30_000;
/** How long a click refused as already closed waits for the user. */
export const CLOSED_MS = 24 * 60 * 60_000;

export interface Send {
  readonly project: string;
  /** The request's name, or `pm/<slug>` for a programme's snooze. */
  readonly handle: string;
  /** Which button: an option letter, `text` (the field), `ack`, `dismiss` or `snooze`. */
  readonly press: string;
  /** What it says: `A · Half-up`, the typed line, `Acknowledge`, `Snooze until Mon 4 Jan, 09:00`. */
  readonly label: string;
  readonly started: number;
  /** `sending`: a reply is awaited; `sent`: the board has it; `kept`: it may not have it; `failed`: refused, may be pressed again; `closed`: refused because the request is already closed. */
  readonly phase: "sending" | "sent" | "kept" | "failed" | "closed";
  /** The refusal, or why it is kept, in words. */
  readonly note: string | null;
  /** The click's id (0204/A): the board saves one id once. */
  readonly id: string;
  /** The item the request is of (`0412`), for the words. */
  readonly of?: string;
  /** A snooze's end, or null to bring the question back; absent for an answer. */
  readonly until?: string | null;
  /** The time of the answer this one changes (0194). */
  readonly change?: string;
  /** A second answer after failed tries of the first: the question stays until the board's reply. */
  readonly again?: true;
  /** No reply came: the same press again is the same click. */
  readonly lost?: true;
  /** A move, a Hold or a Release (0204/C): its action and what it is asked with; `handle` is then `card <card>` and `press` the action. */
  readonly action?: string;
  readonly body?: Readonly<Record<string, unknown>>;
  /** When the board said it has it. */
  readonly saved?: number;
  /** A read's `landed` had it: from then on the card's mark is the read's, which drops it once a later click ended the hold. */
  readonly onRecord?: true;
  /** When the request was first seen gone from the open list. */
  readonly gone?: number | null;
}

export const sendKey = (project: string, handle: string): string => `${project}/${handle}`;

export const isSnooze = (s: Pick<Send, "press">): boolean => s.press === "snooze";

/** What a click's `answer` or `snooze` action is asked with, without the project and the id. */
export function bodyOf(s: Send): Record<string, unknown> {
  if (s.body !== undefined) {
    return { ...s.body };
  }
  if (isSnooze(s)) {
    const target = s.handle.startsWith("pm/") ? { programme: s.handle.slice(3) } : { handle: s.handle };
    return { ...target, ...(s.until == null ? { lift: true } : { until: s.until }) };
  }
  if (s.press === "ack" || s.press === "dismiss") {
    return { handle: s.handle, close: s.press };
  }
  return { handle: s.handle, text: s.press === "text" ? s.label : s.press, ...(s.change === undefined ? {} : { change: s.change }) };
}

/** The id a press is sent with: the one before when that press of this request may have arrived without its reply, else `fresh`. */
export const clickIdOf = (before: Send | undefined, press: string, label: string, fresh: string, body?: Send["body"]): string =>
  before !== undefined && before.press === press && before.label === label && JSON.stringify(before.body) === JSON.stringify(body) && (before.lost === true || before.phase === "sending" || before.phase === "kept") ? before.id : fresh;

/** The list after `next` is put in: it takes the place of the same click and of what was refused of the same thing. */
export const put = (list: readonly Send[], next: Send): Send[] => [
  ...list.filter((s) => s.id !== next.id && !(s.project === next.project && s.handle === next.handle && isSnooze(s) === isSnooze(next) && (s.phase === "failed" || s.phase === "closed" || s.phase === "sent"))),
  next,
];

/** What a send shows now. `alive`: this page still waits for the reply (false after a reload, when the reply can't come any more). */
export const stageOf = (s: Send, alive: boolean): Send["phase"] => (s.phase === "sending" && !alive ? "kept" : s.phase);

/** Whether the request's buttons may be pressed: no send of it, or one that was refused. */
export const mayPress = (stage: Send["phase"] | null): boolean => stage === null || stage === "failed";

/** The keys of the requests that leave the list: answered on this page and not refused. */
export const leaving = (sends: readonly Send[]): ReadonlySet<string> =>
  new Set(sends.flatMap((s) => (!isSnooze(s) && s.action === undefined && (s.phase === "sent" || s.phase === "kept" || (s.phase === "sending" && s.again !== true)) ? [sendKey(s.project, s.handle)] : [])));

/** The snoozes of this page that aren't on the board's read yet, by request key: the question shows under Snoozed at once. */
export const snoozing = (sends: readonly Send[]): ReadonlyMap<string, Send> =>
  new Map(sends.flatMap((s) => (isSnooze(s) && typeof s.until === "string" && (s.phase === "sending" || s.phase === "kept" || s.phase === "sent") ? [[sendKey(s.project, s.handle), s] as const] : [])));

/** Whether a kept click is sent again by itself now. */
export const resendable = (s: Send, now: number, alive: boolean): boolean => stageOf(s, alive) === "kept" && now - s.started < KEEP_MS;

const LEAD = /^(?:Start|Merge|Not started|Not asked|Not merged|Answer|Snooze|Queue|Unqueue|Back to the queue|Order|To backlog|Undo drop|Hold all|Hold|Go all|Go): /;
export const bareRefusal = (message: string): string => message.replace(LEAD, "").replace(/; nothing changed$/, "");
/** A refusal's words without the action's lead; `closed` when the request is already answered, withdrawn or met. */
export function refusal(message: string): { readonly phase: "failed" | "closed"; readonly note: string } {
  const note = bareRefusal(message);
  return { phase: / is already (answered|withdrawn|met)\b/.test(message) ? "closed" : "failed", note };
}

/** Whether a reply says nothing about the click itself: the page's token or header was refused (a board started anew). */
export const noToken = (message: string): boolean => /no token for this board run|token is from another|confirm through Tailscale|x-braid-request header/.test(message);

/** The typed answer of a send that was refused, for its box; empty for any other send. */
export const refusedText = (s: Send | null | undefined): string => (s?.phase === "failed" && s.press === "text" ? s.label : "");

/** What an answer's box shows: what the user typed since the card opened (`draft`, null: nothing yet, "" once cleared), else the text of a refused send, also when the refusal comes after the card opened. */
export const boxText = (draft: string | null, s: Send | null | undefined): string => draft ?? refusedText(s);

/** A request the record shows closed: who and what. */
export interface Closed {
  readonly by: "user" | "pm";
  readonly answer: string;
  readonly outcome: "acknowledged" | "dismissed" | null;
  readonly options?: readonly string[];
}

/**
 * Whether the user's own recorded answer says what this click says: the same option or the same text, ignoring case and outer spaces
 * (0222). `said`: the click's words, an option's letter and also the letter with its option (`A · both`). A lone letter (`a`, `a.`, `A)`)
 * stands for the request's option of that letter.
 */
export function saysSame(closed: Closed | undefined, press: string, said: readonly string[]): boolean {
  if (closed?.by !== "user") {
    return false;
  }
  if (press === "ack" || press === "dismiss") {
    return closed.outcome === (press === "ack" ? "acknowledged" : "dismissed");
  }
  const plain = (text: string): string => onceLettered(text.trim().replace(/^([A-D]) · /, "$1. ")).toLowerCase();
  const full = (text: string): string => {
    const letter = /^\s*([a-d])\s*[.)]?\s*$/i.exec(text)?.[1]?.toUpperCase();
    const option = letter === undefined ? undefined : closed.options?.["ABCD".indexOf(letter)];
    return option === undefined ? text : `${letter}. ${option}`;
  };
  return closed.outcome === null && said.some((s) => plain(s) === plain(closed.answer) || plain(full(s)) === plain(closed.answer));
}

/** Whether the record's closing says what this click does: its own (sent again after it had arrived), or the user's same answer. */
export const ownAnswer = (s: Send, closed: Closed | undefined): boolean => !isSnooze(s) && saysSame(closed, s.press, s.press === "text" ? [s.label] : [s.press, s.label]);

/** The next card to open after `key` was answered; what the user has open meanwhile stays, and none opens by itself while a tap waits. */
export const openedAfter = (opened: string | null, key: string, next: string | null, waiting: boolean): string | null => (opened !== key ? opened : waiting ? null : next);

/**
 * The list as the board's read shows it now. `open`: the keys of the open requests; `listed`: the ids on the board's outgoing list (what
 * it has, it says itself: the page drops its own entry); `closed`: the decided requests by key; `landed`: the read's ids of that name.
 */
export function settle(sends: readonly Send[], open: ReadonlySet<string>, now: number, listed: ReadonlySet<string> = new Set(), closed: ReadonlyMap<string, Closed> = new Map(), began: number = Number.POSITIVE_INFINITY, landed: ReadonlySet<string> = new Set()): Send[] {
  return sends.flatMap((s) => {
    if (listed.has(s.id)) {
      return [];
    }
    const key = sendKey(s.project, s.handle);
    // A click on a card shows until a read that began after it was saved: an earlier read says nothing of it, however late it comes.
    if (s.phase === "sent" && s.action !== undefined) {
      return began >= (s.saved ?? s.started) ? [] : [landed.has(s.id) && s.onRecord !== true ? { ...s, onRecord: true as const } : s];
    }
    if (s.phase === "sent") {
      const read = !isSnooze(s) && !open.has(key);
      return read || now - (s.saved ?? s.started) >= SENT_MS ? [] : [s];
    }
    if (s.phase === "closed") {
      return ownAnswer(s, closed.get(key)) || now - s.started >= CLOSED_MS ? [] : [s];
    }
    if (s.phase !== "failed" || s.handle.startsWith("pm/") || s.action !== undefined) {
      return [s];
    }
    if (open.has(key)) {
      return [s.gone == null ? s : { ...s, gone: null }];
    }
    const gone = s.gone ?? now;
    return now - gone >= KEPT_MS ? [] : [{ ...s, gone }];
  });
}

/** The list kept on the device, read leniently: anything that isn't one is empty. */
export function parseSends(text: string | null): Send[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list)
      ? list.filter((s): s is Send => typeof s === "object" && s !== null && ["project", "handle", "press", "label", "phase", "id"].every((k) => typeof (s as Record<string, unknown>)[k] === "string") && typeof (s as Send).started === "number")
      : [];
  } catch {
    return [];
  }
}
