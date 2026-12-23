// The pace's per-machine state (0135, decisions 7 and 15): `~/.braid/pace.json`. The mode (`off`, `shadow`, `on`; `shadow` by
// default), the settings, and per provider account the slots, the last move, the in-use count with its time, the windows' last
// marks and the reservations. Written like the other per-machine files: under a lock next to it, re-read, a temporary file
// renamed over it. A file braid can't read (corrupt, a newer version) is reported and never rewritten.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { locked, renameRetry } from "../braids/state.js";
import { braidHome } from "../notify/config.js";
import { DEFAULT_CONTROLLER, NEW_SLOTS, type ControllerSettings, type SlotState, type WindowMark } from "./controller.js";
import { DEFAULT_BANDS, type Bands } from "./window.js";

export const PACE_VERSION = 1;

export type PaceMode = "off" | "shadow" | "on";
export const PACE_MODES: readonly PaceMode[] = ["off", "shadow", "on"];

export interface PaceSettings extends ControllerSettings {
  /** Points of percent used the pace aims below the threshold (S1). */
  readonly aim: number;
  /** A reading older than this (ms) gives no pace (S2); the pause keeps its own 10 minutes. */
  readonly staleMs: number;
  /** A reservation not seen working by then (ms) ends. */
  readonly reservationMs: number;
}

export const DEFAULT_SETTINGS: PaceSettings = { ...DEFAULT_CONTROLLER, aim: 5, staleMs: 60 * 60_000, reservationMs: 20 * 60_000 };

/** A slot granted to a launch, until its thread is seen working (decision 5, S6). */
export interface Reservation {
  /** The item (`0135/A`). */
  readonly item: string;
  readonly role: "worker" | "reviewer";
  /** The thread that asked (`--thread`); null when none was given. */
  readonly thread: string | null;
  /** When it was granted (ISO). */
  readonly at: string;
  /** The child thread `braid launch --child` recorded; null until then. */
  readonly child: string | null;
  /** When the child was recorded (ISO); null until then. */
  readonly childAt: string | null;
}

export interface ProviderState extends SlotState {
  /** Workers and reviewers working at the last tick; null when unknown. */
  readonly inUse: number | null;
  /** When the board counted them (ISO); null when never. */
  readonly inUseAt: string | null;
  /** The last gap and band, for `braid pace` and the log. */
  readonly gap: number | null;
  readonly band: string | null;
  readonly window: string | null;
  /** Each window's last used share and reset, to see a reading drop (S4). */
  readonly marks: Readonly<Record<string, WindowMark>>;
  readonly reservations: readonly Reservation[];
  /** When the slots last restarted after a limit pause (ISO), for the board's "resumed"; null when never. */
  readonly resumedAt: string | null;
}

export const NEW_PROVIDER: ProviderState = { ...NEW_SLOTS, inUse: null, inUseAt: null, gap: null, band: null, window: null, marks: {}, reservations: [], resumedAt: null };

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
const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

function settingsOf(raw: unknown): PaceSettings {
  const o = obj(raw) ?? {};
  const b = obj(o.bands) ?? {};
  const bands: Bands = { under: num(b.under, DEFAULT_BANDS.under), over: num(b.over, DEFAULT_BANDS.over), considerablyOver: num(b.considerablyOver, DEFAULT_BANDS.considerablyOver), wildlyUnder: num(b.wildlyUnder, DEFAULT_BANDS.wildlyUnder) };
  return {
    bands,
    periodMs: num(o.periodMs, DEFAULT_SETTINGS.periodMs),
    floor: o.floor === 0 ? 0 : 1,
    aim: num(o.aim, DEFAULT_SETTINGS.aim),
    staleMs: num(o.staleMs, DEFAULT_SETTINGS.staleMs),
    reservationMs: num(o.reservationMs, DEFAULT_SETTINGS.reservationMs),
  };
}

function reservationOf(raw: unknown): Reservation | null {
  const o = obj(raw);
  if (o === null || typeof o.item !== "string" || (o.role !== "worker" && o.role !== "reviewer") || typeof o.at !== "string") {
    return null;
  }
  return { item: o.item, role: o.role, thread: strOrNull(o.thread), at: o.at, child: strOrNull(o.child), childAt: strOrNull(o.childAt) };
}

function providerOf(raw: unknown): ProviderState {
  const o = obj(raw) ?? {};
  const marks: Record<string, WindowMark> = {};
  for (const [id, m] of Object.entries(obj(o.marks) ?? {})) {
    const mo = obj(m);
    if (mo !== null && typeof mo.used === "number") {
      marks[id] = { used: mo.used, resetsAt: strOrNull(mo.resetsAt) };
    }
  }
  return {
    slots: numOrNull(o.slots),
    lastMove: numOrNull(o.lastMove),
    lastReading: numOrNull(o.lastReading),
    paused: o.paused === true,
    inUse: numOrNull(o.inUse),
    inUseAt: strOrNull(o.inUseAt),
    gap: numOrNull(o.gap),
    band: strOrNull(o.band),
    window: strOrNull(o.window),
    marks,
    resumedAt: strOrNull(o.resumedAt),
    reservations: (Array.isArray(o.reservations) ? o.reservations : []).flatMap((r) => {
      const x = reservationOf(r);
      return x === null ? [] : [x];
    }),
  };
}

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
        writeFileSync(tmp, `${JSON.stringify(pace, null, 2)}\n`);
        renameRetry(tmp, file);
      }
      return result;
    },
    "the pace state",
    (dir) => mkdirSync(dir, { recursive: true }),
  );
}

export const providerState = (pace: PaceFile, id: string): ProviderState => pace.providers[id] ?? NEW_PROVIDER;
