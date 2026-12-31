// The board's clean sweep (0088/G, docs/board.md "Clean sweep"). Signed in to T3, the acting board runs the whole-project `braid clean --yes`
// by itself for each project it acts for, at most once an hour (`SWEEP_EVERY_MS`, counted from the start of the last sweep, kept in
// `.braid/clean-sweep.json` so a restarted board doesn't sweep again at once). The sweep is a child process the board never waits for: the
// wake step only starts it, one at a time over every project, and reads its count when it ends. Signed out it starts nothing: an unrecorded
// T3 checkout, a recorded child's or an orphan folder needs T3 to rule out a thread in it, and a sweep that removes only the rest is left to
// the user's own `braid clean --yes`. It is off unless BRAID.md has `clean-sweep: on` (0088/S). An `off` in either copy of
// BRAID.md wins (0088/M), and so does a copy that can't be trusted to say it (0088/O): empty, cut off, unparsable, or with a key that looks like a
// misspelt `clean-sweep`. A project with no BRAID.md isn't swept.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gitAsync } from "../braids/gitio.js";
import { ensureStateDir, mainCheckout, renameRetry } from "../braids/state.js";
import type { McpClient } from "../t3mcp/client.js";
import type { Waker } from "./wake.js";
import { STORE_DECIDED } from "../braids/remove-worktree.js";

/** At most one sweep per project in this long. */
export const SWEEP_EVERY_MS = 60 * 60_000;
/** A sweep still running after this is stopped; the next one is due an hour after it started. */
export const SWEEP_LIMIT_MS = 30 * 60_000;

/** Whether the board sweeps a project whose BRAID.md says nothing about it: off loses nothing (D0088.3). `true` would make it on unless `clean-sweep: off`. */
const SWEEP_BY_DEFAULT: boolean = false;
/** What `sweepOff` says of a project that didn't turn it on. That is no fault, so the board doesn't warn. */
export const SWEEP_NOT_ON = "the default; clean-sweep: on in BRAID.md's front matter turns it on";

/**
 * What a BRAID.md's `clean-sweep:` lines say, the key in any case, quoted or not: on, off, nothing (null), or the value braid doesn't know.
 * `off` and an unknown value count on every line of the file, and win, so a key given twice or a merge conflict never sweeps what a line says
 * not to. `on` counts only as a top-level key of the front matter (0088/U), so an example, a comment or a nested or block line turns nothing on.
 */
function sweepSetting(braidMd: string): boolean | null | { readonly unknown: string } {
  let says: boolean | null = null;
  for (const match of braidMd.matchAll(/^\uFEFF?[ \t]*(["']?)clean-sweep\1[ \t]*:(.*)$/gim)) {
    const raw = (match[2] ?? "").trim();
    const value = raw.replace(/^(["'])(.*)\1$/, "$2");
    if (value !== "on" && value !== "off") {
      return { unknown: raw };
    }
    if (value === "off") {
      says = false;
    }
  }
  if (says === null) {
    // An unindented line between the `---` lines is a top-level key: deeper lines are a nested map's or a block text's.
    const lines = linesOf(braidMd);
    says = lines.slice(1, Math.max(closing(lines), 0)).some((l) => /^(["']?)clean-sweep\1[ \t]*:/i.test(l)) || null;
  }
  return says;
}

/** A NUL or a replacement character: not UTF-8 text (UTF-16, say), so no line in it can be trusted. */
const notText = (braidMd: string): boolean => /[\0\uFFFD]/.test(braidMd);

/** The lines of the file, a byte order mark left out. */
const linesOf = (braidMd: string): string[] => braidMd.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
/** The index of the `---` that closes the front matter; -1 when there is none. */
const closing = (lines: readonly string[]): number => (lines[0]?.trimEnd() === "---" ? lines.findIndex((l, i) => i > 0 && l.trimEnd() === "---") : -1);

/** A value cut off or broken: a quote, list or map that doesn't close on its line. */
const openValue = (v: string): boolean => /^["'[{]/.test(v) && !/^(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|\[.*\]|\{.*\})\s*(?:#.*)?$/.test(v);

/**
 * What is wrong with the front matter, or null. It is a loose reading of the YAML people write in BRAID.md: `key: value` at any depth, list items,
 * comments, and deeper lines that go on with a value. Any other line (a merge conflict's marks, prose from below a lost `---`) is wrong.
 */
function broken(braidMd: string): string | null {
  const lines = linesOf(braidMd);
  if (lines.every((l) => l.trim() === "")) {
    return "is empty";
  }
  if (lines[0]?.trimEnd() !== "---") {
    return "has no front matter";
  }
  const end = closing(lines);
  if (end === -1) {
    return "has front matter that isn't closed with ---";
  }
  let keys = 0;
  // The depth of the key or list item whose value may go on in deeper lines (a text after `|` or `>`, or a long plain one); -1: none.
  let text = -1;
  for (const [i, line] of lines.slice(1, end).entries()) {
    const depth = line.search(/\S/);
    if (depth === -1 || line[depth] === "#" || (text !== -1 && depth > text)) {
      continue;
    }
    const [, dash, key, rest] = /^\s*((?:-(?:\s+|$))*)(?:("[^"]*"|'[^']*'|[\w.-]+)\s*:)?(.*)$/.exec(line) ?? [];
    const value = (rest ?? "").trim();
    if ((dash === "" && key === undefined) || openValue(value)) {
      return `has front matter that can't be parsed (line ${i + 2})`;
    }
    keys += key === undefined ? 0 : 1;
    text = value !== "" && !/^["'[{#]/.test(value) ? depth : -1;
  }
  return keys === 0 ? "has front matter without a key" : null;
}

/** How many letters to add, drop or change to make `a` into `b`. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, c] of [...a].entries()) {
    const next = [i + 1];
    for (const [j, d] of [...b].entries()) {
      next.push(Math.min((row[j + 1] ?? 0) + 1, (next[j] ?? 0) + 1, (row[j] ?? 0) + (c === d ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/**
 * A key that looks like a misspelt `clean-sweep`, as written, or null: another separator or none, up to two letters off (two swapped are two), or
 * the right word on a line `sweepSetting` doesn't read (a list item, a no-break space beside it).
 */
function misspelt(braidMd: string): string | null {
  const lines = linesOf(braidMd);
  const end = closing(lines);
  for (const [i, line] of lines.entries()) {
    // Below the front matter only a single word counts: prose may start with "Clean sweep:".
    const key = (i < end ? /^\s*(?:-\s+)?["']?([^"'#:=]+?)["']?\s*[:=]/ : /^\s*["']?([\p{L}\p{N}\p{Pd}\p{Cf}_.]+)["']?\s*:/u).exec(line)?.[1];
    if (key !== undefined && !/^[ \t]*(["']?)clean-sweep\1[ \t]*:/i.test(line) && distance(key.toLowerCase().replace(/[^a-z]/g, ""), "cleansweep") <= 2) {
      return key;
    }
  }
  return null;
}

/** BRAID.md on `origin/<main>`: its text, undefined when that branch or the file doesn't exist, null when git can't say. */
async function originBraidMd(root: string, main: string): Promise<string | null | undefined> {
  const ref = `refs/remotes/origin/${main}`;
  const shown = await gitAsync(root, ["show", `${ref}:BRAID.md`]);
  if (shown.status === 0) {
    return shown.stdout;
  }
  // `show` answers a broken branch like a missing one. A tree that reads and lists no BRAID.md has none,
  const tree = await gitAsync(root, ["ls-tree", "--name-only", ref, "--", "BRAID.md"]);
  if (tree.status === 0) {
    return tree.stdout === "" && tree.stderr === "" ? undefined : null;
  }
  // and only a branch that doesn't exist fails this without a word.
  const there = await gitAsync(root, ["rev-parse", "--verify", "--quiet", ref]);
  return there.status === 1 && there.stderr === "" ? undefined : null;
}

/**
 * Why the board doesn't sweep this project by itself, or null when it does: BRAID.md in the main checkout, committed or not, and on
 * `origin/<main>`. Either saying `off` holds, and so does an unknown value or a copy that can't be read or trusted (`broken`, `misspelt`). A copy
 * that isn't there says nothing, but one of the two must be there: without a BRAID.md nobody could have turned the sweep off.
 */
export async function sweepOff(root: string, main: string): Promise<string | null> {
  let here: string | null | undefined;
  try {
    here = readFileSync(join(mainCheckout(root), "BRAID.md"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      here = null;
    }
  }
  let on = SWEEP_BY_DEFAULT;
  let off: string | null = null;
  let found = false;
  for (const [where, text] of [["BRAID.md", here], [`BRAID.md on origin/${main}`, await originBraidMd(root, main)]] as const) {
    if (text === undefined) {
      continue;
    }
    if (text === null || notText(text)) {
      return `${where} can't be read`;
    }
    found = true;
    const says = sweepSetting(text);
    if (typeof says === "object" && says !== null) {
      return `${where} clean-sweep: "${says.unknown}" is not on or off, so it counts as off`;
    }
    if (says === false) {
      off ??= `${where} has clean-sweep: off`;
      continue;
    }
    const damage = broken(text);
    if (damage !== null) {
      return `${where} ${damage}, so it may have lost a clean-sweep: off`;
    }
    const key = misspelt(text);
    if (key !== null) {
      const wrong = key.toLowerCase() === "clean-sweep" ? "in a list or beside a space or quote that braid doesn't read" : "which looks like a misspelt clean-sweep";
      return `${where} has "${key}", ${wrong}, so it counts as off`;
    }
    on ||= says === true;
  }
  if (!found) {
    return `there is no BRAID.md, here or on origin/${main}, to turn it on or off`;
  }
  return off ?? (on ? null : SWEEP_NOT_ON);
}

/** What one sweep ended with: the counts of its last lines and what it removed, or why it failed. */
export type SweepResult = { readonly removed: number; readonly kept: number; readonly names?: readonly string[]; /** T3's command line could not be read and its database decided. */ readonly byStore?: boolean } | { readonly failed: string };

/** Runs one sweep in `root` and resolves when it ends; the board doesn't wait for the promise. */
export type SweepRun = (root: string) => Promise<SweepResult>;

export const sweepFile = (root: string): string => join(mainCheckout(root), ".braid", "clean-sweep.json");

/** When the last sweep of the project started; null when none is recorded or the file can't be read. */
export function readLastSweep(root: string): Date | null {
  try {
    const at = (JSON.parse(readFileSync(sweepFile(root), "utf8")) as { at?: unknown }).at;
    const t = typeof at === "string" ? Date.parse(at) : Number.NaN;
    return Number.isNaN(t) ? null : new Date(t);
  } catch {
    return null;
  }
}

function writeLastSweep(root: string, at: Date): void {
  const file = sweepFile(root);
  ensureStateDir(dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ at: at.toISOString() })}\n`);
  renameRetry(tmp, file);
}

/** The counts of a clean run's output: its `worktrees:`, `orphan folders:`, `artifacts:` and `scratchpads:` lines summed; zero when it named nothing. */
export function sweepCounts(stdout: string): { readonly removed: number; readonly kept: number } {
  let removed = 0;
  let kept = 0;
  for (const m of stdout.matchAll(/^(?:worktrees|orphan folders|artifacts|scratchpads): (\d+) removed(?: \([^)\n]*\))?, (\d+) kept$/gm)) {
    removed += Number(m[1]);
    kept += Number(m[2]);
  }
  return { removed, kept };
}

/** What a clean run removed, by its `removed` lines: each item, folder and branch, a folder by its name. For the local log only. */
export function sweepNames(stdout: string): string[] {
  const lines = [...stdout.matchAll(/^removed (.+?)\r?$/gm)].map((m) => m[1] ?? "").filter((l) => !/: (?:record only|no checkout)\b/.test(l));
  return lines.map((l) =>
    l.replace(/ \([^()]*\)(?:; .*)?$/, "").replace(/(^|\b(?:worktree|checkout|folder|artifacts|scratchpad) )((?:[A-Za-z]:)?[\\/].*?)(?= and branch |$)/g, (_, what: string, path: string) => `${what}${path.split(/[\\/]/).at(-1) ?? path}`),
  );
}

/** Whether the clean run says that T3's database decided without T3's command line. */
export const sweepByStore = (stdout: string): boolean => stdout.split("\n").some((l) => l.startsWith("note: ") && l.includes(STORE_DECIDED));

/** How many removed things the log line names. */
export const SWEEP_NAMES = 10;
const named = (names: readonly string[]): string =>
  names.length === 0 ? "" : ` (removed ${names.slice(0, SWEEP_NAMES).join("; ")}${names.length > SWEEP_NAMES ? ` and ${names.length - SWEEP_NAMES} more` : ""})`;

/** `braid clean --yes` of `root` in a child process of this CLI, stopped after `SWEEP_LIMIT_MS`. */
export const cliSweep: SweepRun = (root) =>
  new Promise((resolve) => {
    const cli = fileURLToPath(new URL("../cli.js", import.meta.url));
    const child = spawn(process.execPath, [cli, "clean", "--yes"], { cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr = (stderr + d).slice(-4000)));
    const timer = setTimeout(() => child.kill(), SWEEP_LIMIT_MS);
    timer.unref();
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ failed: error.message });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ ...sweepCounts(stdout), names: sweepNames(stdout), byStore: sweepByStore(stdout) });
        return;
      }
      const last = stderr.trim().split(/\r?\n/).filter((l) => !/^(still |checking |checked |removing |asking |reading |listing |deleting |pushing |updating |waiting |measuring )/.test(l)).at(-1);
      resolve({ failed: signal !== null ? `stopped after ${SWEEP_LIMIT_MS / 60_000} minutes` : `exit ${code ?? "?"}${last === undefined ? "" : `: ${last}`}` });
    });
  });

export interface SweepOptions {
  /** `BoardSignIn.client()`: null while signed out. */
  readonly mcp: () => McpClient | null;
  /** How a sweep runs; the CLI child unless given (tests). */
  readonly run?: SweepRun;
  /** What the sweeps did; stderr unless given. */
  readonly log?: (line: string) => void;
}

/** The board step: starts a project's sweep when it is due, signed in, with no other sweep running; never waits for it. */
export function sweeper(opts: SweepOptions): Waker {
  const log = opts.log ?? ((line: string) => void process.stderr.write(`braid board: ${line}\n`));
  const run = opts.run ?? cliSweep;
  /** The project whose sweep runs now; one at a time, so the sweeps never pile up on a busy machine. */
  let busy: string | null = null;
  /** When each project's last sweep started, as this board knows it (the file is read once per project). */
  const last = new Map<string, Date | null>();
  /** When each project's BRAID.md was last read while signed out. */
  const signedOut = new Map<string, Date>();
  const offOf = (root: string, main: string): Promise<string | null> => sweepOff(root, main).catch((error: unknown) => `BRAID.md can't be read (${error instanceof Error ? error.message : String(error)})`);
  return async ({ root, good }, at, warn) => {
    if (opts.mcp() === null) {
      // Said only of a project that turned the sweep on.
      const asked = signedOut.get(root);
      if (asked === undefined || at.getTime() - asked.getTime() >= SWEEP_EVERY_MS) {
        signedOut.set(root, at);
        if ((await offOf(root, good.start.main)) === null) {
          warn("signed out of T3: the board doesn't sweep leftover checkouts (braid clean --yes) until it is signed in", "sweep signed out");
        }
      }
      return;
    }
    if (busy !== null) {
      return;
    }
    if (!last.has(root)) {
      last.set(root, readLastSweep(root));
    }
    const was = last.get(root) ?? null;
    if (was !== null && at.getTime() - was.getTime() < SWEEP_EVERY_MS) {
      return;
    }
    last.set(root, at);
    const name = basename(mainCheckout(root));
    // The slot is taken while BRAID.md is read, so another project's step can't start a sweep meanwhile.
    busy = root;
    const off = await offOf(root, good.start.main);
    if (off !== null) {
      // Asked again when the next sweep is due; `.braid/clean-sweep.json` keeps only sweeps that started.
      busy = null;
      if (off !== SWEEP_NOT_ON) {
        warn(`${name}: no clean sweep: ${off}`, `sweep off ${root} ${off}`);
      }
      return;
    }
    try {
      writeLastSweep(root, at);
    } catch (error) {
      warn(`the sweep's time (.braid/clean-sweep.json) can't be written (${error instanceof Error ? error.message : String(error)}); this board still sweeps once an hour`, "sweep memory");
    }
    void run(root)
      .catch((error: unknown): SweepResult => ({ failed: error instanceof Error ? error.message : String(error) }))
      .then((r) => {
        log("failed" in r ? `${name}: clean sweep failed (${r.failed}); trying again in an hour` : `${name}: cleaned: removed ${r.removed}, kept ${r.kept}${named(r.names ?? [])}${r.byStore === true ? `; T3 could not be read, ${STORE_DECIDED}` : ""}`);
      })
      .finally(() => {
        busy = null;
      });
  };
}
