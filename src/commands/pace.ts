// `braid pace` (0135/C): how fast the usage is spent, where it stands at the reset, and how many places (stories or strands worked on
// at once) fit, from `~/.braid/pace.json` (the acting board keeps it) and T3's caches. With `on` a worker's launch waits for a free place (src/pace/gate.ts).
//   braid pace [--json]                  the speed, the forecast and the places
//   braid pace off|shadow|on             the machine's mode (`shadow` only measures)
//   braid pace set <key> <value>         aim, room, hours, min, max, pace-stale, refresh, goes-back
//   braid pace log [--since <iso|2h|1d>] [--json]  the decision log (tracing on)
import { aimWords, askedWords, changeWords, forecastWords, headline, lastsWords, MODE_WORDS, outlook, OVERBOOKED_DAYS, overbookedWords, placesNotes, points, shortLine, speedWords, spanOf, whenOf, type PaceProviderView, type PaceWindowView } from "../board/pace-view.js";
import { readMachineLimits } from "../braids/machine-limits.js";
import { braidHome } from "../notify/config.js";
import { usedWhole } from "../braids/percent.js";
import { readPaceLog, type LoggedRow } from "../pace/log.js";
import { GOES_BACK, GOES_BACK_WORDS } from "../pace/order.js";
import { DEFAULT_SETTINGS, PACE_MODES, PaceFileError, readPace, SETTING_BOUNDS, updatePace, type PaceFile, type PaceMode, type PaceSettings } from "../pace/state.js";
import { paceViews } from "../pace/view.js";
import { parse, str } from "./args.js";
import { thresholdLines } from "./limits.js";
import { UsageError } from "./usage-error.js";

const USAGE = "usage: braid pace [--json] | braid pace off|shadow|on | braid pace set aim|room|hours|min|max|pace-stale|refresh <value> | braid pace set goes-back started|done | braid pace log [--since <iso|2h|1d>] [--json]";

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
  off: "Off: nothing is measured or shown, and T3 is not asked for readings (the pause at the limit stays).",
  ...MODE_WORDS,
};

const settingsText = (s: PaceSettings): string =>
  `aim ${points(s.aim)}% used at the reset, room ${points(s.room)}, hours ${points(s.hours)} between two changes, min ${s.min}, max ${s.max} places, pace-stale ${Math.round(s.staleMs / 60_000)} min, refresh ${s.refresh ? "on" : "off"}, goes back: ${GOES_BACK_WORDS[s.goesBack]}`;

/** A line of the terminal's block: `  speed     …`. */
const line = (name: string, text: string): string => `  ${name.padEnd(10)}${text}`;

function longWindow(p: PaceProviderView, w: PaceWindowView, settings: PaceSettings, now: Date): string[] {
  const measured = w.speed === null ? "" : `, measured over ${Math.round(w.hours)} h`;
  const lasts = w.lasts === null ? "" : `; ${lastsWords(w)} lasts until the reset`;
  const look = outlook(w, settings.room);
  const said = headline(p, w, settings.room, now);
  // Above the aim the times say more than the headline alone; elsewhere the range stands before it.
  const forecast = w.forecast === null ? said : look === "above" ? `${said} (${forecastWords(w, now)})` : `${forecastWords(w, now)}: ${said.charAt(0).toLowerCase()}${said.slice(1)}`;
  const reset = w.resetsAt === null ? "no reset shown" : `resets ${whenOf(w.resetsAt, now)}`;
  const age = p.ageMinutes === null ? "no reading" : `reading ${Math.round(p.ageMinutes)} min old`;
  return [`${p.instanceId}, ${spanOf(w)} (${w.label}): ${usedWhole(w.used)}% used, ${reset} (${age})`, line("speed", `${speedWords(w, now)}${measured}${lasts}`), line("forecast", forecast), line("aim", aimWords(w, settings))];
}

/** `rows`: the log's, for the overbooking of the last days; null when tracing is off. */
function placesLines(p: PaceProviderView, mode: PaceMode, now: Date, rows: readonly LoggedRow[] | null): string[] {
  if (!p.runsWorkers) {
    return [];
  }
  const was = p.change === null || p.change.from === null ? "" : ` (was ${p.change.from} until ${whenOf(p.change.at, now)})`;
  const taken = p.taken.length === 0 ? "none taken" : `${p.taken.length} taken: ${p.taken.map((t) => `${t.project} ${t.id}`).join(", ")}`;
  // Marks of another mode stay in the file until the next count.
  const back = mode === "on" ? p.taken.filter((t) => t.goesBack === true).map((t) => `${t.project} ${t.id}`) : [];
  return [...(p.places === null ? [] : [line("places", `${p.places}${was}, ${taken}`)]), ...(back.length === 0 ? [] : [line("", `${back.join(", ")} ${back.length === 1 ? "goes" : "go"} back to the queue after this step`)]), ...placesNotes(p, now).map((n) => line(p.places === null ? "places" : "", n)), ...(rows === null || p.places === null ? [] : [line("", overbookedWords(rows, p.instanceId, now))])];
}

function providerText(p: PaceProviderView, settings: PaceSettings, mode: PaceMode, now: Date, rows: readonly LoggedRow[] | null): string {
  const long = p.windows.filter((w) => w.long);
  const short = p.windows.filter((w) => !w.long);
  const none = p.windows.length > 0 ? [] : [`${p.instanceId}: ${p.measured ? "no usage reading yet" : "T3 cannot measure its usage"}`];
  const asked = askedWords(p, settings, now);
  return [
    ...none,
    ...long.flatMap((w) => longWindow(p, w, settings, now)),
    ...(long.length === 0 && short.length > 0 ? [p.instanceId] : []),
    ...short.map((w) => line(w.label, shortLine(p, w, now))),
    ...placesLines(p, mode, now, rows),
    ...(asked === null ? [] : [line("reading", asked)]),
  ].join("\n");
}

function status(root: string, json: boolean, opts: PaceOptions, home: string, now: Date): Said {
  let pace: PaceFile;
  try {
    pace = readPace(home);
  } catch (error) {
    if (error instanceof PaceFileError) {
      return { stdout: "", stderr: `braid pace: ${error.message}; nothing rewrites the file, and no launch waits for it\n`, code: 1 };
    }
    throw error;
  }
  const machine = readMachineLimits(home, root);
  if (pace.mode === "off") {
    return json ? { stdout: `${JSON.stringify({ mode: "off" }, null, 2)}\n`, stderr: "" } : { stdout: `pace: ${MODE_TEXT.off}\n`, stderr: "" };
  }
  const list = paceViews(root, pace, machine, { home, now, ...(opts.caches === undefined ? {} : { caches: opts.caches }), ...(opts.alive === undefined ? {} : { alive: opts.alive }) });
  if (json) {
    // The page's extra fields (the readings it draws, the log's rows) are not part of this command's output.
    const providers = list.map(({ changes: _c, windows, ...p }) => ({ ...p, windows: windows.map(({ line: _l, ...w }) => w) }));
    return { stdout: `${JSON.stringify({ mode: pace.mode, settings: pace.settings, thresholds: { sessionLeft: machine.sessionLeft, weeklyLeft: machine.weeklyLeft, source: machine.source }, providers }, null, 2)}\n`, stderr: "" };
  }
  const head = [`pace: ${MODE_TEXT[pace.mode]}`, `settings: ${settingsText(pace.settings)}`, ...thresholdLines(machine, [])];
  let rows: LoggedRow[] | null = null;
  try {
    // Twice the days, so that a span begun before them is known.
    rows = readPaceLog(now.getTime() - 2 * OVERBOOKED_DAYS * 86_400_000, home, true);
  } catch {
    rows = null;
  }
  return { stdout: `${[head.join("\n"), ...list.map((v) => providerText(v, pace.settings, pace.mode, now, rows))].join("\n\n")}\n`, stderr: "" };
}

const BOUNDED = ["aim", "room", "hours", "min", "max"] as const;

/** The settings with one changed; null when the value doesn't fit. */
function withSetting(key: string, v: string, s: PaceSettings): PaceSettings | null {
  const bounded = BOUNDED.find((k) => k === key);
  if (bounded !== undefined) {
    const [low, high] = SETTING_BOUNDS[bounded];
    const n = Number(v);
    const whole = bounded === "min" || bounded === "max";
    const next = { ...s, [bounded]: n };
    return (whole ? /^\d+$/ : /^\d+(\.\d+)?$/).test(v) && n >= low && n <= high && next.min <= next.max ? next : null;
  }
  if (key === "pace-stale") {
    return /^\d+$/.test(v) && Number(v) >= 1 ? { ...s, staleMs: Number(v) * 60_000 } : null;
  }
  if (key === "goes-back") {
    const rule = GOES_BACK.find((r) => r === v);
    return rule === undefined ? null : { ...s, goesBack: rule };
  }
  return v === "on" || v === "off" ? { ...s, refresh: v === "on" } : null;
}
const SET_KEYS: readonly string[] = [...BOUNDED, "pace-stale", "refresh", "goes-back"];
const SET_HELP = "aim <percent used at the reset, 1 to 100>, room <points, 0 to 50>, hours <1 to 24>, min <places>, max <places, not under min>, pace-stale <minutes>, refresh on|off, goes-back started|done";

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

function rowText(r: LoggedRow, settings: PaceSettings): string {
  const at = `${new Date(r.at).toISOString().slice(0, 16).replace("T", " ")}Z  ${r.provider}`;
  if (r.old) {
    // A row from before the places: its numbers were slots and running agents.
    const item = r.braid === null ? "" : ` ${r.strand === null ? r.braid : `${r.braid}/${r.strand}`}`;
    const slots = r.placesBefore === null && r.placesAfter === null ? "" : ` ${r.placesBefore ?? "-"}→${r.placesAfter ?? "-"} slots`;
    return `${at}  (before the places) ${r.event}${item}${r.role === null ? "" : ` ${r.role}`}${slots}${r.taken === null ? "" : `, ${r.taken} running`}`;
  }
  const speed = r.speedLow === null || r.speedHigh === null ? "" : `, ${r.speedLow.toFixed(2)} to ${r.speedHigh.toFixed(2)}% an hour`;
  const forecast = r.forecastLow === null || r.forecastHigh === null ? "" : `, ${Math.round(r.forecastLow)} to ${Math.round(r.forecastHigh)}% at the reset`;
  return `${at}  ${changeWords(r, settings.aim, settings.room)}${r.taken === null || r.braid !== null ? "" : ` (${r.taken} taken${speed}${forecast})`}`;
}

/** The settings for the log's words; the defaults when the file can't be read. */
function settingsNow(home: string): PaceSettings {
  try {
    return readPace(home).settings;
  } catch {
    return DEFAULT_SETTINGS;
  }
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
      // Another mode starts with no place taken by a launch and nobody's turn.
      const cleared = (pace: PaceFile): PaceFile["providers"] => (pace.mode === first ? pace.providers : Object.fromEntries(Object.entries(pace.providers).map(([id, p]) => [id, { ...p, claims: [], turns: [], next: null }])));
      updatePace((pace) => ({ pace: { ...pace, mode: first as PaceMode, providers: cleared(pace) }, result: undefined }), home);
    } catch (error) {
      if (error instanceof PaceFileError) {
        throw new UsageError(`${error.message}; nothing was written`);
      }
      throw error;
    }
    return { stdout: `pace: ${MODE_TEXT[first as PaceMode]}\n`, stderr: "" };
  }
  if (first === "set") {
    const [key = "", value = "", ...more] = rest;
    if (!SET_KEYS.includes(key) || more.length > 0) {
      throw new UsageError(`braid pace set: give ${SET_HELP}`);
    }
    try {
      const settings = updatePace((pace) => {
        const next = withSetting(key, value, pace.settings);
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
    const settings = settingsNow(home);
    const rows = readPaceLog(sinceOf(str(values, "since"), now), home);
    if (rows === null) {
      return { stdout: "", stderr: "braid pace log: tracing is off, so no decision is logged (braid trace on turns it on); braid pace shows the pace now\n", code: 1 };
    }
    return values.json === true ? { stdout: `${JSON.stringify(rows, null, 2)}\n`, stderr: "" } : { stdout: rows.length === 0 ? "no pace decisions in that range\n" : `${rows.map((r) => rowText(r, settings)).join("\n")}\n`, stderr: "" };
  }
  const { positionals, values } = parse("braid pace", args, { json: { type: "boolean" } });
  if (positionals.length > 0) {
    throw new UsageError(USAGE);
  }
  return status(root, values.json === true, opts, home, now);
}
