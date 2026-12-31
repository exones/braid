// Imported first by every test file (test/git-pin.test.ts checks it), so a file run directly
// (`node --test test/<file>.test.ts`) behaves like a run through scripts/Test-Node.ps1:
//  1. git settings are pinned for this process and everything it spawns: no fsmonitor daemon per
//     temp repo, no background gc or maintenance, and the faster index options;
//  2. a temp folder made under the OS temp dir by `mkdtempSync` is removed when the process ends,
//     also when its test failed or never cleaned up (the leak check in Test-Node.ps1 relies on it);
//  3. HOME and USERPROFILE point at an empty scratch folder for this process and everything it spawns, so no
//     test reaches the user's real ~/.braid (limits.json, pace.json, projects.json) through a default path (0135);
//  4. Claude Code's temporary folder is in that scratch folder too, whatever the user's settings say: `braid clean` deletes in it (0088/X).
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const pinnedGitSettings: Readonly<Record<string, string>> = {
  "core.fsmonitor": "false",
  "gc.auto": "0",
  "maintenance.auto": "false",
  "core.fscache": "true",
  "core.preloadindex": "true",
};

/** GIT_CONFIG_COUNT/KEY/VALUE variables for `pinnedGitSettings`, keeping the entries already set in `env`. */
export function pinGitEnv(env: Record<string, string | undefined>): void {
  let n = Number(env["GIT_CONFIG_COUNT"] ?? "0");
  if (!Number.isInteger(n) || n < 0) {
    n = 0;
  }
  for (const [key, value] of Object.entries(pinnedGitSettings)) {
    let slot = -1;
    for (let i = 0; i < n; i++) {
      if (env[`GIT_CONFIG_KEY_${i}`] === key) {
        slot = i;
      }
    }
    if (slot < 0) {
      slot = n++;
    }
    env[`GIT_CONFIG_KEY_${slot}`] = key;
    env[`GIT_CONFIG_VALUE_${slot}`] = value;
  }
  env["GIT_CONFIG_COUNT"] = String(n);
}

pinGitEnv(process.env);

const made: string[] = [];
const realMkdtempSync = fs.mkdtempSync;
const base = resolve(tmpdir());

/** This process's home folder: homedir() follows HOME on Linux and USERPROFILE on Windows. */
export const scratchHome = realMkdtempSync(join(tmpdir(), "braid-home-"));
process.env["HOME"] = scratchHome;
process.env["USERPROFILE"] = scratchHome;
process.env["CLAUDE_CODE_TMPDIR"] = scratchHome;
delete process.env["CLAUDE_CONFIG_DIR"];
fs.mkdtempSync = ((prefix: string, options?: never) => {
  const path = realMkdtempSync(prefix, options) as string;
  if (typeof path === "string" && dirname(resolve(path)) === base) {
    made.push(path);
  }
  return path;
}) as typeof fs.mkdtempSync;
syncBuiltinESMExports();

// Test-Node.ps1 sets BRAID_TEST_LEAK_CHECK so a leak is reported there instead of hidden by this cleanup. The scratch
// home is this file's own folder, not a test's, so it is always removed.
process.on("exit", () => {
  try {
    fs.rmSync(scratchHome, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    // a file still held on Windows: the leak check in Test-Node.ps1 reports it
  }
  if (process.env["BRAID_TEST_LEAK_CHECK"]) {
    return;
  }
  for (const path of made) {
    try {
      fs.rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      // a file still held on Windows: the leak check in Test-Node.ps1 reports it
    }
  }
});
