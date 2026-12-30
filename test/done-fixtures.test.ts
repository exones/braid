import "./support/git-pin.ts";
// 0204/F: the scratch folder of done-fixtures.ts goes only after everything a test file does. Node runs a file's `after` hooks in the order
// they were added, the helper's first, so a folder removed there was made again by a board or an outgoing list that the file stopped next.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("what a test file's own `after` still writes into the scratch folder doesn't stay", () => {
  const dir = mkdtempSync(join(tmpdir(), "braid-late-write-"));
  let scratch = "";
  try {
    const told = join(dir, "scratch.txt");
    const file = join(dir, "late.mjs");
    writeFileSync(
      file,
      `import { mkdirSync, writeFileSync } from "node:fs";
import { after, test } from "node:test";
import { scratch } from ${JSON.stringify(new URL("./support/done-fixtures.ts", import.meta.url).href)};
after(() => {
  mkdirSync(scratch + "/late/.braid", { recursive: true });
  writeFileSync(${JSON.stringify(told)}, scratch);
});
test("x", () => {});
`,
    );
    // Without it, the child would report to this runner instead of running by itself.
    const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
    const run = spawnSync(process.execPath, [file], { env, encoding: "utf8" });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    scratch = readFileSync(told, "utf8");
    assert.equal(existsSync(scratch), false, "the scratch folder stayed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    if (scratch !== "") {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
});
