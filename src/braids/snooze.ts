// Snoozes (0183/C): the user puts off one question, or a whole programme, until a time they chose. Pure and free of Node imports,
// so the server, the CLI and the page share it: the file format, its merge, the one rule that says whether a request is snoozed
// now, and the times the menu offers. The record's reads and writes are in src/braids/snoozes.ts.
//
// One JSON file per question (`snoozes/<code>.json`) or programme (`snoozes/pm-<slug>.json`) on `braid-requests`, beside the holds:
// its `events` list only grows. A user's event snoozes until a time, or (`until: null`) brings it back; the board's `told` event
// records that it told a thread about one snooze. Whether a snooze is over is read from the clock at each read: nothing runs then.

/** The version this braid writes; a file of a later version is skipped (the question shows). */
export const SNOOZE_VERSION = 1;
export const SNOOZES_FOLDER = "snoozes";

/** The user's snooze (`until` an ISO time) or bring-back (`until: null`). */
export interface SnoozeEvent {
  /** When it was recorded (ISO). */
  readonly at: string;
  readonly by: "user";
  readonly until: string | null;
  /** Where the user said it: the board's page or `braid snooze`. */
  readonly via?: "board" | "cli";
}

/** The board told `told` (a thread id) of the snooze recorded at `for`. Send first, record after: the event is the memory. */
export interface ToldEvent {
  readonly at: string;
  readonly by: "board";
  readonly told: string;
  readonly for: string;
}

export interface SnoozeFile {
  /** A request's code, or `pm/<slug>`. */
  readonly of: string;
  readonly events: readonly (SnoozeEvent | ToldEvent)[];
}

/** `snoozes/q-7f3k.json`, `snoozes/pm-working-product.json`. */
export const snoozePath = (of: string): string => `${SNOOZES_FOLDER}/${of.replace(/^pm\//, "pm-")}.json`;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isIso = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

export const isTold = (e: SnoozeEvent | ToldEvent): e is ToldEvent => e.by === "board";

/** The file a path holds; null when it doesn't parse, is of a later version or its name doesn't match. An event this version can't read is skipped. */
export function parseSnoozeFile(path: string, text: string): SnoozeFile | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(v) || typeof v["of"] !== "string" || snoozePath(v["of"]) !== path || (typeof v["version"] === "number" && v["version"] > SNOOZE_VERSION)) {
    return null;
  }
  const events = (Array.isArray(v["events"]) ? v["events"] : []).flatMap((e): (SnoozeEvent | ToldEvent)[] => {
    if (!isObj(e) || !isIso(e["at"])) {
      return [];
    }
    if (e["by"] === "board") {
      return typeof e["told"] === "string" && e["told"] !== "" && isIso(e["for"]) ? [{ at: e["at"], by: "board", told: e["told"], for: e["for"] }] : [];
    }
    if (e["by"] !== "user" || !(e["until"] === null || isIso(e["until"]))) {
      return [];
    }
    return [{ at: e["at"], by: "user", until: e["until"], ...(e["via"] === "board" || e["via"] === "cli" ? { via: e["via"] } : {}) }];
  });
  return { of: v["of"], events };
}

export const serialiseSnoozeFile = (f: SnoozeFile): string => `${JSON.stringify({ version: SNOOZE_VERSION, of: f.of, events: f.events }, null, 2)}\n`;

/** Two versions of one file (two devices, offline): both event lists, each event once, in time order. The newest user event counts. */
export function mergeSnoozeFile(path: string, ours: string, theirs: string): string {
  const a = parseSnoozeFile(path, ours);
  const b = parseSnoozeFile(path, theirs);
  if (b === null) {
    return ours;
  }
  if (a === null) {
    return theirs;
  }
  const seen = new Set<string>();
  const events = [...b.events, ...a.events].filter((e) => {
    const k = JSON.stringify(e);
    return seen.has(k) ? false : (seen.add(k), true);
  });
  events.sort((x, y) => x.at.localeCompare(y.at));
  return serialiseSnoozeFile({ of: b.of, events });
}

/** The user's last event of a file: the snooze or bring-back that counts; null when there is none. */
export const lastOf = (f: SnoozeFile | null | undefined): SnoozeEvent | null => (f?.events.filter((e): e is SnoozeEvent => !isTold(e)).at(-1) ?? null);

/** Every file's last user event, by what it is of (a code or `pm/<slug>`). */
export type SnoozeMap = ReadonlyMap<string, SnoozeEvent>;

/** What a request's snooze is now: until when, and whether it is its own or its programme's. */
export interface Snooze {
  readonly until: string;
  readonly by: "question" | "programme";
  /** When it was snoozed (ISO). */
  readonly at: string;
}

/** What `snoozeOf` reads of a request. */
export interface Snoozable {
  readonly code: string;
  /** When it was opened (ISO). */
  readonly at: string;
}

const ahead = (e: SnoozeEvent | null | undefined, now: Date): e is SnoozeEvent & { until: string } => e != null && e.until !== null && Date.parse(e.until) > now.getTime();

/**
 * The one rule (decisions 12, 13): whether request `r` (of programme `programme`, null for none) is snoozed now, and until when; null
 * when it isn't. Its own snooze and its programme's both count, the later date winning. A "Bring back" on the question that is newer
 * than its programme's snooze lifts the question alone, until the programme is snoozed anew. A snooze is over by the clock.
 */
export function snoozeOf(r: Snoozable, programme: string | null, snoozes: SnoozeMap, now: Date): Snooze | null {
  const own = snoozes.get(r.code);
  const pm = programme === null ? undefined : snoozes.get(`pm/${programme}`);
  // Brought back after the programme's snooze: out of that snooze.
  const freed = own !== undefined && own.until === null && pm !== undefined && own.at >= pm.at;
  const mine = ahead(own, now) ? { until: own.until, by: "question" as const, at: own.at } : null;
  const theirs = !freed && ahead(pm, now) ? { until: pm.until, by: "programme" as const, at: pm.at } : null;
  if (mine === null || theirs === null) {
    return mine ?? theirs;
  }
  return Date.parse(theirs.until) > Date.parse(mine.until) ? theirs : mine;
}

/**
 * When a request came back from a snooze that ended by its time (decision 12, "back from snooze"): that snooze's end (ISO); null when
 * it is snoozed now, was brought back by hand, or was never snoozed. A programme's snooze counts only for a request opened before it ended.
 */
export function backOf(r: Snoozable, programme: string | null, snoozes: SnoozeMap, now: Date): string | null {
  if (snoozeOf(r, programme, snoozes, now) !== null) {
    return null;
  }
  const own = snoozes.get(r.code);
  const pm = programme === null ? undefined : snoozes.get(`pm/${programme}`);
  const ended = (e: SnoozeEvent | undefined): string | null => (e !== undefined && e.until !== null && Date.parse(e.until) <= now.getTime() ? e.until : null);
  const mine = ended(own);
  const freed = own !== undefined && pm !== undefined && own.at >= pm.at;
  const theirs = freed ? null : ended(pm);
  const theirsCounts = theirs !== null && r.at < theirs;
  const back = [mine, theirsCounts ? theirs : null].filter((x): x is string => x !== null).sort().at(-1);
  return back ?? null;
}

/** The three fixed choices of the menu (decision 12). */
export const SNOOZE_CHOICES = ["tomorrow", "3d", "next-week"] as const;
export type SnoozeChoice = (typeof SNOOZE_CHOICES)[number];
export const CHOICE_LABEL: Readonly<Record<SnoozeChoice, string>> = { tomorrow: "Tomorrow", "3d": "In 3 days", "next-week": "Next week" };

/** A day `days` ahead at 09:00 local time: set on the local calendar, so a clock change in between keeps 09:00. */
function nineAm(now: Date, days: number): Date {
  const d = new Date(now.getTime());
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return d;
}

/** Days to the next Monday: on a Monday, a week. */
const toMonday = (now: Date): number => (8 - now.getDay()) % 7 || 7;

/** When a choice ends, at 09:00 local time: tomorrow, in three days, next Monday. */
export const choiceUntil = (choice: SnoozeChoice, now: Date): Date => nineAm(now, choice === "tomorrow" ? 1 : choice === "3d" ? 3 : toMonday(now));

/** The furthest a snooze may go. */
export const SNOOZE_MAX_MS = 366 * 24 * 60 * 60_000;

/** Why a time can't be a snooze's end: in the past, or over a year away; null when it can. */
export function untilProblem(until: Date, now: Date): string | null {
  if (Number.isNaN(until.getTime())) {
    return "not a time";
  }
  if (until.getTime() <= now.getTime()) {
    return "it is in the past";
  }
  return until.getTime() - now.getTime() > SNOOZE_MAX_MS ? "it is more than a year away" : null;
}

/**
 * The end a `--until` value names, in local time: `tomorrow`, `next-week`, `<n>d` (that day at 09:00), `<n>h`, a date `2026-12-28`
 * (09:00), a date and time `2026-12-28 14:30` or `2026-12-28T14:30`, or an ISO time with its zone. Null when it reads as none of these.
 */
export function parseUntil(raw: string, now: Date): Date | null {
  const v = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (v === "tomorrow" || v === "next-week" || v === "next week") {
    return choiceUntil(v === "tomorrow" ? "tomorrow" : "next-week", now);
  }
  const days = /^(\d{1,3})d$/.exec(v);
  if (days !== null) {
    return nineAm(now, Number(days[1]));
  }
  const hours = /^(\d{1,4})h$/.exec(v);
  if (hours !== null) {
    return new Date(now.getTime() + Number(hours[1]) * 60 * 60_000);
  }
  const local = /^(\d{4})-(\d{2})-(\d{2})(?:[ t](\d{2}):(\d{2}))?$/.exec(v);
  if (local !== null) {
    const [y, m, d, hh, mm] = local.slice(1).map((x) => (x === undefined ? undefined : Number(x)));
    const at = new Date(y ?? 0, (m ?? 1) - 1, d ?? 1, hh ?? 9, mm ?? 0, 0, 0);
    return at.getDate() === d && at.getMonth() === (m ?? 1) - 1 ? at : null;
  }
  if (/^\d{4}-\d{2}-\d{2}t\d{2}:\d{2}(:\d{2}(\.\d+)?)?(z|[+-]\d{2}:\d{2})$/.test(v)) {
    const at = new Date(raw.trim());
    return Number.isNaN(at.getTime()) ? null : at;
  }
  return null;
}

/** `Mon 28 Dec, 09:00`, in the reader's local time. */
export function untilWords(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  return `${day}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/** The one message an asking thread gets per snooze (the brief's words). */
export const snoozeMessage = (handle: string, until: string): string =>
  `${handle} snoozed by the user until ${untilWords(until)}. This is no answer: don't act on it and don't ask again. End your turn; the board shows it to the user again then.`;

/** The one message a PM gets for its programme's snooze. */
export const programmeSnoozeMessage = (slug: string, until: string): string =>
  `pm/${slug} snoozed by the user until ${untilWords(until)}: its questions, and any you or its braids open until then, stay out of the user's view. This is no answer: don't act on them and don't ask again. End your turn; the board shows them to the user again then.`;
