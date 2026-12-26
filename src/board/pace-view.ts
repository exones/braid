// The words and numbers of the pace (0135/C, docs/board.md "The pace"): the shapes the server sends and what the page and `braid
// pace` print from them, as the approved mockups (pace-panel.html in the item's folder). Pure (no Node.js): the page uses it.
import type { LoggedRow } from "../pace/log.js";
import { above, middle, overbooked, roomLeft, type TakenPlace } from "../pace/places.js";
import type { Asked, AskFailure, PaceMode, PaceSettings, PlacesChange } from "../pace/state.js";
import type { ChipState } from "./limits.js";
import { usedWhole } from "../braids/percent.js";

export interface PaceWindowView {
  readonly id: string;
  readonly label: string;
  readonly kind: "session" | "weekly";
  readonly monthly: boolean;
  /** Long enough (a day or more) to change the places. */
  readonly long: boolean;
  /** Percent used at the last reading, and left. */
  readonly used: number;
  readonly left: number;
  /** The percent left at which agents are paused. */
  readonly thresholdLeft: number;
  /** ISO; null when T3 shows none. */
  readonly startsAt: string | null;
  readonly resetsAt: string | null;
  /** The aim in force: percent used at the reset. */
  readonly aim: number;
  /** Percent an hour; null while not known. */
  readonly speed: { readonly low: number; readonly high: number } | null;
  /** The hours measured, and those the speed needs. */
  readonly hours: number;
  readonly needs: number;
  /** When the speed will be known (ISO); null once it is, or with no fresh reading. */
  readonly knownAt: string | null;
  /** The speed that ends at the aim at the reset. */
  readonly lasts: number | null;
  /** Percent used at the reset, and when the aim is reached (ISO; null: not before the reset). */
  readonly forecast: { readonly low: number; readonly high: number; readonly reachedFrom: string | null; readonly reachedTo: string | null } | null;
  /** The readings since the window's start: time (ms) and percent used. */
  readonly line: readonly (readonly [at: number, used: number])[];
}

export interface PaceProviderView {
  readonly instanceId: string;
  /** It runs workers in one of the projects, so it has places. */
  readonly runsWorkers: boolean;
  /** False when T3 cannot measure it. */
  readonly measured: boolean;
  readonly checkedAt: string | null;
  /** Minutes since T3 read it; null when never. */
  readonly ageMinutes: number | null;
  /** The reading is no older than `pace-stale`. */
  readonly fresh: boolean;
  /** A board acts for it. */
  readonly acting: boolean;
  /** The places; null until the first count. */
  readonly places: number | null;
  readonly change: PlacesChange | null;
  readonly taken: readonly TakenPlace[];
  /** Those of `taken` a braid keeps between two strands, where nobody works yet (0135/K); absent: none. Worked out, never stored. */
  readonly kept?: readonly TakenPlace[];
  /** Started items without an agent or a sign of work for 2 hours: they take no place. */
  readonly quiet: readonly TakenPlace[];
  readonly takenAt: string | null;
  /** The waiting braid the next free place goes to (0135/J); null when none waits. */
  readonly next: TakenPlace | null;
  /** The projects the last count couldn't read. */
  readonly unread: readonly string[];
  readonly asked: Asked | null;
  /** The window that changes the places (the long one that would end highest); null without one. */
  readonly decides: string | null;
  readonly windows: readonly PaceWindowView[];
  /** The log's last changes and reasons, newest first; empty with tracing off. */
  readonly changes: readonly LoggedRow[];
}

export interface PaceBoard {
  /** Null when `pace.json` can't be read. */
  readonly mode: PaceMode | null;
  readonly error: string | null;
  readonly settings: PaceSettings | null;
  /** The machine's thresholds (percent left), the same for every project. */
  readonly thresholds: { readonly sessionLeft: number; readonly weeklyLeft: number };
  readonly readAt: string;
  /** Whether tracing is on (the changes are kept only then). */
  readonly traced: boolean;
  readonly providers: readonly PaceProviderView[];
}

/** What the mode does; the page says `off` in its own words. */
export const MODE_WORDS: Readonly<Record<Exclude<PaceMode, "off">, string>> = {
  shadow: "Only measuring: nothing waits today.",
  on: "A new story or strand starts only when a place is free.",
};

/** The Queued lane's lines while nothing new starts (0135/J): one per provider whose places are all taken and for which a braid waits. */
export function queuedNotes(board: PaceBoard | null, several: boolean): string[] {
  if (board === null || board.mode !== "on") {
    return [];
  }
  const now = Date.parse(board.readAt);
  return board.providers.flatMap((p) => {
    const { next } = p;
    if (p.places === null || !p.acting || p.takenAt === null || now - Date.parse(p.takenAt) > COUNT_LOST_MS || p.taken.length < p.places) {
      return [];
    }
    const full = p.taken.length > p.places ? overWords(p, p.places) : p.places === 1 ? "the 1 place is taken" : `${p.places} of ${p.places} places are taken`;
    // The braids sent back join their lines (0135/N), ahead of a new braid that waits.
    const back = p.taken.length > p.places ? markedOf(p, several ? null : (p.taken[0]?.project ?? null)) : [];
    if (back.length > 0) {
      return [`Nothing new starts: ${full}. ${listed(back)} ${back.length === 1 ? "joins the queue when it goes back" : "join the queue when they go back"}.`];
    }
    return next === null ? [] : [`Nothing new starts: ${full}. The next free place goes to ${several ? `${next.project} ` : ""}${next.id}.`];
  });
}

/** The braids `project/braid` the pace marked to go back after their step (0135/K); only with the mode `on`. */
export function goesBackBraids(board: PaceBoard | null | undefined): Set<string> {
  return new Set(board?.mode !== "on" ? [] : board.providers.flatMap((p) => p.taken.filter((t) => t.goesBack === true).map((t) => `${t.project}/${t.id.slice(0, 4)}`)));
}

/** The braids of a provider's marked places, `0215`, or `shop 0215` outside `page`; each once. */
function markedOf(p: PaceProviderView, page: string | null): string[] {
  return [...new Set(p.taken.filter((t) => t.goesBack === true).map((t) => (t.project === page ? t.id.slice(0, 4) : `${t.project} ${t.id.slice(0, 4)}`)))];
}
const listed = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** The percent used now if the window were used evenly, from 0 at its start to the aim at its reset (0135/N); null when either isn't known or the window is over. It only shows. */
export function evenUse(w: Pick<PaceWindowView, "startsAt" | "resetsAt" | "aim">, now: Date): number | null {
  const start = w.startsAt === null ? Number.NaN : Date.parse(w.startsAt);
  const reset = w.resetsAt === null ? Number.NaN : Date.parse(w.resetsAt);
  if (!(reset > start) || now.getTime() > reset) {
    return null;
  }
  return w.aim * Math.max(0, (now.getTime() - start) / (reset - start));
}

/** `Week: 68% left; even use would leave 69% now`; null without a start or a reset. */
export function evenWords(w: PaceWindowView, now: Date): string | null {
  const even = evenUse(w, now);
  return even === null ? null : `${w.monthly ? "Month" : w.kind === "session" ? "Session" : "Week"}: ${Math.round(w.left)}% left; even use would leave ${Math.round(100 - even)}% now`;
}

export type PaceTone = "ok" | "warn" | "over" | "pause" | "plain" | "frozen";

const HOUR = 3_600_000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const two = (n: number): string => String(n).padStart(2, "0");
const hm = (d: Date): string => `${two(d.getHours())}:${two(d.getMinutes())}`;

/** `Tue 16:00`, in local time. */
export const dayTime = (at: string | number): string => {
  const d = new Date(at);
  return `${DAYS[d.getDay()] ?? ""} ${hm(d)}`;
};
/** `16:00` for today, else `Tue 16:00`. */
export const whenOf = (at: string | number, now: Date): string => {
  const d = new Date(at);
  return d.toDateString() === now.toDateString() ? hm(d) : dayTime(at);
};

/** What a window is called in a sentence. */
export const spanOf = (w: Pick<PaceWindowView, "kind" | "monthly">): string => (w.monthly ? "month" : w.kind === "weekly" ? "week" : "session");

const same = (low: string, high: string): string => (low === high ? low : `${low} to ${high}`);
const share = (n: number): string => (n > 100 + 1e-9 ? "over 100" : String(Math.round(n)));
const rate = (n: number): string => n.toFixed(2);
/** A setting or an aim without needless decimals. */
export const points = (n: number): string => String(Number(n.toFixed(2)));
const minutes = (n: number): string => `${Math.round(n)} minute${Math.round(n) === 1 ? "" : "s"}`;
const hours = (n: number): string => `${n} hour${n === 1 ? "" : "s"}`;

/** Where the forecast ends: the aim passed, room left, lasting, or not certain. */
export type Outlook = "used" | "above" | "room" | "lasts" | "maybe";
export function outlook(w: PaceWindowView, room: number): Outlook | null {
  if (w.forecast === null) {
    return null;
  }
  const { low, high } = w.forecast;
  const f = { low, high, reachedFrom: null, reachedTo: null };
  return w.used >= w.aim ? "used" : above(f, w.aim) ? "above" : roomLeft(f, w.aim, room) ? "room" : middle(f) <= w.aim && high <= 100 ? "lasts" : "maybe";
}

/** The hours before the reset at which the aim is reached: `25 to 39`. */
function earlyBy(w: PaceWindowView): string {
  const before = (at: string | null): number => (at === null || w.resetsAt === null ? 0 : Math.round((Date.parse(w.resetsAt) - Date.parse(at)) / HOUR));
  const late = before(w.forecast?.reachedTo ?? null);
  const early = before(w.forecast?.reachedFrom ?? null);
  return early < 1 ? "less than an hour" : late === early ? hours(early) : `${late < 1 ? "less than 1" : late} to ${early} hours`;
}

/** The panel's headline for a window. */
export function headline(p: PaceProviderView, w: PaceWindowView, room: number, now: Date): string {
  if (p.ageMinutes === null) {
    return "No usage reading yet";
  }
  if (!p.fresh) {
    return `No usage reading for ${minutes(p.ageMinutes)}`;
  }
  if (w.resetsAt === null) {
    return `T3 shows no reset for this ${spanOf(w)}`;
  }
  if (Date.parse(w.resetsAt) <= now.getTime()) {
    return `A new ${spanOf(w)} began; no usage reading since`;
  }
  switch (outlook(w, room)) {
    case null:
      return `Speed not known yet: ${points(Math.floor(w.hours * 10) / 10)} of ${points(w.needs)} hours measured`;
    case "used":
      return `${points(w.aim)}% is already used, ${hours(Math.round((Date.parse(w.resetsAt) - now.getTime()) / HOUR))} before the reset`;
    case "above":
      return `${points(w.aim)}% reached ${earlyBy(w)} before the reset`;
    case "room": {
      const { low, high } = w.forecast ?? { low: 0, high: 0 };
      return `${same(String(Math.round(100 - high)), String(Math.round(100 - low)))}% would be left at the reset`;
    }
    case "lasts":
      return "It lasts until the reset";
    case "maybe":
      return "It may not last until the reset";
  }
}

const notYet = (w: PaceWindowView, now: Date): string => (w.knownAt === null ? "not known" : `known at ${whenOf(w.knownAt, now)}`);

/** `0.50 to 0.57% an hour`. */
export const speedWords = (w: PaceWindowView, now: Date): string => (w.speed === null ? notYet(w, now) : `${same(rate(w.speed.low), rate(w.speed.high))}% an hour`);
export const lastsWords = (w: PaceWindowView): string => (w.lasts === null ? "not known" : `${rate(w.lasts)}% an hour`);
export function forecastWords(w: PaceWindowView, now: Date): string {
  const f = w.forecast;
  if (f === null) {
    return notYet(w, now);
  }
  if (w.used < w.aim && f.reachedFrom !== null && f.reachedTo !== null) {
    return `${points(w.aim)}% on ${same(dayTime(f.reachedFrom), dayTime(f.reachedTo))}`;
  }
  return `${same(share(f.low), share(f.high))}% at the reset`;
}

/** The last change of places still holds the next one back (`hours`). */
const justChanged = (p: PaceProviderView, settings: PaceSettings, now: Date): PlacesChange | null =>
  p.change !== null && p.change.from !== null && now.getTime() - Date.parse(p.change.at) < settings.hours * HOUR ? p.change : null;

/** The pill beside the provider: the change of the last hours, else that nothing changes; null for a provider without places. */
export function placesPill(p: PaceProviderView, w: PaceWindowView | null, settings: PaceSettings, now: Date): { readonly tone: PaceTone; readonly text: string } | null {
  if (p.places === null) {
    return null;
  }
  const change = justChanged(p, settings, now);
  if (change !== null) {
    return { tone: change.to < (change.from ?? 0) ? "warn" : "ok", text: `${change.from} → ${places(change.to)}` };
  }
  const look = w === null || !p.fresh ? null : outlook(w, settings.room);
  return { tone: look === "lasts" || look === "room" ? "ok" : look === null ? "plain" : "warn", text: "no change" };
}

export const places = (n: number): string => `${n} place${n === 1 ? "" : "s"}`;

/** `3 at work, 2 places`; with a place kept between two strands, where nobody works yet, `3 places taken, 2 allowed` (0135/K). */
const overWords = (p: PaceProviderView, n: number): string => ((p.kept?.length ?? 0) === 0 ? `${p.taken.length} at work, ${places(n)}` : `${places(p.taken.length)} taken, ${n} allowed`);

/** A count older than this holds no launch back (`COUNT_STALE_MS`, src/pace/gate.ts). */
const COUNT_LOST_MS = 5 * 60_000;
/** A count older than this is said to be old. */
export const COUNT_OLD_MS = 2 * 60_000;

/** `3 h`, `2 d`: since `iso`. */
function since(iso: string, now: Date): string {
  const min = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
  return min < 60 ? `${min} min` : min < 48 * 60 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} d`;
}

/** `0050/G waits for your answer, 3 h`; without a reason on the record, that nobody has worked on it, and for how long. */
function pausedWords(t: TakenPlace, name: string, now: Date): string {
  const time = t.why?.startsWith("time:") === true ? t.why.slice(5) : null;
  const what = t.why === undefined ? "nobody has worked on it" : t.why === "user" ? "waits for your answer" : t.why === "pm" ? "waits for the PM’s answer" : time !== null ? `waits until ${whenOf(time, now)}` : `waits for braid ${t.why}`;
  return `${name} ${what}${t.since === undefined ? "" : `${t.why === undefined ? " for" : ","} ${since(t.since, now)}`}`;
}

/** The days `braid pace` sums up the overbooking over. */
export const OVERBOOKED_DAYS = 7;

/** `Overbooked by returning items: 2 times in the last 7 days, by up to 2, 4 h 10 min in all.`, from the log's rows of one provider. */
export function overbookedWords(rows: readonly LoggedRow[], provider: string, now: Date): string {
  const from = now.getTime() - OVERBOOKED_DAYS * 86_400_000;
  const spans: { start: number; end: number; most: number }[] = [];
  let open: { start: number; most: number } | null = null;
  for (const r of rows.filter((x) => !x.old && x.provider === provider)) {
    if (r.event === "overbooked") {
      open ??= { start: r.at, most: 0 };
      open.most = Math.max(open.most, (r.taken ?? 0) - (r.placesAfter ?? 0));
    } else if (r.event === "overbooked-end" && open !== null) {
      spans.push({ ...open, end: r.at });
      open = null;
    }
  }
  if (open !== null) {
    spans.push({ ...open, end: now.getTime() });
  }
  const within = spans.filter((s) => s.end > from);
  if (within.length === 0) {
    return `Overbooked by returning items: not in the last ${OVERBOOKED_DAYS} days.`;
  }
  const min = Math.round(within.reduce((sum, s) => sum + s.end - Math.max(from, s.start), 0) / 60_000);
  const long = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 === 0 ? "" : ` ${min % 60} min`}`;
  return `Overbooked by returning items: ${within.length === 1 ? "once" : `${within.length} times`} in the last ${OVERBOOKED_DAYS} days, by up to ${Math.max(...within.map((s) => s.most))}, ${long} in all.`;
}

/** The lines under the places: what the number doesn't say by itself. `page`: the project whose items need no project name. */
export function placesNotes(p: PaceProviderView, now: Date, page: string | null = null, marks = false): string[] {
  if (!p.runsWorkers) {
    return [];
  }
  const out: string[] = [];
  if (p.places === null) {
    out.push(p.unread.length > 0 ? `No number of places yet: ${p.unread.join(", ")} can’t be read.` : "No number of places yet: no board has counted what is at work.");
  } else if (p.taken.length > p.places && marks && markedOf(p, page).length > 0) {
    const back = markedOf(p, page);
    out.push(`${overWords(p, p.places)}: ${listed(back)} ${back.length === 1 ? "goes back after its step" : "go back after their step"}. Nothing is stopped midway.`);
  } else if (p.taken.length > p.places) {
    const over = overbooked(p.taken, p.places);
    const came = p.taken.filter((t) => t.back === true).map((t) => (t.project === page ? t.id : `${t.project} ${t.id}`));
    out.push(`${overWords(p, p.places)}: ${over === 0 ? "nobody is stopped." : `overbooked by ${over}, because ${came.join(", ")} came back. Nobody is stopped.`}`);
  }
  if ((p.kept?.length ?? 0) > 0) {
    const list = (p.kept as readonly TakenPlace[]).map((t) => (t.project === page ? t.id : `${t.project} ${t.id}`)).join(", ");
    out.push(`Kept for the next strand, not launched yet: ${list}.`);
  }
  if (p.unread.length > 0 && p.places !== null) {
    out.push(`The count may be low: ${p.unread.join(", ")} can’t be read. The places stay.`);
  }
  const age = p.takenAt === null ? 0 : now.getTime() - Date.parse(p.takenAt);
  if (age > COUNT_OLD_MS) {
    out.push(`Counted ${whenOf(p.takenAt as string, now)}.`);
  }
  if (!p.acting) {
    out.push("No board acts for it, so the places don’t change.");
  }
  const name = (t: TakenPlace): string => (t.project === page ? t.id : `${t.project} ${t.id}`);
  const names = (items: readonly TakenPlace[]): string => items.map(name).join(", ");
  const unchecked = p.taken.filter((t) => t.unchecked === true);
  if (unchecked.length > 0) {
    out.push(`Counted, but the last work on it couldn’t be checked: ${names(unchecked)}.`);
  }
  if (p.quiet.length > 0) {
    out.push(`Paused, holds no place: ${p.quiet.map((t) => pausedWords(t, name(t), now)).join("; ")}.`);
  }
  return out;
}

const FAILURE: Readonly<Record<AskFailure, string>> = {
  "no-t3": "but found no T3 running here",
  "not-this-machine": "but T3’s address isn’t on this machine, so no request was made",
  "no-sign-in": "but T3 gave no sign-in",
  refused: "but T3 refused",
  "no-answer": "and got no answer",
  "no-new-reading": "but no new reading came",
};
/** An asking still without an end after this is one that got no answer (the board stopped meanwhile). */
const ASK_OVER_MS = 60_000;

/** What came of asking T3 for a new reading; null when there is nothing to say. */
export function askedWords(p: PaceProviderView, settings: PaceSettings, now: Date): string | null {
  if (!p.measured) {
    return null;
  }
  const a = p.asked;
  const at = a === null ? 0 : Date.parse(a.at);
  const next = !settings.refresh || !p.acting ? "" : `; it asks again at ${whenOf(at + 15 * 60_000, now)}`;
  if (a !== null && (p.checkedAt === null || Date.parse(p.checkedAt) < at)) {
    const asked = `braid asked T3 for a new reading at ${whenOf(a.at, now)}`;
    if (a.done === null && now.getTime() - at < ASK_OVER_MS) {
      return `${asked}.`;
    }
    if (a.done === null || a.why !== null) {
      return `${asked} ${FAILURE[a.why ?? "no-answer"]}${next}.`;
    }
  }
  return !settings.refresh && !p.fresh ? "Asking T3 for a new reading is off (braid pace set refresh on)." : null;
}

/** The aim, and why it is lower than the setting. */
export function aimWords(w: PaceWindowView, settings: PaceSettings): string {
  const aim = `The aim is ${points(w.aim)}% used at the reset`;
  return w.aim < settings.aim ? `${aim}, not ${points(settings.aim)}%: agents are paused at ${points(100 - w.thresholdLeft)}%, and the aim stays 3 points under that.` : `${aim}; agents are paused at ${points(100 - w.thresholdLeft)}%.`;
}

/** The speed and the forecast of a window in one line: `2.10 to 3.40% an hour · 40 to 52% at the reset`. */
export const paceLine = (w: PaceWindowView, now: Date): string => [w.speed === null ? `speed ${notYet(w, now)}` : speedWords(w, now), ...(w.forecast === null ? [] : [forecastWords(w, now)])].join(" · ");

/** The one line of a window that changes no places: `31% used · 2.10 to 3.40% an hour · 40 to 52% at the reset`. */
export const shortLine = (p: PaceProviderView, w: PaceWindowView, now: Date): string =>
  [`${usedWhole(w.used)}% used`, paceLine(w, now), ...(p.fresh ? [] : [`read ${p.checkedAt === null ? "never" : whenOf(p.checkedAt, now)}`])].join(" · ");

/** The window a provider's panel draws: the one that decides, else its longest. */
export const mainWindow = (p: PaceProviderView): PaceWindowView | null => p.windows.find((w) => w.id === p.decides) ?? p.windows.find((w) => w.kind === "weekly" || w.monthly) ?? p.windows[0] ?? null;

/** The limits state of the chip as `chipNote` words it. */
export interface ChipLimits {
  readonly state: ChipState;
  readonly note: string;
}

const OUTLOOK_PILL: Readonly<Record<Outlook, { readonly tone: PaceTone; readonly words: (aim: string) => string }>> = {
  used: { tone: "warn", words: (aim) => `${aim}% used` },
  above: { tone: "warn", words: (aim) => `${aim}% before the reset` },
  room: { tone: "ok", words: () => "room left" },
  lasts: { tone: "ok", words: () => "lasts" },
  maybe: { tone: "warn", words: () => "may not last" },
};

/** The chip's tone and pill; null when the provider has no pace. The limits state goes before the forecast: paused, no reading, over (or pausing), near. */
export function chipPace(p: PaceProviderView | null, board: PaceBoard | null, limits: ChipLimits): { readonly tone: PaceTone; readonly note: string } | null {
  if (p === null || board === null || board.settings === null || board.mode === null || board.mode === "off") {
    return null;
  }
  const w = mainWindow(p);
  if (w === null) {
    return null;
  }
  if (limits.state === "paused") {
    // The chip says "paused · resumes …" for a weekly pause too, as drawn.
    return { tone: "pause", note: limits.note.replace(/^weekly · /, "paused · ") };
  }
  if (!p.fresh) {
    return { tone: "frozen", note: `no reading for ${Math.round(p.ageMinutes ?? 0)} min` };
  }
  if (limits.state === "over") {
    return { tone: "over", note: limits.note };
  }
  if (limits.state === "near") {
    return { tone: "warn", note: "near" };
  }
  const look = outlook(w, board.settings.room);
  return look === null ? { tone: "plain", note: "speed not known yet" } : { tone: OUTLOOK_PILL[look].tone, note: OUTLOOK_PILL[look].words(points(w.aim)) };
}

/** The chip's words for the places: `2 of 3 places`, `3 at work, 2 places`; null without places. */
export const chipPlaces = (p: PaceProviderView): string | null =>
  p.places === null ? null : p.taken.length > p.places ? overWords(p, p.places) : `${p.taken.length} of ${places(p.places)}`;

/** What the panel lists of the log: the changes and why nothing changed; the askings are in `braid pace log`. */
export const LISTED: ReadonlySet<string> = new Set(["start", "places", "new-window", "reading-drop", "room-free", "no-reading"]);

const windowSpan = (window: string | null): string => (window === null ? "window" : /month/i.test(window) ? "month" : "week");

/** One row of the log in plain words; `aim` and `room` are today's. */
export function changeWords(r: LoggedRow, aim: number, room: number): string {
  const stay = r.placesAfter === null ? "" : `${places(r.placesAfter)} stay${r.placesAfter === 1 ? "s" : ""}`;
  const item = `${r.project ?? ""} ${r.strand === null ? (r.braid ?? "") : `${r.braid ?? ""}/${r.strand}`}`.trim();
  const of = `${r.taken ?? 0} of ${places(r.placesAfter ?? 0)} taken`;
  switch (r.event) {
    case "overbooked":
      return `overbooked by ${(r.taken ?? 0) - (r.placesAfter ?? 0)} (${places(r.placesAfter ?? 0)})${item === "" ? "" : `, because ${item} came back`}`;
    case "overbooked-end":
      return `no longer overbooked by returning items (${places(r.placesAfter ?? 0)})`;
    case "refused":
      return `${item} waits: ${r.role === "take" ? "not taken from the line" : "not launched"}, ${r.why === "kept" ? "the free place is kept for another programme" : of}`;
    case "launched":
      return `${item} launched${r.why === "over-places" ? ` over the places, as the user asked: ${of}` : r.why === "relaunch" ? ": it had its place before" : `: ${of} before it`}`;
    case "given":
      return `${item} taken from the line over the places, as the user asked: ${of}`;
    case "told":
      return `the PM of ${item} was told that a place is free: ${of}`;
    case "start":
      return `${places(r.placesAfter ?? 0)}: the first number, from what was at work`;
    case "places": {
      const why = r.why === "fewer" ? `at this speed ${points(aim)}% is reached before the reset` : r.why === "more" ? `under ${points(aim - room)}% at the reset, and every place was in use` : "the least or the most places were set anew";
      return `${r.placesBefore ?? "?"} → ${places(r.placesAfter ?? 0)}: ${why}`;
    }
    case "new-window":
      return `new ${windowSpan(r.window)}: the number of places stays as it was`;
    case "reading-drop":
      return `the reading fell from ${r.usedBefore ?? "?"}% to ${Math.round(r.usedAfter ?? 0)}% with no reset: the speed is measured anew${stay === "" ? "" : `, ${stay}`}`;
    case "room-free":
      return "no change: room left, but a place stood free, so one more would not help";
    case "no-reading":
      return `no fresh reading${stay === "" ? "" : `: ${stay}`}`;
    case "asked":
      return r.why === "read" ? `asked T3 for a new reading: it came after ${Math.round((r.waitMs ?? 0) / 1000)} s` : `asked T3 for a new reading ${FAILURE[r.why as AskFailure] ?? ""}`;
    default:
      return r.event;
  }
}
