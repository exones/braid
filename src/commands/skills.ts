// `braid skills install` (0100/A): copies the braid skills the package holds into the skills folder of each agent found on this machine
// and into braid's own folder: every target is checked before anything is copied, a folder braid didn't install is left alone without
// --force, each skill is stamped and swapped in one move, and a stamped skill that is gone is removed. scripts/Install-Skills.ps1 installs
// a Git ref's skills through it (0100/E): --from names their folder, and a stamp a skill there already has (the ref and commit) is kept.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { accessSync, constants, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renameRetry } from "../braids/state.js";
import { readVersion } from "../version.js";
import { UsageError } from "./usage-error.js";

export const STAMP = ".braid-install.json";
const SKILL_NAME = /^braid(-[a-z0-9-]+)?$/;
const USAGE = "usage: braid skills install [--from <folder>] [--target <folder>] [--force]";

/** The folder of the installed package: the one that holds package.json, dist/ and .agents/. */
export const packageRoot = (): string => fileURLToPath(new URL("../../", import.meta.url));

/** `.gemini` also holds Antigravity's folders; with nothing else in it, no Gemini CLI has used it. */
function usedByGeminiCli(home: string): boolean {
  try {
    const entries = readdirSync(join(home, ".gemini"));
    return entries.length === 0 || entries.some((e) => e !== "config" && !e.startsWith("antigravity"));
  } catch {
    return false;
  }
}

interface Agent {
  /** The agent's settings folders in the home folder; one of them being there counts. */
  readonly settings: readonly string[];
  readonly commands: readonly string[];
  /** Its skills folders, in the home folder. */
  readonly skills: readonly string[];
  /** Says whether the settings folder counts, instead of its being there. */
  readonly used?: (home: string) => boolean;
}

const AGENTS: readonly Agent[] = [
  { settings: [".cursor"], commands: ["cursor", "cursor-agent"], skills: [".cursor/skills"] },
  { settings: [".codex"], commands: ["codex"], skills: [".codex/skills"] },
  { settings: [".claude"], commands: ["claude"], skills: [".claude/skills"] },
  { settings: [".gemini/antigravity"], commands: ["antigravity"], skills: [".gemini/config/skills", ".gemini/antigravity/skills"] },
  { settings: [".gemini"], commands: ["gemini"], skills: [".gemini/skills"], used: usedByGeminiCli },
];

/** Whether `command` is a program on PATH. */
function onPath(command: string, env: NodeJS.ProcessEnv): boolean {
  const names = process.platform === "win32" ? [".exe", ".cmd", ".bat", ".ps1"].map((e) => `${command}${e}`) : [command];
  return (env["PATH"] ?? env["Path"] ?? "").split(delimiter).filter(Boolean).some((dir) =>
    names.some((name) => {
      try {
        const file = join(dir, name);
        accessSync(file, constants.X_OK);
        return statSync(file).isFile();
      } catch {
        return false;
      }
    }),
  );
}

/** The skills folders of the agents found on this machine, without braid's own; empty when none is found. */
export function agentTargets(home: string, env: NodeJS.ProcessEnv): string[] {
  return AGENTS.filter((a) => (a.used?.(home) ?? a.settings.some((s) => existsSync(join(home, s)))) || a.commands.some((c) => onPath(c, env))).flatMap((a) => a.skills.map((s) => join(home, s)));
}

function exists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/** The commit the package was built from, when known: npm's gitHead, or the checkout braid runs from. */
function commitOf(root: string): string | null {
  const head: unknown = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { gitHead?: unknown }).gitHead;
  if (typeof head === "string" && head !== "") {
    return head;
  }
  if (!existsSync(join(root, ".git"))) {
    return null;
  }
  const r = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", windowsHide: true });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** Moves the folder aside and removes it, so no half-removed skill is left under its own name. */
function removeFolder(root: string, name: string): void {
  const old = join(root, `.${name}.old-${randomUUID()}`);
  renameRetry(join(root, name), old);
  rmSync(old, { recursive: true, force: true });
}

/** `stamp` null: the skill in `source` has its own. */
function install(source: string, root: string, name: string, stamp: string | null): void {
  const destination = join(root, name);
  const staging = join(root, `.${name}.new-${randomUUID()}`);
  try {
    cpSync(join(source, name), staging, { recursive: true });
    if (stamp !== null) {
      writeFileSync(join(staging, STAMP), stamp);
    }
    if (!exists(destination)) {
      renameRetry(staging, destination);
      return;
    }
    const old = join(root, `.${name}.old-${randomUUID()}`);
    renameRetry(destination, old);
    try {
      renameRetry(staging, destination);
    } catch (error) {
      renameRetry(old, destination);
      throw error;
    }
    rmSync(old, { recursive: true, force: true });
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function skillsCommand(args: readonly string[], env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string {
  const [sub, ...rest] = args;
  if (sub !== "install") {
    throw new UsageError(USAGE);
  }
  const given: string[] = [];
  let from: string | null = null;
  let force = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    const value = rest[i + 1];
    if (arg === "--force") {
      force = true;
    } else if (arg === "--from" && value && !value.startsWith("--")) {
      from = resolve(value);
      i++;
    } else if (arg === "--target" && value !== undefined && !value.startsWith("--") && value.split(delimiter).some(Boolean)) {
      given.push(...value.split(delimiter).filter(Boolean));
      i++;
    } else {
      throw new UsageError(USAGE);
    }
  }

  const root = packageRoot();
  const source = from ?? join(root, ".agents", "skills");
  const skills = existsSync(source) && statSync(source).isDirectory() ? readdirSync(source, { withFileTypes: true }).filter((e) => e.isDirectory() && SKILL_NAME.test(e.name)).map((e) => e.name).sort() : [];
  if (skills.length === 0) {
    throw new UsageError(from === null ? "this braid holds no skills (.agents/skills/braid*); install braid again" : `no braid skills (braid, braid-*) in ${from}; nothing was installed`);
  }

  let targets = given;
  if (targets.length === 0) {
    const found = agentTargets(home, env);
    if (found.length === 0) {
      throw new UsageError("no agent found (no .cursor, .codex, .claude or .gemini folder in your home folder, and none of their commands on PATH); nothing was installed. Name the skills folder: braid skills install --target <folder>");
    }
    targets = [...found, join(home, ".braid", "skills")];
  }
  const roots = [...new Set(targets.map((t) => resolve(t)))];

  // Every target is checked before anything is copied.
  for (const target of roots) {
    if (exists(target) && !statSync(target).isDirectory()) {
      throw new UsageError(`${target} is not a folder; nothing was installed`);
    }
    for (const name of skills) {
      const destination = join(target, name);
      if (!force && exists(destination) && !existsSync(join(destination, STAMP))) {
        throw new UsageError(`${destination} exists and braid did not install it; nothing was installed (--force replaces it)`);
      }
    }
  }

  const version = readVersion();
  const commit = from === null ? commitOf(root) : null;
  const stamp = `${JSON.stringify({ cliVersion: version, ...(commit === null ? {} : { commit }), installedAt: new Date().toISOString() }, null, 2)}\n`;
  const lines: string[] = [];
  for (const target of roots) {
    mkdirSync(target, { recursive: true });
    for (const name of skills) {
      install(source, target, name, from !== null && existsSync(join(source, name, STAMP)) ? null : stamp);
    }
    lines.push(`installed ${skills.join(", ")}${from === null ? ` (braid ${version})` : ""} -> ${target}`);
  }
  for (const target of roots) {
    for (const entry of readdirSync(target, { withFileTypes: true })) {
      if (entry.isDirectory() && SKILL_NAME.test(entry.name) && !skills.includes(entry.name) && existsSync(join(target, entry.name, STAMP))) {
        removeFolder(target, entry.name);
        lines.push(`removed ${entry.name}, no longer a braid skill -> ${target}`);
      }
    }
  }
  return `${lines.join("\n")}\n`;
}
