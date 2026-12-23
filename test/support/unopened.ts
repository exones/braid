import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { git } from "./start-fixtures.ts";

/** Whether this process can make a folder git can't open: root opens every folder on Linux. */
export const canHide = process.platform === "win32" || process.getuid?.() !== 0;

/**
 * Puts a new file under `dir`, a checkout of the repository at `root`, in a folder git can't open, so `git status` and `git add` only warn and
 * leave the file out: on Windows a path past 260 characters with `core.longpaths=false`, elsewhere a folder without read permission.
 * Returns the file and what lets the folder be read and removed again.
 */
export function hidden(root: string, dir: string): { readonly file: string; readonly undo: () => void } {
  if (process.platform === "win32") {
    git(root, "config", "core.longpaths", "false");
    const deep = join(dir, ...Array.from({ length: 6 }, () => "d".repeat(50)));
    mkdirSync(deep, { recursive: true });
    const file = join(deep, "new.txt");
    writeFileSync(file, "work only here");
    return { file, undo: () => {} };
  }
  const closed = join(dir, "closed");
  mkdirSync(closed);
  const file = join(closed, "new.txt");
  writeFileSync(file, "work only here");
  chmodSync(closed, 0o000);
  return { file, undo: () => chmodSync(closed, 0o700) };
}
