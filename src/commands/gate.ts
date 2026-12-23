// `braid gate`: BRAID.md's `gate` command (the worker gate, or with `--braid` the braid gate), or the command after `--`, under a machine-wide limit of two at
// once. Each running gate holds one of two slot files in the braid home (`gate-1.lock`, `gate-2.lock`); a slot is taken over once both `braid gate` and the
// command it started are gone.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { constants } from "node:os";
import { basename, join } from "node:path";
import { noFsmonitorEnv } from "../braids/gitio.js";
import { repoNameOf } from "../braids/repo.js";
import { renameRetry, takeOverStale } from "../braids/state.js";
import { braidHome } from "../notify/config.js";
import { UsageError } from "./usage-error.js";

/** The exit code when no slot was got: at once with `--no-wait`, else when the wait ends (EX_TEMPFAIL: try again later). */
export const BUSY_EXIT = 75;

const SLOTS = [1, 2] as const;
const POLL_MS = 1000;
/** How long a run waits for a slot: well inside the 30 minutes after which an agent's shell tool gives up on a command. */
const WAIT_MS = 10 * 60_000;
/** How long a slot file without a readable holder counts as one being written. */
const UNREADABLE_MS = 30_000;
/** How long after a lookup of a dead shell's children that gave no answer the next one starts: the machine is loaded then. */
const LOOKUP_AGAIN_MS = 30_000;

interface Holder {
  readonly pid: number;
  readonly project: string;
  readonly worktree: string;
  readonly since: string;
  /** The process id of the command it started; absent until then, and in files of versions before 0192. */
  readonly command?: number;
}

function slotFile(home: string, slot: number): string {
  return join(home, `gate-${slot}.lock`);
}

/** Which gate: `worker` runs before any PR a worker opens, `braid` before a braid branch's PR into main. */
export type GateKind = "worker" | "braid";

/**
 * The command BRAID.md's front matter names for the `kind` gate: the single-line form (`gate: <command>`) is both
 * gates; the section form (`gate:` with indented `worker:` and `braid:`) names each. Surrounding quotes are dropped and
 * `none` is returned as is. Null when it names none for `kind`.
 */
export function gateValue(front: string, kind: GateKind): string | null {
  const clean = (v: string): string => v.trim().replace(/^(["'])(.*)\1$/, "$2");
  const lines = front.split(/\r?\n/);
  const at = lines.findIndex((l) => /^gate:/.test(l));
  if (at < 0) {
    return null;
  }
  const inline = clean((lines[at] ?? "").slice("gate:".length));
  if (inline !== "") {
    return inline;
  }
  for (const line of lines.slice(at + 1)) {
    if (/^\S/.test(line)) {
      break;
    }
    const key = /^\s+(worker|braid):(.*)$/.exec(line);
    if (key !== null && key[1] === kind) {
      const value = clean(key[2] ?? "");
      return value === "" ? null : value;
    }
  }
  return null;
}

/** The `kind` gate command of BRAID.md's front matter; null when it is `none`. */
function gateCommandOf(root: string, kind: GateKind): string | null {
  let text = "";
  try {
    text = readFileSync(join(root, "BRAID.md"), "utf8").replace(/^﻿/, "");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  const command = gateValue(front, kind);
  if (command === null) {
    throw new UsageError(`braid gate: ${join(root, "BRAID.md")} names no ${kind === "braid" ? "braid gate (gate: with braid:)" : "gate"} in its front matter`);
  }
  return /^none$/i.test(command) ? null : command;
}

function readHolder(file: string): Holder | null {
  try {
    const holder = JSON.parse(readFileSync(file, "utf8")) as Holder;
    return Number.isInteger(holder.pid) && holder.pid > 0 ? holder : null;
  } catch {
    return null;
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The children of dead shells, by the shell's process id: a dead shell starts no more, so one look is enough. */
const orphans = new Map<number, readonly number[]>();
/** When to ask again for the children of a shell whose lookup gave no answer. */
const askAgain = new Map<number, number>();

/**
 * The processes the dead process `pid` left running, on Windows: killing `braid gate` there ends its direct child, the
 * shell, too (Node.js ties the two together), but not what the shell started, which keeps the shell's id as its parent.
 * Null while there is no answer (too slow, or failed): they may still run.
 */
function orphansOf(pid: number, since: string): readonly number[] | null {
  const known = orphans.get(pid);
  if (known !== undefined) {
    return known;
  }
  if (Date.now() < (askAgain.get(pid) ?? 0)) {
    return null;
  }
  // Only those started since: an older process can name a parent whose id was reused.
  const from = Date.parse(since) || 0;
  const script = `$ErrorActionPreference = 'Stop'; (Get-CimInstance Win32_Process -Filter 'ParentProcessId=${pid}' | Where-Object { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() -ge ${from} }).ProcessId`;
  const asked = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", timeout: 20_000, windowsHide: true });
  // Without PowerShell there is never an answer, so the slot counts as free.
  if (asked.status !== 0 && (asked.error as NodeJS.ErrnoException | undefined)?.code !== "ENOENT") {
    askAgain.set(pid, Date.now() + LOOKUP_AGAIN_MS);
    return null;
  }
  const found = (asked.stdout ?? "").split(/\s+/).map(Number).filter((p) => p > 0);
  orphans.set(pid, found);
  return found;
}

/** The process that keeps the holder's slot: `braid gate`, else the command it started; null when both are gone. */
function keeper(holder: Holder): number | null {
  if (alive(holder.pid)) {
    return holder.pid;
  }
  const { command } = holder;
  if (command === undefined || !Number.isInteger(command) || command <= 0) {
    return null;
  }
  if (alive(command)) {
    return command;
  }
  if (process.platform !== "win32") {
    return null;
  }
  const left = orphansOf(command, holder.since);
  return left === null ? command : (left.find(alive) ?? null);
}

/** Whether the slot's holder and its command are gone; false when the slot was just released. */
function abandoned(file: string): boolean {
  const holder = readHolder(file);
  if (holder !== null) {
    return keeper(holder) === null;
  }
  try {
    return Date.now() - statSync(file).mtimeMs > UNREADABLE_MS;
  } catch {
    return false;
  }
}

/** Takes a free or abandoned slot for `holder`; null when both are held. */
function takeSlot(home: string, holder: Holder): string | null {
  for (const slot of SLOTS) {
    const file = slotFile(home, slot);
    for (;;) {
      try {
        writeFileSync(file, `${JSON.stringify(holder)}\n`, { flag: "wx" });
        return file;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== "EEXIST" && code !== "EPERM") {
          throw error;
        }
        if (!abandoned(file) || !takeOverStale(file, UNREADABLE_MS, abandoned)) {
          break;
        }
      }
    }
  }
  return null;
}

function holders(home: string): string {
  return SLOTS.map((slot) => {
    const h = readHolder(slotFile(home, slot));
    if (h === null) {
      return "";
    }
    const pid = keeper(h) ?? h.pid;
    return `  ${h.project} (${h.worktree}) since ${h.since}, pid ${pid}${pid === h.pid ? "" : " (its command; its braid gate is gone)"}\n`;
  }).join("");
}

function release(file: string): void {
  if (readHolder(file)?.pid === process.pid) {
    try {
      unlinkSync(file);
    } catch {
      // gone already
    }
  }
}

/**
 * SIGTERM to `pid` and everything under it, deepest first: a shell doesn't pass its signal on. POSIX only
 * (Windows delivers no SIGTERM to catch).
 */
function terminate(pid: number): void {
  const children = new Map<number, number[]>();
  for (const line of (spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" }).stdout ?? "").split("\n")) {
    const [child, parent] = line.trim().split(/\s+/).map(Number);
    if (child !== undefined && parent !== undefined) {
      children.set(parent, [...(children.get(parent) ?? []), child]);
    }
  }
  const tree = [pid];
  for (const p of tree) {
    tree.push(...(children.get(p) ?? []));
  }
  for (const p of tree.reverse()) {
    try {
      process.kill(p, "SIGTERM");
    } catch {
      // already gone
    }
  }
}

/**
 * `words` as one cmd.exe line, each word quoted and the characters cmd.exe acts on escaped, for words `refuseUnsafe` let through:
 * they reach the named program unchanged. A batch file that passes them on with `call`, or that turns on delayed expansion, may still change them.
 */
function cmdLine(words: readonly string[]): string {
  const [program = "", ...args] = words;
  const word = (w: string): string => `"${w.replace(/(\\+)$/, "$1$1")}"`.replace(/[()\][!^"`<>&|;, *?]/g, "^$&");
  return [/^[\w.:\\-]+$/.test(program) ? program : `"${program}"`, ...args.map(word)].join(" ");
}

/**
 * Refuses, on Windows, the characters with which part of a command could run as another one: a percent sign (cmd.exe expands
 * `%NAME:old=new%` whatever is escaped), a double quote (it ends the quoting where a batch file forwards its arguments) and a line break (it ends the line).
 */
function refuseUnsafe(words: readonly string[]): void {
  const found = process.platform === "win32" ? /["%\r\n]/.exec(words.join(" "))?.[0] : undefined;
  if (found !== undefined) {
    const name = found === '"' ? "a double quote" : found === "%" ? "a percent sign" : "a line break";
    throw new UsageError(`braid gate: the command has ${name}, which can't be passed on safely on Windows; nothing was run. Put the command in a script file and run that file`);
  }
}

/** Starts a shell line (BRAID.md's gate) or a command given as words. On Windows words go through cmd.exe too: `npm` is a batch file there. */
function start(command: string | readonly string[], root: string): ChildProcess {
  if (typeof command === "string") {
    return spawn(command, { cwd: root, shell: true, stdio: "inherit", env: noFsmonitorEnv() });
  }
  return process.platform === "win32"
    ? spawn(cmdLine(command), { cwd: root, shell: true, stdio: "inherit", env: noFsmonitorEnv() })
    : spawn(command[0] ?? "", command.slice(1), { cwd: root, stdio: "inherit", env: noFsmonitorEnv() });
}

/**
 * Runs `command` in `root` with this process's input and output, tells `started` its process id, and returns its exit code. Ctrl+C reaches the
 * command by itself (same console or process group), so braid only stays alive until it ends and the slot can be
 * released; a SIGTERM sent to braid alone ends the command's whole process tree.
 */
function execute(command: string | readonly string[], root: string, started: (pid: number) => void): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = start(command, root);
    if (child.pid !== undefined) {
      started(child.pid);
    }
    const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"];
    const onSignal = (signal: NodeJS.Signals): void => {
      if (signal === "SIGTERM" && child.pid !== undefined) {
        terminate(child.pid);
      }
    };
    for (const s of signals) {
      process.on(s, onSignal);
    }
    const detach = (): void => {
      for (const s of signals) {
        process.off(s, onSignal);
      }
    };
    child.on("error", (error) => {
      detach();
      reject(new UsageError(`braid gate: can't run ${typeof command === "string" ? command : command.join(" ")} (${error.message})`));
    });
    child.on("close", (code, signal) => {
      detach();
      resolve(code ?? 128 + (signal === null ? 0 : constants.signals[signal]));
    });
  });
}

const USAGE = "usage: braid gate [--braid] [--no-wait], or braid gate [--no-wait] -- <command> [<argument>...] (where PowerShell runs braid.ps1, quote the '--': it drops a bare one)";

/** What to run: the words after `--`, else BRAID.md's gate (null: that gate is `none`). */
function commandOf(root: string, options: readonly string[], words: readonly string[] | null): string | readonly string[] | null {
  if (options.some((a) => a !== "--no-wait" && a !== "--braid") || (words !== null && (words.length === 0 || options.includes("--braid")))) {
    throw new UsageError(USAGE);
  }
  refuseUnsafe(words ?? []);
  return words ?? gateCommandOf(root, options.includes("--braid") ? "braid" : "worker");
}

/** `waitMs`: how long to wait for a slot; the tests shorten it. */
export async function gateCommand(root: string, args: readonly string[], home: string = braidHome(), waitMs: number = WAIT_MS): Promise<number> {
  const at = args.indexOf("--");
  const options = at < 0 ? args : args.slice(0, at);
  const command = commandOf(root, options, at < 0 ? null : args.slice(at + 1));
  if (command === null) {
    process.stdout.write(`braid gate: the ${options.includes("--braid") ? "braid" : "worker"} gate in BRAID.md is none; nothing to run\n`);
    return 0;
  }
  mkdirSync(home, { recursive: true });
  const me = { pid: process.pid, project: repoNameOf(root) ?? basename(root), worktree: root };
  let holder: Holder = { ...me, since: "" };
  const take = (): string | null => takeSlot(home, (holder = { ...me, since: new Date().toISOString() }));
  let slot = take();
  if (slot === null) {
    const noWait = options.includes("--no-wait");
    process.stderr.write(`braid gate: both gate slots are held${noWait ? "" : "; waiting for one"}:\n${holders(home)}`);
    if (noWait) {
      return BUSY_EXIT;
    }
    const end = Date.now() + waitMs;
    while (slot === null) {
      if (Date.now() >= end) {
        process.stderr.write(`braid gate: no gate slot after ${waitMs / 60_000} minutes, so nothing was started; run the same command once more. Still held by:\n${holders(home)}`);
        return BUSY_EXIT;
      }
      await new Promise((done) => setTimeout(done, POLL_MS));
      slot = take();
    }
    process.stderr.write("braid gate: got a slot, running the gate\n");
  }
  const file = slot;
  try {
    return await execute(command, root, (pid) => {
      // Through a rename, so no other run reads the slot file empty.
      const next = `${file}.${process.pid}.tmp`;
      try {
        writeFileSync(next, `${JSON.stringify({ ...holder, command: pid })}\n`);
        renameRetry(next, file);
      } catch {
        // the slot stays held through this process alone
        rmSync(next, { force: true });
      }
    });
  } finally {
    release(file);
  }
}
