// What the last whole-project `braid clean --yes` kept (0088/H): `.braid/leftovers.json` in the main checkout. The board's hourly sweep and the
// user's own run write it; a dry run writes nothing (it hands the same report to its caller, as `braid doctor --clean` asks). The board and
// `braid doctor` read it, so neither walks a folder or asks T3 to show the leftovers. Local state, like `.braid/clean-sweep.json`.
import { readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Storage } from "./artifacts.js";
import { ensureStateDir, mainCheckout, renameRetry } from "./state.js";

/** A folder clean kept: a worktree of a finished, unrecorded or still running thing, or an orphan folder. */
export interface Leftover {
  readonly path: string;
  readonly item: string | null;
  readonly why: string;
  readonly orphan: boolean;
  /** Kept because its work goes on (a thread holds it, its item isn't finished): in use, not a leftover. */
  readonly active?: boolean;
  /** Its size, when measured. */
  readonly bytes?: number;
}

export interface CleanReport {
  /** When the run ended, ISO. */
  readonly at: string;
  readonly folders: readonly Leftover[];
  /** The folders worktrees live in: the braid worktree folder and the folders T3 makes checkouts in. */
  readonly homes: readonly string[];
  /** The artifact and NuGet sizes, when the run had `~/.braid` (the CLI's). */
  readonly storage?: Storage;
  /** What the artifact prune did (or would). */
  readonly artifacts?: { readonly removed: number; readonly kept: number; readonly bytes: number };
}

export const leftoversFile = (root: string): string => join(mainCheckout(root), ".braid", "leftovers.json");

export function writeLeftovers(root: string, r: CleanReport): void {
  const file = leftoversFile(root);
  ensureStateDir(dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(r, null, 1)}\n`);
  renameRetry(tmp, file);
}

const parse = (text: string): CleanReport | null => {
  const r = JSON.parse(text) as Partial<CleanReport>;
  const whole = typeof r.at === "string" && Array.isArray(r.folders) && r.folders.every(isLeftover) && Array.isArray(r.homes) && r.homes.every((h) => typeof h === "string") && (r.storage === undefined || isStorage(r.storage));
  return whole ? (r as CleanReport) : null;
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isLeftover = (v: unknown): boolean => isObj(v) && typeof v["path"] === "string" && typeof v["why"] === "string" && (v["item"] === null || typeof v["item"] === "string") && (v["bytes"] === undefined || typeof v["bytes"] === "number");
const isMeasured = (v: unknown): boolean => isObj(v) && typeof v["bytes"] === "number" && typeof v["unmeasured"] === "number";
const isStorage = (v: unknown): boolean => isObj(v) && isMeasured(v["project"]) && isMeasured(v["machine"]) && isMeasured(v["nuget"]);

/** The last record; null when there is none or it can't be read. */
export function readLeftovers(root: string): CleanReport | null {
  try {
    return parse(readFileSync(leftoversFile(root), "utf8"));
  } catch {
    return null;
  }
}

/** The same, without blocking (the board). */
export async function readLeftoversAsync(file: string): Promise<CleanReport | null> {
  try {
    return parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}
