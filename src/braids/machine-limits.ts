// The machine-wide thresholds (0135, the user's point 1, 2026-12-22): one `session` and one `weekly` threshold per machine, in
// `~/.braid/limits.json`, read by every project's `braid limits`, board pause and pace. `BRAID.md`'s `limits:` `session` and
// `weekly` only seed it once: with no file, every reader computes the seed (the lowest among the projects of
// `~/.braid/projects.json`, or the current project when the list is empty; 10% left where none sets one) and the acting board's
// pace tick or `braid limits set` writes it, under the lock, re-reading first. A file braid can't read is reported, never
// rewritten; the thresholds then fall back to the defaults. The other `limits:` keys stay per project. While a listed project
// can't be read the seed comes from the others and is never saved: a guess saved would stand for good.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { braidHome } from "../notify/config.js";
import { readProjects } from "../projects/list.js";
import { DEFAULT_LIMITS, LimitsError, readLimits, type Limits } from "./limits.js";
import { leftOf, thresholdText } from "./percent.js";
import { locked, renameRetry } from "./state.js";

export const MACHINE_LIMITS_VERSION = 1;

export type ThresholdKey = "session" | "weekly";

/** Where a machine value came from: the file, a seed not yet written (from a project or the default), or the default after an unreadable file. */
export type ThresholdSource = { readonly kind: "file"; readonly from: string | null } | { readonly kind: "seed"; readonly from: string | null } | { readonly kind: "default"; readonly from: null };

export interface MachineLimits {
  /** The percent left at which agents hold. */
  readonly sessionLeft: number;
  readonly weeklyLeft: number;
  readonly source: { readonly session: ThresholdSource; readonly weekly: ThresholdSource };
  /** Why the file couldn't be read (then the values are the defaults); null when it read or is absent. */
  readonly error: string | null;
  /** The projects that stop the seed from being saved; always empty with a file. */
  readonly unreadable: readonly Unreadable[];
}

/** A project whose thresholds can't be read: `listed` is false for the current project standing in for an empty list. */
export interface Unreadable {
  readonly name: string;
  readonly why: string;
  readonly listed: boolean;
  /** True for `projects.json` itself: which projects there are is unknown. */
  readonly list?: true;
}

interface Stored {
  readonly version: number;
  readonly sessionLeft: number;
  readonly weeklyLeft: number;
  /** The project each value was seeded from, or `set` / null. */
  readonly from: { readonly session: string | null; readonly weekly: string | null };
  readonly at: string;
}

export class MachineLimitsError extends Error {}

export const machineLimitsFile = (home: string = braidHome()): string => join(home, "limits.json");

const isLeft = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 99;

/** The stored file; null when absent. Throws `MachineLimitsError` for a file braid can't read (corrupt, a newer version, a bad value). */
export function readStored(home: string = braidHome()): Stored | null {
  const file = machineLimitsFile(home);
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw new MachineLimitsError(`${file} can't be read (${error instanceof Error ? error.message : String(error)})`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new MachineLimitsError(`${file} is not valid JSON; fix or remove it by hand`);
  }
  const o = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  if (o === null) {
    throw new MachineLimitsError(`${file} is not a JSON object; fix or remove it by hand`);
  }
  if (o.version !== MACHINE_LIMITS_VERSION) {
    throw new MachineLimitsError(`${file} has version ${JSON.stringify(o.version) ?? "none"}; this braid reads version ${MACHINE_LIMITS_VERSION} (update braid, or fix the file by hand)`);
  }
  if (!isLeft(o.sessionLeft) || !isLeft(o.weeklyLeft)) {
    throw new MachineLimitsError(`${file}: sessionLeft and weeklyLeft must be percents left from 0 to 99; fix or remove it by hand`);
  }
  const from = typeof o.from === "object" && o.from !== null ? (o.from as Record<string, unknown>) : {};
  const name = (v: unknown): string | null => (typeof v === "string" ? v : null);
  return { version: MACHINE_LIMITS_VERSION, sessionLeft: o.sessionLeft, weeklyLeft: o.weeklyLeft, from: { session: name(from.session), weekly: name(from.weekly) }, at: typeof o.at === "string" ? o.at : "" };
}

/** One project's own thresholds as its `BRAID.md` gives them (either form), or null where it sets none or can't be read. */
export interface ProjectThresholds {
  readonly name: string;
  readonly root: string;
  readonly sessionLeft: number | null;
  readonly weeklyLeft: number | null;
  /** Why `BRAID.md` can't be read (then both values are null); null when it reads, setting a key or not. */
  readonly unreadable: string | null;
  readonly listed: boolean;
}

/** Whether the front matter's top-level `limits:` block names the key. */
function limitsGive(front: string, key: ThresholdKey): boolean {
  const lines = front.split(/\r?\n/);
  const start = lines.findIndex((l) => /^limits:/.test(l));
  if (start === -1) {
    return false;
  }
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) {
      return false;
    }
    if (new RegExp(`^[ \\t]+${key}:`).test(line)) {
      return true;
    }
  }
  return false;
}

/** Whether `BRAID.md` names the key at all (a default isn't a setting). */
function setsKey(root: string, key: ThresholdKey): boolean {
  try {
    const text = readFileSync(join(root, "BRAID.md"), "utf8");
    const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
    return limitsGive(front, key);
  } catch {
    return false;
  }
}

/** Why a project's thresholds can't be read, or null. A merge conflict or an unclosed front matter would cut `limits:` short with no error. */
function unreadableWhy(root: string): string | null {
  let text: string;
  try {
    text = readFileSync(join(root, "BRAID.md"), "utf8").replace(/^\uFEFF/, "");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return existsSync(root) ? "it has no BRAID.md" : "its folder is missing";
    }
    return `its BRAID.md can't be opened (${code ?? "unknown error"})`;
  }
  const front = /^---\r?\n[\s\S]*?\r?\n---/.exec(text)?.[0];
  if (/^(?:<{7}|={7}|>{7})/m.test(front ?? text)) {
    return "its BRAID.md has merge conflict markers";
  }
  return front === undefined ? "its BRAID.md has no front matter that closes" : misplacedKeys(front);
}

/**
 * A threshold line `limits:` doesn't take in (a lost indent or `limits:` line, an indented or misspelt `limits:`), or an emptied
 * `limits:` block: both read as "sets nothing" with no error.
 */
function misplacedKeys(front: string): string | null {
  const lines = front.split(/\r?\n/);
  const lost = (["session", "weekly"] as const).some((key) => lines.some((l) => new RegExp(`^[ \\t]*${key}:`).test(l)) && !limitsGive(front, key));
  if (lost) {
    return "its BRAID.md has a session: or weekly: line that limits: doesn't take in";
  }
  const start = lines.findIndex((l) => /^limits:/.test(l));
  if (start === -1) {
    return null;
  }
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) {
      break;
    }
    if (/^\s+[^#\s]/.test(line)) {
      return null;
    }
  }
  return "its BRAID.md's limits: has no key under it";
}

function thresholdsOf(name: string, root: string, listed: boolean): ProjectThresholds {
  let why = unreadableWhy(root);
  let limits: Limits | null = null;
  if (why === null) {
    try {
      limits = readLimits(root);
    } catch (error) {
      // Nothing of another project may throw from here: it would stop every project's pause.
      why = error instanceof LimitsError ? error.message : `its BRAID.md can't be read (${(error as NodeJS.ErrnoException).code ?? "unknown error"})`;
    }
  }
  return {
    name,
    root,
    listed,
    unreadable: why,
    sessionLeft: limits !== null && setsKey(root, "session") ? limits.sessionLeft : null,
    weeklyLeft: limits !== null && setsKey(root, "weekly") ? limits.weeklyLeft : null,
  };
}

/** The projects the seed and the notes read: `~/.braid/projects.json`'s, or the current project when the list is empty or unreadable (then nothing is saved). */
export function machineProjects(home: string = braidHome(), current: string | null = null): ProjectThresholds[] {
  return projectsOf(home, current).projects;
}

/** The projects, and why `projects.json` couldn't be read (null when it read or is absent). */
function projectsOf(home: string, current: string | null): { projects: ProjectThresholds[]; listError: string | null } {
  let list: { name: string; path: string }[] = [];
  let listError: string | null = null;
  try {
    list = readProjects(home);
  } catch (error) {
    listError = error instanceof Error ? error.message : String(error);
  }
  const listed = list.length > 0;
  if (!listed && current !== null) {
    list = [{ name: "this project", path: current }];
  }
  return { projects: list.map((p) => thresholdsOf(p.name, p.path, listed)), listError };
}

/** The seed: the lowest value of each key among the projects that set it (fewest percent left: the latest hold), with the project it came from; the default only when none sets it. */
export function seedOf(projects: readonly ProjectThresholds[]): { sessionLeft: number; weeklyLeft: number; from: { session: string | null; weekly: string | null } } {
  const lowest = (key: "sessionLeft" | "weeklyLeft"): { value: number; from: string | null } => {
    let best: { value: number; from: string | null } = { value: DEFAULT_LIMITS[key], from: null };
    let any = false;
    for (const p of projects) {
      const v = p[key];
      if (v !== null && (!any || v < best.value)) {
        best = { value: v, from: p.name };
        any = true;
      }
    }
    return best;
  };
  const s = lowest("sessionLeft");
  const w = lowest("weeklyLeft");
  return { sessionLeft: s.value, weeklyLeft: w.value, from: { session: s.from, weekly: w.from } };
}

/** The machine's thresholds now: the file's, else the seed computed in memory; the defaults after an unreadable file. Never writes. */
export function readMachineLimits(home: string = braidHome(), current: string | null = null): MachineLimits {
  try {
    const stored = readStored(home);
    if (stored !== null) {
      return { sessionLeft: stored.sessionLeft, weeklyLeft: stored.weeklyLeft, source: { session: { kind: "file", from: stored.from.session }, weekly: { kind: "file", from: stored.from.weekly } }, error: null, unreadable: [] };
    }
  } catch (error) {
    if (!(error instanceof MachineLimitsError)) {
      throw error;
    }
    const d: ThresholdSource = { kind: "default", from: null };
    return { sessionLeft: DEFAULT_LIMITS.sessionLeft, weeklyLeft: DEFAULT_LIMITS.weeklyLeft, source: { session: d, weekly: d }, error: error.message, unreadable: [] };
  }
  const { projects, listError } = projectsOf(home, current);
  const seed = seedOf(projects);
  const unreadable: Unreadable[] = [
    ...(listError === null ? [] : [{ name: "projects.json", why: listError, listed: false, list: true as const }]),
    ...projects.flatMap((p) => (p.unreadable === null ? [] : [{ name: p.name, why: p.unreadable, listed: p.listed }])),
  ];
  return { sessionLeft: seed.sessionLeft, weeklyLeft: seed.weeklyLeft, source: { session: { kind: "seed", from: seed.from.session }, weekly: { kind: "seed", from: seed.from.weekly } }, error: null, unreadable };
}

/** A project's `limits` with the machine's thresholds laid over its own: what every threshold reader uses. */
export function withMachine(limits: Limits, machine: Pick<MachineLimits, "sessionLeft" | "weeklyLeft">): Limits {
  return { ...limits, sessionLeft: machine.sessionLeft, weeklyLeft: machine.weeklyLeft, session: leftOf(machine.sessionLeft), weekly: leftOf(machine.weeklyLeft), oldForm: [] };
}

/** `readLimits(root)` with the machine thresholds (src/braids/limits.ts stays the plain `BRAID.md` parse). Throws `LimitsError` as it does. */
export function limitsHere(root: string, home: string = braidHome()): Limits {
  return withMachine(readLimits(root), readMachineLimits(home, root));
}

function write(home: string, stored: Stored): void {
  const file = machineLimitsFile(home);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(stored, null, 2)}\n`);
  renameRetry(tmp, file);
}

function underLock<T>(home: string, fn: () => T): T {
  return locked(machineLimitsFile(home), fn, "the machine limits", (dir) => mkdirSync(dir, { recursive: true }));
}

/**
 * Writes the seed when there is no file yet, under the lock, re-reading first: of two callers at once, one writes and both
 * return the same values. An unreadable file is left alone, and nothing is written while a project can't be read. Returns the values in force.
 */
export function ensureMachineLimits(home: string = braidHome(), current: string | null = null, now: Date = new Date()): MachineLimits {
  return underLock(home, () => {
    const read = readMachineLimits(home, current);
    if (read.error !== null || read.source.session.kind === "file" || read.unreadable.length > 0) {
      return read;
    }
    write(home, { version: MACHINE_LIMITS_VERSION, sessionLeft: read.sessionLeft, weeklyLeft: read.weeklyLeft, from: { session: read.source.session.from, weekly: read.source.weekly.from }, at: now.toISOString() });
    return { ...read, source: { session: { kind: "file", from: read.source.session.from }, weekly: { kind: "file", from: read.source.weekly.from } } };
  });
}

/** `braid limits set`: writes one key (the other kept, or seeded). Refuses an unreadable file, and with no file an unreadable project (the other key would be a guess). */
export function setMachineLimit(key: ThresholdKey, left: number, home: string = braidHome(), current: string | null = null, now: Date = new Date()): MachineLimits {
  return underLock(home, () => {
    const read = readMachineLimits(home, current);
    if (read.error !== null) {
      throw new MachineLimitsError(`${read.error}; nothing was written`);
    }
    if (read.unreadable.length > 0) {
      const which = read.unreadable.map((u) => `${u.name} (${u.why})`).join(", ");
      const ways = read.unreadable.map((u) => (u.list ? "repair or remove projects.json" : u.listed ? `repair it, or \`braid projects remove ${u.name}\`` : "repair its BRAID.md")).join("; ");
      throw new MachineLimitsError(`the thresholds of ${which} can't be read, so the other threshold would be saved as a guess; nothing was written: ${ways}`);
    }
    const next = { sessionLeft: key === "session" ? left : read.sessionLeft, weeklyLeft: key === "weekly" ? left : read.weeklyLeft };
    const from = { session: key === "session" ? "set" : read.source.session.from, weekly: key === "weekly" ? "set" : read.source.weekly.from };
    write(home, { version: MACHINE_LIMITS_VERSION, ...next, from, at: now.toISOString() });
    return { ...next, source: { session: { kind: "file", from: from.session }, weekly: { kind: "file", from: from.weekly } }, error: null, unreadable: [] };
  });
}

/** Parses `3% left` (or `3 left`) for `braid limits set`. */
export function parseLeft(text: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*%?\s*left\s*$/.exec(text);
  const v = m === null ? Number.NaN : Number(m[1]);
  return Number.isFinite(v) && v >= 0 && v <= 99 ? v : null;
}

/** Where a value came from, for people. */
export function sourceText(s: ThresholdSource, blocked = false): string {
  if (s.kind === "default") {
    return "the default (limits.json unreadable)";
  }
  const what = s.from === null ? "the default" : s.from === "set" ? "braid limits set" : `seeded from ${s.from}`;
  return s.kind === "file" ? `${what}, in limits.json` : `${what}; not yet written, ${blocked ? "not saved while a project can't be read" : "the acting board writes it"}`;
}

/** Said by `braid limits` and the board's standard error for each project in the way of the save. */
export function unreadableNote(u: Unreadable): string {
  const what = u.list ? "the project list" : `${u.name}'s thresholds`;
  return `note: ${what} can't be read (${u.why}): the machine's session and weekly thresholds are not saved until then${u.listed ? `; if the project is gone, \`braid projects remove ${u.name}\`` : ""}`;
}

/** One note per project whose own key differs from the machine value: it is ignored. */
export function differNotes(machine: MachineLimits, projects: readonly ProjectThresholds[]): string[] {
  const out: string[] = [];
  for (const p of projects) {
    for (const key of ["session", "weekly"] as const) {
      const own = p[`${key}Left`];
      const mine = machine[`${key}Left`];
      if (own !== null && own !== mine) {
        out.push(`note: ${p.name}'s BRAID.md limits.${key} (${thresholdText(own)}% left) is ignored: the machine's ${key} threshold is ${thresholdText(mine)}% left (braid limits set ${key} "<n>% left" changes it)`);
      }
    }
  }
  return out;
}
