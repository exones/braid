// `braid usage [--since <iso|2h|30m|1d>] [--top <n>] [--json] [--source auto|t3|claude]`: which sessions used the most.
// Read-only: reads T3's local database (TEMPORARY, src/usage/t3db.ts) or the Claude Code transcripts under CLAUDE_CONFIG_DIR (else ~/.claude); writes and sends nothing.
import { claudeConfigDir, HEAVY_CONTEXT, parseSince, readUsage, weigh, type SessionUsage, type Tokens } from "../usage/transcripts.js";
import { readT3Usage, T3_SOURCE_LABEL, t3DbPath, T3_ROW_CAP, type T3Kinds, type T3Thread } from "../usage/t3db.js";
import { parse, str } from "./args.js";
import { UsageError } from "./usage-error.js";

export const USAGE = "usage: braid usage [--since <iso time | 2h | 30m | 1d>] [--top <n>] [--json] [--source auto|t3|claude]   (t3 = T3's local database, TEMPORARY until T3 exposes usage; claude = Claude Code transcripts only; default auto: t3 when readable, else claude)";

const k = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const kinds = (t: Tokens) => `in ${k(t.input)} read ${k(t.cacheRead)} write ${k(t.cacheWrite)} out ${k(t.output)}`;
const pct = (part: number, whole: number) => (whole === 0 ? "0%" : `${((part / whole) * 100).toFixed(1)}%`);

export interface UsageOptions {
  readonly configDir?: string;
  readonly now?: Date;
  /** The T3 database path; default `BRAID_T3_DB`, else `~/.t3/userdata/statev2.sqlite`. */
  readonly t3Db?: string;
}

type Out = { stdout: string; stderr: string; code: number };

export async function usageCommand(args: readonly string[], options: UsageOptions = {}): Promise<Out> {
  const { positionals, values } = parse("braid usage", args, { since: { type: "string" }, top: { type: "string" }, json: { type: "boolean" }, source: { type: "string" } });
  const now = options.now ?? new Date();
  const sinceText = str(values, "since") ?? "24h";
  const since = parseSince(sinceText, now);
  const topText = str(values, "top") ?? "10";
  const top = Number(topText);
  const source = str(values, "source") ?? "auto";
  if (positionals.length > 0 || since === null || !/^\d+$/.test(topText) || top < 1 || !["auto", "t3", "claude"].includes(source)) {
    throw new UsageError(USAGE);
  }
  let stderr = "";
  if (source !== "claude") {
    const t3 = readT3Usage(options.t3Db ?? t3DbPath(), since, now);
    if ("threads" in t3) {
      const note = t3.capped ? `T3 usage: the row cap (${T3_ROW_CAP} turns) was reached; older turns in the window are not counted\n` : "";
      return { stdout: renderT3(t3.threads, since, now, top, values.json === true, t3.capped), stderr: note, code: 0 };
    }
    stderr = `T3 usage unavailable: ${t3.unavailable}\n`;
    if (source === "t3") {
      return { stdout: "", stderr, code: 1 };
    }
  }
  const all = await readUsage(options.configDir ?? claudeConfigDir(), since, now);
  const shown = all.slice(0, top);
  const total: Tokens = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
  let calls = 0;
  let heavyCalls = 0;
  for (const s of all) {
    calls += s.calls;
    heavyCalls += s.heavyCalls;
    total.input += s.tokens.input;
    total.cacheRead += s.tokens.cacheRead;
    total.cacheWrite += s.tokens.cacheWrite;
    total.output += s.tokens.output;
  }
  const totalWeighted = weigh(total);
  const where = (s: SessionUsage) => `${s.thread ?? "unknown"} (${s.project})`;
  if (values.json === true) {
    const json = {
      source: "Claude Code transcripts",
      since: since.toISOString(),
      until: now.toISOString(),
      heavyContext: HEAVY_CONTEXT,
      sessions: shown.map((s) => ({ ...s, share: totalWeighted === 0 ? 0 : s.weighted / totalWeighted, heavy: s.contextNow > HEAVY_CONTEXT, thread: s.thread ?? "unknown" })),
      total: { sessions: all.length, calls, tokens: total, weighted: totalWeighted, heavyCalls, heavyCallShare: calls === 0 ? 0 : heavyCalls / calls },
    };
    return { stdout: `${JSON.stringify(json, null, 2)}\n`, stderr, code: 0 };
  }
  const lines = shown.map((s) => `${s.contextNow > HEAVY_CONTEXT ? "!" : " "} ${pct(s.weighted, totalWeighted).padStart(6)}  ${String(s.calls).padStart(4)} calls  context now ${k(s.contextNow)} max ${k(s.contextMax)}  ${kinds(s.tokens)}  ${s.model}  ${where(s)}`);
  lines.unshift("source: Claude Code transcripts", `Claude Code usage since ${since.toISOString()} (weights: read 0.1, write 1.25, in 1, out 5; "!" = context now over ${k(HEAVY_CONTEXT)}; Codex and Cursor not read)`);
  if (all.length === 0) {
    lines.push("no sessions with calls in this window");
  } else if (all.length > shown.length) {
    lines.push(`(${all.length - shown.length} more sessions not shown; --top <n>)`);
  }
  lines.push(`total: ${all.length} sessions, ${calls} calls, ${kinds(total)}; ${pct(heavyCalls, calls)} of calls made while the context was over ${k(HEAVY_CONTEXT)}`);
  return { stdout: `${lines.join("\n")}\n`, stderr, code: 0 };
}

const ttl = (ms: number | null) => (ms === null ? "unknown" : ms >= 3_600_000 ? `${+(ms / 3_600_000).toFixed(1)}h` : `${Math.round(ms / 60_000)}m`);
const t3kinds = (t: T3Kinds) => `in ${k(t.input)} cached ${k(t.cachedInput)} out ${k(t.output)} (reasoning ${k(t.reasoning)})`;

function renderT3(all: readonly T3Thread[], since: Date, now: Date, top: number, json: boolean, capped: boolean): string {
  const shown = all.slice(0, top);
  const total: T3Kinds = { input: 0, cachedInput: 0, output: 0, reasoning: 0 };
  let turns = 0;
  let weighted = 0;
  for (const s of all) {
    turns += s.turns;
    weighted += s.weighted;
    total.input += s.tokens.input;
    total.cachedInput += s.tokens.cachedInput;
    total.output += s.tokens.output;
    total.reasoning += s.tokens.reasoning;
  }
  if (json) {
    // The app thread ids are the board's lookup key, not part of the report.
    const threads = shown.map(({ appIds: _ids, ...s }) => ({ ...s, share: weighted === 0 ? 0 : s.weighted / weighted, heavy: s.contextNow > HEAVY_CONTEXT }));
    const doc = { source: T3_SOURCE_LABEL, temporary: true, estimate: true, capped, since: since.toISOString(), until: now.toISOString(), heavyContext: HEAVY_CONTEXT, threads, total: { threads: all.length, turns, tokens: total, weighted } };
    return `${JSON.stringify(doc, null, 2)}\n`;
  }
  const lines = [`source: ${T3_SOURCE_LABEL}`, `T3 usage since ${since.toISOString()} (the share is an estimate: tokens are T3's per-turn totals where T3 has them, else the turn's last call, which undercounts; weights cached 0.1, uncached in 1, out 5, reasoning is part of out; "!" = context now over ${k(HEAVY_CONTEXT)}; --source claude is the exact view for Claude)`];
  for (const s of shown) {
    lines.push(`${s.contextNow > HEAVY_CONTEXT ? "!" : " "} ${`~${pct(s.weighted, weighted)}`.padStart(7)}  ${String(s.turns).padStart(4)} turns  context now ${k(s.contextNow)} / ${k(s.contextMax)}  ${t3kinds(s.tokens)}  cache ttl ${ttl(s.cacheTtlMs)} ${s.cacheWarm === null ? "unknown" : s.cacheWarm ? "warm" : "cold"}  ${s.provider} ${s.model}  ${s.title}${s.exact ? "" : "  [last call only]"}${s.shortCache ? `  [short cache: waits over ${ttl(s.cacheTtlMs)} re-cache the whole context]` : ""}`);
  }
  if (all.length === 0) {
    lines.push("no threads with turns in this window");
  } else if (all.length > shown.length) {
    lines.push(`(${all.length - shown.length} more threads not shown; --top <n>)`);
  }
  lines.push(`total: ${all.length} threads, ${turns} turns, ${t3kinds(total)}${capped ? ` (row cap of ${T3_ROW_CAP} turns reached: older turns not counted)` : ""}`);
  return `${lines.join("\n")}\n`;
}
