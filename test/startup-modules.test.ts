// The startup floor (0152/B): `braid --version` and `braid help` load a handful of modules, not the whole CLI. A command
// module imported at the top of src/cli.ts, or a heavy import in one of the light modules it loads (commands/usage-error.ts,
// commands/args.ts, trace/event-kind.ts, ...), puts the 165 modules back and the 0.3 s it costs; this test fails then.
// A count above its ceiling is a reason to move the import into the command's own branch, not to raise the ceiling.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const register = fileURLToPath(new URL("./support/module-trace-register.mjs", import.meta.url));

function loaded(args: string[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), "braid-startup-modules-"));
  try {
    const out = join(dir, "modules.txt");
    const r = spawnSync(process.execPath, ["--import", pathToFileURL(register).href, cli, ...args], { encoding: "utf8", cwd: dir, env: { ...process.env, MODULE_TRACE_OUT: out } });
    assert.notEqual(r.status, null, r.stderr);
    return readFileSync(out, "utf8").split("\n").filter(Boolean);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Measured on 0152/B: cli.js, usage-error, thread-flags, event-kind, nochange, version; 0100/C added node-check.
const CEILING = 7;

for (const args of [["--version"], ["help"]]) {
  test(`braid ${args.join(" ")} loads at most ${CEILING} modules`, () => {
    const modules = loaded(args);
    assert.ok(modules.includes("cli.js"), `the hook saw no module: ${modules.join(", ")}`);
    assert.ok(modules.length <= CEILING, `braid ${args.join(" ")} loaded ${modules.length} modules (at most ${CEILING}): ${modules.join(", ")}`);
  });
}

test("the module list fails on a command that loads more", () => {
  // The same check on a command that must load its module: a count of 6 would be the hook seeing nothing.
  assert.ok(loaded(["limits"]).length > CEILING);
});
