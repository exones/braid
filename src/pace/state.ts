// The pace's per-machine state (0135/A, 0135/C): `~/.braid/pace.json`. The mode (`off`, `shadow`, `on`; `shadow` by default), the
// settings, and per provider account the number of places, its last change, what takes the places and what is quiet, what was read of its windows and
// the last time braid asked T3 for a reading. Written like the other per-machine files: under a lock next to it, re-read, a
// temporary file renamed over it. A file braid can't read (corrupt, a newer version) is reported and never rewritten.
// A file of the slots' time (0135/A) loads with its mode; its other keys mean something else (its `aim` was points below the
// threshold), so the new ones have names of their own and the old ones are dropped at the next write.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { locked, renameRetry } from "../braids/state.js";
import { braidHome } from "../notify/config.js";
import { GOES_BACK, type GoesBack } from "./order.js";
import { isWhy, VERDICTS, type PlaceRule, type Span, type TakenPlace, type Verdict } from "./places.js";
import type { Measure, Run } from "./speed.js";

export const PACE_VERSION = 1;

export type PaceMode = "off" | "shadow" | "on";
export const PACE_MODES: readonly PaceMode[] = ["off", "shadow", "on"];

export interface PaceSettings extends PlaceRule {
  /** The percent used the week should end at. In the file as `aimUsed`: an old file's `aim` means points below the threshold. */
  readonly aim: number;
  /** A reading older than this (ms) gives no speed and changes nothing; the pause keeps its own 10 minutes. */
  readonly staleMs: number;
  /** Whether braid asks T3 for a new reading. */
  readonly refresh: boolean;
  /** Which braids at work go back first when there are more of them than places (0135/K). */
  readonly goesBack: GoesBack;
}

export const DEFAULT_SETTINGS: PaceSettings = { aim: 95, room: 5, hours: 4, min: 1, max: 4, staleMs: 60 * 60_000, refresh: true, goesBack: "started" };

/** The bounds of a setting (both ends allowed); `max` is also never under `min`. */
export const SETTING_BOUNDS = { aim: [1, 100], room: [0, 50], hours: [1, 24], min: [1, 50], max: [1, 50] } as const;

/** Why an asking gave no new reading. Fixed words only: nothing T3 or its CLI said is kept. */
export const ASK_FAILURES = ["no-t3", "not-this-machine", "no-sign-in", "refused", "no-answer", "no-new-reading"] as const;
export type AskFailure = (typeof ASK_FAILURES)[number];

/** The last time braid asked T3 for a reading of the provider. */
export interface Asked {
  /** When it asked (ISO). */
  readonly at: string;
  readonly by: "board" | "user";
  /** When it ended (ISO); null while it runs, or when the board stopped meanwhile. */
  readonly done: string | null;
  /** Null: a new reading came (once `done`). */
  readonly why: AskFailure | null;
}

/** The last change of places. */
export interface PlacesChange {
  /** ISO. */
  readonly at: string;
  /** Null for the first number. */
  readonly from: number | null;
  readonly to: number;
  readonly why: Verdict;
}

/** A place a launch took that the board's count doesn't show yet (0135/J, src/pace/gate.ts). */
export interface Claim extends TakenPlace {
  /** ISO. */
  readonly at: string;
}

/** A programme whose turn a free place is (0135/J): only it is told, and the place is kept for it for a while. */
export interface Turn {
  /** The served project's name. */
  readonly project: string;
  readonly programme: string;
  readonly braid: string;
  /** The braid had started before. */
  readonly started: boolean;
  /** `new`: its PM isn't told yet; `told`; `taken`: its PM took the braid from the line, its launch comes. */
  readonly state: "new" | "told" | "taken";
  /** Since when it is in that state (ISO). */
  readonly at: string;
}

export interface ProviderState {
  /** Null until the first count. */
  readonly places: number | null;
  readonly change: PlacesChange | null;
  /** What takes the places, at the last count. */
  readonly taken: readonly TakenPlace[];
  /** The started items that take none at the last count: no agent and no sign of work for 2 hours (0135/L, 0135/M). */
  readonly quiet: readonly TakenPlace[];
  /** When they were last counted (ISO); null when never. */
  readonly takenAt: string | null;
  /** The projects the last count couldn't read: with one, `taken` may be low. */
  readonly unread: readonly string[];
  readonly claims: readonly Claim[];
  readonly turns: readonly Turn[];
  /** The waiting braid the next free place goes to; null when none waits. */
  readonly next: TakenPlace | null;
  /** When every place was taken, over the last 24 hours. */
  readonly full: readonly Span[];
  /** What was read of each window. */
  readonly windows: Readonly<Record<string, Measure>>;
  readonly asked: Asked | null;
  /** The last reason to change nothing that the log tells, so it is told once. */
  readonly noted: Verdict | null;
}

export const NEW_PROVIDER: ProviderState = { places: null, change: null, taken: [], quiet: [], takenAt: null, unread: [], claims: [], turns: [], next: null, full: [], windows: {}, asked: null, noted: null };

export interface PaceFile {
  readonly version: number;
  readonly mode: PaceMode;
  readonly settings: PaceSettings;
  readonly providers: Readonly<Record<string, ProviderState>>;
}

export const NEW_PACE: PaceFile = { version: PACE_VERSION, mode: "shadow", settings: DEFAULT_SETTINGS, providers: {} };

export class PaceFileError extends Error {}

export const paceFile = (home: string = braidHome()): string => join(home, "pace.json");

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
/** An ISO time; null for anything else. */
const time = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
const verdict = (v: unknown): Verdict | null => VERDICTS.find((x) => x === v) ?? null;

function settingsOf(raw: unknown): PaceSettings {
  const o = obj(raw) ?? {};
  const within = (key: keyof typeof SETTING_BOUNDS, v: unknown, whole = false): number =>
    finite(v) && v >= SETTING_BOUNDS[key][0] && v <= SETTING_BOUNDS[key][1] && (!whole || Number.isInteger(v)) ? v : DEFAULT_SETTINGS[key];
  const min = within("min", o.min, true);
  return {
    aim: within("aim", o.aimUsed),
    room: within("room", o.room),
    hours: within("hours", o.hours),
    min,
    max: Math.max(min, within("max", o.max, true)),
    staleMs: finite(o.staleMs) && o.staleMs >= 60_000 ? o.staleMs : DEFAULT_SETTINGS.staleMs,
    refresh: o.refresh !== false,
    goesBack: GOES_BACK.find((r) => r === o.goesBack) ?? "started",
  };
}

/** A window's readings; null when they aren't runs in order (they are then read anew). */
function measureOf(raw: unknown): Measure | null {
  const o = obj(raw);
  const runs = list(o?.runs) as Run[];
  const good = runs.length > 0 && runs.every((r, i) => Array.isArray(r) && r.length === 3 && r.every(finite) && r[1] <= r[2] && (i === 0 || (r[0] > (runs[i - 1] as Run)[0] && r[1] >= (runs[i - 1] as Run)[2])));
  return o === null || !good ? null : { resetsAt: finite(o.resetsAt) ? o.resetsAt : null, runs };
}

function askedOf(raw: unknown): Asked | null {
  const o = obj(raw);
  const at = time(o?.at);
  return o === null || at === null ? null : { at, by: o.by === "user" ? "user" : "board", done: time(o.done), why: ASK_FAILURES.find((f) => f === o.why) ?? null };
}

function changeOf(raw: unknown): PlacesChange | null {
  const o = obj(raw);
  const at = time(o?.at);
  return o === null || at === null || !finite(o.to) ? null : { at, from: finite(o.from) ? o.from : null, to: o.to, why: verdict(o.why) ?? "start" };
}

function placeOf(raw: unknown): TakenPlace | null {
  const o = obj(raw);
  if (o === null || typeof o.project !== "string" || typeof o.id !== "string") {
    return null;
  }
  const since = time(o.since);
  return { project: o.project, id: o.id, ...(o.unchecked === true ? { unchecked: true as const } : {}), ...(o.back === true ? { back: true as const } : {}), ...(o.goesBack === true ? { goesBack: true as const } : {}), ...(since === null ? {} : { since }), ...(isWhy(o.why) ? { why: o.why } : {}) };
}

function turnOf(raw: unknown): Turn[] {
  const o = obj(raw);
  const at = time(o?.at);
  const state = (["new", "told", "taken"] as const).find((s) => s === o?.state);
  return o === null || at === null || state === undefined || typeof o.project !== "string" || typeof o.programme !== "string" || typeof o.braid !== "string"
    ? []
    : [{ project: o.project, programme: o.programme, braid: o.braid, started: o.started === true, state, at }];
}

function providerOf(raw: unknown): ProviderState {
  const o = obj(raw) ?? {};
  return {
    places: finite(o.places) && Number.isInteger(o.places) && o.places >= 1 ? o.places : null,
    change: changeOf(o.change),
    taken: list(o.taken).flatMap((t) => placeOf(t) ?? []),
    quiet: list(o.quiet).flatMap((t) => placeOf(t) ?? []),
    takenAt: time(o.takenAt),
    unread: list(o.unread).filter((p) => typeof p === "string"),
    claims: list(o.claims).flatMap((c) => {
      const place = placeOf(c);
      const at = time(obj(c)?.at);
      return place === null || at === null ? [] : [{ ...place, at }];
    }),
    turns: list(o.turns).flatMap(turnOf),
    next: placeOf(o.next),
    full: (list(o.full) as Span[]).filter((s) => Array.isArray(s) && s.length === 2 && s.every(finite) && s[0] <= s[1]),
    windows: Object.fromEntries(
      Object.entries(obj(o.windows) ?? {}).flatMap(([id, m]) => {
        const x = measureOf(m);
        return x === null ? [] : [[id, x] as const];
      }),
    ),
    asked: askedOf(o.asked),
    noted: verdict(o.noted),
  };
}

/** The file's own names: the aim is `aimUsed` there. */
const stored = (pace: PaceFile): Json => {
  const { aim, ...settings } = pace.settings;
  return { ...pace, settings: { aimUsed: aim, ...settings } };
};

/** The state; `NEW_PACE` when the file is missing. Throws `PaceFileError` when it can't be read. */
export function readPace(home: string = braidHome()): PaceFile {
  const file = paceFile(home);
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return NEW_PACE;
    }
    throw new PaceFileError(`${file} can't be read (${error instanceof Error ? error.message : String(error)})`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new PaceFileError(`${file} is not valid JSON; fix or remove it by hand`);
  }
  const o = obj(parsed);
  if (o === null) {
    throw new PaceFileError(`${file} is not a JSON object; fix or remove it by hand`);
  }
  if (o.version !== PACE_VERSION) {
    throw new PaceFileError(`${file} has version ${JSON.stringify(o.version) ?? "none"}; this braid reads version ${PACE_VERSION} (update braid, or fix the file by hand)`);
  }
  const mode = PACE_MODES.includes(o.mode as PaceMode) ? (o.mode as PaceMode) : "shadow";
  const providers: Record<string, ProviderState> = {};
  for (const [id, p] of Object.entries(obj(o.providers) ?? {})) {
    providers[id] = providerOf(p);
  }
  return { version: PACE_VERSION, mode, settings: settingsOf(o.settings), providers };
}

/** The mode without throwing: `shadow` when the file is missing, null when it can't be read. */
export function paceMode(home: string = braidHome()): PaceMode | null {
  try {
    return readPace(home).mode;
  } catch {
    return null;
  }
}

/**
 * A locked read-modify-write: `change` gets the state as it is now and returns the new one (or null to leave the file alone) and
 * a result. A file that can't be read throws before `change` runs, so it is never rewritten.
 */
export function updatePace<T>(change: (pace: PaceFile) => { pace: PaceFile | null; result: T }, home: string = braidHome()): T {
  const file = paceFile(home);
  return locked(
    file,
    () => {
      const { pace, result } = change(readPace(home));
      if (pace !== null) {
        const tmp = `${file}.${process.pid}.tmp`;
        writeFileSync(tmp, `${JSON.stringify(stored(pace), null, 2)}\n`);
        renameRetry(tmp, file);
      }
      return result;
    },
    "the pace state",
    (dir) => mkdirSync(dir, { recursive: true }),
  );
}

export const providerState = (pace: PaceFile, id: string): ProviderState => pace.providers[id] ?? NEW_PROVIDER;
