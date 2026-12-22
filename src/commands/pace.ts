// `braid pace` (0135, decisions 15 and 17, S11): the pace of every provider window the slotted roles use, and per provider the
// slots, the agents in use and the reservations, from `~/.braid/pace.json` (the acting board keeps them) and T3's caches.
//   braid pace [--json]                  the pace and the slots
//   braid pace off|shadow|on             the machine's mode (`shadow` by default: computes, shows and logs; gates nothing)
//   braid pace set <key> <value>         aim, pace-stale, floor, period, reservation
//   braid pace log [--since <iso|2h|1d>] [--json]  the decision log (tracing on)
import { join } from "node:path";
import { ACTING_STALE_MS, actingDir, live, providerKey, readLease } from "../board/acting.js";
import { t3Home } from "../braids/limits.js";
import { machineProjects, readMachineLimits, type MachineLimits } from "../braids/machine-limits.js";
import { percent, thresholdText } from "../braids/percent.js";
import { braidHome } from "../notify/config.js";
import { readPaceLog, unslottedShare, type LoggedRow } from "../pace/log.js";
import { IN_USE_STALE_MS } from "../pace/launch.js";
import { linesOf, paceOf, paceReading, slottedProviders } from "../pace/read.js";
import { PACE_MODES, PaceFileError, providerState, readPace, updatePace, type PaceFile, type PaceMode, type PaceSettings } from "../pace/state.js";
import type { ProviderPace } from "../pace/window.js";
import { parse, str } from "./args.js";
import { thresholdLines } from "./limits.js";
import { UsageError } from "./usage-error.js";

const USAGE = "usage: braid pace [--json] | braid pace off|shadow|on | braid pace set aim|pace-stale|floor|period|reservation <value> | braid pace log [--since <iso|2h|1d>] [--json]";

export interface PaceOptions {
  readonly home?: string;
  readonly caches?: string;
  readonly now?: Date;
  readonly alive?: (pid: number) => boolean;
}

interface Said {
  readonly stdout: string;
  readonly stderr: string;
  readonly code?: number;
}

const MODE_TEXT: Record<PaceMode, string> = {
  off: "off: nothing is computed, shown or gated (the threshold pause stays)",
  shadow: "shadow: computes, shows and logs what it would do; no launch waits",
  on: "on: a launch with no free slot waits (0135/C; until then it behaves as shadow)",
};

const signed = (n: number): string => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`;
const minutes = (ms: number): string => `${Math.max(0, Math.round(ms / 60_000))} min`;

function settingsText(s: PaceSettings): string {
  return `aim ${thresholdText(s.aim)} points below the threshold, pace-stale ${minutes(s.staleMs)}, floor ${s.floor}, period ${minutes(s.periodMs)}, reservation ${minutes(s.reservationMs)}`;
}

interface ProviderView {
  readonly instanceId: string;
  readonly pace: ProviderPace;
  /** Minutes since T3 checked; null when never. */
  readonly ageMinutes: number | null;
  readonly frozen: boolean;
  readonly slots: number | null;
  readonly inUse: number | null;
  readonly inUseAt: string | null;
  readonly reserved: number;
  readonly free: number | null;
  readonly acting: boolean;
  readonly paused: boolean;
  readonly unslottedShare: number | null;
}

function views(root: string, pace: PaceFile, machine: MachineLimits, opts: PaceOptions, home: string, now: Date): ProviderView[] {
  const roots = [...new Set([root, ...machineProjects(home, root).map((p) => p.root)])];
  const lines = linesOf(roots);
  const ids = [...new Set([...slottedProviders(lines), ...Object.keys(pace.providers)])];
  let shares: Map<string, number> | null = null;
  try {
    shares = unslottedShare(now.getTime(), 24, home);
  } catch {
    shares = null;
  }
  return ids.map((id) => {
    const reading = paceReading(id, lines, machine, pace.settings, now, opts.caches ?? join(t3Home(), "caches"), root);
    const p = paceOf(reading, pace.settings, now);
    const s = providerState(pace, id);
    const open = s.reservations.filter((r) => now.getTime() - Date.parse(r.at) < pace.settings.reservationMs).length;
    const ageMinutes = reading.checkedAt === null ? null : (now.getTime() - Date.parse(reading.checkedAt)) / 60_000;
    return {
      instanceId: id,
      pace: p,
      ageMinutes,
      frozen: ageMinutes !== null && ageMinutes * 60_000 > pace.settings.staleMs,
      slots: s.slots,
      inUse: s.inUse,
      inUseAt: s.inUseAt,
      reserved: open,
      free: s.slots === null || s.inUse === null ? null : Math.max(0, s.slots - s.inUse - open),
      acting: live(readLease(join(actingDir(home), `${providerKey(id)}.json`)), now, ACTING_STALE_MS, opts.alive),
      paused: s.paused,
      unslottedShare: shares?.get(id) ?? null,
    };
  });
}

function providerText(v: ProviderView, now: Date): string {
  const counted = v.inUseAt === null ? "never counted" : now.getTime() - Date.parse(v.inUseAt) > IN_USE_STALE_MS ? `counted ${minutes(now.getTime() - Date.parse(v.inUseAt))} ago: in use unknown` : `counted ${minutes(now.getTime() - Date.parse(v.inUseAt))} ago`;
  const slots = v.slots === null ? "slots: not yet set (no acting board has run its pace)" : `slots ${v.slots}, in use ${v.inUse ?? "unknown"}, reserved ${v.reserved}, free ${v.free ?? "unknown"} (${counted})`;
  const pace = v.pace.gap === null ? `no pace: ${v.pace.why ?? ""}` : `gap ${signed(v.pace.gap)} (${v.pace.band ?? ""}; set by ${v.pace.window ?? ""})`;
  const age = v.ageMinutes === null ? "no reading" : `reading ${minutes(v.ageMinutes * 60_000)} old${v.frozen ? ", frozen" : ""}`;
  const lines = [`${v.instanceId}  ${pace}; ${age}${v.paused ? "; paused for its limit: slots hold" : ""}`, `  ${slots}${v.acting ? "" : "; no board acts for it: a launch grants"}`];
  for (const w of v.pace.windows) {
    lines.push(`  ${w.id}`.padEnd(22) + ` ${percent(w.budgetUsed)}% of the aim (${thresholdText(w.aim)}% used) at ${percent(w.elapsed)}% of the window: gap ${signed(w.gap)}, ${w.band}${w.short ? " (short: counts only over pace)" : ""}`);
  }
  if (v.unslottedShare !== null) {
    lines.push(`  roles without a slot spent ${percent(100 * v.unslottedShare)}% of its tokens in the last 24 h (coordinators, PMs, checkers, …)`);
  }
  return lines.join("\n");
}

function aimSource(machine: MachineLimits, aim: number): string {
  const at = (left: number) => thresholdText(Math.max(1, 100 - left - aim));
  return `the aim is the machine's threshold minus ${thresholdText(aim)} points: session ${at(machine.sessionLeft)}% used, weekly ${at(machine.weeklyLeft)}% used`;
}

function status(root: string, json: boolean, opts: PaceOptions, home: string, now: Date): Said {
  let pace: PaceFile;
  try {
    pace = readPace(home);
  } catch (error) {
    if (error instanceof PaceFileError) {
      return { stdout: "", stderr: `braid pace: ${error.message}; a launch grants and says so, and nothing rewrites the file\n`, code: 1 };
    }
    throw error;
  }
  const machine = readMachineLimits(home, root);
  if (pace.mode === "off") {
    return json ? { stdout: `${JSON.stringify({ mode: "off" }, null, 2)}\n`, stderr: "" } : { stdout: `pace ${MODE_TEXT.off}\n`, stderr: "" };
  }
  const list = views(root, pace, machine, opts, home, now);
  if (json) {
    return { stdout: `${JSON.stringify({ mode: pace.mode, settings: pace.settings, thresholds: { sessionLeft: machine.sessionLeft, weeklyLeft: machine.weeklyLeft, source: machine.source }, providers: list }, null, 2)}\n`, stderr: "" };
  }
  const head = [`pace ${MODE_TEXT[pace.mode]}`, `settings: ${settingsText(pace.settings)}`, ...thresholdLines(machine, []), aimSource(machine, pace.settings.aim)];
  return { stdout: `${[head.join("\n"), ...list.map((v) => providerText(v, now))].join("\n\n")}\n`, stderr: "" };
}

const SETTERS: Record<string, (v: string, s: PaceSettings) => PaceSettings | null> = {
  aim: (v, s) => (/^\d+(\.\d+)?$/.test(v) && Number(v) <= 50 ? { ...s, aim: Number(v) } : null),
  "pace-stale": (v, s) => (/^\d+$/.test(v) && Number(v) >= 1 ? { ...s, staleMs: Number(v) * 60_000 } : null),
  floor: (v, s) => (v === "0" || v === "1" ? { ...s, floor: v === "0" ? 0 : 1 } : null),
  period: (v, s) => (/^\d+$/.test(v) && Number(v) >= 1 ? { ...s, periodMs: Number(v) * 60_000 } : null),
  reservation: (v, s) => (/^\d+$/.test(v) && Number(v) >= 1 ? { ...s, reservationMs: Number(v) * 60_000 } : null),
};
const SET_HELP = "aim <points from 0 to 50>, pace-stale <minutes>, floor 0|1, period <minutes>, reservation <minutes>";

/** `--since` as an ISO time or `2h`, `30m`, `1d` back from now. */
function sinceOf(text: string | undefined, now: Date): number {
  if (text === undefined) {
    return now.getTime() - 24 * 3_600_000;
  }
  const m = /^(\d+)([mhd])$/.exec(text);
  if (m !== null) {
    return now.getTime() - Number(m[1]) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as "m" | "h" | "d"];
  }
  const t = Date.parse(text);
  if (Number.isNaN(t)) {
    throw new UsageError(`braid pace log --since needs an ISO time or 30m, 2h, 1d; got: ${text}`);
  }
  return t;
}

function rowText(r: LoggedRow): string {
  const item = r.braid === null ? "" : ` ${r.strand === null ? r.braid : `${r.braid}/${r.strand}`}`;
  const slots = r.slotsBefore === null && r.slotsAfter === null ? "" : ` slots ${r.slotsBefore ?? "-"}→${r.slotsAfter ?? "-"}`;
  const gap = r.gap === null ? "" : ` gap ${signed(r.gap)} ${r.band ?? ""}`;
  return `${new Date(r.at).toISOString().slice(0, 16).replace("T", " ")}Z  ${r.provider}  ${r.kind}${item}${r.role === null ? "" : ` ${r.role}`}${slots}${r.inUse === null ? "" : ` in use ${r.inUse}`}${gap}${r.window === null ? "" : ` (${r.window})`}`;
}

export function paceCommand(root: string, args: readonly string[], opts: PaceOptions = {}): Said {
  const home = opts.home ?? braidHome();
  const now = opts.now ?? new Date();
  const [first, ...rest] = args;
  if (first !== undefined && PACE_MODES.includes(first as PaceMode)) {
    if (rest.length > 0) {
      throw new UsageError(USAGE);
    }
    try {
      updatePace((pace) => ({ pace: { ...pace, mode: first as PaceMode }, result: undefined }), home);
    } catch (error) {
      if (error instanceof PaceFileError) {
        throw new UsageError(`${error.message}; nothing was written`);
      }
      throw error;
    }
    return { stdout: `pace ${MODE_TEXT[first as PaceMode]}\n`, stderr: "" };
  }
  if (first === "set") {
    const [key = "", value = "", ...more] = rest;
    const setter = SETTERS[key];
    if (setter === undefined || more.length > 0) {
      throw new UsageError(`braid pace set: give ${SET_HELP}`);
    }
    try {
      const settings = updatePace((pace) => {
        const next = setter(value, pace.settings);
        if (next === null) {
          throw new UsageError(`braid pace set ${key}: give ${SET_HELP}; got: ${value === "" ? "nothing" : value}`);
        }
        return { pace: { ...pace, settings: next }, result: next };
      }, home);
      return { stdout: `pace settings: ${settingsText(settings)}\n`, stderr: "" };
    } catch (error) {
      if (error instanceof PaceFileError) {
        throw new UsageError(`${error.message}; nothing was written`);
      }
      throw error;
    }
  }
  if (first === "log") {
    const { positionals, values } = parse("braid pace log", rest, { since: { type: "string" }, json: { type: "boolean" } });
    if (positionals.length > 0) {
      throw new UsageError(USAGE);
    }
    const rows = readPaceLog(sinceOf(str(values, "since"), now), home);
    if (rows === null) {
      return { stdout: "", stderr: "braid pace log: tracing is off, so no decision is logged (braid trace on turns it on); braid pace shows the pace now\n", code: 1 };
    }
    return values.json === true ? { stdout: `${JSON.stringify(rows, null, 2)}\n`, stderr: "" } : { stdout: rows.length === 0 ? "no pace decisions in that range\n" : `${rows.map(rowText).join("\n")}\n`, stderr: "" };
  }
  const { positionals, values } = parse("braid pace", args, { json: { type: "boolean" } });
  if (positionals.length > 0) {
    throw new UsageError(USAGE);
  }
  return status(root, values.json === true, opts, home, now);
}
