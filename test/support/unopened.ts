import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "./start-fixtures.ts";

/** Whether this process can make a folder git can't open: root opens every folder on Linux. */
export const canHide = process.platform === "win32" || process.getuid?.() !== 0;

/**
 * Takes the system and global git config out of this process and what it spawns, leaving a global one that only names a user: on Windows a
 * `core.longpaths=true` there would win over the repository's `false`. Call it before the fixture is made, so its checkouts are written and
 * read under the same settings. Returns what restores the environment and removes that config.
 */
export function ownGitConfig(): () => void {
  const folder = mkdtempSync(join(tmpdir(), "braid-gitconfig-"));
  const config = join(folder, "gitconfig");
  writeFileSync(config, "[user]\n\tname = t\n\temail = t@example.com\n");
  const saved = ["GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM"].map((k) => [k, process.env[k]] as const);
  process.env["GIT_CONFIG_GLOBAL"] = config;
  process.env["GIT_CONFIG_NOSYSTEM"] = "1";
  return () => {
    rmSync(folder, { recursive: true, force: true });
    for (const [k, v] of saved) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  };
}

/** Fails when git opens every folder under `dir` after all: the test would then pass or fail for another reason. */
function warns(dir: string): void {
  const r = spawnSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: dir, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
  assert.match(r.stderr, /^warning: could not open directory/m, "git opens the folder here");
}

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
    warns(dir);
    return { file, undo: () => {} };
  }
  const closed = join(dir, "closed");
  mkdirSync(closed);
  const file = join(closed, "new.txt");
  writeFileSync(file, "work only here");
  chmodSync(closed, 0o000);
  warns(dir);
  return { file, undo: () => chmodSync(closed, 0o700) };
}
