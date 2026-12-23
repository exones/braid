// What the artifact prune deleted (0088/H): `.braid/pruned-artifacts.json` in the main checkout, each entry with its item, size and time, for 30
// days. The board's hourly sweep deletes with nobody watching, so `braid doctor` shows the last ones. Local state, like `.braid/leftovers.json`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ensureStateDir, locked, mainCheckout, renameRetry } from "./state.js";

export const PRUNED_KEEP_DAYS = 30;

export interface Pruned {
  /** The entry's name under `~/.braid/artifacts/<repo>/`. */
  readonly name: string;
  readonly item: string;
  readonly bytes: number;
  /** ISO. */
  readonly at: string;
  /** How many cited files of it stayed. */
  readonly kept: number;
  /** Why part of it, or all, is still there. */
  readonly failed?: string;
  /** Written before the deletion and dropped after it: an entry that still has it is of a run that was stopped half-way (0088/O). */
  readonly going?: true;
}

export const prunedFile = (root: string): string => join(mainCheckout(root), ".braid", "pruned-artifacts.json");

const isPruned = (p: Partial<Pruned> | null): p is Pruned =>
  p !== null && typeof p === "object" && typeof p.name === "string" && typeof p.item === "string" && typeof p.bytes === "number" && typeof p.at === "string" && !Number.isNaN(Date.parse(p.at)) && typeof p.kept === "number";

/** The record is there but can't be read: its message names the file and what to do. Local output only: it holds a path. */
export class DamagedRecord extends Error {
  constructor(file: string) {
    super(`the record of deletions ${file} can't be read, so nothing is deleted: check it, then rename or remove it; the earlier entries are lost with it`);
  }
}

/** What the file holds; none when there is no file. Throws `DamagedRecord` when it can't be read or isn't a list. */
function read(file: string): Pruned[] {
  let list: unknown;
  try {
    list = JSON.parse(readFileSync(file, "utf8")) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw new DamagedRecord(file);
  }
  if (!Array.isArray(list)) {
    throw new DamagedRecord(file);
  }
  return list.filter(isPruned);
}

/** What to say when the record is there but can't be read; null otherwise. */
export function damagedRecord(root: string): string | null {
  try {
    read(prunedFile(root));
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

/** The deleted entries, newest first; none when the file is missing or can't be read. */
export function readPruned(root: string): Pruned[] {
  try {
    return read(prunedFile(root));
  } catch {
    return [];
  }
}

/**
 * Adds one entry and drops those older than `PRUNED_KEEP_DAYS`. Two earlier entries of the same name are replaced: the same run's own (same `at`),
 * and one of a run stopped half-way, whose deletion this run finishes; what that one listed counts, as it held the rest too. Throws when it can't be written, or when what is there can't be read (writing would lose it).
 */
export function recordPruned(root: string, p: Pruned): void {
  const file = prunedFile(root);
  const since = Date.parse(p.at) - PRUNED_KEEP_DAYS * 86_400_000;
  locked(
    file,
    () => {
      const tmp = `${file}.${process.pid}.tmp`;
      const all = read(file);
      const same = all.filter((q) => q.name === p.name && (q.at === p.at || q.going === true));
      const bytes = p.failed === undefined ? Math.max(p.bytes, ...same.map((q) => q.bytes)) : p.bytes;
      const earlier = all.filter((q) => !same.includes(q) && Date.parse(q.at) >= since);
      writeFileSync(tmp, `${JSON.stringify([{ ...p, bytes }, ...earlier], null, 1)}\n`);
      renameRetry(tmp, file);
    },
    "the record of pruned artifacts",
    ensureStateDir,
  );
}
