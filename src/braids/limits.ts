// Provider usage limits: read T3's provider caches (`<T3CODE_HOME>/caches/<instanceId>.json`), apply the reading rules
// and say per provider whether an agent may be launched. Read-only: nothing is written and no service is called.
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { leftOf, percent, thresholdText } from "./percent.js";

export type Verdict = "ok" | "pause" | "unknown";

/** Thresholds and times (minutes) from BRAID.md's `limits:` key. */
export interface Limits {
  /** The percent **left** at which agents hold. */
  readonly sessionLeft: number;
  readonly weeklyLeft: number;
  /** The same thresholds as percent used (100 minus the left value), as `--json` has always given them. */
  readonly session: number;
  readonly weekly: number;
  readonly buffer: number;
  readonly stale: number;
  /** The keys BRAID.md gives in the old form, a bare number of percent used. */
  readonly oldForm: readonly ("session" | "weekly")[];
  /** Minutes between two agents' resumes when a window reopens (the board's timer; 0108). */
  readonly resumeGap: number;
  /** `thread-items`: the T3 item count past which the board marks a coordinator or PM thread and asks for its hand-off (src/board/valve.ts). */
  readonly threadItems: number;
  /** `handoff-context`: the context size (tokens) at which an idle coordinator or PM thread with a warm prompt cache is asked for its hand-off. */
  readonly handoffContext: number;
  /** `handoff-idle`: minutes idle before that ask, below the prompt cache's 60-minute life. */
  readonly handoffIdle: number;
  /** `border-reset-context`: the context size (tokens) above which a coordinator resets its context at a strand or wave border (the hand-off reference). */
  readonly borderResetContext: number;
}

export const DEFAULT_LIMITS: Limits = { sessionLeft: 10, weeklyLeft: 10, session: 90, weekly: 90, buffer: 5, stale: 10, resumeGap: 3, threadItems: 3000, handoffContext: 300_000, handoffIdle: 45, borderResetContext: 140_000, oldForm: [] };

/** The one line `braid limits` prints for the old form; null when BRAID.md uses none. */
export function oldFormNote(limits: Limits): string | null {
  if (limits.oldForm.length === 0) {
    return null;
  }
  const write = limits.oldForm.map((k) => `${k}: ${thresholdText(limits[`${k}Left`])}% left`).join(" and ");
  return `note: BRAID.md limits uses the old form (percent used), read as percent left; write instead: ${write}`;
}

/** Models billed under Cursor's "Cursor Models" (auto) pool; every other Cursor model is billed under "Other Models" (API). */
const CURSOR_POOL = /grok|composer|auto/;

/**
 * Windows that count only for some models, by window id: `only` (a model counts when its slug matches) or `except` (it counts when the slug does not).
 * A new model joins a pool by one pattern here. Every window not listed applies to all models of the instance.
 */
export const SCOPED_WINDOWS: Readonly<Record<string, { readonly only?: RegExp; readonly except?: RegExp }>> = {
  seven_day_fable: { only: /fable/ },
  autoPercentUsed: { only: CURSOR_POOL },
  apiPercentUsed: { except: CURSOR_POOL },
};

/** What the reason of an unmeasurable provider (T3 reports it unsupported, as for cursor) starts with; the board shows it as "not measured". */
export const NOT_MEASURED = "T3 cannot measure this provider";

/** How long a provider's reading must have been unusable before the board calls it blind (0074/E); a short T3 restart stays quiet. */
export const BLIND_MINUTES = 30;

export class LimitsError extends Error {
  override name = "LimitsError";
}

/** One `models` line: `Claude_Everix / claude-opus-5-5 / effort=medium`, with the role it was found under (`worker.story`). */
export interface ModelLine {
  readonly role: string;
  readonly instanceId: string;
  readonly model: string | null;
  /** The settings after the model (`effort=high, fastMode=false`), `true` and `false` as booleans; `{}` when none. */
  readonly options: Readonly<Record<string, string | boolean>>;
}

function frontMatter(root: string): string {
  const file = join(root, "BRAID.md");
  if (!existsSync(file)) {
    return "";
  }
  return /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8").replace(/^﻿/, ""))?.[1] ?? "";
}

/** The indented lines under a top-level `key:` of the front matter. */
function block(front: string, key: string): { inline: string; lines: string[] } | null {
  const lines = front.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^${key}:`).test(l));
  if (start === -1) {
    return null;
  }
  const inline = (/^[^:]*:[ \t]*(.*?)[ \t]*$/.exec(lines[start] ?? "")?.[1] ?? "").replace(/[ \t]+#.*$/, "");
  const rest: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) {
      break;
    }
    rest.push(line);
  }
  return { inline, lines: rest };
}

const unquote = (v: string) => v.replace(/^(["'])(.*)\1$/, "$2");

interface Rule {
  readonly field: keyof Limits;
  readonly min: number;
  readonly max: number;
  readonly whole?: boolean;
  readonly what: string;
}

/** The `limits:` keys as BRAID.md spells them, and their ranges. */
const RULES: Readonly<Record<string, Rule>> = {
  session: { field: "session", min: 1, max: 100, what: "the percent left at which agents hold, `0% left` to `99% left` (or, in the old form, percent used from 1 to 100)" },
  weekly: { field: "weekly", min: 1, max: 100, what: "the percent left at which agents hold, `0% left` to `99% left` (or, in the old form, percent used from 1 to 100)" },
  buffer: { field: "buffer", min: 0, max: Infinity, what: "minutes, 0 or more" },
  stale: { field: "stale", min: 1, max: Infinity, what: "minutes, 1 or more" },
  resumeGap: { field: "resumeGap", min: 0, max: Infinity, what: "minutes, 0 or more" },
  "thread-items": { field: "threadItems", min: 100, max: Infinity, whole: true, what: "a whole number of T3 items, 100 or more" },
  "handoff-context": { field: "handoffContext", min: 1000, max: Infinity, whole: true, what: "a whole number of tokens, 1000 or more" },
  // Below the prompt cache's 60-minute life: the ask must land while the cache is warm.
  "handoff-idle": { field: "handoffIdle", min: 1, max: 59, what: "minutes from 1 to 59" },
  "border-reset-context": { field: "borderResetContext", min: 1000, max: Infinity, whole: true, what: "a whole number of tokens, 1000 or more" },
};
const KEYS = Object.keys(RULES).join(", ");

/** The `limits:` key of BRAID.md; absent or partial keys use the defaults, an invalid value is an error naming the key. */
export function readLimits(root: string): Limits {
  const found = block(frontMatter(root), "limits");
  const result = { ...DEFAULT_LIMITS, oldForm: [] as ("session" | "weekly")[] };
  if (found === null) {
    return result;
  }
  if (found.inline !== "") {
    throw new LimitsError(`BRAID.md: limits must be a nested key with ${KEYS}; got: ${found.inline}`);
  }
  const mutable: Record<string, number | readonly string[]> = result;
  for (const line of found.lines) {
    if (line.trim() === "" || /^\s*#/.test(line)) {
      continue;
    }
    const m = /^[ \t]+([A-Za-z_][\w-]*):[ \t]*(.*?)[ \t]*$/.exec(line);
    const key = m?.[1] ?? "";
    if (!Object.hasOwn(RULES, key)) {
      throw new LimitsError(`BRAID.md: limits.${key === "" ? line.trim() : key} is not a limits key (${KEYS})`);
    }
    const raw = unquote((m?.[2] ?? "").replace(/[ \t]+#.*$/, ""));
    const rule = RULES[key] as Rule;
    // `3% left` or `3 left`: the new form of a threshold. A bare number keeps its old meaning, percent used.
    const thresholdKey = key === "session" || key === "weekly";
    const left = thresholdKey ? /^(\d+(?:\.\d+)?)[ 	]*%?[ 	]*left$/.exec(raw)?.[1] : undefined;
    const value = left !== undefined ? Number(left) : raw === "" ? Number.NaN : Number(raw);
    const [min, max] = left !== undefined ? [0, 99] : [rule.min, rule.max];
    if (!Number.isFinite(value) || value < min || value > max || (left === undefined && rule.whole === true && !Number.isInteger(value))) {
      throw new LimitsError(`BRAID.md: limits.${key} must be ${rule.what}; got: ${raw === "" ? "nothing" : raw}`);
    }
    if (thresholdKey) {
      const name = key as "session" | "weekly";
      result[name] = left !== undefined ? leftOf(value) : value;
      result[`${name}Left`] = left !== undefined ? value : leftOf(value);
      result.oldForm = [...result.oldForm.filter((k) => k !== name), ...(left !== undefined ? [] : [name])];
      continue;
    }
    mutable[rule.field] = value;
  }
  return result;
}

export function parseModelLine(role: string, value: string): ModelLine | null {
  // In the spaced form (`p / m / k=v`) a model id may hold a `/` (`vendor/model`); the compact form splits at every `/`.
  const text = unquote(value.trim());
  const parts = text.split(/^[^/]*(\s\/|\/\s)/.test(text) ? /\s+\/\s*|\/\s+/ : "/").map((p) => p.trim());
  // The spaced form may still join a model and its options without spaces (`p / m/k=v`): split at the `/` before a `k=`.
  const joined = /^(.*?)\/(\s*[A-Za-z_][\w-]*\s*=.*)$/.exec(parts[1] ?? "");
  if (joined !== null) {
    parts.splice(1, 1, joined[1] ?? "", joined[2] ?? "");
  }
  const instanceId = parts[0] ?? "";
  if (!/^[A-Za-z0-9_.-]+$/.test(instanceId)) {
    return null;
  }
  // A line without options carries `; skill …` or a `(note)` right after the model.
  const model = (parts[1] ?? "").replace(/[\s;(].*$/, "");
  const options: Record<string, string | boolean> = {};
  for (const item of parts.slice(2).join("/").replace(/[;(].*$/, "").split(",")) {
    const kv = /^\s*([A-Za-z_][\w-]*)\s*=\s*(\S+)\s*$/.exec(item);
    if (kv !== null) {
      options[kv[1] ?? ""] = kv[2] === "true" ? true : kv[2] === "false" ? false : (kv[2] ?? "");
    }
  }
  return { role, instanceId, model: model === "" ? null : model, options };
}

/** Every line under BRAID.md's `models:`: roles with one line (`coordinator`) and roles keyed by tier or kind (`worker.story`). */
export function readModelLines(root: string): ModelLine[] {
  const found = block(frontMatter(root), "models");
  if (found === null) {
    throw new LimitsError("BRAID.md has no models key; limits are read per provider named there");
  }
  const lines: ModelLine[] = [];
  let parent: string | null = null;
  for (const line of found.lines) {
    const m = /^([ \t]+)([A-Za-z_][\w-]*):[ \t]*(.*?)[ \t]*$/.exec(line);
    if (m === null) {
      continue;
    }
    const nested = (m[1] ?? "").length > 2 && parent !== null;
    const key = m[2] ?? "";
    const value = m[3] ?? "";
    if (!nested) {
      parent = value === "" ? key : null;
    }
    if (value === "") {
      continue;
    }
    const parsed = parseModelLine(nested ? `${parent}.${key}` : key, value);
    if (parsed !== null) {
      lines.push(parsed);
    }
  }
  return lines;
}

/**
 * The model lines of one role, resolved as the braid skill does: `models.<role>.<tier>`, then `.<kind>`, then `models.<role>`.
 * Without a tier or kind, every line of the role.
 */
export function roleLines(lines: readonly ModelLine[], role: string, tier: string | null, kind: string | null): ModelLine[] {
  const own = lines.filter((l) => l.role === role || l.role.startsWith(`${role}.`));
  if (own.length === 0) {
    throw new LimitsError(`BRAID.md models has no role ${role} (roles here: ${[...new Set(lines.map((l) => l.role.split(".")[0]))].join(", ")})`);
  }
  if (tier === null && kind === null) {
    return own;
  }
  for (const key of [tier, kind]) {
    const hit = key === null ? undefined : own.find((l) => l.role === `${role}.${key}`);
    if (hit !== undefined) {
      return [hit];
    }
  }
  const plain = own.find((l) => l.role === role);
  if (plain !== undefined) {
    return [plain];
  }
  const tried = [tier, kind].flatMap((k) => (k === null ? [] : [`models.${role}.${k}`])).join(" or ");
  const keys = own.map((l) => l.role.slice(role.length + 1)).join(", ");
  throw new LimitsError(`BRAID.md has no ${tried}, and models.${role} is a map of ${keys}; name one with --kind <kind> or --tier <tier>`);
}

interface RawWindow {
  readonly id: string;
  readonly kind: string;
  readonly label: string;
  readonly usedPercent: number;
  /** `null` when T3 shows no valid reset (it leaves it off a window at 0%). */
  readonly resetsAt: string | null;
  readonly windowDurationMins: number | null;
  readonly monthly: boolean;
}

export interface WindowReading {
  readonly id: string;
  readonly kind: "session" | "weekly";
  readonly label: string;
  /** Usage after the reading rules: 0 once `resetsAt` is past. */
  readonly usedPercent: number;
  /** The threshold as percent used. */
  readonly threshold: number;
  /** What is left of the window (100 minus `usedPercent`), and the percent left at which agents hold. */
  readonly leftPercent: number;
  readonly thresholdLeft: number;
  /** `null`: the provider shows no reset for this window. */
  readonly resetsAt: string | null;
  /** True when `resetsAt` is past, so the cached usage was replaced by 0. */
  readonly reset: boolean;
  /** The window's length in minutes as T3 gives it (`windowDurationMins`); null when it gives none. The pace reads it (0135). */
  readonly windowMins: number | null;
  /** A month's window: its thresholds are the session's, only its words differ. */
  readonly monthly?: boolean;
  /** The percent left is at or below the threshold. */
  readonly over: boolean;
}

export interface ProviderReading {
  readonly instanceId: string;
  /** The roles that use this provider, such as `coordinator` and `worker.story`. */
  readonly roles: readonly string[];
  readonly models: readonly string[];
  readonly verdict: Verdict;
  /** Why the verdict is `unknown`, or what `pause` waits for. `null` for `ok`. */
  readonly reason: string | null;
  readonly checkedAt: string | null;
  readonly windows: readonly WindowReading[];
  /** For `pause`: the window with the latest reset among those down to their threshold. */
  readonly pauseWindow: string | null;
  /** For `pause`: that window's `resetsAt` plus the buffer, as ISO UTC. */
  readonly resumeAt: string | null;
  /**
   * Set (0074/E) when the reading has been unknown, for a reason other than "T3 cannot measure it", for over `BLIND_MINUTES`: when the
   * cache was last updated (its `checkedAt`, else the file's modified time). Null otherwise; a missing cache file is never blind.
   */
  readonly blindSince: string | null;
}

export function t3Home(env: NodeJS.ProcessEnv = process.env): string {
  const home = env.T3CODE_HOME;
  return home !== undefined && home !== "" ? home : join(homedir(), ".t3");
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** A window at least this long is a month's. */
const MONTH_MINS = 28 * 24 * 60;

function parseWindows(raw: unknown): RawWindow[] | null {
  // T3 once wrote `windows` as an object keyed "0", "1", ...; read it as the list it stands for.
  const list = Array.isArray(raw) ? raw : isRecord(raw) && Object.keys(raw).length > 0 && Object.keys(raw).every((k) => /^\d+$/.test(k)) ? Object.keys(raw).sort((x, y) => Number(x) - Number(y)).map((k) => raw[k]) : null;
  if (list === null) {
    return null;
  }
  const out: RawWindow[] = [];
  for (const w of list) {
    if (!isRecord(w) || typeof w.id !== "string" || typeof w.usedPercent !== "number") {
      return null;
    }
    const resetsAt = typeof w.resetsAt === "string" && !Number.isNaN(Date.parse(w.resetsAt)) ? w.resetsAt : null;
    const mins = typeof w.windowDurationMins === "number" && w.windowDurationMins > 0 ? w.windowDurationMins : null;
    const monthly = w.kind === "monthly" || (mins !== null && mins >= MONTH_MINS);
    out.push({ monthly, id: w.id, kind: w.kind === "weekly" ? "weekly" : "session", label: typeof w.label === "string" ? w.label : w.id, usedPercent: w.usedPercent, resetsAt, windowDurationMins: mins });
  }
  return out;
}

function unknownReading(instanceId: string, roles: string[], models: string[], reason: string, checkedAt: string | null = null): ProviderReading {
  return { instanceId, roles, models, verdict: "unknown", reason, checkedAt, windows: [], pauseWindow: null, resumeAt: null, blindSince: null };
}

/** Whether a window counts for the models of a line: unscoped windows always, a scoped one by its `only` or `except` pattern. */
function appliesTo(windowId: string, models: readonly string[]): boolean {
  const scope = SCOPED_WINDOWS[windowId];
  if (scope === undefined) {
    return true;
  }
  const slugs = models.map((m) => m.toLowerCase());
  if (scope.only !== undefined) {
    const only = scope.only;
    return slugs.some((m) => only.test(m));
  }
  const except = scope.except;
  return except === undefined || slugs.some((m) => !except.test(m));
}

/** One provider's reading from its cache file (`caches` folder), for the model lines that use it. `now` is passed in so tests fix it. */
export function readProvider(caches: string, instanceId: string, lines: readonly ModelLine[], limits: Limits, now: Date): ProviderReading {
  const reading = readUsage(caches, instanceId, lines, limits, now);
  if (reading.verdict !== "unknown" || reading.reason?.startsWith(NOT_MEASURED) === true) {
    return reading;
  }
  let since = reading.checkedAt;
  if (since === null) {
    try {
      since = statSync(join(caches, `${instanceId}.json`)).mtime.toISOString();
    } catch {
      return reading; // no cache file: T3 may simply not have checked yet
    }
  }
  return now.getTime() - Date.parse(since) > BLIND_MINUTES * 60000 ? { ...reading, blindSince: since } : reading;
}

function readUsage(caches: string, instanceId: string, lines: readonly ModelLine[], limits: Limits, now: Date): ProviderReading {
  const roles = [...new Set(lines.map((l) => l.role))];
  const models = [...new Set(lines.flatMap((l) => (l.model === null ? [] : [l.model])))];
  const file = join(caches, `${instanceId}.json`);
  if (!existsSync(file)) {
    return unknownReading(instanceId, roles, models, `no cache file ${file}; T3 has not checked this provider yet`);
  }
  let usage: unknown;
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
    usage = isRecord(parsed) ? parsed.usageLimits : undefined;
  } catch {
    return unknownReading(instanceId, roles, models, `cache file ${file} is not readable JSON`);
  }
  if (!isRecord(usage)) {
    return unknownReading(instanceId, roles, models, "the cache has no usageLimits (the provider is disabled or T3 has not checked it yet)");
  }
  const checkedAt = typeof usage.checkedAt === "string" && !Number.isNaN(Date.parse(usage.checkedAt)) ? usage.checkedAt : null;
  if (isRecord(usage.unavailable)) {
    const why = typeof usage.unavailable.reason === "string" ? usage.unavailable.reason : "unavailable";
    return unknownReading(instanceId, roles, models, `${NOT_MEASURED} (${why})`, checkedAt);
  }
  if (checkedAt === null) {
    return unknownReading(instanceId, roles, models, "usageLimits has no valid checkedAt");
  }
  const ageMinutes = (now.getTime() - Date.parse(checkedAt)) / 60000;
  if (ageMinutes > limits.stale) {
    return unknownReading(instanceId, roles, models, `the cache was checked ${Math.round(ageMinutes)} min ago (stale after ${limits.stale} min)`, checkedAt);
  }
  const raw = parseWindows(usage.windows);
  if (raw === null) {
    return unknownReading(instanceId, roles, models, "usageLimits.windows is not a list of windows", checkedAt);
  }
  const durations = new Map(raw.map((w) => [w.id, w.windowDurationMins]));
  const windows: WindowReading[] = raw
    .filter((w) => appliesTo(w.id, models))
    .map((w) => {
      const reset = w.resetsAt !== null && Date.parse(w.resetsAt) <= now.getTime();
      const usedPercent = reset ? 0 : w.usedPercent;
      const kind = w.kind === "weekly" ? "weekly" : "session";
      const threshold = limits[kind];
      const leftPercent = leftOf(usedPercent);
      const thresholdLeft = limits[`${kind}Left`];
      return { id: w.id, kind, label: w.label, usedPercent, threshold, leftPercent, thresholdLeft, resetsAt: w.resetsAt === null ? null : new Date(w.resetsAt).toISOString(), reset, windowMins: w.windowDurationMins, ...(w.monthly ? { monthly: true } : {}), over: leftPercent <= thresholdLeft };
    });
  const over = windows.filter((w) => w.over);
  if (over.length === 0) {
    return { instanceId, roles, models, verdict: "ok", reason: null, checkedAt, windows, pauseWindow: null, resumeAt: null, blindSince: null };
  }
  // A window with no reset shown resumes one window length after the check, when T3 gives the length.
  const resumeMs = (w: WindowReading): number | null => {
    if (w.resetsAt !== null) {
      return Date.parse(w.resetsAt);
    }
    const mins = durations.get(w.id) ?? null;
    return mins === null ? null : Date.parse(checkedAt) + mins * 60000;
  };
  const timed = over.flatMap((w) => {
    const at = resumeMs(w);
    return at === null ? [] : [{ w, at }];
  });
  if (timed.length === 0) {
    const w = over[0] as WindowReading;
    return unknownReading(instanceId, roles, models, `${w.label} (${w.id}) has ${percent(w.leftPercent)}% left but shows no reset time`, checkedAt);
  }
  const latest = timed.reduce((a, b) => (b.at > a.at ? b : a));
  const resumeAt = new Date(latest.at + limits.buffer * 60000).toISOString();
  return {
    instanceId,
    roles,
    models,
    verdict: "pause",
    reason: `${latest.w.label} (${latest.w.id}) has ${percent(latest.w.leftPercent)}% left, holds at ${thresholdText(latest.w.thresholdLeft)}% left`,
    checkedAt,
    windows,
    pauseWindow: latest.w.id,
    resumeAt,
    blindSince: null,
  };
}

/** Group model lines by provider, in the order BRAID.md names them, and read each. */
export function readProviders(caches: string, lines: readonly ModelLine[], limits: Limits, now: Date): ProviderReading[] {
  const ids = [...new Set(lines.map((l) => l.instanceId))];
  return ids.map((id) =>
    readProvider(
      caches,
      id,
      lines.filter((l) => l.instanceId === id),
      limits,
      now,
    ),
  );
}
