import "./support/git-pin.ts";
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { basename } from "node:path";
import { test } from "node:test";
import { load, repo } from "./support/start-fixtures.ts";

// 0097/M: `braid new` asks neither GitHub nor T3. Every way to start a process is watched, so a call of either fails the test.

/* eslint-disable @typescript-eslint/no-explicit-any */
const Edit: any = await load("../../dist/commands/edit.js");

test("braid new starts no gh and no t3 process", async () => {
  const { root } = repo();
  const called: string[] = [];
  const real = { spawnSync: childProcess.spawnSync, spawn: childProcess.spawn, execFile: childProcess.execFile, execFileSync: childProcess.execFileSync };
  const watched = (f: any) => (command: string, ...rest: any[]) => {
    const words = [command, ...(Array.isArray(rest[0]) ? rest[0] : [])];
    if (words.slice(0, 2).some((w) => /^(gh|t3)(\.(exe|cmd|mjs|js))?$/.test(basename(String(w))))) {
      called.push(words.join(" "));
      throw new Error(`braid new called ${command}`);
    }
    return f(command, ...rest);
  };
  for (const [name, f] of Object.entries(real)) {
    (childProcess as any)[name] = watched(f);
  }
  syncBuiltinESMExports();
  try {
    await Edit.newBraid(root, ["A title"]);
    // The watch itself: it sees a call of either.
    assert.throws(() => childProcess.spawnSync("gh", ["--version"]), /braid new called gh/);
  } finally {
    Object.assign(childProcess, real);
    syncBuiltinESMExports();
  }
  assert.deepEqual(called, ["gh --version"]);
});
