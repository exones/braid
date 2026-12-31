// What the Outgoing line and its list say (docs/board.md, "The Outgoing line"; the 0204 mockups): each click the board has on its list,
// and each the browser still keeps, with how far it is, what went wrong in plain words and what can be done. Pure.
import type { TaggedOutgoing, TaggedQuestion } from "./combined.js";
import { isSnooze, KEEP_MS, leaving, sendKey, snoozing, stageOf, type Send } from "./sends.js";

/** The waits between two tries of a click, as the board has them (`WAITS_MS` of src/board/outgoing.ts, which the page can't import). */
export const TRY_WAITS_MS = [5_000, 15_000, 60_000, 300_000] as const;

export interface Step {
  readonly text: string;
  readonly state: "done" | "now" | "later" | "failed";
}

export type Act = "retry" | "take-back" | "close" | "send" | "drop" | "ok";

export interface Entry {
  readonly key: string;
  readonly project: string;
  readonly id: string;
  readonly label: string;
  /** `8 s ago`; on a phone `8 s`. */
  readonly age: string;
  readonly steps: readonly Step[];
  readonly error: string | null;
  readonly acts: readonly Act[];
  readonly failing: boolean;
  /** It is out; what is left is its note. */
  readonly noted?: true;
  /** The browser keeps it and the board may not have it. */
  readonly unsaved: boolean;
  /** Kept for so long that the page asks before it sends it. */
  readonly asks?: boolean;
}

/** `8 s`, `3 min`, `2 h`. */
export function span(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h`;
}

/** The label as the list shows it: an answer's words in quotes. */
export const shownLabel = (label: string): string => label.replace(/^((?:Answer|Changed answer) to [^:]+: )(.*)$/s, "$1“$2”");

/** What went wrong, in plain words: what git or T3 said is in the board's log. A refusal of the record is braid's own words already. */
export function plainError(error: string): string {
  const some = /T3 didn't take the text for (\d+) of (\d+) agents?/.exec(error);
  if (some !== null) {
    return `${Number(some[2]) - Number(some[1])} of ${some[2]} agents told; T3 didn't take the text for the rest.`;
  }
  if (/holds the .*lock|holds the lock|lost the lock|another (writer|braid)/i.test(error)) {
    return "Another program holds the record on this computer.";
  }
  if (/no remote /i.test(error)) {
    return "This project has no remote to push to.";
  }
  if (/can't reach|could not resolve|unable to access|couldn't connect|connection|git fetch failed|timed out|didn't finish within|not reachable/i.test(error)) {
    return "GitHub can't be reached from this computer.";
  }
  if (/thread isn't told|not told yet|\bt3\b/i.test(error)) {
    return "The agent can't be told yet.";
  }
  if (/push|rejected|cut off/i.test(error)) {
    return "GitHub didn't take the push.";
  }
  return "The board couldn't finish it; what happened is in the board's log.";
}

/** `next try in 40 s`, from the last try's time and how many there were; null when it isn't known. */
export function nextTry(o: Pick<TaggedOutgoing, "tries" | "lastTry">, now: number): string | null {
  if (o.lastTry === null || o.tries < 1) {
    return null;
  }
  const left = Date.parse(o.lastTry) + (TRY_WAITS_MS[Math.min(o.tries, TRY_WAITS_MS.length) - 1] ?? 0) - now;
  return left > 0 ? `next try in ${span(left)}` : "next try now";
}

/** A time the record's words name (`at 2026-12-27T14:24:13Z`) as the cards say it: `3 min ago`. */
const ago = (text: string, now: number): string => text.replace(/ at (\d{4}-\d\d-\d\dT[\d:.]+Z)/g, (_, at: string) => ` ${span(now - Date.parse(at))} ago`);

const safe = (o: TaggedOutgoing): string => {
  const answer = o.action === "answer";
  if (o.steps.told && answer) {
    return "Your answer is safe and the agent works with it.";
  }
  return o.steps.recorded ? "Your click is safe: it is on the record here." : "Your click is saved on this computer.";
};

const STEPS = [
  { key: "recorded", done: "on the record", short: "record", now: "writing the record…", failed: "not recorded", later: "on the record" },
  { key: "pushed", done: "pushed", short: "pushed", now: "pushing…", failed: "not pushed", later: "pushed" },
  { key: "told", done: "agent told", short: "agent told", now: "telling the agent…", failed: "agent not told", later: "agent told" },
] as const;

/** A Start or a Merge (0204/D): T3 is asked once; nothing of it goes on the record. */
const isOnce = (o: TaggedOutgoing): boolean => o.action === "start" || o.action === "merge";

/** The steps of a row: saved here first; `waiting` another click before it, `behind` one before it failing. */
function stepsOf(o: TaggedOutgoing, waiting: boolean, behind: boolean, phone: boolean): Step[] {
  if (o.state === "noted") {
    return [{ text: "✓ done", state: "done" }];
  }
  const out: Step[] = [{ text: phone ? "✓ saved" : "✓ saved here", state: "done" }];
  if (cameSecond(o)) {
    return [...out, { text: "already answered", state: "later" }];
  }
  if (o.state === "refused") {
    return [...out, { text: "✕ refused", state: "failed" }];
  }
  if (waiting) {
    return [...out, { text: "waits for the one above", state: "later" }];
  }
  let at = false;
  if (isOnce(o)) {
    const what = o.action === "start" ? { now: "launching the coordinator…", failed: "not started" } : { now: "asking the coordinator…", failed: "not asked" };
    return [...out, o.unsure === true ? { text: "? no answer", state: "failed" } : o.error !== null ? { text: `✕ ${what.failed}`, state: "failed" } : { text: what.now, state: o.tries > 0 || o.ask !== undefined ? "now" : "later" }];
  }
  for (const s of STEPS) {
    if (o.steps[s.key]) {
      const here = s.key === "recorded" && !o.steps.pushed && !phone ? " here" : "";
      out.push({ text: `✓ ${phone ? s.short : s.done}${here}`, state: "done" });
    } else if (!at && s.key === "pushed" && behind && o.error === null) {
      return [...out, { text: "pushed: waits with the one above", state: "later" }];
    } else if (!at && o.error !== null) {
      at = true;
      out.push({ text: `✕ ${s.failed}`, state: "failed" });
    } else if (!at && o.tries > 0) {
      at = true;
      out.push({ text: phone ? (s.key === "told" ? "telling…" : s.now) : s.now, state: "now" });
    } else {
      at = true;
      out.push({ text: s.later, state: "later" });
    }
  }
  return out;
}

const ALREADY = / (is already|was) (answered|withdrawn|met) by /;

/**
 * A refusal that says the user's or the PM's answer, or the user's dismissal, was there first: nothing failed, so it is a note to read and
 * not red (0222). A request the coordinator or the board withdrew or met has no answer, and stays red.
 */
const SECOND = /^[^:]*\b(already|was) (answered by (the user|the PM)|withdrawn by the user)\b/;
const cameSecond = (o: TaggedOutgoing): boolean => o.action === "answer" && o.state === "refused" && SECOND.test(o.error ?? "");

const rowFails = (o: TaggedOutgoing): boolean => !cameSecond(o) && o.state !== "noted" && (o.back || o.state !== "waiting" || o.unsure === true);

function rowEntry(o: TaggedOutgoing, before: readonly TaggedOutgoing[], now: number, phone: boolean): Entry {
  const active = before.filter((x) => x.project === o.project && x.state !== "refused" && x.state !== "noted" && x.unread !== true && !isOnce(x));
  const refused = o.state === "refused";
  const noted = o.state === "noted";
  const unsure = o.unsure === true && !refused && !noted;
  const waiting = !refused && !noted && !isOnce(o) && o.tries === 0 && active.some((x) => !x.steps.recorded || !x.steps.told);
  const next = refused ? null : nextTry(o, now);
  const again = o.tries > 1 ? `Tried ${o.tries} times${next === null ? "" : `, ${next}`}. ` : next === null ? "" : `${next.charAt(0).toUpperCase()}${next.slice(1)}. `;
  const failed = unsure ? "T3 didn't answer, so it may have happened. Look in T3 before you press Retry." : noted ? (o.note ?? null) : o.error === null ? null : refused || o.unread === true ? ago(o.error, now) : `${plainError(o.error)} ${again}${safe(o)}`;
  const acts: Act[] = [];
  if (o.unread !== true) {
    if (unsure) {
      acts.push("retry", "close");
    } else if (refused || noted) {
      acts.push("close");
    } else {
      if (o.error !== null) {
        acts.push("retry");
      }
      // A Start or a Merge: until T3 is asked, also while a try runs. The others: until a record write may have begun.
      if (!o.steps.recorded && o.ask === undefined && (isOnce(o) ? o.retried !== true : o.tries === 0 || o.error !== null)) {
        acts.push("take-back");
      }
    }
  }
  return {
    key: `${o.project} ${o.id}`,
    project: o.project,
    id: o.id,
    label: shownLabel(o.label),
    age: o.at === "" ? "" : `${span(now - Date.parse(o.at))}${phone ? "" : " ago"}`,
    steps: o.unread === true ? [] : stepsOf(o, waiting, active.some((x) => rowFails(x) && !x.steps.pushed), phone),
    error: failed,
    acts,
    failing: rowFails(o),
    unsaved: false,
    ...(noted || cameSecond(o) ? { noted: true as const } : {}),
  };
}

/** What a kept click says it is. */
export const sendLabel = (s: Send): string => {
  if (s.action !== undefined) {
    return s.label;
  }
  const of = s.of ?? s.handle;
  if (isSnooze(s)) {
    return s.until == null ? `Bring back ${of}` : `${s.label.replace(/^Snooze/, `Snooze ${of}`)}`;
  }
  if (s.press === "ack" || s.press === "dismiss") {
    return `${s.press === "ack" ? "Acknowledged" : "Dismissed"}: ${of}`;
  }
  return `Answer to ${of}: “${s.label}”`;
};

/** A click on a card that the board saved and no read lists yet. */
function savedEntry(s: Send, now: number, phone: boolean): Entry {
  return {
    key: `kept ${s.id}`,
    project: s.project,
    id: s.id,
    label: sendLabel(s),
    age: `${span(now - s.started)}${phone ? "" : " ago"}`,
    steps: [{ text: phone ? "✓ saved" : "✓ saved here", state: "done" }, { text: "going out…", state: "now" }],
    error: null,
    // By the same rule as its row's: the board refuses it once T3 was asked.
    acts: s.action === "start" || s.action === "merge" ? ["take-back"] : [],
    failing: false,
    unsaved: false,
  };
}

function keptEntry(s: Send, now: number, alive: boolean, phone: boolean): Entry {
  const kept = stageOf(s, alive) === "kept";
  const asks = kept && now - s.started >= KEEP_MS;
  return {
    key: `kept ${s.id}`,
    project: s.project,
    id: s.id,
    label: sendLabel(s),
    age: `${span(now - s.started)}${phone ? "" : " ago"}`,
    steps: [{ text: kept ? "not saved yet" : "saving…", state: kept ? "failed" : "now" }],
    error: !kept ? null : asks ? `It has waited on this ${phone ? "phone" : "computer"} for ${span(now - s.started)}. Send it now?` : (s.note ?? `The board doesn't answer. It is kept on this ${phone ? "phone" : "computer"} and goes as soon as the board is back.`),
    acts: !kept ? [] : ["send", "drop"],
    failing: kept,
    unsaved: kept,
    asks,
  };
}

/** A click the board refused as the page sent it: it has no other place on a page whose questions are out of sight. */
function refusedEntry(s: Send, now: number, phone: boolean): Entry {
  const second = s.phase === "closed" && s.action === undefined && !isSnooze(s) && SECOND.test(s.note ?? "");
  return {
    key: `kept ${s.id}`,
    project: s.project,
    id: s.id,
    label: sendLabel(s),
    age: `${span(now - s.started)}${phone ? "" : " ago"}`,
    steps: [second ? { text: "already answered", state: "later" } : { text: "✕ refused", state: "failed" }],
    error: ago(s.note ?? "The board refused it.", now),
    acts: ["ok"],
    failing: !second,
    unsaved: false,
    ...(second ? { noted: true as const } : {}),
  };
}

/** The entries of the list: the board's, oldest first, then what only the browser has. `alive`: a reply is still awaited. */
export function entries(rows: readonly TaggedOutgoing[], sends: readonly Send[], alive: (s: Send) => boolean, now: number, phone: boolean): Entry[] {
  const sorted = [...rows].sort((a, b) => a.at.localeCompare(b.at));
  const have = new Set(rows.map((o) => o.id));
  // Of the saved ones only those on a card: an answer is off its question already.
  const mine = sends.filter((s) => (s.phase !== "sent" || s.action !== undefined) && !have.has(s.id)).sort((a, b) => a.started - b.started);
  // A Start or a Merge T3 has taken is out: its card says what is left.
  const going = sorted.filter((o) => !(isOnce(o) && o.ask?.sent === true && o.state === "waiting"));
  return [...going.map((o, i) => rowEntry(o, going.slice(0, i), now, phone)), ...mine.map((s) => (s.phase === "sent" ? savedEntry(s, now, phone) : s.phase === "failed" || s.phase === "closed" ? refusedEntry(s, now, phone) : keptEntry(s, now, alive(s), phone)))];
}

export interface Line {
  readonly text: string;
  readonly red: boolean;
  /** Nothing is going out: what is left are notes. */
  readonly notes?: true;
}

/** `Outgoing: 2`, or what fails; `1 note to read` with nothing else; null with nothing on the list. */
export function lineOf(list: readonly Entry[]): Line | null {
  if (list.length === 0) {
    return null;
  }
  const unsaved = list.filter((e) => e.unsaved).length;
  const failing = list.filter((e) => e.failing).length;
  const tail = unsaved > 0 ? ", not saved yet" : failing > 0 ? `, ${failing} failing` : "";
  const going = list.filter((e) => e.noted !== true).length;
  const notes = list.length - going;
  return going === 0 ? { text: `${notes} note${notes === 1 ? "" : "s"} to read`, red: false, notes: true } : { text: `Outgoing: ${going}${tail}`, red: failing > 0 };
}

/** A click that came back to its question: from the board's list, or refused when the page sent it. */
export interface CameBack {
  readonly key: string;
  readonly project: string;
  readonly handle: string;
  readonly id: string;
  /** `unrecorded`: not on the record a minute after the click; `refused`: the record's word; `already`: somebody else was first; `local`: refused as the page sent it. */
  readonly kind: "unrecorded" | "refused" | "already" | "local";
  readonly snooze: boolean;
  /** Why, in words; null while a try runs. */
  readonly why: string | null;
  /** What was answered: an option letter or the typed line; `ack`, `dismiss`; a snooze's end. */
  readonly text: string;
  readonly close: boolean;
  /** How it reads in a sentence: `A, keep both`, `Dismiss`. */
  readonly words: string;
  /** When it was clicked (ms). */
  readonly at: number;
  /** Only the page has it: the board refused it as it was sent. */
  readonly own: boolean;
}

export function cameBack(rows: readonly TaggedOutgoing[], sends: readonly Send[]): CameBack[] {
  const fromRows = rows.flatMap((o): CameBack[] => {
    const b = o.body;
    const programme = typeof b["programme"] === "string" ? `pm/${b["programme"]}` : null;
    const handle = programme ?? (typeof b["handle"] === "string" ? b["handle"] : null);
    if (!o.back || o.unread === true || handle === null || (o.action !== "answer" && o.action !== "snooze")) {
      return [];
    }
    const snooze = o.action === "snooze";
    const close = typeof b["close"] === "string" ? b["close"] : null;
    const text = snooze ? String(b["until"] ?? "") : (close ?? String(b["text"] ?? ""));
    const words = snooze ? shownLabel(o.label) : o.label.replace(/^[^:]*: /, "");
    const refused = o.state === "refused";
    const kind = refused ? (!snooze && ALREADY.test(` ${o.error ?? ""}`) ? "already" : "refused") : "unrecorded";
    return [{ key: `${o.project}/${handle}`, project: o.project, handle, id: o.id, kind, snooze, why: o.error === null ? null : refused ? o.error : plainError(o.error), text, close: close !== null, words, at: Date.parse(o.at), own: false }];
  });
  const have = new Set(rows.map((o) => o.id));
  const mine = sends.flatMap((s): CameBack[] => {
    if ((s.phase !== "failed" && s.phase !== "closed") || have.has(s.id) || s.action !== undefined) {
      return [];
    }
    const snooze = isSnooze(s);
    const close = s.press === "ack" || s.press === "dismiss";
    const text = snooze ? (s.until ?? "") : close ? s.press : s.press === "text" ? s.label : s.press;
    return [{ key: `${s.project}/${s.handle}`, project: s.project, handle: s.handle, id: s.id, kind: !snooze && s.phase === "closed" ? "already" : "local", snooze, why: s.note, text, close, words: snooze ? sendLabel(s) : s.label, at: s.started, own: true }];
  });
  // One per request: the board's word, else the latest of the page's.
  return [...new Map([...mine, ...fromRows].map((c) => [c.key, c])).values()];
}

/**
 * The questions as the page shows them: what this page answered is gone before the board's read says so, what it snoozed stands under
 * Snoozed, and what came back stays.
 */
export function afterClicks(questions: readonly TaggedQuestion[], sends: readonly Send[], came: readonly CameBack[]): readonly TaggedQuestion[] {
  const back = new Map(came.map((c) => [c.key, c]));
  const gone = leaving(sends);
  const snoozed = snoozing(sends);
  if (back.size === 0 && gone.size === 0 && snoozed.size === 0) {
    return questions;
  }
  return questions.flatMap((q) => {
    const key = sendKey(q.project, q.handle);
    const s = snoozed.get(key);
    const returned = back.get(key);
    if (returned !== undefined) {
      // What came back is in view: not folded under Not active, nor under Snoozed unless it was the snooze that failed.
      return [{ ...q, inactive: null, snoozed: returned.snooze ? q.snoozed : null }];
    }
    if (gone.has(key)) {
      return [];
    }
    return [s === undefined || q.snoozed != null ? q : { ...q, snoozed: { until: s.until ?? "", by: "question" as const, at: new Date(s.started).toISOString() } }];
  });
}
