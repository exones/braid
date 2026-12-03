// Reads Claude Code session transcripts (`<config dir>/projects/<project>/<session>.jsonl` and
// `<session>/subagents/*.jsonl`) and sums each session's calls in a time window. Read-only; streams each file.
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

export const WEIGHTS = { cacheRead: 0.1, cacheWrite: 1.25, input: 1, output: 5 } as const;
export const HEAVY_CONTEXT = 300_000;

export interface Tokens {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

export interface SessionUsage {
  readonly session: string;
  readonly project: string;
  /** A T3 thread id or braid id named in the first user message, else null. */
  readonly thread: string | null;
  readonly model: string;
  readonly calls: number;
  readonly tokens: Tokens;
  readonly weighted: number;
  /** Input + cache read + cache write of the last call in the window. */
  readonly contextNow: number;
  readonly contextMax: number;
  /** Calls made while the context was over HEAVY_CONTEXT. */
  readonly heavyCalls: number;
}

export function claudeConfigDir(): string {
  const dir = process.env.CLAUDE_CONFIG_DIR;
  return dir !== undefined && dir !== "" ? dir : join(homedir(), ".claude");
}

/** `2h`, `30m`, `1d` (relative to `now`) or an ISO time. Null when neither. */
export function parseSince(text: string, now: Date): Date | null {
  const rel = /^(\d+)([mhd])$/.exec(text);
  if (rel !== null) {
    const unit = { m: 60_000, h: 3_600_000, d: 86_400_000 }[rel[2] as "m" | "h" | "d"];
    return new Date(now.getTime() - Number(rel[1]) * unit);
  }
  const at = new Date(text);
  return Number.isNaN(at.getTime()) ? null : at;
}

export const weigh = (t: Tokens): number => t.cacheRead * WEIGHTS.cacheRead + t.cacheWrite * WEIGHTS.cacheWrite + t.input * WEIGHTS.input + t.output * WEIGHTS.output;

const THREAD_ID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const BRAID_ID = /\bbraid[ /](\d{4}(?:\/[A-Z])?)(?![\w])|\bbraid\/(\d{4})-/i;

/** A UUID wins; else a braid id after "braid " or in a `braid/<number>-` branch name. */
export function threadOf(text: string): string | null {
  const uuid = THREAD_ID.exec(text);
  if (uuid !== null) {
    return uuid[0].toLowerCase();
  }
  const braid = BRAID_ID.exec(text);
  return braid === null ? null : `braid ${braid[1] ?? braid[2] ?? ""}`;
}

function firstText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (Array.isArray(content)) {
    return content.map((p) => (p !== null && typeof p === "object" && typeof (p as { text?: unknown }).text === "string" ? (p as { text: string }).text : "")).join("\n");
  }
  return "";
}

interface Call {
  at: number;
  model: string;
  tokens: Tokens;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

async function readFile(file: string, calls: Map<string, Call>, wantFirstUser: boolean): Promise<string | null> {
  let first: string | null = null;
  const lines = createReadStream(file, { encoding: "utf8" });
  const rl = createInterface({ input: lines, crlfDelay: Infinity });
  for await (const line of rl) {
    if (line.trim() === "") {
      continue;
    }
    let row: any;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    if (row === null || typeof row !== "object") {
      continue;
    }
    if (wantFirstUser && first === null && row.type === "user" && row.message?.role !== "assistant") {
      first = firstText(row.message?.content);
    }
    const message = row.message;
    const usage = message?.usage;
    if (row.type !== "assistant" || usage === undefined || usage === null || typeof message.id !== "string") {
      continue;
    }
    const at = Date.parse(row.timestamp);
    if (Number.isNaN(at)) {
      continue;
    }
    // One message can span several lines: the last line has the full output count.
    calls.set(message.id, {
      at,
      model: typeof message.model === "string" ? message.model : "unknown",
      tokens: { input: num(usage.input_tokens), cacheRead: num(usage.cache_read_input_tokens), cacheWrite: num(usage.cache_creation_input_tokens), output: num(usage.output_tokens) },
    });
  }
  return first;
}

const dirs = (path: string) => readdirSync(path, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const jsonl = (path: string) => (existsSync(path) ? readdirSync(path).filter((n) => n.endsWith(".jsonl")).map((n) => join(path, n)) : []);

/** Sessions with calls in [since, until], heaviest first. A file last modified before `since` is skipped unread. */
export async function readUsage(configDir: string, since: Date, until: Date): Promise<SessionUsage[]> {
  const root = join(configDir, "projects");
  const out: SessionUsage[] = [];
  if (!existsSync(root)) {
    return out;
  }
  for (const project of dirs(root)) {
    const pdir = join(root, project);
    const sessions = new Set<string>();
    for (const n of readdirSync(pdir, { withFileTypes: true })) {
      if (n.isFile() && n.name.endsWith(".jsonl")) {
        sessions.add(n.name.slice(0, -".jsonl".length));
      } else if (n.isDirectory()) {
        sessions.add(n.name);
      }
    }
    for (const session of [...sessions].sort()) {
      const calls = new Map<string, Call>();
      const main = join(pdir, `${session}.jsonl`);
      let firstUser: string | null = null;
      const files = [main, ...jsonl(join(pdir, session, "subagents"))].filter((f) => existsSync(f));
      for (const file of files) {
        if (statSync(file).mtimeMs < since.getTime()) {
          continue;
        }
        const first = await readFile(file, calls, file === main);
        firstUser = file === main ? first : firstUser;
      }
      const inWindow = [...calls.values()].filter((c) => c.at >= since.getTime() && c.at <= until.getTime()).sort((a, b) => a.at - b.at);
      if (inWindow.length === 0) {
        continue;
      }
      const tokens: Tokens = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
      let contextMax = 0;
      let heavyCalls = 0;
      for (const c of inWindow) {
        tokens.input += c.tokens.input;
        tokens.cacheRead += c.tokens.cacheRead;
        tokens.cacheWrite += c.tokens.cacheWrite;
        tokens.output += c.tokens.output;
        const ctx = c.tokens.input + c.tokens.cacheRead + c.tokens.cacheWrite;
        contextMax = Math.max(contextMax, ctx);
        heavyCalls += ctx > HEAVY_CONTEXT ? 1 : 0;
      }
      const last = inWindow[inWindow.length - 1] as Call;
      out.push({
        session,
        project,
        thread: firstUser === null ? null : threadOf(firstUser),
        model: last.model,
        calls: inWindow.length,
        tokens,
        weighted: weigh(tokens),
        contextNow: last.tokens.input + last.tokens.cacheRead + last.tokens.cacheWrite,
        contextMax,
        heavyCalls,
      });
    }
  }
  return out.sort((a, b) => b.weighted - a.weighted);
}
