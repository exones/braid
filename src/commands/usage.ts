// `braid usage [--since <iso|2h|30m|1d>] [--top <n>] [--json]`: which Claude Code sessions used the most.
// Read-only: reads the transcripts under CLAUDE_CONFIG_DIR (else ~/.claude); writes and sends nothing.
import { claudeConfigDir, HEAVY_CONTEXT, parseSince, readUsage, weigh, type SessionUsage, type Tokens } from "../usage/transcripts.js";
import { parse, str } from "./edit.js";
import { UsageError } from "./braids.js";

export const USAGE = "usage: braid usage [--since <iso time | 2h | 30m | 1d>] [--top <n>] [--json]   (Claude Code transcripts only; Codex and Cursor are out of scope)";

const k = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const kinds = (t: Tokens) => `in ${k(t.input)} read ${k(t.cacheRead)} write ${k(t.cacheWrite)} out ${k(t.output)}`;
const pct = (part: number, whole: number) => (whole === 0 ? "0%" : `${((part / whole) * 100).toFixed(1)}%`);

export interface UsageOptions {
  readonly configDir?: string;
  readonly now?: Date;
}

export async function usageCommand(args: readonly string[], options: UsageOptions = {}): Promise<{ stdout: string; stderr: string; code: number }> {
  const { positionals, values } = parse("braid usage", args, { since: { type: "string" }, top: { type: "string" }, json: { type: "boolean" } });
  const now = options.now ?? new Date();
  const sinceText = str(values, "since") ?? "24h";
  const since = parseSince(sinceText, now);
  const topText = str(values, "top") ?? "10";
  const top = Number(topText);
  if (positionals.length > 0 || since === null || !/^\d+$/.test(topText) || top < 1) {
    throw new UsageError(USAGE);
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
      since: since.toISOString(),
      until: now.toISOString(),
      heavyContext: HEAVY_CONTEXT,
      sessions: shown.map((s) => ({ ...s, share: totalWeighted === 0 ? 0 : s.weighted / totalWeighted, heavy: s.contextNow > HEAVY_CONTEXT, thread: s.thread ?? "unknown" })),
      total: { sessions: all.length, calls, tokens: total, weighted: totalWeighted, heavyCalls, heavyCallShare: calls === 0 ? 0 : heavyCalls / calls },
    };
    return { stdout: `${JSON.stringify(json, null, 2)}\n`, stderr: "", code: 0 };
  }
  const lines = shown.map((s) => `${s.contextNow > HEAVY_CONTEXT ? "!" : " "} ${pct(s.weighted, totalWeighted).padStart(6)}  ${String(s.calls).padStart(4)} calls  context now ${k(s.contextNow)} max ${k(s.contextMax)}  ${kinds(s.tokens)}  ${s.model}  ${where(s)}`);
  lines.unshift(`Claude Code usage since ${since.toISOString()} (weights: read 0.1, write 1.25, in 1, out 5; "!" = context now over ${k(HEAVY_CONTEXT)}; Codex and Cursor not read)`);
  if (all.length === 0) {
    lines.push("no sessions with calls in this window");
  } else if (all.length > shown.length) {
    lines.push(`(${all.length - shown.length} more sessions not shown; --top <n>)`);
  }
  lines.push(`total: ${all.length} sessions, ${calls} calls, ${kinds(total)}; ${pct(heavyCalls, calls)} of calls made while the context was over ${k(HEAVY_CONTEXT)}`);
  return { stdout: `${lines.join("\n")}\n`, stderr: "", code: 0 };
}
