// The Claude Code settings that decide what a long agent wait costs, read for the board's warning (docs/board.md, "Claude wait settings").
// Read-only: nothing is written, a missing, unreadable or invalid file is skipped with a note.
//
// Skipped on purpose: managed (enterprise) settings, `--settings` flags on the command line, and the folder trust Claude Code asks for before it
// applies a project file's `env`. The board cannot see how an agent thread was started, so it reads what a plain `claude` start in the project would.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { readModelLines } from "./limits.js";

/**
 * What braid needs, with the one-line why of each. Agents run the gate in the foreground for up to 30 minutes.
 * A foreground limit below that moves the command to the background, and background-completion wakes have killed T3 sessions.
 */
export const WAIT_NEEDS = {
  bashMaxTimeoutMs: 1_800_000,
  bashWhy: "a foreground command longer than this limit moves to the background, and background-completion wakes have killed T3 sessions",
  subagentCacheTtl: "1h",
  ttlWhy: "a subagent waiting longer than 5 minutes re-caches its whole context at full price",
} as const;

/** Claude Code's defaults when nothing sets the value. */
export const CLAUDE_DEFAULTS = { bashMaxTimeoutMs: 600_000, subagentCacheTtl: "5m" } as const;

export const BASH_VAR = "BASH_MAX_TIMEOUT_MS";
export const TTL_VAR = "CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL";
export const TTL_KEY = "subagentPromptCacheTtl";

/** A value and where it came from: a settings file path, `env` (the process environment) or `default`. */
export interface Found<T> {
  readonly value: T;
  readonly source: string;
}

export interface ClaudeWaitSettings {
  readonly bashMaxTimeoutMs: Found<number>;
  readonly subagentCacheTtl: Found<string>;
  /** Quiet notes: a file that could not be read or parsed, a value that is not usable. */
  readonly notes: readonly string[];
}

interface Loaded {
  readonly path: string;
  readonly env: Readonly<Record<string, unknown>>;
  readonly json: Readonly<Record<string, unknown>>;
}

function load(path: string, notes: string[]): Loaded | null {
  if (!existsSync(path)) {
    return null;
  }
  try {
    const json: unknown = JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, ""));
    if (typeof json !== "object" || json === null || Array.isArray(json)) {
      notes.push(`${path} is not a JSON object; skipped`);
      return null;
    }
    const obj = json as Record<string, unknown>;
    const env = obj["env"];
    if (env !== undefined && (typeof env !== "object" || env === null || Array.isArray(env))) {
      notes.push(`${path}: env is not an object; its env is skipped`);
      return { path, env: {}, json: obj };
    }
    return { path, env: (env ?? {}) as Record<string, unknown>, json: obj };
  } catch (e) {
    notes.push(`${path} could not be read (${e instanceof SyntaxError ? "invalid JSON" : "unreadable"}); skipped`);
    return null;
  }
}

/**
 * The effective values, as Claude Code's docs order them (code.claude.com/docs/en/settings, env-vars, settings-reference):
 * settings files, project local over shared project over user (`$CLAUDE_CONFIG_DIR`, else `~/.claude`). A settings `env` block replaces the
 * process environment ("in most sessions"), so a variable comes from the files' `env` first and from the process environment after them.
 * `subagentPromptCacheTtl` ranks below its variable (`CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`), above the default.
 */
export function readClaudeWaitSettings(root: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): ClaudeWaitSettings {
  const notes: string[] = [];
  const configDir = env["CLAUDE_CONFIG_DIR"] !== undefined && env["CLAUDE_CONFIG_DIR"] !== "" ? env["CLAUDE_CONFIG_DIR"] : join(home, ".claude");
  const files = [join(root, ".claude", "settings.local.json"), join(root, ".claude", "settings.json"), join(configDir, "settings.json")].flatMap((p) => load(p, notes) ?? []);

  /** A variable: the files' `env` blocks in order, then the process environment. */
  const variable = (name: string): Found<string> | null => {
    for (const f of files) {
      const v = f.env[name];
      if (typeof v === "string" || typeof v === "number") {
        return { value: String(v), source: f.path };
      }
    }
    const v = env[name];
    return v === undefined || v === "" ? null : { value: v, source: "env" };
  };

  const timeout = variable(BASH_VAR);
  let bash: Found<number> = { value: CLAUDE_DEFAULTS.bashMaxTimeoutMs, source: "default" };
  if (timeout !== null) {
    const n = Number(timeout.value);
    if (Number.isFinite(n) && n > 0) {
      bash = { value: n, source: timeout.source };
    } else {
      notes.push(`${BASH_VAR} is "${timeout.value}" (${timeout.source}), not a number of milliseconds; read as the default`);
    }
  }

  const valid = (v: unknown): v is "5m" | "1h" => v === "5m" || v === "1h";
  let ttl: Found<string> = { value: CLAUDE_DEFAULTS.subagentCacheTtl, source: "default" };
  const fromVar = variable(TTL_VAR);
  const keyFile = files.find((f) => valid(f.json[TTL_KEY]));
  if (fromVar !== null && valid(fromVar.value)) {
    ttl = fromVar;
  } else {
    if (fromVar !== null) {
      notes.push(`${TTL_VAR} is "${fromVar.value}" (${fromVar.source}), not 5m or 1h; ignored`);
    }
    if (keyFile !== undefined) {
      ttl = { value: String(keyFile.json[TTL_KEY]), source: keyFile.path };
    }
  }
  return { bashMaxTimeoutMs: bash, subagentCacheTtl: ttl, notes };
}

/** One warning per setting that is lower than braid needs, each naming the setting, its value and source, what to set and why. */
export function waitWarnings(s: ClaudeWaitSettings): string[] {
  const out: string[] = [];
  const notes = s.notes.length === 0 ? "" : ` (${s.notes.join("; ")})`;
  if (s.bashMaxTimeoutMs.value < WAIT_NEEDS.bashMaxTimeoutMs) {
    out.push(`Claude Code ${BASH_VAR} is ${s.bashMaxTimeoutMs.value} (${s.bashMaxTimeoutMs.source}); braid agents wait up to ${WAIT_NEEDS.bashMaxTimeoutMs} ms for the gate. Set "env": { "${BASH_VAR}": "${WAIT_NEEDS.bashMaxTimeoutMs}" } in a Claude Code settings.json. Why: ${WAIT_NEEDS.bashWhy}.${notes}`);
  }
  if (s.subagentCacheTtl.value !== WAIT_NEEDS.subagentCacheTtl) {
    out.push(`Claude Code ${TTL_KEY} is ${s.subagentCacheTtl.value} (${s.subagentCacheTtl.source}). Set "${TTL_KEY}": "${WAIT_NEEDS.subagentCacheTtl}" in a Claude Code settings.json. Why: ${WAIT_NEEDS.ttlWhy}.${out.length === 0 ? notes : ""}`);
  }
  return out;
}

/**
 * Whether BRAID.md `models` names a Claude provider: an instance name or a model that starts with `claude`, any case
 * (instances are named like `Claude_Everix`, models like `claude-opus-5-5`). No BRAID.md or no models: false.
 */
export function usesClaude(root: string): boolean {
  try {
    return readModelLines(root).some((l) => /^claude/i.test(l.instanceId) || /^claude/i.test(l.model ?? ""));
  } catch {
    return false;
  }
}

/** The board's warnings for a project: none unless a Claude provider is in `models`. */
export function claudeWaitWarnings(root: string, env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string[] {
  return usesClaude(root) ? waitWarnings(readClaudeWaitSettings(root, env, home)) : [];
}
