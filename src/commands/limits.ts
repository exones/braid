// `braid limits [<instanceId>] [--role <role> [--tier <T>] [--kind <kind>]] [--json]`: may an agent be launched on a provider?
// Reads T3's provider caches only. Exit 0 for ok and unknown, PAUSE_EXIT when any listed provider says pause.
// The `session` and `weekly` thresholds are the machine's (`~/.braid/limits.json`, src/braids/machine-limits.ts, 0135);
// `braid limits set session|weekly "<n>% left"` writes one.
import { join } from "node:path";
import { LimitsError, readLimits, readModelLines, readProviders, roleLines, t3Home, type ModelLine, type ProviderReading, type WindowReading } from "../braids/limits.js";
import { differNotes, machineProjects, MachineLimitsError, parseLeft, readMachineLimits, setMachineLimit, sourceText, unreadableNote, withMachine, type MachineLimits } from "../braids/machine-limits.js";
import { percent, thresholdText } from "../braids/percent.js";
import { braidHome } from "../notify/config.js";
import { parse, str } from "./args.js";
import { UsageError } from "./usage-error.js";

export const PAUSE_EXIT = 3;

const USAGE = 'usage: braid limits [<instanceId>] [--role <role> [--tier <S|M|L>] [--kind <kind>]] [--json] | braid limits set session|weekly "<n>% left"';

const pad = (n: number) => String(n).padStart(2, "0");

/** Local time as `2026-11-21 21:50`, for human output. */
export function localTime(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function windowLine(w: WindowReading): string {
  const left = `${percent(w.leftPercent)}% left${w.reset ? " (reset)" : ""}`;
  return `  ${w.label} (${w.id})`.padEnd(34) + ` ${left.padEnd(16)} holds at ${thresholdText(w.thresholdLeft).padStart(2)}% left   ${w.resetsAt === null ? "no reset shown" : `resets ${localTime(w.resetsAt)}`}${w.over ? "   HOLDS" : ""}`;
}

function block(r: ProviderReading): string {
  const models = r.models.length === 0 ? "" : `  models: ${r.models.join(", ")}`;
  // models.steering is no longer used (0074/C: the board pauses by code); BRAID.md still reads with it.
  const roles = r.roles.map((role) => (role === "steering" || role.startsWith("steering.") ? `${role} (unused)` : role));
  const lines = [`${r.instanceId}  roles: ${roles.join(", ")}${models}`];
  if (r.checkedAt !== null) {
    lines.push(`  checked ${localTime(r.checkedAt)}`);
  }
  lines.push(...r.windows.map(windowLine));
  if (r.verdict === "pause") {
    lines.push(`  verdict: pause: ${r.reason ?? ""}; resume at ${localTime(r.resumeAt ?? "")}`);
  } else if (r.verdict === "unknown") {
    lines.push(`  verdict: unknown (launch as usual): ${r.reason ?? ""}`);
    if (r.blindSince !== null) {
      lines.push(`  blind since ${localTime(r.blindSince)}: cache not updated since ${localTime(r.blindSince)}; restart T3. Nothing pauses on it until it reads again.`);
    }
  } else {
    lines.push("  verdict: ok");
  }
  return lines.join("\n");
}

/** The machine thresholds' lines: the values with where they came from, an unreadable file's note, and one note per project whose own key differs. */
export function thresholdLines(machine: MachineLimits, notes: readonly string[]): string[] {
  const blocked = machine.unreadable.length > 0;
  return [
    `thresholds (this machine): session holds at ${thresholdText(machine.sessionLeft)}% left (${sourceText(machine.source.session, blocked)}); weekly at ${thresholdText(machine.weeklyLeft)}% left (${sourceText(machine.source.weekly, blocked)})`,
    ...(machine.error === null ? [] : [`note: ${machine.error}; the defaults are used and the file is left as it is`]),
    ...machine.unreadable.map(unreadableNote),
    ...notes,
  ];
}

export interface LimitsOptions {
  /** The caches folder; defaults to `$T3CODE_HOME/caches`, else `~/.t3/caches`. */
  readonly caches?: string;
  readonly now?: Date;
  /** Where `limits.json` and `projects.json` are read (default `~/.braid`). */
  readonly home?: string;
}

function setCommand(root: string, args: readonly string[], home: string, now: Date): { stdout: string; stderr: string; code: number } {
  const [key, value, ...rest] = args;
  const left = value === undefined ? null : parseLeft(value);
  if ((key !== "session" && key !== "weekly") || left === null || rest.length > 0) {
    throw new UsageError(`braid limits set: give session or weekly and a percent left from 0 to 99, as in: braid limits set weekly "3% left"`);
  }
  try {
    const machine = setMachineLimit(key, left, home, root, now);
    return { stdout: `${thresholdLines(machine, []).join("\n")}\n`, stderr: "", code: 0 };
  } catch (error) {
    if (error instanceof MachineLimitsError) {
      throw new UsageError(error.message);
    }
    throw error;
  }
}

export function limitsCommand(root: string, args: readonly string[], options: LimitsOptions = {}): { stdout: string; stderr: string; code: number } {
  const home = options.home ?? braidHome();
  if (args[0] === "set") {
    return setCommand(root, args.slice(1), home, options.now ?? new Date());
  }
  const { positionals, values } = parse("braid limits", args, {
    role: { type: "string" },
    tier: { type: "string" },
    kind: { type: "string" },
    json: { type: "boolean" },
  });
  // `braid launch` calls BRAID.md's `reviewer` role `review`, so both names are taken (0214).
  const role = str(values, "role") === "review" ? "reviewer" : (str(values, "role") ?? null);
  const tier = str(values, "tier") ?? null;
  const kind = str(values, "kind") ?? null;
  if (positionals.length > 1 || ((tier !== null || kind !== null) && role === null) || (positionals.length === 1 && role !== null)) {
    throw new UsageError(USAGE);
  }
  try {
    const machine = readMachineLimits(home, root);
    const limits = withMachine(readLimits(root), machine);
    let lines: ModelLine[] = readModelLines(root);
    const instance = positionals[0];
    if (role !== null) {
      lines = roleLines(lines, role, tier, kind);
    } else if (instance !== undefined) {
      lines = lines.filter((l) => l.instanceId === instance);
      if (lines.length === 0) {
        throw new LimitsError(`BRAID.md models names no provider ${instance}`);
      }
    }
    const readings = readProviders(options.caches ?? join(t3Home(), "caches"), lines, limits, options.now ?? new Date());
    const pausing = readings.some((r) => r.verdict === "pause");
    const differ = differNotes(machine, machineProjects(home, root));
    const shown = thresholdLines(machine, differ);
    const notes = [...machine.unreadable.map(unreadableNote), ...differ];
    const stdout = values.json === true
      ? `${JSON.stringify({ limits, providers: readings, thresholds: { sessionLeft: machine.sessionLeft, weeklyLeft: machine.weeklyLeft, source: machine.source, error: machine.error, unreadable: machine.unreadable }, ...(notes.length === 0 ? {} : { notes }) }, null, 2)}\n`
      : `${[...readings.map(block), shown.join("\n")].join("\n\n")}\n`;
    return { stdout, stderr: "", code: pausing ? PAUSE_EXIT : 0 };
  } catch (error) {
    if (error instanceof LimitsError) {
      throw new UsageError(error.message);
    }
    throw error;
  }
}
