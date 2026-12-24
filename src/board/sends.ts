// What the page knows of an answer, acknowledgement or dismissal it sent (docs/board.md, "While it sends"): the record
// write takes seconds on a loaded machine, and a reload in the middle must not offer the buttons again. Pure, so tests
// can check it; web/src/sends.ts keeps the list in the browser's local storage and sends.

/** After this long still sending, the page says the record is being written. */
export const STILL_AFTER_MS = 5_000;
/** A send whose page was reloaded, and that the record still doesn't show after this long, may be pressed again. */
export const UNCONFIRMED_AFTER_MS = 90_000;
/** How long the line of a request that has left the open list, with Change, stays (0194/C). */
export const KEPT_MS = 2 * 60_000;

export interface Send {
  readonly project: string;
  readonly handle: string;
  /** Which button: an option letter, `text` (the field), `ack` or `dismiss`. */
  readonly press: string;
  /** What it says: `A · Half-up`, the typed line, `Acknowledge`, `Dismiss`. */
  readonly label: string;
  readonly started: number;
  /** `sent`: recorded; `failed`: not recorded, may be pressed again; `closed`: refused because the request is already closed. */
  readonly phase: "sending" | "sent" | "failed" | "closed";
  /** The refusal or the error in words, or what a sent one still has to say (the asker not woken yet). */
  readonly note: string | null;
  /** When the request was first seen gone from the open list; null while it is still listed. */
  readonly gone: number | null;
  /** A change of a closed request's answer, or a late one (0194/C). */
  readonly change?: boolean;
}

export const sendKey = (project: string, handle: string): string => `${project}/${handle}`;

/** What a send shows now. `alive`: this page still waits for the reply (false after a reload). */
export function stageOf(s: Send, now: number, alive: boolean): "sending" | "still" | "sent" | "failed" | "closed" | "unconfirmed" {
  if (s.phase !== "sending") {
    return s.phase;
  }
  if (!alive && now - s.started >= UNCONFIRMED_AFTER_MS) {
    return "unconfirmed";
  }
  return now - s.started >= STILL_AFTER_MS ? "still" : "sending";
}

/** Whether the request's buttons may be pressed: no send of it, or one that failed or was never confirmed. */
export const mayPress = (stage: ReturnType<typeof stageOf> | null): boolean => stage === null || stage === "failed" || stage === "unconfirmed";

/** A refusal's words without the action's lead; `closed` when the request is already answered, withdrawn or met. */
export function refusal(message: string): { readonly phase: "failed" | "closed"; readonly note: string } {
  const note = message.replace(/^Answer: /, "").replace(/; nothing changed$/, "");
  return { phase: / is already (answered|withdrawn|met)\b/.test(message) ? "closed" : "failed", note };
}

/** The typed answer of a send that was not recorded, for its box; empty for any other send. */
export const refusedText = (s: Send | null | undefined): string => (s?.phase === "failed" && s.press === "text" ? s.label : "");

/**
 * What an answer's box shows: what the user typed since the card opened (`draft`, null: nothing yet, "" once cleared), else the
 * text kept for the request (`kept`, 0194/C), else the text of a refused send, also when the refusal comes after the card opened.
 */
export const boxText = (draft: string | null, s: Send | null | undefined, kept?: Pick<Unsent, "send" | "option">): string => draft ?? (kept !== undefined && !kept.option ? kept.send : refusedText(s));

/** The list as the record shows it now (`open`: the keys of the open requests): a send whose request left is marked, and dropped `KEPT_MS` later. */
export function settle(sends: readonly Send[], open: ReadonlySet<string>, now: number): Send[] {
  return sends.flatMap((s) => {
    if (open.has(sendKey(s.project, s.handle))) {
      return [s.gone === null ? s : { ...s, gone: null }];
    }
    const gone = s.gone ?? now;
    return now - gone >= KEPT_MS ? [] : [{ ...s, gone }];
  });
}

/** A recorded send of the opened card: the card that keeps its line, and the one to open once a read drops it. */
export interface After {
  readonly key: string;
  readonly next: string | null;
}

/**
 * Which card is open after a read (`listed`: the open requests' keys). A sent request keeps its card, with its "sent"
 * line, while it is listed; once it is gone the one under it opens. A card the user opened meanwhile stays.
 */
export const openedAfter = (opened: string | null, after: After, listed: ReadonlySet<string>): string | null => (!listed.has(after.key) && opened === after.key ? after.next : opened);

/** A request the record shows closed: who and what, for the line of a send that left the open list. */
export interface Closed {
  readonly by: "user" | "pm";
  readonly answer: string;
  readonly outcome: "acknowledged" | "dismissed" | null;
}

/** The line of a send whose request left the open list: who closed it and with what, as the record has it. */
export function goneLine(s: Send, closed: Closed | undefined): string {
  // The list may still hold the answer before the change, so a change says its own outcome.
  if (s.change === true && s.phase !== "sending") {
    return s.phase === "sent" ? `changed by you: ${s.label}` : `your change “${s.label}” was not confirmed: ${s.note ?? "no reply"}`;
  }
  if (closed !== undefined) {
    return closed.outcome !== null ? `${closed.outcome} by you` : `answered by ${closed.by === "pm" ? "the PM" : "you"}: ${closed.answer}`;
  }
  return s.phase === "sent" ? `${s.label} — sent` : (s.note ?? "no longer open");
}

/** The list kept on the device, read leniently: anything that isn't one is empty. */
export function parseSends(text: string | null): Send[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list)
      ? list.filter((s): s is Send => typeof s === "object" && s !== null && ["project", "handle", "press", "label", "phase"].every((k) => typeof (s as Record<string, unknown>)[k] === "string") && typeof (s as Send).started === "number")
      : [];
  } catch {
    return [];
  }
}

// Unsent text (0194/C): what the user typed, or the option they pressed, is kept on the device until it is recorded or they
// discard it. When its request leaves the open list, its card stays and can still send it. Where that card shows is
// `withLate`; nothing is sent without a tap.

export interface Unsent<Q = unknown> {
  readonly project: string;
  readonly handle: string;
  /** What Send would send: the typed line, or an option's letter. */
  readonly send: string;
  /** What it says: the typed line, or `A · Half-up`. */
  readonly label: string;
  /** An option was pressed: the field isn't filled with its letter. */
  readonly option: boolean;
  /** The question and its likely answers, for the card once the request has left the list. */
  readonly text: string;
  readonly options: readonly string[];
  /** The question as the panel listed it, so the card stays where it was; null: typed in a change card, shown at the top. */
  readonly question: Q | null;
  /** Why the send of this very text from a change or late card was refused; typing drops it. */
  readonly refused?: string;
  /** Typed in the change card of an answer: the request was closed before, so it stays with that card and is no late one. */
  readonly change?: boolean;
  /** The late card's field is being retyped: only Discard or a recorded send removes the entry, empty or like the answer as it may be. */
  readonly editing?: boolean;
}

const unsentKey = (u: { readonly project: string; readonly handle: string }): string => sendKey(u.project, u.handle);

/** The kept list without `key`'s entry. */
export const dropUnsent = <Q>(list: readonly Unsent<Q>[], key: string): Unsent<Q>[] => list.filter((u) => unsentKey(u) !== key);

/** The kept list with `next` in place of its request's entry; an emptied field keeps nothing, except a late card's. */
export const keepUnsent = <Q>(list: readonly Unsent<Q>[], next: Unsent<Q>): Unsent<Q>[] => [...dropUnsent(list, unsentKey(next)), ...(next.send.trim() === "" && next.editing !== true ? [] : [next])];

/**
 * The kept list after `sent` was recorded: only that very text goes, so what was typed while it was on its way stays.
 * Undefined: an acknowledgement or a dismissal sent no text, and what was typed stays.
 */
export const afterRecorded = <Q>(list: readonly Unsent<Q>[], key: string, sent: string | undefined): readonly Unsent<Q>[] => (sent === undefined ? list : list.filter((u) => unsentKey(u) !== key || u.send !== sent));

/** Whether the record shows this very text as the user's answer: it arrived, though no reply did. A lone letter, pressed or typed, is recorded as that option. */
export const recorded = (u: Unsent, closed: Closed | undefined): boolean => {
  const text = u.send.trim();
  const letter = /^[a-d]$/i.test(text) ? text.toUpperCase() : null;
  const option = letter === null ? undefined : u.options["ABCD".indexOf(letter)];
  return u.editing !== true && closed !== undefined && closed.by === "user" && closed.outcome === null && (closed.answer === text || (option !== undefined && closed.answer === `${letter}. ${option}`));
};

/** `list` with `refused` on the entry of `key`, if it still holds the text that was sent: what was typed since never left. */
export const markRefused = <Q>(list: readonly Unsent<Q>[], key: string, sent: string, refused: string): Unsent<Q>[] => list.map((u) => (unsentKey(u) === key && u.send === sent ? { ...u, refused } : u));

/** The kept texts the record already shows as the user's answer: they arrived, so they go, a change card's draft left by a reload too. */
export const arrivedTexts = <Q>(list: readonly Unsent<Q>[], closed: ReadonlyMap<string, Closed>): Unsent<Q>[] => list.filter((u) => recorded(u, closed.get(unsentKey(u))));

/**
 * The kept texts whose request is no longer open (`listed`) and that no send recorded: their cards are late ones. While a
 * send of a request is recorded and its line is still there, the line shows instead (`noticesOf` asks here, so for a kept
 * text it is one of the two).
 */
export function lateOnes<Q>(unsent: readonly Unsent<Q>[], listed: ReadonlySet<string>, sends: readonly Pick<Send, "project" | "handle" | "phase">[], closed: ReadonlyMap<string, Closed>): Unsent<Q>[] {
  return unsent.filter((u) => u.change !== true && !listed.has(unsentKey(u)) && !recorded(u, closed.get(unsentKey(u))) && !sends.some((s) => unsentKey(s) === unsentKey(u) && s.phase === "sent"));
}

/** The panel's questions with the late ones of the shown projects where they were, in the list proper (neither snoozed nor Not active), and their keys. */
export function withLate<Q extends { readonly project: string; readonly handle: string; readonly inactive?: unknown; readonly snoozed?: unknown }>(questions: readonly Q[], late: readonly Unsent<Q>[], projects: readonly string[]): { readonly list: Q[]; readonly keys: ReadonlySet<string> } {
  const back = late.flatMap((u) => (u.question !== null && projects.includes(u.project) ? [{ ...u.question, inactive: null, snoozed: null }] : []));
  const keys = new Set(back.map(unsentKey));
  return { list: [...questions.filter((q) => !keys.has(unsentKey(q))), ...back], keys };
}

/**
 * The lines the bottom of the window shows: sends whose request left the open list, except those a card says: the open
 * change card (`changing`), or the late card of a kept text in a shown project.
 */
export function noticesOf(sends: readonly Send[], unsent: readonly Unsent[], changing: string | null, closed: ReadonlyMap<string, Closed>, projects: readonly string[]): Send[] {
  const late = lateOnes(unsent, new Set(), sends, closed).filter((u) => projects.includes(u.project));
  const carded = new Set([...late.map(unsentKey), ...(changing === null ? [] : [changing])]);
  return sends.filter((s) => s.gone !== null && !carded.has(sendKey(s.project, s.handle)) && !(s.change === true && s.phase === "sending"));
}

export const UNSENT_KEY = "braid-unsent";

/** Where the kept list lives: the browser's local storage, or a fake in a test. */
export interface Stored {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * The kept list of one tab. Each change starts from what is stored now, so another tab's texts stay. After a failed write,
 * what this tab changed and couldn't store lies over what is stored until a write succeeds.
 */
export function unsentStore<Q>(storage: () => Stored) {
  let list: readonly Unsent<Q>[] = [];
  /** By request: the entry this tab couldn't store; null: one it couldn't drop. */
  const unwritten = new Map<string, Unsent<Q> | null>();
  const reread = (): void => {
    try {
      const stored = parseUnsent<Q>(storage().getItem(UNSENT_KEY));
      list = [...stored.filter((u) => !unwritten.has(unsentKey(u))), ...[...unwritten.values()].filter((u) => u !== null)];
    } catch {
      // no storage: kept in this tab
    }
  };
  reread();
  return {
    list: (): readonly Unsent<Q>[] => list,
    reread,
    change(edit: (now: readonly Unsent<Q>[]) => readonly Unsent<Q>[]): void {
      reread();
      const before = new Map(list.map((u) => [unsentKey(u), u]));
      list = edit(list);
      try {
        storage().setItem(UNSENT_KEY, JSON.stringify(list));
        unwritten.clear();
      } catch {
        const after = new Map(list.map((u) => [unsentKey(u), u]));
        for (const key of new Set([...before.keys(), ...after.keys()])) {
          if (before.get(key) !== after.get(key)) {
            unwritten.set(key, after.get(key) ?? null);
          }
        }
      }
    },
  };
}

/** The kept list on the device, read leniently. */
export function parseUnsent<Q>(text: string | null): Unsent<Q>[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(list)
      ? list.filter((u): u is Unsent<Q> => typeof u === "object" && u !== null && ["project", "handle", "send", "label", "text"].every((k) => typeof (u as Record<string, unknown>)[k] === "string") && Array.isArray((u as Unsent).options))
      : [];
  } catch {
    return [];
  }
}
